package com.haemalink.backend.controller;

import com.haemalink.backend.dto.AdminDonorDetailDto;
import com.haemalink.backend.dto.AdminDonorRevealRequestDto;
import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.DonorVerificationEvent;
import com.haemalink.backend.service.AdminDonorService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Super Admin donor administration.
 * Contact details remain masked by default. Authorized reveals are strictly audited.
 */
@RestController
@RequestMapping("/api/admin/donors")
public class AdminDonorController {

    private final AdminDonorService adminDonorService;

    public AdminDonorController(AdminDonorService adminDonorService) {
        this.adminDonorService = adminDonorService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<AdminDonorDetailDto>>> getAllDonors(
            @RequestParam(required = false) DonorMedicalStatus medicalStatus) {
        List<AdminDonorDetailDto> donors = adminDonorService.getAllDonors(medicalStatus);
        return ResponseEntity.ok(ApiResponse.success("Donors fetched (contact masked by default)", donors));
    }

    @GetMapping("/{donorReferenceId}")
    public ResponseEntity<ApiResponse<AdminDonorDetailDto>> getDonor(
            @PathVariable String donorReferenceId) {
        AdminDonorDetailDto donor = adminDonorService.getDonorByReference(donorReferenceId);
        return ResponseEntity.ok(ApiResponse.success("Donor details fetched", donor));
    }

    @PostMapping("/{donorReferenceId}/reveal-contact")
    public ResponseEntity<ApiResponse<AdminDonorDetailDto>> revealContact(
            @PathVariable String donorReferenceId,
            @Valid @RequestBody AdminDonorRevealRequestDto request) {
        AdminDonorDetailDto donor = adminDonorService.revealDonorContact(donorReferenceId, request);
        return ResponseEntity.ok(ApiResponse.success("Donor contact unmasked. Access audit record logged.", donor));
    }

    @GetMapping("/{donorReferenceId}/audit-trail")
    public ResponseEntity<ApiResponse<List<DonorVerificationEvent>>> getDonorAuditTrail(
            @PathVariable String donorReferenceId) {
        List<DonorVerificationEvent> events = adminDonorService.getDonorVerificationHistory(donorReferenceId);
        return ResponseEntity.ok(ApiResponse.success("Donor clinical verification history fetched", events));
    }
}
