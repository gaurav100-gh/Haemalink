package com.haemalink.backend.service;

import com.haemalink.backend.dto.PlatformSettingDto;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.PlatformSetting;
import com.haemalink.backend.repository.PlatformSettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Operational platform configuration service.
 */
@Service
public class PlatformSettingsService {

    private final PlatformSettingRepository settingRepository;
    private final AdminAuditService auditService;

    public PlatformSettingsService(PlatformSettingRepository settingRepository, AdminAuditService auditService) {
        this.settingRepository = settingRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<PlatformSetting> getAllSettings() {
        return settingRepository.findAll();
    }

    @Transactional(readOnly = true)
    public PlatformSetting getSetting(String key) {
        return settingRepository.findBySettingKey(key)
                .orElseThrow(() -> new ResourceNotFoundException("Setting not found with key " + key));
    }

    @Transactional
    public PlatformSetting updateSetting(PlatformSettingDto dto) {
        PlatformSetting setting = settingRepository.findBySettingKey(dto.getSettingKey())
                .orElseGet(() -> new PlatformSetting(dto.getSettingKey(), dto.getSettingValue(), dto.getDescription()));

        String oldValue = setting.getSettingValue();
        setting.setSettingValue(dto.getSettingValue().trim());
        if (dto.getDescription() != null) {
            setting.setDescription(dto.getDescription().trim());
        }

        PlatformSetting saved = settingRepository.save(setting);

        auditService.recordAction(
                "SETTING_UPDATE",
                "SETTING",
                saved.getSettingKey(),
                dto.getOperatorName(),
                "Setting " + saved.getSettingKey() + " changed: " + oldValue + " -> " + saved.getSettingValue()
        );

        return saved;
    }
}
