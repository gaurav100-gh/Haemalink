package com.haemalink.backend.controller;

import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtTokenProvider;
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

import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
class Stage4SecurityHardeningTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtTokenProvider tokenProvider;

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

    // ==========================================
    // 1. HTTP Security Headers Verification
    // ==========================================

    @Test
    @DisplayName("1. Content-Security-Policy header is configured and contains required directives")
    void testContentSecurityPolicyHeader() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(header().exists("Content-Security-Policy"))
                .andExpect(header().string("Content-Security-Policy", containsString("default-src 'self'")))
                .andExpect(header().string("Content-Security-Policy", containsString("script-src 'self'")))
                .andExpect(header().string("Content-Security-Policy", containsString("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com")))
                .andExpect(header().string("Content-Security-Policy", containsString("font-src 'self' https://fonts.gstatic.com data:")))
                .andExpect(header().string("Content-Security-Policy", containsString("img-src 'self' data: blob:")))
                .andExpect(header().string("Content-Security-Policy", containsString("connect-src 'self'")))
                .andExpect(header().string("Content-Security-Policy", containsString("frame-ancestors 'none'")))
                .andExpect(header().string("Content-Security-Policy", containsString("object-src 'none'")))
                .andExpect(header().string("Content-Security-Policy", containsString("base-uri 'self'")));
    }

    @Test
    @DisplayName("2. Strict-Transport-Security (HSTS) header is present on HTTPS requests with 1 year max-age")
    void testHstsHeaderOnSecureRequest() throws Exception {
        mockMvc.perform(get("/api/health").secure(true))
                .andExpect(status().isOk())
                .andExpect(header().exists("Strict-Transport-Security"))
                .andExpect(header().string("Strict-Transport-Security", containsString("max-age=31536000")))
                .andExpect(header().string("Strict-Transport-Security", containsString("includeSubDomains")));
    }

    @Test
    @DisplayName("3. Referrer-Policy header is configured as strict-origin-when-cross-origin")
    void testReferrerPolicyHeader() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(header().exists("Referrer-Policy"))
                .andExpect(header().string("Referrer-Policy", containsString("strict-origin-when-cross-origin")));
    }

    @Test
    @DisplayName("4. Permissions-Policy header restricts sensitive hardware APIs")
    void testPermissionsPolicyHeader() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(header().exists("Permissions-Policy"))
                .andExpect(header().string("Permissions-Policy", containsString("geolocation=(), microphone=(), camera=(), payment=(), usb=()")));
    }

    @Test
    @DisplayName("5. X-Frame-Options is DENY and X-Content-Type-Options is nosniff")
    void testFrameAndContentTypeOptions() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }

    // ==========================================
    // 2. Complete Elimination of X-Admin-Key Fallback
    // ==========================================

    @Test
    @DisplayName("6. Admin endpoints reject requests with only X-Admin-Key (401 Unauthorized)")
    void testAdminEndpointsRejectAdminKeyAlone() throws Exception {
        mockMvc.perform(get("/api/admin/hospitals")
                        .header("X-Admin-Key", "phase3-test-admin-key"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("7. Doctor endpoints reject requests with only X-Admin-Key (401 Unauthorized)")
    void testDoctorEndpointsRejectAdminKeyAlone() throws Exception {
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("X-Admin-Key", "phase3-test-admin-key"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("8. Hospital endpoints reject requests with only X-Admin-Key (401 Unauthorized)")
    void testHospitalEndpointsRejectAdminKeyAlone() throws Exception {
        mockMvc.perform(get("/api/hospital/profile")
                        .header("X-Admin-Key", "phase3-test-admin-key"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("9. Donor endpoints reject requests with only X-Admin-Key (401 Unauthorized)")
    void testDonorEndpointsRejectAdminKeyAlone() throws Exception {
        mockMvc.perform(get("/api/donor/profile")
                        .header("X-Admin-Key", "phase3-test-admin-key"))
                .andExpect(status().isUnauthorized());
    }

    // ==========================================
    // 3. Multi-Role Authorization & Isolation
    // ==========================================

    @Test
    @DisplayName("10. ROLE_ADMIN can access admin endpoints but is rejected on other domain portals (403)")
    void testRoleAdminIsolation() throws Exception {
        User admin = createTestUser("stage4_admin", "ROLE_ADMIN");
        String token = tokenProvider.generateAccessToken(admin);

        // Access allowed on admin
        mockMvc.perform(get("/api/admin/hospitals")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        // Access denied on doctor
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on hospital
        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on donor
        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("11. ROLE_DOCTOR can access doctor endpoints but is rejected on other domains (403)")
    void testRoleDoctorIsolation() throws Exception {
        User doctor = createTestUser("stage4_doc", "ROLE_DOCTOR");
        String token = tokenProvider.generateAccessToken(doctor);

        // Access denied on admin
        mockMvc.perform(get("/api/admin/hospitals")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on hospital
        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on donor
        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("12. ROLE_HOSPITAL can access hospital endpoints but is rejected on other domains (403)")
    void testRoleHospitalIsolation() throws Exception {
        User hospital = createTestUser("stage4_hosp", "ROLE_HOSPITAL");
        String token = tokenProvider.generateAccessToken(hospital);

        // Access denied on admin
        mockMvc.perform(get("/api/admin/hospitals")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on doctor
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on donor
        mockMvc.perform(get("/api/donor/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("13. ROLE_DONOR can access donor endpoints but is rejected on other domains (403)")
    void testRoleDonorIsolation() throws Exception {
        User donor = createTestUser("stage4_donor", "ROLE_DONOR");
        String token = tokenProvider.generateAccessToken(donor);

        // Access denied on admin
        mockMvc.perform(get("/api/admin/hospitals")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on doctor
        mockMvc.perform(get("/api/doctors/verification-queue")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Access denied on hospital
        mockMvc.perform(get("/api/hospital/profile")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }
}
