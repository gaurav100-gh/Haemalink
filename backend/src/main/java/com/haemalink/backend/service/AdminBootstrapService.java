package com.haemalink.backend.service;

import com.haemalink.backend.dto.auth.BootstrapAdminRequestDto;
import com.haemalink.backend.dto.auth.UserSummaryDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Service
public class AdminBootstrapService implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapService.class);

    private final Object bootstrapLock = new Object();

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${HAEMALINK_BOOTSTRAP_ADMIN_USERNAME:}")
    private String bootstrapUsername;

    @Value("${HAEMALINK_BOOTSTRAP_ADMIN_EMAIL:}")
    private String bootstrapEmail;

    @Value("${HAEMALINK_BOOTSTRAP_ADMIN_PASSWORD:}")
    private String bootstrapPassword;

    @Value("${HAEMALINK_BOOTSTRAP_SECRET:${haemalink.auth.bootstrap-secret:}}")
    private String configuredBootstrapSecret;

    public AdminBootstrapService(UserRepository userRepository,
                                 RoleRepository roleRepository,
                                 PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        ensureStandardRolesExist();
        checkAndPerformEnvironmentBootstrap();
    }

    @Transactional
    public void ensureStandardRolesExist() {
        createRoleIfMissing("ROLE_ADMIN", "Platform super administrator account");
        createRoleIfMissing("ROLE_DOCTOR", "Licensed clinician / medical reviewer account");
        createRoleIfMissing("ROLE_HOSPITAL", "Partner hospital / blood bank institutional account");
        createRoleIfMissing("ROLE_DONOR", "Volunteer blood donor account");
    }

    private void createRoleIfMissing(String name, String description) {
        if (roleRepository.findByName(name).isEmpty()) {
            Role role = new Role(name, description);
            roleRepository.save(role);
        }
    }

    @Transactional
    public void checkAndPerformEnvironmentBootstrap() {
        synchronized (bootstrapLock) {
            // Acquire database-level pessimistic lock on ROLE_ADMIN to serialize multi-instance startup
            Role adminRole = roleRepository.findByNameWithLock("ROLE_ADMIN")
                    .orElseGet(() -> roleRepository.save(new Role("ROLE_ADMIN", "Platform super administrator account")));

            long adminCount = userRepository.countByRoleName("ROLE_ADMIN");
            if (adminCount > 0) {
                log.info("Super Admin account verified. Bootstrap is closed.");
                return;
            }

            if (bootstrapPassword != null && !bootstrapPassword.trim().isEmpty()) {
                String username = (bootstrapUsername != null && !bootstrapUsername.trim().isEmpty())
                        ? bootstrapUsername.trim() : "admin";
                String email = (bootstrapEmail != null && !bootstrapEmail.trim().isEmpty())
                        ? bootstrapEmail.trim() : "admin@haemalink.org";

                User admin = new User();
                admin.setUsername(username);
                admin.setEmail(email);
                admin.setFullName("System Super Administrator");
                admin.setPasswordHash(passwordEncoder.encode(bootstrapPassword.trim()));
                admin.setEnabled(true);
                admin.setLocked(false);
                admin.setPasswordChangeRequired(true); // Must change password upon first login
                admin.addRole(adminRole);

                userRepository.save(admin);
                log.info("Super Admin account successfully bootstrapped from environment variables. Password change is enforced at first login.");
            } else {
                log.info("No Super Admin account found. Awaiting one-time environment or API bootstrap.");
            }
        }
    }

    @Transactional
    public UserSummaryDto bootstrapAdmin(BootstrapAdminRequestDto request, String providedSecret) {
        synchronized (bootstrapLock) {
            // 1. Acquire database-level pessimistic write lock (SELECT ... FOR UPDATE) on ROLE_ADMIN.
            // This blocks any concurrent bootstrap transactions across multiple application instances
            // until this transaction commits.
            Role adminRole = roleRepository.findByNameWithLock("ROLE_ADMIN")
                    .orElseGet(() -> roleRepository.save(new Role("ROLE_ADMIN", "Platform super administrator account")));

            // 2. Query within the locked database transaction boundary
            long adminCount = userRepository.countByRoleName("ROLE_ADMIN");
            if (adminCount > 0) {
                throw new ForbiddenOperationException("Super Admin account already exists. One-time bootstrap is permanently disabled.");
            }

            if (configuredBootstrapSecret == null || configuredBootstrapSecret.trim().isEmpty()) {
                throw new ForbiddenOperationException("Bootstrap API is disabled. HAEMALINK_BOOTSTRAP_SECRET is not configured on the server.");
            }

            if (providedSecret == null || providedSecret.trim().isEmpty()) {
                throw new ForbiddenOperationException("Bootstrap secret is required. Provide the secret in the X-Bootstrap-Secret header.");
            }

            byte[] expected = configuredBootstrapSecret.trim().getBytes(StandardCharsets.UTF_8);
            byte[] provided = providedSecret.trim().getBytes(StandardCharsets.UTF_8);
            if (!MessageDigest.isEqual(expected, provided)) {
                throw new ForbiddenOperationException("Invalid bootstrap secret. Authorization denied.");
            }

            if (!request.getPassword().equals(request.getConfirmPassword())) {
                throw new IllegalArgumentException("Password and confirmation password do not match");
            }

            if (userRepository.existsByUsername(request.getUsername().trim())) {
                throw new IllegalArgumentException("Username is already taken");
            }

            if (userRepository.existsByEmail(request.getEmail().trim())) {
                throw new IllegalArgumentException("Email is already registered");
            }

            User admin = new User();
            admin.setUsername(request.getUsername().trim());
            admin.setEmail(request.getEmail().trim());
            admin.setFullName("System Super Administrator");
            admin.setPasswordHash(passwordEncoder.encode(request.getPassword().trim()));
            admin.setEnabled(true);
            admin.setLocked(false);
            admin.setPasswordChangeRequired(true); // Must change password upon first login
            admin.addRole(adminRole);

            User saved = userRepository.save(admin);
            log.info("Super Admin account initialized via secure one-time bootstrap. Password change is enforced at first login.");
            return UserSummaryDto.from(saved);
        }
    }
}
