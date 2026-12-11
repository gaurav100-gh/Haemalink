package com.haemalink.backend.service;

import com.haemalink.backend.dto.auth.ChangePasswordRequestDto;
import com.haemalink.backend.dto.auth.LoginRequestDto;
import com.haemalink.backend.exception.AccountDisabledException;
import com.haemalink.backend.exception.AccountLockedException;
import com.haemalink.backend.exception.TokenReuseException;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.RefreshToken;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.RefreshTokenRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.security.TokenHashUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceUnitTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private DonorRepository donorRepository;

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtTokenProvider tokenProvider;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository,
                donorRepository,
                refreshTokenRepository,
                passwordEncoder,
                tokenProvider,
                7L
        );
    }

    private User createTestUser() {
        User user = new User();
        user.setId(10L);
        user.setUsername("testadmin");
        user.setEmail("admin@haemalink.org");
        user.setPasswordHash("hashed_password");
        user.setEnabled(true);
        user.setLocked(false);
        user.setFailedLoginAttempts(0);
        user.addRole(new Role("ROLE_ADMIN"));
        return user;
    }

    @Test
    @DisplayName("Successful login returns access token and stores hashed refresh token")
    void testLogin_Success() {
        User user = createTestUser();
        when(userRepository.findByUsernameOrEmail("testadmin", "testadmin")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password123", "hashed_password")).thenReturn(true);
        when(tokenProvider.generateAccessToken(user)).thenReturn("mock.jwt.token");
        when(tokenProvider.getAccessTokenExpirationMs()).thenReturn(900000L);

        LoginRequestDto request = new LoginRequestDto("testadmin", "password123");
        AuthService.AuthResult result = authService.login(request);

        assertThat(result.getResponseDto().getAccessToken()).isEqualTo("mock.jwt.token");
        assertThat(result.getRawRefreshToken()).isNotBlank();

        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(captor.capture());
        RefreshToken savedToken = captor.getValue();

        assertThat(savedToken.getUser()).isEqualTo(user);
        assertThat(savedToken.getTokenHash()).isEqualTo(TokenHashUtil.hashToken(result.getRawRefreshToken()));
        assertThat(savedToken.isRevoked()).isFalse();
    }

    @Test
    @DisplayName("Failed login increments attempt counter and locks account at threshold")
    void testLogin_FailedAttemptsLockAccount() {
        User user = createTestUser();
        user.setFailedLoginAttempts(4); // 4 prior failures
        when(userRepository.findByUsernameOrEmail("testadmin", "testadmin")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrong_password", "hashed_password")).thenReturn(false);

        LoginRequestDto request = new LoginRequestDto("testadmin", "wrong_password");

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(BadCredentialsException.class);

        assertThat(user.getFailedLoginAttempts()).isEqualTo(5);
        assertThat(user.isLocked()).isTrue();
        verify(userRepository).save(user);
    }

    @Test
    @DisplayName("Login fails if account is locked")
    void testLogin_FailsWhenLocked() {
        User user = createTestUser();
        user.setLocked(true);
        when(userRepository.findByUsernameOrEmail("testadmin", "testadmin")).thenReturn(Optional.of(user));

        LoginRequestDto request = new LoginRequestDto("testadmin", "any_password");

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(AccountLockedException.class);
    }

    @Test
    @DisplayName("Login fails if account is disabled")
    void testLogin_FailsWhenDisabled() {
        User user = createTestUser();
        user.setEnabled(false);
        when(userRepository.findByUsernameOrEmail("testadmin", "testadmin")).thenReturn(Optional.of(user));

        LoginRequestDto request = new LoginRequestDto("testadmin", "any_password");

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(AccountDisabledException.class);
    }

    @Test
    @DisplayName("Refresh token rotation issues new token and marks old token revoked with replacement hash")
    void testRefreshSession_Success() {
        User user = createTestUser();
        String oldRawToken = "old-raw-refresh-token";
        String oldHash = TokenHashUtil.hashToken(oldRawToken);

        RefreshToken oldToken = new RefreshToken();
        oldToken.setId(1L);
        oldToken.setUser(user);
        oldToken.setTokenHash(oldHash);
        oldToken.setFamilyId("family-123");
        oldToken.setExpiresAt(LocalDateTime.now().plusDays(5));
        oldToken.setRevoked(false);

        when(refreshTokenRepository.findByTokenHash(oldHash)).thenReturn(Optional.of(oldToken));
        when(tokenProvider.generateAccessToken(user)).thenReturn("new.access.token");
        when(tokenProvider.getAccessTokenExpirationMs()).thenReturn(900000L);

        AuthService.AuthResult result = authService.refreshSession(oldRawToken);

        assertThat(result.getResponseDto().getAccessToken()).isEqualTo("new.access.token");
        assertThat(oldToken.isRevoked()).isTrue();
        assertThat(oldToken.getReplacedByHash()).isEqualTo(TokenHashUtil.hashToken(result.getRawRefreshToken()));

        // Old token update and new token save
        verify(refreshTokenRepository, times(2)).save(any(RefreshToken.class));
    }

    @Test
    @DisplayName("Token reuse detection revokes entire token family when revoked token is submitted")
    void testRefreshSession_TokenReuseRevokesFamily() {
        String reusedToken = "already-used-refresh-token";
        String hash = TokenHashUtil.hashToken(reusedToken);

        RefreshToken revokedToken = new RefreshToken();
        revokedToken.setId(2L);
        revokedToken.setFamilyId("compromised-family-456");
        revokedToken.setTokenHash(hash);
        revokedToken.setRevoked(true); // Already used!

        when(refreshTokenRepository.findByTokenHash(hash)).thenReturn(Optional.of(revokedToken));

        assertThatThrownBy(() -> authService.refreshSession(reusedToken))
                .isInstanceOf(TokenReuseException.class);

        // Entire family revoked!
        verify(refreshTokenRepository).revokeFamily("compromised-family-456");
    }

    @Test
    @DisplayName("Password change updates hash, clears required flag, and revokes all refresh tokens")
    void testChangePassword_Success() {
        User user = createTestUser();
        user.setPasswordChangeRequired(true);

        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("old_pass", "hashed_password")).thenReturn(true);
        when(passwordEncoder.matches("new_pass_123", "hashed_password")).thenReturn(false);
        when(passwordEncoder.encode("new_pass_123")).thenReturn("new_hashed_pass");
        when(tokenProvider.generateAccessToken(user)).thenReturn("new.jwt.after.pwdchange");
        when(tokenProvider.getAccessTokenExpirationMs()).thenReturn(900000L);

        ChangePasswordRequestDto request = new ChangePasswordRequestDto("old_pass", "new_pass_123", "new_pass_123");
        AuthService.AuthResult result = authService.changePassword(10L, request);

        assertThat(user.getPasswordHash()).isEqualTo("new_hashed_pass");
        assertThat(user.isPasswordChangeRequired()).isFalse();
        verify(refreshTokenRepository).revokeAllForUser(user);
        verify(userRepository).save(user);
        assertThat(result.getResponseDto().getAccessToken()).isEqualTo("new.jwt.after.pwdchange");
    }

    private User createTestDonorUser(Long id, String username, String email) {
        User user = new User();
        user.setId(id);
        user.setUsername(username);
        user.setEmail(email);
        user.setPasswordHash("hashed_donor_password");
        user.setEnabled(true);
        user.setLocked(false);
        user.setFailedLoginAttempts(0);
        user.addRole(new Role("ROLE_DONOR"));
        return user;
    }

    @Test
    @DisplayName("Donor login resolves normalized email address cleanly")
    void testDonorLogin_ByEmailNormalized() {
        User donorUser = createTestDonorUser(20L, "priya.donor", "priya@haemalink.org");
        when(userRepository.findByUsernameOrEmail("PRIYA@HaemaLink.ORG", "priya@haemalink.org"))
                .thenReturn(Optional.of(donorUser));
        when(passwordEncoder.matches("Secret123!", "hashed_donor_password")).thenReturn(true);
        when(tokenProvider.generateAccessToken(donorUser)).thenReturn("donor.jwt.email");
        when(tokenProvider.getAccessTokenExpirationMs()).thenReturn(900000L);

        AuthService.AuthResult result = authService.login(new LoginRequestDto("  PRIYA@HaemaLink.ORG ", "Secret123!"));

        assertThat(result.getResponseDto().getAccessToken()).isEqualTo("donor.jwt.email");
        assertThat(result.getResponseDto().getUser().getUsername()).isEqualTo("priya.donor");
    }

    @Test
    @DisplayName("Donor login resolves normalized phone number when unique linked donor exists")
    void testDonorLogin_ByPhoneSuccess() {
        User donorUser = createTestDonorUser(21L, "arjun.donor", "arjun@haemalink.org");
        Donor donor = new Donor();
        donor.setId(101L);
        donor.setUserId(21L);
        donor.setPhone("+91 98765 43210");

        when(userRepository.findByUsernameOrEmail("9876543210", "9876543210")).thenReturn(Optional.empty());
        when(userRepository.findByUsernameIgnoreCase("9876543210")).thenReturn(Optional.empty());
        when(donorRepository.findLinkedDonorsByNormalizedPhoneDigitsIn(
                Set.of("9876543210", "919876543210", "09876543210")))
                .thenReturn(List.of(donor));
        when(userRepository.findById(21L)).thenReturn(Optional.of(donorUser));
        when(passwordEncoder.matches("Secret123!", "hashed_donor_password")).thenReturn(true);
        when(tokenProvider.generateAccessToken(donorUser)).thenReturn("donor.jwt.phone");
        when(tokenProvider.getAccessTokenExpirationMs()).thenReturn(900000L);

        AuthService.AuthResult result = authService.login(new LoginRequestDto("9876543210", "Secret123!"));

        assertThat(result.getResponseDto().getAccessToken()).isEqualTo("donor.jwt.phone");
    }

    @Test
    @DisplayName("Donor login rejects ambiguous duplicate linked donor phone matches")
    void testDonorLogin_AmbiguousPhoneRejected() {
        Donor d1 = new Donor();
        d1.setId(201L);
        d1.setUserId(31L);
        d1.setPhone("+91 98765 00001");

        Donor d2 = new Donor();
        d2.setId(202L);
        d2.setUserId(32L);
        d2.setPhone("9876500001");

        when(userRepository.findByUsernameOrEmail("9876500001", "9876500001")).thenReturn(Optional.empty());
        when(userRepository.findByUsernameIgnoreCase("9876500001")).thenReturn(Optional.empty());
        when(donorRepository.findLinkedDonorsByNormalizedPhoneDigitsIn(any()))
                .thenReturn(List.of(d1, d2));

        assertThatThrownBy(() -> authService.login(new LoginRequestDto("9876500001", "Secret123!")))
                .isInstanceOf(BadCredentialsException.class);
        verify(passwordEncoder, never()).matches(any(), any());
    }

    @Test
    @DisplayName("Phone lookup never matches non-ROLE_DONOR user accounts")
    void testLogin_NonDonorBlockedFromPhoneLookup() {
        User nonDonor = createTestUser(); // ROLE_ADMIN only
        nonDonor.setId(44L);

        Donor donor = new Donor();
        donor.setId(301L);
        donor.setUserId(44L);
        donor.setPhone("+91 98765 11111");

        when(userRepository.findByUsernameOrEmail("9876511111", "9876511111")).thenReturn(Optional.empty());
        when(userRepository.findByUsernameIgnoreCase("9876511111")).thenReturn(Optional.empty());
        when(donorRepository.findLinkedDonorsByNormalizedPhoneDigitsIn(any()))
                .thenReturn(List.of(donor));
        when(userRepository.findById(44L)).thenReturn(Optional.of(nonDonor));

        assertThatThrownBy(() -> authService.login(new LoginRequestDto("9876511111", "password123")))
                .isInstanceOf(BadCredentialsException.class);
        verify(passwordEncoder, never()).matches(any(), any());
    }
}
