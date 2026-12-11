package com.haemalink.backend.service;

import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;
import com.haemalink.backend.repository.HitlTicketRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * Dedicated service bean for executing atomic ticket expirations.
 * Separated from the scheduler bean to guarantee that invocations cross
 * the Spring AOP transactional proxy boundary.
 */
@Service
public class HitlTicketExpiryService {

    private static final Logger log = LoggerFactory.getLogger(HitlTicketExpiryService.class);

    private final HitlTicketRepository ticketRepository;
    private final AdminAuditService auditService;

    public HitlTicketExpiryService(HitlTicketRepository ticketRepository, AdminAuditService auditService) {
        this.ticketRepository = ticketRepository;
        this.auditService = auditService;
    }

    /**
     * Atomically locks an individual ticket, re-evaluates its status and expiration
     * using current database time, and appends the audit event within an isolated transaction.
     *
     * @param ticketId Primary key ID of the candidate ticket.
     * @return true if the ticket was transitioned to EXPIRED, false otherwise.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean expireSingleTicket(Long ticketId) {
        Optional<HitlTicket> ticketOpt = ticketRepository.findByIdForUpdate(ticketId);
        if (ticketOpt.isEmpty()) {
            return false;
        }

        HitlTicket ticket = ticketOpt.get();

        // Recheck invariant under row lock (another instance may have confirmed, cancelled, or expired it)
        if (ticket.getStatus() != HitlTicketStatus.PENDING) {
            return false;
        }

        // Authoritative validation using MySQL database engine clock
        LocalDateTime dbTime = ticketRepository.getCurrentDatabaseTime();
        if (ticket.getExpiresAt().isAfter(dbTime)) {
            // Not yet expired according to authoritative MySQL database clock
            return false;
        }

        ticket.setStatus(HitlTicketStatus.EXPIRED);
        ticket.setCompletedAt(dbTime);
        ticketRepository.save(ticket);

        auditService.recordAction(
                "HITL_TICKET_EXPIRED",
                "HITL_TICKET",
                ticket.getTicketReferenceId(),
                "SYSTEM_EXPIRY_WORKER",
                ticket.getCorrelationId(),
                "Approval window lapsed for operation: " + ticket.getToolName()
        );

        log.info("Approval ticket {} expired by background scanner", ticket.getTicketReferenceId());
        return true;
    }
}
