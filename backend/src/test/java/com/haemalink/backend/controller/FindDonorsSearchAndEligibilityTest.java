package com.haemalink.backend.controller;

import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class FindDonorsSearchAndEligibilityTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private DoctorRepository doctorRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    private Hospital createHospital(String suffix, HospitalStatus status) {
        Hospital h = new Hospital();
        h.setHospitalName("Hospital " + suffix);
        h.setRegNumber("REG-FD-" + suffix);
        h.setEmail("hosp." + suffix + "@haemalink-test.org");
        h.setPhone("+91 22 4000 " + Math.abs(suffix.hashCode() % 9000 + 1000));
        h.setAddress("Main Road, " + suffix);
        h.setCity("Mumbai");
        h.setContactPerson("Director " + suffix);
        h.setHospitalType("Tertiary Care");
        h.setBloodBankAvailable(true);
        h.setStatus(status);
        return hospitalRepository.saveAndFlush(h);
    }

    private Doctor createDoctor(String suffix, Long hospitalId, DoctorStatus status) {
        Doctor d = new Doctor();
        d.setDoctorReferenceId("DOC-FD-" + suffix);
        d.setFullName("Dr. Find " + suffix);
        d.setEmail("doc." + suffix + "@haemalink-test.org");
        d.setPhone("+91 98111 " + String.format("%05d", Math.abs(suffix.hashCode()) % 100000));
        d.setRegNumber("MCI-FD-" + suffix);
        d.setSpecialization("Transfusion Medicine");
        d.setHospitalId(hospitalId);
        d.setStatus(status);
        if (status == DoctorStatus.VERIFIED) {
            d.setVerifiedAt(LocalDateTime.now());
        }
        return doctorRepository.saveAndFlush(d);
    }

    private Donor createDonor(String suffix, String fullName, String bloodGroup, String city, String location,
                              String availability, DonorMedicalStatus medStatus, Long reviewedByDoctorId) {
        Donor donor = new Donor();
        donor.setDonorReferenceId("DNR-FD-" + suffix);
        donor.setFullName(fullName);
        donor.setEmail("donor." + suffix + "@haemalink-test.org");
        donor.setPhone("+91 98222 " + String.format("%05d", Math.abs(suffix.hashCode()) % 100000));
        donor.setAge(30);
        donor.setGender("Female");
        donor.setBloodGroup(bloodGroup);
        donor.setCity(city);
        donor.setLocation(location);
        donor.setAvailabilityStatus(availability);
        donor.setMedicalStatus(medStatus);
        donor.setMedicalReviewedBy(reviewedByDoctorId);
        if (medStatus != DonorMedicalStatus.UNVERIFIED) {
            donor.setMedicalReviewedAt(LocalDateTime.now());
            donor.setMedicalNotes("Confidential internal clinical screening note " + suffix);
        }
        donor.setConsentAgreed(true);
        return donorRepository.saveAndFlush(donor);
    }

    @Test
    @DisplayName("Public Find Donors eligible endpoint enforces strict medical/doctor/hospital eligibility, supports multi-filter backend search, and masks PII")
    void testEligibleDonorSearchFiltersAndStrictEligibility() throws Exception {
        String s = UUID.randomUUID().toString().substring(0, 6);

        Hospital approvedHospital = createHospital("APP-" + s, HospitalStatus.APPROVED);
        Hospital suspendedHospital = createHospital("SUS-" + s, HospitalStatus.SUSPENDED);

        Doctor verifiedDoc = createDoctor("VER-" + s, approvedHospital.getId(), DoctorStatus.VERIFIED);
        Doctor docUnderSuspendedHospital = createDoctor("HOSP-SUS-" + s, suspendedHospital.getId(), DoctorStatus.VERIFIED);
        Doctor suspendedDoc = createDoctor("DOC-SUS-" + s, approvedHospital.getId(), DoctorStatus.SUSPENDED);

        // Eligible #1: Approved by VERIFIED doctor at APPROVED hospital + Available Now
        Donor eligibleMumbai = createDonor("ELIG1-" + s, "Priya Sharma", "O+", "Mumbai", "Andheri West",
                "Available Now", DonorMedicalStatus.APPROVED, verifiedDoc.getId());

        // Eligible #2: Different city / blood group
        Donor eligibleBengaluru = createDonor("ELIG2-" + s, "Rohan Verma", "A+", "Bengaluru", "Indiranagar",
                "Available Now", DonorMedicalStatus.APPROVED, verifiedDoc.getId());

        // Excluded #1: Approved but Temporarily Unavailable
        Donor approvedUnavailable = createDonor("UNAV-" + s, "Unavailable Donor", "O+", "Mumbai", "Andheri East",
                "Temporarily Unavailable", DonorMedicalStatus.APPROVED, verifiedDoc.getId());

        // Excluded #2: Unverified / pending donor
        Donor unverifiedPending = createDonor("PEND-" + s, "Pending Volunteer", "O+", "Mumbai", "Andheri West",
                "Available Now", DonorMedicalStatus.UNVERIFIED, null);

        // Excluded #3: Approved by doctor under SUSPENDED hospital
        Donor underSuspendedHospital = createDonor("SHOSP-" + s, "Hospital Suspended Donor", "B+", "Chennai", "T Nagar",
                "Available Now", DonorMedicalStatus.APPROVED, docUnderSuspendedHospital.getId());

        // Excluded #4: Approved by SUSPENDED doctor
        Donor bySuspendedDoc = createDonor("SDOC-" + s, "Doctor Suspended Donor", "AB+", "Delhi", "Connaught Place",
                "Available Now", DonorMedicalStatus.APPROVED, suspendedDoc.getId());

        // 1. Default unfiltered search returns ONLY eligible donors and NEVER unverified/suspended/unavailable
        MvcResult defaultRes = mockMvc.perform(get("/api/donors/eligible"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andReturn();
        String defaultBody = defaultRes.getResponse().getContentAsString();
        assertThat(defaultBody)
                .contains(eligibleMumbai.getDonorReferenceId())
                .contains(eligibleBengaluru.getDonorReferenceId())
                .doesNotContain(approvedUnavailable.getDonorReferenceId())
                .doesNotContain(unverifiedPending.getDonorReferenceId())
                .doesNotContain(underSuspendedHospital.getDonorReferenceId())
                .doesNotContain(bySuspendedDoc.getDonorReferenceId())
                .doesNotContain(eligibleMumbai.getEmail())
                .doesNotContain(eligibleMumbai.getPhone())
                .doesNotContain("Confidential internal clinical screening note");

        // 2. Search by bloodGroup
        MvcResult bgRes = mockMvc.perform(get("/api/donors/eligible").param("bloodGroup", "O+"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(bgRes.getResponse().getContentAsString())
                .contains(eligibleMumbai.getDonorReferenceId())
                .doesNotContain(eligibleBengaluru.getDonorReferenceId());

        // 3. Search by city
        MvcResult cityRes = mockMvc.perform(get("/api/donors/eligible").param("city", "Bengaluru"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(cityRes.getResponse().getContentAsString())
                .contains(eligibleBengaluru.getDonorReferenceId())
                .doesNotContain(eligibleMumbai.getDonorReferenceId());

        // 4. Search by area / landmark
        MvcResult areaRes = mockMvc.perform(get("/api/donors/eligible").param("location", "andheri"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(areaRes.getResponse().getContentAsString())
                .contains(eligibleMumbai.getDonorReferenceId())
                .doesNotContain(eligibleBengaluru.getDonorReferenceId())
                .doesNotContain(unverifiedPending.getDonorReferenceId());

        // 5. Search by availability: non-"Available Now" must never expose ineligible donors
        MvcResult availRes = mockMvc.perform(get("/api/donors/eligible").param("availability", "Available Now"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(availRes.getResponse().getContentAsString()).contains(eligibleMumbai.getDonorReferenceId());

        mockMvc.perform(get("/api/donors/eligible").param("availability", "Temporarily Unavailable"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isEmpty());

        // 6. Combined filters
        MvcResult combinedRes = mockMvc.perform(get("/api/donors/eligible")
                        .param("bloodGroup", "O+")
                        .param("city", "Mumbai")
                        .param("location", "Andheri")
                        .param("availability", "Available Now"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(combinedRes.getResponse().getContentAsString())
                .contains(eligibleMumbai.getDonorReferenceId())
                .doesNotContain(eligibleBengaluru.getDonorReferenceId());

        // 7. No matching eligible donors
        mockMvc.perform(get("/api/donors/eligible")
                        .param("bloodGroup", "AB-")
                        .param("city", "Mumbai"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isEmpty());

        // 8. Reinstating hospital restores eligibility of its verified doctor's approved donor
        suspendedHospital.setStatus(HospitalStatus.APPROVED);
        hospitalRepository.saveAndFlush(suspendedHospital);

        MvcResult reinstatedRes = mockMvc.perform(get("/api/donors/eligible").param("city", "Chennai"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(reinstatedRes.getResponse().getContentAsString())
                .contains(underSuspendedHospital.getDonorReferenceId());

        // 9. Dashboard stats exposes aggregate pending count without PII
        mockMvc.perform(get("/api/dashboard/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pendingVerificationDonors").isNumber());
    }
}
