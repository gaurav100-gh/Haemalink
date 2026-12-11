package com.haemalink.backend.hitl;

import com.haemalink.backend.dto.hitl.HitlTicketCancelRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketCreateRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketResponseDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.IdempotencyConflictException;
import com.haemalink.backend.exception.TicketExpiredException;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.repository.HitlTicketRepository;
import com.haemalink.backend.repository.IdempotentRequestRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.HitlTicketExpiryService;
import com.haemalink.backend.service.HitlTicketService;
import com.haemalink.backend.service.IdempotencyService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
public class HitlBackendFoundationIntegrationTest {

    @Autowired
    private HitlTicketService ticketService;

    @Autowired
    private HitlTicketExpiryService expiryService;

    @Autowired
    private IdempotencyService idempotencyService;

    @Autowired
    private HitlTicketRepository ticketRepository;

    @Autowired
    private IdempotentRequestRepository idempotencyRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private UserRepository userRepository;

    private UserPrincipal hospitalUser;
    private UserPrincipal otherHospitalUser;
    private UserPrincipal adminUser;
    private User testDbUser;

    @BeforeEach
    void setUp() {
        // Find or create test users
        Optional<User> existingUser = userRepository.findByUsername("hospital_test_user");
        if (existingUser.isPresent()) {
            testDbUser = existingUser.get();
        } else {
            testDbUser = new User();
            testDbUser.setUsername("hospital_test_user_" + UUID.randomUUID().toString().substring(0, 8));
            testDbUser.setEmail(testDbUser.getUsername() + "@hospital.org");
            testDbUser.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
            testDbUser.setEnabled(true);
            testDbUser.setLocked(false);
            testDbUser.setPasswordChangeRequired(false);
            testDbUser = userRepository.save(testDbUser);
        }

        hospitalUser = new UserPrincipal(
                testDbUser.getId(),
                testDbUser.getUsername(),
                testDbUser.getEmail(),
                "password",
                "City General Hospital",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_HOSPITAL"))
        );

        otherHospitalUser = new UserPrincipal(
                999998L,
                "other_hospital_user",
                "other@hospital.org",
                "password",
                "Other Hospital",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_HOSPITAL"))
        );

        adminUser = new UserPrincipal(
                999999L,
                "super_admin_test",
                "admin@haemalink.org",
                "password",
                "Super Administrator",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
    }

    @Test
    @DisplayName("V10 Migration Verification: hitl_tickets, idempotent_requests and audit correlation_id exist")
    void testV10SchemaFoundationExists() {
        assertThat(ticketRepository.count()).isGreaterThanOrEqualTo(0);
        assertThat(idempotencyRepository.count()).isGreaterThanOrEqualTo(0);

        // Verify correlation_id column on AdminAuditLog
        AdminAuditLog testLog = new AdminAuditLog(
                "TEST_ACTION", "TEST_TARGET", "TEST-01", testDbUser.getId(),
                "Test Admin", "corr-test-123", "Details of test action"
        );
        AdminAuditLog saved = auditLogRepository.save(testLog);
        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getCorrelationId()).isEqualTo("corr-test-123");

        List<AdminAuditLog> found = auditLogRepository.findByCorrelationIdOrderByCreatedAtDesc("corr-test-123");
        assertThat(found).isNotEmpty();
        assertThat(found.get(0).getCorrelationId()).isEqualTo("corr-test-123");
    }

    @Test
    @DisplayName("Ticket Creation: Enforces unique reference, parameters hash, correlation ID, and audit logging")
    void testTicketCreationSuccess() {
        String canonicalJson = "{\"adjustmentUnits\":5,\"batchReferenceId\":\"INV-B12\",\"reason\":\"Routine inventory correction\"}";
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", canonicalJson
        );

        HitlTicketResponseDto response = ticketService.createTicket(hospitalUser, dto);

        assertThat(response.getTicketReferenceId()).startsWith("TKT-");
        assertThat(response.getStatus()).isEqualTo(HitlTicketStatus.PENDING);
        assertThat(response.getRequiredRole()).isEqualTo("ROLE_HOSPITAL");
        assertThat(response.getToolName()).isEqualTo("adjust_hospital_stock");
        assertThat(response.getCanonicalParametersJson()).isEqualTo(canonicalJson);
        assertThat(response.getCanonicalParametersHash()).isEqualTo(idempotencyService.computeSha256(canonicalJson));
        assertThat(response.getCorrelationId()).startsWith("corr-");
        assertThat(response.getExpiresAt()).isAfter(LocalDateTime.now());

        // Verify audit log appended
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByCreatedAtDesc(response.getCorrelationId());
        assertThat(logs).hasSize(1);
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_CREATED");
        assertThat(logs.get(0).getTargetType()).isEqualTo("HITL_TICKET");
        assertThat(logs.get(0).getTargetId()).isEqualTo(response.getTicketReferenceId());
    }

    @Test
    @DisplayName("Role Enforcement: User without required role is strictly rejected (403 Forbidden)")
    void testTicketCreationForbiddenRole() {
        UserPrincipal donorUser = new UserPrincipal(
                888888L, "donor_user", "donor@mail.com", "password", "Donor Volunteer",
                true, true, false, List.of(new SimpleGrantedAuthority("ROLE_DONOR"))
        );

        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":5,\"reason\":\"Routine correction\"}"
        );

        assertThatThrownBy(() -> ticketService.createTicket(donorUser, dto))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("You do not possess the required role [ROLE_HOSPITAL]");
    }

    @Test
    @DisplayName("Idempotency: Replaying with identical key & parameters returns existing ticket; mismatch throws 409")
    void testIdempotencyKeyReuseAndMismatch() {
        String key = "idemp-key-" + UUID.randomUUID();
        String json = "{\"adjustmentUnits\":10,\"reason\":\"Stock audit count\"}";

        HitlTicketCreateRequestDto dto1 = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", json
        );
        dto1.setIdempotencyKey(key);

        HitlTicketResponseDto ticket1 = ticketService.createTicket(hospitalUser, dto1);

        // Replay with identical key and parameters
        HitlTicketResponseDto ticket2 = ticketService.createTicket(hospitalUser, dto1);
        assertThat(ticket2.getTicketReferenceId()).isEqualTo(ticket1.getTicketReferenceId());

        // Replay with modified parameters -> must throw IdempotencyConflictException (409)
        HitlTicketCreateRequestDto dtoMismatchParam = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":999,\"reason\":\"Stock audit count\"}"
        );
        dtoMismatchParam.setIdempotencyKey(key);

        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, dtoMismatchParam))
                .isInstanceOf(IdempotencyConflictException.class)
                .hasMessageContaining("Idempotency key reuse detected with mismatched");

        // Replay with different actor -> must throw IdempotencyConflictException (409)
        assertThatThrownBy(() -> ticketService.createTicket(otherHospitalUser, dto1))
                .isInstanceOf(IdempotencyConflictException.class)
                .hasMessageContaining("Idempotency key reuse detected with mismatched");
    }

    @Test
    @DisplayName("Ticket Ownership: Non-owner non-admin cannot view or cancel ticket; Admin can")
    void testTicketOwnershipEnforcement() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":5,\"reason\":\"Routine correction\"}"
        );
        HitlTicketResponseDto created = ticketService.createTicket(hospitalUser, dto);

        // Non-owner attempts to read ticket
        assertThatThrownBy(() -> ticketService.getTicket(otherHospitalUser, created.getTicketReferenceId()))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("You do not own this approval ticket");

        // Non-owner attempts to cancel ticket
        assertThatThrownBy(() -> ticketService.cancelTicket(otherHospitalUser, created.getTicketReferenceId(), "Malicious cancel"))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("You do not own this approval ticket");

        // Owner can read ticket
        HitlTicketResponseDto ownerView = ticketService.getTicket(hospitalUser, created.getTicketReferenceId());
        assertThat(ownerView.getTicketReferenceId()).isEqualTo(created.getTicketReferenceId());

        // Super Admin can view and cancel ticket
        HitlTicketResponseDto adminView = ticketService.getTicket(adminUser, created.getTicketReferenceId());
        assertThat(adminView.getTicketReferenceId()).isEqualTo(created.getTicketReferenceId());

        HitlTicketResponseDto cancelled = ticketService.cancelTicket(adminUser, created.getTicketReferenceId(), "Admin triage cancel");
        assertThat(cancelled.getStatus()).isEqualTo(HitlTicketStatus.CANCELLED);
    }

    @Test
    @DisplayName("Ticket Cancellation: Atomically updates status to CANCELLED and appends audit log")
    void testTicketCancellationSuccess() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":5,\"reason\":\"Routine correction\"}"
        );
        HitlTicketResponseDto created = ticketService.createTicket(hospitalUser, dto);

        HitlTicketResponseDto cancelled = ticketService.cancelTicket(hospitalUser, created.getTicketReferenceId(), "Operator change of mind");
        assertThat(cancelled.getStatus()).isEqualTo(HitlTicketStatus.CANCELLED);
        assertThat(cancelled.getRejectionReason()).isEqualTo("Operator change of mind");
        assertThat(cancelled.getCompletedAt()).isNotNull();

        // Verify audit log appended
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        assertThat(logs).hasSize(2);
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_CANCELLED");
    }

    @Test
    @DisplayName("Ticket Rejection: Atomically updates status to REJECTED and appends audit log")
    void testTicketRejectionSuccess() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":5,\"reason\":\"Routine correction\"}"
        );
        HitlTicketResponseDto created = ticketService.createTicket(hospitalUser, dto);

        HitlTicketResponseDto rejected = ticketService.rejectTicket(hospitalUser, created.getTicketReferenceId(), "Clinical review rejected proposal");
        assertThat(rejected.getStatus()).isEqualTo(HitlTicketStatus.REJECTED);
        assertThat(rejected.getRejectionReason()).isEqualTo("Clinical review rejected proposal");

        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(created.getCorrelationId());
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_REJECTED");
    }

    @Test
    @DisplayName("Expiry Boundary: Attempting to cancel an expired ticket returns 410 Gone and marks EXPIRED")
    void testCancelExpiredTicketThrows410() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":5,\"reason\":\"Routine correction\"}"
        );
        HitlTicketResponseDto created = ticketService.createTicket(hospitalUser, dto);

        // Manually lapse the expiration using native SQL (bypassing JPA updatable = false)
        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        ticketRepository.backdateTicketExpirationForTesting(ticket.getId(), LocalDateTime.now().minusSeconds(10));

        assertThatThrownBy(() -> ticketService.cancelTicket(hospitalUser, created.getTicketReferenceId(), "Late cancel"))
                .isInstanceOf(TicketExpiredException.class)
                .hasMessageContaining("Approval ticket has already expired");

        HitlTicket updated = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        assertThat(updated.getStatus()).isEqualTo(HitlTicketStatus.EXPIRED);
    }

    @Test
    @DisplayName("Background Expiry Scanner: Automatically expires past-due tickets with atomic audit log")
    void testBackgroundExpiryService() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":5,\"reason\":\"Routine correction\"}"
        );
        HitlTicketResponseDto created = ticketService.createTicket(hospitalUser, dto);

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        ticketRepository.backdateTicketExpirationForTesting(ticket.getId(), LocalDateTime.now().minusSeconds(5));

        boolean expired = expiryService.expireSingleTicket(ticket.getId());
        assertThat(expired).isTrue();

        HitlTicket expiredTicket = ticketRepository.findById(ticket.getId()).orElseThrow();
        assertThat(expiredTicket.getStatus()).isEqualTo(HitlTicketStatus.EXPIRED);
        assertThat(expiredTicket.getCompletedAt()).isNotNull();

        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByIdDesc(expiredTicket.getCorrelationId());
        assertThat(logs.get(0).getAction()).isEqualTo("HITL_TICKET_EXPIRED");
        assertThat(logs.get(0).getOperatorName()).isEqualTo("SYSTEM_EXPIRY_WORKER");

        // Second call on already expired ticket must return false
        boolean secondRun = expiryService.expireSingleTicket(ticket.getId());
        assertThat(secondRun).isFalse();
    }

    @Test
    @DisplayName("Concurrent Expiry Workers: Multi-threaded race on same ticket produces exactly 1 transition and zero duplicate audits")
    void testConcurrentExpiryWorkers() throws Exception {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":5,\"reason\":\"Routine correction\"}"
        );
        HitlTicketResponseDto created = ticketService.createTicket(hospitalUser, dto);

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        ticketRepository.backdateTicketExpirationForTesting(ticket.getId(), LocalDateTime.now().minusSeconds(10));
        final Long ticketId = ticket.getId();

        int threads = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<Boolean>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            futures.add(executor.submit(() -> {
                startLatch.await();
                return expiryService.expireSingleTicket(ticketId);
            }));
        }

        startLatch.countDown();
        executor.shutdown();
        executor.awaitTermination(5, TimeUnit.SECONDS);

        int successCount = 0;
        for (Future<Boolean> f : futures) {
            if (f.get()) {
                successCount++;
            }
        }

        // Exactly one worker thread must win and transition the ticket
        assertThat(successCount).isEqualTo(1);

        // Verify exactly 1 HITL_TICKET_EXPIRED audit log
        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByCreatedAtDesc(ticket.getCorrelationId());
        long expiryLogs = logs.stream().filter(l -> l.getAction().equals("HITL_TICKET_EXPIRED")).count();
        assertThat(expiryLogs).isEqualTo(1);
    }

    @Test
    @DisplayName("Actor Deletion Constraint: ON DELETE RESTRICT prevents deleting User with existing tickets")
    void testActorDeletionFailsDueToForeignKey() {
        // Create a standalone user
        User userToDelete = new User();
        userToDelete.setUsername("actor_delete_test_" + UUID.randomUUID().toString().substring(0, 6));
        userToDelete.setEmail(userToDelete.getUsername() + "@test.org");
        userToDelete.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
        userToDelete.setEnabled(true);
        userToDelete.setLocked(false);
        userToDelete.setPasswordChangeRequired(false);
        userToDelete = userRepository.save(userToDelete);

        UserPrincipal principal = new UserPrincipal(
                userToDelete.getId(), userToDelete.getUsername(), userToDelete.getEmail(), "pwd", "Actor Delete Test",
                true, true, false, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );

        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12", "{\"adjustmentUnits\":1,\"reason\":\"Stock count\"}"
        );
        ticketService.createTicket(principal, dto);

        final Long userId = userToDelete.getId();
        // Deleting the user must fail with DataIntegrityViolationException (foreign key constraint)
        assertThatThrownBy(() -> {
            userRepository.deleteById(userId);
            userRepository.flush();
        }).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("PII Protection: Idempotency service strictly excludes unmasked donor PII from response storage (Unit-level test)")
    void testNoPiiInIdempotencyResponses() {
        String key = "idemp-reveal-" + UUID.randomUUID();
        String sensitivePayload = "{\"email\":\"donor.private@gmail.com\",\"phone\":\"+919876543210\",\"name\":\"Secret Donor\"}";

        IdempotentRequest saved = idempotencyService.recordCompleted(
                key, hospitalUser.getId(), hospitalUser.getUsername(),
                "POST", "/api/admin/donors/DNR-123/reveal-contact",
                idempotencyService.computeSha256(sensitivePayload),
                "corr-rev-123", 200, sensitivePayload
        );

        assertThat(saved.getResponseBody()).doesNotContain("donor.private@gmail.com");
        assertThat(saved.getResponseBody()).doesNotContain("+919876543210");
        assertThat(saved.getResponseBody()).contains("\"piiCached\":false");
    }

    @Test
    @DisplayName("Tool Registry: Unknown or unapproved sensitive tool throws IllegalArgumentException")
    void testUnknownToolRejected() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "unapproved_arbitrary_action", "INVENTORY", "INV-B12", "{\"reason\":\"test\"}"
        );
        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, dto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unknown or unapproved sensitive tool");
    }

    @Test
    @DisplayName("Tool Registry: Target type mismatch against tool definition throws IllegalArgumentException")
    void testMismatchedTargetTypeRejected() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "DOCTOR", "DOC-100", "{\"adjustmentUnits\":5,\"reason\":\"Wrong target\"}"
        );
        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, dto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid target type [DOCTOR] for tool [adjust_hospital_stock]");
    }

    @Test
    @DisplayName("Tool Registry: Unexpected parameter field outside schema throws IllegalArgumentException")
    void testUnexpectedParameterFieldRejected() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12",
                "{\"adjustmentUnits\":5,\"reason\":\"Correction\",\"maliciousInject\":\"true\"}"
        );
        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, dto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unexpected parameter field [maliciousInject]");
    }

    @Test
    @DisplayName("Tool Registry: Missing required parameter field throws IllegalArgumentException")
    void testMissingRequiredParameterFieldRejected() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12",
                "{\"reason\":\"Only reason provided\"}"
        );
        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, dto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Missing required parameter field [adjustmentUnits]");
    }

    @Test
    @DisplayName("Sensitive Data Protection: Sensitive keys, JWTs, emails, and phone numbers in parameters are rejected")
    void testSensitivePiiAndSecretsRejectedInParameters() {
        // 1. Bearer JWT detected
        HitlTicketCreateRequestDto jwtDto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12",
                "{\"adjustmentUnits\":5,\"reason\":\"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.do_not_store_tokens_here\"}"
        );
        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, jwtDto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("JWT or bearer token detected in parameters");

        // 2. Personal email detected
        HitlTicketCreateRequestDto emailDto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12",
                "{\"adjustmentUnits\":5,\"reason\":\"donor.contact@hospital.org\"}"
        );
        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, emailDto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Personal email address detected in parameters");

        // 3. Personal phone number detected
        HitlTicketCreateRequestDto phoneDto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12",
                "{\"adjustmentUnits\":5,\"reason\":\"+919876543210\"}"
        );
        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, phoneDto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Personal phone number detected in parameters");
    }

    @Test
    @DisplayName("Role Authority: Server-authoritative registry prevents hospital user from triggering admin tool")
    void testServerAuthoritativeRolePreventsEscalation() {
        // admin_review_hospital requires ROLE_ADMIN. Hospital user attempts to create ticket for it.
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "admin_review_hospital", "HOSPITAL", "HOSP-001",
                "{\"decision\":\"APPROVED\",\"reviewerNotes\":\"Attempted bypass\"}"
        );

        assertThatThrownBy(() -> ticketService.createTicket(hospitalUser, dto))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("Access Denied: You do not possess the required role [ROLE_ADMIN]");
    }

    @Test
    @DisplayName("Database Clock Authority: Expiry decisions and queries rely on MySQL engine clock")
    void testDatabaseClockControlsExpiry() {
        LocalDateTime dbNow = ticketRepository.getCurrentDatabaseTime();
        assertThat(dbNow).isNotNull();

        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12",
                "{\"adjustmentUnits\":5,\"reason\":\"Database clock test\"}"
        );
        HitlTicketResponseDto response = ticketService.createTicket(hospitalUser, dto);

        // Manually set expires_at in the past relative to MySQL database time via native SQL (bypassing JPA updatable = false)
        HitlTicket ticket = ticketRepository.findByTicketReferenceId(response.getTicketReferenceId()).orElseThrow();
        ticketRepository.backdateTicketExpirationForTesting(ticket.getId(), dbNow.minusSeconds(1));

        // Verify database time query finds it
        List<Long> expiredIds = ticketRepository.findExpiredTicketIdsUsingDatabaseTime(50);
        assertThat(expiredIds).contains(ticket.getId());

        // Process expiration
        boolean result = expiryService.expireSingleTicket(ticket.getId());
        assertThat(result).isTrue();

        HitlTicket expiredTicket = ticketRepository.findById(ticket.getId()).orElseThrow();
        assertThat(expiredTicket.getStatus()).isEqualTo(HitlTicketStatus.EXPIRED);
    }

    @Test
    @DisplayName("JPA Immutability: Core ticket fields marked updatable = false cannot be modified via JPA")
    void testJpaImmutabilityForCoreTicketFields() {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-B12",
                "{\"adjustmentUnits\":5,\"reason\":\"Immutability test\"}"
        );
        HitlTicketResponseDto created = ticketService.createTicket(hospitalUser, dto);

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(created.getTicketReferenceId()).orElseThrow();
        String originalTool = ticket.getToolName();
        String originalRole = ticket.getRequiredRole();
        String originalRef = ticket.getTicketReferenceId();
        String originalHash = ticket.getCanonicalParametersHash();
        String originalJson = ticket.getCanonicalParametersJson();
        LocalDateTime originalExpiry = ticket.getExpiresAt();

        // Attempt to tamper with immutable fields
        ticket.setToolName("malicious_tampered_tool");
        ticket.setRequiredRole("ROLE_TAMPERED");
        ticket.setTicketReferenceId("TKT-TAMPERED-999");
        ticket.setCanonicalParametersHash("fake_hash_123");
        ticket.setCanonicalParametersJson("{\"hacked\":true}");
        ticket.setExpiresAt(originalExpiry.minusDays(5));
        // Also update a legitimately updatable field to ensure UPDATE statement fires
        ticket.setRejectionReason("Testing immutability");

        ticketRepository.saveAndFlush(ticket);

        // Reload fresh from database via raw query
        HitlTicket reloaded = ticketRepository.findByTicketReferenceId(originalRef).orElseThrow();
        assertThat(reloaded.getToolName()).isEqualTo(originalTool);
        assertThat(reloaded.getRequiredRole()).isEqualTo(originalRole);
        assertThat(reloaded.getTicketReferenceId()).isEqualTo(originalRef);
        assertThat(reloaded.getCanonicalParametersHash()).isEqualTo(originalHash);
        assertThat(reloaded.getCanonicalParametersJson()).isEqualTo(originalJson);
        assertThat(reloaded.getExpiresAt()).isEqualToIgnoringNanos(originalExpiry);
        assertThat(reloaded.getRejectionReason()).isEqualTo("Testing immutability");
    }
}
