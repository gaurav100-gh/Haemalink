package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.inventory.BloodInventoryResponseDto;
import com.haemalink.backend.dto.inventory.InventorySummaryDto;
import com.haemalink.backend.service.BloodInventoryService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Public and hospital-facing read-only endpoints for blood bank stock.
 * Strictly exposes aggregated clinical availability without patient or donor PII.
 */
@RestController
@RequestMapping("/api/inventory")
public class BloodInventoryController {

    private final BloodInventoryService inventoryService;

    public BloodInventoryController(BloodInventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    /**
     * Public aggregate inventory summary across all approved hospitals with blood banks.
     */
    @GetMapping("/public-summary")
    public ResponseEntity<ApiResponse<InventorySummaryDto>> getPublicSummary() {
        InventorySummaryDto summary = inventoryService.getInventorySummary(5);
        return ResponseEntity.ok(ApiResponse.success("Public blood bank availability summary retrieved successfully", summary));
    }

    /**
     * Available, unexpired inventory for an approved partner hospital.
     */
    @GetMapping("/hospitals/{hospitalReferenceId}")
    public ResponseEntity<ApiResponse<List<BloodInventoryResponseDto>>> getHospitalAvailableInventory(
            @PathVariable String hospitalReferenceId) {
        List<BloodInventoryResponseDto> inventory = inventoryService.getPublicHospitalInventory(hospitalReferenceId);
        return ResponseEntity.ok(ApiResponse.success("Hospital available inventory retrieved successfully", inventory));
    }
}
