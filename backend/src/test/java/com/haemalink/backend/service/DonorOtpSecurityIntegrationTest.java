package com.haemalink.backend.service;

import com.haemalink.backend.dto.auth.DonorLinkRequestDto;
import com.haemalink.backend.dto.auth.DonorOtpVerificationDto;
import com.haemalink.backend.exception.DonorOtpDeliveryException;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
public class DonorOtpSecurityIntegrationTest {

    @Autowired
    private DonorOtpService otpService;

    @Autowired
    private DonorService donorService;

    @Autowired
    private SimulatedDonorOtpDeliveryService deliveryService;

    @Autowired
    private DonorVerificationOtpRepository otpRepository;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private final List<Long> createdUserIds = new ArrayList<>();
    private final List<Long> createdDonorIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        deliveryService.setSimulateDeliveryFailure(false);
    }

    @AfterEach
    void tearDown() {
        deliveryService.setSimulateDeliveryFailure(false);

        // Clean up created test OTPs, donors, and users
        for (Long donorId : createdDonorIds) {
            try {
                donorRepository.deleteById(donorId);
            } catch (Exception ignored) {}
        }
        for (Long userId : createdUserIds) {
            try {
                userRepository.deleteById(userId);
            } catch (Exception ignored) {}
        }
    }

    private User createDonorUser(String prefix) {
        String unique = UUID.randomUUID().toString().substring(0, 8);
        String username = prefix + "_" + unique;
        Role donorRole = roleRepository.findByName("ROLE_DONOR")
                .orElseGet(() -> roleRepository.save(new Role("ROLE_DONOR")));

        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@haemalink-test.org");
        user.setPasswordHash(passwordEncoder.encode("TestPass123!"));
        user.setEnabled(true);
        user.setRoles(Set.of(donorRole));
        User saved = userRepository.saveAndFlush(user);
        createdUserIds.add(saved.getId());
        return saved;
    }

    private Donor createUnlinkedDonor(String prefix, String emailPrefix, String phone) {
        String unique = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String refId = prefix + "-" + unique;
        Donor donor = new Donor();
        donor.setDonorReferenceId(refId);
        donor.setFullName("Test Donor " + refId);
        donor.setEmail(emailPrefix + "_" + unique.toLowerCase() + "@test.org");
        donor.setPhone(phone);
        donor.setBloodGroup("O+");
        donor.setAge(28);
        donor.setGender("Other");
        donor.setCity("Metropolis");
        donor.setLocation("Central Plaza");
        donor.setConsentAgreed(true);
        donor.setAvailabilityStatus("Available Now");
        donor.setMedicalStatus(DonorMedicalStatus.UNVERIFIED);
        donor.setRegisteredAt(LocalDateTime.now());
        Donor saved = donorRepository.saveAndFlush(donor);
        createdDonorIds.add(saved.getId());
        return saved;
    }

    // =========================================================================
    // 1. OTP Delivery Security
    // =========================================================================

    @Test
    @DisplayName("1.1 OTP delivery destination is strictly derived from official donor record, not requester")
    void testDeliveryDestinationStrictlyFromDonorRecord() {
        User user = createDonorUser("otp_dest_usr_01");
        Donor donor = createUnlinkedDonor("DNR-DST-01", "official.donor@test.org", "+91 91111 22222");

        otpService.generateAndSendOtp(user, donor);

        DonorVerificationOtp savedOtp = otpRepository
                .findTopByUserIdAndDonorIdAndIsUsedFalseOrderByCreatedAtDesc(user.getId(), donor.getId())
                .orElseThrow();

        // Must match the stored database record's email, strictly ignoring any user overrides
        assertEquals(donor.getEmail(), savedOtp.getTargetDestination());
    }

    @Test
    @DisplayName("1.2 OTP delivery failure triggers transaction rollback and creates zero insecure linking state")
    void testDeliveryFailureRollback() {
        User user = createDonorUser("otp_fail_usr_01");
        Donor donor = createUnlinkedDonor("DNR-FAIL-01", "fail.donor@test.org", "+91 91111 33333");

        // Simulate delivery network failure
        deliveryService.setSimulateDeliveryFailure(true);

        assertThrows(DonorOtpDeliveryException.class, () -> {
            TransactionTemplate tt = new TransactionTemplate(transactionManager);
            tt.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            tt.executeWithoutResult(status -> otpService.generateAndSendOtp(user, donor));
        });

        // Verify zero OTP records were saved to the database
        long otpCount = otpRepository.findByUserIdAndDonorIdOrderByCreatedAtDesc(user.getId(), donor.getId()).size();
        assertEquals(0, otpCount, "No OTP entity must be committed if delivery fails");

        // Verify donor remains completely unlinked
        Donor refreshedDonor = donorRepository.findById(donor.getId()).orElseThrow();
        assertNull(refreshedDonor.getUserId(), "Donor must remain unlinked on delivery failure");
    }

    // =========================================================================
    // 2. OTP Hashing Security (HMAC-SHA-256)
    // =========================================================================

    @Test
    @DisplayName("2.1 Database stores HMAC-SHA-256 digest, not plain SHA-256 or plaintext")
    void testDatabaseStoresHmacSha256Digest() throws Exception {
        User user = createDonorUser("otp_hmac_usr_01");
        Donor donor = createUnlinkedDonor("DNR-HMAC-01", "hmac.donor@test.org", "+91 91111 44444");

        otpService.generateAndSendOtp(user, donor);

        DonorVerificationOtp savedOtp = otpRepository
                .findTopByUserIdAndDonorIdAndIsUsedFalseOrderByCreatedAtDesc(user.getId(), donor.getId())
                .orElseThrow();

        String rawOtp = otpService.getActiveOtpForTesting(user.getId(), donor.getId());
        assertNotNull(rawOtp);
        assertEquals(6, rawOtp.length());

        // Compute plain SHA-256 of the raw OTP
        java.security.MessageDigest sha256 = java.security.MessageDigest.getInstance("SHA-256");
        String plainSha256 = HexFormat.of().formatHex(sha256.digest(rawOtp.getBytes(StandardCharsets.UTF_8)));

        // Verify database hash is NOT equal to plain SHA-256
        assertNotEquals(plainSha256, savedOtp.getOtpHash(), "Database must NOT store plain SHA-256");

        // Compute expected HMAC-SHA-256 with the test secret
        String secret = "haemalink-test-otp-hmac-secret-min-32-bytes-256-bits!!";
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String expectedHmac = HexFormat.of().formatHex(mac.doFinal(rawOtp.getBytes(StandardCharsets.UTF_8)));

        // Verify database hash strictly matches HMAC-SHA-256
        assertEquals(expectedHmac, savedOtp.getOtpHash(), "Database must store HMAC-SHA-256 digest");
    }

    @Test
    @DisplayName("2.2 DonorOtpService rejects missing or insufficiently strong HMAC secret (< 32 bytes)")
    void testHmacSecretValidation() {
        // Missing secret
        assertThrows(IllegalStateException.class, () ->
                new DonorOtpService(otpRepository, deliveryService, null));
        assertThrows(IllegalStateException.class, () ->
                new DonorOtpService(otpRepository, deliveryService, "   "));

        // Secret shorter than 32 bytes (256 bits)
        assertThrows(IllegalStateException.class, () ->
                new DonorOtpService(otpRepository, deliveryService, "too-short-secret-only-24-b!"));
    }

    // =========================================================================
    // 3. Database-Level Linking Constraints & Concurrency
    // =========================================================================

    @Test
    @DisplayName("3.1 Concurrent linking attempts of the SAME donor by different users: exactly one succeeds")
    void testConcurrentLinkingSameDonorSerialized() throws Exception {
        User user1 = createDonorUser("otp_race_u1");
        User user2 = createDonorUser("otp_race_u2");
        Donor donor = createUnlinkedDonor("DNR-RACE-01", "race.donor@test.org", "+91 91111 55555");

        // Generate OTP for user1
        otpService.generateAndSendOtp(user1, donor);
        String otpUser1 = otpService.getActiveOtpForTesting(user1.getId(), donor.getId());

        // Wait rate-limit window or manually seed OTP for user2 to test concurrent verification
        DonorVerificationOtp otpEntity2 = new DonorVerificationOtp(
                user2.getId(),
                donor.getId(),
                donor.getEmail(),
                otpService.hashOtp("654321"),
                3,
                LocalDateTime.now().plusMinutes(10)
        );
        otpRepository.saveAndFlush(otpEntity2);
        otpService.seedOtpForTesting(user2.getId(), donor.getId(), "654321");

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startGate = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger failureCount = new AtomicInteger(0);

        Callable<Void> task1 = () -> {
            startGate.await();
            try {
                donorService.confirmLinkAccount(user1.getId(), new DonorOtpVerificationDto(donor.getDonorReferenceId(), otpUser1));
                successCount.incrementAndGet();
            } catch (Exception e) {
                failureCount.incrementAndGet();
            }
            return null;
        };

        Callable<Void> task2 = () -> {
            startGate.await();
            try {
                donorService.confirmLinkAccount(user2.getId(), new DonorOtpVerificationDto(donor.getDonorReferenceId(), "654321"));
                successCount.incrementAndGet();
            } catch (Exception e) {
                failureCount.incrementAndGet();
            }
            return null;
        };

        Future<Void> f1 = executor.submit(task1);
        Future<Void> f2 = executor.submit(task2);

        startGate.countDown();
        f1.get(10, TimeUnit.SECONDS);
        f2.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertEquals(1, successCount.get(), "Exactly one user must successfully link the donor");
        assertEquals(1, failureCount.get(), "The competing user linking request must be rejected");

        // Verify donor record is linked to exactly one user
        Donor refreshed = donorRepository.findById(donor.getId()).orElseThrow();
        assertNotNull(refreshed.getUserId());
        assertTrue(refreshed.getUserId().equals(user1.getId()) || refreshed.getUserId().equals(user2.getId()));
    }

    @Test
    @DisplayName("3.2 Concurrent linking of TWO different donors by the SAME user: exactly one succeeds")
    void testConcurrentLinkingSameUserMultipleDonors() throws Exception {
        User user = createDonorUser("otp_multi_donor_usr");
        Donor donor1 = createUnlinkedDonor("DNR-MUL-01", "mul1.donor@test.org", "+91 91111 66661");
        Donor donor2 = createUnlinkedDonor("DNR-MUL-02", "mul2.donor@test.org", "+91 91111 66662");

        // Seed valid OTPs for both donors
        DonorVerificationOtp o1 = new DonorVerificationOtp(
                user.getId(), donor1.getId(), donor1.getEmail(), otpService.hashOtp("111111"), 3, LocalDateTime.now().plusMinutes(10));
        DonorVerificationOtp o2 = new DonorVerificationOtp(
                user.getId(), donor2.getId(), donor2.getEmail(), otpService.hashOtp("222222"), 3, LocalDateTime.now().plusMinutes(10));
        otpRepository.saveAndFlush(o1);
        otpRepository.saveAndFlush(o2);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startGate = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger failureCount = new AtomicInteger(0);

        Callable<Void> task1 = () -> {
            startGate.await();
            try {
                donorService.confirmLinkAccount(user.getId(), new DonorOtpVerificationDto(donor1.getDonorReferenceId(), "111111"));
                successCount.incrementAndGet();
            } catch (Exception e) {
                failureCount.incrementAndGet();
            }
            return null;
        };

        Callable<Void> task2 = () -> {
            startGate.await();
            try {
                donorService.confirmLinkAccount(user.getId(), new DonorOtpVerificationDto(donor2.getDonorReferenceId(), "222222"));
                successCount.incrementAndGet();
            } catch (Exception e) {
                failureCount.incrementAndGet();
            }
            return null;
        };

        Future<Void> f1 = executor.submit(task1);
        Future<Void> f2 = executor.submit(task2);

        startGate.countDown();
        f1.get(10, TimeUnit.SECONDS);
        f2.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertEquals(1, successCount.get(), "User must be linked to exactly one donor");
        assertEquals(1, failureCount.get(), "Competing link attempt for second donor must be rejected");

        // Verify user is linked to only one donor in database
        Optional<Donor> linkedDonor = donorRepository.findByUserId(user.getId());
        assertTrue(linkedDonor.isPresent());
    }

    // =========================================================================
    // 4. OTP Lifecycle, Atomicity & Replay Protection
    // =========================================================================

    @Test
    @DisplayName("4.1 Simultaneous replay attempts on same OTP: exactly one succeeds")
    void testSimultaneousOtpVerificationReplayProtection() throws Exception {
        User user = createDonorUser("otp_replay_usr");
        Donor donor = createUnlinkedDonor("DNR-REP-01", "rep.donor@test.org", "+91 91111 77777");

        otpService.generateAndSendOtp(user, donor);
        String rawOtp = otpService.getActiveOtpForTesting(user.getId(), donor.getId());

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startGate = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger failureCount = new AtomicInteger(0);

        for (int i = 0; i < 2; i++) {
            executor.submit(() -> {
                try {
                    startGate.await();
                    otpService.verifyOtp(user, donor, rawOtp);
                    successCount.incrementAndGet();
                } catch (Exception e) {
                    failureCount.incrementAndGet();
                }
            });
        }

        startGate.countDown();
        executor.shutdown();
        assertTrue(executor.awaitTermination(10, TimeUnit.SECONDS));

        assertEquals(1, successCount.get(), "Exactly one verification must succeed");
        assertEquals(1, failureCount.get(), "Simultaneous replay attempt must be rejected");
    }

    @Test
    @DisplayName("4.2 Expired OTP cannot be verified and is marked used")
    void testExpiredOtpCannotBeVerified() {
        User user = createDonorUser("otp_exp_usr");
        Donor donor = createUnlinkedDonor("DNR-EXP-01", "exp.donor@test.org", "+91 91111 88888");

        DonorVerificationOtp expiredOtp = new DonorVerificationOtp(
                user.getId(),
                donor.getId(),
                donor.getEmail(),
                otpService.hashOtp("123456"),
                3,
                LocalDateTime.now().minusMinutes(1) // Expired 1 minute ago
        );
        otpRepository.saveAndFlush(expiredOtp);

        ForbiddenOperationException ex = assertThrows(ForbiddenOperationException.class, () ->
                otpService.verifyOtp(user, donor, "123456"));
        assertTrue(ex.getMessage().contains("expired"));

        DonorVerificationOtp refreshed = otpRepository.findById(expiredOtp.getId()).orElseThrow();
        assertTrue(refreshed.isUsed(), "Expired OTP must be marked used");
    }

    @Test
    @DisplayName("4.3 Exhausted attempts (3 maximum) invalidates OTP")
    void testMaxAttemptsInvalidatesOtp() {
        User user = createDonorUser("otp_max_usr");
        Donor donor = createUnlinkedDonor("DNR-MAX-01", "max.donor@test.org", "+91 91111 99999");

        otpService.generateAndSendOtp(user, donor);
        String correctOtp = otpService.getActiveOtpForTesting(user.getId(), donor.getId());

        // Attempt 1: wrong
        assertThrows(ForbiddenOperationException.class, () ->
                otpService.verifyOtp(user, donor, "000000"));

        // Attempt 2: wrong
        assertThrows(ForbiddenOperationException.class, () ->
                otpService.verifyOtp(user, donor, "000000"));

        // Attempt 3: wrong (exhausted)
        assertThrows(ForbiddenOperationException.class, () ->
                otpService.verifyOtp(user, donor, "000000"));

        // Attempt 4: even with correct code, must be rejected
        ForbiddenOperationException ex = assertThrows(ForbiddenOperationException.class, () ->
                otpService.verifyOtp(user, donor, correctOtp));
        assertTrue(ex.getMessage().contains("No active verification code") || ex.getMessage().contains("invalidated"));
    }

    // =========================================================================
    // 5. Rate Limiting Security
    // =========================================================================

    @Test
    @DisplayName("5.1 60-second cooldown per requesting user blocks immediate re-requests")
    void testRateLimitCooldownPerUser() {
        User user = createDonorUser("otp_rate_usr_01");
        Donor donor1 = createUnlinkedDonor("DNR-RT-01", "rt1.donor@test.org", "+91 92222 11111");
        Donor donor2 = createUnlinkedDonor("DNR-RT-02", "rt2.donor@test.org", "+91 92222 22222");

        // First request: succeeds
        otpService.generateAndSendOtp(user, donor1);

        // Immediate second request by same user: blocked
        ForbiddenOperationException ex = assertThrows(ForbiddenOperationException.class, () ->
                otpService.generateAndSendOtp(user, donor2));
        assertTrue(ex.getMessage().contains("rate limit exceeded"));
    }

    @Test
    @DisplayName("5.2 60-second cooldown per target donor blocks multi-user / session switching bypass")
    void testRateLimitCooldownPerDonorBlocksMultiUserBypass() {
        User user1 = createDonorUser("otp_rate_u1");
        User user2 = createDonorUser("otp_rate_u2");
        Donor donor = createUnlinkedDonor("DNR-RT-03", "rt3.donor@test.org", "+91 92222 33333");

        // User 1 requests OTP for donor: succeeds
        otpService.generateAndSendOtp(user1, donor);

        // Attacker switches to User 2 (different session/account) and attempts to spam donor: BLOCKED
        ForbiddenOperationException ex = assertThrows(ForbiddenOperationException.class, () ->
                otpService.generateAndSendOtp(user2, donor));
        assertTrue(ex.getMessage().contains("rate limit exceeded for this donor record"));
    }
}
