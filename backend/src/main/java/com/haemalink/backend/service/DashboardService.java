package com.haemalink.backend.service;

import com.haemalink.backend.dto.DashboardStatsDto;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DashboardService {

    private static final String FULFILLED_STATUS = "Fulfilled";
    private static final String CRITICAL_PRIORITY = "CRITICAL";
    private static final String AVAILABLE_NOW = "Available Now";

    private final DonorRepository donorRepository;
    private final BloodRequestRepository bloodRequestRepository;
    private final HospitalRepository hospitalRepository;

    @Autowired
    public DashboardService(DonorRepository donorRepository,
                            BloodRequestRepository bloodRequestRepository,
                            HospitalRepository hospitalRepository) {
        this.donorRepository = donorRepository;
        this.bloodRequestRepository = bloodRequestRepository;
        this.hospitalRepository = hospitalRepository;
    }

    @Transactional(readOnly = true)
    public DashboardStatsDto getDashboardStats() {
        long totalDonors = donorRepository.count();
        long totalBloodRequests = bloodRequestRepository.count();
        long totalHospitals = hospitalRepository.count();
        long fulfilledBloodRequests = bloodRequestRepository.countByStatusContaining(FULFILLED_STATUS);
        long pendingBloodRequests = bloodRequestRepository.countByStatusNotContaining(FULFILLED_STATUS);
        long criticalBloodRequests = bloodRequestRepository.countByPriorityContaining(CRITICAL_PRIORITY);
        long eligibleDonors = donorRepository.countByMedicalStatusAndAvailabilityStatus(
                DonorMedicalStatus.APPROVED, AVAILABLE_NOW);
        long pendingVerificationDonors = donorRepository.countByMedicalStatus(DonorMedicalStatus.UNVERIFIED);

        return new DashboardStatsDto(
                totalDonors,
                totalBloodRequests,
                totalHospitals,
                pendingBloodRequests,
                fulfilledBloodRequests,
                criticalBloodRequests,
                eligibleDonors,
                pendingVerificationDonors
        );
    }
}
