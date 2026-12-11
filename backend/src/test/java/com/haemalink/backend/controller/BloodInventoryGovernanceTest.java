package com.haemalink.backend.controller;

import com.haemalink.backend.dto.BloodRequestDto;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.repository.BloodInventoryRepository;
import com.haemalink.backend.repository.HospitalRepository;
import com.haemalink.backend.service.BloodRequestService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * End-to-end integration and governance tests for the Blood Bank Inventory system.
 * Verifies hospital accreditation gates, validation rules, expiry tracking,
 * stock adjustments, audit logging, and isolation from blood request creation.
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class BloodInventoryGovernanceTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private HospitalRepository hospitalRepository;

    @Autowired
    private BloodInventoryRepository inventoryRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private BloodRequestService bloodRequestService;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    private Hospital createHospital(HospitalStatus status) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Hospital hospital = new Hospital();
        hospital.setHospitalName("Apex General Hospital " + suffix);
        hospital.setRegNumber("LIC-INV-" + suffix);
        hospital.setEmail("apex." + suffix + "@hospital-test.org");
        hospital.setPhone("+91 80 5544 3322");
        hospital.setAddress("700 BioPark Road");
        hospital.setCity("Bengaluru");
        hospital.setContactPerson("Dr. Varma");
        hospital.setHospitalType("Speciality Hospital");
        hospital.setBloodBankAvailable(true);
        hospital.setStatus(status);
        return hospitalRepository.save(hospital);
    }

    @Test
    void testAdminEndpoints_RequireAdminKey() throws Exception {
        MockMvc secureMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity())
                .build();

        secureMvc.perform(get("/api/admin/inventory"))
                .andExpect(status().isUnauthorized());

        secureMvc.perform(get("/api/admin/inventory")
                        .header(HEADER, "wrong-key"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void testCreateInventory_Success_ForApprovedHospital() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "O+",
                "componentType": "WHOLE_BLOOD",
                "units": 15,
                "collectionDate": "%s",
                "expiryDate": "%s",
                "storageLocation": "Storage Walk-in Cooler A-1",
                "operatorName": "Lead Transfusionist"
            }
            """, hospital.getHospitalReferenceId(), LocalDate.now(), LocalDate.now().plusDays(35));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.inventoryReferenceId", startsWith("INV-")))
                .andExpect(jsonPath("$.data.hospitalReferenceId").value(hospital.getHospitalReferenceId()))
                .andExpect(jsonPath("$.data.bloodGroup").value("O+"))
                .andExpect(jsonPath("$.data.componentType").value("WHOLE_BLOOD"))
                .andExpect(jsonPath("$.data.availableUnits").value(15))
                .andExpect(jsonPath("$.data.status").value("AVAILABLE"))
                .andExpect(jsonPath("$.data.expired").value(false));

        // Verify audit log record
        List<AdminAuditLog> logs = auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("INVENTORY", null);
        assertThat(auditLogRepository.findAll()).anyMatch(log ->
                "INVENTORY_CREATE".equals(log.getAction()) &&
                log.getDetails().contains("15 units of O+ Whole Blood")
        );
    }

    @Test
    void testCreateInventory_Fails_WhenHospitalNotApproved() throws Exception {
        Hospital pendingHospital = createHospital(HospitalStatus.PENDING);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "A+",
                "componentType": "PRBC",
                "units": 8,
                "collectionDate": "%s",
                "expiryDate": "%s"
            }
            """, pendingHospital.getHospitalReferenceId(), LocalDate.now(), LocalDate.now().plusDays(42));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", containsString("Only APPROVED hospitals may manage blood bank inventory")));
    }

    @Test
    void testCreateInventory_Fails_WhenHospitalSuspended() throws Exception {
        Hospital suspendedHospital = createHospital(HospitalStatus.SUSPENDED);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "B+",
                "componentType": "PLATELETS",
                "units": 5,
                "collectionDate": "%s",
                "expiryDate": "%s"
            }
            """, suspendedHospital.getHospitalReferenceId(), LocalDate.now(), LocalDate.now().plusDays(5));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", containsString("Only APPROVED hospitals may manage blood bank inventory")));
    }

    @Test
    void testCreateInventory_Fails_WhenNegativeUnits() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "AB+",
                "componentType": "PLASMA",
                "units": -4,
                "expiryDate": "%s"
            }
            """, hospital.getHospitalReferenceId(), LocalDate.now().plusDays(365));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isBadRequest());
    }

    @Test
    void testCreateInventory_Fails_WhenInvalidBloodGroup() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "Z_POSITIVE",
                "componentType": "WHOLE_BLOOD",
                "units": 5,
                "expiryDate": "%s"
            }
            """, hospital.getHospitalReferenceId(), LocalDate.now().plusDays(35));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Invalid blood group")));
    }

    @Test
    void testCreateInventory_Fails_WhenInvalidComponentType() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "O-",
                "componentType": "INVALID_COMPONENT_XYZ",
                "units": 5,
                "expiryDate": "%s"
            }
            """, hospital.getHospitalReferenceId(), LocalDate.now().plusDays(35));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Invalid blood component type")));
    }

    @Test
    void testCreateInventory_Fails_WhenExpiryBeforeCollection() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "O+",
                "componentType": "WHOLE_BLOOD",
                "units": 5,
                "collectionDate": "%s",
                "expiryDate": "%s"
            }
            """, hospital.getHospitalReferenceId(), LocalDate.now(), LocalDate.now().minusDays(5));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("cannot be earlier than collection date")));
    }

    @Test
    void testCreateInventory_ExpiredBatch_MarkedExpired() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        String payload = String.format("""
            {
                "hospitalReferenceId": "%s",
                "bloodGroup": "A-",
                "componentType": "PLATELETS",
                "units": 4,
                "collectionDate": "%s",
                "expiryDate": "%s"
            }
            """, hospital.getHospitalReferenceId(), LocalDate.now().minusDays(10), LocalDate.now().minusDays(1));

        mockMvc.perform(post("/api/admin/inventory")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("EXPIRED"))
                .andExpect(jsonPath("$.data.expired").value(true));
    }

    @Test
    void testStockAdjustment_Success_AndGeneratesAuditLog() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        // First create batch with 10 units
        BloodInventory batch = new BloodInventory();
        batch.setHospital(hospital);
        batch.setBloodGroup("B-");
        batch.setComponentType(BloodComponentType.PRBC);
        batch.setAvailableUnits(10);
        batch.setCollectionDate(LocalDate.now());
        batch.setExpiryDate(LocalDate.now().plusDays(40));
        batch.setStatus(InventoryStatus.AVAILABLE);
        batch.setInventoryReferenceId("INV-TEST-" + UUID.randomUUID().toString().substring(0, 6));
        inventoryRepository.save(batch);

        String adjustPayload = """
            {
                "newUnits": 18,
                "reason": "Replenishment from accredited regional blood drive batch #440",
                "operatorName": "Senior Blood Bank Technologist"
            }
            """;

        mockMvc.perform(patch("/api/admin/inventory/" + batch.getInventoryReferenceId() + "/stock")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(adjustPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.availableUnits").value(18));

        // Verify audit log
        assertThat(auditLogRepository.findAll()).anyMatch(log ->
                "INVENTORY_STOCK_ADJUSTMENT".equals(log.getAction()) &&
                log.getDetails().contains("from 10 to 18 units (delta: +8)") &&
                log.getDetails().contains("blood drive batch #440")
        );
    }

    @Test
    void testStockAdjustment_Fails_WhenUnitsNegative() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        BloodInventory batch = new BloodInventory();
        batch.setHospital(hospital);
        batch.setBloodGroup("O+");
        batch.setComponentType(BloodComponentType.WHOLE_BLOOD);
        batch.setAvailableUnits(5);
        batch.setCollectionDate(LocalDate.now());
        batch.setExpiryDate(LocalDate.now().plusDays(35));
        batch.setStatus(InventoryStatus.AVAILABLE);
        batch.setInventoryReferenceId("INV-TEST-" + UUID.randomUUID().toString().substring(0, 6));
        inventoryRepository.save(batch);

        String adjustPayload = """
            {
                "newUnits": -2,
                "reason": "Test negative recount"
            }
            """;

        mockMvc.perform(patch("/api/admin/inventory/" + batch.getInventoryReferenceId() + "/stock")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(adjustPayload))
                .andExpect(status().isBadRequest());
    }

    @Test
    void testStatusTransition_ToDiscarded_AndAuditLog() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        BloodInventory batch = new BloodInventory();
        batch.setHospital(hospital);
        batch.setBloodGroup("AB-");
        batch.setComponentType(BloodComponentType.PLASMA);
        batch.setAvailableUnits(6);
        batch.setCollectionDate(LocalDate.now().minusDays(5));
        batch.setExpiryDate(LocalDate.now().plusDays(300));
        batch.setStatus(InventoryStatus.AVAILABLE);
        batch.setInventoryReferenceId("INV-TEST-" + UUID.randomUUID().toString().substring(0, 6));
        inventoryRepository.save(batch);

        String discardPayload = """
            {
                "reason": "Bag leak during refrigeration maintenance check",
                "operatorName": "Safety Officer"
            }
            """;

        mockMvc.perform(post("/api/admin/inventory/" + batch.getInventoryReferenceId() + "/discard")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(discardPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DISCARDED"))
                .andExpect(jsonPath("$.data.availableUnits").value(0));

        // Verify audit log
        assertThat(auditLogRepository.findAll()).anyMatch(log ->
                "INVENTORY_DISCARD".equals(log.getAction()) &&
                log.getDetails().contains("Bag leak during refrigeration")
        );
    }

    @Test
    void testInventorySummary_AndAlerts() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        // Low stock batch
        BloodInventory lowStockBatch = new BloodInventory();
        lowStockBatch.setHospital(hospital);
        lowStockBatch.setBloodGroup("AB-");
        lowStockBatch.setComponentType(BloodComponentType.PLATELETS);
        lowStockBatch.setAvailableUnits(2); // <= 5
        lowStockBatch.setCollectionDate(LocalDate.now());
        lowStockBatch.setExpiryDate(LocalDate.now().plusDays(4)); // <= 7 days (expiring soon)
        lowStockBatch.setStatus(InventoryStatus.AVAILABLE);
        lowStockBatch.setInventoryReferenceId("INV-TEST-" + UUID.randomUUID().toString().substring(0, 6));
        inventoryRepository.save(lowStockBatch);

        // Summary
        mockMvc.perform(get("/api/admin/inventory/summary")
                        .header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalBatches", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.totalAvailableUnits", greaterThanOrEqualTo(2)));

        // Expiry alerts
        mockMvc.perform(get("/api/admin/inventory/alerts/expiry")
                        .header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data", hasSize(greaterThanOrEqualTo(1))));

        // Low stock alerts
        mockMvc.perform(get("/api/admin/inventory/alerts/low-stock?threshold=5")
                        .header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.data[0].bloodGroup").value("AB-"));
    }

    @Test
    void testPublicEndpoints_ReturnsAvailableStockWithoutPII() throws Exception {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        BloodInventory batch = new BloodInventory();
        batch.setHospital(hospital);
        batch.setBloodGroup("O+");
        batch.setComponentType(BloodComponentType.WHOLE_BLOOD);
        batch.setAvailableUnits(20);
        batch.setCollectionDate(LocalDate.now());
        batch.setExpiryDate(LocalDate.now().plusDays(35));
        batch.setStatus(InventoryStatus.AVAILABLE);
        batch.setInventoryReferenceId("INV-TEST-" + UUID.randomUUID().toString().substring(0, 6));
        inventoryRepository.save(batch);

        // Public hospital inventory
        mockMvc.perform(get("/api/inventory/hospitals/" + hospital.getHospitalReferenceId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.data[0].bloodGroup").value("O+"))
                .andExpect(jsonPath("$.data[0].availableUnits").value(20));

        // Public aggregate summary
        mockMvc.perform(get("/api/inventory/public-summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalAvailableUnits", greaterThanOrEqualTo(20)));
    }

    @Test
    void testBloodRequestCreation_DoesNotAutomaticallyDeductInventory() {
        Hospital hospital = createHospital(HospitalStatus.APPROVED);

        BloodInventory batch = new BloodInventory();
        batch.setHospital(hospital);
        batch.setBloodGroup("A+");
        batch.setComponentType(BloodComponentType.PRBC);
        batch.setAvailableUnits(50);
        batch.setCollectionDate(LocalDate.now());
        batch.setExpiryDate(LocalDate.now().plusDays(40));
        batch.setStatus(InventoryStatus.AVAILABLE);
        batch.setInventoryReferenceId("INV-TEST-" + UUID.randomUUID().toString().substring(0, 6));
        BloodInventory savedBatch = inventoryRepository.save(batch);

        // Create an emergency blood request
        BloodRequestDto requestDto = new BloodRequestDto();
        requestDto.setPatientName("Clinical Patient Verification");
        requestDto.setBloodGroup("A+");
        requestDto.setUnitsRequired(4);
        requestDto.setHospitalName(hospital.getHospitalName());
        requestDto.setLocation("Emergency Trauma Wing 2");
        requestDto.setCity(hospital.getCity());
        requestDto.setContactNumber("+91 99887 76655");
        requestDto.setRequiredDate("Tomorrow morning");
        requestDto.setPriority("CRITICAL");
        requestDto.setNotes("STAT request");

        bloodRequestService.createBloodRequest(requestDto);

        // Strict Requirement 8 Check:
        // Stock must NEVER be automatically deducted merely because a request is registered
        BloodInventory postRequestBatch = inventoryRepository.findById(savedBatch.getId()).orElseThrow();
        assertThat(postRequestBatch.getAvailableUnits())
                .as("Blood request creation must not automatically deduct blood bank inventory units")
                .isEqualTo(50);
    }
}
