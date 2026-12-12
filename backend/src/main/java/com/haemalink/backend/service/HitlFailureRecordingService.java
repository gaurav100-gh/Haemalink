package com.haemalink.backend.service;

import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;
import com.haemalink.backend.repository.HitlTicketRepository;
import com.haemalink.backend.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * Service bean dedicated to persisting deterministic failure outcomes
 * in an isolated transaction across the Spring AOP proxy boundary.
 */
@Service
public class HitlFailureRecordingService {

    /** Matches {@code hitl_tickets.rejection_reason VARCHAR(500)}. */
    static final int REJECTION_REASON_MAX_LENGTH = 500;

    private final HitlTicketRepository ticketRepository;
    private final IdempotencyService idempotencyService;
    private final AdminAuditService auditService;

    public HitlFailureRecordingService(HitlTicketRepository ticketRepository,
                                       IdempotencyService idempotencyService,
                                       AdminAuditService auditService) {
        this.ticketRepository = ticketRepository;
        this.idempotencyService = idempotencyService;
        this.auditService = auditService;
    }

    /**
     * Locks the ticket in a separate transaction, marks it FAILED, logs the audit event,
     * and records the failed idempotency record.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(String ticketReferenceId, UserPrincipal principal,
                              String idempotencyKey, String canonicalEndpoint,
                              String requestHash, String errorMessage) {
        Optional<HitlTicket> ticketOpt = ticketRepository.findByTicketReferenceIdForUpdate(ticketReferenceId);
        if (ticketOpt.isEmpty()) {
            return;
        }

        HitlTicket ticket = ticketOpt.get();
        if (ticket.getStatus() == HitlTicketStatus.PENDING) {
            LocalDateTime dbNow = ticketRepository.getCurrentDatabaseTime();
            ticket.setStatus(HitlTicketStatus.FAILED);
            ticket.setRejectionReason(AuditTextTruncation.truncate(
                    errorMessage != null ? errorMessage.trim() : "Execution failed",
                    REJECTION_REASON_MAX_LENGTH));
            ticket.setCompletedAt(dbNow);
            ticketRepository.save(ticket);

            auditService.recordAction(
                    "HITL_TICKET_FAILED",
                    "HITL_TICKET",
                    ticket.getTicketReferenceId(),
                    principal != null ? principal.getUsername() : "SYSTEM",
                    ticket.getCorrelationId(),
                    "Execution failed deterministically: " + ticket.getRejectionReason()
            );

            if (idempotencyKey != null && !idempotencyKey.isBlank()) {
                Long actorId = principal != null ? principal.getId() : ticket.getActorUserId();
                String actorName = principal != null ? principal.getUsername() : ticket.getActorUsername();
                idempotencyService.recordFailed(
                        idempotencyKey,
                        actorId,
                        actorName,
                        "POST",
                        canonicalEndpoint,
                        requestHash != null ? requestHash : ticket.getCanonicalParametersHash(),
                        ticket.getCorrelationId(),
                        400,
                        "{\"success\":false,\"error\":\"" + ticket.getRejectionReason() + "\"}"
                );
            }
        }
    }
}
