package com.haemalink.backend.service;

import com.haemalink.backend.dto.AdminDoctorActionDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.repository.DoctorRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Administrative governance for clinicians.
 */
@Service
public class AdminDoctorService {

    private final DoctorRepository doctorRepository;
    private final AdminAuditService auditService;

    public AdminDoctorService(DoctorRepository doctorRepository, AdminAuditService auditService) {
        this.doctorRepository = doctorRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<Doctor> getAllDoctors(DoctorStatus status) {
        if (status == null) {
            return doctorRepository.findAllByOrderByRegisteredAtDesc();
        }
        return doctorRepository.findAllByStatusOrderByRegisteredAtDesc(status);
    }

    @Transactional(readOnly = true)
    public Doctor getDoctorByReference(String doctorReferenceId) {
        return doctorRepository.findByDoctorReferenceId(doctorReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor not found with reference " + doctorReferenceId));
    }

    @Transactional
    public Doctor updateDoctorStatus(String doctorReferenceId, AdminDoctorActionDto actionDto) {
        Doctor doctor = getDoctorByReference(doctorReferenceId);

        DoctorStatus targetStatus = actionDto.getTargetStatus();
        if (targetStatus == null) {
            throw new IllegalArgumentException("A target status is required.");
        }

        // Strict Verification Hierarchy:
        // Super Admin cannot verify or reinstate hospital-affiliated clinicians; only their
        // affiliated APPROVED hospital holds clinician verification authority.
        // Legacy unaffiliated doctor records (hospitalId == null) preserve existing admin handling.
        if (targetStatus == DoctorStatus.VERIFIED && doctor.getHospitalId() != null) {
            throw new ForbiddenOperationException(
                    "Access Denied: Hospital-affiliated clinicians must be verified by their affiliated APPROVED hospital. " +
                    "Super Admin cannot directly verify or reinstate hospital-affiliated doctors.");
        }

        doctor.setStatus(targetStatus);
        if (targetStatus == DoctorStatus.VERIFIED) {
            doctor.setVerifiedAt(LocalDateTime.now());
        }

        Doctor saved = doctorRepository.save(doctor);

        auditService.recordAction(
                "DOCTOR_" + targetStatus.name(),
                "DOCTOR",
                doctor.getDoctorReferenceId(),
                actionDto.getOperatorName(),
                "Doctor status changed to " + targetStatus.name() + ". Reg Number: " + doctor.getRegNumber() +
                        (actionDto.getReason() != null ? ". Reason: " + actionDto.getReason().trim() : "")
        );

        return saved;
    }

    @Transactional
    public Doctor verifyDoctor(String doctorReferenceId, String operatorName, String notes) {
        AdminDoctorActionDto dto = new AdminDoctorActionDto();
        dto.setTargetStatus(DoctorStatus.VERIFIED);
        dto.setReason(notes);
        dto.setOperatorName(operatorName);
        return updateDoctorStatus(doctorReferenceId, dto);
    }

    @Transactional
    public Doctor suspendDoctor(String doctorReferenceId, String operatorName, String reason) {
        AdminDoctorActionDto dto = new AdminDoctorActionDto();
        dto.setTargetStatus(DoctorStatus.SUSPENDED);
        dto.setReason(reason);
        dto.setOperatorName(operatorName);
        return updateDoctorStatus(doctorReferenceId, dto);
    }

    @Transactional
    public Doctor reinstateDoctor(String doctorReferenceId, String operatorName, String notes) {
        AdminDoctorActionDto dto = new AdminDoctorActionDto();
        dto.setTargetStatus(DoctorStatus.VERIFIED);
        dto.setReason(notes != null ? notes : "Reinstated by administrator");
        dto.setOperatorName(operatorName);
        return updateDoctorStatus(doctorReferenceId, dto);
    }
}
