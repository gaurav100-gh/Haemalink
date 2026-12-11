package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.analytics.*;
import com.haemalink.backend.service.AdminAnalyticsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Super Admin read-only analytics and reporting controller.
 * Protected by Spring Security with ROLE_ADMIN via JWT.
 */
@RestController
@RequestMapping("/api/admin/analytics")
public class AdminAnalyticsController {

    private final AdminAnalyticsService analyticsService;

    public AdminAnalyticsController(AdminAnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<AdminAnalyticsSummaryDto>> getSummary(
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate) {
        AdminAnalyticsSummaryDto summary = analyticsService.getAnalyticsSummary(startDate, endDate);
        return ResponseEntity.ok(ApiResponse.success("Analytics summary retrieved successfully", summary));
    }

    @GetMapping("/donors")
    public ResponseEntity<ApiResponse<DonorAnalyticsDto>> getDonorAnalytics(
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate) {
        DonorAnalyticsDto data = analyticsService.getDonorAnalytics(startDate, endDate);
        return ResponseEntity.ok(ApiResponse.success("Donor analytics retrieved successfully", data));
    }

    @GetMapping("/requests")
    public ResponseEntity<ApiResponse<BloodRequestAnalyticsDto>> getRequestAnalytics(
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate) {
        BloodRequestAnalyticsDto data = analyticsService.getBloodRequestAnalytics(startDate, endDate);
        return ResponseEntity.ok(ApiResponse.success("Blood request analytics retrieved successfully", data));
    }

    @GetMapping("/hospitals")
    public ResponseEntity<ApiResponse<HospitalAnalyticsDto>> getHospitalAnalytics(
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate) {
        HospitalAnalyticsDto data = analyticsService.getHospitalAnalytics(startDate, endDate);
        return ResponseEntity.ok(ApiResponse.success("Hospital analytics retrieved successfully", data));
    }

    @GetMapping("/doctors")
    public ResponseEntity<ApiResponse<DoctorAnalyticsDto>> getDoctorAnalytics(
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate) {
        DoctorAnalyticsDto data = analyticsService.getDoctorAnalytics(startDate, endDate);
        return ResponseEntity.ok(ApiResponse.success("Doctor analytics retrieved successfully", data));
    }
}
