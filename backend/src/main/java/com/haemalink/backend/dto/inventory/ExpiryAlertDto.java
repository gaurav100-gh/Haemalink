package com.haemalink.backend.dto.inventory;

import com.haemalink.backend.model.BloodComponentType;
import com.haemalink.backend.model.InventoryStatus;

import java.time.LocalDate;

/**
 * Alert DTO for inventory batches expiring soon or already expired.
 */
public class ExpiryAlertDto {

    private String inventoryReferenceId;
    private String hospitalReferenceId;
    private String hospitalName;
    private String bloodGroup;
    private BloodComponentType componentType;
    private String componentDisplayName;
    private int availableUnits;
    private LocalDate expiryDate;
    private long daysUntilExpiry;
    private InventoryStatus status;
    private String alertLevel; // EXPIRED, URGENT (<= 3 days), WARNING (<= 7 days)

    public ExpiryAlertDto() {
    }

    public ExpiryAlertDto(String inventoryReferenceId, String hospitalReferenceId, String hospitalName,
                          String bloodGroup, BloodComponentType componentType, int availableUnits,
                          LocalDate expiryDate, long daysUntilExpiry, InventoryStatus status) {
        this.inventoryReferenceId = inventoryReferenceId;
        this.hospitalReferenceId = hospitalReferenceId;
        this.hospitalName = hospitalName;
        this.bloodGroup = bloodGroup;
        this.componentType = componentType;
        this.componentDisplayName = componentType != null ? componentType.getDisplayName() : null;
        this.availableUnits = availableUnits;
        this.expiryDate = expiryDate;
        this.daysUntilExpiry = daysUntilExpiry;
        this.status = status;
        if (daysUntilExpiry < 0 || status == InventoryStatus.EXPIRED) {
            this.alertLevel = "EXPIRED";
        } else if (daysUntilExpiry <= 3) {
            this.alertLevel = "URGENT";
        } else {
            this.alertLevel = "WARNING";
        }
    }

    public String getInventoryReferenceId() {
        return inventoryReferenceId;
    }

    public void setInventoryReferenceId(String inventoryReferenceId) {
        this.inventoryReferenceId = inventoryReferenceId;
    }

    public String getHospitalReferenceId() {
        return hospitalReferenceId;
    }

    public void setHospitalReferenceId(String hospitalReferenceId) {
        this.hospitalReferenceId = hospitalReferenceId;
    }

    public String getHospitalName() {
        return hospitalName;
    }

    public void setHospitalName(String hospitalName) {
        this.hospitalName = hospitalName;
    }

    public String getBloodGroup() {
        return bloodGroup;
    }

    public void setBloodGroup(String bloodGroup) {
        this.bloodGroup = bloodGroup;
    }

    public BloodComponentType getComponentType() {
        return componentType;
    }

    public void setComponentType(BloodComponentType componentType) {
        this.componentType = componentType;
        this.componentDisplayName = componentType != null ? componentType.getDisplayName() : null;
    }

    public String getComponentDisplayName() {
        return componentDisplayName;
    }

    public void setComponentDisplayName(String componentDisplayName) {
        this.componentDisplayName = componentDisplayName;
    }

    public int getAvailableUnits() {
        return availableUnits;
    }

    public void setAvailableUnits(int availableUnits) {
        this.availableUnits = availableUnits;
    }

    public LocalDate getExpiryDate() {
        return expiryDate;
    }

    public void setExpiryDate(LocalDate expiryDate) {
        this.expiryDate = expiryDate;
    }

    public long getDaysUntilExpiry() {
        return daysUntilExpiry;
    }

    public void setDaysUntilExpiry(long daysUntilExpiry) {
        this.daysUntilExpiry = daysUntilExpiry;
    }

    public InventoryStatus getStatus() {
        return status;
    }

    public void setStatus(InventoryStatus status) {
        this.status = status;
    }

    public String getAlertLevel() {
        return alertLevel;
    }

    public void setAlertLevel(String alertLevel) {
        this.alertLevel = alertLevel;
    }
}
