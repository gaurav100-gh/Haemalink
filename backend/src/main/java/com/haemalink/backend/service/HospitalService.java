package com.haemalink.backend.service;

import com.haemalink.backend.dto.HospitalProfileDto;
import com.haemalink.backend.dto.HospitalRegistrationDto;
import com.haemalink.backend.dto.HospitalUpdateRequestDto;
import com.haemalink.backend.dto.auth.HospitalAccountRegistrationDto;
import com.haemalink.backend.dto.auth.HospitalLinkAccountRequestDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.model.BloodInventory;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.repository.BloodInventoryRepository;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class HospitalService {

    private final HospitalRepository hospitalRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AdminAuditService auditService;
    private final BloodInventoryRepository bloodInventoryRepository;
    private final DoctorRepository doctorRepository;
    private final BloodRequestRepository bloodRequestRepository;
    private final AdminAuditLogRepository auditLogRepository;

    public HospitalService(HospitalRepository hospitalRepository,
                           UserRepository userRepository,
                           RoleRepository roleRepository,
                           PasswordEncoder passwordEncoder,
                           AdminAuditService auditService,
                           BloodInventoryRepository bloodInventoryRepository,
                           DoctorRepository doctorRepository,
                           BloodRequestRepository bloodRequestRepository,
                           AdminAuditLogRepository auditLogRepository) {
        this.hospitalRepository = hospitalRepository;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
        this.bloodInventoryRepository = bloodInventoryRepository;
        this.doctorRepository = doctorRepository;
        this.bloodRequestRepository = bloodRequestRepository;
        this.auditLogRepository = auditLogRepository;
    }

    /**
     * Registers a new institutional hospital account with individual user credentials and hospital profile.
     * Starts with status PENDING and requires Super Admin review before holding active inventory.
     */
    @Transactional
    public HospitalProfileDto registerHospitalAccount(HospitalAccountRegistrationDto dto) {
        String normalizedUsername = dto.getUsername().trim();
        String normalizedEmail = dto.getEmail().trim().toLowerCase();
        String normalizedRegNumber = dto.getRegNumber().trim();

        if (userRepository.existsByUsernameIgnoreCase(normalizedUsername)) {
            throw new IllegalArgumentException("Username '" + normalizedUsername + "' is already taken.");
        }
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("Email address '" + normalizedEmail + "' is already associated with an account.");
        }
        if (hospitalRepository.existsByRegNumberIgnoreCase(normalizedRegNumber)) {
            throw new IllegalArgumentException("A hospital with registration/license number " + normalizedRegNumber + " is already registered.");
        }
        if (hospitalRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("A hospital with email " + normalizedEmail + " is already registered.");
        }

        Role hospitalRole = roleRepository.findByName("ROLE_HOSPITAL")
                .orElseGet(() -> roleRepository.save(new Role("ROLE_HOSPITAL", "Partner Hospital / Blood Bank")));

        User user = new User();
        user.setUsername(normalizedUsername);
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(dto.getPassword()));
        user.setFullName(dto.getHospitalName().trim());
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(hospitalRole);
        User savedUser = userRepository.save(user);

        Hospital hospital = new Hospital();
        hospital.setUserId(savedUser.getId());
        hospital.setHospitalName(dto.getHospitalName().trim());
        hospital.setRegNumber(normalizedRegNumber);
        hospital.setEmail(normalizedEmail);
        hospital.setPhone(dto.getPhone().trim());
        hospital.setAddress(dto.getAddress().trim());
        hospital.setCity(dto.getCity().trim());
        hospital.setContactPerson(dto.getContactPerson().trim());
        hospital.setHospitalType(dto.getHospitalType().trim());
        hospital.setBloodBankAvailable(dto.getBloodBankAvailable() != null ? dto.getBloodBankAvailable() : true);
        hospital.setStatus(HospitalStatus.PENDING);

        String referenceId = generateUniqueHospitalReferenceId();
        hospital.setHospitalReferenceId(referenceId);

        Hospital savedHospital = hospitalRepository.saveAndFlush(hospital);

        auditService.recordAction(
                "HOSPITAL_ACCOUNT_REGISTERED",
                "HOSPITAL",
                savedHospital.getHospitalReferenceId(),
                savedUser.getUsername(),
                "Hospital registered account and profile. Registration license: " + savedHospital.getRegNumber() + ". Awaiting Super Admin accreditation."
        );

        return HospitalProfileDto.from(savedUser, savedHospital);
    }

    /**
     * Securely links an authenticated hospital user account to an existing unlinked clinical hospital record.
     * Strictly verifies clinical establishment license (regNumber), official email, and phone.
     */
    @Transactional(noRollbackFor = ForbiddenOperationException.class)
    public HospitalProfileDto linkHospitalAccount(Long userId, HospitalLinkAccountRequestDto dto) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));

        boolean isHospital = user.getRoles().stream().anyMatch(r -> "ROLE_HOSPITAL".equals(r.getName()));
        if (!isHospital) {
            throw new ForbiddenOperationException("Access Denied: Only accounts with ROLE_HOSPITAL may link a hospital profile.");
        }

        if (hospitalRepository.existsByUserId(userId)) {
            throw new ForbiddenOperationException("Your user account is already linked to an institutional hospital profile.");
        }

        Hospital targetHospital = hospitalRepository.findByHospitalReferenceIdForUpdate(dto.getHospitalReferenceId().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Hospital record not found with reference " + dto.getHospitalReferenceId()));

        if (targetHospital.getUserId() != null) {
            throw new ForbiddenOperationException("This hospital profile is already claimed by another user account.");
        }

        // Strict verification of official clinical establishment registration credentials
        String expectedReg = targetHospital.getRegNumber().trim();
        String providedReg = dto.getRegNumber().trim();
        String expectedEmail = targetHospital.getEmail().trim().toLowerCase();
        String providedEmail = dto.getEmail().trim().toLowerCase();
        String expectedPhone = targetHospital.getPhone().replaceAll("[^0-9]", "");
        String providedPhone = dto.getPhone().replaceAll("[^0-9]", "");

        if (!expectedReg.equalsIgnoreCase(providedReg) ||
            !expectedEmail.equalsIgnoreCase(providedEmail) ||
            !expectedPhone.equals(providedPhone)) {
            throw new ForbiddenOperationException("Institutional credential verification failed. The provided license number, email, or phone does not match official hospital records.");
        }

        targetHospital.setUserId(userId);
        Hospital updated = hospitalRepository.save(targetHospital);

        auditService.recordAction(
                "HOSPITAL_ACCOUNT_LINKED",
                "HOSPITAL",
                updated.getHospitalReferenceId(),
                user.getUsername(),
                "Hospital record " + updated.getHospitalReferenceId() + " (" + updated.getHospitalName() + ") successfully linked to user " + user.getUsername() + " (#" + user.getId() + ") after credential verification."
        );

        return HospitalProfileDto.from(user, updated);
    }

    /**
     * Retrieves the composite hospital profile for an authenticated user.
     */
    @Transactional(readOnly = true)
    public HospitalProfileDto getHospitalProfile(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));

        Hospital hospital = hospitalRepository.findByUserId(userId).orElse(null);
        return HospitalProfileDto.from(user, hospital);
    }

    /**
     * Resolves the linked Hospital record for an authenticated user and strictly checks that
     * the hospital is APPROVED. Throws ForbiddenOperationException if unlinked or not approved.
     */
    @Transactional(readOnly = true)
    public Hospital getVerifiedHospitalForUser(Long userId) {
        Hospital hospital = hospitalRepository.findByUserId(userId)
                .orElseThrow(() -> new ForbiddenOperationException(
                        "Access Denied: Your account is not linked to a hospital profile. Please complete hospital registration or account linking."));

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException(
                    "Access Denied: Only APPROVED hospitals may manage blood inventory or perform operational actions. Current status: " + hospital.getStatus() + ".");
        }

        return hospital;
    }

    /**
     * Resolves the linked Hospital for an authenticated user without requiring APPROVED status
     * (used for viewing profile, reading relevant requests, or checking approval status).
     */
    @Transactional(readOnly = true)
    public Hospital getHospitalForUserAllowingPending(Long userId) {
        return hospitalRepository.findByUserId(userId)
                .orElseThrow(() -> new ForbiddenOperationException(
                        "Access Denied: Your account is not linked to a hospital profile. Please complete hospital registration or account linking."));
    }

    /**
     * Updates permitted contact and operational details for an authenticated hospital.
     */
    @Transactional
    public HospitalProfileDto updateHospitalProfile(Long userId, HospitalUpdateRequestDto dto) {
        Hospital hospital = getHospitalForUserAllowingPending(userId);

        hospital.setPhone(dto.getPhone().trim());
        hospital.setAddress(dto.getAddress().trim());
        hospital.setContactPerson(dto.getContactPerson().trim());
        if (dto.getBloodBankAvailable() != null) {
            hospital.setBloodBankAvailable(dto.getBloodBankAvailable());
        }

        Hospital saved = hospitalRepository.save(hospital);
        User user = userRepository.findById(userId).orElseThrow();

        auditService.recordAction(
                "HOSPITAL_PROFILE_UPDATED",
                "HOSPITAL",
                saved.getHospitalReferenceId(),
                user.getUsername(),
                "Hospital contact details updated by institutional user " + user.getUsername() + "."
        );

        return HospitalProfileDto.from(user, saved);
    }

    /**
     * Collects immutable audit records strictly scoped to this hospital across its establishment profile,
     * owned blood inventory batches, affiliated doctors, and owned/assigned blood requests.
     */
    @Transactional(readOnly = true)
    public List<AdminAuditLog> getHospitalActivity(Hospital hospital) {
        Map<Long, AdminAuditLog> collected = new LinkedHashMap<>();

        for (AdminAuditLog log : auditLogRepository.findByTargetIdOrderByCreatedAtDesc(hospital.getHospitalReferenceId())) {
            collected.put(log.getId(), log);
        }

        List<String> inventoryRefs = bloodInventoryRepository.findByHospital_IdOrderByExpiryDateAsc(hospital.getId())
                .stream()
                .map(BloodInventory::getInventoryReferenceId)
                .filter(id -> id != null && !id.isBlank())
                .distinct()
                .toList();
        if (!inventoryRefs.isEmpty()) {
            for (AdminAuditLog log : auditLogRepository.findByTargetTypeAndTargetIdIn("INVENTORY", inventoryRefs)) {
                collected.put(log.getId(), log);
            }
        }

        List<String> doctorRefs = doctorRepository.findByHospitalIdOrderByRegisteredAtDesc(hospital.getId())
                .stream()
                .map(Doctor::getDoctorReferenceId)
                .filter(id -> id != null && !id.isBlank())
                .distinct()
                .toList();
        if (!doctorRefs.isEmpty()) {
            for (AdminAuditLog log : auditLogRepository.findByTargetTypeAndTargetIdIn("DOCTOR", doctorRefs)) {
                collected.put(log.getId(), log);
            }
        }

        List<String> requestTicketIds = bloodRequestRepository
                .findByHospitalIdOrHospitalNameIgnoreCase(hospital.getId(), hospital.getHospitalName())
                .stream()
                .filter(r -> r.getHospitalId() == null || r.getHospitalId().equals(hospital.getId()))
                .map(BloodRequest::getTicketId)
                .filter(id -> id != null && !id.isBlank())
                .distinct()
                .toList();
        if (!requestTicketIds.isEmpty()) {
            for (AdminAuditLog log : auditLogRepository.findByTargetTypeAndTargetIdIn("BLOOD_REQUEST", requestTicketIds)) {
                collected.put(log.getId(), log);
            }
        }

        return collected.values().stream()
                .sorted(Comparator.comparing(AdminAuditLog::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(AdminAuditLog::getId, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /**
     * Generates a unique hospital reference ID: HOSP-####.
     */
    private String generateUniqueHospitalReferenceId() {
        String referenceId;
        do {
            referenceId = "HOSP-" + (1000 + (int) (Math.random() * 9000));
        } while (hospitalRepository.findByHospitalReferenceId(referenceId).isPresent());
        return referenceId;
    }

    /**
     * Legacy public hospital registration.
     */
    @Transactional
    public Hospital registerHospital(HospitalRegistrationDto dto) {
        String regNumber = dto.getRegNumber().trim();

        if (hospitalRepository.findByRegNumber(regNumber).isPresent()) {
            throw new IllegalArgumentException(
                    "A hospital with registration/license number " + regNumber + " is already registered."
            );
        }

        String hospitalName = dto.getHospitalName().trim();
        if (hospitalName.length() < 3) {
            throw new IllegalArgumentException("Hospital name must be at least 3 characters");
        }

        Hospital hospital = new Hospital();
        hospital.setHospitalName(hospitalName);
        hospital.setRegNumber(regNumber);
        hospital.setEmail(dto.getEmail().trim().toLowerCase());
        hospital.setPhone(dto.getPhone().trim());
        hospital.setAddress(dto.getAddress().trim());
        hospital.setCity(dto.getCity().trim());
        hospital.setContactPerson(dto.getContactPerson().trim());
        hospital.setHospitalType(dto.getHospitalType().trim());
        hospital.setBloodBankAvailable(true);

        hospital.setHospitalReferenceId(generateUniqueHospitalReferenceId());

        try {
            return hospitalRepository.save(hospital);
        } catch (DataIntegrityViolationException ex) {
            throw new IllegalArgumentException(
                    "A hospital with registration/license number " + regNumber + " is already registered."
            );
        }
    }

    public List<Hospital> getAllHospitals() {
        return hospitalRepository.findByStatusOrderByRegisteredAtDesc(HospitalStatus.APPROVED);
    }

    public Optional<Hospital> getHospitalById(Long id) {
        return hospitalRepository.findById(id);
    }
}
