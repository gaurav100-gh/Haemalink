package com.haemalink.backend.service;

import com.haemalink.backend.dto.*;
import com.haemalink.backend.dto.auth.DonorAccountRegistrationDto;
import com.haemalink.backend.dto.auth.DonorLinkRequestDto;
import com.haemalink.backend.dto.auth.DonorOtpVerificationDto;
import com.haemalink.backend.exception.DonorOtpDeliveryException;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class DonorService {

    private final DonorRepository donorRepository;
    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final DonorOtpService otpService;
    private final DonorAvailabilityService availabilityService;
    private final AdminAuditService auditService;
    private final BloodRequestRepository bloodRequestRepository;
    private final String otpDeliveryEnv;
    private final boolean otpDeliveryEnabled;
    private final String otpDeliveryProvider;

    @Autowired
    public DonorService(DonorRepository donorRepository,
                        DoctorRepository doctorRepository,
                        HospitalRepository hospitalRepository,
                        UserRepository userRepository,
                        RoleRepository roleRepository,
                        PasswordEncoder passwordEncoder,
                        DonorOtpService otpService,
                        DonorAvailabilityService availabilityService,
                        AdminAuditService auditService,
                        BloodRequestRepository bloodRequestRepository,
                        @Value("${haemalink.otp.delivery.env:${HAEMALINK_OTP_ENV:${HAEMALINK_APP_ENV:${HAEMALINK_CSP_ENV:prod}}}}") String otpDeliveryEnv,
                        @Value("${haemalink.otp.delivery.enabled:${HAEMALINK_OTP_DELIVERY_ENABLED:false}}") boolean otpDeliveryEnabled,
                        @Value("${haemalink.otp.delivery.provider:${HAEMALINK_OTP_DELIVERY_PROVIDER:simulated}}") String otpDeliveryProvider) {
        this.donorRepository = donorRepository;
        this.doctorRepository = doctorRepository;
        this.hospitalRepository = hospitalRepository;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.otpService = otpService;
        this.availabilityService = availabilityService;
        this.auditService = auditService;
        this.bloodRequestRepository = bloodRequestRepository;
        this.otpDeliveryEnv = otpDeliveryEnv == null ? "prod" : otpDeliveryEnv.trim();
        this.otpDeliveryEnabled = otpDeliveryEnabled;
        this.otpDeliveryProvider = otpDeliveryProvider == null ? "simulated" : otpDeliveryProvider.trim();
    }

    public DonorService(DonorRepository donorRepository,
                        UserRepository userRepository,
                        RoleRepository roleRepository,
                        PasswordEncoder passwordEncoder,
                        DonorOtpService otpService,
                        DonorAvailabilityService availabilityService,
                        AdminAuditService auditService,
                        BloodRequestRepository bloodRequestRepository,
                        String otpDeliveryEnv,
                        boolean otpDeliveryEnabled,
                        String otpDeliveryProvider) {
        this(donorRepository, null, null, userRepository, roleRepository, passwordEncoder, otpService,
             availabilityService, auditService, bloodRequestRepository, otpDeliveryEnv, otpDeliveryEnabled, otpDeliveryProvider);
    }

    public DonorService(DonorRepository donorRepository,
                        UserRepository userRepository,
                        RoleRepository roleRepository,
                        PasswordEncoder passwordEncoder,
                        DonorOtpService otpService,
                        DonorAvailabilityService availabilityService,
                        AdminAuditService auditService,
                        BloodRequestRepository bloodRequestRepository,
                        boolean otpDeliveryEnabled) {
        this(donorRepository, userRepository, roleRepository, passwordEncoder, otpService,
             availabilityService, auditService, bloodRequestRepository, "prod", otpDeliveryEnabled, "simulated");
    }

    public DonorService(DonorRepository donorRepository,
                        UserRepository userRepository,
                        RoleRepository roleRepository,
                        PasswordEncoder passwordEncoder,
                        DonorOtpService otpService,
                        DonorAvailabilityService availabilityService,
                        AdminAuditService auditService,
                        BloodRequestRepository bloodRequestRepository) {
        this(donorRepository, userRepository, roleRepository, passwordEncoder, otpService,
             availabilityService, auditService, bloodRequestRepository, "prod", false, "simulated");
    }

    /**
     * Registers a new donor user account with ROLE_DONOR and linked Donor profile.
     * Starts with medicalStatus = UNVERIFIED. (Nothing auto-approves medical eligibility).
     */
    @Transactional
    public DonorProfileDto registerDonorAccount(DonorAccountRegistrationDto dto) {
        String normalizedEmail = dto.getEmail().trim().toLowerCase();
        String username = dto.getUsername().trim();

        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new IllegalArgumentException("Username '" + username + "' is already taken.");
        }
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("An account with email '" + normalizedEmail + "' already exists.");
        }
        if (donorRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("A donor profile with email '" + normalizedEmail + "' is already registered.");
        }

        Role donorRole = roleRepository.findByName("ROLE_DONOR")
                .orElseGet(() -> roleRepository.save(new Role("ROLE_DONOR", "Volunteer blood donor account")));

        User user = new User();
        user.setUsername(username);
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(dto.getPassword()));
        user.setFullName(dto.getFullName().trim());
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(donorRole);
        User savedUser = userRepository.save(user);

        Donor donor = new Donor();
        donor.setUserId(savedUser.getId());
        donor.setActorUserId(savedUser.getId());
        donor.setFullName(dto.getFullName().trim());
        donor.setEmail(normalizedEmail);
        donor.setPhone(dto.getPhone().trim());
        donor.setAge(dto.getAge());
        donor.setGender(dto.getGender());
        donor.setBloodGroup(dto.getBloodGroup().trim());
        donor.setCity(dto.getCity().trim());
        donor.setLocation(dto.getLocation().trim());
        donor.setLastDonated(dto.getLastDonated() != null && !dto.getLastDonated().trim().isEmpty() ? dto.getLastDonated().trim() : null);
        donor.setAvailabilityStatus("Available Now");
        donor.setMedicalStatus(DonorMedicalStatus.UNVERIFIED);
        donor.setConsentAgreed(dto.getConsentAgreed());

        // Generate unique reference id
        String refId = "DNR-" + (1000 + (int) (Math.random() * 9000));
        while (donorRepository.findByDonorReferenceId(refId).isPresent()) {
            refId = "DNR-" + (1000 + (int) (Math.random() * 9000));
        }
        donor.setDonorReferenceId(refId);

        Donor savedDonor = donorRepository.saveAndFlush(donor);

        auditService.recordAction(
                "DONOR_ACCOUNT_REGISTERED",
                "DONOR",
                savedDonor.getDonorReferenceId(),
                savedUser.getUsername(),
                "New donor account registered and linked: " + savedDonor.getDonorReferenceId() + " (" + savedDonor.getFullName() + ")"
        );

        return DonorProfileDto.from(savedUser, savedDonor);
    }

    /**
     * Retrieves the composite donor profile for an authenticated user.
     */
    @Transactional(readOnly = true)
    public DonorProfileDto getDonorProfile(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));

        Donor donor = donorRepository.findByUserId(userId).orElse(null);
        return DonorProfileDto.from(user, donor);
    }

    /**
     * Resolves the linked Donor record for an authenticated user.
     * Throws ForbiddenOperationException if unlinked.
     */
    @Transactional(readOnly = true)
    public Donor getLinkedDonorForUser(Long userId) {
        if (userId == null) {
            throw new ForbiddenOperationException("Authenticated user context required.");
        }
        return donorRepository.findByUserId(userId)
                .orElseThrow(() -> new ForbiddenOperationException("Access Denied: Your user account is not linked to a donor profile."));
    }

    private void validateDonorAccountLinkingAllowed() {
        // 1. Reject unsupported provider names. Do not allow configuration to imply that Twilio, SendGrid, or AWS SES is integrated.
        if (!"simulated".equalsIgnoreCase(otpDeliveryProvider)) {
            throw new DonorOtpDeliveryException("Unsupported OTP delivery provider '" + otpDeliveryProvider +
                    "'. No real provider implementation exists. Real SMS/email providers (e.g. Twilio, SendGrid, AWS SES) are not integrated.");
        }

        // 2. In production profile, reject simulated OTP delivery unconditionally, even when HAEMALINK_OTP_DELIVERY_ENABLED=true
        boolean isDevOrTest = "dev".equalsIgnoreCase(otpDeliveryEnv) || "test".equalsIgnoreCase(otpDeliveryEnv);
        if (!isDevOrTest) {
            throw new DonorOtpDeliveryException("Donor account linking via OTP is temporarily disabled in production. " +
                    "Simulated OTP delivery cannot be used in production, and real SMS/email delivery is not configured.");
        }

        // 3. In development/testing, check whether delivery is enabled
        if (!otpDeliveryEnabled) {
            throw new DonorOtpDeliveryException("Donor account linking via OTP is temporarily disabled until real SMS/email delivery is configured.");
        }
    }

    /**
     * Initiates explicit ownership verification for linking an existing unlinked donor record.
     * Verifies registered credentials and dispatches a secure 6-digit OTP.
     */
    @Transactional
    public void requestLinkAccountOtp(Long userId, DonorLinkRequestDto dto) {
        validateDonorAccountLinkingAllowed();

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));

        boolean isDonor = user.getRoles().stream().anyMatch(r -> "ROLE_DONOR".equals(r.getName()));
        if (!isDonor) {
            throw new ForbiddenOperationException("Access Denied: Only accounts with ROLE_DONOR may link a donor profile.");
        }

        if (donorRepository.existsByUserId(userId)) {
            throw new ForbiddenOperationException("Your user account is already linked to a registered donor profile.");
        }

        Donor targetDonor = donorRepository.findByDonorReferenceIdForUpdate(dto.getDonorReferenceId().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Donor record not found with reference " + dto.getDonorReferenceId()));

        if (targetDonor.getUserId() != null) {
            throw new ForbiddenOperationException("This donor profile is already linked to another user account.");
        }

        // Strict verification of official donor registration credentials
        String expectedEmail = targetDonor.getEmail().trim().toLowerCase();
        String providedEmail = dto.getEmail().trim().toLowerCase();
        String expectedPhone = targetDonor.getPhone().replaceAll("[^0-9]", "");
        String providedPhone = dto.getPhone().replaceAll("[^0-9]", "");

        if (!expectedEmail.equalsIgnoreCase(providedEmail) || !expectedPhone.equals(providedPhone)) {
            throw new ForbiddenOperationException("Donor credential verification failed. The provided email or phone does not match official donor records.");
        }

        // Generate and record secure OTP
        otpService.generateAndSendOtp(user, targetDonor);
    }

    /**
     * Confirms the OTP and links the unlinked donor record to the authenticated user account.
     */
    @Transactional(noRollbackFor = ForbiddenOperationException.class)
    public DonorProfileDto confirmLinkAccount(Long userId, DonorOtpVerificationDto dto) {
        validateDonorAccountLinkingAllowed();

        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));

        if (donorRepository.existsByUserId(userId)) {
            throw new ForbiddenOperationException("Your user account is already linked to a registered donor profile.");
        }

        Donor targetDonor = donorRepository.findByDonorReferenceIdForUpdate(dto.getDonorReferenceId().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Donor record not found with reference " + dto.getDonorReferenceId()));

        if (targetDonor.getUserId() != null) {
            throw new ForbiddenOperationException("This donor profile is already linked to another user account.");
        }

        // Verify OTP (throws ForbiddenOperationException on invalid, expired, or exceeded attempts)
        otpService.verifyOtp(user, targetDonor, dto.getOtpCode());

        // Link account
        targetDonor.setUserId(user.getId());
        targetDonor.setActorUserId(user.getId());
        Donor linked = donorRepository.save(targetDonor);

        auditService.recordAction(
                "DONOR_ACCOUNT_LINKED",
                "DONOR",
                linked.getDonorReferenceId(),
                user.getUsername(),
                "Donor record " + linked.getDonorReferenceId() + " successfully linked to user " + user.getUsername() + " (#" + user.getId() + ") via verified OTP."
        );

        return DonorProfileDto.from(user, linked);
    }

    /**
     * Updates permitted personal contact details for the authenticated donor.
     * Doctor-controlled medical verification fields and blood group cannot be modified.
     */
    @Transactional
    public DonorProfileDto updateDonorProfile(Long userId, DonorProfileUpdateDto dto) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));
        Donor donor = getLinkedDonorForUser(userId);

        donor.setPhone(dto.getPhone().trim());
        donor.setCity(dto.getCity().trim());
        donor.setLocation(dto.getLocation().trim());
        if (dto.getLastDonated() != null) {
            donor.setLastDonated(dto.getLastDonated().trim());
        }
        donor.setActorUserId(userId);

        Donor updated = donorRepository.save(donor);

        auditService.recordAction(
                "DONOR_PROFILE_UPDATED",
                "DONOR",
                updated.getDonorReferenceId(),
                user.getUsername(),
                "Donor " + updated.getDonorReferenceId() + " updated personal contact details"
        );

        return DonorProfileDto.from(user, updated);
    }

    /**
     * Updates donor availability status on behalf of authenticated donor.
     * Enforces valid self-service availability transitions and records actor attribution.
     */
    @Transactional
    public DonorProfileDto updateDonorAvailability(Long userId, DonorAvailabilityUpdateDto dto) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with ID: " + userId));
        Donor donor = getLinkedDonorForUser(userId);

        String previousStatus = donor.getAvailabilityStatus();
        Donor updated = availabilityService.updateAvailabilityForUser(donor, dto.getAvailabilityStatus(), userId);

        auditService.recordAction(
                "DONOR_AVAILABILITY_UPDATED",
                "DONOR",
                updated.getDonorReferenceId(),
                user.getUsername(),
                String.format("Donor %s availability transitioned from '%s' to '%s'",
                        updated.getDonorReferenceId(), previousStatus, updated.getAvailabilityStatus())
        );

        return DonorProfileDto.from(user, updated);
    }

    /**
     * Returns emergency blood requests relevant to this donor (matching blood group).
     */
    @Transactional(readOnly = true)
    public List<BloodRequest> getDonorRelevantRequests(Long userId) {
        Donor donor = getLinkedDonorForUser(userId);
        return bloodRequestRepository.findByBloodGroupOrderByCreatedAtDesc(donor.getBloodGroup());
    }

    // --- Legacy / Public Methods preserved ---

    @Transactional
    public Donor registerDonor(DonorRegistrationDto dto) {
        String normalizedEmail = dto.getEmail().trim().toLowerCase();

        if (donorRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException(
                    "A donor with email " + normalizedEmail + " is already registered."
            );
        }

        Donor donor = new Donor();
        donor.setFullName(dto.getFullName().trim());
        donor.setEmail(normalizedEmail);
        donor.setPhone(dto.getPhone().trim());
        donor.setAge(dto.getAge());
        donor.setGender(dto.getGender());
        donor.setBloodGroup(dto.getBloodGroup());
        donor.setCity(dto.getCity().trim());
        donor.setLocation(dto.getLocation().trim());
        donor.setLastDonated(dto.getLastDonated() != null && !dto.getLastDonated().trim().isEmpty() ? dto.getLastDonated().trim() : null);
        donor.setAvailabilityStatus(dto.getAvailabilityStatus() != null && !dto.getAvailabilityStatus().trim().isEmpty() ? dto.getAvailabilityStatus().trim() : "Available Now");
        donor.setConsentAgreed(dto.getConsentAgreed());

        String refId = "DNR-" + (1000 + (int) (Math.random() * 9000));
        while (donorRepository.findByDonorReferenceId(refId).isPresent()) {
            refId = "DNR-" + (1000 + (int) (Math.random() * 9000));
        }
        donor.setDonorReferenceId(refId);

        try {
            return donorRepository.saveAndFlush(donor);
        } catch (DataIntegrityViolationException ex) {
            throw new IllegalArgumentException(
                    "A donor with email " + normalizedEmail + " is already registered."
            );
        }
    }

    public List<Donor> getAllDonors() {
        return donorRepository.findAllByOrderByRegisteredAtDesc();
    }

    @Transactional(readOnly = true)
    public List<Donor> getEligibleDonors() {
        return getEligibleDonors(null, null, null, null);
    }

    /**
     * Authoritative backend eligibility evaluation and filtered search for public donor discovery.
     *
     * A donor is eligible only if:
     * 1. medicalStatus == APPROVED
     * 2. availabilityStatus == "Available Now"
     * 3. reviewed by an existing Doctor whose status is currently VERIFIED
     * 4. when that Doctor is affiliated with a hospital, that Hospital is currently APPROVED
     */
    @Transactional(readOnly = true)
    public List<Donor> getEligibleDonors(String bloodGroup, String city, String location, String availability) {
        String trimmedAvailability = availability != null ? availability.trim() : "";
        if (!trimmedAvailability.isEmpty()
                && !"ALL".equalsIgnoreCase(trimmedAvailability)
                && !"Available Now".equalsIgnoreCase(trimmedAvailability)) {
            return List.of();
        }

        List<Donor> approvedAvailable = donorRepository
                .findByMedicalStatusAndAvailabilityStatusOrderByRegisteredAtDesc(
                        DonorMedicalStatus.APPROVED,
                        "Available Now"
                );
        if (approvedAvailable.isEmpty()) {
            return List.of();
        }

        Map<Long, Doctor> doctorsById = loadDoctorsById(approvedAvailable);
        Map<Long, Hospital> hospitalsById = loadHospitalsById(doctorsById.values());

        String bloodFilter = (bloodGroup != null && !bloodGroup.trim().isEmpty() && !"ALL".equalsIgnoreCase(bloodGroup.trim()))
                ? bloodGroup.trim() : null;
        String cityFilter = (city != null && !city.trim().isEmpty() && !"ALL".equalsIgnoreCase(city.trim()))
                ? city.trim() : null;
        String areaFilter = (location != null && !location.trim().isEmpty())
                ? location.trim().toLowerCase(Locale.ROOT) : null;

        return approvedAvailable.stream()
                .filter(donor -> isStrictBackendEligible(donor, doctorsById, hospitalsById))
                .filter(donor -> bloodFilter == null || (donor.getBloodGroup() != null && donor.getBloodGroup().equalsIgnoreCase(bloodFilter)))
                .filter(donor -> cityFilter == null || (donor.getCity() != null && donor.getCity().trim().equalsIgnoreCase(cityFilter)))
                .filter(donor -> areaFilter == null || matchesAreaOrCity(donor, areaFilter))
                .toList();
    }

    private Map<Long, Doctor> loadDoctorsById(List<Donor> donors) {
        if (doctorRepository == null) {
            return Map.of();
        }
        Set<Long> doctorIds = donors.stream()
                .map(Donor::getMedicalReviewedBy)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (doctorIds.isEmpty()) {
            return Map.of();
        }
        return doctorRepository.findAllById(doctorIds).stream()
                .collect(Collectors.toMap(Doctor::getId, Function.identity()));
    }

    private Map<Long, Hospital> loadHospitalsById(Collection<Doctor> doctors) {
        if (hospitalRepository == null || doctors.isEmpty()) {
            return Map.of();
        }
        Set<Long> hospitalIds = doctors.stream()
                .map(Doctor::getHospitalId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (hospitalIds.isEmpty()) {
            return Map.of();
        }
        return hospitalRepository.findAllById(hospitalIds).stream()
                .collect(Collectors.toMap(Hospital::getId, Function.identity()));
    }

    private boolean isStrictBackendEligible(Donor donor, Map<Long, Doctor> doctorsById, Map<Long, Hospital> hospitalsById) {
        if (donor.getMedicalStatus() != DonorMedicalStatus.APPROVED) {
            return false;
        }
        if (!"Available Now".equals(donor.getAvailabilityStatus())) {
            return false;
        }
        Long reviewerId = donor.getMedicalReviewedBy();
        if (reviewerId == null) {
            return false;
        }
        Doctor reviewer = doctorsById.get(reviewerId);
        if (reviewer == null || reviewer.getStatus() != DoctorStatus.VERIFIED) {
            return false;
        }
        Long hospitalId = reviewer.getHospitalId();
        if (hospitalId != null) {
            Hospital hospital = hospitalsById.get(hospitalId);
            return hospital != null && hospital.getStatus() == HospitalStatus.APPROVED;
        }
        return true;
    }

    private boolean matchesAreaOrCity(Donor donor, String normalizedQuery) {
        String loc = donor.getLocation() != null ? donor.getLocation().toLowerCase(Locale.ROOT) : "";
        String city = donor.getCity() != null ? donor.getCity().toLowerCase(Locale.ROOT) : "";
        return loc.contains(normalizedQuery) || city.contains(normalizedQuery);
    }

    public Optional<Donor> getDonorById(Long id) {
        return donorRepository.findById(id);
    }

    public Optional<Donor> getDonorByReferenceId(String refId) {
        return donorRepository.findByDonorReferenceId(refId);
    }
}
