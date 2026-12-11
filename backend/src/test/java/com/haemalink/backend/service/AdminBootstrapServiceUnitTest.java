package com.haemalink.backend.service;

import com.haemalink.backend.dto.auth.BootstrapAdminRequestDto;
import com.haemalink.backend.dto.auth.UserSummaryDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminBootstrapServiceUnitTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private AdminBootstrapService bootstrapService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(bootstrapService, "configuredBootstrapSecret", "test-bootstrap-secret-123");
    }

    @Test
    @DisplayName("One-time bootstrap succeeds with valid secret and enforces passwordChangeRequired flag")
    void testBootstrapAdmin_Success() {
        when(userRepository.countByRoleName("ROLE_ADMIN")).thenReturn(0L);
        when(userRepository.existsByUsername("initialadmin")).thenReturn(false);
        when(userRepository.existsByEmail("initialadmin@haemalink.org")).thenReturn(false);
        when(roleRepository.findByNameWithLock("ROLE_ADMIN")).thenReturn(Optional.of(new Role("ROLE_ADMIN")));
        when(passwordEncoder.encode("InitialSecurePassword@123")).thenReturn("encoded_admin_pass");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        BootstrapAdminRequestDto request = new BootstrapAdminRequestDto(
                "initialadmin",
                "initialadmin@haemalink.org",
                "InitialSecurePassword@123",
                "InitialSecurePassword@123"
        );

        UserSummaryDto result = bootstrapService.bootstrapAdmin(request, "test-bootstrap-secret-123");

        assertThat(result.getUsername()).isEqualTo("initialadmin");
        assertThat(result.getEmail()).isEqualTo("initialadmin@haemalink.org");
        assertThat(result.isPasswordChangeRequired()).isTrue();

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        User savedAdmin = userCaptor.getValue();

        assertThat(savedAdmin.isPasswordChangeRequired()).isTrue();
        assertThat(savedAdmin.isEnabled()).isTrue();
        assertThat(savedAdmin.isLocked()).isFalse();
        assertThat(savedAdmin.hasRole("ROLE_ADMIN")).isTrue();
    }

    @Test
    @DisplayName("One-time bootstrap is rejected when secret is invalid or missing")
    void testBootstrapAdmin_RejectsInvalidSecret() {
        when(userRepository.countByRoleName("ROLE_ADMIN")).thenReturn(0L);

        BootstrapAdminRequestDto request = new BootstrapAdminRequestDto(
                "initialadmin",
                "initialadmin@haemalink.org",
                "InitialSecurePassword@123",
                "InitialSecurePassword@123"
        );

        assertThatThrownBy(() -> bootstrapService.bootstrapAdmin(request, "wrong-secret"))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("Invalid bootstrap secret");

        assertThatThrownBy(() -> bootstrapService.bootstrapAdmin(request, null))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("Bootstrap secret is required");

        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    @DisplayName("Simultaneous bootstrap requests are serialized: only one succeeds and subsequent requests fail")
    void testBootstrapAdmin_ConcurrentExecution_SerializedSafely() throws Exception {
        java.util.concurrent.atomic.AtomicInteger adminCount = new java.util.concurrent.atomic.AtomicInteger(0);
        when(userRepository.countByRoleName("ROLE_ADMIN")).thenAnswer(inv -> (long) adminCount.get());
        when(userRepository.existsByUsername(anyString())).thenReturn(false);
        when(userRepository.existsByEmail(anyString())).thenReturn(false);
        when(roleRepository.findByNameWithLock("ROLE_ADMIN")).thenReturn(Optional.of(new Role("ROLE_ADMIN")));
        when(passwordEncoder.encode(anyString())).thenReturn("encoded_pass");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            adminCount.incrementAndGet();
            return inv.getArgument(0);
        });

        int threadCount = 10;
        java.util.concurrent.ExecutorService executor = java.util.concurrent.Executors.newFixedThreadPool(threadCount);
        java.util.concurrent.CountDownLatch startGate = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.CountDownLatch doneGate = new java.util.concurrent.CountDownLatch(threadCount);

        java.util.concurrent.atomic.AtomicInteger successCount = new java.util.concurrent.atomic.AtomicInteger(0);
        java.util.concurrent.atomic.AtomicInteger rejectedCount = new java.util.concurrent.atomic.AtomicInteger(0);

        for (int i = 0; i < threadCount; i++) {
            final int index = i;
            executor.submit(() -> {
                try {
                    startGate.await();
                    BootstrapAdminRequestDto request = new BootstrapAdminRequestDto(
                            "admin" + index,
                            "admin" + index + "@haemalink.org",
                            "SecurePassword@123",
                            "SecurePassword@123"
                    );
                    bootstrapService.bootstrapAdmin(request, "test-bootstrap-secret-123");
                    successCount.incrementAndGet();
                } catch (ForbiddenOperationException e) {
                    rejectedCount.incrementAndGet();
                } catch (Exception e) {
                    // unexpected
                } finally {
                    doneGate.countDown();
                }
            });
        }

        startGate.countDown();
        doneGate.await(5, java.util.concurrent.TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(successCount.get()).isEqualTo(1);
        assertThat(rejectedCount.get()).isEqualTo(threadCount - 1);
        verify(userRepository, times(1)).save(any(User.class));
    }

    @Test
    @DisplayName("Repeated bootstrap is permanently blocked once an admin exists")
    void testBootstrapAdmin_BlocksWhenAdminAlreadyExists() {
        when(userRepository.countByRoleName("ROLE_ADMIN")).thenReturn(1L);

        BootstrapAdminRequestDto request = new BootstrapAdminRequestDto(
                "attacker",
                "attacker@haemalink.org",
                "AnotherPassword@123",
                "AnotherPassword@123"
        );

        assertThatThrownBy(() -> bootstrapService.bootstrapAdmin(request, "test-bootstrap-secret-123"))
                .isInstanceOf(ForbiddenOperationException.class)
                .hasMessageContaining("permanently disabled");

        verify(userRepository, never()).save(any(User.class));
    }
}
