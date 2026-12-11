package com.haemalink.backend.dto.analytics;

/**
 * Generic aggregated key-count projection for group-by analytics queries.
 */
public class GroupCountDto {

    private String label;
    private Long count;

    public GroupCountDto() {
    }

    public GroupCountDto(String label, Long count) {
        this.label = label != null ? label : "Unknown";
        this.count = count != null ? count : 0L;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public Long getCount() {
        return count;
    }

    public void setCount(Long count) {
        this.count = count;
    }
}
