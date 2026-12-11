package com.haemalink.backend.model;

/**
 * Operational and clinical status of a blood bank inventory batch.
 */
public enum InventoryStatus {
    AVAILABLE("Available for Transfusion"),
    RESERVED("Reserved for Cross-Match"),
    EXPIRED("Expired"),
    TRANSFUSED("Transfused / Dispatched"),
    DISCARDED("Discarded");

    private final String description;

    InventoryStatus(String description) {
        this.description = description;
    }

    public String getDescription() {
        return description;
    }

    public static InventoryStatus from(String value) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException("Inventory status cannot be null or empty.");
        }
        String normalized = value.trim().toUpperCase().replace(" ", "_");
        for (InventoryStatus status : values()) {
            if (status.name().equalsIgnoreCase(normalized) || status.description.equalsIgnoreCase(value.trim())) {
                return status;
            }
        }
        throw new IllegalArgumentException("Invalid inventory status '" + value + "'. Accepted values: AVAILABLE, RESERVED, EXPIRED, TRANSFUSED, DISCARDED");
    }
}
