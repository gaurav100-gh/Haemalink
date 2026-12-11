package com.haemalink.backend.controller;

import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.AdminAuditService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Security verification suite for Phase 4.2 Hardening:
 * 1. Proves X-Admin-Key alone CANNOT access /api/admin/** (returns 401).
 * 2. Proves valid ROLE_ADMIN JWT can access admin endpoints.
 * 3. Proves non-admin JWTs receive 403 Forbidden on admin endpoints.
 * 4. Proves missing and invalid JWTs receive 401 Unauthorized.
 * 5. Proves the existing doctor bridge still works with X-Admin-Key on /api/doctors/**.
 * 6. Proves audit records store the authenticated administrator's actual actor_user_id in the database.
 */
@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class AdminSecurityTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private AdminAuditService auditService;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    private User createTestUser(String usernamePrefix, String roleName) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName(roleName)
                .orElseGet(() -> roleRepository.save(new Role(roleName, roleName)));

        User user = new User();
        user.setUsername(usernamePrefix + "_" + suffix);
        user.setEmail(usernamePrefix + "." + suffix + "@haemalink-test.org");
        user.setPasswordHash("hashed_pwd_for_test");
        user.setFullName("Test " + roleName);
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.addRole(role);
        return userRepository.save(user);
    }

    @Test
    void testAdminEndpointsRejectWithoutJwt() throws Exception {
        mockMvc.perform(get("/api/admin/dashboard/stats"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/hospitals"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/doctors"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/donors"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/requests"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/audit-logs"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/settings"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void testAdminEndpointsRejectWithAdminKeyAlone() throws Exception {
        // Proves that a valid X-Admin-Key alone CANNOT access /api/admin/**
        mockMvc.perform(get("/api/admin/dashboard/stats").header(HEADER, ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/hospitals").header(HEADER, ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void testAdminEndpointsRejectWithInvalidJwt() throws Exception {
        mockMvc.perform(get("/api/admin/dashboard/stats").header("Authorization", "Bearer invalid-tampered-token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void testAdminEndpointsAllowWithRoleAdminJwt() throws Exception {
        User admin = createTestUser("admin_sec", "ROLE_ADMIN");
        String jwt = tokenProvider.generateAccessToken(admin);

        mockMvc.perform(get("/api/admin/dashboard/stats").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        mockMvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void testAdminEndpointsRejectNonAdminUser() throws Exception {
        User donorUser = createTestUser("donor_sec", "ROLE_DONOR");
        String jwt = tokenProvider.generateAccessToken(donorUser);

        mockMvc.perform(get("/api/admin/dashboard/stats").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/admin/hospitals").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void testDoctorBridgeRetiredInPhase4_3() throws Exception {
        // Without JWT -> 401 Unauthorized
        mockMvc.perform(get("/api/doctors/verification-queue"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        // With X-Admin-Key alone -> 401 Unauthorized (shared admin key retired from /api/doctors/** in Phase 4.3)
        mockMvc.perform(get("/api/doctors/verification-queue").header(HEADER, ADMIN_KEY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void testAuditLogRecordsActorUserIdMatchingAuthenticatedPrincipal() {
        User admin = createTestUser("audit_admin", "ROLE_ADMIN");
        UserPrincipal principal = UserPrincipal.create(admin);

        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
        SecurityContextHolder.getContext().setAuthentication(authentication);

        try {
            // Attempt with client-supplied spoofed operator name to verify it is rejected/ignored
            AdminAuditLog log = auditService.recordAction(
                    "SECURITY_VERIFICATION_TEST",
                    "SECURITY",
                    "SEC-" + admin.getId(),
                    "Spoofed Client Operator",
                    "Verifying actor_user_id audit column persistence"
            );

            assertThat(log).isNotNull();
            assertThat(log.getId()).isNotNull();
            assertThat(log.getActorUserId()).isEqualTo(admin.getId());
            assertThat(log.getOperatorName()).contains(admin.getUsername());
            assertThat(log.getOperatorName()).doesNotContain("Spoofed Client Operator");

            // Verify database row directly
            AdminAuditLog fetched = auditLogRepository.findById(log.getId()).orElseThrow();
            assertThat(fetched.getActorUserId()).isEqualTo(admin.getId());
            assertThat(fetched.getOperatorName()).contains(admin.getUsername());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
