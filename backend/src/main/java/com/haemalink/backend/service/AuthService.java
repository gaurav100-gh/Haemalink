package com.haemalink.backend.service;

import com.haemalink.backend.dto.auth.*;
import com.haemalink.backend.exception.AccountDisabledException;
import com.haemalink.backend.exception.AccountLockedException;
import com.haemalink.backend.exception.TokenReuseException;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.RefreshToken;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.RefreshTokenRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.security.PhoneNumberNormalizer;
import com.haemalink.backend.security.TokenHashUtil;
import com.haemalink.backend.security.UserPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final int MAX_FAILED_ATTEMPTS = 5;

    private final UserRepository userRepository;
    private final DonorRepository donorRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final long refreshExpirationDays;

    public AuthService(
            UserRepository userRepository,
            DonorRepository donorRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider tokenProvider,
            @Value("${haemalink.auth.refresh-token-expiration-days:7}") long refreshExpirationDays) {
        this.userRepository = userRepository;
        this.donorRepository = donorRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenProvider = tokenProvider;
        this.refreshExpirationDays = refreshExpirationDays;
    }

    public static class AuthResult {
        private final AuthResponseDto responseDto;
        private final String rawRefreshToken;

        public AuthResult(AuthResponseDto responseDto, String rawRefreshToken) {
            this.responseDto = responseDto;
            this.rawRefreshToken = rawRefreshToken;
        }

        public AuthResponseDto getResponseDto() {
            return responseDto;
        }

        public String getRawRefreshToken() {
            return rawRefreshToken;
        }
    }

    @Transactional
    public AuthResult login(LoginRequestDto request) {
        User user = resolveLoginUser(request.getUsernameOrEmail())
                .orElseThrow(() -> new BadCredentialsException("Invalid username or password"));

        if (!user.isEnabled()) {
            throw new AccountDisabledException("Account is disabled. Please contact the administrator.");
        }

        if (user.isLocked()) {
            throw new AccountLockedException("Account is locked due to too many failed login attempts. Please contact the administrator.");
        }

        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            int attempts = user.getFailedLoginAttempts() + 1;
            user.setFailedLoginAttempts(attempts);
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                user.setLocked(true);
                log.warn("Account locked for user '{}' after {} failed attempts.", user.getUsername(), attempts);
            }
            userRepository.save(user);
            throw new BadCredentialsException("Invalid username or password");
        }

        // Reset failed login attempts on successful authentication
        if (user.getFailedLoginAttempts() > 0) {
            user.setFailedLoginAttempts(0);
            userRepository.save(user);
        }

        // Generate Access Token
        String accessToken = tokenProvider.generateAccessToken(user);

        // Generate Refresh Token with Family Tracking
        String rawRefreshToken = UUID.randomUUID().toString() + "-" + UUID.randomUUID().toString();
        String hashedToken = TokenHashUtil.hashToken(rawRefreshToken);
        String familyId = UUID.randomUUID().toString();

        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(hashedToken);
        refreshToken.setFamilyId(familyId);
        refreshToken.setExpiresAt(LocalDateTime.now().plusDays(refreshExpirationDays));
        refreshToken.setRevoked(false);
        refreshTokenRepository.save(refreshToken);

        AuthResponseDto responseDto = new AuthResponseDto(
                accessToken,
                tokenProvider.getAccessTokenExpirationMs() / 1000,
                UserSummaryDto.from(user)
        );

        return new AuthResult(responseDto, rawRefreshToken);
    }

    @Transactional
    public AuthResult refreshSession(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.trim().isEmpty()) {
            throw new BadCredentialsException("Refresh token is missing");
        }

        String hashed = TokenHashUtil.hashToken(rawRefreshToken.trim());
        RefreshToken token = refreshTokenRepository.findByTokenHash(hashed)
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));

        // Reuse detection: If a revoked token is presented, revoke the entire token family!
        if (token.isRevoked()) {
            refreshTokenRepository.revokeFamily(token.getFamilyId());
            log.warn("Refresh token reuse detected for family '{}'. Entire family revoked immediately.", token.getFamilyId());
            throw new TokenReuseException("Suspicious session activity detected. Token reuse detected. Please log in again.");
        }

        // Expiry check
        if (token.isExpired()) {
            token.setRevoked(true);
            refreshTokenRepository.save(token);
            throw new BadCredentialsException("Refresh token has expired. Please log in again.");
        }

        User user = token.getUser();
        if (!user.isEnabled()) {
            throw new AccountDisabledException("Account is disabled.");
        }
        if (user.isLocked()) {
            throw new AccountLockedException("Account is locked.");
        }

        // Rotate token: revoke old token and create new token with same familyId
        String newRawToken = UUID.randomUUID().toString() + "-" + UUID.randomUUID().toString();
        String newHashed = TokenHashUtil.hashToken(newRawToken);

        token.setRevoked(true);
        token.setReplacedByHash(newHashed);
        refreshTokenRepository.save(token);

        RefreshToken newRefreshToken = new RefreshToken();
        newRefreshToken.setUser(user);
        newRefreshToken.setTokenHash(newHashed);
        newRefreshToken.setFamilyId(token.getFamilyId());
        newRefreshToken.setExpiresAt(LocalDateTime.now().plusDays(refreshExpirationDays));
        newRefreshToken.setRevoked(false);
        refreshTokenRepository.save(newRefreshToken);

        String newAccessToken = tokenProvider.generateAccessToken(user);

        AuthResponseDto responseDto = new AuthResponseDto(
                newAccessToken,
                tokenProvider.getAccessTokenExpirationMs() / 1000,
                UserSummaryDto.from(user)
        );

        return new AuthResult(responseDto, newRawToken);
    }

    @Transactional
    public void logout(String rawRefreshToken, UserPrincipal principal) {
        if (rawRefreshToken != null && !rawRefreshToken.trim().isEmpty()) {
            try {
                String hashed = TokenHashUtil.hashToken(rawRefreshToken.trim());
                refreshTokenRepository.findByTokenHash(hashed).ifPresent(token -> {
                    token.setRevoked(true);
                    refreshTokenRepository.save(token);
                });
            } catch (Exception e) {
                log.debug("Logout token revocation notice: {}", e.getMessage());
            }
        }
    }

    @Transactional
    public AuthResult changePassword(Long userId, ChangePasswordRequestDto request) {
        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new IllegalArgumentException("New password and confirmation password do not match");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BadCredentialsException("User not found"));

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new BadCredentialsException("Current password is incorrect");
        }

        if (passwordEncoder.matches(request.getNewPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("New password must be different from current password");
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setPasswordChangeRequired(false);
        userRepository.save(user);

        // Revoke all previous refresh tokens
        refreshTokenRepository.revokeAllForUser(user);

        // Issue new session
        String accessToken = tokenProvider.generateAccessToken(user);
        String rawRefreshToken = UUID.randomUUID().toString() + "-" + UUID.randomUUID().toString();
        String hashedToken = TokenHashUtil.hashToken(rawRefreshToken);
        String familyId = UUID.randomUUID().toString();

        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(hashedToken);
        refreshToken.setFamilyId(familyId);
        refreshToken.setExpiresAt(LocalDateTime.now().plusDays(refreshExpirationDays));
        refreshToken.setRevoked(false);
        refreshTokenRepository.save(refreshToken);

        AuthResponseDto responseDto = new AuthResponseDto(
                accessToken,
                tokenProvider.getAccessTokenExpirationMs() / 1000,
                UserSummaryDto.from(user)
        );

        return new AuthResult(responseDto, rawRefreshToken);
    }

    private Optional<User> resolveLoginUser(String rawIdentifier) {
        if (rawIdentifier == null) {
            return Optional.empty();
        }
        String identifier = rawIdentifier.trim();
        if (identifier.isEmpty()) {
            return Optional.empty();
        }

        boolean looksLikeEmail = identifier.contains("@");
        String emailCandidate = looksLikeEmail ? identifier.toLowerCase(Locale.ROOT) : identifier;

        Optional<User> directMatch = userRepository.findByUsernameOrEmail(identifier, emailCandidate);
        if (directMatch.isPresent()) {
            return directMatch;
        }

        if (looksLikeEmail) {
            return userRepository.findByEmailIgnoreCase(emailCandidate);
        }

        Optional<User> usernameIgnoreCaseMatch = userRepository.findByUsernameIgnoreCase(identifier);
        if (usernameIgnoreCaseMatch.isPresent()) {
            return usernameIgnoreCaseMatch;
        }

        if (PhoneNumberNormalizer.isValidPhoneCandidate(identifier)) {
            Set<String> digitVariants = PhoneNumberNormalizer.buildQueryDigitVariants(identifier);
            if (!digitVariants.isEmpty()) {
                List<Donor> candidates = donorRepository.findLinkedDonorsByNormalizedPhoneDigitsIn(digitVariants);
                List<Long> matchedUserIds = candidates.stream()
                        .filter(d -> d.getUserId() != null && PhoneNumberNormalizer.matches(d.getPhone(), identifier))
                        .map(Donor::getUserId)
                        .distinct()
                        .toList();

                if (matchedUserIds.size() > 1) {
                    log.warn("Ambiguous donor phone login matched {} distinct accounts; rejecting login attempt.", matchedUserIds.size());
                    return Optional.empty();
                }

                if (matchedUserIds.size() == 1) {
                    return userRepository.findById(matchedUserIds.get(0))
                            .filter(u -> u.hasRole("ROLE_DONOR"));
                }
            }
        }

        return Optional.empty();
    }

    @Transactional(readOnly = true)
    public UserSummaryDto getCurrentUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("User not found: " + username));
        return UserSummaryDto.from(user);
    }
}
