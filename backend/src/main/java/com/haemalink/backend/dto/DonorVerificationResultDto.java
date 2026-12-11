package com.haemalink.backend.dto;

import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.VerificationDecision;

import java.time.LocalDateTime;

/**
 * Result of recording a verification decision. Admin-key protected.
 */
public class DonorVerificationResultDto {

    private String donorReferenceId;
    private DonorMedicalStatus medicalStatus;
    private VerificationDecision decision;
    private String reviewerReferenceId;
    private LocalDateTime reviewedAt;

    public DonorVerificationResultDto() {
    }

    public DonorVerificationResultDto(String donorReferenceId,
                                      DonorMedicalStatus medicalStatus,
                                      VerificationDecision decision,
                                      String reviewerReferenceId,
                                      LocalDateTime reviewedAt) {
        this.donorReferenceId = donorReferenceId;
        this.medicalStatus = medicalStatus;
        this.decision = decision;
        this.reviewerReferenceId = reviewerReferenceId;
        this.reviewedAt = reviewedAt;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public DonorMedicalStatus getMedicalStatus() {
        return medicalStatus;
    }

    public VerificationDecision getDecision() {
        return decision;
    }

    public String getReviewerReferenceId() {
        return reviewerReferenceId;
    }

    public String getDoctorReferenceId() {
        return reviewerReferenceId;
    }

    public LocalDateTime getReviewedAt() {
        return reviewedAt;
    }
}
