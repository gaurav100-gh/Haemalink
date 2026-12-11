package com.haemalink.backend.security;

import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class JwtAuthenticationFilterTest {

    @Mock
    private JwtTokenProvider tokenProvider;

    @Mock
    private CustomUserDetailsService userDetailsService;

    @Mock
    private FilterChain filterChain;

    @InjectMocks
    private JwtAuthenticationFilter jwtFilter;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
    }

    private User createSampleUser(boolean passwordChangeRequired) {
        User user = new User();
        user.setId(1L);
        user.setUsername("adminuser");
        user.setEmail("admin@haemalink.org");
        user.setPasswordHash("hashed_pwd");
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(passwordChangeRequired);
        user.addRole(new Role("ROLE_ADMIN"));
        return user;
    }

    @Test
    @DisplayName("Blocks access to privileged resources when passwordChangeRequired is true")
    void testPasswordChangeRequired_BlocksOtherEndpoints() throws Exception {
        User user = createSampleUser(true);
        UserPrincipal principal = UserPrincipal.create(user);

        when(tokenProvider.validateToken("valid.jwt.token")).thenReturn(true);
        when(tokenProvider.getUsernameFromToken("valid.jwt.token")).thenReturn("adminuser");
        when(userDetailsService.loadUserByUsername("adminuser")).thenReturn(principal);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/admin/hospitals");
        request.addHeader("Authorization", "Bearer valid.jwt.token");
        MockHttpServletResponse response = new MockHttpServletResponse();

        jwtFilter.doFilterInternal(request, response, filterChain);

        assertThat(response.getStatus()).isEqualTo(HttpServletResponse.SC_FORBIDDEN);
        assertThat(response.getContentAsString()).contains("Password change is required before accessing this resource");
        verify(filterChain, never()).doFilter(any(), any());
    }

    @Test
    @DisplayName("Permits access to /api/auth/change-password when passwordChangeRequired is true")
    void testPasswordChangeRequired_PermitsChangePasswordEndpoint() throws Exception {
        User user = createSampleUser(true);
        UserPrincipal principal = UserPrincipal.create(user);

        when(tokenProvider.validateToken("valid.jwt.token")).thenReturn(true);
        when(tokenProvider.getUsernameFromToken("valid.jwt.token")).thenReturn("adminuser");
        when(userDetailsService.loadUserByUsername("adminuser")).thenReturn(principal);

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/change-password");
        request.addHeader("Authorization", "Bearer valid.jwt.token");
        MockHttpServletResponse response = new MockHttpServletResponse();

        jwtFilter.doFilterInternal(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNotNull();
    }

    @Test
    @DisplayName("Permits normal access to endpoints when passwordChangeRequired is false")
    void testNormalUser_PermitsAllValidEndpoints() throws Exception {
        User user = createSampleUser(false);
        UserPrincipal principal = UserPrincipal.create(user);

        when(tokenProvider.validateToken("valid.jwt.token")).thenReturn(true);
        when(tokenProvider.getUsernameFromToken("valid.jwt.token")).thenReturn("adminuser");
        when(userDetailsService.loadUserByUsername("adminuser")).thenReturn(principal);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/admin/hospitals");
        request.addHeader("Authorization", "Bearer valid.jwt.token");
        MockHttpServletResponse response = new MockHttpServletResponse();

        jwtFilter.doFilterInternal(request, response, filterChain);

        verify(filterChain).doFilter(request, response);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNotNull();
    }

    @Test
    @DisplayName("Blocks Doctor and Hospital roles from privileged endpoints when passwordChangeRequired is true")
    void testPrivilegedRoles_BlockedWhenPasswordChangeRequired() throws Exception {
        // Test Doctor Role
        User doctorUser = new User();
        doctorUser.setId(2L);
        doctorUser.setUsername("doctoruser");
        doctorUser.setEmail("doctor@haemalink.org");
        doctorUser.setPasswordHash("hashed_pwd");
        doctorUser.setEnabled(true);
        doctorUser.setLocked(false);
        doctorUser.setPasswordChangeRequired(true);
        doctorUser.addRole(new Role("ROLE_DOCTOR"));

        UserPrincipal doctorPrincipal = UserPrincipal.create(doctorUser);

        when(tokenProvider.validateToken("doctor.jwt.token")).thenReturn(true);
        when(tokenProvider.getUsernameFromToken("doctor.jwt.token")).thenReturn("doctoruser");
        when(userDetailsService.loadUserByUsername("doctoruser")).thenReturn(doctorPrincipal);

        MockHttpServletRequest docRequest = new MockHttpServletRequest("GET", "/api/doctors/verification-queue");
        docRequest.addHeader("Authorization", "Bearer doctor.jwt.token");
        MockHttpServletResponse docResponse = new MockHttpServletResponse();

        jwtFilter.doFilterInternal(docRequest, docResponse, filterChain);

        assertThat(docResponse.getStatus()).isEqualTo(HttpServletResponse.SC_FORBIDDEN);
        assertThat(docResponse.getContentAsString()).contains("Password change is required before accessing this resource");

        // Test Hospital Role
        User hospitalUser = new User();
        hospitalUser.setId(3L);
        hospitalUser.setUsername("hospitaluser");
        hospitalUser.setEmail("hospital@haemalink.org");
        hospitalUser.setPasswordHash("hashed_pwd");
        hospitalUser.setEnabled(true);
        hospitalUser.setLocked(false);
        hospitalUser.setPasswordChangeRequired(true);
        hospitalUser.addRole(new Role("ROLE_HOSPITAL"));

        UserPrincipal hospitalPrincipal = UserPrincipal.create(hospitalUser);

        when(tokenProvider.validateToken("hospital.jwt.token")).thenReturn(true);
        when(tokenProvider.getUsernameFromToken("hospital.jwt.token")).thenReturn("hospitaluser");
        when(userDetailsService.loadUserByUsername("hospitaluser")).thenReturn(hospitalPrincipal);

        MockHttpServletRequest hospRequest = new MockHttpServletRequest("GET", "/api/inventory/hospitals/HOSP-123");
        hospRequest.addHeader("Authorization", "Bearer hospital.jwt.token");
        MockHttpServletResponse hospResponse = new MockHttpServletResponse();

        jwtFilter.doFilterInternal(hospRequest, hospResponse, filterChain);

        assertThat(hospResponse.getStatus()).isEqualTo(HttpServletResponse.SC_FORBIDDEN);
        assertThat(hospResponse.getContentAsString()).contains("Password change is required before accessing this resource");
    }
}
