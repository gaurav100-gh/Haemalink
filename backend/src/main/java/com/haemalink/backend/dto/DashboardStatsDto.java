package com.haemalink.backend.dto;

/**
 * Aggregate counts displayed on the dashboard command center.
 * Every value is read directly from the MySQL registry.
 */
public class DashboardStatsDto {

    private long totalDonors;
    private long totalBloodRequests;
    private long totalHospitals;
    private long pendingBloodRequests;
    private long fulfilledBloodRequests;
    private long criticalBloodRequests;
    private long eligibleDonors;
    private long pendingVerificationDonors;

    public DashboardStatsDto() {
    }

    public DashboardStatsDto(long totalDonors,
                             long totalBloodRequests,
                             long totalHospitals,
                             long pendingBloodRequests,
                             long fulfilledBloodRequests,
                             long criticalBloodRequests) {
        this(totalDonors, totalBloodRequests, totalHospitals,
                pendingBloodRequests, fulfilledBloodRequests, criticalBloodRequests, 0L, 0L);
    }

    public DashboardStatsDto(long totalDonors,
                             long totalBloodRequests,
                             long totalHospitals,
                             long pendingBloodRequests,
                             long fulfilledBloodRequests,
                             long criticalBloodRequests,
                             long eligibleDonors,
                             long pendingVerificationDonors) {
        this.totalDonors = totalDonors;
        this.totalBloodRequests = totalBloodRequests;
        this.totalHospitals = totalHospitals;
        this.pendingBloodRequests = pendingBloodRequests;
        this.fulfilledBloodRequests = fulfilledBloodRequests;
        this.criticalBloodRequests = criticalBloodRequests;
        this.eligibleDonors = eligibleDonors;
        this.pendingVerificationDonors = pendingVerificationDonors;
    }

    public long getTotalDonors() {
        return totalDonors;
    }

    public void setTotalDonors(long totalDonors) {
        this.totalDonors = totalDonors;
    }

    public long getTotalBloodRequests() {
        return totalBloodRequests;
    }

    public void setTotalBloodRequests(long totalBloodRequests) {
        this.totalBloodRequests = totalBloodRequests;
    }

    public long getTotalHospitals() {
        return totalHospitals;
    }

    public void setTotalHospitals(long totalHospitals) {
        this.totalHospitals = totalHospitals;
    }

    public long getPendingBloodRequests() {
        return pendingBloodRequests;
    }

    public void setPendingBloodRequests(long pendingBloodRequests) {
        this.pendingBloodRequests = pendingBloodRequests;
    }

    public long getFulfilledBloodRequests() {
        return fulfilledBloodRequests;
    }

    public void setFulfilledBloodRequests(long fulfilledBloodRequests) {
        this.fulfilledBloodRequests = fulfilledBloodRequests;
    }

    public long getCriticalBloodRequests() {
        return criticalBloodRequests;
    }

    public void setCriticalBloodRequests(long criticalBloodRequests) {
        this.criticalBloodRequests = criticalBloodRequests;
    }

    public long getEligibleDonors() {
        return eligibleDonors;
    }

    public void setEligibleDonors(long eligibleDonors) {
        this.eligibleDonors = eligibleDonors;
    }

    public long getPendingVerificationDonors() {
        return pendingVerificationDonors;
    }

    public void setPendingVerificationDonors(long pendingVerificationDonors) {
        this.pendingVerificationDonors = pendingVerificationDonors;
    }
}
