package com.haemalink.backend.service;

import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.repository.DonorRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Donor availability management.
 *
 * <p><strong>No HTTP endpoint is exposed in this phase.</strong> Changing
 * availability requires proof that the caller owns the donor record, and a
 * reference id plus email is not acceptable proof. The public self-service
 * endpoint is therefore deferred until donor authentication / verified OTP
 * exists. Until then this service can only be invoked with an already
 * authenticated donor reference, which nothing in the current unauthenticated
 * API can supply.</p>
 */
@Service
public class DonorAvailabilityService {

    /** Values a donor may set for themselves. */
    public static final List<String> SELF_SERVICE_VALUES = List.of(
            "Available Now",
            "Available this Weekend",
            "Temporarily Unavailable"
    );

    /**
     * Legacy value still present in existing rows. It stays readable but can no
     * longer be self-assigned, because it describes a clinical judgement.
     */
    public static final String LEGACY_TEMPORARILY_INELIGIBLE = "Temporarily Ineligible";

    private final DonorRepository donorRepository;

    public DonorAvailabilityService(DonorRepository donorRepository) {
        this.donorRepository = donorRepository;
    }

    public static boolean isSelfServiceValue(String value) {
        return value != null && SELF_SERVICE_VALUES.contains(value.trim());
    }

    /**
     * Updates availability on behalf of an authenticated donor user.
     *
     * @param donor     the resolved linked donor record
     * @param newStatus one of {@link #SELF_SERVICE_VALUES}
     * @param userId    the authenticated user ID for actor attribution
     */
    @Transactional
    public Donor updateAvailabilityForUser(Donor donor, String newStatus, Long userId) {
        if (donor == null) {
            throw new ForbiddenOperationException("No linked donor profile found for authenticated user.");
        }

        if (!isSelfServiceValue(newStatus)) {
            throw new IllegalArgumentException(
                    "Unsupported availability status. Allowed values: "
                            + String.join(", ", SELF_SERVICE_VALUES));
        }

        // Availability is deliberately independent of medical verification status.
        donor.setAvailabilityStatus(newStatus.trim());
        donor.setAvailabilityUpdatedAt(LocalDateTime.now());
        donor.setActorUserId(userId);
        return donorRepository.save(donor);
    }

    /**
     * Updates availability on behalf of an authenticated donor.
     *
     * @param authenticatedDonorReferenceId reference id resolved from the caller's
     *                                      verified session/OTP; never taken from
     *                                      the request body
     * @param donorReferenceId              donor whose availability is being changed
     * @param newStatus                     one of {@link #SELF_SERVICE_VALUES}
     */
    @Transactional
    public Donor updateAvailability(String authenticatedDonorReferenceId,
                                    String donorReferenceId,
                                    String newStatus) {

        if (authenticatedDonorReferenceId == null
                || authenticatedDonorReferenceId.trim().isEmpty()
                || donorReferenceId == null
                || !authenticatedDonorReferenceId.trim().equals(donorReferenceId)) {
            throw new ForbiddenOperationException(
                    "Availability changes require an authenticated donor session.");
        }

        if (!isSelfServiceValue(newStatus)) {
            throw new IllegalArgumentException(
                    "Unsupported availability status. Allowed values: "
                            + String.join(", ", SELF_SERVICE_VALUES));
        }

        Donor donor = donorRepository.findByDonorReferenceId(donorReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Donor not found with reference " + donorReferenceId));

        // Availability is deliberately independent of medical status.
        donor.setAvailabilityStatus(newStatus.trim());
        donor.setAvailabilityUpdatedAt(LocalDateTime.now());
        return donorRepository.save(donor);
    }
}
