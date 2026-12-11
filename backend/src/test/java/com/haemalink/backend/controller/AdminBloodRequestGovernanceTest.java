package com.haemalink.backend.controller;

import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.repository.BloodRequestRepository;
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
class AdminBloodRequestGovernanceTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private BloodRequestRepository bloodRequestRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    private BloodRequest createRequest() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        BloodRequest req = new BloodRequest();
        req.setTicketId("REQ-" + suffix);
        req.setPatientName("Patient " + suffix);
        req.setBloodGroup("AB-");
        req.setUnitsRequired(3);
        req.setHospitalName("Apex Trauma Center");
        req.setCity("Mumbai");
        req.setLocation("Dadar");
        req.setContactNumber("+91 99000 11223");
        req.setRequiredDate("2026-12-05");
        req.setPriority("HIGH - Within 12h");
        req.setStatus("Active Matching");
        req.setNotes("Surgical reserve requested");
        return bloodRequestRepository.save(req);
    }

    @Test
    void testRequestStatusAndPriorityUpdate() throws Exception {
        BloodRequest req = createRequest();

        String updatePayload = """
            {
                "status": "Fulfilled",
                "priority": "CRITICAL - STAT (Immediate)",
                "notes": "Matched with 3 units from Metro Blood Bank",
                "operatorName": "Triage Commander"
            }
            """;

        mockMvc.perform(patch("/api/admin/requests/" + req.getTicketId())
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updatePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("Fulfilled"))
                .andExpect(jsonPath("$.data.priority").value("CRITICAL - STAT (Immediate)"))
                .andExpect(jsonPath("$.data.notes").value("Matched with 3 units from Metro Blood Bank"));

        BloodRequest updated = bloodRequestRepository.findByTicketId(req.getTicketId()).orElseThrow();
        assertThat(updated.getStatus()).isEqualTo("Fulfilled");
        assertThat(updated.getPriority()).isEqualTo("CRITICAL - STAT (Immediate)");
    }
}
