package com.haemalink.backend.dto;

import com.haemalink.backend.model.VerificationDecision;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A single medical verification decision submitted by a doctor.
 *
 * <p>There is no default and no inference: the decision must be supplied
 * explicitly, and no rule engine ever produces one automatically.</p>
 */
public class DonorVerificationRequestDto {

    @NotNull(message = "A verification decision is required")
    private VerificationDecision decision;

    @Size(max = 500, message = "Clinical notes cannot exceed 500 characters")
    private String notes;

    public VerificationDecision getDecision() {
        return decision;
    }

    public void setDecision(VerificationDecision decision) {
        this.decision = decision;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }
}
