package com.haemalink.backend.dto;

import com.haemalink.backend.model.HospitalStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class AdminHospitalReviewDto {

    @NotNull(message = "A valid hospital status decision is required (APPROVED, REJECTED, SUSPENDED)")
    private HospitalStatus decision;

    @Size(max = 500, message = "Reviewer notes cannot exceed 500 characters")
    private String notes;

    private String operatorName;

    public HospitalStatus getDecision() {
        return decision;
    }

    public void setDecision(HospitalStatus decision) {
        this.decision = decision;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public String getOperatorName() {
        return operatorName;
    }

    public void setOperatorName(String operatorName) {
        this.operatorName = operatorName;
    }
}
