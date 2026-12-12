package com.haemalink.backend.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AuditTextTruncationTest {

    @Test
    @DisplayName("Null and values within the limit pass through unchanged")
    void testTruncate_NullAndWithinLimit() {
        assertThat(AuditTextTruncation.truncate(null, 10)).isNull();
        assertThat(AuditTextTruncation.truncate("", 10)).isEmpty();
        assertThat(AuditTextTruncation.truncate("1234567890", 10)).isEqualTo("1234567890");
    }

    @Test
    @DisplayName("Over-limit values are shortened with the marker counted inside the limit")
    void testTruncate_AppendsMarkerInsideLimit() {
        String result = AuditTextTruncation.truncate("a".repeat(121), 120);

        assertThat(result).hasSize(120);
        assertThat(result).endsWith(AuditTextTruncation.TRUNCATION_MARKER);
        assertThat(result).startsWith("a".repeat(109));
    }

    @Test
    @DisplayName("Truncation never splits a UTF-16 surrogate pair")
    void testTruncate_DoesNotSplitSurrogatePair() {
        // Operator-name boundary: 120 - "[truncated]".length() == 109, so this emoji
        // straddles the cut point (high surrogate at index 108, low surrogate at 109).
        String value = "a".repeat(108) + "\uD83D\uDE00" + "b".repeat(20);

        String result = AuditTextTruncation.truncate(value, 120);

        assertThat(result).isEqualTo("a".repeat(108) + AuditTextTruncation.TRUNCATION_MARKER);
        assertThat(result).hasSize(119);
        assertThat(hasLoneSurrogate(result)).isFalse();
    }

    @Test
    @DisplayName("Marker is omitted when the limit is smaller than the marker itself")
    void testTruncate_LimitSmallerThanMarker() {
        assertThat(AuditTextTruncation.truncate("abcdefgh", 5)).isEqualTo("abcde");
    }

    private static boolean hasLoneSurrogate(String value) {
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (Character.isHighSurrogate(c)) {
                if (i + 1 >= value.length() || !Character.isLowSurrogate(value.charAt(i + 1))) {
                    return true;
                }
                i++;
            } else if (Character.isLowSurrogate(c)) {
                return true;
            }
        }
        return false;
    }
}
