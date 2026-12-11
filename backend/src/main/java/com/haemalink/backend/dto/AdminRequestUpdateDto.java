package com.haemalink.backend.dto;

import jakarta.validation.constraints.Size;

public class AdminRequestUpdateDto {

    private String status;
    private String priority;

    @Size(max = 500, message = "Notes cannot exceed 500 characters")
    private String notes;

    private String operatorName;

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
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
