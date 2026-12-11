package com.haemalink.backend.controller;

import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
public class DashboardControllerTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private BloodRequestRepository bloodRequestRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    private String uniqueSuffix() {
        return UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private Donor createDonor() {
        String suffix = uniqueSuffix();
        Donor donor = new Donor();
        donor.setFullName("Dashboard Test Donor");
        donor.setEmail("dashboard.test." + suffix + "@haemalink-test.org");
        donor.setPhone("+91 90000 00000");
        donor.setAge(30);
        donor.setGender("Male");
        donor.setBloodGroup("O+");
        donor.setCity("Mumbai");
        donor.setLocation("Dashboard Test Location");
        donor.setAvailabilityStatus("Available Now");
        donor.setConsentAgreed(true);
        return donorRepository.save(donor);
    }

    private Hospital createHospital() {
        String suffix = uniqueSuffix();
        Hospital hospital = new Hospital();
        hospital.setHospitalName("Dashboard Test Medical Center");
        hospital.setRegNumber("REG-DASH-" + suffix);
        hospital.setEmail("dashboard.hospital." + suffix + "@haemalink-test.org");
        hospital.setPhone("+91 22 5550 4321");
        hospital.setAddress("Plot 4, Dashboard Test Road");
        hospital.setCity("Mumbai");
        hospital.setContactPerson("Dr. Dashboard Test");
        hospital.setHospitalType("Multi-Specialty Private Tertiary");
        hospital.setBloodBankAvailable(true);
        return hospitalRepository.save(hospital);
    }

    private BloodRequest createRequest(String status, String priority) {
        String suffix = uniqueSuffix();
        BloodRequest request = new BloodRequest();
        request.setTicketId("REQ-" + suffix);
        request.setPatientName("Dashboard Test Patient");
        request.setBloodGroup("O+");
        request.setUnitsRequired(2);
        request.setHospitalName("Dashboard Test Medical Center");
        request.setCity("Mumbai");
        request.setLocation("Dashboard Test Location");
        request.setContactNumber("+91 90000 00001");
        request.setRequiredDate("2026-12-01");
        request.setPriority(priority);
        request.setNotes("Dashboard statistics test row.");
        request.setStatus(status);
        return bloodRequestRepository.save(request);
    }

    @Test
    void testDashboardStatsMatchDatabaseCounts() throws Exception {
        createDonor();
        createHospital();
        createRequest("Active Matching", "HIGH - Within 12h");
        createRequest("Fulfilled", "CRITICAL - STAT (Immediate)");

        long expectedDonors = donorRepository.count();
        long expectedRequests = bloodRequestRepository.count();
        long expectedHospitals = hospitalRepository.count();
        long expectedPending = bloodRequestRepository.countByStatusNotContaining("Fulfilled");
        long expectedFulfilled = bloodRequestRepository.countByStatusContaining("Fulfilled");
        long expectedCritical = bloodRequestRepository.countByPriorityContaining("CRITICAL");

        mockMvc.perform(get("/api/dashboard/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalDonors").value((int) expectedDonors))
                .andExpect(jsonPath("$.data.totalBloodRequests").value((int) expectedRequests))
                .andExpect(jsonPath("$.data.totalHospitals").value((int) expectedHospitals))
                .andExpect(jsonPath("$.data.pendingBloodRequests").value((int) expectedPending))
                .andExpect(jsonPath("$.data.fulfilledBloodRequests").value((int) expectedFulfilled))
                .andExpect(jsonPath("$.data.criticalBloodRequests").value((int) expectedCritical));
    }
}
