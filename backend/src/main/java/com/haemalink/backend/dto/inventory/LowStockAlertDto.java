package com.haemalink.backend.dto.inventory;

import com.haemalink.backend.model.BloodComponentType;

/**
 * Alert DTO representing low or depleted stock for a blood group/component at an accredited facility.
 */
public class LowStockAlertDto {

    private String hospitalReferenceId;
    private String hospitalName;
    private String hospitalCity;
    private String bloodGroup;
    private BloodComponentType componentType;
    private String componentDisplayName;
    private int availableUnits;
    private int threshold;
    private String alertLevel; // CRITICAL (0 units) or WARNING (<= threshold)

    public LowStockAlertDto() {
    }

    public LowStockAlertDto(String hospitalReferenceId, String hospitalName, String hospitalCity,
                            String bloodGroup, BloodComponentType componentType,
                            int availableUnits, int threshold) {
        this.hospitalReferenceId = hospitalReferenceId;
        this.hospitalName = hospitalName;
        this.hospitalCity = hospitalCity;
        this.bloodGroup = bloodGroup;
        this.componentType = componentType;
        this.componentDisplayName = componentType != null ? componentType.getDisplayName() : null;
        this.availableUnits = availableUnits;
        this.threshold = threshold;
        this.alertLevel = availableUnits == 0 ? "CRITICAL" : "WARNING";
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

    public String getHospitalCity() {
        return hospitalCity;
    }

    public void setHospitalCity(String hospitalCity) {
        this.hospitalCity = hospitalCity;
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

    public int getThreshold() {
        return threshold;
    }

    public void setThreshold(int threshold) {
        this.threshold = threshold;
    }

    public String getAlertLevel() {
        return alertLevel;
    }

    public void setAlertLevel(String alertLevel) {
        this.alertLevel = alertLevel;
    }
}
