package com.haemalink.backend.service;

import com.haemalink.backend.dto.DonorVerificationQueueItemDto;
import com.haemalink.backend.dto.DonorVerificationRequestDto;
import com.haemalink.backend.dto.DonorVerificationResultDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.DonorVerificationEvent;
import com.haemalink.backend.model.VerificationDecision;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.DonorVerificationEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Records medical verification decisions.
 * Only verified doctors linked to active user accounts may record clinical decisions.
 */
@Service
public class DonorVerificationService {

    private static final List<DonorMedicalStatus> REVIEWABLE_STATUSES =
            List.of(DonorMedicalStatus.UNVERIFIED, DonorMedicalStatus.DEFERRED);

    private final DonorRepository donorRepository;
    private final DoctorRepository doctorRepository;
    private final DoctorService doctorService;
    private final DonorVerificationEventRepository eventRepository;
    private final AdminAuditService auditService;

    public DonorVerificationService(DonorRepository donorRepository,
                                    DoctorRepository doctorRepository,
                                    DoctorService doctorService,
                                    DonorVerificationEventRepository eventRepository,
                                    AdminAuditService auditService) {
        this.donorRepository = donorRepository;
        this.doctorRepository = doctorRepository;
        this.doctorService = doctorService;
        this.eventRepository = eventRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<DonorVerificationQueueItemDto> getVerificationQueue() {
        return donorRepository.findByMedicalStatusInOrderByRegisteredAtDesc(REVIEWABLE_STATUSES)
                .stream()
                .map(DonorVerificationQueueItemDto::from)
                .toList();
    }

    /**
     * Records a verification decision with strict authentication and identity validation.
     * Prevents doctor spoofing, cross-account actions, and clinical decisions by unverified/suspended doctors.
     */
    @Transactional
    public DonorVerificationResultDto recordDecision(Long authenticatedUserId,
                                                     String pathDoctorReferenceId,
                                                     String donorReferenceId,
                                                     DonorVerificationRequestDto request) {

        Doctor doctor;
        if (authenticatedUserId != null) {
            doctor = doctorRepository.findByUserId(authenticatedUserId)
                    .orElseThrow(() -> new ForbiddenOperationException(
                            "Access Denied: Your account is not linked to a clinical doctor profile. Please complete doctor registration or account linking."));

            // Prevent identity spoofing and cross-account actions
            if (pathDoctorReferenceId != null && !pathDoctorReferenceId.trim().isEmpty()) {
                if (!doctor.getDoctorReferenceId().equalsIgnoreCase(pathDoctorReferenceId.trim())) {
                    throw new ForbiddenOperationException(
                            "Access Denied: You cannot record clinical verification decisions on behalf of another doctor.");
                }
            }
        } else {
            throw new ForbiddenOperationException("Full doctor authentication is required.");
        }

        doctorService.validateActiveClinicalAuthority(doctor);

        Donor donor = donorRepository.findByDonorReferenceId(donorReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Donor not found with reference " + donorReferenceId));

        VerificationDecision decision = request.getDecision();
        if (decision == null) {
            throw new IllegalArgumentException("A verification decision is required.");
        }

        LocalDateTime reviewedAt = LocalDateTime.now();
        String notes = normalizeNotes(request.getNotes());

        donor.setMedicalStatus(decision.toMedicalStatus());
        donor.setMedicalReviewedBy(doctor.getId());
        donor.setMedicalReviewedAt(reviewedAt);
        donor.setMedicalNotes(notes);
        donorRepository.save(donor);

        DonorVerificationEvent event = new DonorVerificationEvent();
        event.setDonorId(donor.getId());
        event.setDoctorId(doctor.getId());
        event.setActorUserId(authenticatedUserId != null ? authenticatedUserId : doctor.getUserId());
        event.setDecision(decision);
        event.setNotes(notes);
        eventRepository.save(event);

        auditService.recordAction(
                "DONOR_MEDICAL_VERIFICATION",
                "DONOR",
                donor.getDonorReferenceId(),
                doctor.getFullName(),
                "Medical verification decision: " + decision + " recorded by Doctor " + doctor.getDoctorReferenceId() + " (" + doctor.getFullName() + ")." + (notes != null ? " Notes: " + notes : "")
        );

        return new DonorVerificationResultDto(
                donor.getDonorReferenceId(),
                donor.getMedicalStatus(),
                decision,
                doctor.getDoctorReferenceId(),
                reviewedAt
        );
    }

    /**
     * Overloaded method for backward-compatible service calls.
     */
    @Transactional
    public DonorVerificationResultDto recordDecision(String doctorReferenceId,
                                                     String donorReferenceId,
                                                     DonorVerificationRequestDto request) {
        return recordDecision(null, doctorReferenceId, donorReferenceId, request);
    }

    private String normalizeNotes(String notes) {
        if (notes == null) {
            return null;
        }
        String trimmed = notes.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
