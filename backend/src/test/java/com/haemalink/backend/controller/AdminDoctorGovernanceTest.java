package com.haemalink.backend.controller;

import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.repository.DoctorRepository;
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
class AdminDoctorGovernanceTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DoctorRepository doctorRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    private Doctor createPendingDoctor() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Doctor doctor = new Doctor();
        doctor.setFullName("Dr. Governance Test " + suffix);
        doctor.setEmail("dr.gov." + suffix + "@haemalink-test.org");
        doctor.setPhone("+91 98111 22334");
        doctor.setRegNumber("MCI-GOV-" + suffix);
        doctor.setSpecialization("Hematology & Transfusion Medicine");
        doctor.setStatus(DoctorStatus.PENDING);
        doctor.setDoctorReferenceId("DOC-" + (1000 + (int)(Math.random() * 9000)));
        return doctorRepository.save(doctor);
    }

    @Test
    void testDoctorVerificationAndSuspensionFlow() throws Exception {
        Doctor doctor = createPendingDoctor();
        assertThat(doctor.getStatus()).isEqualTo(DoctorStatus.PENDING);

        // Verify
        mockMvc.perform(post("/api/admin/doctors/" + doctor.getDoctorReferenceId() + "/verify")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"operatorName\":\"Medical Registrar\", \"notes\":\"NMC credentials active\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("VERIFIED"));

        Doctor verified = doctorRepository.findByDoctorReferenceId(doctor.getDoctorReferenceId()).orElseThrow();
        assertThat(verified.getStatus()).isEqualTo(DoctorStatus.VERIFIED);
        assertThat(verified.getVerifiedAt()).isNotNull();

        // Suspend
        mockMvc.perform(post("/api/admin/doctors/" + doctor.getDoctorReferenceId() + "/suspend")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"operatorName\":\"Ethics Board\", \"reason\":\"Pending credential audit\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("SUSPENDED"));

        Doctor suspended = doctorRepository.findByDoctorReferenceId(doctor.getDoctorReferenceId()).orElseThrow();
        assertThat(suspended.getStatus()).isEqualTo(DoctorStatus.SUSPENDED);

        // Reinstate
        mockMvc.perform(post("/api/admin/doctors/" + doctor.getDoctorReferenceId() + "/reinstate")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"operatorName\":\"Ethics Board\", \"notes\":\"Audit cleared\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("VERIFIED"));
    }
}
