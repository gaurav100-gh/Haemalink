package com.haemalink.backend.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PhoneNumberNormalizerTest {

    @Test
    @DisplayName("Recognizes valid formatted phone candidates and rejects usernames/emails/short strings")
    void testIsValidPhoneCandidate() {
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("+91 98765 43210")).isTrue();
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("9876543210")).isTrue();
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("09876543210")).isTrue();
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("(555) 234-5678")).isTrue();

        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("donor@domain.com")).isFalse();
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("abc9876543210")).isFalse();
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("987654321")).isFalse(); // 9 digits
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("91+9876543210")).isFalse();
        assertThat(PhoneNumberNormalizer.isValidPhoneCandidate("")).isFalse();
    }

    @Test
    @DisplayName("Matches equivalent country-code/local formats without matching different country codes")
    void testMatchesSymmetricSafety() {
        // +91 and local variants match each other
        assertThat(PhoneNumberNormalizer.matches("+91 98765 43210", "+91 98765 43210")).isTrue();
        assertThat(PhoneNumberNormalizer.matches("+91 98765 43210", "+919876543210")).isTrue();
        assertThat(PhoneNumberNormalizer.matches("+91 98765 43210", "91-98765-43210")).isTrue();
        assertThat(PhoneNumberNormalizer.matches("+91 98765 43210", "9876543210")).isTrue();
        assertThat(PhoneNumberNormalizer.matches("+91 98765 43210", "09876543210")).isTrue();
        assertThat(PhoneNumberNormalizer.matches("9876543210", "+91 98765 43210")).isTrue();

        // International numbers match their own country-code formats
        assertThat(PhoneNumberNormalizer.matches("+1 555-234-5678", "+15552345678")).isTrue();
        assertThat(PhoneNumberNormalizer.matches("+1 555-234-5678", "15552345678")).isTrue();

        // Conflicting country codes MUST NOT collide
        assertThat(PhoneNumberNormalizer.matches("+1 98765 43210", "+91 98765 43210")).isFalse();
        assertThat(PhoneNumberNormalizer.matches("+1 98765 43210", "9876543210")).isFalse();
        assertThat(PhoneNumberNormalizer.matches("+44 98765 43210", "9876543210")).isFalse();
        assertThat(PhoneNumberNormalizer.matches("+91 98765 43210", "+91 98765 43211")).isFalse();
    }
}
