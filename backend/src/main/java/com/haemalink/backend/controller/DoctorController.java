package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.DoctorProfileDto;
import com.haemalink.backend.dto.DoctorRegistrationDto;
import com.haemalink.backend.dto.DoctorResponseDto;
import com.haemalink.backend.dto.DonorVerificationQueueItemDto;
import com.haemalink.backend.dto.DonorVerificationRequestDto;
import com.haemalink.backend.dto.DonorVerificationResultDto;
import com.haemalink.backend.dto.auth.DoctorAccountRegistrationDto;
import com.haemalink.backend.dto.auth.DoctorLinkAccountRequestDto;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.DoctorService;
import com.haemalink.backend.service.DonorVerificationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Doctor verification endpoints.
 *
 * <p>Protected by Spring Security {@code ROLE_DOCTOR}. Shared X-Admin-Key access
 * has been permanently removed in Phase 4.3.</p>
 */
@RestController
@RequestMapping("/api/doctors")
public class DoctorController {

    private final DoctorService doctorService;
    private final DonorVerificationService donorVerificationService;

    public DoctorController(DoctorService doctorService,
                            DonorVerificationService donorVerificationService) {
        this.doctorService = doctorService;
        this.donorVerificationService = donorVerificationService;
    }

    /**
     * Public doctor account registration.
     * Creates a User account with ROLE_DOCTOR and a linked Doctor profile with PENDING status.
     */
    @PostMapping("/register")
    public ResponseEntity<ApiResponse<DoctorProfileDto>> registerDoctorAccount(
            @Valid @RequestBody DoctorAccountRegistrationDto dto) {
        DoctorProfileDto profile = doctorService.registerDoctorAccount(dto);
        return new ResponseEntity<>(
                ApiResponse.success(
                        "Doctor account registered. Awaiting administrative credential verification.",
                        profile),
                HttpStatus.CREATED
        );
    }

    /**
     * Legacy doctor registration endpoint.
     */
    @PostMapping
    public ResponseEntity<ApiResponse<DoctorResponseDto>> registerDoctor(
            @Valid @RequestBody DoctorRegistrationDto dto) {
        Doctor doctor = doctorService.registerDoctor(dto);
        return new ResponseEntity<>(
                ApiResponse.success(
                        "Doctor registered. The account is pending administrative verification.",
                        DoctorResponseDto.from(doctor)),
                HttpStatus.CREATED
        );
    }

    /**
     * Fetches current authenticated doctor's profile and linking status.
     */
    @GetMapping({"/profile", "/me"})
    public ResponseEntity<ApiResponse<DoctorProfileDto>> getDoctorProfile(
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(ApiResponse.success(
                "Doctor profile fetched successfully",
                doctorService.getDoctorProfile(userId)));
    }

    /**
     * Links authenticated doctor user account to an existing unlinked clinical doctor record.
     */
    @PostMapping("/link-account")
    public ResponseEntity<ApiResponse<DoctorProfileDto>> linkDoctorAccount(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DoctorLinkAccountRequestDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        DoctorProfileDto profile = doctorService.linkDoctorAccount(userId, dto);
        return ResponseEntity.ok(ApiResponse.success(
                "Doctor profile linked successfully",
                profile));
    }

    /**
     * Fetches donor verification queue. Requires authenticated and VERIFIED doctor.
     */
    @GetMapping("/verification-queue")
    public ResponseEntity<ApiResponse<List<DonorVerificationQueueItemDto>>> getVerificationQueue(
            @AuthenticationPrincipal UserPrincipal principal) {
        if (principal != null) {
            doctorService.getVerifiedDoctorForUser(principal.getId());
        }
        return ResponseEntity.ok(ApiResponse.success(
                "Donor verification queue fetched successfully",
                donorVerificationService.getVerificationQueue()));
    }

    /**
     * Records medical verification decision for a donor.
     * Rejects if path doctorReferenceId does not match the authenticated clinician.
     */
    @PostMapping({
            "/{doctorReferenceId}/donors/{donorReferenceId}/verification",
            "/donors/{donorReferenceId}/verification"
    })
    public ResponseEntity<ApiResponse<DonorVerificationResultDto>> recordDecision(
            @PathVariable(required = false) String doctorReferenceId,
            @PathVariable String donorReferenceId,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DonorVerificationRequestDto request) {

        Long userId = principal != null ? principal.getId() : null;
        DonorVerificationResultDto result =
                donorVerificationService.recordDecision(userId, doctorReferenceId, donorReferenceId, request);

        return ResponseEntity.ok(ApiResponse.success(
                "Medical verification decision recorded", result));
    }
}
