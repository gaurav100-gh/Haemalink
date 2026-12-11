package com.haemalink.backend.controller;

import com.haemalink.backend.dto.AdminHospitalReviewDto;
import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.service.AdminHospitalService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Super Admin endpoints for partner hospital verification, approval, rejection, and suspension.
 */
@RestController
@RequestMapping("/api/admin/hospitals")
public class AdminHospitalController {

    private final AdminHospitalService adminHospitalService;

    public AdminHospitalController(AdminHospitalService adminHospitalService) {
        this.adminHospitalService = adminHospitalService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Hospital>>> getAllHospitals(
            @RequestParam(required = false) HospitalStatus status) {
        List<Hospital> list = adminHospitalService.getAllHospitals(status);
        return ResponseEntity.ok(ApiResponse.success("Hospitals fetched successfully", list));
    }

    @GetMapping("/{hospitalReferenceId}")
    public ResponseEntity<ApiResponse<Hospital>> getHospital(
            @PathVariable String hospitalReferenceId) {
        Hospital hospital = adminHospitalService.getHospitalByReference(hospitalReferenceId);
        return ResponseEntity.ok(ApiResponse.success("Hospital details fetched", hospital));
    }

    @PostMapping("/{hospitalReferenceId}/review")
    public ResponseEntity<ApiResponse<Hospital>> reviewHospital(
            @PathVariable String hospitalReferenceId,
            @Valid @RequestBody AdminHospitalReviewDto reviewDto) {
        Hospital reviewed = adminHospitalService.reviewHospital(hospitalReferenceId, reviewDto);
        return ResponseEntity.ok(ApiResponse.success("Hospital review decision recorded successfully", reviewed));
    }

    @PostMapping("/{hospitalReferenceId}/suspend")
    public ResponseEntity<ApiResponse<Hospital>> suspendHospital(
            @PathVariable String hospitalReferenceId,
            @RequestBody(required = false) Map<String, String> payload) {
        String operator = payload != null ? payload.get("operatorName") : "Super Admin";
        String reason = payload != null ? payload.get("reason") : "Suspended by administrator";
        Hospital suspended = adminHospitalService.suspendHospital(hospitalReferenceId, operator, reason);
        return ResponseEntity.ok(ApiResponse.success("Hospital suspended successfully", suspended));
    }

    @PostMapping("/{hospitalReferenceId}/reinstate")
    public ResponseEntity<ApiResponse<Hospital>> reinstateHospital(
            @PathVariable String hospitalReferenceId,
            @RequestBody(required = false) Map<String, String> payload) {
        String operator = payload != null ? payload.get("operatorName") : "Super Admin";
        String notes = payload != null ? payload.get("notes") : "Reinstated by administrator";
        Hospital reinstated = adminHospitalService.reinstateHospital(hospitalReferenceId, operator, notes);
        return ResponseEntity.ok(ApiResponse.success("Hospital reinstated to approved status", reinstated));
    }
}
