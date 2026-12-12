package com.haemalink.backend.service;

import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;
import com.haemalink.backend.repository.HitlTicketRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HitlFailureRecordingLengthTest {

    @Mock
    private HitlTicketRepository ticketRepository;

    @Mock
    private IdempotencyService idempotencyService;

    @Mock
    private AdminAuditService auditService;

    private HitlFailureRecordingService service;

    private HitlTicket ticket;

    @BeforeEach
    void setUp() {
        service = new HitlFailureRecordingService(ticketRepository, idempotencyService, auditService);

        ticket = new HitlTicket();
        ticket.setTicketReferenceId("HITL-TEST-1");
        ticket.setCorrelationId("corr-1");
        ticket.setStatus(HitlTicketStatus.PENDING);

        when(ticketRepository.findByTicketReferenceIdForUpdate("HITL-TEST-1"))
                .thenReturn(Optional.of(ticket));
        when(ticketRepository.getCurrentDatabaseTime()).thenReturn(LocalDateTime.now());
        when(ticketRepository.save(any(HitlTicket.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    @DisplayName("Error messages of exactly 500 characters are preserved unchanged")
    void testRejectionReason_ExactlyLimitUnchanged() {
        String message = "e".repeat(500);

        service.recordFailure("HITL-TEST-1", null, null, null, null, message);

        assertThat(ticket.getRejectionReason()).isEqualTo(message);
    }

    @Test
    @DisplayName("Over-limit error messages are shortened to 500 with a marker")
    void testRejectionReason_OverLimitTruncated() {
        service.recordFailure("HITL-TEST-1", null, null, null, null, "e".repeat(900));

        assertThat(ticket.getRejectionReason()).hasSize(500);
        assertThat(ticket.getRejectionReason()).endsWith(AuditTextTruncation.TRUNCATION_MARKER);
    }

    @Test
    @DisplayName("Null error message falls back to the existing diagnostic text")
    void testRejectionReason_NullFallback() {
        service.recordFailure("HITL-TEST-1", null, null, null, null, null);

        assertThat(ticket.getRejectionReason()).isEqualTo("Execution failed");
    }

    @Test
    @DisplayName("Truncation at the 500-character boundary preserves surrogate pairs")
    void testRejectionReason_SurrogatePairBoundary() {
        // 500 - "[truncated]".length() == 489, so this emoji straddles the cut point.
        String message = "x".repeat(488) + "\uD83D\uDE00" + "y".repeat(30);

        service.recordFailure("HITL-TEST-1", null, null, null, null, message);

        String reason = ticket.getRejectionReason();
        assertThat(reason).isEqualTo("x".repeat(488) + AuditTextTruncation.TRUNCATION_MARKER);
        assertThat(reason).hasSize(499);
    }
}
