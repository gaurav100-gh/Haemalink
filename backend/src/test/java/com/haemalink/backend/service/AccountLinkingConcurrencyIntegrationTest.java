package com.haemalink.backend.service;

import com.haemalink.backend.dto.DoctorProfileDto;
import com.haemalink.backend.dto.HospitalProfileDto;
import com.haemalink.backend.dto.auth.DoctorLinkAccountRequestDto;
import com.haemalink.backend.dto.auth.HospitalLinkAccountRequestDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.DoctorRepository;
import com.haemalink.backend.repository.HospitalRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Concurrency integration tests verifying that database row-level locking
 * (SELECT ... FOR UPDATE via @Lock(LockModeType.PESSIMISTIC_WRITE))
 * serializes concurrent account-linking attempts for Doctor and Hospital records,
 * guaranteeing that exactly one user account can claim an unlinked clinical record.
 */
@SpringBootTest
class AccountLinkingConcurrencyIntegrationTest {

    private static final String TEST_PREFIX = "concur_link_";

    @Autowired
    private DoctorService doctorService;

    @Autowired
    private HospitalService hospitalService;

    @Autowired
    private DoctorRepository doctorRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    private final List<Long> createdUserIds = Collections.synchronizedList(new ArrayList<>());
    private final List<Long> createdDoctorIds = Collections.synchronizedList(new ArrayList<>());
    private final List<Long> createdHospitalIds = Collections.synchronizedList(new ArrayList<>());

    @BeforeEach
    void setUp() {
        cleanTestRecords();
    }

    @AfterEach
    void tearDown() {
        cleanTestRecords();
    }

    private void cleanTestRecords() {
        synchronized (createdDoctorIds) {
            for (Long docId : createdDoctorIds) {
                try {
                    doctorRepository.deleteById(docId);
                } catch (Exception ignored) {}
            }
            createdDoctorIds.clear();
        }

        synchronized (createdHospitalIds) {
            for (Long hospId : createdHospitalIds) {
                try {
                    hospitalRepository.deleteById(hospId);
                } catch (Exception ignored) {}
            }
            createdHospitalIds.clear();
        }

        synchronized (createdUserIds) {
            for (Long uid : createdUserIds) {
                try {
                    userRepository.deleteById(uid);
                } catch (Exception ignored) {}
            }
            createdUserIds.clear();
        }
    }

    private User createTestUser(String roleName) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Role role = roleRepository.findByName(roleName)
                .orElseGet(() -> roleRepository.save(new Role(roleName, roleName)));

        User user = new User();
        user.setUsername(TEST_PREFIX + roleName.toLowerCase() + "_" + suffix);
        user.setEmail(TEST_PREFIX + suffix + "@haemalink-concurrency-test.org");
        user.setPasswordHash("hashed_pwd_123");
        user.setEnabled(true);
        user.setLocked(false);
        user.setPasswordChangeRequired(false);
        user.setRoles(Collections.singleton(role));
        User saved = userRepository.saveAndFlush(user);
        createdUserIds.add(saved.getId());
        return saved;
    }

    @Test
    @DisplayName("Doctor Linking Concurrency: Pessimistic lock serializes concurrent claims, exactly 1 succeeds")
    void testConcurrentDoctorAccountLinking_OnlyOneSucceeds() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String regNumber = "MCI-CONCUR-" + suffix;
        String email = "doctor.concur." + suffix + "@haemalink-test.org";
        String phone = "+91 98765 43210";

        // Create unlinked doctor record (user_id = null)
        Doctor doctor = new Doctor();
        doctor.setDoctorReferenceId("DOC-" + suffix);
        doctor.setFullName("Dr. Concurrency Verification");
        doctor.setRegNumber(regNumber);
        doctor.setEmail(email);
        doctor.setPhone(phone);
        doctor.setSpecialization("Hematology");
        doctor.setStatus(DoctorStatus.VERIFIED);
        doctor.setUserId(null);
        Doctor savedDoctor = doctorRepository.saveAndFlush(doctor);
        createdDoctorIds.add(savedDoctor.getId());

        // Create 2 independent doctor users
        User user1 = createTestUser("ROLE_DOCTOR");
        User user2 = createTestUser("ROLE_DOCTOR");

        DoctorLinkAccountRequestDto dto = new DoctorLinkAccountRequestDto(
                savedDoctor.getDoctorReferenceId(),
                regNumber,
                email,
                phone
        );

        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        CountDownLatch finishGate = new CountDownLatch(threads);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger rejectedCount = new AtomicInteger(0);
        List<DoctorProfileDto> successfulProfiles = Collections.synchronizedList(new ArrayList<>());
        List<Throwable> errors = Collections.synchronizedList(new ArrayList<>());

        User[] users = new User[]{user1, user2};
        for (int i = 0; i < threads; i++) {
            final User candidateUser = users[i];
            executor.submit(() -> {
                try {
                    startGate.await();
                    DoctorProfileDto profile = doctorService.linkDoctorAccount(candidateUser.getId(), dto);
                    successCount.incrementAndGet();
                    successfulProfiles.add(profile);
                } catch (ForbiddenOperationException e) {
                    rejectedCount.incrementAndGet();
                } catch (Throwable t) {
                    errors.add(t);
                } finally {
                    finishGate.countDown();
                }
            });
        }

        // Release threads simultaneously
        startGate.countDown();
        boolean finished = finishGate.await(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(finished).isTrue();
        assertThat(errors).isEmpty();
        assertThat(successCount.get()).isEqualTo(1);
        assertThat(rejectedCount.get()).isEqualTo(1);

        // Verify database state: doctor is claimed by exactly the winning user
        Doctor reloaded = doctorRepository.findById(savedDoctor.getId()).orElseThrow();
        Long winnerId = successfulProfiles.get(0).getUserId();
        assertThat(reloaded.getUserId()).isEqualTo(winnerId);

        // Verify losing user does not have a linked doctor
        Long loserId = winnerId.equals(user1.getId()) ? user2.getId() : user1.getId();
        assertThat(doctorRepository.findByUserId(loserId)).isEmpty();
    }

    @Test
    @DisplayName("Hospital Linking Concurrency: Pessimistic lock serializes concurrent claims, exactly 1 succeeds")
    void testConcurrentHospitalAccountLinking_OnlyOneSucceeds() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String regNumber = "HOSP-CONCUR-" + suffix;
        String email = "hospital.concur." + suffix + "@haemalink-test.org";
        String phone = "+91 87654 32109";

        // Create unlinked hospital record (user_id = null)
        Hospital hospital = new Hospital();
        hospital.setHospitalReferenceId("HOSP-" + suffix);
        hospital.setHospitalName("Metropolitan Concurrency Hospital");
        hospital.setRegNumber(regNumber);
        hospital.setEmail(email);
        hospital.setPhone(phone);
        hospital.setHospitalType("Government");
        hospital.setAddress("123 Clinical Way");
        hospital.setCity("Metropolis");
        hospital.setContactPerson("Chief Medical Officer");
        hospital.setBloodBankAvailable(true);
        hospital.setStatus(HospitalStatus.APPROVED);
        hospital.setUserId(null);
        Hospital savedHospital = hospitalRepository.saveAndFlush(hospital);
        createdHospitalIds.add(savedHospital.getId());

        // Create 2 independent hospital users
        User user1 = createTestUser("ROLE_HOSPITAL");
        User user2 = createTestUser("ROLE_HOSPITAL");

        HospitalLinkAccountRequestDto dto = new HospitalLinkAccountRequestDto(
                savedHospital.getHospitalReferenceId(),
                regNumber,
                email,
                phone
        );

        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        CountDownLatch finishGate = new CountDownLatch(threads);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger rejectedCount = new AtomicInteger(0);
        List<HospitalProfileDto> successfulProfiles = Collections.synchronizedList(new ArrayList<>());
        List<Throwable> errors = Collections.synchronizedList(new ArrayList<>());

        User[] users = new User[]{user1, user2};
        for (int i = 0; i < threads; i++) {
            final User candidateUser = users[i];
            executor.submit(() -> {
                try {
                    startGate.await();
                    HospitalProfileDto profile = hospitalService.linkHospitalAccount(candidateUser.getId(), dto);
                    successCount.incrementAndGet();
                    successfulProfiles.add(profile);
                } catch (ForbiddenOperationException e) {
                    rejectedCount.incrementAndGet();
                } catch (Throwable t) {
                    errors.add(t);
                } finally {
                    finishGate.countDown();
                }
            });
        }

        // Release threads simultaneously
        startGate.countDown();
        boolean finished = finishGate.await(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(finished).isTrue();
        assertThat(errors).isEmpty();
        assertThat(successCount.get()).isEqualTo(1);
        assertThat(rejectedCount.get()).isEqualTo(1);

        // Verify database state: hospital is claimed by exactly the winning user
        Hospital reloaded = hospitalRepository.findById(savedHospital.getId()).orElseThrow();
        Long winnerId = successfulProfiles.get(0).getUserId();
        assertThat(reloaded.getUserId()).isEqualTo(winnerId);

        // Verify losing user does not have a linked hospital
        Long loserId = winnerId.equals(user1.getId()) ? user2.getId() : user1.getId();
        assertThat(hospitalRepository.findByUserId(loserId)).isEmpty();
    }
}
