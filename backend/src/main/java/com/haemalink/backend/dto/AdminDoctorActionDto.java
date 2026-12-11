package com.haemalink.backend.dto;

import com.haemalink.backend.model.DoctorStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class AdminDoctorActionDto {

    @NotNull(message = "A target doctor status is required (VERIFIED, SUSPENDED)")
    private DoctorStatus targetStatus;

    @Size(max = 500, message = "Reason cannot exceed 500 characters")
    private String reason;

    private String operatorName;

    public DoctorStatus getTargetStatus() {
        return targetStatus;
    }

    public void setTargetStatus(DoctorStatus targetStatus) {
        this.targetStatus = targetStatus;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public String getOperatorName() {
        return operatorName;
    }

    public void setOperatorName(String operatorName) {
        this.operatorName = operatorName;
    }
}
