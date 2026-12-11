package com.haemalink.backend.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Permitted status update for a blood request assigned to or owned by an authenticated hospital.
 */
public class HospitalRequestStatusUpdateDto {

    @NotBlank(message = "Request status is required")
    private String status;

    private String notes;

    public HospitalRequestStatusUpdateDto() {
    }

    public HospitalRequestStatusUpdateDto(String status, String notes) {
        this.status = status;
        this.notes = notes;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }
}
