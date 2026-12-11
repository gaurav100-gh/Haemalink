package com.haemalink.backend.controller;

import com.haemalink.backend.dto.*;
import com.haemalink.backend.dto.auth.DonorAccountRegistrationDto;
import com.haemalink.backend.dto.auth.DonorLinkRequestDto;
import com.haemalink.backend.dto.auth.DonorOtpVerificationDto;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.DonorService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Controller for authenticated donor operations.
 * Protected by Spring Security ROLE_DONOR.
 * Derives donor identity strictly from authenticated UserPrincipal.
 */
@RestController
@RequestMapping("/api/donor")
public class DonorPortalController {

    private final DonorService donorService;

    @Autowired
    public DonorPortalController(DonorService donorService) {
        this.donorService = donorService;
    }

    /**
     * Public endpoint for new donor account registration.
     */
    @PostMapping("/register")
    public ResponseEntity<ApiResponse<DonorProfileDto>> registerDonor(
            @Valid @RequestBody DonorAccountRegistrationDto request) {
        DonorProfileDto profile = donorService.registerDonorAccount(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Donor account registered successfully", profile));
    }

    /**
     * Retrieves the composite donor profile for the authenticated donor.
     */
    @GetMapping("/profile")
    public ResponseEntity<ApiResponse<DonorProfileDto>> getProfile(
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        DonorProfileDto profile = donorService.getDonorProfile(userId);
        return ResponseEntity.ok(ApiResponse.success("Donor profile retrieved successfully", profile));
    }

    /**
     * Updates permitted personal contact details for the authenticated donor.
     * Medical verification and blood group fields cannot be modified.
     */
    @PutMapping("/profile")
    public ResponseEntity<ApiResponse<DonorProfileDto>> updateProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DonorProfileUpdateDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        DonorProfileDto profile = donorService.updateDonorProfile(userId, dto);
        return ResponseEntity.ok(ApiResponse.success("Donor profile updated successfully", profile));
    }

    /**
     * Initiates explicit ownership verification for linking an existing donor record.
     * Generates and dispatches an OTP after checking matching credentials.
     */
    @PostMapping("/link-account/request-otp")
    public ResponseEntity<ApiResponse<Void>> requestLinkOtp(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DonorLinkRequestDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        donorService.requestLinkAccountOtp(userId, dto);
        return ResponseEntity.ok(ApiResponse.success(
                "Verification code has been dispatched. Please enter the 6-digit OTP to complete account linking.",
                null
        ));
    }

    /**
     * Confirms the OTP and links the unlinked donor record to the authenticated user account.
     */
    @PostMapping("/link-account/verify-otp")
    public ResponseEntity<ApiResponse<DonorProfileDto>> verifyLinkOtp(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DonorOtpVerificationDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        DonorProfileDto profile = donorService.confirmLinkAccount(userId, dto);
        return ResponseEntity.ok(ApiResponse.success("Donor account linked successfully", profile));
    }

    /**
     * Authenticated self-service availability update.
     * Validates availability transitions and records actor attribution.
     */
    @PutMapping("/availability")
    public ResponseEntity<ApiResponse<DonorProfileDto>> updateAvailability(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DonorAvailabilityUpdateDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        DonorProfileDto profile = donorService.updateDonorAvailability(userId, dto);
        return ResponseEntity.ok(ApiResponse.success("Availability updated successfully", profile));
    }

    /**
     * Retrieves emergency blood requests matching this donor's blood group.
     */
    @GetMapping("/requests")
    public ResponseEntity<ApiResponse<List<BloodRequestPublicDto>>> getRelevantRequests(
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        List<BloodRequestPublicDto> requests = donorService.getDonorRelevantRequests(userId).stream()
                .map(BloodRequestPublicDto::from)
                .toList();
        return ResponseEntity.ok(ApiResponse.success("Relevant blood requests retrieved successfully", requests));
    }
}
