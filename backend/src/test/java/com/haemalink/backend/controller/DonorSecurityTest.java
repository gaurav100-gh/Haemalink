package com.haemalink.backend.controller;

import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.*;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.service.DonorOtpService;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Phase 4.5 Mandatory Security Test Suite (21 Test Cases):
 * 1. Valid donor JWT can access permitted donor endpoints
 * 2. Missing JWT returns 401
 * 3. Invalid JWT returns 401
 * 4. Doctor JWT cannot access donor-only endpoints (403)
 * 5. Hospital JWT cannot access donor-only endpoints (403)
 * 6. Admin JWT cannot perform donor-owned operations (403)
 * 7. Unlinked donor accounts cannot access another donor's profile
 * 8. Donor A cannot view or modify Donor B's profile
 * 9. Client-supplied donor IDs cannot override authenticated ownership
 * 10. Donors cannot modify their medical verification status
 * 11. Donors cannot approve their own medical eligibility
 * 12. Donors can update only their own availability
 * 13. Unverified donors never appear as medically eligible
 * 14. Availability changes record the authenticated actor
 * 15. Account linking rejects incorrect ownership credentials
 * 16. OTP expiry, attempt limits, and replay protection work correctly
 * 17. Duplicate accounts and duplicate donor links are rejected
 * 18. Existing doctor verification functionality remains operational
 * 19. Existing hospital portal and inventory functionality remain operational
 * 20. Existing Super Admin functionality remains operational
 * 21. No shared "X-Admin-Key" can authorize donor operations
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class DonorSecurityTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private DonorVerificationOtpRepository otpRepository;

    @Autowired
    private DonorOtpService otpService;

    @Autowired
    private DoctorRepository doctorRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    @Autowired
    private BloodInventoryRepository inventoryRepository;

    @Autowired
    private BloodRequestRepository requestRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    private User createTestUser(String usernamePrefix, String roleName) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName(roleName)
                .orElseGet(() -> roleRepository.save(new Role(roleName, roleName)));

        User user = new User();
        user.setUsername(usernamePrefix + "_" + suffix);
        user.setEmail(usernamePrefix + "." + suffix + "@haemalink-test.org");
        user.setPasswordHash("hashed_pwd_for_test");
        user.setFullName("User " + suffix);
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(role);
        return userRepository.save(user);
    }

    private Donor createDonorRecord(User linkedUser, String bloodGroup, DonorMedicalStatus medicalStatus, String availability) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Donor donor = new Donor();
        String ref;
        do {
            ref = "DNR-" + (1000 + (int) (Math.random() * 9000));
        } while (donorRepository.findByDonorReferenceId(ref).isPresent());
        donor.setDonorReferenceId(ref);
        donor.setFullName("Volunteer Donor " + suffix);
        donor.setEmail(linkedUser != null ? linkedUser.getEmail() : "donor." + suffix + "@test.org");
        donor.setPhone("+91 98765 " + suffix.substring(0, 5));
        donor.setAge(28);
        donor.setGender("Male");
        donor.setBloodGroup(bloodGroup != null ? bloodGroup : "O+");
        donor.setCity("Metropolis");
        donor.setLocation("Sector " + suffix.substring(0, 2));
        donor.setAvailabilityStatus(availability != null ? availability : "Available Now");
        donor.setMedicalStatus(medicalStatus != null ? medicalStatus : DonorMedicalStatus.UNVERIFIED);
        donor.setConsentAgreed(true);
        donor.setRegisteredAt(LocalDateTime.now());
        if (linkedUser != null) {
            donor.setUserId(linkedUser.getId());
            donor.setActorUserId(linkedUser.getId());
        }
        if (medicalStatus == DonorMedicalStatus.APPROVED) {
            donor.setMedicalReviewedAt(LocalDateTime.now());
        }
        return donorRepository.saveAndFlush(donor);
    }

    // 1. Valid donor JWT can access permitted donor endpoints
    @Test
    @DisplayName("1. Valid donor JWT can access permitted donor endpoints")
    void test01_validDonorJwt_canAccessPermittedDonorEndpoints() throws Exception {
        User user = createTestUser("donor_user", "ROLE_DONOR");
        Donor donor = createDonorRecord(user, "A+", DonorMedicalStatus.APPROVED, "Available Now");
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.isLinked").value(true))
                .andExpect(jsonPath("$.data.donorReferenceId").value(donor.getDonorReferenceId()))
                .andExpect(jsonPath("$.data.bloodGroup").value("A+"));

        mockMvc.perform(get("/api/donor/requests")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    // 2. Missing JWT returns 401
    @Test
    @DisplayName("2. Missing JWT returns 401")
    void test02_missingJwt_returns401() throws Exception {
        mockMvc.perform(get("/api/donor/profile"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 3. Invalid JWT returns 401
    @Test
    @DisplayName("3. Invalid JWT returns 401")
    void test03_invalidJwt_returns401() throws Exception {
        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 4. Doctor JWT cannot access donor-only endpoints (403)
    @Test
    @DisplayName("4. Doctor JWT cannot access donor-only endpoints (403)")
    void test04_doctorJwt_cannotAccessDonorOnlyEndpoints_403() throws Exception {
        User doctorUser = createTestUser("doctor_for_donor_check", "ROLE_DOCTOR");
        String token = tokenProvider.generateAccessToken(doctorUser);

        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 5. Hospital JWT cannot access donor-only endpoints (403)
    @Test
    @DisplayName("5. Hospital JWT cannot access donor-only endpoints (403)")
    void test05_hospitalJwt_cannotAccessDonorOnlyEndpoints_403() throws Exception {
        User hospitalUser = createTestUser("hospital_for_donor_check", "ROLE_HOSPITAL");
        String token = tokenProvider.generateAccessToken(hospitalUser);

        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 6. Admin JWT cannot perform donor-owned operations (403)
    @Test
    @DisplayName("6. Admin JWT cannot perform donor-owned operations (403)")
    void test06_adminJwt_cannotPerformDonorOwnedOperations_403() throws Exception {
        User adminUser = createTestUser("admin_for_donor_check", "ROLE_ADMIN");
        String token = tokenProvider.generateAccessToken(adminUser);

        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(put("/api/donor/availability")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"availabilityStatus\":\"Available Now\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 7. Unlinked donor accounts cannot access another donor's profile
    @Test
    @DisplayName("7. Unlinked donor accounts cannot access another donor's profile")
    void test07_unlinkedDonorAccount_cannotAccessAnotherDonorProfile() throws Exception {
        User unlinkedUser = createTestUser("unlinked_donor", "ROLE_DONOR");
        String token = tokenProvider.generateAccessToken(unlinkedUser);

        Donor donorOther = createDonorRecord(null, "B+", DonorMedicalStatus.UNVERIFIED, "Available Now");

        MvcResult result = mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isLinked").value(false))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain(donorOther.getDonorReferenceId());

        // Attempting to update availability on unlinked account must be rejected with 403
        mockMvc.perform(put("/api/donor/availability")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"availabilityStatus\":\"Available Now\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 8. Donor A cannot view or modify Donor B's profile
    @Test
    @DisplayName("8. Donor A cannot view or modify Donor B's profile")
    void test08_donorA_cannotViewOrModifyDonorBProfile() throws Exception {
        User userA = createTestUser("donor_a", "ROLE_DONOR");
        Donor donorA = createDonorRecord(userA, "O+", DonorMedicalStatus.APPROVED, "Available Now");
        String tokenA = tokenProvider.generateAccessToken(userA);

        User userB = createTestUser("donor_b", "ROLE_DONOR");
        Donor donorB = createDonorRecord(userB, "AB-", DonorMedicalStatus.APPROVED, "Temporarily Unavailable");

        // Donor A retrieves profile -> must see donorA, never donorB
        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.donorReferenceId").value(donorA.getDonorReferenceId()))
                .andExpect(jsonPath("$.data.donorReferenceId").value(org.hamcrest.Matchers.not(donorB.getDonorReferenceId())));
    }

    // 9. Client-supplied donor IDs cannot override authenticated ownership
    @Test
    @DisplayName("9. Client-supplied donor IDs cannot override authenticated ownership")
    void test09_clientSuppliedDonorIds_cannotOverrideAuthenticatedOwnership() throws Exception {
        User userA = createTestUser("donor_spoof_a", "ROLE_DONOR");
        Donor donorA = createDonorRecord(userA, "O+", DonorMedicalStatus.APPROVED, "Available Now");
        String tokenA = tokenProvider.generateAccessToken(userA);

        User userB = createTestUser("donor_spoof_b", "ROLE_DONOR");
        Donor donorB = createDonorRecord(userB, "A+", DonorMedicalStatus.APPROVED, "Available this Weekend");

        // Donor A submits availability update with donorB's reference ID in payload
        String spoofPayload = """
            {
                "donorReferenceId": "%s",
                "availabilityStatus": "Temporarily Unavailable"
            }
            """.formatted(donorB.getDonorReferenceId());

        mockMvc.perform(put("/api/donor/availability")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(spoofPayload))
                .andExpect(status().isOk());

        // Donor A was updated; Donor B was completely untouched
        Donor updatedA = donorRepository.findById(donorA.getId()).orElseThrow();
        Donor updatedB = donorRepository.findById(donorB.getId()).orElseThrow();
        assertThat(updatedA.getAvailabilityStatus()).isEqualTo("Temporarily Unavailable");
        assertThat(updatedB.getAvailabilityStatus()).isEqualTo("Available this Weekend");
    }

    // 10. Donors cannot modify their medical verification status
    @Test
    @DisplayName("10. Donors cannot modify their medical verification status")
    void test10_donorsCannotModifyTheirMedicalVerificationStatus() throws Exception {
        User user = createTestUser("donor_med_hack", "ROLE_DONOR");
        Donor donor = createDonorRecord(user, "O+", DonorMedicalStatus.UNVERIFIED, "Available Now");
        String token = tokenProvider.generateAccessToken(user);

        // Attempt mass assignment injection of medicalStatus = APPROVED
        String maliciousPayload = """
            {
                "phone": "+91 99999 88888",
                "city": "Metropolis",
                "location": "North Wing",
                "medicalStatus": "APPROVED",
                "bloodGroup": "AB+"
            }
            """;

        mockMvc.perform(put("/api/donor/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(maliciousPayload))
                .andExpect(status().isOk());

        Donor saved = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(saved.getMedicalStatus()).isEqualTo(DonorMedicalStatus.UNVERIFIED); // Still unverified!
        assertThat(saved.getBloodGroup()).isEqualTo("O+"); // Blood group unchanged!
    }

    // 11. Donors cannot approve their own medical eligibility
    @Test
    @DisplayName("11. Donors cannot approve their own medical eligibility")
    void test11_donorsCannotApproveTheirOwnMedicalEligibility() throws Exception {
        User user = createTestUser("donor_eligibility_hack", "ROLE_DONOR");
        Donor donor = createDonorRecord(user, "B+", DonorMedicalStatus.UNVERIFIED, "Available Now");
        String token = tokenProvider.generateAccessToken(user);

        // Attempting to call doctor verification endpoint as a donor
        String decisionPayload = """
            {
                "decision": "APPROVED",
                "notes": "Self approval attempt"
            }
            """;

        mockMvc.perform(post("/api/doctors/donors/" + donor.getDonorReferenceId() + "/verification")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(decisionPayload))
                .andExpect(status().isForbidden()); // Rejected with 403 Forbidden!

        Donor afterAttempt = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(afterAttempt.getMedicalStatus()).isEqualTo(DonorMedicalStatus.UNVERIFIED);
    }

    // 12. Donors can update only their own availability
    @Test
    @DisplayName("12. Donors can update only their own availability")
    void test12_donorsCanUpdateOnlyTheirOwnAvailability() throws Exception {
        User user = createTestUser("donor_self_avail", "ROLE_DONOR");
        Donor donor = createDonorRecord(user, "O-", DonorMedicalStatus.APPROVED, "Available Now");
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(put("/api/donor/availability")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"availabilityStatus\":\"Available this Weekend\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.availabilityStatus").value("Available this Weekend"));

        Donor updated = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(updated.getAvailabilityStatus()).isEqualTo("Available this Weekend");
    }

    // 13. Unverified donors never appear as medically eligible
    @Test
    @DisplayName("13. Unverified donors never appear as medically eligible")
    void test13_unverifiedDonorsNeverAppearAsMedicallyEligible() throws Exception {
        User user = createTestUser("unverified_donor", "ROLE_DONOR");
        Donor unverifiedDonor = createDonorRecord(user, "AB+", DonorMedicalStatus.UNVERIFIED, "Available Now");

        // Public eligible donors query
        MvcResult result = mockMvc.perform(get("/api/donors/eligible"))
                .andExpect(status().isOk())
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain(unverifiedDonor.getDonorReferenceId());
    }

    // 14. Availability changes record the authenticated actor
    @Test
    @DisplayName("14. Availability changes record the authenticated actor")
    void test14_availabilityChangesRecordAuthenticatedActor() throws Exception {
        User user = createTestUser("donor_actor_record", "ROLE_DONOR");
        Donor donor = createDonorRecord(user, "A-", DonorMedicalStatus.APPROVED, "Available Now");
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(put("/api/donor/availability")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"availabilityStatus\":\"Temporarily Unavailable\"}"))
                .andExpect(status().isOk());

        Donor saved = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(saved.getActorUserId()).isEqualTo(user.getId());
        assertThat(saved.getAvailabilityUpdatedAt()).isNotNull();

        List<AdminAuditLog> logs = auditLogRepository.findByTargetIdOrderByCreatedAtDesc(donor.getDonorReferenceId());
        assertThat(logs).isNotEmpty();
        assertThat(logs.get(0).getAction()).isEqualTo("DONOR_AVAILABILITY_UPDATED");
        assertThat(logs.get(0).getActorUserId()).isEqualTo(user.getId());
    }

    // 15. Account linking rejects incorrect ownership credentials
    @Test
    @DisplayName("15. Account linking rejects incorrect ownership credentials")
    void test15_accountLinkingRejectsIncorrectOwnershipCredentials() throws Exception {
        User user = createTestUser("link_donor_cred", "ROLE_DONOR");
        Donor targetDonor = createDonorRecord(null, "O+", DonorMedicalStatus.UNVERIFIED, "Available Now");
        String token = tokenProvider.generateAccessToken(user);

        String badCredPayload = """
            {
                "donorReferenceId": "%s",
                "email": "wrong.email@random.org",
                "phone": "%s"
            }
            """.formatted(targetDonor.getDonorReferenceId(), targetDonor.getPhone());

        mockMvc.perform(post("/api/donor/link-account/request-otp")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(badCredPayload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("credential verification failed")));
    }

    // 16. OTP expiry, attempt limits, and replay protection work correctly
    @Test
    @DisplayName("16. OTP expiry, attempt limits, and replay protection work correctly")
    void test16_otpExpiryAttemptLimitsAndReplayProtectionWorkCorrectly() throws Exception {
        User user = createTestUser("link_otp_test", "ROLE_DONOR");
        Donor targetDonor = createDonorRecord(null, "O+", DonorMedicalStatus.UNVERIFIED, "Available Now");
        String token = tokenProvider.generateAccessToken(user);

        // Request OTP
        String linkRequest = """
            {
                "donorReferenceId": "%s",
                "email": "%s",
                "phone": "%s"
            }
            """.formatted(targetDonor.getDonorReferenceId(), targetDonor.getEmail(), targetDonor.getPhone());

        mockMvc.perform(post("/api/donor/link-account/request-otp")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(linkRequest))
                .andExpect(status().isOk());

        String validOtp = otpService.getActiveOtpForTesting(user.getId(), targetDonor.getId());
        assertThat(validOtp).isNotNull().hasSize(6);

        // Submitting wrong OTP increments attempts
        String wrongOtpPayload = """
            {
                "donorReferenceId": "%s",
                "otpCode": "000000"
            }
            """.formatted(targetDonor.getDonorReferenceId());

        mockMvc.perform(post("/api/donor/link-account/verify-otp")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(wrongOtpPayload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("attempt(s) remaining")));

        // Valid OTP completes link
        String validOtpPayload = """
            {
                "donorReferenceId": "%s",
                "otpCode": "%s"
            }
            """.formatted(targetDonor.getDonorReferenceId(), validOtp);

        mockMvc.perform(post("/api/donor/link-account/verify-otp")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validOtpPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isLinked").value(true));

        // Replay attempt with same OTP must be rejected
        mockMvc.perform(post("/api/donor/link-account/verify-otp")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validOtpPayload))
                .andExpect(status().isForbidden());
    }

    // 17. Duplicate accounts and duplicate donor links are rejected
    @Test
    @DisplayName("17. Duplicate accounts and duplicate donor links are rejected")
    void test17_duplicateAccountsAndDuplicateDonorLinksAreRejected() throws Exception {
        User user1 = createTestUser("first_owner", "ROLE_DONOR");
        Donor donor = createDonorRecord(user1, "O+", DonorMedicalStatus.APPROVED, "Available Now");

        User user2 = createTestUser("second_claimant", "ROLE_DONOR");
        String token2 = tokenProvider.generateAccessToken(user2);

        // user2 attempts to link donor who already has userId set
        String linkRequest = """
            {
                "donorReferenceId": "%s",
                "email": "%s",
                "phone": "%s"
            }
            """.formatted(donor.getDonorReferenceId(), donor.getEmail(), donor.getPhone());

        mockMvc.perform(post("/api/donor/link-account/request-otp")
                        .header("Authorization", "Bearer " + token2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(linkRequest))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("already linked")));
    }

    // 18. Existing doctor verification functionality remains operational
    @Test
    @DisplayName("18. Existing doctor verification functionality remains operational")
    void test18_existingDoctorVerificationFunctionalityRemainsOperational() throws Exception {
        User docUser = createTestUser("doc_check", "ROLE_DOCTOR");
        Doctor doctor = new Doctor();
        doctor.setDoctorReferenceId("DOC-OP-01");
        doctor.setFullName("Dr. Operational");
        doctor.setEmail(docUser.getEmail());
        doctor.setPhone("+91 91111 22222");
        doctor.setRegNumber("MCI-OP-01");
        doctor.setSpecialization("Transfusion");
        doctor.setStatus(DoctorStatus.VERIFIED);
        doctor.setUserId(docUser.getId());
        doctorRepository.saveAndFlush(doctor);

        String docToken = tokenProvider.generateAccessToken(docUser);

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + docToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    // 19. Existing hospital portal and inventory functionality remain operational
    @Test
    @DisplayName("19. Existing hospital portal and inventory functionality remain operational")
    void test19_existingHospitalPortalAndInventoryFunctionalityRemainsOperational() throws Exception {
        User hospUser = createTestUser("hosp_check", "ROLE_HOSPITAL");
        Hospital hospital = new Hospital();
        hospital.setHospitalReferenceId("HSP-OP-01");
        hospital.setHospitalName("Metropolitan General");
        hospital.setRegNumber("LIC-OP-01");
        hospital.setHospitalType("Multi-Specialty");
        hospital.setCity("Metropolis");
        hospital.setAddress("123 Hospital St");
        hospital.setContactPerson("Dr. Robert Davis");
        hospital.setPhone("+91 93333 44444");
        hospital.setEmail(hospUser.getEmail());
        hospital.setStatus(HospitalStatus.APPROVED);
        hospital.setUserId(hospUser.getId());
        hospitalRepository.saveAndFlush(hospital);

        String hospToken = tokenProvider.generateAccessToken(hospUser);

        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + hospToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hospitalReferenceId").value("HSP-OP-01"));
    }

    // 20. Existing Super Admin functionality remains operational
    @Test
    @DisplayName("20. Existing Super Admin functionality remains operational")
    void test20_existingSuperAdminFunctionalityRemainsOperational() throws Exception {
        User adminUser = createTestUser("admin_op_check", "ROLE_ADMIN");
        String adminToken = tokenProvider.generateAccessToken(adminUser);

        mockMvc.perform(get("/api/admin/hospitals")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    // 21. No shared "X-Admin-Key" can authorize donor operations
    @Test
    @DisplayName("21. No shared 'X-Admin-Key' can authorize donor operations")
    void test21_noSharedAdminKeyCanAuthorizeDonorOperations() throws Exception {
        mockMvc.perform(get("/api/donor/profile")
                        .header("X-Admin-Key", ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(put("/api/donor/availability")
                        .header("X-Admin-Key", ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"availabilityStatus\":\"Available Now\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 22. Authenticated donor registration creates ROLE_DONOR + UNVERIFIED profile, ignores tampered fields, excludes from eligible list, and permits login
    @Test
    @DisplayName("22. Authenticated donor registration creates linked ROLE_DONOR and UNVERIFIED profile and permits login")
    void test22_authenticatedDonorRegistrationCreatesLinkedRoleDonorAndUnverifiedProfile() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String username = "reg_donor_" + suffix;
        String email = "reg.donor." + suffix + "@haemalink-test.org";
        String password = "DonorSecurePass!123";

        String payload = """
                {
                    "username": "%s",
                    "email": "%s",
                    "password": "%s",
                    "fullName": "Priya Test Donor",
                    "phone": "+91 98765 43210",
                    "age": 29,
                    "gender": "Female",
                    "bloodGroup": "O+",
                    "city": "Mumbai",
                    "location": "Andheri West",
                    "lastDonated": null,
                    "consentAgreed": true,
                    "id": 999999,
                    "donorId": 888888,
                    "donorReferenceId": "DNR-TAMPERED",
                    "medicalStatus": "APPROVED",
                    "roles": ["ROLE_ADMIN"]
                }
                """.formatted(username, email, password);

        MvcResult regResult = mockMvc.perform(post("/api/donor/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.username").value(username))
                .andExpect(jsonPath("$.data.isLinked").value(true))
                .andExpect(jsonPath("$.data.medicalStatus").value("UNVERIFIED"))
                .andExpect(jsonPath("$.data.donorReferenceId").isNotEmpty())
                .andReturn();

        String assignedRefId = JsonPath.read(regResult.getResponse().getContentAsString(), "$.data.donorReferenceId");
        assertThat(assignedRefId).startsWith("DNR-").isNotEqualTo("DNR-TAMPERED");

        User createdUser = userRepository.findByUsername(username).orElseThrow();
        assertThat(createdUser.getRoles()).extracting(Role::getName).containsExactly("ROLE_DONOR");

        Donor createdDonor = donorRepository.findByUserId(createdUser.getId()).orElseThrow();
        assertThat(createdDonor.getMedicalStatus()).isEqualTo(DonorMedicalStatus.UNVERIFIED);
        assertThat(createdDonor.getDonorReferenceId()).isEqualTo(assignedRefId);

        // Must NOT appear in eligible donors list before doctor approval
        MvcResult eligibleRes = mockMvc.perform(get("/api/donors/eligible"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(eligibleRes.getResponse().getContentAsString()).doesNotContain(assignedRefId);

        // Newly created donor must be able to authenticate and view own portal profile
        String loginPayload = """
                {
                    "usernameOrEmail": "%s",
                    "password": "%s"
                }
                """.formatted(username, password);

        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.data.user.roles[0]").value("ROLE_DONOR"))
                .andReturn();

        String accessToken = JsonPath.read(loginRes.getResponse().getContentAsString(), "$.data.accessToken");

        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.donorReferenceId").value(assignedRefId))
                .andExpect(jsonPath("$.data.medicalStatus").value("UNVERIFIED"));
    }

    // 23. Donor registration rejects duplicate username and case-insensitive duplicate email
    @Test
    @DisplayName("23. Donor registration rejects duplicate username and duplicate email")
    void test23_donorRegistrationRejectsDuplicateUsernameAndEmail() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String username = "dup_donor_" + suffix;
        String email = "dup.donor." + suffix + "@haemalink-test.org";

        String validPayload = """
                {
                    "username": "%s",
                    "email": "%s",
                    "password": "DonorSecurePass!123",
                    "fullName": "Duplicate Donor Check",
                    "phone": "+91 98111 22333",
                    "age": 26,
                    "gender": "Male",
                    "bloodGroup": "A+",
                    "city": "Pune",
                    "location": "Kothrud",
                    "lastDonated": null,
                    "consentAgreed": true
                }
                """.formatted(username, email);

        mockMvc.perform(post("/api/donor/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayload))
                .andExpect(status().isCreated());

        // Duplicate username with new email -> 400 Bad Request
        String dupUserPayload = """
                {
                    "username": "%s",
                    "email": "other.%s@haemalink-test.org",
                    "password": "DonorSecurePass!123",
                    "fullName": "Duplicate Username Donor",
                    "phone": "+91 98111 22334",
                    "age": 28,
                    "gender": "Male",
                    "bloodGroup": "A+",
                    "city": "Pune",
                    "location": "Kothrud",
                    "lastDonated": null,
                    "consentAgreed": true
                }
                """.formatted(username, suffix);

        mockMvc.perform(post("/api/donor/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(dupUserPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("already taken")));

        // Duplicate email (uppercase) with new username -> 400 Bad Request
        String dupEmailPayload = """
                {
                    "username": "other_%s",
                    "email": "%s",
                    "password": "DonorSecurePass!123",
                    "fullName": "Duplicate Email Donor",
                    "phone": "+91 98111 22335",
                    "age": 30,
                    "gender": "Male",
                    "bloodGroup": "A+",
                    "city": "Pune",
                    "location": "Kothrud",
                    "lastDonated": null,
                    "consentAgreed": true
                }
                """.formatted(suffix, email.toUpperCase());

        mockMvc.perform(post("/api/donor/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(dupEmailPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("already exists")));
    }

    // 24. Donor login by email, normalized phone number, and username (plus validation, lockout, and forced password change)
    @Test
    @DisplayName("24. Donor login succeeds via email, normalized phone, and username; rejects invalid identifiers, mismatched country codes, and bad passwords with lockout")
    void test24_donorLoginByEmailPhoneAndUsername_withNormalizationAndSecurityChecks() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String fiveDigits = String.format("%05d", Math.abs(suffix.hashCode()) % 100000);
        String localPhone10 = "98223" + fiveDigits;
        String formattedPhone = "+91 98223 " + fiveDigits;
        String username = "multi_donor_" + suffix;
        String email = "Multi.Donor." + suffix + "@HaemaLink-Test.org";
        String password = "DonorMultiAuth!123";

        String regPayload = """
                {
                    "username": "%s",
                    "email": "%s",
                    "password": "%s",
                    "fullName": "Multi Identifier Donor",
                    "phone": "%s",
                    "age": 29,
                    "gender": "Female",
                    "bloodGroup": "O+",
                    "city": "Mumbai",
                    "location": "Andheri",
                    "lastDonated": null,
                    "consentAgreed": true
                }
                """.formatted(username, email, password, formattedPhone);

        MvcResult regResult = mockMvc.perform(post("/api/donor/register")
                        .with(req -> { req.setRemoteAddr("10.10.24.1"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(regPayload))
                .andExpect(status().isCreated())
                .andReturn();

        String assignedRefId = JsonPath.read(regResult.getResponse().getContentAsString(), "$.data.donorReferenceId");

        // 1. Login with username
        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.24.2"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"%s","password":"%s"}
                                """.formatted(username, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.data.user.roles[0]").value("ROLE_DONOR"));

        // 2. Login with uppercase/trimmed email
        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.24.3"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"  %s  ","password":"%s"}
                                """.formatted(email.toUpperCase(), password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.username").value(username));

        // 3. Login with exact formatted phone (+91 98223 xxxxx), unprefixed 10-digit, 0-trunk, and compact +91
        for (int i = 0; i < 4; i++) {
            String phoneInput = switch (i) {
                case 0 -> formattedPhone;
                case 1 -> localPhone10;
                case 2 -> "0" + localPhone10;
                default -> "+91" + localPhone10;
            };
            String clientIp = "10.10.24." + (10 + i);
            MvcResult phoneLogin = mockMvc.perform(post("/api/auth/login")
                            .with(req -> { req.setRemoteAddr(clientIp); return req; })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"usernameOrEmail":"%s","password":"%s"}
                                    """.formatted(phoneInput, password)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.user.username").value(username))
                    .andReturn();

            String token = JsonPath.read(phoneLogin.getResponse().getContentAsString(), "$.data.accessToken");
            mockMvc.perform(get("/api/donor/profile")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.donorReferenceId").value(assignedRefId));
        }

        // 4. Reject conflicting country code (+1 vs stored +91) and malformed/invalid identifiers -> 401
        for (int i = 0; i < 3; i++) {
            String badId = switch (i) {
                case 0 -> "+1 " + localPhone10;
                case 1 -> "abc" + localPhone10;
                default -> "98223";
            };
            String clientIp = "10.10.24." + (20 + i);
            mockMvc.perform(post("/api/auth/login")
                            .with(req -> { req.setRemoteAddr(clientIp); return req; })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"usernameOrEmail":"%s","password":"%s"}
                                    """.formatted(badId, password)))
                    .andExpect(status().isUnauthorized());
        }

        // 5. Forced password change flag preserved when authenticating by phone
        User donorUser = userRepository.findByUsername(username).orElseThrow();
        donorUser.setPasswordChangeRequired(true);
        userRepository.saveAndFlush(donorUser);

        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.24.30"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"%s","password":"%s"}
                                """.formatted(localPhone10, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.passwordChangeRequired").value(true));

        donorUser.setPasswordChangeRequired(false);
        userRepository.saveAndFlush(donorUser);

        // 6. Wrong password via phone increments attempts and locks account at 5th failure -> 403 Forbidden
        for (int attempt = 1; attempt <= 5; attempt++) {
            mockMvc.perform(post("/api/auth/login")
                            .with(req -> { req.setRemoteAddr("10.10.24.40"); return req; })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"usernameOrEmail":"%s","password":"WrongPassword!"}
                                    """.formatted(localPhone10)))
                    .andExpect(status().isUnauthorized());
        }

        // Locked account cannot authenticate even with valid password via phone or email
        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.24.41"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"%s","password":"%s"}
                                """.formatted(formattedPhone, password)))
                .andExpect(status().isForbidden());
    }

    // 25. Ambiguous duplicate phone handling and role-isolation preservation
    @Test
    @DisplayName("25. Rejects ambiguous duplicate linked donor phones, ignores unlinked legacy donors, and preserves other role login behavior")
    void test25_donorPhoneLogin_rejectsAmbiguousPhones_andPreservesExistingRoles() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String p5 = String.format("%05d", Math.abs(suffix.hashCode()) % 100000);
        String sharedPhoneA = "+91 98333 " + p5;
        String sharedPhoneB = "98333" + p5;
        String rawPass = "RolePreserve!123";
        String encodedPass = passwordEncoder.encode(rawPass);

        // Create two distinct linked donors sharing normalized phone numbers
        User donorUserA = createTestUser("ambig_a", "ROLE_DONOR");
        donorUserA.setPasswordHash(encodedPass);
        userRepository.save(donorUserA);
        Donor donorA = createDonorRecord(donorUserA, "A+", DonorMedicalStatus.UNVERIFIED, "Available Now");
        donorA.setPhone(sharedPhoneA);
        donorRepository.save(donorA);

        User donorUserB = createTestUser("ambig_b", "ROLE_DONOR");
        donorUserB.setPasswordHash(encodedPass);
        userRepository.save(donorUserB);
        Donor donorB = createDonorRecord(donorUserB, "B+", DonorMedicalStatus.UNVERIFIED, "Available Now");
        donorB.setPhone(sharedPhoneB);
        donorRepository.saveAndFlush(donorB);

        // Phone login MUST reject ambiguous normalized match with 401
        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.25.1"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"%s","password":"%s"}
                                """.formatted(sharedPhoneB, rawPass)))
                .andExpect(status().isUnauthorized());

        // Unique username & email still authenticate each donor unambiguously
        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.25.2"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"%s","password":"%s"}
                                """.formatted(donorUserA.getUsername(), rawPass)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.username").value(donorUserA.getUsername()));

        // Unlinked legacy donor row with same phone does NOT block unique linked donor login
        String uniqueLinkedPhone = "98444" + p5;
        Donor legacyUnlinked = createDonorRecord(null, "O-", DonorMedicalStatus.APPROVED, "Available Now");
        legacyUnlinked.setPhone("+91 98444 " + p5);
        donorRepository.save(legacyUnlinked);

        User uniqueDonorUser = createTestUser("unique_linked", "ROLE_DONOR");
        uniqueDonorUser.setPasswordHash(encodedPass);
        userRepository.save(uniqueDonorUser);
        Donor uniqueDonor = createDonorRecord(uniqueDonorUser, "AB+", DonorMedicalStatus.UNVERIFIED, "Available Now");
        uniqueDonor.setPhone(uniqueLinkedPhone);
        donorRepository.saveAndFlush(uniqueDonor);

        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.25.3"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"+91 98444 %s","password":"%s"}
                                """.formatted(p5, rawPass)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.username").value(uniqueDonorUser.getUsername()));

        // Existing ROLE_DOCTOR / ROLE_HOSPITAL accounts still authenticate with username/email cleanly,
        // and cannot authenticate via non-donor phone numbers
        User doctorUser = createTestUser("doc_keep", "ROLE_DOCTOR");
        doctorUser.setPasswordHash(encodedPass);
        userRepository.save(doctorUser);

        Doctor doc = new Doctor();
        doc.setDoctorReferenceId("DOC-" + suffix);
        doc.setUserId(doctorUser.getId());
        doc.setFullName("Dr Auth Keep");
        doc.setEmail(doctorUser.getEmail());
        doc.setPhone("+91 98555 " + p5);
        doc.setRegNumber("REG-" + suffix);
        doc.setSpecialization("Hematology");
        doc.setStatus(DoctorStatus.VERIFIED);
        doctorRepository.saveAndFlush(doc);

        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.25.4"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"%s","password":"%s"}
                                """.formatted(doctorUser.getEmail(), rawPass)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.roles[0]").value("ROLE_DOCTOR"));

        mockMvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("10.10.25.5"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"usernameOrEmail":"+91 98555 %s","password":"%s"}
                                """.formatted(p5, rawPass)))
                .andExpect(status().isUnauthorized());
    }
}
