package com.haemalink.backend.dto;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AuditInputBoundsValidationTest {

    private static ValidatorFactory validatorFactory;
    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        validatorFactory = Validation.buildDefaultValidatorFactory();
        validator = validatorFactory.getValidator();
    }

    @AfterAll
    static void closeValidatorFactory() {
        validatorFactory.close();
    }

    @Test
    @DisplayName("Platform setting values of 255 characters are accepted")
    void testSettingValue_AtLimitAccepted() {
        PlatformSettingDto dto = new PlatformSettingDto();
        dto.setSettingKey("maintenance_mode");
        dto.setSettingValue("v".repeat(255));

        assertThat(validator.validate(dto)).isEmpty();
    }

    @Test
    @DisplayName("Platform setting values over 255 characters are rejected")
    void testSettingValue_OverLimitRejected() {
        PlatformSettingDto dto = new PlatformSettingDto();
        dto.setSettingKey("maintenance_mode");
        dto.setSettingValue("v".repeat(256));

        assertThat(validator.validate(dto))
                .anyMatch(violation -> violation.getMessage().contains("255"));
    }

    @Test
    @DisplayName("Request status and priority of 60 characters are accepted")
    void testRequestStatusAndPriority_AtLimitAccepted() {
        AdminRequestUpdateDto dto = new AdminRequestUpdateDto();
        dto.setStatus("s".repeat(60));
        dto.setPriority("p".repeat(60));

        assertThat(validator.validate(dto)).isEmpty();
    }

    @Test
    @DisplayName("Request status over 60 characters is rejected")
    void testRequestStatus_OverLimitRejected() {
        AdminRequestUpdateDto dto = new AdminRequestUpdateDto();
        dto.setStatus("s".repeat(61));

        assertThat(validator.validate(dto))
                .anyMatch(violation -> violation.getMessage().contains("Status"));
    }

    @Test
    @DisplayName("Request priority over 60 characters is rejected")
    void testRequestPriority_OverLimitRejected() {
        AdminRequestUpdateDto dto = new AdminRequestUpdateDto();
        dto.setPriority("p".repeat(61));

        assertThat(validator.validate(dto))
                .anyMatch(violation -> violation.getMessage().contains("Priority"));
    }

    @Test
    @DisplayName("Optional request status and priority may be omitted")
    void testRequestStatusAndPriority_Optional() {
        assertThat(validator.validate(new AdminRequestUpdateDto())).isEmpty();
    }
}
