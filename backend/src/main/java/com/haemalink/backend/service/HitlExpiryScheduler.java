package com.haemalink.backend.service;

import com.haemalink.backend.repository.HitlTicketRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Background scheduler that periodically queries MySQL for expired PENDING tickets.
 *
 * <p>Phase 1 candidate selection is unlocked to prevent long-lived read locks.
 * Expiry execution delegates to {@link HitlTicketExpiryService} across the Spring
 * transaction proxy boundary.</p>
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "haemalink.hitl.expiry-scanner.enabled", havingValue = "true", matchIfMissing = true)
public class HitlExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(HitlExpiryScheduler.class);

    private final HitlTicketRepository ticketRepository;
    private final HitlTicketExpiryService expiryService;

    public HitlExpiryScheduler(HitlTicketRepository ticketRepository, HitlTicketExpiryService expiryService) {
        this.ticketRepository = ticketRepository;
        this.expiryService = expiryService;
    }

    @Scheduled(fixedDelayString = "${haemalink.hitl.expiry-scanner.interval-ms:5000}")
    public void scanAndExpirePendingTickets() {
        try {
            // Phase 1: Unlocked candidate selection using authoritative MySQL database clock (LIMIT 50)
            List<Long> candidateIds = ticketRepository.findExpiredTicketIdsUsingDatabaseTime(50);
            if (candidateIds.isEmpty()) {
                return;
            }

            int expiredCount = 0;
            for (Long ticketId : candidateIds) {
                // Phase 2: Each ticket is processed in an isolated transaction across the proxy boundary
                try {
                    boolean expired = expiryService.expireSingleTicket(ticketId);
                    if (expired) {
                        expiredCount++;
                    }
                } catch (Exception ex) {
                    log.warn("Failed to process expiration for candidate ticket ID {}: {}", ticketId, ex.getMessage());
                }
            }

            if (expiredCount > 0) {
                log.info("HitlExpiryScheduler processed and expired {} pending tickets", expiredCount);
            }
        } catch (Exception ex) {
            log.error("Error during HitlExpiryScheduler cycle: ", ex);
        }
    }
}
