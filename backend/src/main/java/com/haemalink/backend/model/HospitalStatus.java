package com.haemalink.backend.model;

/**
 * Verification and governance status of a healthcare facility partner.
 *
 * <p>Every hospital starts as {@link #PENDING} upon registration. Only an explicit
 * administrative decision moves an institution to {@link #APPROVED}, {@link #REJECTED},
 * or {@link #SUSPENDED}. Nothing auto-approves a hospital.</p>
 */
public enum HospitalStatus {
    PENDING,
    APPROVED,
    REJECTED,
    SUSPENDED
}
