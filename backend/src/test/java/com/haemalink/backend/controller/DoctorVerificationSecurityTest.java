package com.haemalink.backend.controller;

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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Historical check confirming unauthenticated requests cannot access protected doctor endpoints.
 * In Phase 4.3, all doctor endpoints require Spring Security ROLE_DOCTOR JWT authentication.
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase1-test-admin-key")
class DoctorVerificationSecurityTest {

    private static final String ADMIN_KEY = "phase1-test-admin-key";

    @Autowired
    private WebApplicationContext context;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    private String doctorPayload() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        return """
            {
                "fullName": "Dr. Security Test",
                "email": "doctor.security.%s@haemalink-test.org",
                "phone": "+91 98765 43210",
                "regNumber": "MCI-SEC-%s",
                "specialization": "Hematology"
            }
            """.formatted(suffix, suffix);
    }

    @Test
    void doctorRegistrationWithoutAdminKeyIsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/doctors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(doctorPayload()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void doctorRegistrationWithWrongAdminKeyIsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/doctors")
                        .header("X-Admin-Key", "not-the-configured-key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(doctorPayload()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void verificationQueueWithoutJwtIsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/doctors/verification-queue"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void approvalEndpointWithoutJwtIsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/doctors/DOC-0000/donors/DNR-0000/verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void doctorRegistrationWithAdminKeyAloneIsRejectedWithoutJwt() throws Exception {
        mockMvc.perform(post("/api/doctors")
                        .header("X-Admin-Key", ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(doctorPayload()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }
}
