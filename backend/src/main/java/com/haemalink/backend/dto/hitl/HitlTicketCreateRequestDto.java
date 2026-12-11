package com.haemalink.backend.dto.hitl;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class HitlTicketCreateRequestDto {

    @NotBlank(message = "Tool/action name is required")
    @Size(max = 64, message = "Tool name cannot exceed 64 characters")
    private String toolName;

    @NotBlank(message = "Target type is required")
    @Size(max = 40, message = "Target type cannot exceed 40 characters")
    private String targetType;

    @NotBlank(message = "Target ID is required")
    @Size(max = 64, message = "Target ID cannot exceed 64 characters")
    private String targetId;

    @NotBlank(message = "Canonical parameters JSON is required")
    private String canonicalParametersJson;

    @Size(max = 64, message = "Idempotency key cannot exceed 64 characters")
    private String idempotencyKey;

    private Long ttlSeconds;

    public HitlTicketCreateRequestDto() {
    }

    public HitlTicketCreateRequestDto(String toolName, String targetType, String targetId,
                                      String canonicalParametersJson) {
        this.toolName = toolName;
        this.targetType = targetType;
        this.targetId = targetId;
        this.canonicalParametersJson = canonicalParametersJson;
    }

    public HitlTicketCreateRequestDto(String toolName, String targetType, String targetId,
                                      String canonicalParametersJson, String idempotencyKey) {
        this.toolName = toolName;
        this.targetType = targetType;
        this.targetId = targetId;
        this.canonicalParametersJson = canonicalParametersJson;
        this.idempotencyKey = idempotencyKey;
    }

    public String getToolName() {
        return toolName;
    }

    public void setToolName(String toolName) {
        this.toolName = toolName;
    }

    public String getTargetType() {
        return targetType;
    }

    public void setTargetType(String targetType) {
        this.targetType = targetType;
    }

    public String getTargetId() {
        return targetId;
    }

    public void setTargetId(String targetId) {
        this.targetId = targetId;
    }

    public String getCanonicalParametersJson() {
        return canonicalParametersJson;
    }

    public void setCanonicalParametersJson(String canonicalParametersJson) {
        this.canonicalParametersJson = canonicalParametersJson;
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public void setIdempotencyKey(String idempotencyKey) {
        this.idempotencyKey = idempotencyKey;
    }

    public Long getTtlSeconds() {
        return ttlSeconds;
    }

    public void setTtlSeconds(Long ttlSeconds) {
        this.ttlSeconds = ttlSeconds;
    }
}
