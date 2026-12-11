package com.haemalink.backend.controller;

import com.haemalink.backend.dto.auth.DoctorLinkAccountRequestDto;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.*;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.security.PublicEndpointRateLimitingFilter;
import com.haemalink.backend.support.TestDonors;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Phase 4.3 Mandatory Security Test Suite:
 * 1. doctor endpoints reject requests without JWT (401)
 * 2. doctor endpoints reject requests with X-Admin-Key alone (401)
 * 3. doctor endpoints reject invalid JWT (401)
 * 4. doctor endpoints reject non-doctor JWT (e.g. ROLE_DONOR) (403)
 * 5. doctor endpoints reject ROLE_ADMIN without doctor role (403)
 * 6. doctor endpoints allow valid ROLE_DOCTOR JWT
 * 7. unlinked doctor cannot view verification queue (403)
 * 8. unverified doctor cannot view verification queue (403)
 * 9. unverified doctor cannot record verification decisions (403)
 * 10. verified doctor can view queue and record decisions
 * 11. verification decision records authenticated doctor's actor_user_id
 * 12. doctor cannot record decision with mismatched path doctor ID (spoofing attempt rejected)
 * 13. account linking rejects incorrect medical credentials
 * 14. account linking succeeds with matching credentials and links user_id
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class DoctorSecurityTest {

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
    private DoctorRepository doctorRepository;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private DonorVerificationEventRepository eventRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private PublicEndpointRateLimitingFilter rateLimitingFilter;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
        rateLimitingFilter.clearRateLimitCache();
    }

    private User createTestUser(String usernamePrefix, String roleName) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName(roleName)
                .orElseGet(() -> roleRepository.save(new Role(roleName, roleName)));

        User user = new User();
        user.setUsername(usernamePrefix + "_" + suffix);
        user.setEmail(usernamePrefix + "." + suffix + "@haemalink-test.org");
        user.setPasswordHash("hashed_pwd_for_test");
        user.setFullName("Dr. Test " + suffix);
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(role);
        return userRepository.save(user);
    }

    private Doctor createDoctorRecord(User linkedUser, DoctorStatus status) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Doctor doctor = new Doctor();
        doctor.setDoctorReferenceId("DOC-" + suffix.toUpperCase());
        doctor.setFullName("Dr. Clinical " + suffix);
        doctor.setEmail(linkedUser != null ? linkedUser.getEmail() : "doc." + suffix + "@hospital.org");
        doctor.setPhone("+91 98765 " + suffix.substring(0, 5));
        doctor.setRegNumber("MCI-" + suffix.toUpperCase());
        doctor.setSpecialization("Transfusion Medicine");
        doctor.setStatus(status);
        if (linkedUser != null) {
            doctor.setUserId(linkedUser.getId());
        }
        if (status == DoctorStatus.VERIFIED) {
            doctor.setVerifiedAt(LocalDateTime.now());
        }
        return doctorRepository.saveAndFlush(doctor);
    }

    private Donor createTestDonor() {
        Donor donor = TestDonors.newDonor("Available Now");
        return donorRepository.saveAndFlush(donor);
    }

    @Test
    @DisplayName("1. Doctor endpoints reject requests without JWT (401)")
    void testDoctorEndpointsRejectWithoutJwt() throws Exception {
        mockMvc.perform(get("/api/doctors/verification-queue"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/doctors/profile"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(post("/api/doctors/link-account")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("2. Doctor endpoints reject requests with X-Admin-Key alone (401)")
    void testDoctorEndpointsRejectWithAdminKeyAlone() throws Exception {
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("X-Admin-Key", ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/doctors/profile")
                        .header("X-Admin-Key", ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("3. Doctor endpoints reject invalid JWT (401)")
    void testDoctorEndpointsRejectInvalidJwt() throws Exception {
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer invalid.tampered.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("4. Doctor endpoints reject non-doctor JWT e.g. ROLE_DONOR (403)")
    void testDoctorEndpointsRejectNonDoctorJwt() throws Exception {
        User donorUser = createTestUser("donor_user", "ROLE_DONOR");
        String jwt = tokenProvider.generateAccessToken(donorUser);

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("5. Doctor endpoints reject ROLE_ADMIN without doctor role (403)")
    void testDoctorEndpointsRejectRoleAdminWithoutDoctorRole() throws Exception {
        User adminUser = createTestUser("admin_user", "ROLE_ADMIN");
        String jwt = tokenProvider.generateAccessToken(adminUser);

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("6. Doctor endpoints allow valid ROLE_DOCTOR JWT")
    void testDoctorEndpointsAllowValidRoleDoctorJwt() throws Exception {
        User docUser = createTestUser("doc_user", "ROLE_DOCTOR");
        createDoctorRecord(docUser, DoctorStatus.VERIFIED);
        String jwt = tokenProvider.generateAccessToken(docUser);

        mockMvc.perform(get("/api/doctors/profile")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.isLinked").value(true));

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("7. Unlinked doctor cannot view verification queue (403)")
    void testUnlinkedDoctorCannotViewVerificationQueue() throws Exception {
        User unlinkedDocUser = createTestUser("unlinked_doc", "ROLE_DOCTOR");
        String jwt = tokenProvider.generateAccessToken(unlinkedDocUser);

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("not linked")));
    }

    @Test
    @DisplayName("8. Unverified doctor cannot view verification queue (403)")
    void testUnverifiedDoctorCannotViewVerificationQueue() throws Exception {
        User pendingDocUser = createTestUser("pending_doc", "ROLE_DOCTOR");
        createDoctorRecord(pendingDocUser, DoctorStatus.PENDING);
        String jwt = tokenProvider.generateAccessToken(pendingDocUser);

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("verified doctors")));
    }

    @Test
    @DisplayName("9. Unverified doctor cannot record verification decisions (403)")
    void testUnverifiedDoctorCannotRecordVerificationDecisions() throws Exception {
        User pendingDocUser = createTestUser("pending_doc_dec", "ROLE_DOCTOR");
        Doctor doctor = createDoctorRecord(pendingDocUser, DoctorStatus.PENDING);
        Donor donor = createTestDonor();
        String jwt = tokenProvider.generateAccessToken(pendingDocUser);

        mockMvc.perform(post("/api/doctors/{doctorRef}/donors/{donorRef}/verification",
                        doctor.getDoctorReferenceId(), donor.getDonorReferenceId())
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Attempting approval while pending\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getMedicalStatus()).isEqualTo(DonorMedicalStatus.UNVERIFIED);
    }

    @Test
    @DisplayName("10. Verified doctor can view queue and record decisions")
    void testVerifiedDoctorCanViewQueueAndRecordDecisions() throws Exception {
        User docUser = createTestUser("verified_doc", "ROLE_DOCTOR");
        Doctor doctor = createDoctorRecord(docUser, DoctorStatus.VERIFIED);
        Donor donor = createTestDonor();
        String jwt = tokenProvider.generateAccessToken(docUser);

        // Can view queue
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Can record decision
        mockMvc.perform(post("/api/doctors/donors/{donorRef}/verification", donor.getDonorReferenceId())
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Medically fit for whole blood donation\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.medicalStatus").value("APPROVED"))
                .andExpect(jsonPath("$.data.doctorReferenceId").value(doctor.getDoctorReferenceId()));

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getMedicalStatus()).isEqualTo(DonorMedicalStatus.APPROVED);
        assertThat(reloaded.getMedicalReviewedBy()).isEqualTo(doctor.getId());
    }

    @Test
    @DisplayName("11. Verification decision records authenticated doctor actor_user_id")
    void testVerificationDecisionRecordsAuthenticatedDoctorActorUserId() throws Exception {
        User docUser = createTestUser("audit_doc", "ROLE_DOCTOR");
        Doctor doctor = createDoctorRecord(docUser, DoctorStatus.VERIFIED);
        Donor donor = createTestDonor();
        String jwt = tokenProvider.generateAccessToken(docUser);

        mockMvc.perform(post("/api/doctors/donors/{donorRef}/verification", donor.getDonorReferenceId())
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Recording actor user id check\"}"))
                .andExpect(status().isOk());

        List<DonorVerificationEvent> events = eventRepository.findByDonorIdOrderByCreatedAtDesc(donor.getId());
        assertThat(events).isNotEmpty();
        DonorVerificationEvent event = events.get(0);
        assertThat(event.getDoctorId()).isEqualTo(doctor.getId());
        assertThat(event.getActorUserId()).isEqualTo(docUser.getId());
    }

    @Test
    @DisplayName("12. Doctor cannot record decision with mismatched path doctor ID (spoofing attempt rejected)")
    void testDoctorCannotRecordDecisionWithMismatchedPathDoctorId() throws Exception {
        User docAUser = createTestUser("doc_a", "ROLE_DOCTOR");
        Doctor doctorA = createDoctorRecord(docAUser, DoctorStatus.VERIFIED);

        User docBUser = createTestUser("doc_b", "ROLE_DOCTOR");
        Doctor doctorB = createDoctorRecord(docBUser, DoctorStatus.VERIFIED);

        Donor donor = createTestDonor();
        String jwtA = tokenProvider.generateAccessToken(docAUser);

        // Doctor A attempts to record decision using Doctor B's reference in path
        mockMvc.perform(post("/api/doctors/{doctorRef}/donors/{donorRef}/verification",
                        doctorB.getDoctorReferenceId(), donor.getDonorReferenceId())
                        .header("Authorization", "Bearer " + jwtA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Spoofing attempt\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("cannot record clinical verification decisions on behalf of another doctor")));
    }

    @Test
    @DisplayName("13. Account linking rejects incorrect medical credentials")
    void testAccountLinkingRejectsIncorrectMedicalCredentials() throws Exception {
        User docUser = createTestUser("unlinked_doc_link", "ROLE_DOCTOR");
        Doctor doctor = createDoctorRecord(null, DoctorStatus.PENDING); // Unlinked doctor record
        String jwt = tokenProvider.generateAccessToken(docUser);

        // Wrong regNumber
        String wrongRegPayload = """
            {
                "doctorReferenceId": "%s",
                "regNumber": "MCI-WRONG-REG",
                "email": "%s",
                "phone": "%s"
            }
            """.formatted(doctor.getDoctorReferenceId(), doctor.getEmail(), doctor.getPhone());

        mockMvc.perform(post("/api/doctors/link-account")
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(wrongRegPayload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("verification failed")));

        // Wrong phone
        String wrongPhonePayload = """
            {
                "doctorReferenceId": "%s",
                "regNumber": "%s",
                "email": "%s",
                "phone": "+91 99999 00000"
            }
            """.formatted(doctor.getDoctorReferenceId(), doctor.getRegNumber(), doctor.getEmail());

        mockMvc.perform(post("/api/doctors/link-account")
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(wrongPhonePayload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("14. Account linking succeeds with matching credentials and links user_id")
    void testAccountLinkingSucceedsWithMatchingCredentials() throws Exception {
        User docUser = createTestUser("linking_doc_success", "ROLE_DOCTOR");
        Doctor doctor = createDoctorRecord(null, DoctorStatus.PENDING); // Unlinked doctor record
        String jwt = tokenProvider.generateAccessToken(docUser);

        String validPayload = """
            {
                "doctorReferenceId": "%s",
                "regNumber": "%s",
                "email": "%s",
                "phone": "%s"
            }
            """.formatted(doctor.getDoctorReferenceId(), doctor.getRegNumber(), doctor.getEmail(), doctor.getPhone());

        mockMvc.perform(post("/api/doctors/link-account")
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.isLinked").value(true))
                .andExpect(jsonPath("$.data.doctorReferenceId").value(doctor.getDoctorReferenceId()));

        Doctor linkedDoctor = doctorRepository.findById(doctor.getId()).orElseThrow();
        assertThat(linkedDoctor.getUserId()).isEqualTo(docUser.getId());
    }

    private Hospital createHospital(User linkedUser, HospitalStatus status) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Hospital hospital = new Hospital();
        hospital.setHospitalReferenceId("HSP-" + suffix.toUpperCase());
        hospital.setHospitalName("Hospital " + suffix);
        hospital.setRegNumber("LIC-" + suffix.toUpperCase());
        hospital.setHospitalType("Multi-Specialty");
        hospital.setCity("Mumbai");
        hospital.setAddress("100 Clinical Avenue");
        hospital.setContactPerson("Dr. Director");
        hospital.setPhone("+91 22 4000 " + suffix.substring(0, 4));
        hospital.setEmail(linkedUser != null ? linkedUser.getEmail() : "hosp." + suffix + "@clinic.org");
        hospital.setBloodBankAvailable(true);
        hospital.setStatus(status);
        if (linkedUser != null) {
            hospital.setUserId(linkedUser.getId());
        }
        if (status == HospitalStatus.APPROVED) {
            hospital.setReviewedAt(LocalDateTime.now());
        }
        return hospitalRepository.saveAndFlush(hospital);
    }

    @Test
    @DisplayName("15. Doctor registration under APPROVED hospital creates PENDING ROLE_DOCTOR, ignores spoofed fields, and logs audit")
    void testDoctorRegistrationUnderApprovedHospital_succeedsWithPendingAndIgnoresSpoofing() throws Exception {
        Hospital approvedHospital = createHospital(null, HospitalStatus.APPROVED);
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String username = "step9_doc_" + suffix;
        String email = "Step9.Doc." + suffix + "@Hospital.ORG";
        String regNumber = "MCI-S9-" + suffix.toUpperCase();

        String payload = """
            {
                "username": "%s",
                "email": "%s",
                "password": "DocPassword!123",
                "fullName": "Dr. Step Nine",
                "phone": "+91 98765 43210",
                "regNumber": "%s",
                "specialization": "Transfusion Medicine",
                "hospitalId": %d,
                "id": 99999,
                "doctorReferenceId": "DOC-SPOOF",
                "status": "VERIFIED",
                "roles": ["ROLE_ADMIN"]
            }
            """.formatted(username, email, regNumber, approvedHospital.getId());

        MvcResult res = mockMvc.perform(post("/api/doctors/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.hospitalId").value(approvedHospital.getId()))
                .andExpect(jsonPath("$.data.doctorReferenceId").value(org.hamcrest.Matchers.not("DOC-SPOOF")))
                .andReturn();

        String docRef = JsonPath.read(res.getResponse().getContentAsString(), "$.data.doctorReferenceId");

        User savedUser = userRepository.findByUsername(username).orElseThrow();
        assertThat(savedUser.getRoles()).extracting(Role::getName).containsExactly("ROLE_DOCTOR");

        Doctor savedDoctor = doctorRepository.findByDoctorReferenceId(docRef).orElseThrow();
        assertThat(savedDoctor.getStatus()).isEqualTo(DoctorStatus.PENDING);
        assertThat(savedDoctor.getVerifiedAt()).isNull();
        assertThat(savedDoctor.getHospitalId()).isEqualTo(approvedHospital.getId());
        assertThat(savedDoctor.getUserId()).isEqualTo(savedUser.getId());

        List<AdminAuditLog> logs = auditLogRepository.findByTargetIdOrderByCreatedAtDesc(docRef);
        assertThat(logs).isNotEmpty();
        assertThat(logs.get(0).getAction()).isEqualTo("DOCTOR_ACCOUNT_REGISTERED");
    }

    @Test
    @DisplayName("16. Doctor registration rejects missing, nonexistent, PENDING, REJECTED, and SUSPENDED hospital IDs")
    void testDoctorRegistrationRejectsMissingNonexistentAndNonApprovedHospitals() throws Exception {
        Hospital pendingHosp = createHospital(null, HospitalStatus.PENDING);
        Hospital rejectedHosp = createHospital(null, HospitalStatus.REJECTED);
        Hospital suspendedHosp = createHospital(null, HospitalStatus.SUSPENDED);

        long initialUserCount = userRepository.count();
        long initialDoctorCount = doctorRepository.count();

        // Missing hospitalId (@NotNull)
        String missingHospPayload = """
            {
                "username": "doc_missing_%s",
                "email": "missing.%s@hosp.org",
                "password": "DocPassword!123",
                "fullName": "Dr. Missing Hosp",
                "phone": "+91 9876543210",
                "regNumber": "MCI-MISS-%s",
                "specialization": "Hematology"
            }
            """.formatted(UUID.randomUUID().toString().substring(0, 6), UUID.randomUUID().toString().substring(0, 6), UUID.randomUUID().toString().substring(0, 6));

        mockMvc.perform(post("/api/doctors/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(missingHospPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // Nonexistent, PENDING, REJECTED, and SUSPENDED hospitalIds
        for (Long badHospitalId : List.of(999999999L, pendingHosp.getId(), rejectedHosp.getId(), suspendedHosp.getId())) {
            rateLimitingFilter.clearRateLimitCache();
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            String payload = """
                {
                    "username": "doc_bad_%s",
                    "email": "bad.%s@hosp.org",
                    "password": "DocPassword!123",
                    "fullName": "Dr. Blocked Hosp",
                    "phone": "+91 9876543210",
                    "regNumber": "MCI-BAD-%s",
                    "specialization": "Hematology",
                    "hospitalId": %d
                }
                """.formatted(suffix, suffix, suffix, badHospitalId);

            mockMvc.perform(post("/api/doctors/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.success").value(false));
        }

        assertThat(userRepository.count()).isEqualTo(initialUserCount);
        assertThat(doctorRepository.count()).isEqualTo(initialDoctorCount);
    }

    @Test
    @DisplayName("17. Doctor registration rejects case-insensitive duplicate username, email, and regNumber")
    void testDoctorRegistrationRejectsCaseInsensitiveDuplicates() throws Exception {
        Hospital approvedHospital = createHospital(null, HospitalStatus.APPROVED);
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String baseUser = "doc_dup_" + suffix;
        String baseEmail = "doc.dup." + suffix + "@hospital.org";
        String baseReg = "MCI-DUP-" + suffix.toUpperCase();

        String initial = """
            {
                "username": "%s",
                "email": "%s",
                "password": "DocPassword!123",
                "fullName": "Dr. Primary",
                "phone": "+91 9876543210",
                "regNumber": "%s",
                "specialization": "Hematology",
                "hospitalId": %d
            }
            """.formatted(baseUser, baseEmail, baseReg, approvedHospital.getId());

        mockMvc.perform(post("/api/auth/register-doctor")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(initial))
                .andExpect(status().isCreated());

        // Case-insensitive duplicate username
        mockMvc.perform(post("/api/doctors/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"username":"%s","email":"alt.%s@hosp.org","password":"DocPassword!123","fullName":"Dr. Alt","phone":"+91 9876543211","regNumber":"MCI-ALT1-%s","specialization":"Hematology","hospitalId":%d}
                            """.formatted(baseUser.toUpperCase(), suffix, suffix, approvedHospital.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // Case-insensitive duplicate email
        mockMvc.perform(post("/api/doctors/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"username":"alt_email_%s","email":"%s","password":"DocPassword!123","fullName":"Dr. Alt","phone":"+91 9876543212","regNumber":"MCI-ALT2-%s","specialization":"Hematology","hospitalId":%d}
                            """.formatted(suffix, baseEmail.toUpperCase(), suffix, approvedHospital.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // Case-insensitive duplicate regNumber
        mockMvc.perform(post("/api/doctors/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"username":"alt_reg_%s","email":"altreg.%s@hosp.org","password":"DocPassword!123","fullName":"Dr. Alt","phone":"+91 9876543213","regNumber":"%s","specialization":"Hematology","hospitalId":%d}
                            """.formatted(suffix, suffix, baseReg.toLowerCase(), approvedHospital.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("18. Doctor login, inability to self-verify, and Hospital-level verification hierarchy (isolation, audit, verifiedAt)")
    void testHospitalVerificationHierarchy_isolationAuditAndDoctorWorkflow() throws Exception {
        // Setup Approved Hospital A, Approved Hospital B, Pending Hospital C
        User hospAUser = createTestUser("hosp_a", "ROLE_HOSPITAL");
        Hospital hospitalA = createHospital(hospAUser, HospitalStatus.APPROVED);
        String hospAToken = tokenProvider.generateAccessToken(hospAUser);

        User hospBUser = createTestUser("hosp_b", "ROLE_HOSPITAL");
        Hospital hospitalB = createHospital(hospBUser, HospitalStatus.APPROVED);
        String hospBToken = tokenProvider.generateAccessToken(hospBUser);

        User pendingHospUser = createTestUser("hosp_pending", "ROLE_HOSPITAL");
        createHospital(pendingHospUser, HospitalStatus.PENDING);
        String pendingHospToken = tokenProvider.generateAccessToken(pendingHospUser);

        // Register Doctor under Approved Hospital A
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String docUsername = "hier_doc_" + suffix;
        String docPassword = "DocPassword!123";
        MvcResult regRes = mockMvc.perform(post("/api/doctors/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {
                                "username": "%s",
                                "email": "hier.%s@clinic.org",
                                "password": "%s",
                                "fullName": "Dr. Hierarchy Test",
                                "phone": "+91 9876500011",
                                "regNumber": "MCI-HIER-%s",
                                "specialization": "Hematology",
                                "hospitalId": %d
                            }
                            """.formatted(docUsername, suffix, docPassword, suffix, hospitalA.getId())))
                .andExpect(status().isCreated())
                .andReturn();
        String docRef = JsonPath.read(regRes.getResponse().getContentAsString(), "$.data.doctorReferenceId");

        // Doctor logs in -> gets JWT
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"usernameOrEmail":"%s","password":"%s"}
                            """.formatted(docUsername, docPassword)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andReturn();
        String docToken = JsonPath.read(loginRes.getResponse().getContentAsString(), "$.data.accessToken");

        // Doctor cannot self-verify via hospital endpoint or admin endpoint, and cannot review donors while PENDING
        mockMvc.perform(post("/api/hospital/doctors/" + docRef + "/verify")
                        .header("Authorization", "Bearer " + docToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Self verification attempt\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/doctors/" + docRef + "/verify")
                        .header("Authorization", "Bearer " + docToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Self admin verify attempt\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + docToken))
                .andExpect(status().isForbidden());

        // PENDING hospital cannot access /api/hospital/doctors or verify doctors
        mockMvc.perform(get("/api/hospital/doctors")
                        .header("Authorization", "Bearer " + pendingHospToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/hospital/doctors/" + docRef + "/verify")
                        .header("Authorization", "Bearer " + pendingHospToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Pending hospital attempt\"}"))
                .andExpect(status().isForbidden());

        // Hospital B (even though APPROVED) sees empty affiliated list and CANNOT verify or suspend Hospital A's doctor (403)
        MvcResult hospBList = mockMvc.perform(get("/api/hospital/doctors")
                        .header("Authorization", "Bearer " + hospBToken))
                .andExpect(status().isOk())
                .andReturn();
        List<String> hospBDocRefs = JsonPath.read(hospBList.getResponse().getContentAsString(), "$.data[*].doctorReferenceId");
        assertThat(hospBDocRefs).doesNotContain(docRef);

        mockMvc.perform(post("/api/hospital/doctors/" + docRef + "/verify")
                        .header("Authorization", "Bearer " + hospBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Cross hospital attempt\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/hospital/doctors/" + docRef + "/suspend")
                        .header("Authorization", "Bearer " + hospBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Cross hospital suspend attempt\"}"))
                .andExpect(status().isForbidden());

        // Hospital A sees its affiliated doctor and successfully verifies them
        mockMvc.perform(get("/api/hospital/doctors")
                        .header("Authorization", "Bearer " + hospAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].doctorReferenceId").value(docRef))
                .andExpect(jsonPath("$.data[0].status").value("PENDING"));

        mockMvc.perform(post("/api/hospital/doctors/" + docRef + "/verify")
                        .header("Authorization", "Bearer " + hospAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Affiliated medical license verified by Hospital A\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("VERIFIED"))
                .andExpect(jsonPath("$.data.verifiedAt").isNotEmpty());

        Doctor verifiedDoc = doctorRepository.findByDoctorReferenceId(docRef).orElseThrow();
        assertThat(verifiedDoc.getStatus()).isEqualTo(DoctorStatus.VERIFIED);
        assertThat(verifiedDoc.getVerifiedAt()).isNotNull();

        AdminAuditLog verifyAudit = auditLogRepository.findByTargetIdOrderByCreatedAtDesc(docRef).stream()
                .filter(l -> "HOSPITAL_DOCTOR_VERIFIED".equals(l.getAction()))
                .findFirst()
                .orElseThrow();
        assertThat(verifyAudit.getActorUserId()).isEqualTo(hospAUser.getId());

        // Now verified doctor can inspect verification queue and approve a donor
        Donor donor = createTestDonor();
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + docToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/doctors/donors/" + donor.getDonorReferenceId() + "/verification")
                        .header("Authorization", "Bearer " + docToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Eligible donor confirmed\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.medicalStatus").value("APPROVED"));

        // Hospital A can suspend its affiliated doctor, blocking further donor review
        mockMvc.perform(post("/api/hospital/doctors/" + docRef + "/suspend")
                        .header("Authorization", "Bearer " + hospAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Privilege hold\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUSPENDED"));

        AdminAuditLog suspendAudit = auditLogRepository.findByTargetIdOrderByCreatedAtDesc(docRef).stream()
                .filter(l -> "HOSPITAL_DOCTOR_SUSPENDED".equals(l.getAction()))
                .findFirst()
                .orElseThrow();
        assertThat(suspendAudit.getActorUserId()).isEqualTo(hospAUser.getId());

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + docToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("19. Affiliated hospital suspension/rejection/pending blocks VERIFIED doctor queue and donor decisions until reinstated; legacy hospitalId=null remains permitted")
    void test19_hospitalSuspensionRejectionPendingAndReinstatement_controlsVerifiedDoctorAccess() throws Exception {
        User adminUser = createTestUser("g1_admin", "ROLE_ADMIN");
        String adminToken = tokenProvider.generateAccessToken(adminUser);

        Hospital hospital = createHospital(null, HospitalStatus.APPROVED);
        User docUser = createTestUser("g1_doc", "ROLE_DOCTOR");
        Doctor doctor = createDoctorRecord(docUser, DoctorStatus.VERIFIED);
        doctor.setHospitalId(hospital.getId());
        doctorRepository.saveAndFlush(doctor);

        String docToken = tokenProvider.generateAccessToken(docUser);
        Donor donorPendingCheck = createTestDonor();

        // 1. Approved hospital + VERIFIED doctor -> queue and decision succeed
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + docToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/doctors/donors/" + donorPendingCheck.getDonorReferenceId() + "/verification")
                        .header("Authorization", "Bearer " + docToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Baseline check under APPROVED hospital\"}"))
                .andExpect(status().isOk());

        // 2. Super Admin suspends hospital -> VERIFIED doctor is immediately blocked (403) on queue & decision
        mockMvc.perform(post("/api/admin/hospitals/" + hospital.getHospitalReferenceId() + "/suspend")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Compliance audit suspension\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUSPENDED"));

        Donor blockedDonor = createTestDonor();
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + docToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(post("/api/doctors/donors/" + blockedDonor.getDonorReferenceId() + "/verification")
                        .header("Authorization", "Bearer " + docToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Attempt while hospital suspended\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        assertThat(donorRepository.findById(blockedDonor.getId()).orElseThrow().getMedicalStatus())
                .isEqualTo(DonorMedicalStatus.UNVERIFIED);

        // 3. REJECTED and PENDING hospital states also block queue & decision (403)
        for (HospitalStatus blockedStatus : List.of(HospitalStatus.REJECTED, HospitalStatus.PENDING)) {
            hospital.setStatus(blockedStatus);
            hospitalRepository.saveAndFlush(hospital);

            mockMvc.perform(get("/api/doctors/verification-queue")
                            .header("Authorization", "Bearer " + docToken))
                    .andExpect(status().isForbidden());

            mockMvc.perform(post("/api/doctors/donors/" + blockedDonor.getDonorReferenceId() + "/verification")
                            .header("Authorization", "Bearer " + docToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"decision\":\"APPROVED\",\"notes\":\"Attempt under " + blockedStatus + " hospital\"}"))
                    .andExpect(status().isForbidden());

            assertThat(donorRepository.findById(blockedDonor.getId()).orElseThrow().getMedicalStatus())
                    .isEqualTo(DonorMedicalStatus.UNVERIFIED);
        }

        // 4. Super Admin reinstates hospital -> VERIFIED doctor immediately regains queue & decision access
        mockMvc.perform(post("/api/admin/hospitals/" + hospital.getHospitalReferenceId() + "/reinstate")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Audit passed and reinstated\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + docToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        mockMvc.perform(post("/api/doctors/donors/" + blockedDonor.getDonorReferenceId() + "/verification")
                        .header("Authorization", "Bearer " + docToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Approved after hospital reinstatement\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.medicalStatus").value("APPROVED"));

        // 5. Legacy VERIFIED doctor with hospitalId = null remains permitted
        User legacyDocUser = createTestUser("legacy_doc", "ROLE_DOCTOR");
        Doctor legacyDoctor = createDoctorRecord(legacyDocUser, DoctorStatus.VERIFIED);
        assertThat(legacyDoctor.getHospitalId()).isNull();
        String legacyDocToken = tokenProvider.generateAccessToken(legacyDocUser);
        Donor legacyDonor = createTestDonor();

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + legacyDocToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/doctors/donors/" + legacyDonor.getDonorReferenceId() + "/verification")
                        .header("Authorization", "Bearer " + legacyDocToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Legacy doctor verification\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.medicalStatus").value("APPROVED"));
    }

    @Test
    @DisplayName("20. Super Admin cannot verify or reinstate hospital-affiliated doctors across any hospital status, retains suspension oversight, and DoctorProfileDto returns hospital affiliation metadata")
    void test20_strictHierarchy_blocksAdminVerificationOfAffiliatedDoctors_andExposesHospitalMetaOnProfile() throws Exception {
        User adminUser = createTestUser("strict_admin", "ROLE_ADMIN");
        String adminToken = tokenProvider.generateAccessToken(adminUser);

        for (HospitalStatus hStatus : HospitalStatus.values()) {
            Hospital hosp = createHospital(null, hStatus);
            User docUser = createTestUser("aff_doc_" + hStatus.name().toLowerCase(), "ROLE_DOCTOR");
            Doctor affiliatedPendingDoc = createDoctorRecord(docUser, DoctorStatus.PENDING);
            affiliatedPendingDoc.setHospitalId(hosp.getId());
            doctorRepository.saveAndFlush(affiliatedPendingDoc);

            String docToken = tokenProvider.generateAccessToken(docUser);

            // Profile returns safe hospital metadata (name, referenceId, status)
            mockMvc.perform(get("/api/doctors/profile")
                            .header("Authorization", "Bearer " + docToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.hospitalReferenceId").value(hosp.getHospitalReferenceId()))
                    .andExpect(jsonPath("$.data.hospitalName").value(hosp.getHospitalName()))
                    .andExpect(jsonPath("$.data.hospitalStatus").value(hStatus.name()));

            // Super Admin CANNOT verify affiliated PENDING doctor via /verify or /action
            mockMvc.perform(post("/api/admin/doctors/" + affiliatedPendingDoc.getDoctorReferenceId() + "/verify")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"notes\":\"Bypass attempt\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.success").value(false));

            mockMvc.perform(post("/api/admin/doctors/" + affiliatedPendingDoc.getDoctorReferenceId() + "/action")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"targetStatus\":\"VERIFIED\",\"reason\":\"Bypass action attempt\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.success").value(false));

            assertThat(doctorRepository.findById(affiliatedPendingDoc.getId()).orElseThrow().getStatus())
                    .isEqualTo(DoctorStatus.PENDING);

            // Super Admin CANNOT reinstate a suspended affiliated doctor
            affiliatedPendingDoc.setStatus(DoctorStatus.SUSPENDED);
            doctorRepository.saveAndFlush(affiliatedPendingDoc);

            mockMvc.perform(post("/api/admin/doctors/" + affiliatedPendingDoc.getDoctorReferenceId() + "/reinstate")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"notes\":\"Reinstate bypass attempt\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.success").value(false));

            assertThat(doctorRepository.findById(affiliatedPendingDoc.getId()).orElseThrow().getStatus())
                    .isEqualTo(DoctorStatus.SUSPENDED);
        }

        // Super Admin retains suspension governance over verified affiliated doctors
        Hospital approvedHosp = createHospital(null, HospitalStatus.APPROVED);
        User verifiedDocUser = createTestUser("aff_doc_suspend", "ROLE_DOCTOR");
        Doctor verifiedAffiliatedDoc = createDoctorRecord(verifiedDocUser, DoctorStatus.VERIFIED);
        verifiedAffiliatedDoc.setHospitalId(approvedHosp.getId());
        doctorRepository.saveAndFlush(verifiedAffiliatedDoc);

        mockMvc.perform(post("/api/admin/doctors/" + verifiedAffiliatedDoc.getDoctorReferenceId() + "/suspend")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Governance compliance suspension\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUSPENDED"));

        // Legacy hospitalId=null doctors can still be verified/reinstated by Super Admin
        User legacyDocUser = createTestUser("legacy_admin_gov", "ROLE_DOCTOR");
        Doctor legacyPendingDoc = createDoctorRecord(legacyDocUser, DoctorStatus.PENDING);
        assertThat(legacyPendingDoc.getHospitalId()).isNull();

        mockMvc.perform(post("/api/admin/doctors/" + legacyPendingDoc.getDoctorReferenceId() + "/verify")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Legacy unaffiliated doctor verification\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("VERIFIED"));
    }
}
