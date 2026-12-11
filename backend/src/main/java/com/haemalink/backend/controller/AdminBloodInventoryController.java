package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.inventory.*;
import com.haemalink.backend.service.BloodInventoryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Super Admin blood bank inventory governance and clinical monitoring controller.
 * Protected by Spring Security with ROLE_ADMIN via JWT.
 */
@RestController
@RequestMapping("/api/admin/inventory")
public class AdminBloodInventoryController {

    private final BloodInventoryService inventoryService;

    public AdminBloodInventoryController(BloodInventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<BloodInventoryResponseDto>>> listInventory(
            @RequestParam(required = false) String hospitalRef,
            @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) String componentType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean expiringSoon,
            @RequestParam(required = false) Integer expiringWithinDays) {
        List<BloodInventoryResponseDto> result = inventoryService.listInventory(
                hospitalRef, bloodGroup, componentType, status, expiringSoon, expiringWithinDays
        );
        return ResponseEntity.ok(ApiResponse.success("Blood bank inventory retrieved successfully", result));
    }

    @GetMapping("/{referenceId}")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> getInventoryByReference(
            @PathVariable String referenceId) {
        BloodInventoryResponseDto result = inventoryService.getInventoryByReference(referenceId);
        return ResponseEntity.ok(ApiResponse.success("Inventory record retrieved successfully", result));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> createInventory(
            @Valid @RequestBody BloodInventoryRequestDto requestDto,
            @RequestHeader(value = "X-Admin-Operator", required = false) String operatorHeader) {
        String operator = (operatorHeader != null && !operatorHeader.trim().isEmpty())
                ? operatorHeader.trim() : requestDto.getOperatorName();
        BloodInventoryResponseDto created = inventoryService.createInventory(requestDto, operator);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Blood inventory batch registered and logged to audit trail successfully", created));
    }

    @PutMapping("/{referenceId}")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> updateInventory(
            @PathVariable String referenceId,
            @RequestBody BloodInventoryRequestDto requestDto,
            @RequestHeader(value = "X-Admin-Operator", required = false) String operatorHeader) {
        String operator = (operatorHeader != null && !operatorHeader.trim().isEmpty())
                ? operatorHeader.trim() : requestDto.getOperatorName();
        BloodInventoryResponseDto updated = inventoryService.updateInventory(referenceId, requestDto, operator);
        return ResponseEntity.ok(ApiResponse.success("Inventory batch updated successfully", updated));
    }

    @PatchMapping("/{referenceId}/stock")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> adjustStock(
            @PathVariable String referenceId,
            @Valid @RequestBody StockAdjustmentDto adjustmentDto,
            @RequestHeader(value = "X-Admin-Operator", required = false) String operatorHeader) {
        String operator = (operatorHeader != null && !operatorHeader.trim().isEmpty())
                ? operatorHeader.trim() : adjustmentDto.getOperatorName();
        BloodInventoryResponseDto result = inventoryService.adjustStock(referenceId, adjustmentDto, operator);
        return ResponseEntity.ok(ApiResponse.success("Stock adjustment applied and appended to audit log", result));
    }

    @PatchMapping("/{referenceId}/status")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> updateStatus(
            @PathVariable String referenceId,
            @Valid @RequestBody InventoryStatusUpdateDto statusDto,
            @RequestHeader(value = "X-Admin-Operator", required = false) String operatorHeader) {
        String operator = (operatorHeader != null && !operatorHeader.trim().isEmpty())
                ? operatorHeader.trim() : statusDto.getOperatorName();
        BloodInventoryResponseDto result = inventoryService.updateStatus(referenceId, statusDto, operator);
        return ResponseEntity.ok(ApiResponse.success("Inventory status updated successfully", result));
    }

    @PostMapping("/{referenceId}/discard")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> discardBatch(
            @PathVariable String referenceId,
            @RequestBody(required = false) InventoryStatusUpdateDto discardDto,
            @RequestHeader(value = "X-Admin-Operator", required = false) String operatorHeader) {
        String reason = discardDto != null && discardDto.getReason() != null ? discardDto.getReason() : "Clinical biohazard / expired destruction";
        String operator = (operatorHeader != null && !operatorHeader.trim().isEmpty())
                ? operatorHeader.trim() : (discardDto != null ? discardDto.getOperatorName() : "Super Admin");
        BloodInventoryResponseDto result = inventoryService.discardBatch(referenceId, reason, operator);
        return ResponseEntity.ok(ApiResponse.success("Batch successfully discarded and logged to audit trail", result));
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<InventorySummaryDto>> getSummary(
            @RequestParam(required = false, defaultValue = "5") Integer lowStockThreshold) {
        InventorySummaryDto summary = inventoryService.getInventorySummary(lowStockThreshold);
        return ResponseEntity.ok(ApiResponse.success("Inventory summary telemetry generated successfully", summary));
    }

    @GetMapping("/alerts/expiry")
    public ResponseEntity<ApiResponse<List<ExpiryAlertDto>>> getExpiryAlerts(
            @RequestParam(required = false, defaultValue = "7") Integer days) {
        List<ExpiryAlertDto> alerts = inventoryService.getExpiryAlerts(days);
        return ResponseEntity.ok(ApiResponse.success("Expiry alert telemetry retrieved successfully", alerts));
    }

    @GetMapping("/alerts/low-stock")
    public ResponseEntity<ApiResponse<List<LowStockAlertDto>>> getLowStockAlerts(
            @RequestParam(required = false, defaultValue = "5") Integer threshold) {
        List<LowStockAlertDto> alerts = inventoryService.getLowStockAlerts(threshold);
        return ResponseEntity.ok(ApiResponse.success("Low stock alert telemetry retrieved successfully", alerts));
    }
}
