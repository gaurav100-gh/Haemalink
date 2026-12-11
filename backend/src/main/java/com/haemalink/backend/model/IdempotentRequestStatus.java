package com.haemalink.backend.model;

/**
 * Execution status of an idempotent request.
 */
public enum IdempotentRequestStatus {
    IN_PROGRESS,
    COMPLETED,
    FAILED
}
