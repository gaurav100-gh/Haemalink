package com.haemalink.backend.service;

/**
 * Bounds human-readable audit text to the maximum length of its database column.
 *
 * <p>Values that already fit are returned untouched (including {@code null}). Longer values are
 * shortened and marked with {@link #TRUNCATION_MARKER}, which is counted inside the maximum
 * length. Truncation never splits a UTF-16 surrogate pair, so persisted text cannot contain a
 * lone surrogate.</p>
 */
final class AuditTextTruncation {

    static final String TRUNCATION_MARKER = "[truncated]";

    private AuditTextTruncation() {
    }

    static String truncate(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        if (maxLength <= 0) {
            return "";
        }

        String marker = TRUNCATION_MARKER.length() < maxLength ? TRUNCATION_MARKER : "";
        int endIndex = maxLength - marker.length();

        // Never cut between the high and low halves of a surrogate pair.
        if (endIndex > 0
                && Character.isHighSurrogate(value.charAt(endIndex - 1))
                && Character.isLowSurrogate(value.charAt(endIndex))) {
            endIndex--;
        }

        return value.substring(0, endIndex) + marker;
    }
}
