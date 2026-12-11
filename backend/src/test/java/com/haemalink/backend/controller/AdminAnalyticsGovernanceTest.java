package com.haemalink.backend.controller;

import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Tests the Super Admin read-only analytics and reporting endpoints.
 * Verifies security gating, aggregated statistics calculation, and date-range filtering.
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class AdminAnalyticsGovernanceTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private BloodRequestRepository bloodRequestRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    @Autowired
    private DoctorRepository doctorRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
        seedData();
    }

    private void seedData() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        // Seed Donor
        Donor donor = new Donor();
        donor.setFullName("Test Donor " + suffix);
        donor.setEmail("donor_" + suffix + "@analytics.test");
        donor.setPhone("+91 91234 56789");
        donor.setAge(28);
        donor.setGender("Female");
        donor.setBloodGroup("O-");
        donor.setCity("Pune");
        donor.setLocation("Kothrud");
        donor.setMedicalStatus(DonorMedicalStatus.APPROVED);
        donor.setAvailabilityStatus("Available Now");
        donor.setConsentAgreed(true);
        donorRepository.save(donor);

        // Seed Blood Request
        BloodRequest req = new BloodRequest();
        req.setTicketId("REQ-" + suffix);
        req.setPatientName("Patient " + suffix);
        req.setBloodGroup("O-");
        req.setUnitsRequired(4);
        req.setHospitalName("Ruby Hall Clinic");
        req.setCity("Pune");
        req.setLocation("Sasoon Road");
        req.setContactNumber("+91 98888 77777");
        req.setRequiredDate("2026-12-10");
        req.setPriority("CRITICAL - STAT (Immediate)");
        req.setStatus("Fulfilled");
        bloodRequestRepository.save(req);

        // Seed Hospital
        Hospital hosp = new Hospital();
        hosp.setHospitalName("Ruby Hall Clinic " + suffix);
        hosp.setRegNumber("HOSP-REG-" + suffix);
        hosp.setEmail("ruby_" + suffix + "@test.org");
        hosp.setPhone("+91 99999 88888");
        hosp.setAddress("40 Sasoon Rd");
        hosp.setCity("Pune");
        hosp.setContactPerson("Dr. Sharma");
        hosp.setHospitalType("Super Specialty");
        hosp.setBloodBankAvailable(true);
        hosp.setStatus(HospitalStatus.APPROVED);
        hospitalRepository.save(hosp);

        // Seed Doctor
        Doctor doc = new Doctor();
        doc.setDoctorReferenceId("DOC-" + suffix);
        doc.setFullName("Dr. Anil " + suffix);
        doc.setEmail("anil_" + suffix + "@hospital.test");
        doc.setPhone("+91 97777 66666");
        doc.setRegNumber("MCI-" + suffix);
        doc.setSpecialization("Transfusion Medicine");
        doc.setStatus(DoctorStatus.VERIFIED);
        doctorRepository.save(doc);
    }

    @Test
    void testAnalyticsEndpointsSecurityGate() throws Exception {
        MockMvc secureMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity())
                .build();

        // Without JWT -> 401 Unauthorized
        secureMvc.perform(get("/api/admin/analytics/summary"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        secureMvc.perform(get("/api/admin/analytics/donors"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        secureMvc.perform(get("/api/admin/analytics/requests"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        secureMvc.perform(get("/api/admin/analytics/hospitals"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        secureMvc.perform(get("/api/admin/analytics/doctors"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        // With X-Admin-Key alone (without JWT) -> 401 Unauthorized
        secureMvc.perform(get("/api/admin/analytics/summary").header(HEADER, ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void testDonorAnalytics() throws Exception {
        mockMvc.perform(get("/api/admin/analytics/donors").header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalDonors", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.approvedDonors", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.unverifiedDonors", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$.data.deferredDonors", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$.data.rejectedDonors", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$.data.donorsByBloodGroup", not(empty())))
                .andExpect(jsonPath("$.data.donorsByCity", not(empty())))
                .andExpect(jsonPath("$.data.donorsByAvailability", not(empty())))
                // Verify PII is not leaked
                .andExpect(jsonPath("$.data.phone").doesNotExist())
                .andExpect(jsonPath("$.data.email").doesNotExist())
                .andExpect(jsonPath("$.data.medicalNotes").doesNotExist());
    }

    @Test
    void testBloodRequestAnalytics() throws Exception {
        mockMvc.perform(get("/api/admin/analytics/requests").header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalRequests", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.fulfilledRequests", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.criticalRequests", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.totalUnitsRequired", greaterThanOrEqualTo(4)))
                .andExpect(jsonPath("$.data.requestsByStatus", not(empty())))
                .andExpect(jsonPath("$.data.requestsByBloodGroup", not(empty())));
    }

    @Test
    void testHospitalAnalytics() throws Exception {
        mockMvc.perform(get("/api/admin/analytics/hospitals").header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalHospitals", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.approvedHospitals", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.hospitalsByType", not(empty())));
    }

    @Test
    void testDoctorAnalytics() throws Exception {
        mockMvc.perform(get("/api/admin/analytics/doctors").header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalDoctors", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.verifiedDoctors", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.data.doctorsBySpecialization", not(empty())));
    }

    @Test
    void testAnalyticsSummaryComposite() throws Exception {
        mockMvc.perform(get("/api/admin/analytics/summary").header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.donorAnalytics").exists())
                .andExpect(jsonPath("$.data.requestAnalytics").exists())
                .andExpect(jsonPath("$.data.hospitalAnalytics").exists())
                .andExpect(jsonPath("$.data.doctorAnalytics").exists())
                .andExpect(jsonPath("$.data.generatedAt").exists());
    }

    @Test
    void testDateRangeFiltering() throws Exception {
        // Broad range matching current year
        mockMvc.perform(get("/api/admin/analytics/donors")
                        .header(HEADER, ADMIN_KEY)
                        .param("startDate", "2020-01-01")
                        .param("endDate", "2030-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalDonors", greaterThanOrEqualTo(1)));

        // Future range matching nothing
        mockMvc.perform(get("/api/admin/analytics/donors")
                        .header(HEADER, ADMIN_KEY)
                        .param("startDate", "2099-01-01")
                        .param("endDate", "2099-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalDonors").value(0))
                .andExpect(jsonPath("$.data.approvedDonors").value(0));
    }
}
