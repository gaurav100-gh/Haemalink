package com.haemalink.backend.service;

import com.haemalink.backend.dto.DoctorRegistrationDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.support.TestDonors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Availability management logic. No HTTP endpoint exists in this phase, so the
 * tests exercise the service directly with an authenticated donor reference.
 */
@SpringBootTest
@Transactional
class DonorAvailabilityServiceTest {

    @Autowired
    private DonorAvailabilityService availabilityService;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private DoctorService doctorService;

    private Donor createDonor(String availability) {
        return donorRepository.saveAndFlush(TestDonors.newDonor(availability));
    }

    private Doctor createVerifiedDoctor() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        DoctorRegistrationDto dto = new DoctorRegistrationDto();
        dto.setFullName("Dr. Availability Test");
        dto.setEmail("doctor.availability." + suffix + "@haemalink-test.org");
        dto.setPhone("+91 98765 43210");
        dto.setRegNumber("MCI-AVL-" + suffix);
        dto.setSpecialization("Hematology");

        Doctor doctor = doctorService.registerDoctor(dto);
        return doctorService.verifyDoctor(doctor.getDoctorReferenceId());
    }

    @Test
    void authenticatedDonorCanUpdateAvailability() {
        Donor donor = createDonor("Available Now");

        Donor updated = availabilityService.updateAvailability(
                donor.getDonorReferenceId(),
                donor.getDonorReferenceId(),
                "Available this Weekend");

        assertThat(updated.getAvailabilityStatus()).isEqualTo("Available this Weekend");
        assertThat(updated.getAvailabilityUpdatedAt()).isNotNull();

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getAvailabilityStatus()).isEqualTo("Available this Weekend");
        assertThat(reloaded.getAvailabilityUpdatedAt()).isNotNull();
    }

    @Test
    void unsupportedAvailabilityValueIsRejected() {
        Donor donor = createDonor("Available Now");

        assertThatThrownBy(() -> availabilityService.updateAvailability(
                donor.getDonorReferenceId(),
                donor.getDonorReferenceId(),
                "Available Whenever"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsupported availability status");

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getAvailabilityStatus()).isEqualTo("Available Now");
    }

    @Test
    void legacyClinicalStatusCannotBeSelfAssigned() {
        Donor donor = createDonor("Available Now");

        assertThat(DonorAvailabilityService.isSelfServiceValue("Temporarily Ineligible")).isFalse();

        assertThatThrownBy(() -> availabilityService.updateAvailability(
                donor.getDonorReferenceId(),
                donor.getDonorReferenceId(),
                "Temporarily Ineligible"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void updateRequiresMatchingAuthenticatedDonor() {
        Donor donor = createDonor("Available Now");

        assertThatThrownBy(() -> availabilityService.updateAvailability(
                "DNR-SOMEONE-ELSE",
                donor.getDonorReferenceId(),
                "Available this Weekend"))
                .isInstanceOf(ForbiddenOperationException.class);

        assertThatThrownBy(() -> availabilityService.updateAvailability(
                null,
                donor.getDonorReferenceId(),
                "Available this Weekend"))
                .isInstanceOf(ForbiddenOperationException.class);

        Donor reloaded = donorRepository.findById(donor.getId()).orElseThrow();
        assertThat(reloaded.getAvailabilityStatus()).isEqualTo("Available Now");
        assertThat(reloaded.getAvailabilityUpdatedAt()).isNull();
    }

    @Test
    void availabilityChangeNeverAltersMedicalStatus() {
        Donor donor = createDonor("Available Now");
        Doctor doctor = createVerifiedDoctor();

        donor.setMedicalStatus(DonorMedicalStatus.APPROVED);
        donor.setMedicalReviewedBy(doctor.getId());
        donorRepository.saveAndFlush(donor);

        Donor updated = availabilityService.updateAvailability(
                donor.getDonorReferenceId(),
                donor.getDonorReferenceId(),
                "Temporarily Unavailable");

        assertThat(updated.getMedicalStatus()).isEqualTo(DonorMedicalStatus.APPROVED);
        assertThat(updated.getMedicalReviewedBy()).isEqualTo(doctor.getId());
        assertThat(updated.getAvailabilityStatus()).isEqualTo("Temporarily Unavailable");
    }
}
