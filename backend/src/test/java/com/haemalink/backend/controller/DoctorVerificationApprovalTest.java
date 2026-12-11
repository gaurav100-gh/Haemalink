package com.haemalink.backend.controller;

import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.DonorVerificationEvent;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.model.VerificationDecision;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.DonorVerificationEventRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.support.TestDonors;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end checks for doctor-gated medical verification, plus the guarantee
 * that public donor endpoints never leak contact or reviewer details.
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase1-test-admin-key")
class DoctorVerificationApprovalTest {

    private static final String ADMIN_KEY = "phase1-test-admin-key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private DonorVerificationEventRepository eventRepository;

    @Autowired
    private DoctorRepository doctorRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private JwtTokenProvider tokenProvider;

    private MockMvc mockMvc;
    private String currentDoctorJwt;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    private String registerDoctor() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName("ROLE_DOCTOR")
                .orElseGet(() -> roleRepository.save(new Role("ROLE_DOCTOR", "Doctor")));

        User docUser = new User();
        docUser.setUsername("doc_" + suffix);
        docUser.setEmail("doc." + suffix + "@haemalink-test.org");
        docUser.setPasswordHash("hashed_pwd");
        docUser.setEnabled(true);
        docUser.setLocked(false);
        docUser.setPasswordChangeRequired(false);
        docUser.setRoles(Collections.singleton(role));
        docUser = userRepository.saveAndFlush(docUser);

        Doctor doctor = new Doctor();
        doctor.setDoctorReferenceId("DOC-" + suffix.toUpperCase());
        doctor.setFullName("Dr. Approval Test " + suffix);
        doctor.setEmail(docUser.getEmail());
        doctor.setPhone("+91 98765 43210");
        doctor.setRegNumber("MCI-APP-" + suffix);
        doctor.setSpecialization("Transfusion Medicine");
        doctor.setStatus(DoctorStatus.PENDING);
        doctor.setUserId(docUser.getId());
        doctor = doctorRepository.saveAndFlush(doctor);

        this.currentDoctorJwt = tokenProvider.generateAccessToken(docUser);
        return doctor.getDoctorReferenceId();
    }

    private void verifyDoctor(String doctorReferenceId) {
        Doctor doctor = doctorRepository.findByDoctorReferenceId(doctorReferenceId).orElseThrow();
        doctor.setStatus(DoctorStatus.VERIFIED);
        doctor.setVerifiedAt(LocalDateTime.now());
        doctorRepository.saveAndFlush(doctor);
    }

    private Donor createDonor() {
        Donor donor = TestDonors.newDonor("Available Now");
        return donorRepository.saveAndFlush(donor);
    }

    private void submitDecision(String doctorRef, String donorRef, String decision, String notes)
            throws Exception {
        String payload = notes == null
                ? "{\"decision\":\"" + decision + "\"}"
                : "{\"decision\":\"" + decision + "\",\"notes\":\"" + notes + "\"}";

        mockMvc.perform(post("/api/doctors/{doctorRef}/donors/{donorRef}/verification",
                        doctorRef, donorRef)
                        .header("Authorization", "Bearer " + currentDoctorJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk());
    }

    @Test
    void pendingDoctorCannotRecordDecision() throws Exception {
        String doctorRef = registerDoctor();
        Donor donor = createDonor();

        mockMvc.perform(post("/api/doctors/{doctorRef}/donors/{donorRef}/verification",
                        doctorRef, donor.getDonorReferenceId())
                        .header("Authorization", "Bearer " + currentDoctorJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getMedicalStatus()).isEqualTo(DonorMedicalStatus.UNVERIFIED);
        assertThat(reloaded.getMedicalReviewedBy()).isNull();
        assertThat(reloaded.getMedicalReviewedAt()).isNull();
        assertThat(eventRepository.findByDonorIdOrderByCreatedAtDesc(donor.getId())).isEmpty();
    }

    @Test
    void unauthenticatedDoctorCannotRecordDecision() throws Exception {
        String doctorRef = registerDoctor();
        Donor donor = createDonor();

        mockMvc.perform(post("/api/doctors/{doctorRef}/donors/{donorRef}/verification",
                        doctorRef, donor.getDonorReferenceId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void verifiedDoctorApprovalUpdatesDonorAndAuditTrail() throws Exception {
        String doctorRef = registerDoctor();
        verifyDoctor(doctorRef);

        Donor donor = createDonor();
        submitDecision(doctorRef, donor.getDonorReferenceId(), "APPROVED", "Haemoglobin within range");

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getMedicalStatus()).isEqualTo(DonorMedicalStatus.APPROVED);
        assertThat(reloaded.getMedicalReviewedBy()).isNotNull();
        assertThat(reloaded.getMedicalReviewedAt()).isNotNull();
        assertThat(reloaded.getMedicalNotes()).isEqualTo("Haemoglobin within range");

        List<DonorVerificationEvent> events =
                eventRepository.findByDonorIdOrderByCreatedAtDesc(donor.getId());
        assertThat(events).hasSize(1);
        assertThat(events.get(0).getDecision()).isEqualTo(VerificationDecision.APPROVED);
        assertThat(events.get(0).getDoctorId()).isEqualTo(reloaded.getMedicalReviewedBy());

        mockMvc.perform(get("/api/donors/eligible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].donorReferenceId", hasItem(donor.getDonorReferenceId())))
                .andExpect(jsonPath("$.data[0].email").doesNotExist())
                .andExpect(jsonPath("$.data[0].phone").doesNotExist())
                .andExpect(jsonPath("$.data[0].medicalNotes").doesNotExist())
                .andExpect(jsonPath("$.data[0].medicalReviewedBy").doesNotExist());
    }

    @Test
    void rejectedDonorIsNotEligible() throws Exception {
        String doctorRef = registerDoctor();
        verifyDoctor(doctorRef);

        Donor donor = createDonor();
        submitDecision(doctorRef, donor.getDonorReferenceId(), "REJECTED", "Low haemoglobin");

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getMedicalStatus()).isEqualTo(DonorMedicalStatus.REJECTED);

        mockMvc.perform(get("/api/donors/eligible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].donorReferenceId",
                        org.hamcrest.Matchers.not(hasItem(donor.getDonorReferenceId()))));
    }

    @Test
    void approvedButUnavailableDonorIsNotEligible() throws Exception {
        String doctorRef = registerDoctor();
        verifyDoctor(doctorRef);

        Donor donor = createDonor();
        submitDecision(doctorRef, donor.getDonorReferenceId(), "APPROVED", null);

        donor.setAvailabilityStatus("Temporarily Unavailable");
        donorRepository.saveAndFlush(donor);

        mockMvc.perform(get("/api/donors/eligible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].donorReferenceId",
                        org.hamcrest.Matchers.not(hasItem(donor.getDonorReferenceId()))));
    }

    @Test
    void publicDonorEndpointsNeverExposeContactOrReviewerDetails() throws Exception {
        Donor donor = createDonor();

        mockMvc.perform(get("/api/donors"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].donorReferenceId").exists())
                .andExpect(jsonPath("$.data[0].email").doesNotExist())
                .andExpect(jsonPath("$.data[0].phone").doesNotExist())
                .andExpect(jsonPath("$.data[0].medicalNotes").doesNotExist())
                .andExpect(jsonPath("$.data[0].medicalReviewedBy").doesNotExist())
                .andExpect(jsonPath("$.data[0].medicalReviewedAt").doesNotExist());

        mockMvc.perform(get("/api/donors/{id}", donor.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.donorReferenceId").value(donor.getDonorReferenceId()))
                .andExpect(jsonPath("$.data.email").doesNotExist())
                .andExpect(jsonPath("$.data.phone").doesNotExist())
                .andExpect(jsonPath("$.data.medicalNotes").doesNotExist());
    }
}
