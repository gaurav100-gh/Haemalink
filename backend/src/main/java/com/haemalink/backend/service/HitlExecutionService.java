package com.haemalink.backend.service;

import com.haemalink.backend.dto.hitl.HitlConfirmationResult;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.exception.TicketExpiredException;
import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;
import com.haemalink.backend.model.IdempotentRequest;
import com.haemalink.backend.model.IdempotentRequestStatus;
import com.haemalink.backend.repository.HitlTicketRepository;
import com.haemalink.backend.repository.IdempotentRequestRepository;
import com.haemalink.backend.security.UserPrincipal;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * Service executing the single atomic MySQL transaction for HITL ticket confirmation.
 * Enforces row locking, authoritative expiration, canonical parameter hash integrity,
 * business mutation, execution auditing, and idempotency completion.
 */
@Service
public class HitlExecutionService {

    private static final ObjectMapper objectMapper = new ObjectMapper();

    private final HitlTicketRepository ticketRepository;
    private final HitlToolRegistry toolRegistry;
    private final HitlOperationDispatcher operationDispatcher;
    private final IdempotencyService idempotencyService;
    private final IdempotentRequestRepository idempotencyRepository;
    private final AdminAuditService auditService;

    public HitlExecutionService(HitlTicketRepository ticketRepository,
                                HitlToolRegistry toolRegistry,
                                HitlOperationDispatcher operationDispatcher,
                                IdempotencyService idempotencyService,
                                IdempotentRequestRepository idempotencyRepository,
                                AdminAuditService auditService) {
        this.ticketRepository = ticketRepository;
        this.toolRegistry = toolRegistry;
        this.operationDispatcher = operationDispatcher;
        this.idempotencyService = idempotencyService;
        this.idempotencyRepository = idempotencyRepository;
        this.auditService = auditService;
    }

    /**
     * Executes ticket confirmation within a fresh, isolated transaction.
     * All operations (mutation, audit, idempotency, ticket status) commit atomically.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = TicketExpiredException.class)
    public HitlConfirmationResult executeConfirmation(UserPrincipal principal,
                                                      String ticketReferenceId,
                                                      String idempotencyKey,
                                                      String canonicalEndpoint,
                                                      String requestHash) {
        if (principal == null) {
            throw new ForbiddenOperationException("Authentication required to confirm approval ticket.");
        }

        // 1. Acquire ticket under exclusive row-level lock (SELECT ... FOR UPDATE)
        HitlTicket ticket = ticketRepository.findByTicketReferenceIdForUpdate(ticketReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval ticket not found: " + ticketReferenceId));

        // 2. Verify caller ownership or Super Admin authorization
        enforceOwnershipOrAdmin(principal, ticket);

        // 3. Verify caller possesses the required role
        enforceRoleEligibility(principal, ticket.getRequiredRole());

        // 4. Authoritative Idempotency Check under the row lock:
        // Catches concurrent unblocked requests and re-verifies matching replay or conflict.
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<IdempotentRequest> existingOpt = idempotencyService.validateExisting(
                    idempotencyKey, principal.getId(), "POST", canonicalEndpoint, ticket.getCanonicalParametersHash()
            );
            if (existingOpt.isPresent()) {
                IdempotentRequest existing = existingOpt.get();
                if (existing.getStatus() == IdempotentRequestStatus.COMPLETED) {
                    return new HitlConfirmationResult(
                            ticket.getTicketReferenceId(),
                            ticket.getToolName(),
                            ticket.getStatus(),
                            true,
                            existing.getResponseBody(),
                            ticket.getCorrelationId(),
                            existing.getCompletedAt()
                    );
                } else if (existing.getStatus() == IdempotentRequestStatus.FAILED) {
                    throw new IllegalStateException("Operation previously failed for this idempotency key.");
                }
            }
        }

        // 5. Verify ticket state under the row lock
        if (ticket.getStatus() == HitlTicketStatus.EXECUTED) {
            // Already executed: return replay result
            String replayBody = "Operation previously completed";
            if (idempotencyKey != null && !idempotencyKey.isBlank()) {
                Optional<IdempotentRequest> existing = idempotencyRepository.findByIdempotencyKey(idempotencyKey);
                if (existing.isPresent() && existing.get().getResponseBody() != null) {
                    replayBody = existing.get().getResponseBody();
                }
            }
            return new HitlConfirmationResult(
                    ticket.getTicketReferenceId(),
                    ticket.getToolName(),
                    ticket.getStatus(),
                    true,
                    replayBody,
                    ticket.getCorrelationId(),
                    ticket.getCompletedAt()
            );
        }

        if (ticket.getStatus() == HitlTicketStatus.EXPIRED) {
            throw new TicketExpiredException("Approval ticket has already expired.");
        }

        if (ticket.getStatus() != HitlTicketStatus.PENDING) {
            throw new IllegalStateException("Cannot confirm ticket with status " + ticket.getStatus());
        }

        // 6. Authoritative database clock expiration check
        LocalDateTime dbNow = ticketRepository.getCurrentDatabaseTime();
        if (!ticket.getExpiresAt().isAfter(dbNow)) {
            ticket.setStatus(HitlTicketStatus.EXPIRED);
            ticket.setCompletedAt(dbNow);
            ticketRepository.save(ticket);
            auditService.recordAction(
                    "HITL_TICKET_EXPIRED",
                    "HITL_TICKET",
                    ticket.getTicketReferenceId(),
                    "SYSTEM",
                    ticket.getCorrelationId(),
                    "Approval window lapsed before confirmation"
            );
            throw new TicketExpiredException("Approval ticket has already expired.");
        }

        // 6. Parameter Integrity: Recompute SHA-256 and compare with stored canonicalParametersHash
        String recomputedHash = idempotencyService.computeSha256(ticket.getCanonicalParametersJson());
        if (!recomputedHash.equalsIgnoreCase(ticket.getCanonicalParametersHash())) {
            throw new SecurityException("Parameter integrity violation: Canonical parameters hash mismatch.");
        }

        // 7. Verify tool definition from server-authoritative registry
        HitlToolDefinition definition = toolRegistry.getDefinition(ticket.getToolName());
        if (!definition.toolName().equalsIgnoreCase(ticket.getToolName()) ||
            !definition.permittedTargetType().equalsIgnoreCase(ticket.getTargetType()) ||
            !definition.requiredRole().equalsIgnoreCase(ticket.getRequiredRole())) {
            throw new SecurityException("Ticket metadata does not match authoritative tool definition.");
        }

        // 8. Execute business mutation
        Object mutationResult = operationDispatcher.dispatch(definition, ticket, principal);

        // 9. Serialize safe response body for idempotency record (PII excluded)
        String safeResponseBody = serializeSafeResponseBody(mutationResult);

        // 10. Persist execution audit record
        auditService.recordAction(
                "HITL_TICKET_EXECUTED",
                ticket.getTargetType(),
                ticket.getTargetId(),
                principal.getUsername(),
                ticket.getCorrelationId(),
                "Executed sensitive tool [" + ticket.getToolName() + "] via authenticated HITL confirmation"
        );

        // 11. Persist completed idempotency record
        String actualIdempKey = (idempotencyKey != null && !idempotencyKey.isBlank())
                ? idempotencyKey.trim()
                : ticket.getIdempotencyKey();

        idempotencyService.recordCompleted(
                actualIdempKey,
                principal.getId(),
                principal.getUsername(),
                "POST",
                canonicalEndpoint,
                requestHash != null ? requestHash : ticket.getCanonicalParametersHash(),
                ticket.getCorrelationId(),
                200,
                safeResponseBody
        );

        // 12. Transition ticket to EXECUTED
        ticket.setStatus(HitlTicketStatus.EXECUTED);
        ticket.setCompletedAt(dbNow);
        ticket.setExecutionStartedAt(dbNow);
        HitlTicket saved = ticketRepository.save(ticket);

        return new HitlConfirmationResult(
                saved.getTicketReferenceId(),
                saved.getToolName(),
                saved.getStatus(),
                false,
                mutationResult,
                saved.getCorrelationId(),
                saved.getCompletedAt()
        );
    }

    private void enforceOwnershipOrAdmin(UserPrincipal principal, HitlTicket ticket) {
        boolean isOwner = ticket.getActorUserId() != null && ticket.getActorUserId().equals(principal.getId());
        boolean isAdmin = principal.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));

        if (!isOwner && !isAdmin) {
            throw new ForbiddenOperationException("Access Denied: You do not own this approval ticket.");
        }
    }

    private void enforceRoleEligibility(UserPrincipal principal, String requiredRole) {
        for (GrantedAuthority authority : principal.getAuthorities()) {
            if (authority.getAuthority().equalsIgnoreCase(requiredRole) ||
                authority.getAuthority().equalsIgnoreCase("ROLE_ADMIN")) {
                return;
            }
        }
        throw new ForbiddenOperationException(
                "Access Denied: You do not possess the required role [" + requiredRole + "] to confirm this ticket."
        );
    }

    private String serializeSafeResponseBody(Object data) {
        if (data == null) {
            return "{\"success\":true}";
        }
        try {
            return objectMapper.writeValueAsString(data);
        } catch (JacksonException e) {
            return "{\"success\":true,\"message\":\"Operation executed successfully\"}";
        }
    }
}
