package com.haemalink.backend.model;

/**
 * Verification state of a doctor account.
 *
 * <p>{@link #PENDING} doctors can register but cannot record any donor
 * verification decision. Only an administrator promotes a doctor to
 * {@link #VERIFIED}.</p>
 */
public enum DoctorStatus {
    PENDING,
    VERIFIED,
    SUSPENDED
}
