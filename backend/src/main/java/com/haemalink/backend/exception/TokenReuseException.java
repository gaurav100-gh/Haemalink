package com.haemalink.backend.exception;

/**
 * Thrown when an already-revoked or rotated refresh token is submitted,
 * indicating possible token theft / replay attack.
 */
public class TokenReuseException extends RuntimeException {
    public TokenReuseException(String message) {
        super(message);
    }
}
