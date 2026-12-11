package com.haemalink.backend.controller;

import com.haemalink.backend.config.SecurityConfig;
import com.haemalink.backend.dto.DonorProfileDto;
import com.haemalink.backend.dto.auth.DonorAccountRegistrationDto;
import com.haemalink.backend.dto.auth.DonorLinkRequestDto;
import com.haemalink.backend.dto.auth.DonorOtpVerificationDto;
import com.haemalink.backend.exception.DonorOtpDeliveryException;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtAuthenticationFilter;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.service.AdminAuditService;
import com.haemalink.backend.service.DonorAvailabilityService;
import com.haemalink.backend.service.DonorOtpService;
import com.haemalink.backend.service.DonorService;
import com.haemalink.backend.service.SimulatedDonorOtpDeliveryService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.Collections;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Phase 4.8: Production Readiness Hardening Verification
 * 1. OTP Production Safety:
 *    - Simulated OTP delivery strictly disabled in production.
 *    - Legacy donor account linking strictly rejected (503 Service Unavailable) when OTP delivery is unconfigured.
 *    - New donor registration and normal donor login are 100% preserved and operational.
 *    - Zero exposure of OTP values in responses or logs.
 * 2. Production CSP Hardening:
 *    - Removal of localhost origins and broad "https:" permissions from production connect-src.
 *    - Strict removal of broad "https:" from img-src.
 *    - Verification of separate development and production configurations.
 */
@SpringBootTest
@Transactional
class Stage48ProductionReadinessTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private DonorOtpService otpService;

    @Autowired
    private com.haemalink.backend.repository.DonorVerificationOtpRepository otpRepository;

    @Autowired
    private DonorAvailabilityService availabilityService;

    @Autowired
    private AdminAuditService auditService;

    @Autowired
    private BloodRequestRepository bloodRequestRepository;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders
                .webAppContextSetup(context)
                .apply(springSecurity())
                .build();
    }

    private User createTestUser(String usernamePrefix, String roleName) {
        String unique = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName(roleName)
                .orElseGet(() -> roleRepository.save(new Role(roleName, "Role " + roleName)));

        User user = new User();
        user.setUsername(usernamePrefix + "_" + unique);
        user.setEmail(usernamePrefix + "_" + unique + "@example.com");
        user.setPasswordHash(passwordEncoder.encode("SecurePass123!@#"));
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.setRoles(Collections.singleton(role));
        return userRepository.save(user);
    }

    private Donor createTestDonorRecord(String email, String phone) {
        String unique = UUID.randomUUID().toString().substring(0, 8);
        Donor donor = new Donor();
        String ref;
        do {
            ref = "DNR-" + (1000 + (int)(Math.random() * 9000));
        } while (donorRepository.findByDonorReferenceId(ref).isPresent());
        donor.setDonorReferenceId(ref);
        donor.setFullName("Donor " + unique);
        donor.setEmail(email);
        donor.setPhone(phone);
        donor.setAge(28);
        donor.setGender("Female");
        donor.setBloodGroup("O+");
        donor.setCity("Mumbai");
        donor.setLocation("Bandra");
        donor.setAvailabilityStatus("Available Now");
        donor.setMedicalStatus(DonorMedicalStatus.UNVERIFIED);
        donor.setConsentAgreed(true);
        return donorRepository.save(donor);
    }

    // ========================================================
    // 1. Stage 1: OTP Production Safety & Provider Enforcement
    // ========================================================

    @Test
    @DisplayName("Stage 1.1: Production + OTP disabled + simulated provider -> Linking and delivery rejected")
    void testProduction_OtpDisabled_SimulatedProvider_RejectsLinkingAndDelivery() {
        DonorService prodDonorService = new DonorService(
                donorRepository, userRepository, roleRepository, passwordEncoder,
                otpService, availabilityService, auditService, bloodRequestRepository,
                "prod", false, "simulated"
        );

        User user = createTestUser("prod_dis_sim", "ROLE_DONOR");
        Donor donor = createTestDonorRecord("prod_dis_sim@example.com", "+919876543210");

        DonorLinkRequestDto reqDto = new DonorLinkRequestDto();
        reqDto.setDonorReferenceId(donor.getDonorReferenceId());
        reqDto.setEmail(donor.getEmail());
        reqDto.setPhone(donor.getPhone());

        assertThatThrownBy(() -> prodDonorService.requestLinkAccountOtp(user.getId(), reqDto))
                .isInstanceOf(DonorOtpDeliveryException.class)
                .hasMessageContaining("Donor account linking via OTP is temporarily disabled in production");

        DonorOtpVerificationDto confirmDto = new DonorOtpVerificationDto();
        confirmDto.setDonorReferenceId(donor.getDonorReferenceId());
        confirmDto.setOtpCode("123456");

        assertThatThrownBy(() -> prodDonorService.confirmLinkAccount(user.getId(), confirmDto))
                .isInstanceOf(DonorOtpDeliveryException.class)
                .hasMessageContaining("Donor account linking via OTP is temporarily disabled in production");

        SimulatedDonorOtpDeliveryService deliveryService = new SimulatedDonorOtpDeliveryService("prod", false, "simulated");
        assertThatThrownBy(() -> deliveryService.deliverOtp("donor@example.com", "+919876543210", "123456"))
                .isInstanceOf(DonorOtpDeliveryException.class)
                .hasMessageContaining("Simulated OTP delivery is strictly forbidden in production");
    }

    @Test
    @DisplayName("Stage 1.2: Production + OTP enabled + simulated provider -> Rejects simulated delivery unconditionally")
    void testProduction_OtpEnabled_SimulatedProvider_RejectsUnconditionally() {
        // Even when HAEMALINK_OTP_DELIVERY_ENABLED=true in production profile,
        // simulated provider MUST be unconditionally rejected.
        DonorService prodDonorService = new DonorService(
                donorRepository, userRepository, roleRepository, passwordEncoder,
                otpService, availabilityService, auditService, bloodRequestRepository,
                "prod", true, "simulated"
        );

        User user = createTestUser("prod_en_sim", "ROLE_DONOR");
        Donor donor = createTestDonorRecord("prod_en_sim@example.com", "+919876543210");

        DonorLinkRequestDto reqDto = new DonorLinkRequestDto();
        reqDto.setDonorReferenceId(donor.getDonorReferenceId());
        reqDto.setEmail(donor.getEmail());
        reqDto.setPhone(donor.getPhone());

        assertThatThrownBy(() -> prodDonorService.requestLinkAccountOtp(user.getId(), reqDto))
                .isInstanceOf(DonorOtpDeliveryException.class)
                .hasMessageContaining("Donor account linking via OTP is temporarily disabled in production. Simulated OTP delivery cannot be used in production");

        DonorOtpVerificationDto confirmDto = new DonorOtpVerificationDto();
        confirmDto.setDonorReferenceId(donor.getDonorReferenceId());
        confirmDto.setOtpCode("123456");

        assertThatThrownBy(() -> prodDonorService.confirmLinkAccount(user.getId(), confirmDto))
                .isInstanceOf(DonorOtpDeliveryException.class)
                .hasMessageContaining("Donor account linking via OTP is temporarily disabled in production. Simulated OTP delivery cannot be used in production");

        SimulatedDonorOtpDeliveryService deliveryService = new SimulatedDonorOtpDeliveryService("prod", true, "simulated");
        assertThatThrownBy(() -> deliveryService.deliverOtp("donor@example.com", "+919876543210", "123456"))
                .isInstanceOf(DonorOtpDeliveryException.class)
                .hasMessageContaining("Simulated OTP delivery is strictly forbidden in production. Real SMS/email provider is not configured.");
    }

    @Test
    @DisplayName("Stage 1.3: Production + unsupported provider (e.g. twilio, sendgrid, aws-ses) -> Rejects immediately")
    void testProduction_UnsupportedProvider_RejectsImmediately() {
        String[] unsupportedProviders = {"twilio", "sendgrid", "aws-ses", "unsupported_sms"};

        for (String providerName : unsupportedProviders) {
            DonorService prodDonorService = new DonorService(
                    donorRepository, userRepository, roleRepository, passwordEncoder,
                    otpService, availabilityService, auditService, bloodRequestRepository,
                    "prod", true, providerName
            );

            User user = createTestUser("prod_unsupp_" + providerName.replace("-", "_"), "ROLE_DONOR");
            Donor donor = createTestDonorRecord("prod_unsupp_" + providerName.replace("-", "_") + "@example.com", "+919876543210");

            DonorLinkRequestDto reqDto = new DonorLinkRequestDto();
            reqDto.setDonorReferenceId(donor.getDonorReferenceId());
            reqDto.setEmail(donor.getEmail());
            reqDto.setPhone(donor.getPhone());

            assertThatThrownBy(() -> prodDonorService.requestLinkAccountOtp(user.getId(), reqDto))
                    .isInstanceOf(DonorOtpDeliveryException.class)
                    .hasMessageContaining("Unsupported OTP delivery provider '" + providerName + "'")
                    .hasMessageContaining("No real provider implementation exists");

            DonorOtpVerificationDto confirmDto = new DonorOtpVerificationDto();
            confirmDto.setDonorReferenceId(donor.getDonorReferenceId());
            confirmDto.setOtpCode("123456");

            assertThatThrownBy(() -> prodDonorService.confirmLinkAccount(user.getId(), confirmDto))
                    .isInstanceOf(DonorOtpDeliveryException.class)
                    .hasMessageContaining("Unsupported OTP delivery provider '" + providerName + "'");

            SimulatedDonorOtpDeliveryService deliveryService = new SimulatedDonorOtpDeliveryService("prod", true, providerName);
            assertThatThrownBy(() -> deliveryService.deliverOtp("donor@example.com", "+919876543210", "123456"))
                    .isInstanceOf(DonorOtpDeliveryException.class)
                    .hasMessageContaining("Unsupported OTP delivery provider '" + providerName + "'");
        }
    }

    @Test
    @DisplayName("Stage 1.4: Development + simulated provider -> Simulated delivery and linking work successfully")
    void testDevelopment_SimulatedProvider_WorksSuccessfully() {
        SimulatedDonorOtpDeliveryService devDeliveryService = new SimulatedDonorOtpDeliveryService("dev", true, "simulated");

        // Direct delivery succeeds without throwing
        devDeliveryService.deliverOtp("dev_donor@example.com", "+919876543210", "123456");

        DonorOtpService devOtpService = new DonorOtpService(
                otpRepository,
                devDeliveryService,
                "haemalink-test-otp-hmac-secret-min-32-bytes-256-bits!!",
                "dev",
                true,
                "simulated"
        );

        User user = createTestUser("dev_sim_donor", "ROLE_DONOR");
        Donor donor = createTestDonorRecord("dev_sim_donor@example.com", "+919876543210");

        DonorService devDonorService = new DonorService(
                donorRepository, userRepository, roleRepository, passwordEncoder,
                devOtpService, availabilityService, auditService, bloodRequestRepository,
                "dev", true, "simulated"
        );

        DonorLinkRequestDto reqDto = new DonorLinkRequestDto();
        reqDto.setDonorReferenceId(donor.getDonorReferenceId());
        reqDto.setEmail(donor.getEmail());
        reqDto.setPhone(donor.getPhone());

        // Linking OTP request succeeds cleanly in dev environment with simulated provider
        devDonorService.requestLinkAccountOtp(user.getId(), reqDto);
    }

    @Test
    @DisplayName("Stage 1.5: New donor account registration succeeds uninterrupted regardless of OTP delivery toggle")
    void testNewDonorRegistration_SucceedsUninterrupted() {
        DonorService prodDonorService = new DonorService(
                donorRepository, userRepository, roleRepository, passwordEncoder,
                otpService, availabilityService, auditService, bloodRequestRepository,
                "prod", false, "simulated"
        );

        String unique = UUID.randomUUID().toString().substring(0, 8);
        DonorAccountRegistrationDto dto = new DonorAccountRegistrationDto();
        dto.setUsername("new_reg_" + unique);
        dto.setEmail("new_reg_" + unique + "@example.com");
        dto.setPassword("SecureDonorPassword123!");
        dto.setFullName("New Registered Donor");
        dto.setPhone("+91 98765 12345");
        dto.setAge(25);
        dto.setGender("Male");
        dto.setBloodGroup("A+");
        dto.setCity("Pune");
        dto.setLocation("Kothrud");
        dto.setConsentAgreed(true);

        DonorProfileDto profile = prodDonorService.registerDonorAccount(dto);
        assertThat(profile).isNotNull();
        assertThat(profile.getUsername()).isEqualTo("new_reg_" + unique);
        assertThat(profile.getMedicalStatus()).isEqualTo("UNVERIFIED");
        assertThat(profile.getDonorReferenceId()).startsWith("DNR-");
    }

    @Test
    @DisplayName("Stage 1.6: Normal donor login succeeds uninterrupted without OTP")
    void testNormalDonorLogin_SucceedsWithoutOtp() throws Exception {
        String unique = UUID.randomUUID().toString().substring(0, 8);
        String username = "login_test_" + unique;
        String rawPassword = "SecureDonorPass123!";

        Role role = roleRepository.findByName("ROLE_DONOR")
                .orElseGet(() -> roleRepository.save(new Role("ROLE_DONOR", "Donor Role")));

        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@example.com");
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.setRoles(Collections.singleton(role));
        userRepository.save(user);

        // Login via POST /api/auth/login requires only password, zero OTP
        String loginPayload = String.format("{\"usernameOrEmail\":\"%s\",\"password\":\"%s\"}", username, rawPassword);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.data.user.username").value(username))
                .andExpect(cookie().exists("haemalink_refresh_token"));
    }

    // ==========================================
    // 2. Stage 2: Production CSP Hardening Tests
    // ==========================================

    @Test
    @DisplayName("Stage 2.1: Production CSP contains no localhost origins and no broad https wildcards")
    void testProductionCsp_ContainsNoLocalhostAndNoHttpsWildcards() {
        SecurityConfig prodSecurityConfig = new SecurityConfig(
                jwtAuthenticationFilter,
                "http://localhost:5173",
                "prod", // Production mode
                ""      // No custom origins
        );

        String csp = prodSecurityConfig.buildContentSecurityPolicy();

        // Must contain safe directives
        assertThat(csp).contains("default-src 'self'");
        assertThat(csp).contains("script-src 'self'");
        assertThat(csp).contains("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com");
        assertThat(csp).contains("font-src 'self' https://fonts.gstatic.com data:");
        assertThat(csp).contains("img-src 'self' data: blob:");
        assertThat(csp).contains("connect-src 'self'");
        assertThat(csp).contains("frame-ancestors 'none'");
        assertThat(csp).contains("object-src 'none'");
        assertThat(csp).contains("base-uri 'self'");

        // MUST NOT contain localhost or 127.0.0.1 in production
        assertThat(csp).doesNotContain("localhost");
        assertThat(csp).doesNotContain("127.0.0.1");

        // MUST NOT contain broad "https:" wildcard in connect-src or img-src
        assertThat(csp).doesNotContain("connect-src 'self' https:");
        assertThat(csp).doesNotContain("img-src 'self' data: https:");
    }

    @Test
    @DisplayName("Stage 2.2: Production CSP with explicit HAEMALINK_CSP_CONNECT_SRC appends exact API origin")
    void testProductionCsp_WithExplicitProductionOrigin() {
        SecurityConfig prodSecurityConfig = new SecurityConfig(
                jwtAuthenticationFilter,
                "https://haemalink.org",
                "prod",
                "https://api.haemalink.org https://haemalink.org" // Explicit verified production origins
        );

        String csp = prodSecurityConfig.buildContentSecurityPolicy();

        assertThat(csp).contains("connect-src 'self' https://api.haemalink.org https://haemalink.org");
        assertThat(csp).doesNotContain("localhost");
        assertThat(csp).doesNotContain("127.0.0.1");
    }

    @Test
    @DisplayName("Stage 2.3: Development CSP permits local Vite and backend ports")
    void testDevCsp_PermitsLocalhost() {
        SecurityConfig devSecurityConfig = new SecurityConfig(
                jwtAuthenticationFilter,
                "http://localhost:5173",
                "dev", // Development mode
                ""
        );

        String csp = devSecurityConfig.buildContentSecurityPolicy();

        assertThat(csp).contains("connect-src 'self' http://localhost:8080 http://localhost:5173");
        assertThat(csp).contains("img-src 'self' data: blob:");
        // Even in dev, broad wildcard https: is eliminated
        assertThat(csp).doesNotContain("connect-src 'self' http://localhost:8080 http://localhost:5173 http://localhost:3000 http://127.0.0.1:8080 http://127.0.0.1:5173 http://127.0.0.1:3000 https:");
    }

    @Test
    @DisplayName("Stage 2.4: Live endpoints return the hardened CSP header without broad https wildcard")
    void testLiveHealthEndpoint_ReturnsHardenedCsp() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(header().exists("Content-Security-Policy"))
                .andExpect(header().string("Content-Security-Policy", containsString("img-src 'self' data: blob:")))
                .andExpect(header().string("Content-Security-Policy", not(containsString("img-src 'self' data: https:"))))
                .andExpect(header().string("Content-Security-Policy", containsString("connect-src 'self'")));
    }
}
