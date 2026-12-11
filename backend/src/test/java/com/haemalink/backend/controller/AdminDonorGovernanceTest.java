package com.haemalink.backend.controller;

import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.support.TestDonors;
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

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class AdminDonorGovernanceTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test
    void testDonorContactMaskingAndAuditLoggedReveal() throws Exception {
        Donor donor = donorRepository.save(TestDonors.newDonor("Available Now"));

        // 1. Querying donor list masks contact information
        mockMvc.perform(get("/api/admin/donors")
                        .header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].contactRevealed").value(false))
                .andExpect(jsonPath("$.data[0].phone").value(org.hamcrest.Matchers.containsString("•••")))
                .andExpect(jsonPath("$.data[0].email").value(org.hamcrest.Matchers.containsString("•••")));

        // 2. Unmasking contact details requires justification and produces an audit record
        String revealPayload = """
            {
                "operatorName": "Clinical Supervisor",
                "reason": "STAT trauma emergency dispatch crossmatch verification"
            }
            """;

        mockMvc.perform(post("/api/admin/donors/" + donor.getDonorReferenceId() + "/reveal-contact")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(revealPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.contactRevealed").value(true))
                .andExpect(jsonPath("$.data.phone").value(donor.getPhone()))
                .andExpect(jsonPath("$.data.email").value(donor.getEmail()));

        // 3. Confirm append-only audit log entry exists
        List<AdminAuditLog> logs = auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("DONOR", donor.getDonorReferenceId());
        assertThat(logs).isNotEmpty();
        assertThat(logs.get(0).getAction()).isEqualTo("DONOR_CONTACT_REVEAL");
        assertThat(logs.get(0).getOperatorName()).isEqualTo("Clinical Supervisor");
        assertThat(logs.get(0).getDetails()).contains("STAT trauma emergency dispatch");
    }
}
