package com.haemalink.backend.dto.inventory;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * Intake payload for creating or updating a blood bank inventory batch.
 */
public class BloodInventoryRequestDto {

    @NotBlank(message = "Hospital reference identifier is required.")
    private String hospitalReferenceId;

    @NotBlank(message = "Blood group (e.g. A+, B-, O+) is required.")
    private String bloodGroup;

    @NotBlank(message = "Component type (e.g. WHOLE_BLOOD, PRBC, PLATELETS, PLASMA) is required.")
    private String componentType;

    @NotNull(message = "Available units cannot be null.")
    @Min(value = 0, message = "Available units cannot be negative.")
    private Integer units;

    private LocalDate collectionDate;

    @NotNull(message = "Expiry date is required.")
    private LocalDate expiryDate;

    private String storageLocation;

    private String operatorName;

    public BloodInventoryRequestDto() {
    }

    public BloodInventoryRequestDto(String hospitalReferenceId, String bloodGroup, String componentType,
                                    Integer units, LocalDate collectionDate, LocalDate expiryDate,
                                    String storageLocation, String operatorName) {
        this.hospitalReferenceId = hospitalReferenceId;
        this.bloodGroup = bloodGroup;
        this.componentType = componentType;
        this.units = units;
        this.collectionDate = collectionDate;
        this.expiryDate = expiryDate;
        this.storageLocation = storageLocation;
        this.operatorName = operatorName;
    }

    public String getHospitalReferenceId() {
        return hospitalReferenceId;
    }

    public void setHospitalReferenceId(String hospitalReferenceId) {
        this.hospitalReferenceId = hospitalReferenceId;
    }

    public String getBloodGroup() {
        return bloodGroup;
    }

    public void setBloodGroup(String bloodGroup) {
        this.bloodGroup = bloodGroup;
    }

    public String getComponentType() {
        return componentType;
    }

    public void setComponentType(String componentType) {
        this.componentType = componentType;
    }

    public Integer getUnits() {
        return units;
    }

    public void setUnits(Integer units) {
        this.units = units;
    }

    public LocalDate getCollectionDate() {
        return collectionDate;
    }

    public void setCollectionDate(LocalDate collectionDate) {
        this.collectionDate = collectionDate;
    }

    public LocalDate getExpiryDate() {
        return expiryDate;
    }

    public void setExpiryDate(LocalDate expiryDate) {
        this.expiryDate = expiryDate;
    }

    public String getStorageLocation() {
        return storageLocation;
    }

    public void setStorageLocation(String storageLocation) {
        this.storageLocation = storageLocation;
    }

    public String getOperatorName() {
        return operatorName;
    }

    public void setOperatorName(String operatorName) {
        this.operatorName = operatorName;
    }
}
