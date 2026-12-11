package com.haemalink.backend.dto.inventory;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Payload for changing status of an inventory batch (e.g. AVAILABLE, RESERVED, DISCARDED, TRANSFUSED).
 */
public class InventoryStatusUpdateDto {

    @NotBlank(message = "New inventory status is required.")
    private String status;

    @NotBlank(message = "Reason for status transition is required.")
    @Size(max = 500, message = "Reason cannot exceed 500 characters.")
    private String reason;

    private String operatorName;

    public InventoryStatusUpdateDto() {
    }

    public InventoryStatusUpdateDto(String status, String reason, String operatorName) {
        this.status = status;
        this.reason = reason;
        this.operatorName = operatorName;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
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
