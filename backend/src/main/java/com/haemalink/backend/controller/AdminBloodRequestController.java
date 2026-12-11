package com.haemalink.backend.controller;

import com.haemalink.backend.dto.AdminRequestUpdateDto;
import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.service.AdminBloodRequestService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Super Admin blood request triage and lifecycle management.
 */
@RestController
@RequestMapping("/api/admin/requests")
public class AdminBloodRequestController {

    private final AdminBloodRequestService adminBloodRequestService;

    public AdminBloodRequestController(AdminBloodRequestService adminBloodRequestService) {
        this.adminBloodRequestService = adminBloodRequestService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<BloodRequest>>> getAllRequests(
            @RequestParam(required = false) String status) {
        List<BloodRequest> list = adminBloodRequestService.getAllRequests(status);
        return ResponseEntity.ok(ApiResponse.success("Blood requests fetched successfully", list));
    }

    @GetMapping("/{ticketId}")
    public ResponseEntity<ApiResponse<BloodRequest>> getRequest(
            @PathVariable String ticketId) {
        BloodRequest req = adminBloodRequestService.getRequestByTicket(ticketId);
        return ResponseEntity.ok(ApiResponse.success("Blood request details fetched", req));
    }

    @PatchMapping("/{ticketId}")
    public ResponseEntity<ApiResponse<BloodRequest>> updateRequest(
            @PathVariable String ticketId,
            @Valid @RequestBody AdminRequestUpdateDto updateDto) {
        BloodRequest updated = adminBloodRequestService.updateRequest(ticketId, updateDto);
        return ResponseEntity.ok(ApiResponse.success("Blood request updated successfully", updated));
    }
}
