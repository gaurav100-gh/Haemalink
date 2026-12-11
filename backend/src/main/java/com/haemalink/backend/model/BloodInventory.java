package com.haemalink.backend.model;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Blood bank inventory record representing tested and verified component stock
 * held at an accredited partner hospital.
 */
@Entity
@Table(name = "blood_inventories", indexes = {
    @Index(name = "idx_blood_inv_hospital", columnList = "hospital_id"),
    @Index(name = "idx_blood_inv_group_comp", columnList = "blood_group, component_type"),
    @Index(name = "idx_blood_inv_status", columnList = "status"),
    @Index(name = "idx_blood_inv_expiry", columnList = "expiry_date")
})
public class BloodInventory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "inventory_reference_id", nullable = false, unique = true, length = 32)
    private String inventoryReferenceId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "hospital_id", nullable = false)
    private Hospital hospital;

    @Column(name = "actor_user_id")
    private Long actorUserId;

    @Column(name = "blood_group", nullable = false, length = 10)
    private String bloodGroup;

    @Enumerated(EnumType.STRING)
    @Column(name = "component_type", nullable = false, length = 30)
    private BloodComponentType componentType;

    @Column(name = "available_units", nullable = false)
    private Integer availableUnits = 0;

    @Column(name = "collection_date", nullable = false)
    private LocalDate collectionDate;

    @Column(name = "expiry_date", nullable = false)
    private LocalDate expiryDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private InventoryStatus status = InventoryStatus.AVAILABLE;

    @Column(name = "storage_location", length = 500)
    private String storageLocation;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public BloodInventory() {
    }

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
        if (this.updatedAt == null) {
            this.updatedAt = LocalDateTime.now();
        }
        if (this.inventoryReferenceId == null || this.inventoryReferenceId.trim().isEmpty()) {
            this.inventoryReferenceId = "INV-" + (1000 + (int) (Math.random() * 9000));
        }
        syncExpiryStatus();
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
        syncExpiryStatus();
    }

    /**
     * Checks if the batch has passed its expiration date.
     */
    public boolean isExpired() {
        return expiryDate != null && expiryDate.isBefore(LocalDate.now());
    }

    /**
     * Synchronizes status to EXPIRED if past expiry date and was previously AVAILABLE or RESERVED.
     */
    public void syncExpiryStatus() {
        if (isExpired() && (status == InventoryStatus.AVAILABLE || status == InventoryStatus.RESERVED)) {
            this.status = InventoryStatus.EXPIRED;
        }
    }

    /**
     * Determines if this batch is clinically available for transfusion allocation.
     */
    public boolean isEffectivelyAvailable() {
        return status == InventoryStatus.AVAILABLE && availableUnits != null && availableUnits > 0 && !isExpired();
    }

    // Getters and Setters

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getInventoryReferenceId() {
        return inventoryReferenceId;
    }

    public void setInventoryReferenceId(String inventoryReferenceId) {
        this.inventoryReferenceId = inventoryReferenceId;
    }

    public Hospital getHospital() {
        return hospital;
    }

    public void setHospital(Hospital hospital) {
        this.hospital = hospital;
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

    public Long getActorUserId() {
        return actorUserId;
    }

    public void setActorUserId(Long actorUserId) {
        this.actorUserId = actorUserId;
    }
}
