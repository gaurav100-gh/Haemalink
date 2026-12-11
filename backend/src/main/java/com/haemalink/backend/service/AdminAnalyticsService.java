package com.haemalink.backend.service;

import com.haemalink.backend.dto.analytics.*;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Service for read-only administrative reports and aggregated analytics.
 * Executes aggregated database queries (COUNT, SUM, GROUP BY) to prevent loading unnecessary full records.
 */
@Service
public class AdminAnalyticsService {

    private static final LocalDateTime DEFAULT_START = LocalDateTime.of(2000, 1, 1, 0, 0);

    private final DonorRepository donorRepository;
    private final BloodRequestRepository bloodRequestRepository;
    private final HospitalRepository hospitalRepository;
    private final DoctorRepository doctorRepository;

    public AdminAnalyticsService(DonorRepository donorRepository,
                                 BloodRequestRepository bloodRequestRepository,
                                 HospitalRepository hospitalRepository,
                                 DoctorRepository doctorRepository) {
        this.donorRepository = donorRepository;
        this.bloodRequestRepository = bloodRequestRepository;
        this.hospitalRepository = hospitalRepository;
        this.doctorRepository = doctorRepository;
    }

    @Transactional(readOnly = true)
    public DonorAnalyticsDto getDonorAnalytics(String startDateStr, String endDateStr) {
        LocalDateTime start = DateRangeHelper.parseStart(startDateStr);
        LocalDateTime end = DateRangeHelper.parseEnd(endDateStr);

        DonorAnalyticsDto dto = new DonorAnalyticsDto();

        if (start == null && end == null) {
            dto.setTotalDonors(donorRepository.count());
            dto.setApprovedDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.APPROVED));
            dto.setUnverifiedDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.UNVERIFIED));
            dto.setDeferredDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.DEFERRED));
            dto.setRejectedDonors(donorRepository.countByMedicalStatus(DonorMedicalStatus.REJECTED));

            dto.setDonorsByBloodGroup(donorRepository.countDonorsByBloodGroup());
            dto.setDonorsByCity(donorRepository.countDonorsByCity());
            dto.setDonorsByAvailability(donorRepository.countDonorsByAvailability());
        } else {
            LocalDateTime effectiveStart = start != null ? start : DEFAULT_START;
            LocalDateTime effectiveEnd = end != null ? end : LocalDateTime.now();

            dto.setTotalDonors(donorRepository.countByRegisteredAtBetween(effectiveStart, effectiveEnd));
            dto.setApprovedDonors(donorRepository.countByMedicalStatusAndRegisteredAtBetween(DonorMedicalStatus.APPROVED, effectiveStart, effectiveEnd));
            dto.setUnverifiedDonors(donorRepository.countByMedicalStatusAndRegisteredAtBetween(DonorMedicalStatus.UNVERIFIED, effectiveStart, effectiveEnd));
            dto.setDeferredDonors(donorRepository.countByMedicalStatusAndRegisteredAtBetween(DonorMedicalStatus.DEFERRED, effectiveStart, effectiveEnd));
            dto.setRejectedDonors(donorRepository.countByMedicalStatusAndRegisteredAtBetween(DonorMedicalStatus.REJECTED, effectiveStart, effectiveEnd));

            dto.setDonorsByBloodGroup(donorRepository.countDonorsByBloodGroupBetween(effectiveStart, effectiveEnd));
            dto.setDonorsByCity(donorRepository.countDonorsByCityBetween(effectiveStart, effectiveEnd));
            dto.setDonorsByAvailability(donorRepository.countDonorsByAvailabilityBetween(effectiveStart, effectiveEnd));

            dto.setStartDate(start);
            dto.setEndDate(end);
        }

        return dto;
    }

    @Transactional(readOnly = true)
    public BloodRequestAnalyticsDto getBloodRequestAnalytics(String startDateStr, String endDateStr) {
        LocalDateTime start = DateRangeHelper.parseStart(startDateStr);
        LocalDateTime end = DateRangeHelper.parseEnd(endDateStr);

        BloodRequestAnalyticsDto dto = new BloodRequestAnalyticsDto();

        if (start == null && end == null) {
            dto.setTotalRequests(bloodRequestRepository.count());
            dto.setFulfilledRequests(bloodRequestRepository.countByStatusContaining("Fulfilled"));
            dto.setPendingRequests(bloodRequestRepository.countByStatusNotContaining("Fulfilled"));
            dto.setCriticalRequests(bloodRequestRepository.countByPriorityContaining("CRITICAL"));
            dto.setCancelledRequests(bloodRequestRepository.countByStatusContaining("Cancelled"));
            dto.setTotalUnitsRequired(bloodRequestRepository.sumUnitsRequired());

            dto.setRequestsByStatus(bloodRequestRepository.countRequestsByStatus());
            dto.setRequestsByBloodGroup(bloodRequestRepository.countRequestsByBloodGroup());
        } else {
            LocalDateTime effectiveStart = start != null ? start : DEFAULT_START;
            LocalDateTime effectiveEnd = end != null ? end : LocalDateTime.now();

            dto.setTotalRequests(bloodRequestRepository.countByCreatedAtBetween(effectiveStart, effectiveEnd));
            dto.setFulfilledRequests(bloodRequestRepository.countByStatusContainingAndCreatedAtBetween("Fulfilled", effectiveStart, effectiveEnd));
            dto.setPendingRequests(bloodRequestRepository.countByStatusNotContainingAndCreatedAtBetween("Fulfilled", effectiveStart, effectiveEnd));
            dto.setCriticalRequests(bloodRequestRepository.countByPriorityContainingAndCreatedAtBetween("CRITICAL", effectiveStart, effectiveEnd));
            dto.setCancelledRequests(bloodRequestRepository.countByStatusContainingAndCreatedAtBetween("Cancelled", effectiveStart, effectiveEnd));
            dto.setTotalUnitsRequired(bloodRequestRepository.sumUnitsRequiredBetween(effectiveStart, effectiveEnd));

            dto.setRequestsByStatus(bloodRequestRepository.countRequestsByStatusBetween(effectiveStart, effectiveEnd));
            dto.setRequestsByBloodGroup(bloodRequestRepository.countRequestsByBloodGroupBetween(effectiveStart, effectiveEnd));

            dto.setStartDate(start);
            dto.setEndDate(end);
        }

        return dto;
    }

    @Transactional(readOnly = true)
    public HospitalAnalyticsDto getHospitalAnalytics(String startDateStr, String endDateStr) {
        LocalDateTime start = DateRangeHelper.parseStart(startDateStr);
        LocalDateTime end = DateRangeHelper.parseEnd(endDateStr);

        HospitalAnalyticsDto dto = new HospitalAnalyticsDto();

        if (start == null && end == null) {
            dto.setTotalHospitals(hospitalRepository.count());
            dto.setApprovedHospitals(hospitalRepository.countByStatus(HospitalStatus.APPROVED));
            dto.setPendingHospitals(hospitalRepository.countByStatus(HospitalStatus.PENDING));
            dto.setRejectedHospitals(hospitalRepository.countByStatus(HospitalStatus.REJECTED));
            dto.setSuspendedHospitals(hospitalRepository.countByStatus(HospitalStatus.SUSPENDED));

            dto.setHospitalsByType(hospitalRepository.countHospitalsByType());
        } else {
            LocalDateTime effectiveStart = start != null ? start : DEFAULT_START;
            LocalDateTime effectiveEnd = end != null ? end : LocalDateTime.now();

            dto.setTotalHospitals(hospitalRepository.countByRegisteredAtBetween(effectiveStart, effectiveEnd));
            dto.setApprovedHospitals(hospitalRepository.countByStatusAndRegisteredAtBetween(HospitalStatus.APPROVED, effectiveStart, effectiveEnd));
            dto.setPendingHospitals(hospitalRepository.countByStatusAndRegisteredAtBetween(HospitalStatus.PENDING, effectiveStart, effectiveEnd));
            dto.setRejectedHospitals(hospitalRepository.countByStatusAndRegisteredAtBetween(HospitalStatus.REJECTED, effectiveStart, effectiveEnd));
            dto.setSuspendedHospitals(hospitalRepository.countByStatusAndRegisteredAtBetween(HospitalStatus.SUSPENDED, effectiveStart, effectiveEnd));

            dto.setHospitalsByType(hospitalRepository.countHospitalsByTypeBetween(effectiveStart, effectiveEnd));

            dto.setStartDate(start);
            dto.setEndDate(end);
        }

        return dto;
    }

    @Transactional(readOnly = true)
    public DoctorAnalyticsDto getDoctorAnalytics(String startDateStr, String endDateStr) {
        LocalDateTime start = DateRangeHelper.parseStart(startDateStr);
        LocalDateTime end = DateRangeHelper.parseEnd(endDateStr);

        DoctorAnalyticsDto dto = new DoctorAnalyticsDto();

        if (start == null && end == null) {
            dto.setTotalDoctors(doctorRepository.count());
            dto.setVerifiedDoctors(doctorRepository.countByStatus(DoctorStatus.VERIFIED));
            dto.setPendingDoctors(doctorRepository.countByStatus(DoctorStatus.PENDING));
            dto.setSuspendedDoctors(doctorRepository.countByStatus(DoctorStatus.SUSPENDED));

            dto.setDoctorsBySpecialization(doctorRepository.countDoctorsBySpecialization());
        } else {
            LocalDateTime effectiveStart = start != null ? start : DEFAULT_START;
            LocalDateTime effectiveEnd = end != null ? end : LocalDateTime.now();

            dto.setTotalDoctors(doctorRepository.countByRegisteredAtBetween(effectiveStart, effectiveEnd));
            dto.setVerifiedDoctors(doctorRepository.countByStatusAndRegisteredAtBetween(DoctorStatus.VERIFIED, effectiveStart, effectiveEnd));
            dto.setPendingDoctors(doctorRepository.countByStatusAndRegisteredAtBetween(DoctorStatus.PENDING, effectiveStart, effectiveEnd));
            dto.setSuspendedDoctors(doctorRepository.countByStatusAndRegisteredAtBetween(DoctorStatus.SUSPENDED, effectiveStart, effectiveEnd));

            dto.setDoctorsBySpecialization(doctorRepository.countDoctorsBySpecializationBetween(effectiveStart, effectiveEnd));

            dto.setStartDate(start);
            dto.setEndDate(end);
        }

        return dto;
    }

    @Transactional(readOnly = true)
    public AdminAnalyticsSummaryDto getAnalyticsSummary(String startDateStr, String endDateStr) {
        DonorAnalyticsDto donor = getDonorAnalytics(startDateStr, endDateStr);
        BloodRequestAnalyticsDto requests = getBloodRequestAnalytics(startDateStr, endDateStr);
        HospitalAnalyticsDto hospitals = getHospitalAnalytics(startDateStr, endDateStr);
        DoctorAnalyticsDto doctors = getDoctorAnalytics(startDateStr, endDateStr);

        return new AdminAnalyticsSummaryDto(donor, requests, hospitals, doctors);
    }
}
