package com.haemalink.backend.controller;

import com.haemalink.backend.repository.DonorRepository;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
public class DonorDuplicateEmailTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DonorRepository donorRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    private String payload(String email) {
        return """
            {
                "fullName": "Duplicate Email Test Donor",
                "email": "%s",
                "phone": "+91 98765 43210",
                "age": 30,
                "gender": "Male",
                "bloodGroup": "O+",
                "city": "Mumbai",
                "location": "Duplicate Test Road",
                "lastDonated": null,
                "availabilityStatus": "Available Now",
                "consentAgreed": true
            }
            """.formatted(email);
    }

    @Test
    void testDuplicateDonorEmailRejected() throws Exception {
        String email = "duplicate.test." + UUID.randomUUID().toString().substring(0, 8) + "@haemalink-test.org";

        mockMvc.perform(post("/api/donors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload(email)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.donorReferenceId").isNotEmpty())
                .andExpect(jsonPath("$.data.email").doesNotExist());

        // Same address in a different case must still be rejected.
        mockMvc.perform(post("/api/donors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload(email.toUpperCase())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message", containsString("already registered")));

        assertThat(donorRepository.countByEmailIgnoreCase(email)).isEqualTo(1);
    }
}
