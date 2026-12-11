package com.haemalink.backend.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;

class PasswordSecurityTest {

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(12);

    @Test
    @DisplayName("BCrypt with strength 12 generates valid $2a$12$ or $2b$12$ prefix")
    void testBCrypt_Strength12Prefix() {
        String rawPassword = "StrongPassword@123";
        String encoded = passwordEncoder.encode(rawPassword);

        assertThat(encoded).isNotNull();
        assertThat(encoded).matches("^\\$2[aby]\\$12\\$[./A-Za-z0-9]{53}$");
    }

    @Test
    @DisplayName("Correct password matches and incorrect password is rejected")
    void testBCrypt_Matching() {
        String rawPassword = "CorrectHorseBatteryStaple";
        String encoded = passwordEncoder.encode(rawPassword);

        assertThat(passwordEncoder.matches(rawPassword, encoded)).isTrue();
        assertThat(passwordEncoder.matches("WrongPassword", encoded)).isFalse();
        assertThat(passwordEncoder.matches(rawPassword.toLowerCase(), encoded)).isFalse();
    }

    @Test
    @DisplayName("Salt generation ensures identical plaintext passwords produce distinct hashes")
    void testBCrypt_UniqueSalt() {
        String rawPassword = "IdenticalPlaintextPassword";
        String hash1 = passwordEncoder.encode(rawPassword);
        String hash2 = passwordEncoder.encode(rawPassword);

        assertThat(hash1).isNotEqualTo(hash2);
        assertThat(passwordEncoder.matches(rawPassword, hash1)).isTrue();
        assertThat(passwordEncoder.matches(rawPassword, hash2)).isTrue();
    }
}
