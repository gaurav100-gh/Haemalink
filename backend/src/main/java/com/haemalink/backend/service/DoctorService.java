package com.haemalink.backend.service;

import com.haemalink.backend.dto.DoctorProfileDto;
import com.haemalink.backend.dto.DoctorRegistrationDto;
import com.haemalink.backend.dto.DoctorResponseDto;
import com.haemalink.backend.dto.auth.DoctorAccountRegistrationDto;
import com.haemalink.backend.dto.auth.DoctorLinkAccountRequestDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class DoctorService {

    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AdminAuditService auditService;

    public DoctorService(DoctorRepository doctorRepository,
                         HospitalRepository hospitalRepository,
                         UserRepository userRepository,
                         RoleRepository roleRepository,
                         PasswordEncoder passwordEncoder,
                         AdminAuditService auditService) {
        this.doctorRepository = doctorRepository;
        this.hospitalRepository = hospitalRepository;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
    }

    /**
     * Validates that the referenced hospital exists and is in APPROVED status.
     */
    private Hospital validateApprovedHospital(Long hospitalId) {
        if (hospitalId == null) {
            throw new IllegalArgumentException("Affiliated approved hospital is required.");
        }
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new IllegalArgumentException("Selected hospital does not exist."));
        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new IllegalArgumentException(
                    "Doctors can only register under an APPROVED hospital. Selected hospital status is " + hospital.getStatus() + ".");
        }
        return hospital;
    }

    /**
     * Registers a clinician with individual user account and clinical profile.
     * Always enforces approved hospital affiliation, starts as PENDING, and assigns ROLE_DOCTOR.
     */
    @Transactional
    public DoctorProfileDto registerDoctorAccount(DoctorAccountRegistrationDto dto) {
        Hospital affiliatedHospital = validateApprovedHospital(dto.getHospitalId());

        String normalizedUsername = dto.getUsername().trim();
        String normalizedEmail = dto.getEmail().trim().toLowerCase();
        String normalizedRegNumber = dto.getRegNumber().trim();

        if (userRepository.existsByUsernameIgnoreCase(normalizedUsername)) {
            throw new IllegalArgumentException("Username '" + normalizedUsername + "' is already taken.");
        }
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("Email address '" + normalizedEmail + "' is already associated with an account.");
        }
        if (doctorRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("A doctor with email " + normalizedEmail + " is already registered.");
        }
        if (doctorRepository.existsByRegNumberIgnoreCase(normalizedRegNumber)) {
            throw new IllegalArgumentException("A doctor with registration number " + normalizedRegNumber + " is already registered.");
        }

        Role doctorRole = roleRepository.findByName("ROLE_DOCTOR")
                .orElseGet(() -> roleRepository.save(new Role("ROLE_DOCTOR", "Licensed Medical Clinician")));

        User user = new User();
        user.setUsername(normalizedUsername);
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(dto.getPassword()));
        user.setFullName(dto.getFullName().trim());
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(doctorRole);
        User savedUser = userRepository.save(user);

        Doctor doctor = new Doctor();
        doctor.setUserId(savedUser.getId());
        doctor.setFullName(dto.getFullName().trim());
        doctor.setEmail(normalizedEmail);
        doctor.setPhone(dto.getPhone().trim());
        doctor.setRegNumber(normalizedRegNumber);
        doctor.setSpecialization(dto.getSpecialization().trim());
        doctor.setHospitalId(affiliatedHospital.getId());
        doctor.setStatus(DoctorStatus.PENDING);

        String referenceId = generateUniqueDoctorReferenceId();
        doctor.setDoctorReferenceId(referenceId);

        Doctor savedDoctor = doctorRepository.saveAndFlush(doctor);

        auditService.recordAction(
                "DOCTOR_ACCOUNT_REGISTERED",
                "DOCTOR",
                savedDoctor.getDoctorReferenceId(),
                savedUser.getUsername(),
                "Doctor registered account under approved hospital " + affiliatedHospital.getHospitalReferenceId() + ". Awaiting affiliated hospital credential verification."
        );

        return DoctorProfileDto.from(savedUser, savedDoctor, affiliatedHospital);
    }

    /**
     * Securely links an authenticated doctor user account to an existing unlinked doctor record.
     * Requires exact verification of official medical council license, email, and phone.
     */
    @Transactional(noRollbackFor = ForbiddenOperationException.class)
    public DoctorProfileDto linkDoctorAccount(Long userId, DoctorLinkAccountRequestDto dto) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));

        boolean isDoctor = user.getRoles().stream().anyMatch(r -> "ROLE_DOCTOR".equals(r.getName()));
        if (!isDoctor) {
            throw new ForbiddenOperationException("Access Denied: Only accounts with ROLE_DOCTOR may link a doctor profile.");
        }

        if (doctorRepository.existsByUserId(userId)) {
            throw new ForbiddenOperationException("Your user account is already linked to a registered doctor profile.");
        }

        Doctor targetDoctor = doctorRepository.findByDoctorReferenceIdForUpdate(dto.getDoctorReferenceId().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Doctor record not found with reference " + dto.getDoctorReferenceId()));

        if (targetDoctor.getUserId() != null) {
            throw new ForbiddenOperationException("This doctor profile is already linked to another user account.");
        }

        // Strict verification of official medical registration credentials
        String expectedReg = targetDoctor.getRegNumber().trim();
        String providedReg = dto.getRegNumber().trim();
        String expectedEmail = targetDoctor.getEmail().trim().toLowerCase();
        String providedEmail = dto.getEmail().trim().toLowerCase();
        String expectedPhone = targetDoctor.getPhone().replaceAll("[^0-9]", "");
        String providedPhone = dto.getPhone().replaceAll("[^0-9]", "");

        if (!expectedReg.equalsIgnoreCase(providedReg) ||
            !expectedEmail.equalsIgnoreCase(providedEmail) ||
            !expectedPhone.equals(providedPhone)) {
            throw new ForbiddenOperationException("Medical registration credential verification failed. The provided license number, email, or phone does not match official records.");
        }

        targetDoctor.setUserId(userId);
        Doctor updated = doctorRepository.save(targetDoctor);

        auditService.recordAction(
                "DOCTOR_ACCOUNT_LINKED",
                "DOCTOR",
                updated.getDoctorReferenceId(),
                user.getUsername(),
                "Doctor record " + updated.getDoctorReferenceId() + " successfully linked to user " + user.getUsername() + " (#" + user.getId() + ") after credential verification."
        );

        return DoctorProfileDto.from(user, updated, resolveAffiliatedHospital(updated));
    }

    /**
     * Retrieves the composite doctor profile for an authenticated user.
     */
    @Transactional(readOnly = true)
    public DoctorProfileDto getDoctorProfile(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));

        Doctor doctor = doctorRepository.findByUserId(userId).orElse(null);
        return DoctorProfileDto.from(user, doctor, resolveAffiliatedHospital(doctor));
    }

    private Hospital resolveAffiliatedHospital(Doctor doctor) {
        if (doctor == null || doctor.getHospitalId() == null) {
            return null;
        }
        return hospitalRepository.findById(doctor.getHospitalId()).orElse(null);
    }

    /**
     * Validates that a doctor holds VERIFIED clinical status and, when affiliated with
     * a hospital, that the affiliated hospital exists and currently holds APPROVED status.
     * Legacy/unaffiliated doctor records with {@code hospitalId == null} remain permitted.
     */
    @Transactional(readOnly = true)
    public void validateActiveClinicalAuthority(Doctor doctor) {
        if (doctor.getStatus() != DoctorStatus.VERIFIED) {
            throw new ForbiddenOperationException(
                    "Access Denied: Only verified doctors can perform this action. Your current clinical status is " + doctor.getStatus() + ".");
        }

        if (doctor.getHospitalId() != null) {
            Hospital affiliatedHospital = hospitalRepository.findById(doctor.getHospitalId())
                    .orElseThrow(() -> new ForbiddenOperationException(
                            "Access Denied: Your affiliated hospital record could not be found."));
            if (affiliatedHospital.getStatus() != HospitalStatus.APPROVED) {
                throw new ForbiddenOperationException(
                        "Access Denied: Your affiliated hospital (" + affiliatedHospital.getHospitalReferenceId() +
                                ") is currently " + affiliatedHospital.getStatus() +
                                ". Clinical donor verification is disabled until hospital accreditation is APPROVED.");
            }
        }
    }

    /**
     * Resolves the linked Doctor record for an authenticated user and strictly checks that
     * the doctor is verified and any affiliated hospital is currently APPROVED.
     */
    @Transactional(readOnly = true)
    public Doctor getVerifiedDoctorForUser(Long userId) {
        Doctor doctor = doctorRepository.findByUserId(userId)
                .orElseThrow(() -> new ForbiddenOperationException(
                        "Access Denied: Your account is not linked to a clinical doctor profile. Please complete doctor registration or account linking."));

        validateActiveClinicalAuthority(doctor);
        return doctor;
    }

    /**
     * Legacy public clinician registration (without user account).
     */
    @Transactional
    public Doctor registerDoctor(DoctorRegistrationDto dto) {
        String normalizedEmail = dto.getEmail().trim().toLowerCase();
        String normalizedRegNumber = dto.getRegNumber().trim();

        if (doctorRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException(
                    "A doctor with email " + normalizedEmail + " is already registered.");
        }
        if (doctorRepository.existsByRegNumberIgnoreCase(normalizedRegNumber)) {
            throw new IllegalArgumentException(
                    "A doctor with registration number " + normalizedRegNumber + " is already registered.");
        }

        Doctor doctor = new Doctor();
        doctor.setFullName(dto.getFullName().trim());
        doctor.setEmail(normalizedEmail);
        doctor.setPhone(dto.getPhone().trim());
        doctor.setRegNumber(normalizedRegNumber);
        doctor.setSpecialization(dto.getSpecialization().trim());
        if (dto.getHospitalId() != null) {
            Hospital affiliatedHospital = validateApprovedHospital(dto.getHospitalId());
            doctor.setHospitalId(affiliatedHospital.getId());
        } else {
            doctor.setHospitalId(null);
        }
        doctor.setStatus(DoctorStatus.PENDING);

        String referenceId = generateUniqueDoctorReferenceId();
        doctor.setDoctorReferenceId(referenceId);

        try {
            return doctorRepository.saveAndFlush(doctor);
        } catch (DataIntegrityViolationException ex) {
            throw new IllegalArgumentException(
                    "A doctor with the same email or registration number is already registered.");
        }
    }

    private String generateUniqueDoctorReferenceId() {
        String referenceId;
        do {
            referenceId = "DOC-" + (1000 + (int) (Math.random() * 9000));
        } while (doctorRepository.findByDoctorReferenceId(referenceId).isPresent());
        return referenceId;
    }

    /**
     * Administrative promotion of an unaffiliated legacy doctor to VERIFIED.
     * Hospital-affiliated doctors must be verified through their affiliated APPROVED hospital.
     */
    @Transactional
    public Doctor verifyDoctor(String doctorReferenceId) {
        Doctor doctor = getRequiredDoctor(doctorReferenceId);

        if (doctor.getHospitalId() != null) {
            validateApprovedHospital(doctor.getHospitalId());
        }
        if (doctor.getStatus() == DoctorStatus.SUSPENDED) {
            throw new IllegalArgumentException("Suspended doctors cannot be verified. Reinstate the account first.");
        }
        if (doctor.getStatus() == DoctorStatus.VERIFIED) {
            return doctor;
        }

        doctor.setStatus(DoctorStatus.VERIFIED);
        doctor.setVerifiedAt(LocalDateTime.now());
        return doctorRepository.save(doctor);
    }

    /**
     * Lists doctors strictly affiliated with the authenticated hospital.
     */
    @Transactional(readOnly = true)
    public List<DoctorResponseDto> getDoctorsForHospital(Hospital hospital) {
        return doctorRepository.findByHospitalIdOrderByRegisteredAtDesc(hospital.getId())
                .stream()
                .map(DoctorResponseDto::from)
                .toList();
    }

    /**
     * Verifies a doctor affiliated with the authenticated APPROVED hospital.
     */
    @Transactional
    public DoctorResponseDto verifyDoctorForHospital(Hospital hospital, String doctorReferenceId, String notes) {
        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException(
                    "Access Denied: Only APPROVED hospitals can verify doctors. Current hospital status: " + hospital.getStatus() + ".");
        }

        Doctor doctor = getRequiredDoctor(doctorReferenceId);
        if (doctor.getHospitalId() == null || !doctor.getHospitalId().equals(hospital.getId())) {
            throw new ForbiddenOperationException(
                    "Access Denied: You can only verify doctors affiliated with your hospital.");
        }

        if (doctor.getStatus() == DoctorStatus.SUSPENDED) {
            throw new IllegalArgumentException("Suspended doctors cannot be verified directly. Please reinstate or contact administration.");
        }

        if (doctor.getStatus() != DoctorStatus.VERIFIED) {
            doctor.setStatus(DoctorStatus.VERIFIED);
            doctor.setVerifiedAt(LocalDateTime.now());
            doctor = doctorRepository.save(doctor);
        }

        String sanitizedNotes = notes != null && !notes.trim().isEmpty() ? notes.trim() : "Verified by affiliated approved hospital";
        auditService.recordAction(
                "HOSPITAL_DOCTOR_VERIFIED",
                "DOCTOR",
                doctor.getDoctorReferenceId(),
                hospital.getHospitalName(),
                "Affiliated doctor " + doctor.getDoctorReferenceId() + " (" + doctor.getRegNumber() + ") verified by hospital " +
                        hospital.getHospitalReferenceId() + ". Notes: " + sanitizedNotes
        );

        return DoctorResponseDto.from(doctor);
    }

    /**
     * Suspends a doctor affiliated with the authenticated APPROVED hospital.
     */
    @Transactional
    public DoctorResponseDto suspendDoctorForHospital(Hospital hospital, String doctorReferenceId, String reason) {
        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException(
                    "Access Denied: Only APPROVED hospitals can suspend doctors. Current hospital status: " + hospital.getStatus() + ".");
        }

        Doctor doctor = getRequiredDoctor(doctorReferenceId);
        if (doctor.getHospitalId() == null || !doctor.getHospitalId().equals(hospital.getId())) {
            throw new ForbiddenOperationException(
                    "Access Denied: You can only suspend doctors affiliated with your hospital.");
        }

        doctor.setStatus(DoctorStatus.SUSPENDED);
        Doctor saved = doctorRepository.save(doctor);

        String sanitizedReason = reason != null && !reason.trim().isEmpty() ? reason.trim() : "Suspended by affiliated hospital";
        auditService.recordAction(
                "HOSPITAL_DOCTOR_SUSPENDED",
                "DOCTOR",
                saved.getDoctorReferenceId(),
                hospital.getHospitalName(),
                "Affiliated doctor " + saved.getDoctorReferenceId() + " (" + saved.getRegNumber() + ") suspended by hospital " +
                        hospital.getHospitalReferenceId() + ". Reason: " + sanitizedReason
        );

        return DoctorResponseDto.from(saved);
    }

    @Transactional(readOnly = true)
    public Doctor getRequiredDoctor(String doctorReferenceId) {
        return doctorRepository.findByDoctorReferenceId(doctorReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Doctor not found with reference " + doctorReferenceId));
    }
}
