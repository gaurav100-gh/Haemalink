package com.haemalink.backend.service;

import com.haemalink.backend.dto.hitl.HitlConfirmationResult;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.IdempotencyConflictException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.exception.TicketExpiredException;
import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;
import com.haemalink.backend.model.IdempotentRequest;
import com.haemalink.backend.model.IdempotentRequestStatus;
import com.haemalink.backend.repository.HitlTicketRepository;
import com.haemalink.backend.security.UserPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Coordinator for HITL confirmation execution, idempotency replay,
 * deadlock retries with exponential backoff, and failure recording.
 */
@Service
public class HitlConfirmationCoordinator {

    private static final Logger log = LoggerFactory.getLogger(HitlConfirmationCoordinator.class);

    private final HitlExecutionService executionService;
    private final HitlFailureRecordingService failureRecordingService;
    private final HitlTicketRepository ticketRepository;
    private final IdempotencyService idempotencyService;

    public HitlConfirmationCoordinator(HitlExecutionService executionService,
                                       HitlFailureRecordingService failureRecordingService,
                                       HitlTicketRepository ticketRepository,
                                       IdempotencyService idempotencyService) {
        this.executionService = executionService;
        this.failureRecordingService = failureRecordingService;
        this.ticketRepository = ticketRepository;
        this.idempotencyService = idempotencyService;
    }

    /**
     * Orchestrates confirmation execution, idempotency validation, transparent deadlock retry,
     * and deterministic failure handling.
     *
     * @param principal Authenticated operator confirming the ticket.
     * @param ticketReferenceId Target ticket reference ID.
     * @param clientKey Optional idempotency key supplied via header or payload.
     * @return Confirmation result with replay flag and serialized response data.
     */
    public HitlConfirmationResult confirmTicket(UserPrincipal principal, String ticketReferenceId, String clientKey) {
        if (principal == null) {
            throw new ForbiddenOperationException("Authentication required to confirm approval ticket.");
        }

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(ticketReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval ticket not found: " + ticketReferenceId));

        String idempotencyKey = (clientKey != null && !clientKey.isBlank())
                ? clientKey.trim()
                : ticket.getIdempotencyKey();

        String canonicalEndpoint = "/api/hitl/tickets/" + ticketReferenceId + "/confirm";
        String requestHash = ticket.getCanonicalParametersHash();

        // 1. Check idempotency record for matching replay or conflict
        Optional<IdempotentRequest> existingOpt = idempotencyService.validateExisting(
                idempotencyKey, principal.getId(), "POST", canonicalEndpoint, requestHash
        );

        if (existingOpt.isPresent()) {
            IdempotentRequest existing = existingOpt.get();
            if (existing.getStatus() == IdempotentRequestStatus.COMPLETED) {
                log.info("Returning matching idempotent replay for ticket {}", ticketReferenceId);
                return new HitlConfirmationResult(
                        ticket.getTicketReferenceId(),
                        ticket.getToolName(),
                        ticket.getStatus(),
                        true, // isReplay
                        existing.getResponseBody(),
                        ticket.getCorrelationId(),
                        existing.getCompletedAt()
                );
            } else if (existing.getStatus() == IdempotentRequestStatus.FAILED) {
                throw new IllegalStateException("Operation previously failed for this idempotency key.");
            }
        }

        // 2. If ticket is already EXECUTED, return safe replay
        if (ticket.getStatus() == HitlTicketStatus.EXECUTED) {
            return new HitlConfirmationResult(
                    ticket.getTicketReferenceId(),
                    ticket.getToolName(),
                    ticket.getStatus(),
                    true,
                    "Operation previously completed",
                    ticket.getCorrelationId(),
                    ticket.getCompletedAt()
            );
        }

        // 3. Execution loop with transparent deadlock retry (max 3 attempts: initial + 2 retries)
        int maxAttempts = 3;
        long[] baseBackoffMs = { 50L, 150L };

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                return executionService.executeConfirmation(
                        principal, ticketReferenceId, idempotencyKey, canonicalEndpoint, requestHash
                );
            } catch (Throwable t) {
                if (isDeadlockException(t) && attempt < maxAttempts) {
                    long jitter = ThreadLocalRandom.current().nextLong(attempt == 1 ? 26 : 51);
                    long sleepMs = baseBackoffMs[attempt - 1] + jitter;
                    log.warn("MySQL deadlock victim encountered on attempt {} for ticket {}. Retrying in {} ms...",
                            attempt, ticketReferenceId, sleepMs);
                    try {
                        Thread.sleep(sleepMs);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        throw new IllegalStateException("Interrupted during deadlock retry backoff", ie);
                    }
                    continue;
                }

                // Deterministic business failure: record failure in isolated transaction
                if (isDeterministicBusinessException(t)) {
                    log.warn("Deterministic business failure during confirmation of ticket {}: {}",
                            ticketReferenceId, t.getMessage());
                    failureRecordingService.recordFailure(
                            ticketReferenceId, principal, idempotencyKey, canonicalEndpoint, requestHash, t.getMessage()
                    );
                }

                if (t instanceof RuntimeException re) {
                    throw re;
                }
                throw new RuntimeException(t);
            }
        }

        throw new IllegalStateException("Unexpected completion of retry loop without result or exception");
    }

    public static boolean isDeadlockException(Throwable ex) {
        Throwable current = ex;
        while (current != null) {
            if (current instanceof org.springframework.dao.DeadlockLoserDataAccessException) {
                return true;
            }
            if (current instanceof java.sql.SQLException sqlEx) {
                if (sqlEx.getErrorCode() == 1205) {
                    return false;
                }
                if (sqlEx.getErrorCode() == 1213) {
                    return true;
                }
                if ("40001".equals(sqlEx.getSQLState())) {
                    return true;
                }
            }
            current = current.getCause();
        }
        return false;
    }

    private boolean isDeterministicBusinessException(Throwable t) {
        if (t instanceof ForbiddenOperationException ||
            t instanceof TicketExpiredException ||
            t instanceof IdempotencyConflictException) {
            return false;
        }
        return (t instanceof IllegalArgumentException ||
                t instanceof IllegalStateException ||
                t instanceof ResourceNotFoundException ||
                t instanceof SecurityException);
    }
}
