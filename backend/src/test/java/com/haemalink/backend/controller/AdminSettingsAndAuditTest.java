package com.haemalink.backend.controller;

import com.haemalink.backend.model.AdminAuditLog;
import com.haemalink.backend.model.PlatformSetting;
import com.haemalink.backend.repository.AdminAuditLogRepository;
import com.haemalink.backend.repository.PlatformSettingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
@TestPropertySource(properties = "HAEMALINK_ADMIN_KEY=phase3-test-admin-key")
class AdminSettingsAndAuditTest {

    private static final String ADMIN_KEY = "phase3-test-admin-key";
    private static final String HEADER = "X-Admin-Key";

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private PlatformSettingRepository settingRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        this.mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test
    void testPlatformSettingsUpdateAndAuditLogQuery() throws Exception {
        // 1. Get settings
        mockMvc.perform(get("/api/admin/settings")
                        .header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // 2. Update setting
        String updatePayload = """
            {
                "settingKey": "emergency_broadcast_mode",
                "settingValue": "NATIONAL",
                "description": "Switched to national broadcast for crisis drill",
                "operatorName": "Crisis Coordinator"
            }
            """;

        mockMvc.perform(put("/api/admin/settings")
                        .header(HEADER, ADMIN_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updatePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.settingValue").value("NATIONAL"));

        PlatformSetting setting = settingRepository.findBySettingKey("emergency_broadcast_mode").orElseThrow();
        assertThat(setting.getSettingValue()).isEqualTo("NATIONAL");

        // 3. Confirm audit log recorded
        mockMvc.perform(get("/api/admin/audit-logs")
                        .header(HEADER, ADMIN_KEY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        List<AdminAuditLog> logs = auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("SETTING", "emergency_broadcast_mode");
        assertThat(logs).isNotEmpty();
        assertThat(logs.get(0).getAction()).isEqualTo("SETTING_UPDATE");
        assertThat(logs.get(0).getOperatorName()).isEqualTo("Crisis Coordinator");
    }

    @Test
    void testAllSupportedPlatformSettingsUpdates() throws Exception {
        String[][] settingsToTest = {
                {"emergency_broadcast_mode", "NATIONAL", "Switched to national scope"},
                {"donor_registration_open", "FALSE", "Intake temporarily paused"},
                {"doctor_registration_open", "FALSE", "Credential intake suspended"},
                {"hospital_registration_open", "FALSE", "Hospital onboarding paused"},
                {"maintenance_mode", "TRUE", "Maintenance window started"}
        };

        for (String[] setting : settingsToTest) {
            String key = setting[0];
            String value = setting[1];
            String description = setting[2];

            String payload = String.format("""
                {
                    "settingKey": "%s",
                    "settingValue": "%s",
                    "description": "%s",
                    "operatorName": "Governance Lead"
                }
                """, key, value, description);

            mockMvc.perform(put("/api/admin/settings")
                            .header(HEADER, ADMIN_KEY)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.success").value(true))
                    .andExpect(jsonPath("$.data.settingKey").value(key))
                    .andExpect(jsonPath("$.data.settingValue").value(value));

            PlatformSetting persisted = settingRepository.findBySettingKey(key).orElseThrow();
            assertThat(persisted.getSettingValue()).isEqualTo(value);

            List<AdminAuditLog> logs = auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("SETTING", key);
            assertThat(logs).isNotEmpty();
            assertThat(logs.get(0).getAction()).isEqualTo("SETTING_UPDATE");
            assertThat(logs.get(0).getOperatorName()).isEqualTo("Governance Lead");
        }
    }
}
