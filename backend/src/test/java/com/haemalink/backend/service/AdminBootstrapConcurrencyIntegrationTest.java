package com.haemalink.backend.service;

import com.haemalink.backend.dto.auth.BootstrapAdminRequestDto;
import com.haemalink.backend.dto.auth.UserSummaryDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Integration test against the real MySQL database verifying that
 * SELECT ... FOR UPDATE on ROLE_ADMIN serializes concurrent bootstrap
 * transactions across independent threads/connections, committing exactly
 * one Super Admin and safely rejecting all competing requests.
 */
@SpringBootTest
@TestPropertySource(properties = {
        "haemalink.auth.bootstrap-secret=mysql-integration-test-secret-12345"
})
class AdminBootstrapConcurrencyIntegrationTest {

    private static final String TEST_BOOTSTRAP_SECRET = "mysql-integration-test-secret-12345";
    private static final String TEST_USER_PREFIX = "test_concur_admin_";

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(adminBootstrapService, "configuredBootstrapSecret", TEST_BOOTSTRAP_SECRET);
        cleanTestRecords();
        adminBootstrapService.ensureStandardRolesExist();
    }

    @AfterEach
    void tearDown() {
        cleanTestRecords();
    }

    private void cleanTestRecords() {
        // Only remove test-created accounts, never real accounts
        List<User> users = userRepository.findAll();
        for (User u : users) {
            if (u.getUsername() != null && u.getUsername().startsWith(TEST_USER_PREFIX)) {
                userRepository.delete(u);
            }
        }
    }

    @Test
    @DisplayName("Real MySQL Integration: Concurrent bootstrap requests are serialized by DB pessimistic lock")
    void testConcurrentBootstrapAcrossIndependentDatabaseTransactions() throws Exception {
        // Verify no admin currently exists from previous tests
        long initialAdminCount = userRepository.countByRoleName("ROLE_ADMIN");
        assertThat(initialAdminCount)
                .withFailMessage("Integration test requires 0 ROLE_ADMIN users initially. Existing admins found: %d", initialAdminCount)
                .isEqualTo(0);

        int concurrentRequests = 5;
        ExecutorService executor = Executors.newFixedThreadPool(concurrentRequests);
        CountDownLatch startGate = new CountDownLatch(1);
        CountDownLatch finishGate = new CountDownLatch(concurrentRequests);

        AtomicInteger successCounter = new AtomicInteger(0);
        AtomicInteger rejectedCounter = new AtomicInteger(0);
        List<Throwable> unexpectedErrors = Collections.synchronizedList(new ArrayList<>());
        List<UserSummaryDto> successfulResponses = Collections.synchronizedList(new ArrayList<>());

        for (int i = 0; i < concurrentRequests; i++) {
            final int index = i;
            executor.submit(() -> {
                try {
                    // Wait at the gate to fire all requests simultaneously
                    startGate.await();

                    BootstrapAdminRequestDto request = new BootstrapAdminRequestDto(
                            TEST_USER_PREFIX + index,
                            TEST_USER_PREFIX + index + "@haemalink-test.org",
                            "SecurePass@12345",
                            "SecurePass@12345"
                    );

                    UserSummaryDto result = adminBootstrapService.bootstrapAdmin(request, TEST_BOOTSTRAP_SECRET);
                    successfulResponses.add(result);
                    successCounter.incrementAndGet();
                } catch (ForbiddenOperationException e) {
                    // Expected for all serialized requests after the first commits
                    rejectedCounter.incrementAndGet();
                } catch (Throwable t) {
                    unexpectedErrors.add(t);
                } finally {
                    finishGate.countDown();
                }
            });
        }

        // Release the latch to trigger simultaneous DB transactions
        startGate.countDown();
        boolean finishedInTime = finishGate.await(15, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(finishedInTime).isTrue();
        assertThat(unexpectedErrors).isEmpty();

        // 1. Exactly one initial administrator is committed
        assertThat(successCounter.get())
                .withFailMessage("Expected exactly 1 successful bootstrap, but got %d", successCounter.get())
                .isEqualTo(1);

        // 2. Every competing request is rejected
        assertThat(rejectedCounter.get())
                .withFailMessage("Expected %d rejected bootstrap requests, but got %d", concurrentRequests - 1, rejectedCounter.get())
                .isEqualTo(concurrentRequests - 1);

        // 3. Database contains exactly one ROLE_ADMIN user afterward
        long finalAdminCount = userRepository.countByRoleName("ROLE_ADMIN");
        assertThat(finalAdminCount).isEqualTo(1L);

        User createdAdmin = userRepository.findByUsername(successfulResponses.get(0).getUsername()).orElse(null);
        assertThat(createdAdmin).isNotNull();
        assertThat(createdAdmin.getUsername()).startsWith(TEST_USER_PREFIX);
        assertThat(createdAdmin.isPasswordChangeRequired()).isTrue();
        assertThat(createdAdmin.isEnabled()).isTrue();
        assertThat(createdAdmin.hasRole("ROLE_ADMIN")).isTrue();
    }

    @Test
    @DisplayName("Real MySQL Integration: Transaction failure/rollback safely releases pessimistic lock allowing subsequent request")
    void testTransactionFailureReleasesLockCorrectly() {
        // First request fails validation (mismatched password confirmation) inside transaction
        BootstrapAdminRequestDto invalidRequest = new BootstrapAdminRequestDto(
                TEST_USER_PREFIX + "invalid",
                TEST_USER_PREFIX + "invalid@haemalink-test.org",
                "Password@123",
                "DifferentPassword@123"
        );

        org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> {
            adminBootstrapService.bootstrapAdmin(invalidRequest, TEST_BOOTSTRAP_SECRET);
        });

        // Verify no admin was created and transaction rolled back
        assertThat(userRepository.countByRoleName("ROLE_ADMIN")).isEqualTo(0L);

        // Second request with valid payload succeeds immediately because the DB lock was released on rollback
        BootstrapAdminRequestDto validRequest = new BootstrapAdminRequestDto(
                TEST_USER_PREFIX + "valid",
                TEST_USER_PREFIX + "valid@haemalink-test.org",
                "ValidSecurePassword@123",
                "ValidSecurePassword@123"
        );

        UserSummaryDto result = adminBootstrapService.bootstrapAdmin(validRequest, TEST_BOOTSTRAP_SECRET);
        assertThat(result).isNotNull();
        assertThat(result.getUsername()).isEqualTo(TEST_USER_PREFIX + "valid");
        assertThat(userRepository.countByRoleName("ROLE_ADMIN")).isEqualTo(1L);
    }
}
