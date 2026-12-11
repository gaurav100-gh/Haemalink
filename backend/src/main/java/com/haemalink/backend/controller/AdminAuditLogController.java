package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.service.AdminAuditService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Super Admin immutable audit log query endpoint.
 */
@RestController
@RequestMapping("/api/admin/audit-logs")
public class AdminAuditLogController {

    private final AdminAuditService auditService;

    public AdminAuditLogController(AdminAuditService auditService) {
        this.auditService = auditService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<AdminAuditLog>>> getAllAuditLogs() {
        List<AdminAuditLog> logs = auditService.getAllAuditLogs();
        return ResponseEntity.ok(ApiResponse.success("Administrative audit logs fetched successfully", logs));
    }

    @GetMapping("/target")
    public ResponseEntity<ApiResponse<List<AdminAuditLog>>> getLogsByTarget(
            @RequestParam String targetType,
            @RequestParam String targetId) {
        List<AdminAuditLog> logs = auditService.getLogsByTarget(targetType, targetId);
        return ResponseEntity.ok(ApiResponse.success("Target audit logs fetched successfully", logs));
    }
}
