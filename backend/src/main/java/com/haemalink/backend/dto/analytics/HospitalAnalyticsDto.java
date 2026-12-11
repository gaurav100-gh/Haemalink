package com.haemalink.backend.dto.analytics;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Aggregated healthcare facility and accreditation status analytics.
 */
public class HospitalAnalyticsDto {

    private long totalHospitals;
    private long approvedHospitals;
    private long pendingHospitals;
    private long rejectedHospitals;
    private long suspendedHospitals;

    private List<GroupCountDto> hospitalsByType = new ArrayList<>();

    private LocalDateTime startDate;
    private LocalDateTime endDate;

    public HospitalAnalyticsDto() {
    }

    public long getTotalHospitals() {
        return totalHospitals;
    }

    public void setTotalHospitals(long totalHospitals) {
        this.totalHospitals = totalHospitals;
    }

    public long getApprovedHospitals() {
        return approvedHospitals;
    }

    public void setApprovedHospitals(long approvedHospitals) {
        this.approvedHospitals = approvedHospitals;
    }

    public long getPendingHospitals() {
        return pendingHospitals;
    }

    public void setPendingHospitals(long pendingHospitals) {
        this.pendingHospitals = pendingHospitals;
    }

    public long getRejectedHospitals() {
        return rejectedHospitals;
    }

    public void setRejectedHospitals(long rejectedHospitals) {
        this.rejectedHospitals = rejectedHospitals;
    }

    public long getSuspendedHospitals() {
        return suspendedHospitals;
    }

    public void setSuspendedHospitals(long suspendedHospitals) {
        this.suspendedHospitals = suspendedHospitals;
    }

    public List<GroupCountDto> getHospitalsByType() {
        return hospitalsByType;
    }

    public void setHospitalsByType(List<GroupCountDto> hospitalsByType) {
        this.hospitalsByType = hospitalsByType != null ? hospitalsByType : new ArrayList<>();
    }

    public LocalDateTime getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDateTime startDate) {
        this.startDate = startDate;
    }

    public LocalDateTime getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDateTime endDate) {
        this.endDate = endDate;
    }
}
