package com.haemalink.backend.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.haemalink.backend.dto.auth.AuthResponseDto;
import com.haemalink.backend.dto.auth.BootstrapAdminRequestDto;
import com.haemalink.backend.dto.auth.LoginRequestDto;
import com.haemalink.backend.dto.auth.UserSummaryDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.GlobalExceptionHandler;
import com.haemalink.backend.security.CookieUtil;
import com.haemalink.backend.service.AdminBootstrapService;
import com.haemalink.backend.service.AuthService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Set;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class AuthControllerWebTest {

    @Mock
    private AuthService authService;

    @Mock
    private AdminBootstrapService adminBootstrapService;

    @Mock
    private com.haemalink.backend.service.DoctorService doctorService;

    @Mock
    private com.haemalink.backend.service.HospitalService hospitalService;

    @Mock
    private com.haemalink.backend.service.DonorService donorService;

    @Spy
    private CookieUtil cookieUtil = new CookieUtil(false, "Strict", 7);

    private AuthController authController;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        authController = new AuthController(
                authService,
                adminBootstrapService,
                doctorService,
                hospitalService,
                donorService,
                cookieUtil,
                "http://localhost:5173,http://localhost:3000"
        );

        mockMvc = MockMvcBuilders.standaloneSetup(authController)
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private UserSummaryDto createSampleUserSummary() {
        UserSummaryDto user = new UserSummaryDto();
        user.setId(1L);
        user.setUsername("testuser");
        user.setEmail("user@haemalink.org");
        user.setRoles(Set.of("ROLE_ADMIN"));
        user.setPasswordChangeRequired(false);
        return user;
    }

    @Test
    @DisplayName("POST /api/auth/login returns accessToken and attaches HttpOnly Strict refresh cookie")
    void testLoginEndpoint() throws Exception {
        UserSummaryDto userSummary = createSampleUserSummary();
        AuthResponseDto responseDto = new AuthResponseDto("access.jwt.token", 900, userSummary);
        AuthService.AuthResult result = new AuthService.AuthResult(responseDto, "raw-refresh-token-123");

        when(authService.login(any(LoginRequestDto.class))).thenReturn(result);

        LoginRequestDto request = new LoginRequestDto("testuser", "password123");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(header().exists(HttpHeaders.SET_COOKIE))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("haemalink_refresh_token=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Strict")))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("access.jwt.token"))
                .andExpect(jsonPath("$.data.user.username").value("testuser"));
    }

    @Test
    @DisplayName("POST /api/auth/refresh with anti-CSRF header rotates cookie and returns new accessToken")
    void testRefreshEndpoint_WithCsrfHeader() throws Exception {
        UserSummaryDto userSummary = createSampleUserSummary();
        AuthResponseDto responseDto = new AuthResponseDto("rotated.jwt.token", 900, userSummary);
        AuthService.AuthResult result = new AuthService.AuthResult(responseDto, "new-raw-refresh-token-456");

        when(authService.refreshSession("incoming-refresh-token")).thenReturn(result);

        Cookie refreshCookie = new Cookie(CookieUtil.REFRESH_COOKIE_NAME, "incoming-refresh-token");

        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Origin", "http://localhost:5173"))
                .andExpect(status().isOk())
                .andExpect(header().exists(HttpHeaders.SET_COOKIE))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("haemalink_refresh_token=")))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("rotated.jwt.token"));
    }

    @Test
    @DisplayName("POST /api/auth/refresh rejects requests without anti-CSRF header")
    void testRefreshEndpoint_MissingCsrfHeader_Rejects() throws Exception {
        Cookie refreshCookie = new Cookie(CookieUtil.REFRESH_COOKIE_NAME, "incoming-refresh-token");

        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(containsString("CSRF protection")));
    }

    @Test
    @DisplayName("POST /api/auth/refresh rejects requests with untrusted Origin header")
    void testRefreshEndpoint_UntrustedOrigin_Rejects() throws Exception {
        Cookie refreshCookie = new Cookie(CookieUtil.REFRESH_COOKIE_NAME, "incoming-refresh-token");

        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Origin", "http://evil-attacker.com"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(containsString("Request origin 'http://evil-attacker.com' is not permitted")));
    }

    @Test
    @DisplayName("POST /api/auth/refresh rejects deceptive subdomain or path variation on allowed host")
    void testRefreshEndpoint_SubdomainOrPrefixBypass_Rejects() throws Exception {
        Cookie refreshCookie = new Cookie(CookieUtil.REFRESH_COOKIE_NAME, "incoming-refresh-token");

        // Attempt subdomain/prefix bypass like http://localhost:5173.evil.com
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Origin", "http://localhost:5173.evil.com"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        // Attempt port variation
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Origin", "http://localhost:8888"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("POST /api/auth/refresh validates Referer when Origin is absent")
    void testRefreshEndpoint_RefererValidation() throws Exception {
        Cookie refreshCookie = new Cookie(CookieUtil.REFRESH_COOKIE_NAME, "incoming-refresh-token");

        // Untrusted Referer
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Referer", "http://evil-attacker.com/some/path"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(containsString("Request referer 'http://evil-attacker.com/some/path' is not permitted")));

        // Malformed Referer
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Referer", ":::not-a-valid-uri:::"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(containsString("Malformed Referer header")));

        // Missing both Origin and Referer
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(containsString("missing required origin or referer header")));

        // Valid Referer when Origin is absent
        when(authService.refreshSession(eq("incoming-refresh-token")))
                .thenReturn(new AuthService.AuthResult(new AuthResponseDto("new-jwt", 900L, createSampleUserSummary()), "rotated-token"));

        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie)
                        .header("X-Requested-With", "XMLHttpRequest")
                        .header("Referer", "http://localhost:5173/admin/overview"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("POST /api/auth/refresh fails with 401 when cookie is missing (no request body fallback)")
    void testRefreshEndpoint_MissingCookie_Returns401() throws Exception {
        mockMvc.perform(post("/api/auth/refresh")
                        .header("Origin", "http://localhost:5173")
                        .header("X-Requested-With", "XMLHttpRequest"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Refresh token cookie is missing"));
    }

    @Test
    @DisplayName("POST /api/auth/logout with anti-CSRF header clears refresh cookie with Max-Age=0")
    void testLogoutEndpoint_WithCsrfHeader() throws Exception {
        Cookie refreshCookie = new Cookie(CookieUtil.REFRESH_COOKIE_NAME, "token-to-revoke");

        mockMvc.perform(post("/api/auth/logout")
                        .cookie(refreshCookie)
                        .header("Origin", "http://localhost:5173")
                        .header("X-CSRF-Token", "haemalink-token"))
                .andExpect(status().isOk())
                .andExpect(header().exists(HttpHeaders.SET_COOKIE))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")))
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("POST /api/auth/bootstrap-admin requires valid X-Bootstrap-Secret header")
    void testBootstrapAdminEndpoint_RequiresSecret() throws Exception {
        UserSummaryDto userSummary = createSampleUserSummary();
        userSummary.setPasswordChangeRequired(true);

        when(adminBootstrapService.bootstrapAdmin(any(BootstrapAdminRequestDto.class), eq("super-secret-key-123")))
                .thenReturn(userSummary);

        BootstrapAdminRequestDto request = new BootstrapAdminRequestDto(
                "firstadmin", "admin@haemalink.org", "InitialPassword@123", "InitialPassword@123"
        );

        mockMvc.perform(post("/api/auth/bootstrap-admin")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Bootstrap-Secret", "super-secret-key-123")
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.username").value("testuser"))
                .andExpect(jsonPath("$.data.passwordChangeRequired").value(true));
    }
}
