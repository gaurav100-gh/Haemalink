package com.haemalink.backend.service;

import com.haemalink.backend.dto.hitl.HitlTicketCreateRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketResponseDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.IdempotencyConflictException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.exception.TicketExpiredException;
import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;
import com.haemalink.backend.repository.HitlTicketRepository;
import com.haemalink.backend.security.UserPrincipal;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class HitlTicketService {

    private final HitlTicketRepository ticketRepository;
    private final IdempotencyService idempotencyService;
    private final AdminAuditService auditService;
    private final HitlToolRegistry toolRegistry;

    public HitlTicketService(HitlTicketRepository ticketRepository,
                             IdempotencyService idempotencyService,
                             AdminAuditService auditService,
                             HitlToolRegistry toolRegistry) {
        this.ticketRepository = ticketRepository;
        this.idempotencyService = idempotencyService;
        this.auditService = auditService;
        this.toolRegistry = toolRegistry;
    }

    /**
     * Creates and persists a durable HITL approval ticket.
     * Enforces role eligibility, canonical parameter hashing, and audit logging.
     */
    @Transactional
    public HitlTicketResponseDto createTicket(UserPrincipal principal, HitlTicketCreateRequestDto dto) {
        if (principal == null) {
            throw new ForbiddenOperationException("Authentication required to create approval ticket.");
        }

        // 1. Resolve tool definition from server-authoritative registry
        HitlToolDefinition definition = toolRegistry.getDefinition(dto.getToolName());

        // 2. Validate target type against server-authoritative schema
        toolRegistry.validateTargetType(definition, dto.getTargetType());

        // 3. Enforce caller authority against server-authoritative required role
        boolean hasRole = hasRequiredRole(principal, definition.requiredRole());
        if (!hasRole) {
            throw new ForbiddenOperationException(
                    "Access Denied: You do not possess the required role [" + definition.requiredRole() + "] for tool [" + definition.toolName() + "]."
            );
        }

        // 4. Validate and normalize canonical parameters (schema whitelist, required fields, PII/secret rejection)
        String normalizedJson = toolRegistry.validateAndNormalizeParameters(definition, dto.getCanonicalParametersJson());
        String paramHash = idempotencyService.computeSha256(normalizedJson);

        // 5. Check for existing ticket by idempotency key if provided
        if (dto.getIdempotencyKey() != null && !dto.getIdempotencyKey().isBlank()) {
            Optional<HitlTicket> existingOpt = ticketRepository.findByIdempotencyKey(dto.getIdempotencyKey());
            if (existingOpt.isPresent()) {
                HitlTicket existing = existingOpt.get();
                // Validate consistency
                boolean actorMatch = existing.getActorUserId() != null && existing.getActorUserId().equals(principal.getId());
                boolean hashMatch = existing.getCanonicalParametersHash().equalsIgnoreCase(paramHash);
                boolean toolMatch = existing.getToolName().equalsIgnoreCase(definition.toolName());

                if (!actorMatch || !hashMatch || !toolMatch) {
                    throw new IdempotencyConflictException(
                            "Idempotency key reuse detected with mismatched actor, tool name, or parameters."
                    );
                }
                return HitlTicketResponseDto.fromEntity(existing);
            }
        }

        String idempotencyKey = (dto.getIdempotencyKey() != null && !dto.getIdempotencyKey().isBlank())
                ? dto.getIdempotencyKey().trim()
                : UUID.randomUUID().toString();

        String ticketRef = "TKT-" + UUID.randomUUID().toString();
        String correlationId = "corr-" + UUID.randomUUID().toString();
        long ttlSeconds = (dto.getTtlSeconds() != null && dto.getTtlSeconds() > 0) ? dto.getTtlSeconds() : 300L;
        LocalDateTime dbNow = ticketRepository.getCurrentDatabaseTime();
        LocalDateTime expiresAt = dbNow.plusSeconds(ttlSeconds);

        HitlTicket ticket = new HitlTicket();
        ticket.setTicketReferenceId(ticketRef);
        ticket.setIdempotencyKey(idempotencyKey);
        ticket.setActorUserId(principal.getId());
        ticket.setActorUsername(principal.getUsername());
        ticket.setRequiredRole(definition.requiredRole());
        ticket.setToolName(definition.toolName());
        ticket.setTargetType(dto.getTargetType().trim());
        ticket.setTargetId(dto.getTargetId().trim());
        ticket.setCanonicalParametersHash(paramHash);
        ticket.setCanonicalParametersJson(normalizedJson);
        ticket.setStatus(HitlTicketStatus.PENDING);
        ticket.setCorrelationId(correlationId);
        ticket.setExpiresAt(expiresAt);

        HitlTicket saved = ticketRepository.save(ticket);

        auditService.recordAction(
                "HITL_TICKET_CREATED",
                "HITL_TICKET",
                saved.getTicketReferenceId(),
                principal.getUsername(),
                saved.getCorrelationId(),
                "Approval ticket created for tool: " + saved.getToolName() + " on target: " + saved.getTargetType() + "/" + saved.getTargetId()
        );

        return HitlTicketResponseDto.fromEntity(saved);
    }

    /**
     * Retrieves an approval ticket with strict ownership or Super Admin authorization.
     */
    @Transactional(readOnly = true)
    public HitlTicketResponseDto getTicket(UserPrincipal principal, String ticketReferenceId) {
        if (principal == null) {
            throw new ForbiddenOperationException("Authentication required to view approval ticket.");
        }

        HitlTicket ticket = ticketRepository.findByTicketReferenceId(ticketReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval ticket not found: " + ticketReferenceId));

        enforceOwnershipOrAdmin(principal, ticket);
        return HitlTicketResponseDto.fromEntity(ticket);
    }

    /**
     * Cancels a pending ticket.
     * Enforces row locking, ownership, expiry verification, and atomic audit logging.
     */
    @Transactional(noRollbackFor = TicketExpiredException.class)
    public HitlTicketResponseDto cancelTicket(UserPrincipal principal, String ticketReferenceId, String reason) {
        if (principal == null) {
            throw new ForbiddenOperationException("Authentication required to cancel approval ticket.");
        }

        HitlTicket ticket = ticketRepository.findByTicketReferenceIdForUpdate(ticketReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval ticket not found: " + ticketReferenceId));

        enforceOwnershipOrAdmin(principal, ticket);

        if (ticket.getStatus() == HitlTicketStatus.EXPIRED) {
            throw new TicketExpiredException("Approval ticket has already expired.");
        }

        if (ticket.getStatus() != HitlTicketStatus.PENDING) {
            throw new IllegalStateException("Cannot cancel ticket with status " + ticket.getStatus());
        }

        // Check expiration against authoritative MySQL database time
        LocalDateTime dbTime = ticketRepository.getCurrentDatabaseTime();
        if (!ticket.getExpiresAt().isAfter(dbTime)) {
            ticket.setStatus(HitlTicketStatus.EXPIRED);
            ticket.setCompletedAt(dbTime);
            ticketRepository.save(ticket);
            auditService.recordAction(
                    "HITL_TICKET_EXPIRED",
                    "HITL_TICKET",
                    ticket.getTicketReferenceId(),
                    "SYSTEM",
                    ticket.getCorrelationId(),
                    "Approval window lapsed before cancellation"
            );
            throw new TicketExpiredException("Approval ticket has already expired.");
        }

        ticket.setStatus(HitlTicketStatus.CANCELLED);
        ticket.setRejectionReason(reason != null ? reason.trim() : "Cancelled by operator");
        ticket.setCompletedAt(dbTime);
        HitlTicket saved = ticketRepository.save(ticket);

        auditService.recordAction(
                "HITL_TICKET_CANCELLED",
                "HITL_TICKET",
                saved.getTicketReferenceId(),
                principal.getUsername(),
                saved.getCorrelationId(),
                "Ticket cancelled by operator: " + saved.getRejectionReason()
        );

        return HitlTicketResponseDto.fromEntity(saved);
    }

    /**
     * Explicitly rejects a pending ticket with reason.
     */
    @Transactional(noRollbackFor = TicketExpiredException.class)
    public HitlTicketResponseDto rejectTicket(UserPrincipal principal, String ticketReferenceId, String reason) {
        if (principal == null) {
            throw new ForbiddenOperationException("Authentication required to reject approval ticket.");
        }

        HitlTicket ticket = ticketRepository.findByTicketReferenceIdForUpdate(ticketReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval ticket not found: " + ticketReferenceId));

        enforceOwnershipOrAdmin(principal, ticket);

        if (ticket.getStatus() == HitlTicketStatus.EXPIRED) {
            throw new TicketExpiredException("Approval ticket has already expired.");
        }

        if (ticket.getStatus() != HitlTicketStatus.PENDING) {
            throw new IllegalStateException("Cannot reject ticket with status " + ticket.getStatus());
        }

        // Check expiration against authoritative MySQL database time
        LocalDateTime dbTime = ticketRepository.getCurrentDatabaseTime();
        if (!ticket.getExpiresAt().isAfter(dbTime)) {
            ticket.setStatus(HitlTicketStatus.EXPIRED);
            ticket.setCompletedAt(dbTime);
            ticketRepository.save(ticket);
            auditService.recordAction(
                    "HITL_TICKET_EXPIRED",
                    "HITL_TICKET",
                    ticket.getTicketReferenceId(),
                    "SYSTEM",
                    ticket.getCorrelationId(),
                    "Approval window lapsed before rejection"
            );
            throw new TicketExpiredException("Approval ticket has already expired.");
        }

        ticket.setStatus(HitlTicketStatus.REJECTED);
        ticket.setRejectionReason(reason != null ? reason.trim() : "Rejected by operator");
        ticket.setCompletedAt(dbTime);
        HitlTicket saved = ticketRepository.save(ticket);

        auditService.recordAction(
                "HITL_TICKET_REJECTED",
                "HITL_TICKET",
                saved.getTicketReferenceId(),
                principal.getUsername(),
                saved.getCorrelationId(),
                "Ticket rejected by operator: " + saved.getRejectionReason()
        );

        return HitlTicketResponseDto.fromEntity(saved);
    }

    /**
     * Lists tickets belonging to the authenticated actor.
     */
    @Transactional(readOnly = true)
    public List<HitlTicketResponseDto> getMyTickets(UserPrincipal principal) {
        if (principal == null) {
            throw new ForbiddenOperationException("Authentication required.");
        }
        return ticketRepository.findByActorUserIdOrderByCreatedAtDesc(principal.getId())
                .stream()
                .map(HitlTicketResponseDto::fromEntity)
                .toList();
    }

    /**
     * Lists approval tickets across the system for privileged Super Admin triage.
     * Optionally filtered by status (e.g. PENDING).
     */
    @Transactional(readOnly = true)
    public List<HitlTicketResponseDto> getAdminTickets(UserPrincipal principal, HitlTicketStatus status) {
        if (principal == null || !hasRequiredRole(principal, "ROLE_ADMIN")) {
            throw new ForbiddenOperationException("Access Denied: Super Admin privileges required to view all approval tickets.");
        }
        List<HitlTicket> tickets;
        if (status != null) {
            tickets = ticketRepository.findByStatusOrderByCreatedAtDesc(status);
        } else {
            tickets = ticketRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt"));
        }
        return tickets.stream().map(HitlTicketResponseDto::fromEntity).toList();
    }

    private void enforceOwnershipOrAdmin(UserPrincipal principal, HitlTicket ticket) {
        boolean isOwner = ticket.getActorUserId() != null && ticket.getActorUserId().equals(principal.getId());
        boolean isAdmin = principal.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));

        if (!isOwner && !isAdmin) {
            throw new ForbiddenOperationException("Access Denied: You do not own this approval ticket.");
        }
    }

    private boolean hasRequiredRole(UserPrincipal principal, String requiredRole) {
        for (GrantedAuthority authority : principal.getAuthorities()) {
            if (authority.getAuthority().equalsIgnoreCase(requiredRole) ||
                authority.getAuthority().equalsIgnoreCase("ROLE_ADMIN")) {
                return true;
            }
        }
        return false;
    }
}
