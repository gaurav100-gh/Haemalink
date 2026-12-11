package com.haemalink.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AdminDonorRevealRequestDto {

    @NotBlank(message = "Operator name is required to reveal donor contact details")
    private String operatorName;

    @NotBlank(message = "A justification reason is required for healthcare audit tracking")
    @Size(max = 500, message = "Reason cannot exceed 500 characters")
    private String reason;

    public String getOperatorName() {
        return operatorName;
    }

    public void setOperatorName(String operatorName) {
        this.operatorName = operatorName;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }
}
