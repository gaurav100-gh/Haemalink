package com.haemalink.backend.hitl;

import com.haemalink.backend.dto.hitl.HitlConfirmationResult;
import com.haemalink.backend.dto.hitl.HitlTicketCreateRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketResponseDto;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.*;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Phase 5.3 Stage 6: Final HITL / MCP Reliability & Integration Validation Test Suite.
 * Validates ambiguous client failure recovery, backend restart persistence recovery,
 * parameter tampering rejection, transaction rollback atomicity, and lifecycle audit correlation.
 */
@SpringBootTest
public class HitlStage6ReliabilityIntegrationTest {

    @Autowired
    private HitlTicketService ticketService;

    @Autowired
    private HitlConfirmationCoordinator confirmationCoordinator;

    @Autowired
    private HitlTicketRepository ticketRepository;

    @Autowired
    private IdempotentRequestRepository idempotencyRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private PlatformSettingRepository platformSettingRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManager entityManager;

    private UserPrincipal adminPrincipal;
    private User adminUser;

    @BeforeEach
    void setUp() {
        cleanStage6Users();

        adminUser = new User();
        adminUser.setUsername("stage6_admin_" + UUID.randomUUID().toString().substring(0, 6));
        adminUser.setEmail(adminUser.getUsername() + "@haemalink.org");
        adminUser.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
        adminUser.setEnabled(true);
        adminUser.setLocked(false);
        adminUser.setPasswordChangeRequired(false);
        adminUser = userRepository.save(adminUser);

        adminPrincipal = new UserPrincipal(
                adminUser.getId(), adminUser.getUsername(), adminUser.getEmail(), "pwd", "Stage 6 Admin",
                true, true, false, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(adminPrincipal, null, adminPrincipal.getAuthorities())
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        cleanStage6Users();
    }

    private void cleanStage6Users() {
        List<User> users = userRepository.findAll();
        for (User u : users) {
            if (u.getUsername() != null && u.getUsername().startsWith("stage6_admin_")) {
                u.getRoles().clear();
                userRepository.save(u);
                try {
                    userRepository.delete(u);
                } catch (Exception ignored) {
                }
            }
        }
    }

    @Test
    @DisplayName("Scenario 4: Ambiguous Client Failure Recovery — Simulated disconnect followed by retry returns safe replay without duplicate mutation")
    void testAmbiguousClientFailureAndSafeRecovery() {
        String settingKey = "STAGE6_AMBIGUOUS_TEST_" + UUID.randomUUID().toString().substring(0, 6);
        String idempKey = "idemp-stage6-ambig-" + UUID.randomUUID();

        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", settingKey,
                "{\"description\":\"Ambiguous retry test\",\"settingKey\":\"" + settingKey + "\",\"settingValue\":\"COMMITTED_VAL\"}"
        );

        HitlTicketResponseDto staged = ticketService.createTicket(adminPrincipal, dto);
        String ticketRef = staged.getTicketReferenceId();

        // 1. Initial confirmation succeeds in MySQL
        HitlConfirmationResult initialResult = confirmationCoordinator.confirmTicket(adminPrincipal, ticketRef, idempKey);
        assertThat(initialResult).isNotNull();
        assertThat(initialResult.isReplay()).isFalse();

        // Verify initial state committed in database
        HitlTicket committedTicket = ticketRepository.findByTicketReferenceId(ticketRef).orElseThrow();
        assertThat(committedTicket.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);

        PlatformSetting setting = platformSettingRepository.findBySettingKey(settingKey).orElseThrow();
        assertThat(setting.getSettingValue()).isEqualTo("COMMITTED_VAL");

        int initialAuditCount = auditLogRepository.findByCorrelationIdOrderByCreatedAtDesc(committedTicket.getCorrelationId()).size();

        // 2. Client simulates network disconnect (never received initial response) and retries with same Idempotency-Key
        HitlConfirmationResult retryResult = confirmationCoordinator.confirmTicket(adminPrincipal, ticketRef, idempKey);

        // 3. Verifications
        assertThat(retryResult).isNotNull();
        assertThat(retryResult.isReplay()).isTrue();
        assertThat(retryResult.getTicketReferenceId()).isEqualTo(ticketRef);

        // Setting must NOT be mutated again, audit count must not duplicate execution
        PlatformSetting settingAfterRetry = platformSettingRepository.findBySettingKey(settingKey).orElseThrow();
        assertThat(settingAfterRetry.getSettingValue()).isEqualTo("COMMITTED_VAL");

        int retryAuditCount = auditLogRepository.findByCorrelationIdOrderByCreatedAtDesc(committedTicket.getCorrelationId()).size();
        assertThat(retryAuditCount).isEqualTo(initialAuditCount);
    }

    @Test
    @DisplayName("Scenario 10: Backend Restart / Recovery — Pending ticket persists in MySQL and is successfully confirmed post-recovery")
    void testBackendRestartAndPendingTicketRecovery() {
        String settingKey = "STAGE6_RESTART_TEST_" + UUID.randomUUID().toString().substring(0, 6);
        String idempKey = "idemp-stage6-restart-" + UUID.randomUUID();

        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", settingKey,
                "{\"description\":\"Restart recovery test\",\"settingKey\":\"" + settingKey + "\",\"settingValue\":\"RESTART_VAL\"}"
        );

        HitlTicketResponseDto staged = ticketService.createTicket(adminPrincipal, dto);
        String ticketRef = staged.getTicketReferenceId();

        // Simulate backend shutdown / fresh session recovery
        entityManager.clear();

        // Recover ticket from MySQL via fresh query
        HitlTicket recoveredTicket = ticketRepository.findByTicketReferenceId(ticketRef).orElseThrow();
        assertThat(recoveredTicket.getStatus()).isEqualTo(HitlTicketStatus.PENDING);
        assertThat(recoveredTicket.getActorUserId()).isEqualTo(adminUser.getId());

        // Execute confirmation on recovered ticket post-restart
        HitlConfirmationResult result = confirmationCoordinator.confirmTicket(adminPrincipal, ticketRef, idempKey);

        assertThat(result).isNotNull();
        assertThat(result.isReplay()).isFalse();

        HitlTicket executedTicket = ticketRepository.findByTicketReferenceId(ticketRef).orElseThrow();
        assertThat(executedTicket.getStatus()).isEqualTo(HitlTicketStatus.EXECUTED);

        PlatformSetting setting = platformSettingRepository.findBySettingKey(settingKey).orElseThrow();
        assertThat(setting.getSettingValue()).isEqualTo("RESTART_VAL");
    }

    @Test
    @DisplayName("Scenario 6: Parameter Tampering Detection — Direct tampering of stored canonical JSON is rejected and rolls back")
    void testParameterTamperingRejectionAndAtomicity() {
        String settingKey = "STAGE6_TAMPER_TEST_" + UUID.randomUUID().toString().substring(0, 6);
        String idempKey = "idemp-stage6-tamper-" + UUID.randomUUID();

        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", settingKey,
                "{\"description\":\"Tamper test\",\"settingKey\":\"" + settingKey + "\",\"settingValue\":\"ORIGINAL_VAL\"}"
        );

        HitlTicketResponseDto staged = ticketService.createTicket(adminPrincipal, dto);
        String ticketRef = staged.getTicketReferenceId();

        // Maliciously tamper with stored JSON directly in MySQL without updating canonical_parameters_hash
        jdbcTemplate.update(
                "UPDATE hitl_tickets SET canonical_parameters_json = ? WHERE ticket_reference_id = ?",
                "{\"description\":\"Tamper test\",\"settingKey\":\"" + settingKey + "\",\"settingValue\":\"TAMPERED_VAL\"}",
                ticketRef
        );

        // Attempt confirmation -> must fail with SecurityException (hash mismatch)
        assertThatThrownBy(() -> confirmationCoordinator.confirmTicket(adminPrincipal, ticketRef, idempKey))
                .isInstanceOf(SecurityException.class)
                .hasMessageContaining("Parameter integrity violation: Canonical parameters hash mismatch");

        // Verify setting was NEVER created in database (atomic rollback)
        assertThat(platformSettingRepository.findBySettingKey(settingKey)).isEmpty();

        // Verify ticket status was marked FAILED via isolated failure recording
        HitlTicket failedTicket = ticketRepository.findByTicketReferenceId(ticketRef).orElseThrow();
        assertThat(failedTicket.getStatus()).isEqualTo(HitlTicketStatus.FAILED);
        assertThat(failedTicket.getRejectionReason()).contains("Parameter integrity violation");
    }

    @Test
    @DisplayName("Scenario 11: End-to-End Audit Consistency — Verifies strict correlation ID tracking across creation and execution")
    void testEndToEndAuditConsistencyAndCorrelation() {
        String settingKey = "STAGE6_AUDIT_TEST_" + UUID.randomUUID().toString().substring(0, 6);
        String idempKey = "idemp-stage6-audit-" + UUID.randomUUID();

        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", settingKey,
                "{\"description\":\"Audit correlation test\",\"settingKey\":\"" + settingKey + "\",\"settingValue\":\"AUDIT_VAL\"}"
        );

        HitlTicketResponseDto staged = ticketService.createTicket(adminPrincipal, dto);
        String correlationId = staged.getCorrelationId();
        assertThat(correlationId).isNotNull();

        confirmationCoordinator.confirmTicket(adminPrincipal, staged.getTicketReferenceId(), idempKey);

        List<AdminAuditLog> logs = auditLogRepository.findByCorrelationIdOrderByCreatedAtDesc(correlationId);
        assertThat(logs).hasSizeGreaterThanOrEqualTo(2);

        boolean hasCreated = logs.stream().anyMatch(l -> "HITL_TICKET_CREATED".equals(l.getAction()));
        boolean hasExecuted = logs.stream().anyMatch(l -> "HITL_TICKET_EXECUTED".equals(l.getAction()));

        assertThat(hasCreated).isTrue();
        assertThat(hasExecuted).isTrue();

        for (AdminAuditLog log : logs) {
            assertThat(log.getCorrelationId()).isEqualTo(correlationId);
            assertThat(log.getActorUserId()).isEqualTo(adminUser.getId());
        }
    }
}
