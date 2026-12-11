package com.haemalink.backend.model;

/**
 * Lifecycle statuses for Human-in-the-Loop (HITL) approval tickets.
 */
public enum HitlTicketStatus {
    PENDING,
    EXECUTED,
    FAILED,
    REJECTED,
    CANCELLED,
    EXPIRED
}
