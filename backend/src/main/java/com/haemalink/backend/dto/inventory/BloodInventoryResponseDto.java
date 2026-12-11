package com.haemalink.backend.dto.inventory;

import com.haemalink.backend.model.BloodComponentType;
import com.haemalink.backend.model.BloodInventory;
import com.haemalink.backend.model.InventoryStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * Public and administrative DTO for blood bank inventory records.
 * Strictly omits all personal donor and patient information.
 */
public class BloodInventoryResponseDto {

    private String inventoryReferenceId;
    private String hospitalReferenceId;
    private String hospitalName;
    private String hospitalCity;
    private String bloodGroup;
    private BloodComponentType componentType;
    private String componentDisplayName;
    private Integer availableUnits;
    private LocalDate collectionDate;
    private LocalDate expiryDate;
    private InventoryStatus status;
    private String statusDescription;
    private boolean isExpired;
    private boolean isExpiringSoon;
    private long daysUntilExpiry;
    private String storageLocation;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public BloodInventoryResponseDto() {
    }

    public static BloodInventoryResponseDto fromEntity(BloodInventory entity) {
        if (entity == null) return null;
        BloodInventoryResponseDto dto = new BloodInventoryResponseDto();
        dto.setInventoryReferenceId(entity.getInventoryReferenceId());

        if (entity.getHospital() != null) {
            dto.setHospitalReferenceId(entity.getHospital().getHospitalReferenceId());
            dto.setHospitalName(entity.getHospital().getHospitalName());
            dto.setHospitalCity(entity.getHospital().getCity());
        }

        dto.setBloodGroup(entity.getBloodGroup());
        dto.setComponentType(entity.getComponentType());
        dto.setComponentDisplayName(entity.getComponentType() != null ? entity.getComponentType().getDisplayName() : null);
        dto.setAvailableUnits(entity.getAvailableUnits());
        dto.setCollectionDate(entity.getCollectionDate());
        dto.setExpiryDate(entity.getExpiryDate());
        dto.setStatus(entity.getStatus());
        dto.setStatusDescription(entity.getStatus() != null ? entity.getStatus().getDescription() : null);

        LocalDate today = LocalDate.now();
        boolean expired = entity.isExpired();
        dto.setExpired(expired);

        if (entity.getExpiryDate() != null) {
            long days = ChronoUnit.DAYS.between(today, entity.getExpiryDate());
            dto.setDaysUntilExpiry(days);
            dto.setExpiringSoon(!expired && days <= 7);
        } else {
            dto.setDaysUntilExpiry(0);
            dto.setExpiringSoon(false);
        }

        dto.setStorageLocation(entity.getStorageLocation());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setUpdatedAt(entity.getUpdatedAt());

        return dto;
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
    }

    public String getComponentDisplayName() {
        return componentDisplayName;
    }

    public void setComponentDisplayName(String componentDisplayName) {
        this.componentDisplayName = componentDisplayName;
    }

    public Integer getAvailableUnits() {
        return availableUnits;
    }

    public void setAvailableUnits(Integer availableUnits) {
        this.availableUnits = availableUnits;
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

    public InventoryStatus getStatus() {
        return status;
    }

    public void setStatus(InventoryStatus status) {
        this.status = status;
    }

    public String getStatusDescription() {
        return statusDescription;
    }

    public void setStatusDescription(String statusDescription) {
        this.statusDescription = statusDescription;
    }

    public boolean isExpired() {
        return isExpired;
    }

    public void setExpired(boolean expired) {
        isExpired = expired;
    }

    public boolean isExpiringSoon() {
        return isExpiringSoon;
    }

    public void setExpiringSoon(boolean expiringSoon) {
        isExpiringSoon = expiringSoon;
    }

    public long getDaysUntilExpiry() {
        return daysUntilExpiry;
    }

    public void setDaysUntilExpiry(long daysUntilExpiry) {
        this.daysUntilExpiry = daysUntilExpiry;
    }

    public String getStorageLocation() {
        return storageLocation;
    }

    public void setStorageLocation(String storageLocation) {
        this.storageLocation = storageLocation;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
