package com.haemalink.backend.security;

import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtTokenProviderTest {

    private JwtTokenProvider tokenProvider;
    private static final String TEST_SECRET = "test-secret-key-that-is-at-least-thirty-two-bytes-long-for-hmac-sha-256";

    @BeforeEach
    void setUp() {
        tokenProvider = new JwtTokenProvider(TEST_SECRET, 900000L); // 15 mins
    }

    private User createSampleUser(String username, boolean pwdChange) {
        User user = new User();
        user.setId(42L);
        user.setUsername(username);
        user.setEmail(username + "@haemalink.org");
        user.setPasswordHash("hashed_pwd");
        user.setPasswordChangeRequired(pwdChange);
        user.addRole(new Role("ROLE_ADMIN"));
        return user;
    }

    @Test
    @DisplayName("Generates valid access token and correctly parses claims")
    void testGenerateAccessToken_ValidClaims() {
        User user = createSampleUser("admin", true);

        String token = tokenProvider.generateAccessToken(user);

        assertThat(token).isNotBlank();
        assertThat(tokenProvider.validateToken(token)).isTrue();
        assertThat(tokenProvider.getUsernameFromToken(token)).isEqualTo("admin");
        assertThat(tokenProvider.getUserIdFromToken(token)).isEqualTo(42L);
        assertThat(tokenProvider.getRolesFromToken(token)).containsExactly("ROLE_ADMIN");
        assertThat(tokenProvider.isPasswordChangeRequired(token)).isTrue();
    }

    @Test
    @DisplayName("Rejects tampered tokens")
    void testValidateToken_RejectsTamperedToken() {
        User user = createSampleUser("admin", false);
        String token = tokenProvider.generateAccessToken(user);

        // Tamper with the token
        String tamperedToken = token.substring(0, token.length() - 5) + "abcde";

        assertThat(tokenProvider.validateToken(tamperedToken)).isFalse();
    }

    @Test
    @DisplayName("Rejects malformed tokens")
    void testValidateToken_RejectsMalformedToken() {
        assertThat(tokenProvider.validateToken("not.a.valid.jwt")).isFalse();
        assertThat(tokenProvider.validateToken("")).isFalse();
        assertThat(tokenProvider.validateToken(null)).isFalse();
    }

    @Test
    @DisplayName("Expired token is rejected")
    void testValidateToken_RejectsExpiredToken() {
        // Create token provider with 1 millisecond expiration
        JwtTokenProvider shortLivedProvider = new JwtTokenProvider(TEST_SECRET, 1L);
        User user = createSampleUser("fast_expiry", false);
        String token = shortLivedProvider.generateAccessToken(user);

        try {
            Thread.sleep(50);
        } catch (InterruptedException ignored) {}

        assertThat(shortLivedProvider.validateToken(token)).isFalse();
    }

    @Test
    @DisplayName("Fails startup if HAEMALINK_JWT_SECRET is missing or empty")
    void testStartupFails_WhenSecretMissing() {
        assertThatThrownBy(() -> new JwtTokenProvider(null, 900000L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("HAEMALINK_JWT_SECRET environment variable is missing");

        assertThatThrownBy(() -> new JwtTokenProvider("", 900000L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("HAEMALINK_JWT_SECRET environment variable is missing");

        assertThatThrownBy(() -> new JwtTokenProvider("   ", 900000L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("HAEMALINK_JWT_SECRET environment variable is missing");
    }

    @Test
    @DisplayName("Fails startup if HAEMALINK_JWT_SECRET is shorter than 32 bytes")
    void testStartupFails_WhenSecretTooShort() {
        assertThatThrownBy(() -> new JwtTokenProvider("too-short-secret-key-16b", 900000L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("insufficiently strong");
    }
}
