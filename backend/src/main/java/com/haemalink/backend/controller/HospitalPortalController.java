package com.haemalink.backend.controller;

import com.haemalink.backend.dto.*;
import com.haemalink.backend.dto.auth.HospitalAccountRegistrationDto;
import com.haemalink.backend.dto.auth.HospitalLinkAccountRequestDto;
import com.haemalink.backend.dto.inventory.*;
import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.BloodInventoryService;
import com.haemalink.backend.service.BloodRequestService;
import com.haemalink.backend.service.DoctorService;
import com.haemalink.backend.service.HospitalService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Hospital Portal controller for institutional account management,
 * hospital-owned blood inventory, and relevant blood request tracking.
 *
 * <p>Protected by Spring Security {@code ROLE_HOSPITAL}. Hospital identity
 * is derived strictly from the authenticated {@link UserPrincipal}.</p>
 */
@RestController
@RequestMapping("/api/hospital")
public class HospitalPortalController {

    private final HospitalService hospitalService;
    private final BloodInventoryService inventoryService;
    private final BloodRequestService bloodRequestService;
    private final DoctorService doctorService;

    public HospitalPortalController(HospitalService hospitalService,
                                    BloodInventoryService inventoryService,
                                    BloodRequestService bloodRequestService,
                                    DoctorService doctorService) {
        this.hospitalService = hospitalService;
        this.inventoryService = inventoryService;
        this.bloodRequestService = bloodRequestService;
        this.doctorService = doctorService;
    }

    /**
     * Public hospital account and profile registration.
     */
    @PostMapping("/register")
    public ResponseEntity<ApiResponse<HospitalProfileDto>> registerHospitalAccount(
            @Valid @RequestBody HospitalAccountRegistrationDto dto) {
        HospitalProfileDto profile = hospitalService.registerHospitalAccount(dto);
        return new ResponseEntity<>(
                ApiResponse.success(
                        "Hospital account registered successfully. Awaiting administrative accreditation.",
                        profile),
                HttpStatus.CREATED
        );
    }

    /**
     * Fetches authenticated hospital's profile and accreditation status.
     */
    @GetMapping({"/profile", "/me"})
    public ResponseEntity<ApiResponse<HospitalProfileDto>> getHospitalProfile(
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(ApiResponse.success(
                "Hospital profile retrieved successfully",
                hospitalService.getHospitalProfile(userId)));
    }

    /**
     * Updates permitted contact details for authenticated hospital.
     */
    @PutMapping("/profile")
    public ResponseEntity<ApiResponse<HospitalProfileDto>> updateHospitalProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody HospitalUpdateRequestDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        HospitalProfileDto profile = hospitalService.updateHospitalProfile(userId, dto);
        return ResponseEntity.ok(ApiResponse.success(
                "Hospital profile updated successfully",
                profile));
    }

    /**
     * Links authenticated user account to an existing unlinked clinical hospital record.
     */
    @PostMapping("/link-account")
    public ResponseEntity<ApiResponse<HospitalProfileDto>> linkHospitalAccount(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody HospitalLinkAccountRequestDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        HospitalProfileDto profile = hospitalService.linkHospitalAccount(userId, dto);
        return ResponseEntity.ok(ApiResponse.success(
                "Hospital account linked successfully",
                profile));
    }

    /**
     * Fetches blood inventory batches owned exclusively by this hospital.
     */
    @GetMapping("/inventory")
    public ResponseEntity<ApiResponse<List<BloodInventoryResponseDto>>> getHospitalInventory(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) String componentType,
            @RequestParam(required = false) String status) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getHospitalForUserAllowingPending(userId);
        List<BloodInventoryResponseDto> inventory =
                inventoryService.getHospitalInventory(hospital, bloodGroup, componentType, status);
        return ResponseEntity.ok(ApiResponse.success("Hospital inventory retrieved successfully", inventory));
    }

    /**
     * Fetches aggregate inventory metrics exclusively for this hospital.
     */
    @GetMapping("/inventory/summary")
    public ResponseEntity<ApiResponse<InventorySummaryDto>> getHospitalInventorySummary(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false, defaultValue = "5") Integer lowStockThreshold) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getHospitalForUserAllowingPending(userId);
        InventorySummaryDto summary = inventoryService.getHospitalInventorySummary(hospital, lowStockThreshold);
        return ResponseEntity.ok(ApiResponse.success("Hospital inventory summary retrieved successfully", summary));
    }

    /**
     * Adds a new blood inventory batch. Strictly requires APPROVED hospital.
     */
    @PostMapping("/inventory")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> createHospitalInventory(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody BloodInventoryRequestDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String username = principal != null ? principal.getUsername() : hospital.getHospitalName();
        BloodInventoryResponseDto response =
                inventoryService.createInventoryForHospital(userId, hospital, dto, username);
        return new ResponseEntity<>(
                ApiResponse.success("Blood inventory batch registered successfully", response),
                HttpStatus.CREATED
        );
    }

    /**
     * Updates permitted batch details. Strictly enforces ownership and APPROVED status.
     */
    @PutMapping("/inventory/{referenceId}")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> updateHospitalInventory(
            @PathVariable String referenceId,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody BloodInventoryRequestDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String username = principal != null ? principal.getUsername() : hospital.getHospitalName();
        BloodInventoryResponseDto response =
                inventoryService.updateInventoryForHospital(userId, hospital, referenceId, dto, username);
        return ResponseEntity.ok(ApiResponse.success("Blood inventory batch updated successfully", response));
    }

    /**
     * Audited stock adjustment for hospital-owned batch.
     */
    @PostMapping("/inventory/{referenceId}/adjust-stock")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> adjustStock(
            @PathVariable String referenceId,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody StockAdjustmentDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String username = principal != null ? principal.getUsername() : hospital.getHospitalName();
        BloodInventoryResponseDto response =
                inventoryService.adjustStockForHospital(userId, hospital, referenceId, dto, username);
        return ResponseEntity.ok(ApiResponse.success("Stock adjustment recorded successfully", response));
    }

    /**
     * Updates inventory status for hospital-owned batch.
     */
    @PostMapping("/inventory/{referenceId}/status")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> updateStatus(
            @PathVariable String referenceId,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody InventoryStatusUpdateDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String username = principal != null ? principal.getUsername() : hospital.getHospitalName();
        BloodInventoryResponseDto response =
                inventoryService.updateStatusForHospital(userId, hospital, referenceId, dto, username);
        return ResponseEntity.ok(ApiResponse.success("Inventory status updated successfully", response));
    }

    /**
     * Biohazard discard for hospital-owned batch.
     */
    @PostMapping("/inventory/{referenceId}/discard")
    public ResponseEntity<ApiResponse<BloodInventoryResponseDto>> discardInventory(
            @PathVariable String referenceId,
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) InventoryStatusUpdateDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String username = principal != null ? principal.getUsername() : hospital.getHospitalName();
        BloodInventoryResponseDto response =
                inventoryService.discardInventoryForHospital(userId, hospital, referenceId, dto, username);
        return ResponseEntity.ok(ApiResponse.success("Inventory batch discarded successfully", response));
    }

    /**
     * Fetches blood requests relevant to this hospital.
     */
    @GetMapping("/requests")
    public ResponseEntity<ApiResponse<List<BloodRequest>>> getHospitalRequests(
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getHospitalForUserAllowingPending(userId);
        List<BloodRequest> requests = bloodRequestService.getRequestsForHospital(hospital);
        return ResponseEntity.ok(ApiResponse.success("Hospital requests retrieved successfully", requests));
    }

    /**
     * Updates status of a blood request owned by or assigned to this hospital.
     * Strictly requires APPROVED hospital status and rejects cross-hospital modifications.
     */
    @PatchMapping("/requests/{ticketId}/status")
    public ResponseEntity<ApiResponse<BloodRequest>> updateRequestStatus(
            @PathVariable String ticketId,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody HospitalRequestStatusUpdateDto dto) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String username = principal != null ? principal.getUsername() : hospital.getHospitalName();
        BloodRequest updated =
                bloodRequestService.updateRequestStatusForHospital(userId, hospital, ticketId, dto, username);
        return ResponseEntity.ok(ApiResponse.success("Request status updated successfully", updated));
    }

    /**
     * Fetches activity and audit logs strictly scoped to this hospital across
     * profile changes, inventory operations, affiliated doctors, and assigned requests.
     */
    @GetMapping("/activity")
    public ResponseEntity<ApiResponse<List<AdminAuditLog>>> getHospitalActivity(
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getHospitalForUserAllowingPending(userId);
        List<AdminAuditLog> logs = hospitalService.getHospitalActivity(hospital);
        return ResponseEntity.ok(ApiResponse.success("Hospital activity log retrieved successfully", logs));
    }

    /**
     * Lists doctors affiliated exclusively with this authenticated and APPROVED hospital.
     */
    @GetMapping("/doctors")
    public ResponseEntity<ApiResponse<List<DoctorResponseDto>>> getAffiliatedDoctors(
            @AuthenticationPrincipal UserPrincipal principal) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        List<DoctorResponseDto> doctors = doctorService.getDoctorsForHospital(hospital);
        return ResponseEntity.ok(ApiResponse.success("Affiliated doctors retrieved successfully", doctors));
    }

    /**
     * Verifies an affiliated PENDING doctor. Strictly requires APPROVED hospital affiliation.
     */
    @PostMapping("/doctors/{doctorReferenceId}/verify")
    public ResponseEntity<ApiResponse<DoctorResponseDto>> verifyAffiliatedDoctor(
            @PathVariable String doctorReferenceId,
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) Map<String, String> payload) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String notes = payload != null ? payload.get("notes") : null;
        DoctorResponseDto verified = doctorService.verifyDoctorForHospital(hospital, doctorReferenceId, notes);
        return ResponseEntity.ok(ApiResponse.success("Affiliated doctor verified successfully", verified));
    }

    /**
     * Suspends an affiliated doctor. Strictly requires APPROVED hospital affiliation.
     */
    @PostMapping("/doctors/{doctorReferenceId}/suspend")
    public ResponseEntity<ApiResponse<DoctorResponseDto>> suspendAffiliatedDoctor(
            @PathVariable String doctorReferenceId,
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) Map<String, String> payload) {
        Long userId = principal != null ? principal.getId() : null;
        Hospital hospital = hospitalService.getVerifiedHospitalForUser(userId);
        String reason = payload != null ? payload.get("reason") : null;
        DoctorResponseDto suspended = doctorService.suspendDoctorForHospital(hospital, doctorReferenceId, reason);
        return ResponseEntity.ok(ApiResponse.success("Affiliated doctor suspended successfully", suspended));
    }
}
