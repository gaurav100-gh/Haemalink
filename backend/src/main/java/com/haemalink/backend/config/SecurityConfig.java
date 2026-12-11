package com.haemalink.backend.config;

import com.haemalink.backend.security.JwtAuthenticationFilter;
import com.haemalink.backend.security.PublicEndpointRateLimitingFilter;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final PublicEndpointRateLimitingFilter rateLimitingFilter;
    private final List<String> allowedOrigins;
    private final String cspEnv;
    private final String customConnectSrc;

    @org.springframework.beans.factory.annotation.Autowired
    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            PublicEndpointRateLimitingFilter rateLimitingFilter,
            @Value("${haemalink.cors.allowed-origins:http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000}") String allowedOriginsStr,
            @Value("${haemalink.security.csp.env:${HAEMALINK_CSP_ENV:prod}}") String cspEnv,
            @Value("${haemalink.security.csp.connect-src:${HAEMALINK_CSP_CONNECT_SRC:}}") String customConnectSrc) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.rateLimitingFilter = rateLimitingFilter;
        this.allowedOrigins = Arrays.stream(allowedOriginsStr.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        this.cspEnv = cspEnv == null ? "prod" : cspEnv.trim();
        this.customConnectSrc = customConnectSrc == null ? "" : customConnectSrc.trim();
    }

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            PublicEndpointRateLimitingFilter rateLimitingFilter,
            String allowedOriginsStr) {
        this(jwtAuthenticationFilter, rateLimitingFilter, allowedOriginsStr, "prod", "");
    }

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            String allowedOriginsStr,
            String cspEnv,
            String customConnectSrc) {
        this(jwtAuthenticationFilter, new PublicEndpointRateLimitingFilter(true, false, 10, 5, 60), allowedOriginsStr, cspEnv, customConnectSrc);
    }

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            String allowedOriginsStr) {
        this(jwtAuthenticationFilter, allowedOriginsStr, "prod", "");
    }

    public String buildContentSecurityPolicy() {
        StringBuilder connectSrc = new StringBuilder("'self'");

        if ("dev".equalsIgnoreCase(cspEnv) || "development".equalsIgnoreCase(cspEnv) || "test".equalsIgnoreCase(cspEnv)) {
            connectSrc.append(" http://localhost:8080 http://localhost:5173 http://localhost:3000 http://127.0.0.1:8080 http://127.0.0.1:5173 http://127.0.0.1:3000");
        }

        if (!customConnectSrc.isEmpty()) {
            connectSrc.append(" ").append(customConnectSrc);
        }

        return "default-src 'self'; " +
                "script-src 'self'; " +
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
                "font-src 'self' https://fonts.gstatic.com data:; " +
                "img-src 'self' data: blob:; " +
                "connect-src " + connectSrc + "; " +
                "frame-ancestors 'none'; " +
                "object-src 'none'; " +
                "base-uri 'self';";
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authConfig) throws Exception {
        return authConfig.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .headers(headers -> {
                        headers.contentSecurityPolicy(csp -> csp
                                .policyDirectives(buildContentSecurityPolicy())
                        );
                        headers.httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(31536000)
                        );
                        headers.referrerPolicy(referrer -> referrer
                                .policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN)
                        );
                        headers.permissionsPolicy(permissions -> permissions
                                .policy("geolocation=(), microphone=(), camera=(), payment=(), usb=()")
                        );
                        headers.frameOptions(HeadersConfigurer.FrameOptionsConfig::deny);
                })
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setContentType("application/json");
                            response.setCharacterEncoding("UTF-8");
                            response.getWriter().write("{\"success\":false,\"message\":\"Full authentication is required to access this resource.\",\"data\":null}");
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            response.setContentType("application/json");
                            response.setCharacterEncoding("UTF-8");
                            response.getWriter().write("{\"success\":false,\"message\":\"Access Denied: Insufficient privileges.\",\"data\":null}");
                        })
                )
                .authorizeHttpRequests(auth -> auth
                        // Preflight requests
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                        // Auth endpoints
                        .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/refresh", "/api/auth/logout", "/api/auth/bootstrap-admin").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/register-doctor", "/api/doctors/register").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/register-hospital", "/api/hospital/register").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/register-donor", "/api/donor/register").permitAll()
                        .requestMatchers("/api/auth/me", "/api/auth/change-password").authenticated()

                        // Existing public APIs: Strictly enumerated methods and paths
                        .requestMatchers(HttpMethod.GET, "/api/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/stats").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/donors", "/api/donors/register").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/donors", "/api/donors/eligible", "/api/donors/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/hospitals").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/hospitals").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/requests", "/api/requests/create", "/api/blood-requests", "/api/blood-requests/create").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/requests", "/api/requests/*", "/api/blood-requests", "/api/blood-requests/*").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/inventory/public-summary", "/api/inventory/hospitals/*").permitAll()

                        // Doctor portal endpoints strictly require authenticated user with ROLE_DOCTOR via short-lived JWT
                        .requestMatchers("/api/doctors", "/api/doctors/**").hasRole("DOCTOR")

                        // Hospital portal endpoints strictly require authenticated user with ROLE_HOSPITAL via short-lived JWT
                        .requestMatchers("/api/hospital", "/api/hospital/**").hasRole("HOSPITAL")

                        // Donor portal endpoints strictly require authenticated user with ROLE_DONOR via short-lived JWT
                        .requestMatchers("/api/donor", "/api/donor/**").hasRole("DONOR")

                        // Every admin endpoint strictly requires an authenticated user with ROLE_ADMIN via JWT
                        .requestMatchers("/api/admin", "/api/admin/**").hasRole("ADMIN")

                        // HITL ticket lifecycle endpoints strictly require authentication
                        .requestMatchers("/api/hitl", "/api/hitl/**").authenticated()

                        // Any other request strictly requires authentication
                        .anyRequest().authenticated()
                )
                .addFilterBefore(rateLimitingFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(allowedOrigins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of(
                "Authorization", "Content-Type",
                "X-CSRF-Token", "X-Requested-With", "Accept", "Origin",
                "Idempotency-Key"
        ));
        configuration.setExposedHeaders(List.of("Authorization", "Set-Cookie", "X-Idempotent-Replay"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
