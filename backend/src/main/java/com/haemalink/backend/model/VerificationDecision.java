package com.haemalink.backend.model;

/**
 * Decision recorded by a doctor for a donor. Deliberately separate from
 * {@link DonorMedicalStatus} because a decision never carries the initial
 * {@code UNVERIFIED} state.
 */
public enum VerificationDecision {
    APPROVED,
    REJECTED,
    DEFERRED;

    public DonorMedicalStatus toMedicalStatus() {
        return switch (this) {
            case APPROVED -> DonorMedicalStatus.APPROVED;
            case REJECTED -> DonorMedicalStatus.REJECTED;
            case DEFERRED -> DonorMedicalStatus.DEFERRED;
        };
    }
}
