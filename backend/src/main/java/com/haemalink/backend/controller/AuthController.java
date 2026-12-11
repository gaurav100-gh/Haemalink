package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.DoctorProfileDto;
import com.haemalink.backend.dto.DonorProfileDto;
import com.haemalink.backend.dto.HospitalProfileDto;
import com.haemalink.backend.dto.auth.*;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.security.CookieUtil;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.AdminBootstrapService;
import com.haemalink.backend.service.AuthService;
import com.haemalink.backend.service.DoctorService;
import com.haemalink.backend.service.DonorService;
import com.haemalink.backend.service.HospitalService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.List;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AdminBootstrapService adminBootstrapService;
    private final DoctorService doctorService;
    private final HospitalService hospitalService;
    private final DonorService donorService;
    private final CookieUtil cookieUtil;
    private final List<String> allowedOrigins;

    public AuthController(
            AuthService authService,
            AdminBootstrapService adminBootstrapService,
            DoctorService doctorService,
            HospitalService hospitalService,
            DonorService donorService,
            CookieUtil cookieUtil,
            @Value("${haemalink.cors.allowed-origins:http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000}") String allowedOriginsStr) {
        this.authService = authService;
        this.adminBootstrapService = adminBootstrapService;
        this.doctorService = doctorService;
        this.hospitalService = hospitalService;
        this.donorService = donorService;
        this.cookieUtil = cookieUtil;
        this.allowedOrigins = Arrays.stream(allowedOriginsStr.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    private void validateCsrfProtection(HttpServletRequest request) {
        // 1. Verify Origin header if present
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.trim().isEmpty()) {
            boolean originAllowed = allowedOrigins.stream()
                    .anyMatch(allowed -> allowed.equalsIgnoreCase(origin.trim()));
            if (!originAllowed) {
                throw new ForbiddenOperationException("CSRF protection: Request origin '" + origin + "' is not permitted");
            }
        } else {
            // Check Referer header if Origin is absent
            String referer = request.getHeader("Referer");
            if (referer != null && !referer.trim().isEmpty()) {
                String refererOrigin = null;
                try {
                    java.net.URI refererUri = java.net.URI.create(referer.trim());
                    if (refererUri.getScheme() != null && refererUri.getHost() != null) {
                        refererOrigin = refererUri.getScheme() + "://" + refererUri.getHost()
                                + (refererUri.getPort() != -1 ? ":" + refererUri.getPort() : "");
                    }
                } catch (Exception e) {
                    throw new ForbiddenOperationException("CSRF protection: Malformed Referer header");
                }

                if (refererOrigin == null) {
                    throw new ForbiddenOperationException("CSRF protection: Malformed Referer header");
                }

                String finalOrigin = refererOrigin;
                boolean refererAllowed = allowedOrigins.stream()
                        .anyMatch(allowed -> allowed.equalsIgnoreCase(finalOrigin));
                if (!refererAllowed) {
                    throw new ForbiddenOperationException("CSRF protection: Request referer '" + referer + "' is not permitted");
                }
            } else {
                throw new ForbiddenOperationException("CSRF protection: Request missing required origin or referer header");
            }
        }

        // 2. Enforce custom anti-CSRF header for cookie-authenticated state mutations
        String csrfToken = request.getHeader("X-CSRF-Token");
        String requestedWith = request.getHeader("X-Requested-With");
        if ((csrfToken == null || csrfToken.trim().isEmpty()) &&
            (requestedWith == null || requestedWith.trim().isEmpty())) {
            throw new ForbiddenOperationException("CSRF protection: Missing required anti-CSRF header (X-CSRF-Token or X-Requested-With)");
        }
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponseDto>> login(
            @Valid @RequestBody LoginRequestDto loginRequest,
            HttpServletResponse response) {

        AuthService.AuthResult result = authService.login(loginRequest);

        // Attach secure HttpOnly refresh token cookie
        ResponseCookie cookie = cookieUtil.createRefreshTokenCookie(result.getRawRefreshToken());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());

        return ResponseEntity.ok(ApiResponse.success("Authentication successful", result.getResponseDto()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponseDto>> refresh(
            HttpServletRequest request,
            HttpServletResponse response) {

        // Enforce anti-CSRF validation for cookie-authenticated refresh
        validateCsrfProtection(request);

        // Extract refresh token exclusively from HttpOnly cookie
        String rawRefreshToken = cookieUtil.extractRefreshToken(request)
                .orElse(null);

        if (rawRefreshToken == null || rawRefreshToken.trim().isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("Refresh token cookie is missing"));
        }

        AuthService.AuthResult result = authService.refreshSession(rawRefreshToken);

        // Attach rotated HttpOnly refresh token cookie
        ResponseCookie cookie = cookieUtil.createRefreshTokenCookie(result.getRawRefreshToken());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());

        return ResponseEntity.ok(ApiResponse.success("Session refreshed successfully", result.getResponseDto()));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(
            HttpServletRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletResponse response) {

        // Enforce anti-CSRF validation for cookie-authenticated logout
        validateCsrfProtection(request);

        // Extract refresh token exclusively from HttpOnly cookie
        String rawRefreshToken = cookieUtil.extractRefreshToken(request)
                .orElse(null);

        authService.logout(rawRefreshToken, principal);

        // Invalidate and clean refresh token cookie
        ResponseCookie cleanCookie = cookieUtil.createCleanRefreshTokenCookie();
        response.addHeader(HttpHeaders.SET_COOKIE, cleanCookie.toString());

        return ResponseEntity.ok(ApiResponse.success("Logged out successfully", null));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserSummaryDto>> getCurrentUser(
            @AuthenticationPrincipal UserPrincipal principal) {

        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("Not authenticated"));
        }

        UserSummaryDto user = authService.getCurrentUser(principal.getUsername());
        return ResponseEntity.ok(ApiResponse.success("Current user profile retrieved successfully", user));
    }

    @PostMapping("/change-password")
    public ResponseEntity<ApiResponse<AuthResponseDto>> changePassword(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ChangePasswordRequestDto request,
            HttpServletResponse response) {

        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("Not authenticated"));
        }

        AuthService.AuthResult result = authService.changePassword(principal.getId(), request);

        // Attach fresh refresh token cookie
        ResponseCookie cookie = cookieUtil.createRefreshTokenCookie(result.getRawRefreshToken());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());

        return ResponseEntity.ok(ApiResponse.success("Password changed successfully", result.getResponseDto()));
    }

    @PostMapping("/bootstrap-admin")
    public ResponseEntity<ApiResponse<UserSummaryDto>> bootstrapAdmin(
            @RequestHeader(value = "X-Bootstrap-Secret", required = false) String bootstrapSecret,
            @Valid @RequestBody BootstrapAdminRequestDto request) {

        UserSummaryDto admin = adminBootstrapService.bootstrapAdmin(request, bootstrapSecret);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Super Admin account bootstrapped successfully", admin));
    }

    @PostMapping("/register-doctor")
    public ResponseEntity<ApiResponse<DoctorProfileDto>> registerDoctor(
            @Valid @RequestBody DoctorAccountRegistrationDto request) {

        DoctorProfileDto profile = doctorService.registerDoctorAccount(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Doctor account registered successfully. Awaiting administrative credential verification.", profile));
    }

    @PostMapping("/register-hospital")
    public ResponseEntity<ApiResponse<HospitalProfileDto>> registerHospital(
            @Valid @RequestBody HospitalAccountRegistrationDto request) {

        HospitalProfileDto profile = hospitalService.registerHospitalAccount(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Hospital account registered successfully. Awaiting administrative accreditation.", profile));
    }

    @PostMapping("/register-donor")
    public ResponseEntity<ApiResponse<DonorProfileDto>> registerDonor(
            @Valid @RequestBody DonorAccountRegistrationDto request) {

        DonorProfileDto profile = donorService.registerDonorAccount(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Donor account registered successfully.", profile));
    }
}
