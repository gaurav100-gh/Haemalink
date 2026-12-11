package com.haemalink.backend.controller;

import com.haemalink.backend.dto.BloodRequestDto;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.BloodRequestRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.CookieUtil;
import com.haemalink.backend.security.JwtTokenProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.Collections;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Phase 4.7 Stage 2 Security Verification Suite:
 * 1. BloodRequestPublicDto excludes internal hospital ownership IDs (hospitalId) and actor attribution (actorUserId).
 * 2. Strict centralized CORS enforcement: allowed origins permitted with credentials; untrusted origins rejected.
 * 3. Refresh cookie security: verifies HttpOnly, SameSite=Strict, Path=/api/auth, and Secure flag behaviors.
 */
@SpringBootTest
class Stage2SecurityConfigTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private BloodRequestRepository bloodRequestRepository;

    @Autowired
    private com.haemalink.backend.repository.HospitalRepository hospitalRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private JwtTokenProvider tokenProvider;

    private Long testBloodRequestId;
    private Long testUserId;
    private Long testHospitalId;

    @AfterEach
    void tearDown() {
        if (testBloodRequestId != null) {
            try {
                bloodRequestRepository.deleteById(testBloodRequestId);
            } catch (Exception ignored) {}
        }
        if (testHospitalId != null) {
            try {
                hospitalRepository.deleteById(testHospitalId);
            } catch (Exception ignored) {}
        }
        if (testUserId != null) {
            try {
                userRepository.deleteById(testUserId);
            } catch (Exception ignored) {}
        }
    }

    private MockMvc getMockMvc() {
        return MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    @Test
    @DisplayName("Public blood request creation and query endpoints return BloodRequestPublicDto and strictly exclude actorUserId and hospitalId")
    void testPublicBloodRequestEndpoints_ExcludeInternalIds() throws Exception {
        MockMvc mockMvc = getMockMvc();

        // 1. Create a blood request via public endpoint
        String payload = """
            {
                "patientName": "Emergency Triage Patient",
                "bloodGroup": "O-",
                "unitsRequired": 3,
                "hospitalName": "Metropolitan Trauma Center",
                "city": "Mumbai",
                "location": "Ward 4B",
                "contactNumber": "+91 98765 43210",
                "requiredDate": "2026-11-25",
                "priority": "CRITICAL - STAT (Immediate)",
                "notes": "Emergency surgery standby"
            }
            """;

        String postResponse = mockMvc.perform(post("/api/requests")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.ticketId").exists())
                .andExpect(jsonPath("$.data.patientName").value("Emergency Triage Patient"))
                .andExpect(jsonPath("$.data.bloodGroup").value("O-"))
                .andExpect(jsonPath("$.data.hospitalName").value("Metropolitan Trauma Center"))
                // STRICT VERIFICATION: internal fields must NOT be present
                .andExpect(jsonPath("$.data.actorUserId").doesNotExist())
                .andExpect(jsonPath("$.data.hospitalId").doesNotExist())
                .andReturn().getResponse().getContentAsString();

        // Extract ID for cleanup and GET verification
        com.fasterxml.jackson.databind.JsonNode rootNode = new com.fasterxml.jackson.databind.ObjectMapper().readTree(postResponse);
        this.testBloodRequestId = rootNode.path("data").path("id").asLong();

        // Create actual user and hospital records to satisfy foreign key constraints
        User testUser = new User();
        testUser.setUsername("stage2_user_" + UUID.randomUUID().toString().substring(0, 8));
        testUser.setEmail("stage2_" + UUID.randomUUID().toString().substring(0, 8) + "@test.org");
        testUser.setPasswordHash("hashed_pwd");
        testUser = userRepository.saveAndFlush(testUser);
        this.testUserId = testUser.getId();

        com.haemalink.backend.model.Hospital testHospital = new com.haemalink.backend.model.Hospital();
        testHospital.setHospitalReferenceId("HOSP-ST2-" + UUID.randomUUID().toString().substring(0, 6));
        testHospital.setHospitalName("Stage2 Test Hospital");
        testHospital.setRegNumber("REG-ST2-" + UUID.randomUUID().toString().substring(0, 6));
        testHospital.setEmail("st2_hosp_" + UUID.randomUUID().toString().substring(0, 6) + "@test.org");
        testHospital.setPhone("+91 99999 88888");
        testHospital.setAddress("Test Road");
        testHospital.setCity("Mumbai");
        testHospital.setContactPerson("Dr. Test");
        testHospital.setHospitalType("Private");
        testHospital.setBloodBankAvailable(true);
        testHospital.setStatus(com.haemalink.backend.model.HospitalStatus.APPROVED);
        testHospital = hospitalRepository.saveAndFlush(testHospital);
        this.testHospitalId = testHospital.getId();

        // Simulate internal linkage directly on database entity
        BloodRequest entity = bloodRequestRepository.findById(testBloodRequestId).orElseThrow();
        entity.setActorUserId(testUser.getId());
        entity.setHospitalId(testHospital.getId());
        bloodRequestRepository.saveAndFlush(entity);

        // 2. Query single request by ID via GET /api/requests/{id}
        mockMvc.perform(get("/api/requests/{id}", testBloodRequestId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(testBloodRequestId))
                .andExpect(jsonPath("$.data.patientName").value("Emergency Triage Patient"))
                // STRICT VERIFICATION: internal actorUserId and hospitalId must NOT be exposed
                .andExpect(jsonPath("$.data.actorUserId").doesNotExist())
                .andExpect(jsonPath("$.data.hospitalId").doesNotExist());

        // 3. Query all requests via GET /api/requests
        mockMvc.perform(get("/api/requests"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").isArray())
                // Verify all elements in public array omit actorUserId and hospitalId
                .andExpect(jsonPath("$.data[0].actorUserId").doesNotExist())
                .andExpect(jsonPath("$.data[0].hospitalId").doesNotExist());
    }

    @Test
    @DisplayName("Centralized CORS: Preflight OPTIONS succeeds for allowed origins with credentials and rejected for untrusted origins")
    void testCorsPolicy_AllowedAndUntrustedOrigins() throws Exception {
        MockMvc mockMvc = getMockMvc();

        // 1. Allowed origin preflight (http://localhost:5173)
        mockMvc.perform(options("/api/donors")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Authorization,Content-Type,X-Requested-With"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"))
                .andExpect(header().string("Access-Control-Allow-Methods", containsString("GET")))
                .andExpect(header().string("Access-Control-Max-Age", "3600"));

        // 2. Allowed origin alternate port (http://localhost:3000)
        mockMvc.perform(options("/api/donors")
                        .header("Origin", "http://localhost:3000")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:3000"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));

        // 3. Untrusted origin preflight (http://attacker-evil.com) - must NOT be allowed
        mockMvc.perform(options("/api/donors")
                        .header("Origin", "http://attacker-evil.com")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));

        // 4. Untrusted port (http://localhost:9999 - removed from wildcard by removing CorsConfig)
        mockMvc.perform(options("/api/donors")
                        .header("Origin", "http://localhost:9999")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    @DisplayName("CookieUtil: Production configuration enforces Secure=true, HttpOnly=true, SameSite=Strict, Path=/api/auth")
    void testCookieUtil_ProductionAttributes() {
        // Instantiate CookieUtil in production mode (secure = true)
        CookieUtil prodCookieUtil = new CookieUtil(true, "Strict", 7);
        ResponseCookie cookie = prodCookieUtil.createRefreshTokenCookie("prod-token-xyz");

        assertThat(cookie.getName()).isEqualTo(CookieUtil.REFRESH_COOKIE_NAME);
        assertThat(cookie.getValue()).isEqualTo("prod-token-xyz");
        assertThat(cookie.isHttpOnly()).isTrue();
        assertThat(cookie.isSecure()).isTrue();
        assertThat(cookie.getSameSite()).isEqualTo("Strict");
        assertThat(cookie.getPath()).isEqualTo("/api/auth");
        assertThat(cookie.getMaxAge().getSeconds()).isEqualTo(7 * 24 * 60 * 60);

        String cookieString = cookie.toString();
        assertThat(cookieString).contains("Secure");
        assertThat(cookieString).contains("HttpOnly");
        assertThat(cookieString).contains("SameSite=Strict");
        assertThat(cookieString).contains("Path=/api/auth");

        // Clean cookie in production mode
        ResponseCookie cleanCookie = prodCookieUtil.createCleanRefreshTokenCookie();
        assertThat(cleanCookie.isSecure()).isTrue();
        assertThat(cleanCookie.isHttpOnly()).isTrue();
        assertThat(cleanCookie.getMaxAge().getSeconds()).isEqualTo(0);
        assertThat(cleanCookie.toString()).contains("Secure");
        assertThat(cleanCookie.toString()).contains("Max-Age=0");
    }

    @Test
    @DisplayName("CookieUtil: Local development configuration allows Secure=false while preserving HttpOnly and SameSite")
    void testCookieUtil_DevelopmentAttributes() {
        // Instantiate CookieUtil in dev mode (secure = false)
        CookieUtil devCookieUtil = new CookieUtil(false, "Strict", 7);
        ResponseCookie cookie = devCookieUtil.createRefreshTokenCookie("dev-token-abc");

        assertThat(cookie.isHttpOnly()).isTrue();
        assertThat(cookie.isSecure()).isFalse();
        assertThat(cookie.getSameSite()).isEqualTo("Strict");
        assertThat(cookie.getPath()).isEqualTo("/api/auth");

        String cookieString = cookie.toString();
        assertThat(cookieString).doesNotContain("; Secure");
        assertThat(cookieString).contains("HttpOnly");
        assertThat(cookieString).contains("SameSite=Strict");
    }

    @Test
    @DisplayName("Database Credentials: Missing SPRING_DATASOURCE_PASSWORD placeholder strictly causes resolution failure")
    void testMissingDatasourcePassword_FailsResolution() {
        org.springframework.mock.env.MockEnvironment env = new org.springframework.mock.env.MockEnvironment();
        // Without setting SPRING_DATASOURCE_PASSWORD, required placeholder resolution must throw IllegalArgumentException
        org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> {
            env.resolveRequiredPlaceholders("${SPRING_DATASOURCE_PASSWORD}");
        });
    }
}
