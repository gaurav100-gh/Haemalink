package com.haemalink.backend.controller;

import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.*;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.security.PublicEndpointRateLimitingFilter;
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

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Phase 4.4 Mandatory Security Test Suite:
 * 1. Valid hospital JWT can access permitted hospital endpoints
 * 2. Missing JWT returns 401
 * 3. Invalid JWT returns 401
 * 4. Donor JWT cannot access hospital endpoints (403)
 * 5. Doctor JWT cannot access hospital endpoints (403)
 * 6. Admin JWT without hospital role cannot access hospital portal operations (403)
 * 7. Unlinked hospital account cannot access operational inventory endpoints (403)
 * 8. Pending hospital cannot manage inventory (403 on POST /api/hospital/inventory)
 * 9. Rejected or suspended hospital cannot manage inventory (403)
 * 10. Hospital A cannot view or modify Hospital B's inventory (403 IDOR rejection)
 * 11. Hospital A cannot access or update Hospital B's requests (403)
 * 12. Client-supplied hospital IDs cannot override authenticated ownership
 * 13. Hospital inventory actions record the correct authenticated actor
 * 14. Hospital registration and account linking reject invalid credentials
 * 15. Existing Super Admin hospital approval and inventory management still work
 * 16. Existing doctor and donor security tests continue to pass
 * 17. No shared "X-Admin-Key" can authorize hospital operations
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class HospitalSecurityTest {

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
    private HospitalRepository hospitalRepository;

    @Autowired
    private BloodInventoryRepository inventoryRepository;

    @Autowired
    private BloodRequestRepository requestRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private DoctorRepository doctorRepository;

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
        user.setFullName("User " + suffix);
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(role);
        return userRepository.save(user);
    }

    private Hospital createHospitalRecord(User linkedUser, HospitalStatus status) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Hospital hospital = new Hospital();
        hospital.setHospitalReferenceId("HSP-" + suffix.toUpperCase());
        hospital.setHospitalName("Clinical Hospital " + suffix);
        hospital.setRegNumber("LIC-" + suffix.toUpperCase());
        hospital.setHospitalType("Multi-Specialty");
        hospital.setCity("Metropolis");
        hospital.setAddress("456 Medical Parkway");
        hospital.setContactPerson("Dr. Director " + suffix);
        hospital.setPhone("+91 91234 " + suffix.substring(0, 5));
        hospital.setEmail(linkedUser != null ? linkedUser.getEmail() : "hsp." + suffix + "@clinic.org");
        hospital.setBloodBankAvailable(true);
        hospital.setStatus(status);
        if (linkedUser != null) {
            hospital.setUserId(linkedUser.getId());
        }
        if (status == HospitalStatus.APPROVED) {
            hospital.setReviewedAt(LocalDateTime.now());
            hospital.setReviewerNotes("Approved by Super Admin");
        }
        return hospitalRepository.saveAndFlush(hospital);
    }

    private BloodInventory createInventoryBatch(Hospital hospital, String bloodGroup, int units) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        BloodInventory batch = new BloodInventory();
        batch.setInventoryReferenceId("INV-" + suffix.toUpperCase());
        batch.setHospital(hospital);
        batch.setBloodGroup(bloodGroup);
        batch.setComponentType(BloodComponentType.WHOLE_BLOOD);
        batch.setAvailableUnits(units);
        batch.setCollectionDate(LocalDate.now());
        batch.setExpiryDate(LocalDate.now().plusDays(35));
        batch.setStatus(InventoryStatus.AVAILABLE);
        batch.setStorageLocation("Cold Room A");
        return inventoryRepository.saveAndFlush(batch);
    }

    private BloodRequest createBloodRequest(Hospital hospital, String patientName) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        BloodRequest req = new BloodRequest();
        req.setTicketId("REQ-" + suffix.toUpperCase());
        req.setPatientName(patientName);
        req.setBloodGroup("O+");
        req.setUnitsRequired(2);
        req.setHospitalId(hospital != null ? hospital.getId() : null);
        req.setHospitalName(hospital != null ? hospital.getHospitalName() : "External Hospital");
        req.setCity(hospital != null ? hospital.getCity() : "Metropolis");
        req.setLocation(hospital != null ? hospital.getAddress() : "123 Clinic Ave");
        req.setContactNumber("+91 99999 11111");
        req.setRequiredDate("Immediate");
        req.setPriority("HIGH");
        req.setStatus("Active Matching");
        req.setCreatedAt(LocalDateTime.now());
        return requestRepository.saveAndFlush(req);
    }

    private String inventoryJson(String hospitalRef, String bg, String comp, int units) {
        return """
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "%s",
                "componentType": "%s",
                "units": %d,
                "collectionDate": "%s",
                "expiryDate": "%s",
                "storageLocation": "Cold Room A",
                "operatorName": "Staff"
            }
            """.formatted(hospitalRef, bg, comp, units, LocalDate.now(), LocalDate.now().plusDays(35));
    }

    private String adjustJson(int newUnits, String reason) {
        return """
            {
                "newUnits": %d,
                "reason": "%s",
                "operatorName": "Staff"
            }
            """.formatted(newUnits, reason);
    }

    private String requestStatusJson(String status, String notes) {
        return """
            {
                "status": "%s",
                "notes": "%s"
            }
            """.formatted(status, notes);
    }

    private String linkAccountJson(String ref, String reg, String email, String phone) {
        return """
            {
                "hospitalReferenceId": "%s",
                "regNumber": "%s",
                "email": "%s",
                "phone": "%s"
            }
            """.formatted(ref, reg, email, phone);
    }

    // 1. Valid hospital JWT can access permitted hospital endpoints
    @Test
    @DisplayName("1. Valid hospital JWT can access permitted hospital endpoints")
    void test01_validHospitalJwt_canAccessPermittedHospitalEndpoints() throws Exception {
        User user = createTestUser("hospital_user", "ROLE_HOSPITAL");
        Hospital hospital = createHospitalRecord(user, HospitalStatus.APPROVED);
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.hospitalName").value(hospital.getHospitalName()))
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        mockMvc.perform(get("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    // 2. Missing JWT returns 401
    @Test
    @DisplayName("2. Missing JWT returns 401")
    void test02_missingJwt_returns401() throws Exception {
        mockMvc.perform(get("/api/hospital/profile"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 3. Invalid JWT returns 401
    @Test
    @DisplayName("3. Invalid JWT returns 401")
    void test03_invalidJwt_returns401() throws Exception {
        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 4. Donor JWT cannot access hospital endpoints (403)
    @Test
    @DisplayName("4. Donor JWT cannot access hospital endpoints (403)")
    void test04_donorJwt_cannotAccessHospitalEndpoints_403() throws Exception {
        User user = createTestUser("donor_user", "ROLE_DONOR");
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 5. Doctor JWT cannot access hospital endpoints (403)
    @Test
    @DisplayName("5. Doctor JWT cannot access hospital endpoints (403)")
    void test05_doctorJwt_cannotAccessHospitalEndpoints_403() throws Exception {
        User user = createTestUser("doctor_user", "ROLE_DOCTOR");
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 6. Admin JWT without hospital role cannot access hospital portal operations (403)
    @Test
    @DisplayName("6. Admin JWT without hospital role cannot access hospital portal operations (403)")
    void test06_adminJwt_withoutHospitalRole_cannotAccessHospitalPortal_403() throws Exception {
        User user = createTestUser("admin_user", "ROLE_ADMIN");
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 7. Unlinked hospital account cannot access operational inventory endpoints (403)
    @Test
    @DisplayName("7. Unlinked hospital account cannot access operational inventory endpoints (403)")
    void test07_unlinkedHospitalAccount_cannotAccessOperationalInventory_403() throws Exception {
        User user = createTestUser("unlinked_hsp", "ROLE_HOSPITAL");
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson("HSP-ANY", "O+", "WHOLE_BLOOD", 5)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("not linked to a hospital profile")));
    }

    // 8. Pending hospital cannot manage inventory (403 on POST /api/hospital/inventory)
    @Test
    @DisplayName("8. Pending hospital cannot manage inventory (403 on POST /api/hospital/inventory)")
    void test08_pendingHospital_cannotManageInventory_403() throws Exception {
        User user = createTestUser("pending_hsp", "ROLE_HOSPITAL");
        Hospital hospital = createHospitalRecord(user, HospitalStatus.PENDING);
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospital.getHospitalReferenceId(), "A+", "WHOLE_BLOOD", 10)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("APPROVED")));
    }

    // 9. Rejected or suspended hospital cannot manage inventory (403)
    @Test
    @DisplayName("9. Rejected or suspended hospital cannot manage inventory (403)")
    void test09_rejectedOrSuspendedHospital_cannotManageInventory_403() throws Exception {
        User user = createTestUser("suspended_hsp", "ROLE_HOSPITAL");
        Hospital hospital = createHospitalRecord(user, HospitalStatus.SUSPENDED);
        String token = tokenProvider.generateAccessToken(user);

        mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospital.getHospitalReferenceId(), "B+", "PRBC", 5)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 10. Hospital A cannot view or modify Hospital B's inventory (403 IDOR rejection)
    @Test
    @DisplayName("10. Hospital A cannot view or modify Hospital B's inventory (403 IDOR rejection)")
    void test10_hospitalA_cannotViewOrModifyHospitalB_inventory_IDOR_403() throws Exception {
        User userA = createTestUser("hospital_a", "ROLE_HOSPITAL");
        Hospital hospitalA = createHospitalRecord(userA, HospitalStatus.APPROVED);
        String tokenA = tokenProvider.generateAccessToken(userA);

        User userB = createTestUser("hospital_b", "ROLE_HOSPITAL");
        Hospital hospitalB = createHospitalRecord(userB, HospitalStatus.APPROVED);
        BloodInventory batchB = createInventoryBatch(hospitalB, "AB+", 8);

        // Hospital A tries to adjust stock for Hospital B's batch
        mockMvc.perform(post("/api/hospital/inventory/" + batchB.getInventoryReferenceId() + "/adjust-stock")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(adjustJson(12, "Unauthorized adjustment attempt")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("You do not own this inventory batch")));

        // Hospital A inventory listing must NOT contain Hospital B's batch
        MvcResult result = mockMvc.perform(get("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        assertThat(responseBody).doesNotContain(batchB.getInventoryReferenceId());
    }

    // 11. Hospital A cannot access or update Hospital B's requests (403)
    @Test
    @DisplayName("11. Hospital A cannot access or update Hospital B's requests (403)")
    void test11_hospitalA_cannotAccessOrUpdateHospitalB_requests_403() throws Exception {
        User userA = createTestUser("hospital_req_a", "ROLE_HOSPITAL");
        Hospital hospitalA = createHospitalRecord(userA, HospitalStatus.APPROVED);
        String tokenA = tokenProvider.generateAccessToken(userA);

        User userB = createTestUser("hospital_req_b", "ROLE_HOSPITAL");
        Hospital hospitalB = createHospitalRecord(userB, HospitalStatus.APPROVED);
        BloodRequest reqB = createBloodRequest(hospitalB, "Patient for B");

        mockMvc.perform(patch("/api/hospital/requests/" + reqB.getTicketId() + "/status")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestStatusJson("Fulfilled", "Claimed by A illegally")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("belonging to another hospital")));

        // Listing requests for Hospital A must NOT contain reqB
        MvcResult result = mockMvc.perform(get("/api/hospital/requests")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        assertThat(responseBody).doesNotContain(reqB.getTicketId());
    }

    // 12. Client-supplied hospital IDs cannot override authenticated ownership
    @Test
    @DisplayName("12. Client-supplied hospital IDs cannot override authenticated ownership")
    void test12_clientSuppliedHospitalIds_cannotOverrideAuthenticatedOwnership() throws Exception {
        User userA = createTestUser("hospital_spoof_a", "ROLE_HOSPITAL");
        Hospital hospitalA = createHospitalRecord(userA, HospitalStatus.APPROVED);
        String tokenA = tokenProvider.generateAccessToken(userA);

        User userB = createTestUser("hospital_spoof_b", "ROLE_HOSPITAL");
        Hospital hospitalB = createHospitalRecord(userB, HospitalStatus.APPROVED);

        // Client attempts to pass hospitalB's reference ID in request body
        MvcResult result = mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospitalB.getHospitalReferenceId(), "O-", "WHOLE_BLOOD", 6)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();

        String refId = JsonPath.read(result.getResponse().getContentAsString(), "$.data.inventoryReferenceId");
        BloodInventory createdBatch = inventoryRepository.findByInventoryReferenceId(refId).orElseThrow();

        // Ownership MUST be Hospital A, ignoring client-supplied Hospital B reference ID
        assertThat(createdBatch.getHospital().getId()).isEqualTo(hospitalA.getId());
        assertThat(createdBatch.getHospital().getId()).isNotEqualTo(hospitalB.getId());
    }

    // 13. Hospital inventory actions record the correct authenticated actor
    @Test
    @DisplayName("13. Hospital inventory actions record the correct authenticated actor")
    void test13_hospitalInventoryActions_recordCorrectAuthenticatedActor() throws Exception {
        User user = createTestUser("hospital_audit_actor", "ROLE_HOSPITAL");
        Hospital hospital = createHospitalRecord(user, HospitalStatus.APPROVED);
        String token = tokenProvider.generateAccessToken(user);

        MvcResult result = mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospital.getHospitalReferenceId(), "A+", "PLATELETS", 7)))
                .andExpect(status().isCreated())
                .andReturn();

        String refId = JsonPath.read(result.getResponse().getContentAsString(), "$.data.inventoryReferenceId");
        BloodInventory created = inventoryRepository.findByInventoryReferenceId(refId).orElseThrow();

        assertThat(created.getActorUserId()).isEqualTo(user.getId());

        // Perform stock adjustment and verify audit log actor_user_id
        mockMvc.perform(post("/api/hospital/inventory/" + refId + "/adjust-stock")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(adjustJson(10, "Added replacement units after QC")))
                .andExpect(status().isOk());

        List<AdminAuditLog> logs = auditLogRepository.findByTargetIdOrderByCreatedAtDesc(refId);
        assertThat(logs).isNotEmpty();
        AdminAuditLog latestLog = logs.stream()
                .max(java.util.Comparator.comparing(AdminAuditLog::getId))
                .orElseThrow();
        assertThat(latestLog.getActorUserId()).isEqualTo(user.getId());
        assertThat(latestLog.getAction()).isEqualTo("INVENTORY_STOCK_ADJUSTMENT");
    }

    // 14. Hospital registration and account linking reject invalid credentials
    @Test
    @DisplayName("14. Hospital registration and account linking reject invalid credentials")
    void test14_hospitalRegistrationAndLinking_rejectInvalidCredentials() throws Exception {
        User user = createTestUser("link_test_user", "ROLE_HOSPITAL");
        Hospital hospital = createHospitalRecord(null, HospitalStatus.PENDING); // Unlinked
        String token = tokenProvider.generateAccessToken(user);

        // Case A: Wrong regNumber (license)
        mockMvc.perform(post("/api/hospital/link-account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(linkAccountJson(hospital.getHospitalReferenceId(), "WRONG-LICENSE", hospital.getEmail(), hospital.getPhone())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("credential verification failed")));

        // Case B: Correct credentials link successfully
        mockMvc.perform(post("/api/hospital/link-account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(linkAccountJson(hospital.getHospitalReferenceId(), hospital.getRegNumber(), hospital.getEmail(), hospital.getPhone())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.isLinked").value(true))
                .andExpect(jsonPath("$.data.hospitalReferenceId").value(hospital.getHospitalReferenceId()));

        Hospital updatedHospital = hospitalRepository.findById(hospital.getId()).orElseThrow();
        assertThat(updatedHospital.getUserId()).isEqualTo(user.getId());
    }

    // 15. Existing Super Admin hospital approval and inventory management still work
    @Test
    @DisplayName("15. Existing Super Admin hospital approval and inventory management still work")
    void test15_superAdminHospitalApprovalAndInventoryManagement_stillWorks() throws Exception {
        User adminUser = createTestUser("super_admin_test", "ROLE_ADMIN");
        String adminToken = tokenProvider.generateAccessToken(adminUser);

        Hospital hospital = createHospitalRecord(null, HospitalStatus.APPROVED);

        mockMvc.perform(get("/api/admin/hospitals")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        mockMvc.perform(post("/api/admin/inventory")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospital.getHospitalReferenceId(), "B-", "WHOLE_BLOOD", 15)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true));
    }

    // 16. Existing doctor and donor security tests continue to pass
    @Test
    @DisplayName("16. Existing doctor and donor security tests continue to pass")
    void test16_existingDoctorAndDonorSecurity_continuesToPass() throws Exception {
        User doctorUser = createTestUser("doc_sec_check", "ROLE_DOCTOR");
        String doctorToken = tokenProvider.generateAccessToken(doctorUser);

        Doctor doctor = new Doctor();
        doctor.setDoctorReferenceId("DOC-SEC-01");
        doctor.setFullName("Dr. Security");
        doctor.setEmail(doctorUser.getEmail());
        doctor.setPhone("+91 98888 77777");
        doctor.setRegNumber("MCI-SEC-01");
        doctor.setSpecialization("Hematology");
        doctor.setStatus(DoctorStatus.VERIFIED);
        doctor.setUserId(doctorUser.getId());
        doctorRepository.saveAndFlush(doctor);

        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        mockMvc.perform(get("/api/donors/eligible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    // 17. No shared "X-Admin-Key" can authorize hospital operations
    @Test
    @DisplayName("17. No shared 'X-Admin-Key' can authorize hospital operations")
    void test17_noSharedAdminKey_canAuthorizeHospitalOperations() throws Exception {
        mockMvc.perform(get("/api/hospital/profile")
                        .header("X-Admin-Key", ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/hospital/inventory")
                        .header("X-Admin-Key", ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 18. Authenticated hospital registration creates PENDING linked account and requires Super Admin approval
    @Test
    @DisplayName("18. Hospital registration creates ROLE_HOSPITAL + PENDING account, hides from public directory, blocks inventory until Super Admin approves")
    void test18_hospitalAccountRegistration_createsPendingLinkedAccount_andEnforcesApprovalWorkflow() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String username = "step8_hosp_" + suffix;
        String email = "Step8.Hospital." + suffix + "@Clinic.ORG";
        String password = "HospSecurePassword!99";
        String regNumber = "REG-STEP8-" + suffix.toUpperCase();

        String registerPayload = """
            {
                "username": "%s",
                "email": "%s",
                "password": "%s",
                "hospitalName": "Step 8 Accredited Medical Center %s",
                "regNumber": "%s",
                "phone": "+91 22 4000 8899",
                "address": "101 Healthcare Boulevard",
                "city": "Mumbai",
                "contactPerson": "Dr. Kavita Rao",
                "hospitalType": "Multi-Specialty Private Tertiary",
                "bloodBankAvailable": true,
                "id": 99999,
                "hospitalReferenceId": "HSP-SPOOF",
                "status": "APPROVED",
                "roles": ["ROLE_ADMIN"]
            }
            """.formatted(username, email, password, suffix, regNumber);

        MvcResult regResult = mockMvc.perform(post("/api/hospital/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.isLinked").value(true))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.hospitalReferenceId").isNotEmpty())
                .andExpect(jsonPath("$.data.hospitalReferenceId").value(org.hamcrest.Matchers.not("HSP-SPOOF")))
                .andExpect(jsonPath("$.data.bloodBankAvailable").value(true))
                .andReturn();

        String hospitalRef = JsonPath.read(regResult.getResponse().getContentAsString(), "$.data.hospitalReferenceId");

        // Verify persisted User has ONLY ROLE_HOSPITAL and Hospital is PENDING & linked
        User savedUser = userRepository.findByUsername(username).orElseThrow();
        assertThat(savedUser.getRoles()).extracting(Role::getName).containsExactly("ROLE_HOSPITAL");
        Hospital savedHospital = hospitalRepository.findByHospitalReferenceId(hospitalRef).orElseThrow();
        assertThat(savedHospital.getStatus()).isEqualTo(HospitalStatus.PENDING);
        assertThat(savedHospital.getUserId()).isEqualTo(savedUser.getId());
        assertThat(savedHospital.getEmail()).isEqualTo(email.toLowerCase());

        // PENDING hospital must NOT appear in public GET /api/hospitals
        MvcResult publicBefore = mockMvc.perform(get("/api/hospitals"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();
        List<String> publicRefsBefore = JsonPath.read(publicBefore.getResponse().getContentAsString(), "$.data[*].hospitalReferenceId");
        assertThat(publicRefsBefore).doesNotContain(hospitalRef);

        // New hospital account can log in, see PENDING profile, and is blocked (403) from operational inventory
        String loginPayload = """
            {
                "usernameOrEmail": "%s",
                "password": "%s"
            }
            """.formatted(username, password);
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andReturn();
        String hospitalToken = JsonPath.read(loginResult.getResponse().getContentAsString(), "$.data.accessToken");

        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + hospitalToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.hospitalReferenceId").value(hospitalRef));

        mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospitalRef, "O+", "WHOLE_BLOOD", 4)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        // Super Admin approves the hospital
        User adminUser = createTestUser("step8_admin", "ROLE_ADMIN");
        String adminToken = tokenProvider.generateAccessToken(adminUser);

        mockMvc.perform(post("/api/admin/hospitals/" + hospitalRef + "/review")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"notes\":\"Verified clinical license\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        // Approved hospital now appears in public directory and can manage inventory
        MvcResult publicAfter = mockMvc.perform(get("/api/hospitals"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();
        List<String> publicRefsAfter = JsonPath.read(publicAfter.getResponse().getContentAsString(), "$.data[*].hospitalReferenceId");
        assertThat(publicRefsAfter).contains(hospitalRef);

        mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospitalRef, "O+", "WHOLE_BLOOD", 4)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true));
    }

    // 19. Duplicate hospital registration rejection (regNumber, case-insensitive username, case-insensitive email)
    @Test
    @DisplayName("19. Hospital registration rejects duplicate regNumber, case-insensitive username, and case-insensitive email")
    void test19_hospitalAccountRegistration_rejectsDuplicateCredentialsAndLicense() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String baseUser = "hosp_dup_" + suffix;
        String baseEmail = "dup.hosp." + suffix + "@clinic.org";
        String baseReg = "REG-DUP-" + suffix.toUpperCase();

        String initialPayload = """
            {
                "username": "%s",
                "email": "%s",
                "password": "HospPassword!123",
                "hospitalName": "Primary Clinical Center %s",
                "regNumber": "%s",
                "phone": "+91 22 4111 2222",
                "address": "22 Medical Avenue",
                "city": "Pune",
                "contactPerson": "Dr. R. Nair",
                "hospitalType": "Multi-Specialty Private Tertiary",
                "bloodBankAvailable": true
            }
            """.formatted(baseUser, baseEmail, suffix, baseReg);

        mockMvc.perform(post("/api/hospital/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(initialPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true));

        // Duplicate username with different casing -> 400
        String dupUsernamePayload = """
            {
                "username": "%s",
                "email": "other.%s@clinic.org",
                "password": "HospPassword!123",
                "hospitalName": "Second Clinical Center %s",
                "regNumber": "REG-ALT1-%s",
                "phone": "+91 22 4111 2223",
                "address": "23 Medical Avenue",
                "city": "Pune",
                "contactPerson": "Dr. R. Nair",
                "hospitalType": "Multi-Specialty Private Tertiary"
            }
            """.formatted(baseUser.toUpperCase(), suffix, suffix, suffix);

        mockMvc.perform(post("/api/hospital/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(dupUsernamePayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // Duplicate email with different casing -> 400
        String dupEmailPayload = """
            {
                "username": "alt_user_email_%s",
                "email": "%s",
                "password": "HospPassword!123",
                "hospitalName": "Third Clinical Center %s",
                "regNumber": "REG-ALT2-%s",
                "phone": "+91 22 4111 2224",
                "address": "24 Medical Avenue",
                "city": "Pune",
                "contactPerson": "Dr. R. Nair",
                "hospitalType": "Multi-Specialty Private Tertiary"
            }
            """.formatted(suffix, baseEmail.toUpperCase(), suffix, suffix);

        mockMvc.perform(post("/api/hospital/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(dupEmailPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // Duplicate registration/license number with lowercase -> 400
        String dupRegPayload = """
            {
                "username": "alt_user_reg_%s",
                "email": "unique.%s@clinic.org",
                "password": "HospPassword!123",
                "hospitalName": "Fourth Clinical Center %s",
                "regNumber": "%s",
                "phone": "+91 22 4111 2225",
                "address": "25 Medical Avenue",
                "city": "Pune",
                "contactPerson": "Dr. R. Nair",
                "hospitalType": "Multi-Specialty Private Tertiary"
            }
            """.formatted(suffix, suffix, suffix, baseReg.toLowerCase());

        mockMvc.perform(post("/api/hospital/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(dupRegPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    // 20. Request status updates require APPROVED hospital (PENDING, SUSPENDED, REJECTED receive 403)
    @Test
    @DisplayName("20. Only APPROVED hospital can update its eligible blood requests; PENDING/SUSPENDED/REJECTED receive 403")
    void test20_requestStatusUpdate_enforcesApprovedHospitalStatus() throws Exception {
        for (HospitalStatus blockedStatus : List.of(HospitalStatus.PENDING, HospitalStatus.SUSPENDED, HospitalStatus.REJECTED)) {
            User blockedUser = createTestUser("req_blk_" + blockedStatus.name().toLowerCase(), "ROLE_HOSPITAL");
            Hospital blockedHospital = createHospitalRecord(blockedUser, blockedStatus);
            String blockedToken = tokenProvider.generateAccessToken(blockedUser);
            BloodRequest ownReq = createBloodRequest(blockedHospital, "Blocked Status Case");

            mockMvc.perform(patch("/api/hospital/requests/" + ownReq.getTicketId() + "/status")
                            .header("Authorization", "Bearer " + blockedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(requestStatusJson("Fulfilled", "Should be rejected when not APPROVED")))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.success").value(false))
                    .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("APPROVED")));
        }

        // APPROVED hospital can update its own eligible request and emits REQUEST_STATUS_UPDATE audit log
        User approvedUser = createTestUser("req_ok_hsp", "ROLE_HOSPITAL");
        Hospital approvedHospital = createHospitalRecord(approvedUser, HospitalStatus.APPROVED);
        String approvedToken = tokenProvider.generateAccessToken(approvedUser);
        BloodRequest validReq = createBloodRequest(approvedHospital, "Approved Status Case");

        mockMvc.perform(patch("/api/hospital/requests/" + validReq.getTicketId() + "/status")
                        .header("Authorization", "Bearer " + approvedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestStatusJson("Fulfilled", "Units transfused cleanly")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("Fulfilled"));

        List<AdminAuditLog> reqLogs = auditLogRepository.findByTargetIdOrderByCreatedAtDesc(validReq.getTicketId());
        assertThat(reqLogs).anyMatch(l -> "REQUEST_STATUS_UPDATE".equals(l.getAction()));
    }

    // 21. Hospital profile update requires DTO phone field and persists updated fields cleanly
    @Test
    @DisplayName("21. PUT /api/hospital/profile enforces DTO phone contract and updates contact settings")
    void test21_hospitalProfileUpdate_enforcesPhoneDtoContract() throws Exception {
        User user = createTestUser("profile_dto_hsp", "ROLE_HOSPITAL");
        createHospitalRecord(user, HospitalStatus.APPROVED);
        String token = tokenProvider.generateAccessToken(user);

        // Sending obsolete contactPhone instead of required phone must fail validation (400)
        String invalidPayload = """
            {
                "contactPhone": "+91 22 4000 0000",
                "address": "Updated Block A",
                "contactPerson": "Dr. Updated",
                "bloodBankAvailable": true
            }
            """;

        mockMvc.perform(put("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // Valid DTO payload with phone updates cleanly and exposes hospitalType
        String validPayload = """
            {
                "phone": "+91 22 4555 9999",
                "address": "Updated Block B, 2nd Floor",
                "contactPerson": "Dr. Meera Iyer",
                "bloodBankAvailable": false
            }
            """;

        mockMvc.perform(put("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.phone").value("+91 22 4555 9999"))
                .andExpect(jsonPath("$.data.address").value("Updated Block B, 2nd Floor"))
                .andExpect(jsonPath("$.data.contactPerson").value("Dr. Meera Iyer"))
                .andExpect(jsonPath("$.data.bloodBankAvailable").value(false))
                .andExpect(jsonPath("$.data.hospitalType").value("Multi-Specialty"));
    }

    // 22. Hospital activity endpoint returns hospital-scoped profile, inventory, doctor, and request events while isolating other hospitals
    @Test
    @DisplayName("22. GET /api/hospital/activity returns scoped hospital, inventory, doctor, and request events without cross-hospital leakage")
    void test22_hospitalActivity_returnsScopedEventsWithoutCrossHospitalLeakage() throws Exception {
        User userA = createTestUser("act_hsp_a", "ROLE_HOSPITAL");
        Hospital hospitalA = createHospitalRecord(userA, HospitalStatus.APPROVED);
        String tokenA = tokenProvider.generateAccessToken(userA);

        User userB = createTestUser("act_hsp_b", "ROLE_HOSPITAL");
        Hospital hospitalB = createHospitalRecord(userB, HospitalStatus.APPROVED);
        String tokenB = tokenProvider.generateAccessToken(userB);

        // Hospital A: update profile, create inventory, and update blood request
        mockMvc.perform(put("/api/hospital/profile")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {
                                "phone": "+91 22 4999 1000",
                                "address": "Scoped Activity Ave",
                                "contactPerson": "Dr. Scope A",
                                "bloodBankAvailable": true
                            }
                            """))
                .andExpect(status().isOk());

        MvcResult invResA = mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospitalA.getHospitalReferenceId(), "O-", "WHOLE_BLOOD", 5)))
                .andExpect(status().isCreated())
                .andReturn();
        String invRefA = JsonPath.read(invResA.getResponse().getContentAsString(), "$.data.inventoryReferenceId");

        BloodRequest reqA = createBloodRequest(hospitalA, "Activity Patient A");
        mockMvc.perform(patch("/api/hospital/requests/" + reqA.getTicketId() + "/status")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestStatusJson("Fulfilled", "Completed cleanly")))
                .andExpect(status().isOk());

        // Affiliated doctor under Hospital A verified via hospital endpoint
        Doctor docA = new Doctor();
        docA.setDoctorReferenceId("DOC-ACT-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        docA.setFullName("Dr. Affiliated A");
        docA.setRegNumber("MCI-ACT-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        docA.setEmail("doc.act." + UUID.randomUUID().toString().substring(0, 6) + "@clinic.org");
        docA.setPhone("+91 98111 22334");
        docA.setSpecialization("Hematology");
        docA.setHospitalId(hospitalA.getId());
        docA.setStatus(DoctorStatus.PENDING);
        docA = doctorRepository.saveAndFlush(docA);

        mockMvc.perform(post("/api/hospital/doctors/" + docA.getDoctorReferenceId() + "/verify")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"Verified affiliated doctor\"}"))
                .andExpect(status().isOk());

        // Hospital B: create its own inventory batch (must NOT appear in Hospital A activity)
        MvcResult invResB = mockMvc.perform(post("/api/hospital/inventory")
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(inventoryJson(hospitalB.getHospitalReferenceId(), "AB-", "PLASMA", 3)))
                .andExpect(status().isCreated())
                .andReturn();
        String invRefB = JsonPath.read(invResB.getResponse().getContentAsString(), "$.data.inventoryReferenceId");

        MvcResult actResA = mockMvc.perform(get("/api/hospital/activity")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();

        List<String> targetIdsA = JsonPath.read(actResA.getResponse().getContentAsString(), "$.data[*].targetId");
        assertThat(targetIdsA).contains(
                hospitalA.getHospitalReferenceId(),
                invRefA,
                reqA.getTicketId(),
                docA.getDoctorReferenceId()
        );
        assertThat(targetIdsA).doesNotContain(hospitalB.getHospitalReferenceId(), invRefB);
    }
}
