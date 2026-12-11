package com.haemalink.backend.dto.inventory;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Payload for explicit, audited stock adjustments on an inventory batch.
 */
public class StockAdjustmentDto {

    @NotNull(message = "New units count is required.")
    @Min(value = 0, message = "Available units cannot be negative.")
    private Integer newUnits;

    @NotBlank(message = "Clinical / operational justification reason is required.")
    @Size(max = 500, message = "Reason cannot exceed 500 characters.")
    private String reason;

    private String operatorName;

    public StockAdjustmentDto() {
    }

    public StockAdjustmentDto(Integer newUnits, String reason, String operatorName) {
        this.newUnits = newUnits;
        this.reason = reason;
        this.operatorName = operatorName;
    }

    public Integer getNewUnits() {
        return newUnits;
    }

    public void setNewUnits(Integer newUnits) {
        this.newUnits = newUnits;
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
