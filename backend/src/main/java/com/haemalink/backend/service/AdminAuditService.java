package com.haemalink.backend.service;

import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.security.UserPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Append-only administrative audit trail service.
 * Every privileged administrative action generates an immutable audit record.
 * Operator attribution is automatically derived from the authenticated UserPrincipal.
 */
@Service
public class AdminAuditService {

    /** Matches {@code admin_audit_logs.operator_name VARCHAR(120)}. */
    static final int OPERATOR_NAME_MAX_LENGTH = 120;

    /** Matches {@code admin_audit_logs.details VARCHAR(1000)}. */
    static final int DETAILS_MAX_LENGTH = 1000;

    private final AdminAuditLogRepository auditLogRepository;

    public AdminAuditService(AdminAuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    public record ResolvedOperator(Long actorUserId, String operatorName) {}

    /**
     * Resolves the operator identity and user ID from the authenticated SecurityContext principal.
     * Rejects/ignores client-supplied operator identities for authenticated operations.
     */
    public ResolvedOperator resolveCurrentOperator(String fallbackOperatorName) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof UserPrincipal principal) {
            String fullName = principal.getFullName();
            String username = principal.getUsername();
            String nameToUse;
            if (fullName != null && !fullName.trim().isEmpty()) {
                nameToUse = fullName.trim() + " (" + username + ", #" + principal.getId() + ")";
            } else {
                nameToUse = username + " (#" + principal.getId() + ")";
            }
            // Client-supplied operator identity is strictly rejected/ignored for authenticated operations
            return new ResolvedOperator(principal.getId(), nameToUse);
        }
        // Unauthenticated fallback (e.g. system tasks or legacy bridge testing)
        String fallback = (fallbackOperatorName != null && !fallbackOperatorName.trim().isEmpty())
                ? fallbackOperatorName.trim()
                : "Super Admin";
        return new ResolvedOperator(null, fallback);
    }

    @Transactional
    public AdminAuditLog recordAction(String action, String targetType, String targetId, String operatorName, String details) {
        return recordAction(action, targetType, targetId, operatorName, null, details);
    }

    @Transactional
    public AdminAuditLog recordAction(String action, String targetType, String targetId, String operatorName, String correlationId, String details) {
        ResolvedOperator resolved = resolveCurrentOperator(operatorName);
        AdminAuditLog log = new AdminAuditLog(
                action,
                targetType,
                targetId,
                resolved.actorUserId(),
                AuditTextTruncation.truncate(resolved.operatorName(), OPERATOR_NAME_MAX_LENGTH),
                correlationId,
                AuditTextTruncation.truncate(details, DETAILS_MAX_LENGTH));
        return auditLogRepository.save(log);
    }

    @Transactional(readOnly = true)
    public List<AdminAuditLog> getAllAuditLogs() {
        return auditLogRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional(readOnly = true)
    public List<AdminAuditLog> getLogsByTarget(String targetType, String targetId) {
        return auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc(targetType, targetId);
    }

    @Transactional(readOnly = true)
    public List<AdminAuditLog> getLogsByCorrelationId(String correlationId) {
        return auditLogRepository.findByCorrelationIdOrderByCreatedAtDesc(correlationId);
    }

    @Transactional(readOnly = true)
    public long count() {
        return auditLogRepository.count();
    }
}
