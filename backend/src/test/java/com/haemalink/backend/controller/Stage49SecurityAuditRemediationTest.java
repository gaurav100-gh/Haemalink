package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.auth.LoginRequestDto;
import com.haemalink.backend.exception.GlobalExceptionHandler;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtAuthenticationFilter;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.security.PublicEndpointRateLimitingFilter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

import java.util.Collections;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Verification suite for Phase 4.9 Security Audit Remediation:
 * 1. C-1: Doctor privilege escalation prevention (self-verification and peer-verification blocked; Super Admin accreditation preserved).
 * 2. M-1: Sanitized HTTP 500 responses without sensitive exception information disclosure.
 * 3. L-1: Public endpoint rate limiting (IP-based brute force protection, 429 status, spoofing resistance).
 * 4. L-2: Elimination of obsolete X-Admin-Key from CORS allowed headers.
 */
@SpringBootTest
@Transactional
class Stage49SecurityAuditRemediationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private DoctorRepository doctorRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private PublicEndpointRateLimitingFilter rateLimitingFilter;

    @Autowired
    private CorsConfigurationSource corsConfigurationSource;

    @Autowired
    private GlobalExceptionHandler exceptionHandler;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        rateLimitingFilter.clearRateLimitCache();
    }

    private User createTestUser(String usernamePrefix, String roleName) {
        String unique = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName(roleName)
                .orElseGet(() -> roleRepository.saveAndFlush(new Role(roleName, "Role " + roleName)));

        User user = new User();
        user.setUsername(usernamePrefix + "_" + unique);
        user.setEmail(usernamePrefix + "_" + unique + "@example.com");
        user.setPasswordHash(passwordEncoder.encode("SecurePass123!@#"));
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(role);
        return userRepository.saveAndFlush(user);
    }

    private Doctor createTestDoctor(User linkedUser, DoctorStatus initialStatus) {
        String unique = UUID.randomUUID().toString().substring(0, 8);
        Doctor doctor = new Doctor();
        doctor.setDoctorReferenceId("DOC-" + (1000 + (int)(Math.random() * 9000)));
        doctor.setFullName("Dr. " + unique);
        doctor.setEmail(unique + "@hospital.org");
        doctor.setPhone("+9198" + (10000000 + (int)(Math.random() * 89999999)));
        doctor.setRegNumber("MCI-" + unique);
        doctor.setSpecialization("Hematology");
        doctor.setStatus(initialStatus);
        doctor.setUserId(linkedUser != null ? linkedUser.getId() : null);
        return doctorRepository.saveAndFlush(doctor);
    }

    // ========================================================
    // 1. C-1: Doctor Privilege Escalation Remediation Tests
    // ========================================================

    @Test
    @DisplayName("C-1.1: ROLE_DOCTOR cannot self-verify via POST /api/doctors/{ref}/verify (404/405)")
    void testDoctorCannotSelfVerify() throws Exception {
        User doctorUser = createTestUser("doctor_self", "ROLE_DOCTOR");
        Doctor doctor = createTestDoctor(doctorUser, DoctorStatus.PENDING);
        String doctorJwt = tokenProvider.generateAccessToken(doctorUser);

        // Obsolete legacy endpoint is completely removed from DoctorController
        mockMvc.perform(post("/api/doctors/" + doctor.getDoctorReferenceId() + "/verify")
                        .header("Authorization", "Bearer " + doctorJwt)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound());

        // Status must remain PENDING
        Doctor refreshed = doctorRepository.findById(doctor.getId()).orElseThrow();
        assertThat(refreshed.getStatus()).isEqualTo(DoctorStatus.PENDING);
    }

    @Test
    @DisplayName("C-1.2: ROLE_DOCTOR cannot verify another doctor via POST /api/doctors or /api/admin")
    void testDoctorCannotVerifyAnotherDoctor() throws Exception {
        User doctorUser1 = createTestUser("doc_attacker", "ROLE_DOCTOR");
        Doctor doctor1 = createTestDoctor(doctorUser1, DoctorStatus.PENDING);

        User doctorUser2 = createTestUser("doc_victim", "ROLE_DOCTOR");
        Doctor doctor2 = createTestDoctor(doctorUser2, DoctorStatus.PENDING);

        String attackerJwt = tokenProvider.generateAccessToken(doctorUser1);

        // Attempt on /api/doctors -> 404 (endpoint removed)
        mockMvc.perform(post("/api/doctors/" + doctor2.getDoctorReferenceId() + "/verify")
                        .header("Authorization", "Bearer " + attackerJwt)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound());

        // Attempt on administrative endpoint /api/admin/doctors/{ref}/verify -> 403 Forbidden (requires ROLE_ADMIN)
        mockMvc.perform(post("/api/admin/doctors/" + doctor2.getDoctorReferenceId() + "/verify")
                        .header("Authorization", "Bearer " + attackerJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"operatorName\":\"Attacker Doctor\",\"notes\":\"Malicious attempt\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(containsString("Access Denied: Insufficient privileges")));

        // Doctor 2 status must remain PENDING
        Doctor victim = doctorRepository.findById(doctor2.getId()).orElseThrow();
        assertThat(victim.getStatus()).isEqualTo(DoctorStatus.PENDING);
    }

    @Test
    @DisplayName("C-1.3: Super Admin can legitimately verify doctors via POST /api/admin/doctors/{ref}/verify")
    void testSuperAdminCanLegitimatelyVerifyDoctor() throws Exception {
        User adminUser = createTestUser("super_admin_audit", "ROLE_ADMIN");
        Doctor pendingDoctor = createTestDoctor(null, DoctorStatus.PENDING);

        String adminJwt = tokenProvider.generateAccessToken(adminUser);

        mockMvc.perform(post("/api/admin/doctors/" + pendingDoctor.getDoctorReferenceId() + "/verify")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"operatorName\":\"Super Admin Operator\",\"notes\":\"Official license verified\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("VERIFIED"));

        Doctor verified = doctorRepository.findById(pendingDoctor.getId()).orElseThrow();
        assertThat(verified.getStatus()).isEqualTo(DoctorStatus.VERIFIED);
        assertThat(verified.getVerifiedAt()).isNotNull();
    }

    // ========================================================
    // 2. M-1: Sanitized Exception Handling Tests
    // ========================================================

    @Test
    @DisplayName("M-1: Generic HTTP 500 handler sanitizes internal exception messages and does not leak details")
    void testSanitizedHttp500Response() {
        String sensitiveLeak = "CRITICAL SQL LEAK: SELECT password_hash FROM users WHERE username='root';";
        Exception sensitiveException = new RuntimeException(sensitiveLeak);

        ResponseEntity<ApiResponse<Object>> response = exceptionHandler.handleGeneralException(sensitiveException);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().isSuccess()).isFalse();

        // Must NOT leak sensitive internal error string
        assertThat(response.getBody().getMessage())
                .doesNotContain(sensitiveLeak)
                .doesNotContain("SELECT")
                .doesNotContain("password_hash")
                .isEqualTo("An unexpected internal error occurred. Please contact system support.");
    }

    // ========================================================
    // 3. L-1: Public Endpoint Rate Limiting Tests
    // ========================================================

    @Test
    @DisplayName("L-1.1: Public login endpoint rate limiting enforces limits and returns HTTP 429")
    void testPublicLoginRateLimitingEnforcement() throws Exception {
        int maxAttempts = rateLimitingFilter.getLoginMaxRequests(); // Default 10

        // Submitting maxAttempts requests from the same client IP
        for (int i = 0; i < maxAttempts; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"usernameOrEmail\":\"nonexistent\",\"password\":\"wrongpassword\"}"))
                    .andExpect(status().isUnauthorized()); // Valid application response (401 Bad Credentials)
        }

        // The (maxAttempts + 1)th request exceeds the limit and must return HTTP 429 Too Many Requests
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usernameOrEmail\":\"nonexistent\",\"password\":\"wrongpassword\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(containsString("Rate limit exceeded")));
    }

    @Test
    @DisplayName("L-1.2: Client-supplied X-Forwarded-For is NOT trusted by default preventing spoofing bypass")
    void testSpoofedForwardedHeaderNotTrustedByDefault() throws Exception {
        int maxAttempts = rateLimitingFilter.getLoginMaxRequests();

        // Exhaust the rate limit under the real client IP (127.0.0.1)
        for (int i = 0; i < maxAttempts; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"usernameOrEmail\":\"nonexistent\",\"password\":\"wrongpassword\"}"))
                    .andExpect(status().isUnauthorized());
        }

        // An attacker tries to bypass rate limiting by sending fake X-Forwarded-For header
        mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", "203.0.113.195")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usernameOrEmail\":\"nonexistent\",\"password\":\"wrongpassword\"}"))
                .andExpect(status().isTooManyRequests()); // Must still be blocked by real remote address!
    }

    @Test
    @DisplayName("L-1.3: Authenticated endpoints are not affected by public rate limiter")
    void testAuthenticatedEndpointsNotBlockedByRateLimiter() throws Exception {
        User donorUser = createTestUser("donor_auth_test", "ROLE_DONOR");
        String donorJwt = tokenProvider.generateAccessToken(donorUser);

        // Requests to /api/auth/me proceed normally under authentication and are not blocked by the rate limiter
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + donorJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.username").value(donorUser.getUsername()));
    }

    // ========================================================
    // 4. L-2: Obsolete CORS Headers Remediation Tests
    // ========================================================

    @Test
    @DisplayName("L-2: Obsolete X-Admin-Key and X-Admin-Operator are eliminated from CORS allowed headers")
    void testCorsAllowedHeadersExcludesAdminKey() {
        org.springframework.mock.web.MockHttpServletRequest request = new org.springframework.mock.web.MockHttpServletRequest("GET", "/api/health");
        CorsConfiguration config = corsConfigurationSource.getCorsConfiguration(request);
        assertThat(config).isNotNull();
        assertThat(config.getAllowedHeaders()).isNotNull();

        // Proves X-Admin-Key and X-Admin-Operator are strictly absent
        assertThat(config.getAllowedHeaders()).doesNotContain("X-Admin-Key");
        assertThat(config.getAllowedHeaders()).doesNotContain("X-Admin-Operator");

        // Proves required standard headers remain present
        assertThat(config.getAllowedHeaders()).contains("Authorization", "Content-Type", "X-CSRF-Token", "X-Requested-With");
    }
}
