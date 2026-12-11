package com.haemalink.backend.model;

/**
 * Medical verification state of a donor.
 *
 * <p>Nothing in the application may move a donor out of {@link #UNVERIFIED}
 * automatically. Only an explicit decision recorded by a medically verified
 * doctor changes this value.</p>
 */
public enum DonorMedicalStatus {
    UNVERIFIED,
    APPROVED,
    REJECTED,
    DEFERRED
}
