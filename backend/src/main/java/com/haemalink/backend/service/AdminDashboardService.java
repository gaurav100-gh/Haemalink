package com.haemalink.backend.service;

import com.haemalink.backend.dto.AdminStatsDto;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminDashboardService {

    private final DonorRepository donorRepository;
    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;
    private final BloodRequestRepository bloodRequestRepository;
    private final AdminAuditService auditService;

    public AdminDashboardService(DonorRepository donorRepository,
                                 DoctorRepository doctorRepository,
                                 HospitalRepository hospitalRepository,
                                 BloodRequestRepository bloodRequestRepository,
                                 AdminAuditService auditService) {
        this.donorRepository = donorRepository;
        this.doctorRepository = doctorRepository;
        this.hospitalRepository = hospitalRepository;
        this.bloodRequestRepository = bloodRequestRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public AdminStatsDto getAdminStats() {
        AdminStatsDto dto = new AdminStatsDto();

        // Donors
        dto.setTotalDonors(donorRepository.count());
        dto.setApprovedDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.APPROVED));
        dto.setPendingVerificationDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.UNVERIFIED));
        dto.setDeferredDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.DEFERRED));
        dto.setRejectedDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.REJECTED));

        // Doctors
        dto.setTotalDoctors(doctorRepository.count());
        dto.setVerifiedDoctors(doctorRepository.countByStatus(DoctorStatus.VERIFIED));
        dto.setPendingDoctors(doctorRepository.countByStatus(DoctorStatus.PENDING));
        dto.setSuspendedDoctors(doctorRepository.countByStatus(DoctorStatus.SUSPENDED));

        // Hospitals
        dto.setTotalHospitals(hospitalRepository.count());
        dto.setApprovedHospitals(hospitalRepository.countByStatus(HospitalStatus.APPROVED));
        dto.setPendingHospitals(hospitalRepository.countByStatus(HospitalStatus.PENDING));
        dto.setRejectedHospitals(hospitalRepository.countByStatus(HospitalStatus.REJECTED));
        dto.setSuspendedHospitals(hospitalRepository.countByStatus(HospitalStatus.SUSPENDED));

        // Requests
        dto.setTotalBloodRequests(bloodRequestRepository.count());
        dto.setPendingBloodRequests(bloodRequestRepository.countByStatusNotContaining("Fulfilled"));
        dto.setFulfilledBloodRequests(bloodRequestRepository.countByStatusContaining("Fulfilled"));
        dto.setCriticalBloodRequests(bloodRequestRepository.countByPriorityContaining("CRITICAL"));

        // Audit logs
        dto.setTotalAuditLogs(auditService.count());

        return dto;
    }
}
