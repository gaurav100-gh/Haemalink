package com.haemalink.backend.dto.analytics;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Aggregated clinician onboarding and medical council verification analytics.
 */
public class DoctorAnalyticsDto {

    private long totalDoctors;
    private long verifiedDoctors;
    private long pendingDoctors;
    private long suspendedDoctors;

    private List<GroupCountDto> doctorsBySpecialization = new ArrayList<>();

    private LocalDateTime startDate;
    private LocalDateTime endDate;

    public DoctorAnalyticsDto() {
    }

    public long getTotalDoctors() {
        return totalDoctors;
    }

    public void setTotalDoctors(long totalDoctors) {
        this.totalDoctors = totalDoctors;
    }

    public long getVerifiedDoctors() {
        return verifiedDoctors;
    }

    public void setVerifiedDoctors(long verifiedDoctors) {
        this.verifiedDoctors = verifiedDoctors;
    }

    public long getPendingDoctors() {
        return pendingDoctors;
    }

    public void setPendingDoctors(long pendingDoctors) {
        this.pendingDoctors = pendingDoctors;
    }

    public long getSuspendedDoctors() {
        return suspendedDoctors;
    }

    public void setSuspendedDoctors(long suspendedDoctors) {
        this.suspendedDoctors = suspendedDoctors;
    }

    public List<GroupCountDto> getDoctorsBySpecialization() {
        return doctorsBySpecialization;
    }

    public void setDoctorsBySpecialization(List<GroupCountDto> doctorsBySpecialization) {
        this.doctorsBySpecialization = doctorsBySpecialization != null ? doctorsBySpecialization : new ArrayList<>();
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
