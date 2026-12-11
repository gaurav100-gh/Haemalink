package com.haemalink.backend.hitl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.haemalink.backend.dto.hitl.HitlTicketCancelRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketCreateRequestDto;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.JwtTokenProvider;
import com.haemalink.backend.security.UserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
public class HitlTicketWebSecurityIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private MockMvc mockMvc;

    private String hospitalToken;
    private String donorToken;
    private String adminToken;
    private User hospitalUser;
    private User otherHospitalUser;
    private User donorUser;
    private User adminUser;
    private String otherHospitalToken;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        hospitalUser = createTestUser("hosp_web_test", "ROLE_HOSPITAL");
        hospitalToken = tokenProvider.generateAccessToken(UserPrincipal.create(hospitalUser));

        otherHospitalUser = createTestUser("other_hosp_web", "ROLE_HOSPITAL");
        otherHospitalToken = tokenProvider.generateAccessToken(UserPrincipal.create(otherHospitalUser));

        donorUser = createTestUser("donor_web_test", "ROLE_DONOR");
        donorToken = tokenProvider.generateAccessToken(UserPrincipal.create(donorUser));

        adminUser = createTestUser("admin_web_test", "ROLE_ADMIN");
        adminToken = tokenProvider.generateAccessToken(UserPrincipal.create(adminUser));
    }

    @org.junit.jupiter.api.AfterEach
    void tearDown() {
        cleanUser(hospitalUser);
        cleanUser(otherHospitalUser);
        cleanUser(donorUser);
        cleanUser(adminUser);
    }

    private void cleanUser(User user) {
        if (user == null || user.getId() == null) {
            return;
        }
        try {
            jdbcTemplate.update("UPDATE hitl_tickets SET actor_user_id = NULL WHERE actor_user_id = ?", user.getId());
            jdbcTemplate.update("UPDATE idempotent_requests SET actor_user_id = NULL WHERE actor_user_id = ?", user.getId());
            jdbcTemplate.update("DELETE FROM user_roles WHERE user_id = ?", user.getId());
            jdbcTemplate.update("DELETE FROM users WHERE id = ?", user.getId());
        } catch (Exception ignored) {
        }
    }

    private User createTestUser(String usernamePrefix, String roleName) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName(roleName)
                .orElseGet(() -> roleRepository.save(new Role(roleName, roleName)));

        User user = new User();
        user.setUsername(usernamePrefix + "_" + suffix);
        user.setEmail(usernamePrefix + "." + suffix + "@haemalink-test.org");
        user.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
        user.setFullName("Test " + roleName);
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.getRoles().add(role);
        return userRepository.save(user);
    }

    @Test
    @DisplayName("Unauthenticated access to /api/hitl/tickets returns 401 Unauthorized")
    void testUnauthenticatedAccessReturns401() throws Exception {
        mockMvc.perform(post("/api/hitl/tickets")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toolName\":\"test\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(get("/api/hitl/tickets/TKT-1234"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Hospital user can create a ticket with required_role ROLE_HOSPITAL")
    void testHospitalUserCanCreateTicket() throws Exception {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-100", "{\"adjustmentUnits\":5,\"reason\":\"Routine stock count correction\"}"
        );

        mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.ticketReferenceId").isNotEmpty())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.requiredRole").value("ROLE_HOSPITAL"));
    }

    @Test
    @DisplayName("Donor user cannot create ticket requiring ROLE_HOSPITAL (403 Forbidden)")
    void testDonorUserCannotCreateHospitalTicket() throws Exception {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-100", "{\"adjustmentUnits\":5,\"reason\":\"Routine stock count correction\"}"
        );

        mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + donorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Validation failure returns 400 Bad Request with field errors")
    void testValidationFailure() throws Exception {
        HitlTicketCreateRequestDto invalidDto = new HitlTicketCreateRequestDto();

        mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidDto)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errors").isNotEmpty());
    }

    @Test
    @DisplayName("Non-owner user cannot cancel another user's ticket (403 Forbidden)")
    void testNonOwnerCannotCancelTicket() throws Exception {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-100", "{\"adjustmentUnits\":5,\"reason\":\"Routine stock count correction\"}"
        );

        String createRes = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String ticketRef = objectMapper.readTree(createRes).path("data").path("ticketReferenceId").asText();

        HitlTicketCancelRequestDto cancelDto = new HitlTicketCancelRequestDto("Cancel attempt by unauthorized user");

        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef + "/cancel")
                        .header("Authorization", "Bearer " + otherHospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(cancelDto)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Owner can cancel ticket successfully and receive 200 OK with CANCELLED status")
    void testOwnerCanCancelTicket() throws Exception {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-100", "{\"adjustmentUnits\":5,\"reason\":\"Routine stock count correction\"}"
        );

        String createRes = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String ticketRef = objectMapper.readTree(createRes).path("data").path("ticketReferenceId").asText();

        HitlTicketCancelRequestDto cancelDto = new HitlTicketCancelRequestDto("Operator cancelled request");

        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef + "/cancel")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(cancelDto)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CANCELLED"))
                .andExpect(jsonPath("$.data.rejectionReason").value("Operator cancelled request"));
    }

    @Test
    @DisplayName("Super Admin can view and cancel any ticket")
    void testSuperAdminCanViewAndCancelAnyTicket() throws Exception {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-100", "{\"adjustmentUnits\":5,\"reason\":\"Routine stock count correction\"}"
        );

        String createRes = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String ticketRef = objectMapper.readTree(createRes).path("data").path("ticketReferenceId").asText();

        mockMvc.perform(get("/api/hitl/tickets/" + ticketRef)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.ticketReferenceId").value(ticketRef));

        HitlTicketCancelRequestDto cancelDto = new HitlTicketCancelRequestDto("Super Admin triage cancellation");

        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef + "/cancel")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(cancelDto)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));
    }

    @Test
    @DisplayName("Unauthenticated confirmation returns 401 Unauthorized")
    void testConfirmUnauthenticatedReturns401() throws Exception {
        mockMvc.perform(post("/api/hitl/tickets/TKT-12345/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Confirmation succeeds with 200 and subsequent matching call returns X-Idempotent-Replay header")
    void testConfirmSuccessAndReplayHeader() throws Exception {
        String key = "CONFIRM_MVC_" + UUID.randomUUID().toString().substring(0, 8);
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key,
                "{\"description\":\"MVC Confirm\",\"settingKey\":\"" + key + "\",\"settingValue\":\"MVC_VAL\"}"
        );

        String createRes = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String ticketRef = objectMapper.readTree(createRes).path("data").path("ticketReferenceId").asText();

        String idempKey = "idemp-mvc-" + key;

        // First confirmation -> 200 OK, no X-Idempotent-Replay header
        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef + "/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", idempKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("EXECUTED"));

        // Second confirmation with same key -> 200 OK with X-Idempotent-Replay: true
        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef + "/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", idempKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("EXECUTED"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("X-Idempotent-Replay", "true"));
    }

    @Test
    @DisplayName("Donor user cannot confirm ticket requiring ROLE_HOSPITAL (403 Forbidden)")
    void testConfirmUnauthorizedRoleReturns403() throws Exception {
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "adjust_hospital_stock", "INVENTORY", "INV-100", "{\"adjustmentUnits\":5,\"reason\":\"Routine stock count correction\"}"
        );

        String createRes = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + hospitalToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String ticketRef = objectMapper.readTree(createRes).path("data").path("ticketReferenceId").asText();

        // Donor tries to confirm hospital ticket -> 403 Forbidden
        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef + "/confirm")
                        .header("Authorization", "Bearer " + donorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Confirming an expired ticket returns 410 Gone")
    void testConfirmExpiredTicketReturns410() throws Exception {
        String key = "EXPIRED_MVC_" + UUID.randomUUID().toString().substring(0, 8);
        HitlTicketCreateRequestDto dto = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key,
                "{\"description\":\"MVC Expire\",\"settingKey\":\"" + key + "\",\"settingValue\":\"VAL\"}"
        );

        String createRes = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String ticketRef = objectMapper.readTree(createRes).path("data").path("ticketReferenceId").asText();

        // Backdate using database clock
        jdbcTemplate.update("UPDATE hitl_tickets SET expires_at = DATE_SUB(NOW(6), INTERVAL 1 MINUTE) WHERE ticket_reference_id = ?", ticketRef);

        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef + "/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("expired")));
    }

    @Test
    @DisplayName("Confirming with mismatched idempotency key returns 409 Conflict with IDEMPOTENCY_KEY_MISMATCH")
    void testConfirmIdempotencyMismatchReturns409() throws Exception {
        String key1 = "IDEMP_MISMATCH_1_" + UUID.randomUUID().toString().substring(0, 8);
        String key2 = "IDEMP_MISMATCH_2_" + UUID.randomUUID().toString().substring(0, 8);
        String sharedKey = "shared-idemp-" + UUID.randomUUID();

        HitlTicketCreateRequestDto dto1 = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key1,
                "{\"description\":\"Mismatch 1\",\"settingKey\":\"" + key1 + "\",\"settingValue\":\"VAL1\"}"
        );
        HitlTicketCreateRequestDto dto2 = new HitlTicketCreateRequestDto(
                "admin_update_platform_setting", "SETTING", key2,
                "{\"description\":\"Mismatch 2\",\"settingKey\":\"" + key2 + "\",\"settingValue\":\"VAL2\"}"
        );

        String res1 = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto1)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String res2 = mockMvc.perform(post("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dto2)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String ticketRef1 = objectMapper.readTree(res1).path("data").path("ticketReferenceId").asText();
        String ticketRef2 = objectMapper.readTree(res2).path("data").path("ticketReferenceId").asText();

        // Confirm ticket 1 with sharedKey -> 200 OK
        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef1 + "/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", sharedKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        // Attempt to confirm ticket 2 with SAME sharedKey -> 409 Conflict with IDEMPOTENCY_KEY_MISMATCH
        mockMvc.perform(post("/api/hitl/tickets/" + ticketRef2 + "/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", sharedKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errorCode").value("IDEMPOTENCY_KEY_MISMATCH"));
    }

    @Test
    @DisplayName("Super Admin can list system-wide tickets with optional status filter")
    void testSuperAdminCanListSystemWideTickets() throws Exception {
        mockMvc.perform(get("/api/hitl/tickets?status=PENDING")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").isArray());
    }

    @Test
    @DisplayName("Non-admin users cannot list system-wide tickets (403 Forbidden)")
    void testNonAdminCannotListSystemWideTickets() throws Exception {
        mockMvc.perform(get("/api/hitl/tickets")
                        .header("Authorization", "Bearer " + hospitalToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Unauthenticated request to list system-wide tickets returns 401 Unauthorized")
    void testUnauthenticatedCannotListSystemWideTickets() throws Exception {
        mockMvc.perform(get("/api/hitl/tickets"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("CORS Preflight: Idempotency-Key accepted from allowed origin")
    void testCorsPreflightAllowsIdempotencyKey() throws Exception {
        mockMvc.perform(options("/api/hitl/tickets/TKT-test/confirm")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Idempotency-Key,Authorization,Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"))
                .andExpect(header().string("Access-Control-Allow-Headers", org.hamcrest.Matchers.containsString("Idempotency-Key")));
    }

    @Test
    @DisplayName("CORS Exposed Headers: X-Idempotent-Replay exposed to allowed origin")
    void testCorsExposesIdempotentReplayHeader() throws Exception {
        mockMvc.perform(options("/api/hitl/tickets/TKT-test/confirm")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Expose-Headers", org.hamcrest.Matchers.containsString("X-Idempotent-Replay")));
    }

    @Test
    @DisplayName("CORS: Untrusted origin is not permitted")
    void testCorsUntrustedOriginRejected() throws Exception {
        mockMvc.perform(options("/api/hitl/tickets/TKT-test/confirm")
                        .header("Origin", "http://evil-attacker-site.com")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "Idempotency-Key"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }
}
