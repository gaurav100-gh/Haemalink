package com.haemalink.backend.controller;

import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.repository.HospitalRepository;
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

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class AdminHospitalGovernanceTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private HospitalRepository hospitalRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    private Hospital createPendingHospital() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Hospital hospital = new Hospital();
        hospital.setHospitalName("Metro Trauma Center " + suffix);
        hospital.setRegNumber("LIC-MH-" + suffix);
        hospital.setEmail("metro." + suffix + "@hospital-test.org");
        hospital.setPhone("+91 22 9988 7766");
        hospital.setAddress("404 Health Avenue");
        hospital.setCity("Mumbai");
        hospital.setContactPerson("Dr. Sharma");
        hospital.setHospitalType("Tertiary Care Hospital");
        hospital.setBloodBankAvailable(true);
        hospital.setStatus(HospitalStatus.PENDING);
        return hospitalRepository.save(hospital);
    }

    @Test
    void testHospitalApprovalFlow() throws Exception {
        Hospital hospital = createPendingHospital();
        assertThat(hospital.getStatus()).isEqualTo(HospitalStatus.PENDING);

        String payload = """
            {
                "decision": "APPROVED",
                "notes": "Verified against state medical registry. Valid accreditation.",
                "operatorName": "Lead Auditor"
            }
            """;

        mockMvc.perform(post("/api/admin/hospitals/" + hospital.getHospitalReferenceId() + "/review")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.reviewerNotes").value("Verified against state medical registry. Valid accreditation."));

        Hospital updated = hospitalRepository.findByHospitalReferenceId(hospital.getHospitalReferenceId()).orElseThrow();
        assertThat(updated.getStatus()).isEqualTo(HospitalStatus.APPROVED);
        assertThat(updated.getReviewedAt()).isNotNull();
    }

    @Test
    void testHospitalSuspensionAndReinstatement() throws Exception {
        Hospital hospital = createPendingHospital();

        // Approve first
        hospital.setStatus(HospitalStatus.APPROVED);
        hospitalRepository.save(hospital);

        // Suspend
        mockMvc.perform(post("/api/admin/hospitals/" + hospital.getHospitalReferenceId() + "/suspend")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"License renewal pending\", \"operatorName\":\"Admin Officer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("SUSPENDED"));

        Hospital suspended = hospitalRepository.findByHospitalReferenceId(hospital.getHospitalReferenceId()).orElseThrow();
        assertThat(suspended.getStatus()).isEqualTo(HospitalStatus.SUSPENDED);

        // Reinstate
        mockMvc.perform(post("/api/admin/hospitals/" + hospital.getHospitalReferenceId() + "/reinstate")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\":\"License renewal verified\", \"operatorName\":\"Admin Officer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        Hospital reinstated = hospitalRepository.findByHospitalReferenceId(hospital.getHospitalReferenceId()).orElseThrow();
        assertThat(reinstated.getStatus()).isEqualTo(HospitalStatus.APPROVED);
    }

    @Test
    void testAdminHospitalListingReturnsAllStatuses() throws Exception {
        Hospital pending = createPendingHospital();

        Hospital approved = createPendingHospital();
        approved.setStatus(HospitalStatus.APPROVED);
        hospitalRepository.save(approved);

        Hospital rejected = createPendingHospital();
        rejected.setStatus(HospitalStatus.REJECTED);
        hospitalRepository.save(rejected);

        Hospital suspended = createPendingHospital();
        suspended.setStatus(HospitalStatus.SUSPENDED);
        hospitalRepository.save(suspended);

        mockMvc.perform(get("/api/admin/hospitals")
                        .header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[?(@.hospitalReferenceId == '" + pending.getHospitalReferenceId() + "')].status").value("PENDING"))
                .andExpect(jsonPath("$.data[?(@.hospitalReferenceId == '" + approved.getHospitalReferenceId() + "')].status").value("APPROVED"))
                .andExpect(jsonPath("$.data[?(@.hospitalReferenceId == '" + rejected.getHospitalReferenceId() + "')].status").value("REJECTED"))
                .andExpect(jsonPath("$.data[?(@.hospitalReferenceId == '" + suspended.getHospitalReferenceId() + "')].status").value("SUSPENDED"));
    }
}
