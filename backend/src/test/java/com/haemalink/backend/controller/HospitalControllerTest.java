package com.haemalink.backend.controller;

import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.repository.HospitalRepository;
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
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
public class HospitalControllerTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private HospitalRepository hospitalRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    private String uniqueRegNumber() {
        return "REG-TEST-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private String payload(String regNumber) {
        return """
            {
                "hospitalName": "HaemaLink Test Medical Center",
                "regNumber": "%s",
                "email": "bloodbank@haemalink-test.org",
                "phone": "+91 22 5550 1234",
                "address": "Plot 7, Health City, Sector 12",
                "city": "Mumbai",
                "contactPerson": "Dr. Test In-Charge (Blood Bank Director)",
                "hospitalType": "Multi-Specialty Private Tertiary"
            }
            """.formatted(regNumber);
    }

    private Hospital createHospitalWithStatus(HospitalStatus status) {
        String suffix = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Hospital hospital = new Hospital();
        hospital.setHospitalName("Test Hospital " + suffix);
        hospital.setRegNumber("LIC-TEST-" + suffix);
        hospital.setEmail("test.hospital." + suffix + "@haemalink-test.org");
        hospital.setPhone("+91 22 5550 " + (1000 + (int)(Math.random() * 9000)));
        hospital.setAddress("Health Campus Plot " + suffix);
        hospital.setCity("Mumbai");
        hospital.setContactPerson("Dr. Director " + suffix);
        hospital.setHospitalType("Multi-Specialty Private Tertiary");
        hospital.setBloodBankAvailable(true);
        hospital.setStatus(status);
        return hospitalRepository.save(hospital);
    }

    @Test
    void testHospitalRegistration_Success() throws Exception {
        String regNumber = uniqueRegNumber();

        mockMvc.perform(post("/api/hospitals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload(regNumber)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.hospitalName").value("HaemaLink Test Medical Center"))
                .andExpect(jsonPath("$.data.regNumber").value(regNumber))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.hospitalReferenceId").isNotEmpty());

        Hospital registered = hospitalRepository.findByRegNumber(regNumber).orElseThrow();
        assertThat(registered.getStatus()).isEqualTo(HospitalStatus.PENDING);
    }

    @Test
    void testHospitalRegistration_DuplicateRegNumberRejected() throws Exception {
        String regNumber = uniqueRegNumber();

        mockMvc.perform(post("/api/hospitals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload(regNumber)))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/hospitals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload(regNumber)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message", containsString("already registered")));
    }

    @Test
    void testHospitalRegistration_ValidationFailure() throws Exception {
        String invalidPayload = """
            {
                "hospitalName": "A",
                "regNumber": "",
                "email": "not-an-email",
                "phone": "123",
                "address": "",
                "city": "",
                "contactPerson": "",
                "hospitalType": ""
            }
            """;

        mockMvc.perform(post("/api/hospitals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errors.hospitalName").exists())
                .andExpect(jsonPath("$.errors.regNumber").exists())
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.phone").exists())
                .andExpect(jsonPath("$.errors.address").exists())
                .andExpect(jsonPath("$.errors.city").exists())
                .andExpect(jsonPath("$.errors.contactPerson").exists())
                .andExpect(jsonPath("$.errors.hospitalType").exists());
    }

    @Test
    void testGetHospitals_ReturnsOnlyApprovedHospitals() throws Exception {
        Hospital approved = createHospitalWithStatus(HospitalStatus.APPROVED);
        Hospital pending = createHospitalWithStatus(HospitalStatus.PENDING);
        Hospital rejected = createHospitalWithStatus(HospitalStatus.REJECTED);
        Hospital suspended = createHospitalWithStatus(HospitalStatus.SUSPENDED);

        mockMvc.perform(get("/api/hospitals"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").isArray())
                .andExpect(jsonPath("$.data[*].hospitalReferenceId", hasItem(approved.getHospitalReferenceId())))
                .andExpect(jsonPath("$.data[*].hospitalReferenceId", not(hasItem(pending.getHospitalReferenceId()))))
                .andExpect(jsonPath("$.data[*].hospitalReferenceId", not(hasItem(rejected.getHospitalReferenceId()))))
                .andExpect(jsonPath("$.data[*].hospitalReferenceId", not(hasItem(suspended.getHospitalReferenceId()))));
    }
}
