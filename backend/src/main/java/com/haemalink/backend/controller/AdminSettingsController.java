package com.haemalink.backend.controller;

import com.haemalink.backend.dto.ApiResponse;
import com.haemalink.backend.dto.PlatformSettingDto;
import com.haemalink.backend.model.PlatformSetting;
import com.haemalink.backend.service.PlatformSettingsService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Super Admin operational platform settings endpoint.
 */
@RestController
@RequestMapping("/api/admin/settings")
public class AdminSettingsController {

    private final PlatformSettingsService settingsService;

    public AdminSettingsController(PlatformSettingsService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<PlatformSetting>>> getAllSettings() {
        List<PlatformSetting> settings = settingsService.getAllSettings();
        return ResponseEntity.ok(ApiResponse.success("Platform settings fetched successfully", settings));
    }

    @GetMapping("/{key}")
    public ResponseEntity<ApiResponse<PlatformSetting>> getSetting(@PathVariable String key) {
        PlatformSetting setting = settingsService.getSetting(key);
        return ResponseEntity.ok(ApiResponse.success("Platform setting fetched", setting));
    }

    @PutMapping
    public ResponseEntity<ApiResponse<PlatformSetting>> updateSetting(@Valid @RequestBody PlatformSettingDto dto) {
        PlatformSetting updated = settingsService.updateSetting(dto);
        return ResponseEntity.ok(ApiResponse.success("Platform setting updated successfully", updated));
    }
}
