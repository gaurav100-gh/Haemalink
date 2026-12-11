package com.haemalink.backend.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
public class ApiControllerTest {

    @Autowired
    private WebApplicationContext context;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test
    void testHealthEndpoint() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HaemaLink backend is running"))
                .andExpect(jsonPath("$.databaseSchema").isString())
                .andExpect(jsonPath("$.syntheticIsolation").isBoolean());

        HealthController sharedDbHealth = new HealthController("jdbc:mysql://localhost:3306/haemalink?useSSL=false");
        var sharedResp = sharedDbHealth.getHealth();
        assertEquals("haemalink", sharedResp.get("databaseSchema"));
        assertFalse((Boolean) sharedResp.get("syntheticIsolation"));

        HealthController syntheticDbHealth = new HealthController("jdbc:mysql://localhost:3306/haemalink_empty_test?useSSL=false");
        var syntheticResp = syntheticDbHealth.getHealth();
        assertEquals("haemalink_empty_test", syntheticResp.get("databaseSchema"));
        assertTrue((Boolean) syntheticResp.get("syntheticIsolation"));
    }

    @Test
    @Transactional
    void testDonorRegistration_Success() throws Exception {
        String email = "aarav.sharma." + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        String jsonPayload = """
            {
                "fullName": "Aarav Sharma",
                "email": "%s",
                "phone": "+91 9876543210",
                "age": 28,
                "gender": "Male",
                "bloodGroup": "O+",
                "city": "Mumbai",
                "location": "Bandra West",
                "lastDonated": "2026-01-10",
                "availabilityStatus": "Available Now",
                "consentAgreed": true
            }
            """.formatted(email);

        mockMvc.perform(post("/api/donors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.fullName").value("Aarav Sharma"))
                .andExpect(jsonPath("$.data.bloodGroup").value("O+"))
                .andExpect(jsonPath("$.data.donorReferenceId").isNotEmpty())
                .andExpect(jsonPath("$.data.email").doesNotExist())
                .andExpect(jsonPath("$.data.phone").doesNotExist());
    }

    @Test
    void testDonorRegistration_ValidationFailure() throws Exception {
        String invalidPayload = """
            {
                "fullName": "A",
                "email": "not-an-email",
                "phone": "123",
                "age": 14,
                "gender": "Male",
                "bloodGroup": "O+",
                "city": "",
                "location": "",
                "consentAgreed": false
            }
            """;

        mockMvc.perform(post("/api/donors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errors.fullName").exists())
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.age").exists())
                .andExpect(jsonPath("$.errors.consentAgreed").exists());
    }

    @Test
    void testBloodRequest_Success() throws Exception {
        String requestPayload = """
            {
                "patientName": "Patient RK-901",
                "bloodGroup": "B-",
                "unitsRequired": 2,
                "hospitalName": "Lilavati Hospital",
                "city": "Mumbai",
                "location": "Bandra",
                "contactNumber": "9876543210",
                "requiredDate": "2026-11-25",
                "priority": "HIGH - Within 12h",
                "notes": "Urgent surgical standby"
            }
            """;

        mockMvc.perform(post("/api/requests")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.patientName").value("Patient RK-901"))
                .andExpect(jsonPath("$.data.ticketId").isNotEmpty());
    }

    @Test
    void testBloodRequest_ValidationFailure() throws Exception {
        String invalidRequestPayload = """
            {
                "patientName": "",
                "bloodGroup": "",
                "unitsRequired": 0,
                "hospitalName": "",
                "city": "",
                "location": "",
                "contactNumber": "invalid",
                "requiredDate": "",
                "priority": ""
            }
            """;

        mockMvc.perform(post("/api/requests")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidRequestPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errors.patientName").exists())
                .andExpect(jsonPath("$.errors.unitsRequired").exists());
    }

    @Test
    void testGetDonorsAndRequests() throws Exception {
        mockMvc.perform(get("/api/donors"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").isArray());

        mockMvc.perform(get("/api/requests"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").isArray());
    }
}
