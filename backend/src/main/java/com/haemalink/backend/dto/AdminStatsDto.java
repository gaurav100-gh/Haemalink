package com.haemalink.backend.dto;

public class AdminStatsDto {

    // Donors
    private long totalDonors;
    private long approvedDonors;
    private long pendingVerificationDonors;
    private long deferredDonors;
    private long rejectedDonors;

    // Doctors
    private long totalDoctors;
    private long verifiedDoctors;
    private long pendingDoctors;
    private long suspendedDoctors;

    // Hospitals
    private long totalHospitals;
    private long approvedHospitals;
    private long pendingHospitals;
    private long rejectedHospitals;
    private long suspendedHospitals;

    // Blood Requests
    private long totalBloodRequests;
    private long pendingBloodRequests;
    private long fulfilledBloodRequests;
    private long criticalBloodRequests;

    // Audit logs
    private long totalAuditLogs;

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

    public long getPendingVerificationDonors() {
        return pendingVerificationDonors;
    }

    public void setPendingVerificationDonors(long pendingVerificationDonors) {
        this.pendingVerificationDonors = pendingVerificationDonors;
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

    public long getTotalBloodRequests() {
        return totalBloodRequests;
    }

    public void setTotalBloodRequests(long totalBloodRequests) {
        this.totalBloodRequests = totalBloodRequests;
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

    public long getTotalAuditLogs() {
        return totalAuditLogs;
    }

    public void setTotalAuditLogs(long totalAuditLogs) {
        this.totalAuditLogs = totalAuditLogs;
    }
}
