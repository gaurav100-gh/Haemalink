package com.haemalink.backend.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Payload for authenticated self-service donor availability updates.
 */
public class DonorAvailabilityUpdateDto {

    @NotBlank(message = "Availability status is required.")
    private String availabilityStatus;

    public DonorAvailabilityUpdateDto() {
    }

    public DonorAvailabilityUpdateDto(String availabilityStatus) {
        this.availabilityStatus = availabilityStatus;
    }

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public void setAvailabilityStatus(String availabilityStatus) {
        this.availabilityStatus = availabilityStatus;
    }
}
