package com.haemalink.backend.exception;

/**
 * Thrown when an idempotency key conflict occurs (e.g. key reuse with mismatched parameters or concurrent execution).
 */
public class IdempotencyConflictException extends RuntimeException {

    private final String errorCode;

    public IdempotencyConflictException(String message) {
        super(message);
        this.errorCode = "IDEMPOTENCY_KEY_MISMATCH";
    }

    public IdempotencyConflictException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
