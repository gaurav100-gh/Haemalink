package com.haemalink.backend.exception;

/**
 * Thrown when an operation is attempted on an approval ticket whose expiration window has lapsed.
 * Maps to HTTP 410 Gone.
 */
public class TicketExpiredException extends RuntimeException {
    public TicketExpiredException(String message) {
        super(message);
    }
}
