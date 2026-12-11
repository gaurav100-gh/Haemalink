package com.haemalink.backend.dto.analytics;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Aggregated blood request lifecycle, urgency, and volume analytics.
 */
public class BloodRequestAnalyticsDto {

    private long totalRequests;
    private long fulfilledRequests;
    private long pendingRequests;
    private long criticalRequests;
    private long cancelledRequests;
    private long totalUnitsRequired;

    private List<GroupCountDto> requestsByStatus = new ArrayList<>();
    private List<GroupCountDto> requestsByBloodGroup = new ArrayList<>();

    private LocalDateTime startDate;
    private LocalDateTime endDate;

    public BloodRequestAnalyticsDto() {
    }

    public long getTotalRequests() {
        return totalRequests;
    }

    public void setTotalRequests(long totalRequests) {
        this.totalRequests = totalRequests;
    }

    public long getFulfilledRequests() {
        return fulfilledRequests;
    }

    public void setFulfilledRequests(long fulfilledRequests) {
        this.fulfilledRequests = fulfilledRequests;
    }

    public long getPendingRequests() {
        return pendingRequests;
    }

    public void setPendingRequests(long pendingRequests) {
        this.pendingRequests = pendingRequests;
    }

    public long getCriticalRequests() {
        return criticalRequests;
    }

    public void setCriticalRequests(long criticalRequests) {
        this.criticalRequests = criticalRequests;
    }

    public long getCancelledRequests() {
        return cancelledRequests;
    }

    public void setCancelledRequests(long cancelledRequests) {
        this.cancelledRequests = cancelledRequests;
    }

    public long getTotalUnitsRequired() {
        return totalUnitsRequired;
    }

    public void setTotalUnitsRequired(long totalUnitsRequired) {
        this.totalUnitsRequired = totalUnitsRequired;
    }

    public List<GroupCountDto> getRequestsByStatus() {
        return requestsByStatus;
    }

    public void setRequestsByStatus(List<GroupCountDto> requestsByStatus) {
        this.requestsByStatus = requestsByStatus != null ? requestsByStatus : new ArrayList<>();
    }

    public List<GroupCountDto> getRequestsByBloodGroup() {
        return requestsByBloodGroup;
    }

    public void setRequestsByBloodGroup(List<GroupCountDto> requestsByBloodGroup) {
        this.requestsByBloodGroup = requestsByBloodGroup != null ? requestsByBloodGroup : new ArrayList<>();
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
