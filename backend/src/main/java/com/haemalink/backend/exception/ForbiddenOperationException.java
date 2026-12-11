package com.haemalink.backend.exception;

/**
 * Raised when an authenticated caller is not permitted to perform an action,
 * for example a doctor whose account is still PENDING attempting to record a
 * donor verification decision.
 */
public class ForbiddenOperationException extends RuntimeException {

    public ForbiddenOperationException(String message) {
        super(message);
    }
}
