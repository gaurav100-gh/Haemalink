package com.haemalink.backend.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TokenHashUtilTest {

    @Test
    @DisplayName("Produces deterministic 64-character hex SHA-256 string")
    void testHashToken_DeterministicAndCorrectLength() {
        String rawToken = "sample-refresh-token-uuid-12345";
        String hash1 = TokenHashUtil.hashToken(rawToken);
        String hash2 = TokenHashUtil.hashToken(rawToken);

        assertThat(hash1).isNotNull();
        assertThat(hash1).hasSize(64); // 256 bits = 64 hex characters
        assertThat(hash1).isEqualTo(hash2);
    }

    @Test
    @DisplayName("Different raw tokens produce distinct hashes")
    void testHashToken_DifferentInputsProduceDifferentHashes() {
        String hash1 = TokenHashUtil.hashToken("token-a");
        String hash2 = TokenHashUtil.hashToken("token-b");

        assertThat(hash1).isNotEqualTo(hash2);
    }

    @Test
    @DisplayName("Fails fast on null or blank input")
    void testHashToken_NullOrBlankFails() {
        assertThatThrownBy(() -> TokenHashUtil.hashToken(null))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> TokenHashUtil.hashToken("   "))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
