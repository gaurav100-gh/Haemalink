package com.haemalink.backend.dto.analytics;

import java.time.LocalDateTime;

/**
 * Composite executive analytics summary across donors, requests, hospitals, and doctors.
 */
public class AdminAnalyticsSummaryDto {

    private DonorAnalyticsDto donorAnalytics;
    private BloodRequestAnalyticsDto requestAnalytics;
    private HospitalAnalyticsDto hospitalAnalytics;
    private DoctorAnalyticsDto doctorAnalytics;

    private LocalDateTime generatedAt = LocalDateTime.now();

    public AdminAnalyticsSummaryDto() {
    }

    public AdminAnalyticsSummaryDto(DonorAnalyticsDto donorAnalytics,
                                    BloodRequestAnalyticsDto requestAnalytics,
                                    HospitalAnalyticsDto hospitalAnalytics,
                                    DoctorAnalyticsDto doctorAnalytics) {
        this.donorAnalytics = donorAnalytics;
        this.requestAnalytics = requestAnalytics;
        this.hospitalAnalytics = hospitalAnalytics;
        this.doctorAnalytics = doctorAnalytics;
        this.generatedAt = LocalDateTime.now();
    }

    public DonorAnalyticsDto getDonorAnalytics() {
        return donorAnalytics;
    }

    public void setDonorAnalytics(DonorAnalyticsDto donorAnalytics) {
        this.donorAnalytics = donorAnalytics;
    }

    public BloodRequestAnalyticsDto getRequestAnalytics() {
        return requestAnalytics;
    }

    public void setRequestAnalytics(BloodRequestAnalyticsDto requestAnalytics) {
        this.requestAnalytics = requestAnalytics;
    }

    public HospitalAnalyticsDto getHospitalAnalytics() {
        return hospitalAnalytics;
    }

    public void setHospitalAnalytics(HospitalAnalyticsDto hospitalAnalytics) {
        this.hospitalAnalytics = hospitalAnalytics;
    }

    public DoctorAnalyticsDto getDoctorAnalytics() {
        return doctorAnalytics;
    }

    public void setDoctorAnalytics(DoctorAnalyticsDto doctorAnalytics) {
        this.doctorAnalytics = doctorAnalytics;
    }

    public LocalDateTime getGeneratedAt() {
        return generatedAt;
    }

    public void setGeneratedAt(LocalDateTime generatedAt) {
        this.generatedAt = generatedAt;
    }
}
