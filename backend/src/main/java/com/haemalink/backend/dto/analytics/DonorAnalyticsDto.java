package com.haemalink.backend.dto.analytics;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Aggregated donor demographic and medical verification analytics.
 * Strictly omits all personally identifiable information (phone, email, medical notes).
 */
public class DonorAnalyticsDto {

    private long totalDonors;
    private long approvedDonors;
    private long unverifiedDonors;
    private long deferredDonors;
    private long rejectedDonors;

    private List<GroupCountDto> donorsByBloodGroup = new ArrayList<>();
    private List<GroupCountDto> donorsByCity = new ArrayList<>();
    private List<GroupCountDto> donorsByAvailability = new ArrayList<>();

    private LocalDateTime startDate;
    private LocalDateTime endDate;

    public DonorAnalyticsDto() {
    }

    public long getTotalDonors() {
        return totalDonors;
    }

    public void setTotalDonors(long totalDonors) {
        this.totalDonors = totalDonors;
    }

    public long getApprovedDonors() {
        return approvedDonors;
    }

    public void setApprovedDonors(long approvedDonors) {
        this.approvedDonors = approvedDonors;
    }

    public long getUnverifiedDonors() {
        return unverifiedDonors;
    }

    public void setUnverifiedDonors(long unverifiedDonors) {
        this.unverifiedDonors = unverifiedDonors;
    }

    public long getDeferredDonors() {
        return deferredDonors;
    }

    public void setDeferredDonors(long deferredDonors) {
        this.deferredDonors = deferredDonors;
    }

    public long getRejectedDonors() {
        return rejectedDonors;
    }

    public void setRejectedDonors(long rejectedDonors) {
        this.rejectedDonors = rejectedDonors;
    }

    public List<GroupCountDto> getDonorsByBloodGroup() {
        return donorsByBloodGroup;
    }

    public void setDonorsByBloodGroup(List<GroupCountDto> donorsByBloodGroup) {
        this.donorsByBloodGroup = donorsByBloodGroup != null ? donorsByBloodGroup : new ArrayList<>();
    }

    public List<GroupCountDto> getDonorsByCity() {
        return donorsByCity;
    }

    public void setDonorsByCity(List<GroupCountDto> donorsByCity) {
        this.donorsByCity = donorsByCity != null ? donorsByCity : new ArrayList<>();
    }

    public List<GroupCountDto> getDonorsByAvailability() {
        return donorsByAvailability;
    }

    public void setDonorsByAvailability(List<GroupCountDto> donorsByAvailability) {
        this.donorsByAvailability = donorsByAvailability != null ? donorsByAvailability : new ArrayList<>();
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
