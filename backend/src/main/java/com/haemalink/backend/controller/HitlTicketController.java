package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.hitl.*;
import com.haemalink.backend.model.HitlTicketStatus;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.HitlConfirmationCoordinator;
import com.haemalink.backend.service.HitlTicketService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Controller for Human-in-the-Loop (HITL) approval ticket lifecycle management.
 * Protected by Spring Security with Bearer JWT authentication.
 */
@RestController
@RequestMapping("/api/hitl/tickets")
public class HitlTicketController {

    private final HitlTicketService ticketService;
    private final HitlConfirmationCoordinator confirmationCoordinator;

    public HitlTicketController(HitlTicketService ticketService,
                                HitlConfirmationCoordinator confirmationCoordinator) {
        this.ticketService = ticketService;
        this.confirmationCoordinator = confirmationCoordinator;
    }

    /**
     * Creates a new pending approval ticket for a proposed sensitive tool execution.
     */
    @PostMapping
    public ResponseEntity<ApiResponse<HitlTicketResponseDto>> createTicket(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody HitlTicketCreateRequestDto requestDto) {
        HitlTicketResponseDto response = ticketService.createTicket(principal, requestDto);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Approval ticket created successfully", response));
    }

    /**
     * Retrieves an approval ticket by reference ID with strict ownership/admin verification.
     */
    @GetMapping("/{ticketReferenceId}")
    public ResponseEntity<ApiResponse<HitlTicketResponseDto>> getTicket(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String ticketReferenceId) {
        HitlTicketResponseDto response = ticketService.getTicket(principal, ticketReferenceId);
        return ResponseEntity.ok(ApiResponse.success("Approval ticket retrieved successfully", response));
    }

    /**
     * Lists approval tickets across the system for privileged Super Admin review.
     * Filterable by status (e.g. PENDING).
     */
    @GetMapping
    @PreAuthorize("hasRole('ROLE_ADMIN')")
    public ResponseEntity<ApiResponse<List<HitlTicketResponseDto>>> getAdminTickets(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) HitlTicketStatus status) {
        List<HitlTicketResponseDto> response = ticketService.getAdminTickets(principal, status);
        return ResponseEntity.ok(ApiResponse.success("Approval tickets retrieved successfully", response));
    }

    /**
     * Lists approval tickets created by the authenticated user.
     */
    @GetMapping("/my")
    public ResponseEntity<ApiResponse<List<HitlTicketResponseDto>>> getMyTickets(
            @AuthenticationPrincipal UserPrincipal principal) {
        List<HitlTicketResponseDto> response = ticketService.getMyTickets(principal);
        return ResponseEntity.ok(ApiResponse.success("User approval tickets retrieved successfully", response));
    }

    /**
     * Cancels a pending ticket.
     */
    @PostMapping("/{ticketReferenceId}/cancel")
    public ResponseEntity<ApiResponse<HitlTicketResponseDto>> cancelTicket(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String ticketReferenceId,
            @Valid @RequestBody HitlTicketCancelRequestDto requestDto) {
        HitlTicketResponseDto response = ticketService.cancelTicket(principal, ticketReferenceId, requestDto.getReason());
        return ResponseEntity.ok(ApiResponse.success("Approval ticket cancelled successfully", response));
    }

    /**
     * Explicitly rejects a pending ticket.
     */
    @PostMapping("/{ticketReferenceId}/reject")
    public ResponseEntity<ApiResponse<HitlTicketResponseDto>> rejectTicket(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String ticketReferenceId,
            @Valid @RequestBody HitlTicketCancelRequestDto requestDto) {
        HitlTicketResponseDto response = ticketService.rejectTicket(principal, ticketReferenceId, requestDto.getReason());
        return ResponseEntity.ok(ApiResponse.success("Approval ticket rejected successfully", response));
    }

    /**
     * Confirms and atomically executes a pending approval ticket.
     * Enforces row locking, authoritative expiration, canonical parameter integrity,
     * business mutation, execution auditing, and idempotency completion.
     */
    @PostMapping("/{ticketReferenceId}/confirm")
    public ResponseEntity<ApiResponse<HitlConfirmationResult>> confirmTicket(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String ticketReferenceId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKeyHeader,
            @RequestBody(required = false) HitlTicketConfirmRequestDto confirmDto) {

        String key = (idempotencyKeyHeader != null && !idempotencyKeyHeader.isBlank())
                ? idempotencyKeyHeader
                : (confirmDto != null ? confirmDto.getIdempotencyKey() : null);

        HitlConfirmationResult result = confirmationCoordinator.confirmTicket(principal, ticketReferenceId, key);

        var responseBuilder = ResponseEntity.ok();
        if (result.isReplay()) {
            responseBuilder.header("X-Idempotent-Replay", "true");
        }

        return responseBuilder.body(ApiResponse.success(
                result.isReplay() ? "Operation previously completed (idempotent replay)" : "Operation executed successfully",
                result
        ));
    }
}
