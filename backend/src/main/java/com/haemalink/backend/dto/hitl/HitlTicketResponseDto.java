package com.haemalink.backend.dto.hitl;

import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.model.HitlTicketStatus;

import java.time.LocalDateTime;

public class HitlTicketResponseDto {

    private String ticketReferenceId;
    private String idempotencyKey;
    private String toolName;
    private String targetType;
    private String targetId;
    private String requiredRole;
    private HitlTicketStatus status;
    private String canonicalParametersJson;
    private String canonicalParametersHash;
    private String rejectionReason;
    private String correlationId;
    private LocalDateTime expiresAt;
    private LocalDateTime executionStartedAt;
    private LocalDateTime completedAt;
    private LocalDateTime createdAt;
    private String actorUsername;

    public HitlTicketResponseDto() {
    }

    public static HitlTicketResponseDto fromEntity(HitlTicket entity) {
        HitlTicketResponseDto dto = new HitlTicketResponseDto();
        dto.setTicketReferenceId(entity.getTicketReferenceId());
        dto.setIdempotencyKey(entity.getIdempotencyKey());
        dto.setToolName(entity.getToolName());
        dto.setTargetType(entity.getTargetType());
        dto.setTargetId(entity.getTargetId());
        dto.setRequiredRole(entity.getRequiredRole());
        dto.setStatus(entity.getStatus());
        dto.setCanonicalParametersJson(entity.getCanonicalParametersJson());
        dto.setCanonicalParametersHash(entity.getCanonicalParametersHash());
        dto.setRejectionReason(entity.getRejectionReason());
        dto.setCorrelationId(entity.getCorrelationId());
        dto.setExpiresAt(entity.getExpiresAt());
        dto.setExecutionStartedAt(entity.getExecutionStartedAt());
        dto.setCompletedAt(entity.getCompletedAt());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setActorUsername(entity.getActorUsername());
        return dto;
    }

    public String getTicketReferenceId() {
        return ticketReferenceId;
    }

    public void setTicketReferenceId(String ticketReferenceId) {
        this.ticketReferenceId = ticketReferenceId;
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public void setIdempotencyKey(String idempotencyKey) {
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

    public String getRequiredRole() {
        return requiredRole;
    }

    public void setRequiredRole(String requiredRole) {
        this.requiredRole = requiredRole;
    }

    public HitlTicketStatus getStatus() {
        return status;
    }

    public void setStatus(HitlTicketStatus status) {
        this.status = status;
    }

    public String getCanonicalParametersJson() {
        return canonicalParametersJson;
    }

    public void setCanonicalParametersJson(String canonicalParametersJson) {
        this.canonicalParametersJson = canonicalParametersJson;
    }

    public String getCanonicalParametersHash() {
        return canonicalParametersHash;
    }

    public void setCanonicalParametersHash(String canonicalParametersHash) {
        this.canonicalParametersHash = canonicalParametersHash;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public void setRejectionReason(String rejectionReason) {
        this.rejectionReason = rejectionReason;
    }

    public String getCorrelationId() {
        return correlationId;
    }

    public void setCorrelationId(String correlationId) {
        this.correlationId = correlationId;
    }

    public LocalDateTime getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(LocalDateTime expiresAt) {
        this.expiresAt = expiresAt;
    }

    public LocalDateTime getExecutionStartedAt() {
        return executionStartedAt;
    }

    public void setExecutionStartedAt(LocalDateTime executionStartedAt) {
        this.executionStartedAt = executionStartedAt;
    }

    public LocalDateTime getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(LocalDateTime completedAt) {
        this.completedAt = completedAt;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public String getActorUsername() {
        return actorUsername;
    }

    public void setActorUsername(String actorUsername) {
        this.actorUsername = actorUsername;
    }
}
