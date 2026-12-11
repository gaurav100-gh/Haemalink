package com.haemalink.backend.model;

/**
 * Standard blood component categories for clinical transfusion medicine.
 */
public enum BloodComponentType {
    WHOLE_BLOOD("Whole Blood"),
    PRBC("Packed Red Blood Cells"),
    PLATELETS("Platelets"),
    PLASMA("Fresh Frozen Plasma");

    private final String displayName;

    BloodComponentType(String displayName) {
        this.displayName = displayName;
    }

    public String getDisplayName() {
        return displayName;
    }

    public static BloodComponentType from(String value) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException("Blood component type cannot be null or empty.");
        }
        String normalized = value.trim().toUpperCase().replace(" ", "_");
        for (BloodComponentType type : values()) {
            if (type.name().equalsIgnoreCase(normalized) || type.displayName.equalsIgnoreCase(value.trim())) {
                return type;
            }
        }
        if (normalized.equals("PACKED_RED_BLOOD_CELLS") || normalized.equals("RED_BLOOD_CELLS") || normalized.equals("RBC")) {
            return PRBC;
        }
        if (normalized.equals("FRESH_FROZEN_PLASMA") || normalized.equals("FFP")) {
            return PLASMA;
        }
        throw new IllegalArgumentException("Invalid blood component type '" + value + "'. Accepted values: WHOLE_BLOOD, PRBC, PLATELETS, PLASMA");
    }
}
