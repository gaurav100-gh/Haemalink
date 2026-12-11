package com.haemalink.backend.controller;

import com.haemalink.backend.exception.GlobalExceptionHandler;
import com.haemalink.backend.security.CookieUtil;
import com.haemalink.backend.service.AdminBootstrapService;
import com.haemalink.backend.service.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class SecurityConfigurationRegressionTest {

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

    private HealthController healthController = new HealthController();

    private MockMvc mockMvc;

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

        mockMvc = MockMvcBuilders.standaloneSetup(authController, healthController)
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("Public endpoints like /api/health remain accessible without authentication")
    void testHealthEndpoint_PermitAll() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HaemaLink backend is running"));
    }

    @Test
    @DisplayName("Unauthenticated call to /api/auth/me returns 401 Unauthorized")
    void testAuthMe_UnauthenticatedReturns401() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Not authenticated"));
    }
}
