package com.haemalink.backend.controller;

import com.haemalink.backend.dto.AdminDoctorActionDto;
import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.service.AdminDoctorService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Super Admin endpoints for doctor verification, suspension, and reinstatement.
 */
@RestController
@RequestMapping("/api/admin/doctors")
public class AdminDoctorController {

    private final AdminDoctorService adminDoctorService;

    public AdminDoctorController(AdminDoctorService adminDoctorService) {
        this.adminDoctorService = adminDoctorService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Doctor>>> getAllDoctors(
            @RequestParam(required = false) DoctorStatus status) {
        List<Doctor> list = adminDoctorService.getAllDoctors(status);
        return ResponseEntity.ok(ApiResponse.success("Doctors fetched successfully", list));
    }

    @GetMapping("/{doctorReferenceId}")
    public ResponseEntity<ApiResponse<Doctor>> getDoctor(
            @PathVariable String doctorReferenceId) {
        Doctor doctor = adminDoctorService.getDoctorByReference(doctorReferenceId);
        return ResponseEntity.ok(ApiResponse.success("Doctor details fetched", doctor));
    }

    @PostMapping("/{doctorReferenceId}/action")
    public ResponseEntity<ApiResponse<Doctor>> updateStatus(
            @PathVariable String doctorReferenceId,
            @Valid @RequestBody AdminDoctorActionDto actionDto) {
        Doctor doctor = adminDoctorService.updateDoctorStatus(doctorReferenceId, actionDto);
        return ResponseEntity.ok(ApiResponse.success("Doctor status updated", doctor));
    }

    @PostMapping("/{doctorReferenceId}/verify")
    public ResponseEntity<ApiResponse<Doctor>> verifyDoctor(
            @PathVariable String doctorReferenceId,
            @RequestBody(required = false) Map<String, String> payload) {
        String operator = payload != null ? payload.get("operatorName") : "Super Admin";
        String notes = payload != null ? payload.get("notes") : "Verified credentials and license";
        Doctor doctor = adminDoctorService.verifyDoctor(doctorReferenceId, operator, notes);
        return ResponseEntity.ok(ApiResponse.success("Doctor verified successfully", doctor));
    }

    @PostMapping("/{doctorReferenceId}/suspend")
    public ResponseEntity<ApiResponse<Doctor>> suspendDoctor(
            @PathVariable String doctorReferenceId,
            @RequestBody(required = false) Map<String, String> payload) {
        String operator = payload != null ? payload.get("operatorName") : "Super Admin";
        String reason = payload != null ? payload.get("reason") : "Suspended by administrator";
        Doctor doctor = adminDoctorService.suspendDoctor(doctorReferenceId, operator, reason);
        return ResponseEntity.ok(ApiResponse.success("Doctor suspended successfully", doctor));
    }

    @PostMapping("/{doctorReferenceId}/reinstate")
    public ResponseEntity<ApiResponse<Doctor>> reinstateDoctor(
            @PathVariable String doctorReferenceId,
            @RequestBody(required = false) Map<String, String> payload) {
        String operator = payload != null ? payload.get("operatorName") : "Super Admin";
        String notes = payload != null ? payload.get("notes") : "Reinstated by administrator";
        Doctor doctor = adminDoctorService.reinstateDoctor(doctorReferenceId, operator, notes);
        return ResponseEntity.ok(ApiResponse.success("Doctor reinstated to verified status", doctor));
    }
}
