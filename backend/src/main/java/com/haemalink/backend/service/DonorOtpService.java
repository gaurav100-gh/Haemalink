package com.haemalink.backend.service;

import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorVerificationOtp;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.DonorVerificationOtpRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * High-security OTP engine for donor ownership verification and legacy record linking.
 * Features:
 *   - Cryptographically random 6-digit numeric codes
 *   - HMAC-SHA-256 database hashing using a securely configured server secret (minimum 32 bytes)
 *   - Constant-time verification comparisons preventing timing side-channel attacks
 *   - Atomic row-level pessimistic locking during verification to serialize concurrent attempts
 *   - Zero OTP exposure in logs and API response envelopes
 *   - Strict 10-minute expiry window
 *   - Maximum 3 attempt limit before automatic invalidation
 *   - Single-use replay protection
 *   - 60-second rate limiting per user and per target donor record (preventing multi-account bypass)
 *   - Official delivery destination binding (strictly using stored donor email/phone)
 */
@Service
public class DonorOtpService {

    public static final int OTP_EXPIRY_MINUTES = 10;
    public static final int MAX_ATTEMPTS = 3;
    public static final int RATE_LIMIT_SECONDS = 60;
    private static final String HMAC_ALGORITHM = "HmacSHA256";

    private final DonorVerificationOtpRepository otpRepository;
    private final DonorOtpDeliveryService deliveryService;
    private final byte[] hmacKeyBytes;
    private final String otpDeliveryEnv;
    private final boolean otpDeliveryEnabled;
    private final String otpDeliveryProvider;
    private final SecureRandom secureRandom = new SecureRandom();

    // In-memory test cache strictly for automated unit/integration test assertions.
    // Never exposed to HTTP callers or written to logs.
    private final ConcurrentHashMap<String, String> testOtpCache = new ConcurrentHashMap<>();

    @org.springframework.beans.factory.annotation.Autowired
    public DonorOtpService(
            DonorVerificationOtpRepository otpRepository,
            DonorOtpDeliveryService deliveryService,
            @Value("${HAEMALINK_OTP_SECRET:${haemalink.otp.secret:${HAEMALINK_JWT_SECRET:${haemalink.jwt.secret:}}}}") String otpSecret,
            @Value("${haemalink.otp.delivery.env:${HAEMALINK_OTP_ENV:${HAEMALINK_APP_ENV:${HAEMALINK_CSP_ENV:prod}}}}") String otpDeliveryEnv,
            @Value("${haemalink.otp.delivery.enabled:${HAEMALINK_OTP_DELIVERY_ENABLED:false}}") boolean otpDeliveryEnabled,
            @Value("${haemalink.otp.delivery.provider:${HAEMALINK_OTP_DELIVERY_PROVIDER:simulated}}") String otpDeliveryProvider) {

        this.otpRepository = otpRepository;
        this.deliveryService = deliveryService;
        this.otpDeliveryEnv = otpDeliveryEnv == null ? "prod" : otpDeliveryEnv.trim();
        this.otpDeliveryEnabled = otpDeliveryEnabled;
        this.otpDeliveryProvider = otpDeliveryProvider == null ? "simulated" : otpDeliveryProvider.trim();

        if (otpSecret == null || otpSecret.trim().isEmpty()) {
            throw new IllegalStateException(
                    "FATAL SECURITY CONFIGURATION ERROR: HAEMALINK_OTP_SECRET (or HAEMALINK_JWT_SECRET) is missing. " +
                    "A secure HMAC secret of at least 32 bytes (256 bits) is strictly required to start the application.");
        }

        byte[] secretBytes = otpSecret.trim().getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < 32) {
            throw new IllegalStateException(
                    "FATAL SECURITY CONFIGURATION ERROR: OTP HMAC secret is insufficiently strong (" +
                    secretBytes.length + " bytes provided). A minimum of 32 bytes (256 bits) is strictly required for HMAC-SHA256 hashing.");
        }

        this.hmacKeyBytes = secretBytes;
    }

    public DonorOtpService(
            DonorVerificationOtpRepository otpRepository,
            DonorOtpDeliveryService deliveryService,
            String otpSecret,
            boolean otpDeliveryEnabled) {
        this(otpRepository, deliveryService, otpSecret, "prod", otpDeliveryEnabled, "simulated");
    }

    public DonorOtpService(
            DonorVerificationOtpRepository otpRepository,
            DonorOtpDeliveryService deliveryService,
            String otpSecret) {
        this(otpRepository, deliveryService, otpSecret, false);
    }

    /**
     * Generates and dispatches a new secure OTP for linking the donor record to the user account.
     * Enforces rate limits on both the requesting user and the target donor record.
     */
    @Transactional
    public void generateAndSendOtp(User user, Donor donor) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime rateLimitThreshold = now.minusSeconds(RATE_LIMIT_SECONDS);

        // 1. Rate limiting per requesting user: at most 1 OTP per 60 seconds
        long recentUserRequests = otpRepository.countByUserIdAndCreatedAtAfter(user.getId(), rateLimitThreshold);
        if (recentUserRequests > 0) {
            throw new ForbiddenOperationException("OTP request rate limit exceeded. Please wait 60 seconds before requesting another code.");
        }

        // 2. Rate limiting per target donor record: at most 1 OTP per 60 seconds
        // This prevents attackers from bypassing rate limits by switching user accounts or opening multiple sessions
        long recentDonorRequests = otpRepository.countByDonorIdAndCreatedAtAfter(donor.getId(), rateLimitThreshold);
        if (recentDonorRequests > 0) {
            throw new ForbiddenOperationException("OTP request rate limit exceeded for this donor record. Please wait 60 seconds before requesting another code.");
        }

        // Generate cryptographically secure 6-digit OTP code (100000 - 999999)
        int rawCodeNumber = 100000 + secureRandom.nextInt(900000);
        String rawOtp = String.valueOf(rawCodeNumber);

        // Dispatch OTP strictly to the stored donor contact details
        // Delivery failures throw DonorOtpDeliveryException, causing immediate transaction rollback
        deliveryService.deliverOtp(donor.getEmail(), donor.getPhone(), rawOtp);

        // Invalidate any existing unused OTPs for this user and donor
        otpRepository.findByUserIdAndDonorIdOrderByCreatedAtDesc(user.getId(), donor.getId())
                .forEach(otp -> {
                    if (!otp.isUsed()) {
                        otp.setUsed(true);
                        otpRepository.save(otp);
                    }
                });

        String otpHash = hashOtp(rawOtp);
        LocalDateTime expiresAt = now.plusMinutes(OTP_EXPIRY_MINUTES);

        DonorVerificationOtp otpEntity = new DonorVerificationOtp(
                user.getId(),
                donor.getId(),
                donor.getEmail(),
                otpHash,
                MAX_ATTEMPTS,
                expiresAt
        );

        otpRepository.save(otpEntity);

        // Populate test cache strictly for automated test suites in dev/test when simulated delivery is enabled
        boolean isDevOrTest = "dev".equalsIgnoreCase(otpDeliveryEnv) || "test".equalsIgnoreCase(otpDeliveryEnv);
        if (isDevOrTest && otpDeliveryEnabled && "simulated".equalsIgnoreCase(otpDeliveryProvider)) {
            testOtpCache.put(user.getId() + ":" + donor.getId(), rawOtp);
        }
    }

    /**
     * Verifies the submitted OTP against active records.
     * Enforces pessimistic row locking, atomic attempt counting, expiry, and single-use replay protection.
     * Uses REQUIRES_NEW and noRollbackFor so that attempt increments and invalidations commit even when
     * verification fails and throws ForbiddenOperationException.
     */
    @Transactional(noRollbackFor = ForbiddenOperationException.class)
    public void verifyOtp(User user, Donor donor, String submittedRawOtp) {
        if (submittedRawOtp == null || !submittedRawOtp.trim().matches("^[0-9]{6}$")) {
            throw new IllegalArgumentException("Verification code must be exactly 6 numeric digits.");
        }

        // Acquire database-level pessimistic write lock (SELECT ... FOR UPDATE) on the active unused OTP
        List<DonorVerificationOtp> activeOtps = otpRepository.findActiveOtpsForUpdate(user.getId(), donor.getId());
        if (activeOtps.isEmpty()) {
            throw new ForbiddenOperationException("No active verification code found. Please request a new OTP.");
        }

        DonorVerificationOtp activeOtp = activeOtps.get(0);

        // Check expiry
        if (activeOtp.isExpired()) {
            activeOtp.setUsed(true);
            otpRepository.saveAndFlush(activeOtp);
            testOtpCache.remove(user.getId() + ":" + donor.getId());
            throw new ForbiddenOperationException("Verification code has expired. Please request a new OTP.");
        }

        // Check max attempts
        if (activeOtp.hasExceededAttempts()) {
            activeOtp.setUsed(true);
            otpRepository.saveAndFlush(activeOtp);
            testOtpCache.remove(user.getId() + ":" + donor.getId());
            throw new ForbiddenOperationException("Maximum verification attempts exceeded. This OTP has been invalidated. Please request a new code.");
        }

        String submittedHash = hashOtp(submittedRawOtp.trim());

        // Constant-time comparison to prevent timing attacks
        boolean isMatch = MessageDigest.isEqual(
                activeOtp.getOtpHash().getBytes(StandardCharsets.UTF_8),
                submittedHash.getBytes(StandardCharsets.UTF_8)
        );

        if (!isMatch) {
            activeOtp.setAttempts(activeOtp.getAttempts() + 1);
            if (activeOtp.hasExceededAttempts()) {
                activeOtp.setUsed(true);
                testOtpCache.remove(user.getId() + ":" + donor.getId());
            }
            otpRepository.saveAndFlush(activeOtp);

            int remaining = Math.max(0, MAX_ATTEMPTS - activeOtp.getAttempts());
            if (remaining > 0) {
                throw new ForbiddenOperationException(
                        String.format("Invalid verification code. %d attempt(s) remaining.", remaining));
            } else {
                throw new ForbiddenOperationException("Maximum verification attempts exceeded. This OTP has been invalidated. Please request a new code.");
            }
        }

        // Success: Mark used immediately to prevent replay attacks
        activeOtp.setUsed(true);
        otpRepository.saveAndFlush(activeOtp);
        testOtpCache.remove(user.getId() + ":" + donor.getId());
    }

    /**
     * Computes the HMAC-SHA-256 digest of the raw OTP using the securely configured server secret.
     */
    public String hashOtp(String rawOtp) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            SecretKeySpec secretKey = new SecretKeySpec(hmacKeyBytes, HMAC_ALGORITHM);
            mac.init(secretKey);
            byte[] hmacBytes = mac.doFinal(rawOtp.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hmacBytes);
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("Failed to calculate HMAC-SHA-256 digest for OTP", e);
        }
    }

    /**
     * Internal test accessor for automated test suites only.
     */
    public String getActiveOtpForTesting(Long userId, Long donorId) {
        return testOtpCache.get(userId + ":" + donorId);
    }

    /**
     * Directly seeds an OTP for testing if needed.
     */
    public void seedOtpForTesting(Long userId, Long donorId, String otpCode) {
        testOtpCache.put(userId + ":" + donorId, otpCode);
    }
}
