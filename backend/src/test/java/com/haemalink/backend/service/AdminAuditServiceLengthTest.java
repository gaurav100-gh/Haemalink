package com.haemalink.backend.service;

import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.security.UserPrincipal;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminAuditServiceLengthTest {

    @Mock
    private AdminAuditLogRepository auditLogRepository;

    private AdminAuditService auditService;

    private final List<AdminAuditLog> savedLogs = new ArrayList<>();

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        savedLogs.clear();
        auditService = new AdminAuditService(auditLogRepository);
        when(auditLogRepository.save(any(AdminAuditLog.class)))
                .thenAnswer(invocation -> {
                    AdminAuditLog log = invocation.getArgument(0);
                    savedLogs.add(log);
                    return log;
                });
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Operator names of 119 and 120 characters are persisted unchanged")
    void testOperatorName_WithinLimitUnchanged() {
        String name119 = "o".repeat(119);
        String name120 = "o".repeat(120);

        assertThat(recordAndCapture(name119, "details").getOperatorName()).isEqualTo(name119);
        assertThat(recordAndCapture(name120, "details").getOperatorName()).isEqualTo(name120);
    }

    @Test
    @DisplayName("Operator name of 121 characters is shortened to exactly 120 with a marker")
    void testOperatorName_OverLimitTruncated() {
        AdminAuditLog saved = recordAndCapture("o".repeat(121), "details");

        assertThat(saved.getOperatorName()).hasSize(120);
        assertThat(saved.getOperatorName()).endsWith(AuditTextTruncation.TRUNCATION_MARKER);
    }

    @Test
    @DisplayName("Audit details of 999 and 1000 characters are persisted unchanged")
    void testDetails_WithinLimitUnchanged() {
        String details999 = "d".repeat(999);
        String details1000 = "d".repeat(1000);

        assertThat(recordAndCapture("operator", details999).getDetails()).isEqualTo(details999);
        assertThat(recordAndCapture("operator", details1000).getDetails()).isEqualTo(details1000);
    }

    @Test
    @DisplayName("Audit details of 1001 characters are shortened to exactly 1000 with a marker")
    void testDetails_OverLimitTruncated() {
        AdminAuditLog saved = recordAndCapture("operator", "d".repeat(1001));

        assertThat(saved.getDetails()).hasSize(1000);
        assertThat(saved.getDetails()).endsWith(AuditTextTruncation.TRUNCATION_MARKER);
    }

    @Test
    @DisplayName("Null and empty details remain null and empty")
    void testDetails_NullAndEmptyPreserved() {
        assertThat(recordAndCapture("operator", null).getDetails()).isNull();
        assertThat(recordAndCapture("operator", "").getDetails()).isEmpty();
    }

    @Test
    @DisplayName("Authenticated operator identity is bounded without losing actor attribution")
    void testAuthenticatedOperator_TruncatedButAttributionPreserved() {
        UserPrincipal principal = new UserPrincipal(
                42L,
                "u".repeat(50),
                "admin@haemalink.org",
                "hash",
                "F".repeat(120),
                true,
                true,
                false,
                List.of());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        AdminAuditLog saved = recordAndCapture(null, "details");

        assertThat(saved.getActorUserId()).isEqualTo(42L);
        assertThat(saved.getOperatorName()).hasSize(120);
        assertThat(saved.getOperatorName()).endsWith(AuditTextTruncation.TRUNCATION_MARKER);
        assertThat(saved.getOperatorName()).startsWith("F".repeat(20));
    }

    @Test
    @DisplayName("Unauthenticated null operator falls back to the existing default identity")
    void testNullOperator_UsesExistingFallback() {
        assertThat(recordAndCapture(null, "details").getOperatorName()).isEqualTo("Super Admin");
    }

    private AdminAuditLog recordAndCapture(String operatorName, String details) {
        auditService.recordAction("ACTION", "TARGET", "id-1", operatorName, details);
        return savedLogs.get(savedLogs.size() - 1);
    }
}
