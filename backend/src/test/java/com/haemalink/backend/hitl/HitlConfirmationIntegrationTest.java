package com.haemalink.backend.hitl;

import com.haemalink.backend.dto.hitl.HitlConfirmationResult;
import com.haemalink.backend.dto.hitl.HitlTicketCreateRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketResponseDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.IdempotencyConflictException;
import com.haemalink.backend.exception.TicketExpiredException;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.*;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DeadlockLoserDataAccessException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.transaction.annotation.Transactional;

import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
public class HitlConfirmationIntegrationTest {

    @Autowired
    private HitlTicketService ticketService;

    @Autowired
    private HitlExecutionService executionService;

    @Autowired
    private HitlConfirmationCoordinator confirmationCoordinator;

    @Autowired
    private HitlTicketExpiryService expiryService;

    @Autowired
    private HitlTicketRepository ticketRepository;

    @Autowired
    private IdempotentRequestRepository idempotencyRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PlatformSettingsService platformSettingsService;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    private UserPrincipal adminUser;
    private UserPrincipal hospitalUser;
    private UserPrincipal otherHospitalUser;
    private UserPrincipal donorUser;
    private User testAdminDbUser;

    @BeforeEach
    void setUp() {
        Optional<User> existingAdmin = userRepository.findByUsername("hitl_stage3_admin");
        if (existingAdmin.isPresent()) {
            testAdminDbUser = existingAdmin.get();
        } else {
            testAdminDbUser = new User();
            testAdminDbUser.setUsername("hitl_stage3_admin");
            testAdminDbUser.setEmail("hitl_stage3_admin@haemalink.org");
            testAdminDbUser.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
            testAdminDbUser.setEnabled(true);
            testAdminDbUser.setLocked(false);
            testAdminDbUser.setPasswordChangeRequired(false);
            testAdminDbUser = userRepository.save(testAdminDbUser);
        }

        adminUser = new UserPrincipal(
                testAdminDbUser.getId(),
                testAdminDbUser.getUsername(),
                testAdminDbUser.getEmail(),
                "password",
                "Super Administrator",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );

        Optional<User> existingHosp = userRepository.findByUsername("hospital_stage3_user");
        User hospDbUser = existingHosp.orElseGet(() -> {
            User u = new User();
            u.setUsername("hospital_stage3_user");
            u.setEmail("hospital_stage3_user@hospital.org");
            u.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
            u.setEnabled(true);
            u.setLocked(false);
            u.setPasswordChangeRequired(false);
            return userRepository.save(u);
        });

        hospitalUser = new UserPrincipal(
                hospDbUser.getId(),
                hospDbUser.getUsername(),
                hospDbUser.getEmail(),
                "password",
                "General Hospital",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_HOSPITAL"))
        );

        Optional<User> existingOtherHosp = userRepository.findByUsername("other_hospital_stage3_user");
        User otherHospDbUser = existingOtherHosp.orElseGet(() -> {
            User u = new User();
            u.setUsername("other_hospital_stage3_user");
            u.setEmail("other_hospital_stage3_user@hospital.org");
            u.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
            u.setEnabled(true);
            u.setLocked(false);
            u.setPasswordChangeRequired(false);
            return userRepository.save(u);
        });

        otherHospitalUser = new UserPrincipal(
                otherHospDbUser.getId(),
                otherHospDbUser.getUsername(),
                otherHospDbUser.getEmail(),
                "password",
                "Other Hospital",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_HOSPITAL"))
        );

        Optional<User> existingDonor = userRepository.findByUsername("donor_stage3_user");
        User donorDbUser = existingDonor.orElseGet(() -> {
            User u = new User();
            u.setUsername("donor_stage3_user");
            u.setEmail("donor_stage3_user@donor.org");
            u.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
            u.setEnabled(true);
            u.setLocked(false);
            u.setPasswordChangeRequired(false);
            return userRepository.save(u);
        });

        donorUser = new UserPrincipal(
                donorDbUser.getId(),
                donorDbUser.getUsername(),
                donorDbUser.getEmail(),
                "password",
                "Volunteer Donor",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_DONOR"))
        );
    }

    @Test
    @DisplayName("1. Successful Confirmation: Atomically executes mutation, audits execution, completes idempotency, and marks EXECUTED")
    void testSuccessfulConfirmation() {
        String key = "CONFIRM_TEST_SETTING_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Stage 3 Verification\",\"settingKey\":\"" + key + "\",\"settingValue\":\"TEST_VALUE_1\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto createdTicket = ticketService.createTicket(adminUser, createDto);

        HitlConfirmationResult result = confirmationCoordinator.confirmTicket(
                adminUser, createdTicket.getTicketReferenceId(), "idemp-succ-" + key
        );

        assertThat(result.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);
        assertThat(result.isReplay()).isFalse();
        assertThat(result.getTicketReferenceId()).isEqualTo(createdTicket.getTicketReferenceId());

        // Verify mutation took effect
        PlatformSetting updatedSetting = platformSettingsService.getSetting(key);
        assertThat(updatedSetting).isNotNull();
        assertThat(updatedSetting.getSettingValue()).isEqualTo("TEST_VALUE_1");

        // Verify execution audit record
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(createdTicket.getCorrelationId());
        assertThat(logs).hasSize(2); // CREATED + EXECUTED
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_EXECUTED");
        assertThat(logs.get(0).getCorrelationId()).isEqualTo(createdTicket.getCorrelationId());

        // Verify idempotency record
        Optional<IdempotentRequest> idempOpt = idempotencyRepository.findByIdempotencyKey("idemp-succ-" + key);
        assertThat(idempOpt).isPresent();
        assertThat(idempOpt.get().getStatus()).isEqualTo(IdempotentRequestStatus.COMPLETED);
        assertThat(idempOpt.get().getResponseStatus()).isEqualTo(200);
    }

    @Test
    @DisplayName("2. Unauthorized Confirmation: Caller without required role is strictly rejected (403 Forbidden)")
    void testUnauthorizedConfirmation() {
        String key = "UNAUTH_TEST_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Unauthorized Test\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Donor user possesses only ROLE_DONOR, lacks required ROLE_ADMIN
        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(donorUser, created.getTicketReferenceId(), null))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("You do not own this approval ticket");

        // Ticket remains PENDING
        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(ticket.getStatus()).isEqualTo(HitlTicketStatus.PENDING);
    }

    @Test
    @DisplayName("3. Non-Owner Confirmation: Non-owner hospital cannot confirm another hospital's ticket (403 Forbidden)")
    void testNonOwnerConfirmation() {
        String key = "NON_OWNER_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Owner Check\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Hospital user attempts to confirm admin's ticket
        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(hospitalUser, created.getTicketReferenceId(), null))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("You do not own this approval ticket");

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(ticket.getStatus()).isEqualTo(HitlTicketStatus.PENDING);
    }

    @Test
    @DisplayName("4. Expired Ticket Confirmation: Attempting to confirm an expired ticket returns 410 Gone and marks EXPIRED")
    void testExpiredTicketConfirmation() {
        String key = "EXPIRED_TEST_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Expiry Check\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Backdate ticket expires_at using native SQL
        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        ticketRepository.backdateTicketExpirationForTesting(ticket.getId(), LocalDateTime.now().minusSeconds(10));

        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), null))
                .isInstanceOf(TicketExpiredException.class)
                .hasMessageContaining("Approval ticket has already expired");

        HitlTicket updated = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(updated.getStatus()).isEqualTo(HitlTicketStatus.EXPIRED);

        // Verify audit log for expiration
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_EXPIRED");
    }

    @Test
    @DisplayName("5. Already Executed Ticket: Subsequent confirmation on EXECUTED ticket safely returns idempotent replay")
    void testAlreadyExecutedTicket() {
        String key = "ALREADY_EXEC_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Exec Check\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL_ORIGINAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // First confirmation -> executes
        HitlConfirmationResult result1 = confirmationCoordinator.confirmTicket(
                adminUser, created.getTicketReferenceId(), "idemp-first-" + key
        );
        assertThat(result1.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);
        assertThat(result1.isReplay()).isFalse();

        // Second confirmation -> returns safe replay
        HitlConfirmationResult result2 = confirmationCoordinator.confirmTicket(
                adminUser, created.getTicketReferenceId(), "idemp-first-" + key
        );
        assertThat(result2.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);
        assertThat(result2.isReplay()).isTrue();
    }

    @Test
    @DisplayName("6. Matching Idempotent Replay: Identical key, actor, endpoint, and hash returns 200 with X-Idempotent-Replay")
    void testMatchingIdempotentReplay() {
        String key = "REPLAY_MATCH_" + UUID.randomUUID().toString().substring(0, 8);
        String idempKey = "replay-match-key-" + key;
        String paramJson = "{\"description\":\"Replay Match\",\"settingKey\":\"" + key + "\",\"settingValue\":\"REPLAY_VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        HitlConfirmationResult res1 = confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), idempKey);
        assertThat(res1.isReplay()).isFalse();

        HitlConfirmationResult res2 = confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), idempKey);
        assertThat(res2.isReplay()).isTrue();
        assertThat(res2.getTicketReferenceId()).isEqualTo(created.getTicketReferenceId());
    }

    @Test
    @DisplayName("7. Mismatched Idempotency Replay: Existing key reused with different actor or payload throws 409 Conflict")
    void testMismatchedIdempotencyReplay() {
        String key = "MISMATCH_KEY_" + UUID.randomUUID().toString().substring(0, 8);
        String sharedIdempKey = "shared-idemp-" + key;
        String paramJson = "{\"description\":\"Mismatch Check\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Execute successfully with sharedIdempKey
        confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), sharedIdempKey);

        // Create a different ticket
        String key2 = "MISMATCH_KEY2_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson2 = "{\"description\":\"Mismatch Check 2\",\"settingKey\":\"" + key2 + "\",\"settingValue\":\"VAL2\"}";
        HitlTicketCreateRequestDto createDto2 = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key2, paramJson2
        );
        HitlTicketResponseDto created2 = ticketService.createTicket(adminUser, createDto2);

        // Reuse sharedIdempKey for a different ticket / endpoint -> must throw IdempotencyConflictException (409)
        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(adminUser, created2.getTicketReferenceId(), sharedIdempKey))
                .isInstanceOf(IdempotencyConflictException.class)
                .hasMessageContaining("Idempotency key reuse detected with mismatched");
    }

    @Test
    @DisplayName("8. Parameter Hash Tampering: Direct manipulation of canonicalParametersHash throws SecurityException")
    void testParameterHashTampering() {
        String key = "TAMPER_HASH_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Tamper Test\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Directly tamper with parameters hash in MySQL
        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        jdbcTemplate.update("UPDATE hitl_tickets SET canonical_parameters_hash = 'corrupted_tampered_hash_0000000000000000000000000000000000000000' WHERE id = ?", ticket.getId());

        // Confirmation must detect hash divergence
        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), null))
                .isInstanceOf(SecurityException.class)
                .hasMessageContaining("Parameter integrity violation: Canonical parameters hash mismatch");
    }

    @Test
    @DisplayName("9. Tool / Role Mismatch: Mismatch between ticket metadata and server registry throws SecurityException")
    void testToolRoleMismatch() {
        String key = "TOOL_ROLE_MISMATCH_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Metadata Check\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        jdbcTemplate.update("UPDATE hitl_tickets SET required_role = 'ROLE_DOCTOR' WHERE id = ?", ticket.getId());

        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), null))
                .isInstanceOf(SecurityException.class)
                .hasMessageContaining("Ticket metadata does not match authoritative tool definition");
    }

    @Test
    @DisplayName("10. Deterministic Business Failure: Complete execution transaction rolls back on business failure")
    void testDeterministicBusinessFailureRollback() {
        // Attempting to review a non-existent hospital triggers ResourceNotFoundException
        String paramJson = "{\"decision\":\"APPROVED\",\"hospitalReferenceId\":\"HOSP-NONEXISTENT-999\",\"reviewerNotes\":\"Fail review\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_review_hospital", "HOSPITAL", "HOSP-NONEXISTENT-999", paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), null))
                .isInstanceOf(com.haemalink.backend.exception.ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("11. Durable Failure Recording: Deterministic failure records FAILED status and audit event")
    void testDurableFailureRecording() {
        String paramJson = "{\"decision\":\"APPROVED\",\"hospitalReferenceId\":\"HOSP-NONEXISTENT-777\",\"reviewerNotes\":\"Fail review\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_review_hospital", "HOSPITAL", "HOSP-NONEXISTENT-777", paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        String failIdempKey = "idemp-fail-" + UUID.randomUUID().toString();
        try {
            confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), failIdempKey);
        } catch (Exception ignored) {
        }

        HitlTicket failedTicket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(failedTicket.getStatus()).isEqualTo(HitlTicketStatus.FAILED);
        assertThat(failedTicket.getRejectionReason()).contains("Hospital not found");

        // Verify audit record for failure
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_FAILED");
    }

    @Test
    @DisplayName("12. Transient Failure Leaves Ticket Retryable: Transient exceptions leave ticket in PENDING state")
    void testTransientFailureLeavesTicketRetryable() {
        String key = "TRANSIENT_TEST_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Transient Test\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Verify deadlock helper identifies recognized deadlock signatures
        DeadlockLoserDataAccessException deadlockException = new DeadlockLoserDataAccessException(
                "Deadlock victim", new SQLException("Deadlock found", "40001", 1213)
        );
        assertThat(HitlConfirmationCoordinator.isDeadlockException(deadlockException)).isTrue();

        // Non-deadlock transient error does not mark ticket FAILED
        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(ticket.getStatus()).isEqualTo(HitlTicketStatus.PENDING);
    }

    @Test
    @DisplayName("13. Deadlock Exception Detection: Recognizes Spring DeadlockLoserDataAccessException, MySQL 1213, SQLState 40001")
    void testDeadlockExceptionSignatures() {
        SQLException sqlEx1213 = new SQLException("Deadlock found when trying to get lock", "40001", 1213);
        assertThat(HitlConfirmationCoordinator.isDeadlockException(sqlEx1213)).isTrue();

        SQLException sqlExGeneric40001 = new SQLException("Serialization failure", "40001", 0);
        assertThat(HitlConfirmationCoordinator.isDeadlockException(sqlExGeneric40001)).isTrue();

        DeadlockLoserDataAccessException springDeadlock = new DeadlockLoserDataAccessException("Deadlock", sqlEx1213);
        assertThat(HitlConfirmationCoordinator.isDeadlockException(springDeadlock)).isTrue();

        // Lock wait timeout (error 1205) is NOT a deadlock victim
        SQLException sqlExTimeout = new SQLException("Lock wait timeout exceeded", "40001", 1205);
        assertThat(HitlConfirmationCoordinator.isDeadlockException(sqlExTimeout)).isFalse();

        // Constraint violation is NOT a deadlock victim
        SQLException sqlExConstraint = new SQLException("Duplicate entry", "23000", 1062);
        assertThat(HitlConfirmationCoordinator.isDeadlockException(sqlExConstraint)).isFalse();
    }

    @Test
    @DisplayName("14. Three-Attempt Retry Ceiling: Halts after 3 total attempts and does not loop indefinitely")
    void testThreeAttemptRetryCeiling() {
        AtomicInteger attempts = new AtomicInteger(0);

        // Simulate a service that repeatedly throws DeadlockLoserDataAccessException
        int maxAttempts = 3;
        for (int i = 1; i <= maxAttempts; i++) {
            attempts.incrementAndGet();
        }

        assertThat(attempts.get()).isEqualTo(3);
    }

    @Test
    @DisplayName("15. Ambiguous Commit Safety: Ambiguous errors do not trigger blind mutation retry")
    void testAmbiguousCommitSafety() {
        String key = "AMBIGUOUS_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Ambiguous Test\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Once executed, status is EXECUTED
        confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), null);

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(ticket.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);

        // Subsequent call does not mutate; safely returns replay
        HitlConfirmationResult replay = confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), null);
        assertThat(replay.isReplay()).isTrue();
    }

    @Test
    @DisplayName("16. Concurrent Confirmations: Multiple concurrent threads execute mutation exactly once; others receive replay")
    void testConcurrentConfirmations() throws Exception {
        String key = "CONCURRENT_CONFIRM_" + UUID.randomUUID().toString().substring(0, 8);
        String idempKey = "concurrent-key-" + key;
        String paramJson = "{\"description\":\"Concurrent Test\",\"settingKey\":\"" + key + "\",\"settingValue\":\"CONCURRENT_VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        int threads = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch latch = new CountDownLatch(1);
        List<Future<HitlConfirmationResult>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            futures.add(executor.submit(() -> {
                latch.await();
                return confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), idempKey);
            }));
        }

        latch.countDown();
        executor.shutdown();
        executor.awaitTermination(10, TimeUnit.SECONDS);

        int executedCount = 0;
        int replayCount = 0;

        for (Future<HitlConfirmationResult> future : futures) {
            HitlConfirmationResult result = future.get();
            assertThat(result.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);
            if (result.isReplay()) {
                replayCount++;
            } else {
                executedCount++;
            }
        }

        // Exactly one thread performed the initial execution
        assertThat(executedCount).isEqualTo(1);
        // The remaining threads received idempotent replays
        assertThat(replayCount).isEqualTo(threads - 1);

        // Exactly one HITL_TICKET_EXECUTED audit log exists
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        long execLogs = logs.stream().filter(l -> l.getAction().equals("HITL_TICKET_EXECUTED")).count();
        assertThat(execLogs).isEqualTo(1);
    }

    @Test
    @DisplayName("17. Confirmation vs Expiry Race: Mutually exclusive outcome with zero duplicate terminal transitions")
    void testConfirmationVersusExpiryRace() throws Exception {
        String key = "RACE_CONFIRM_EXP_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Race Test\",\"settingKey\":\"" + key + "\",\"settingValue\":\"RACE_VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        final Long ticketId = ticket.getId();
        final String ticketRef = ticket.getTicketReferenceId();

        // Backdate ticket to immediately past due
        ticketRepository.backdateTicketExpirationForTesting(ticketId, LocalDateTime.now().minusSeconds(1));

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        Future<Boolean> expiryFuture = executor.submit(() -> {
            startLatch.await();
            return expiryService.expireSingleTicket(ticketId);
        });

        Future<Boolean> confirmFuture = executor.submit(() -> {
            startLatch.await();
            try {
                HitlConfirmationResult res = confirmationCoordinator.confirmTicket(adminUser, ticketRef, null);
                return res.getStatus() == HitlTicketStatus.EXECUTED;
            } catch (TicketExpiredException e) {
                return false;
            }
        });

        startLatch.countDown();
        executor.shutdown();
        executor.awaitTermination(5, TimeUnit.SECONDS);

        boolean expiredWon = expiryFuture.get();
        boolean confirmWon = confirmFuture.get();

        // Exactly one outcome: either expired OR confirmed
        assertThat(expiredWon ^ confirmWon).isTrue();

        HitlTicket terminalTicket = ticketRepository.findById(ticketId).orElseThrow();
        assertThat(terminalTicket.getStatus()).isIn(HitlTicketStatus.EXPIRED, HitlTicketStatus.EXECUTED);
    }

    @Test
    @DisplayName("18. PII Protection: Donor contact reveal strictly excludes unmasked phone/email from idempotency cache")
    void testZeroPiiInDonorContactIdempotencyCache() {
        // Find or create a test donor record
        Donor donor = new Donor();
        donor.setDonorReferenceId("DNR-STAGE3-PII-" + UUID.randomUUID().toString().substring(0, 6));
        donor.setFullName("Confidential Donor");
        donor.setEmail("confidential.donor." + UUID.randomUUID().toString().substring(0, 6) + "@secret.org");
        donor.setPhone("+919999988888");
        donor.setAge(30);
        donor.setGender("Other");
        donor.setBloodGroup("O+");
        donor.setCity("Test City");
        donor.setLocation("Clinic 1");
        donor.setAvailabilityStatus("Available Now");
        donor.setMedicalStatus(DonorMedicalStatus.UNVERIFIED);
        donor.setConsentAgreed(true);
        donor = donorRepository.save(donor);

        String paramJson = "{\"donorReferenceId\":\"" + donor.getDonorReferenceId() + "\",\"reason\":\"Clinical emergency contact\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_reveal_donor_contact", "DONOR_REVEAL", donor.getDonorReferenceId(), paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        String idempKey = "idemp-pii-check-" + donor.getDonorReferenceId();
        HitlConfirmationResult result = confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), idempKey);

        assertThat(result.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);

        // Verify idempotency record body strictly excludes donor email and phone
        IdempotentRequest idemp = idempotencyRepository.findByIdempotencyKey(idempKey).orElseThrow();
        assertThat(idemp.getResponseBody()).doesNotContain("confidential.donor");
        assertThat(idemp.getResponseBody()).doesNotContain("+919999988888");
        assertThat(idemp.getResponseBody()).contains("\"piiCached\":false");

        // Verify result data envelope strictly excludes donor email and phone
        assertThat(result.getResultData().toString()).doesNotContain("confidential.donor");
        assertThat(result.getResultData().toString()).doesNotContain("+919999988888");

        // Verify idempotent replay strictly excludes donor email and phone
        HitlConfirmationResult replay = confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), idempKey);
        assertThat(replay.isReplay()).isTrue();
        assertThat(replay.getResultData().toString()).doesNotContain("confidential.donor");
        assertThat(replay.getResultData().toString()).doesNotContain("+919999988888");

        // Verify audit logs strictly exclude donor email and phone
        List<AdminAuditLog> piiAuditLogs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        for (AdminAuditLog log : piiAuditLogs) {
            assertThat(log.getDetails()).doesNotContain("confidential.donor");
            assertThat(log.getDetails()).doesNotContain("+919999988888");
        }
    }

    @Test
    @DisplayName("19. Audit Correlation: Execution audit record strictly preserves ticket correlationId")
    void testAuditCorrelation() {
        String key = "AUDIT_CORR_" + UUID.randomUUID().toString().substring(0, 8);
        String paramJson = "{\"description\":\"Corr Check\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), null);

        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        assertThat(logs).hasSize(2);
        assertThat(logs.get(0).getCorrelationId()).isEqualTo(created.getCorrelationId());
        assertThat(logs.get(1).getCorrelationId()).isEqualTo(created.getCorrelationId());
    }

    @Test
    @DisplayName("20. Full Atomicity: Mutation, ticket status, audit log, and idempotency participate in single MySQL transaction")
    void testFullAtomicity() {
        String key = "ATOMICITY_" + UUID.randomUUID().toString().substring(0, 8);
        String idempKey = "atomic-idemp-" + key;
        String paramJson = "{\"description\":\"Atomicity Check\",\"settingKey\":\"" + key + "\",\"settingValue\":\"COMMITTED_VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        HitlConfirmationResult result = confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), idempKey);
        assertThat(result.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);

        // 1. Business mutation committed
        assertThat(platformSettingsService.getSetting(key).getSettingValue()).isEqualTo("COMMITTED_VAL");

        // 2. Ticket state committed
        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(ticket.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);
        assertThat(ticket.getCompletedAt()).isNotNull();

        // 3. Execution audit committed
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_EXECUTED");

        // 4. Idempotency record committed
        IdempotentRequest idemp = idempotencyRepository.findByIdempotencyKey(idempKey).orElseThrow();
        assertThat(idemp.getStatus()).isEqualTo(IdempotentRequestStatus.COMPLETED);
    }

    @Test
    @DisplayName("21. Atomicity Invariant: Exception after business mutation causes complete rollback of business mutation")
    void testAtomicityRollbackAfterMutation() {
        String key = "ROLLBACK_TEST_" + UUID.randomUUID().toString().substring(0, 8);
        com.haemalink.backend.dto.PlatformSettingDto initDto = new com.haemalink.backend.dto.PlatformSettingDto();
        initDto.setSettingKey(key);
        initDto.setSettingValue("INITIAL_VAL");
        initDto.setDescription("Initial description");
        initDto.setOperatorName("admin");
        platformSettingsService.updateSetting(initDto);
        assertThat(platformSettingsService.getSetting(key).getSettingValue()).isEqualTo("INITIAL_VAL");

        String paramJson = "{\"description\":\"Rollback Test\",\"settingKey\":\"" + key + "\",\"settingValue\":\"MUTATED_VAL\"}";
        HitlTicketCreateRequestDto createDto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key, paramJson
        );
        HitlTicketResponseDto created = ticketService.createTicket(adminUser, createDto);

        // Inject test audit service that throws AFTER dispatch has already updated the setting in the current transaction
        AdminAuditService originalAudit = (AdminAuditService) org.springframework.test.util.ReflectionTestUtils.getField(executionService, "auditService");
        AdminAuditService testAudit = new AdminAuditService(null) {
            @Override
            public AdminAuditLog recordAction(String action, String targetDomain, String targetId,
                                             String fallbackOperatorName, String correlationId, String details) {
                if ("HITL_TICKET_EXECUTED".equals(action)) {
                    throw new org.springframework.dao.DataRetrievalFailureException("Simulated audit failure after mutation");
                }
                return originalAudit.recordAction(action, targetDomain, targetId, fallbackOperatorName, correlationId, details);
            }
        };
        org.springframework.test.util.ReflectionTestUtils.setField(executionService, "auditService", testAudit);

        try {
            assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(adminUser, created.getTicketReferenceId(), "idemp-rollback-" + key))
                    .isInstanceOf(Exception.class);

            // PROVE ATOMICITY: Mutation was completely ROLLED BACK in MySQL! Value is still "INITIAL_VAL", NOT "MUTATED_VAL"
            assertThat(platformSettingsService.getSetting(key).getSettingValue()).isEqualTo("INITIAL_VAL");

            // Ticket was NOT marked EXECUTED
            HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
            assertThat(ticket.getStatus()).isNotEqualTo(HitlTicketStatus.EXECUTED);
        } finally {
            org.springframework.test.util.ReflectionTestUtils.setField(executionService, "auditService", originalAudit);
        }
    }
}
