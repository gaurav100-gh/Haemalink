package com.haemalink.backend.service;

import com.haemalink.backend.dto.AdminHospitalReviewDto;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.repository.HospitalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Administrative governance for partner hospitals and blood banks.
 *
 * <p>Hospital approval strictly requires review of genuine registration and license
 * details. Hospitals are never approved automatically.</p>
 */
@Service
public class AdminHospitalService {

    private final HospitalRepository hospitalRepository;
    private final AdminAuditService auditService;

    public AdminHospitalService(HospitalRepository hospitalRepository, AdminAuditService auditService) {
        this.hospitalRepository = hospitalRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<Hospital> getAllHospitals(HospitalStatus status) {
        if (status == null) {
            return hospitalRepository.findAllByOrderByRegisteredAtDesc();
        }
        return hospitalRepository.findByStatusOrderByRegisteredAtDesc(status);
    }

    @Transactional(readOnly = true)
    public Hospital getHospitalByReference(String hospitalReferenceId) {
        return hospitalRepository.findByHospitalReferenceId(hospitalReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found with reference " + hospitalReferenceId));
    }

    @Transactional
    public Hospital reviewHospital(String hospitalReferenceId, AdminHospitalReviewDto reviewDto) {
        Hospital hospital = getHospitalByReference(hospitalReferenceId);

        // Require genuine clinical establishment registration / licence details
        if (hospital.getRegNumber() == null || hospital.getRegNumber().trim().length() < 3) {
            throw new IllegalArgumentException(
                    "Cannot approve hospital: genuine clinical establishment registration/licence number is missing or invalid."
            );
        }

        HospitalStatus decision = reviewDto.getDecision();
        if (decision == null) {
            throw new IllegalArgumentException("A valid review decision is required.");
        }

        hospital.setStatus(decision);
        hospital.setReviewedAt(LocalDateTime.now());
        hospital.setReviewerNotes(reviewDto.getNotes() != null ? reviewDto.getNotes().trim() : null);

        Hospital saved = hospitalRepository.save(hospital);

        auditService.recordAction(
                "HOSPITAL_" + decision.name(),
                "HOSPITAL",
                hospital.getHospitalReferenceId(),
                reviewDto.getOperatorName(),
                "Hospital status updated to " + decision.name() + ". Reg Number: " + hospital.getRegNumber() +
                        (reviewDto.getNotes() != null ? ". Notes: " + reviewDto.getNotes().trim() : "")
        );

        return saved;
    }

    @Transactional
    public Hospital suspendHospital(String hospitalReferenceId, String operatorName, String reason) {
        AdminHospitalReviewDto dto = new AdminHospitalReviewDto();
        dto.setDecision(HospitalStatus.SUSPENDED);
        dto.setNotes(reason);
        dto.setOperatorName(operatorName);
        return reviewHospital(hospitalReferenceId, dto);
    }

    @Transactional
    public Hospital reinstateHospital(String hospitalReferenceId, String operatorName, String notes) {
        AdminHospitalReviewDto dto = new AdminHospitalReviewDto();
        dto.setDecision(HospitalStatus.APPROVED);
        dto.setNotes(notes);
        dto.setOperatorName(operatorName);
        return reviewHospital(hospitalReferenceId, dto);
    }
}
