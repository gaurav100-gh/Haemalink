package com.haemalink.backend.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Append-only administrative audit log record.
 * Every privileged administrative action produces a record in this table.
 */
@Entity
@Table(name = "admin_audit_logs")
public class AdminAuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String action;

    @Column(nullable = false, length = 40)
    private String targetType;

    @Column(nullable = false, length = 64)
    private String targetId;

    @Column(name = "actor_user_id")
    private Long actorUserId;

    @Column(name = "correlation_id", length = 64)
    private String correlationId;

    @Column(length = 120)
    private String operatorName;

    @Column(length = 1000)
    private String details;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    public AdminAuditLog() {
    }

    public AdminAuditLog(String action, String targetType, String targetId, String operatorName, String details) {
        this.action = action;
        this.targetType = targetType;
        this.targetId = targetId;
        this.operatorName = operatorName;
        this.details = details;
        this.createdAt = LocalDateTime.now();
    }

    public AdminAuditLog(String action, String targetType, String targetId, Long actorUserId, String operatorName, String details) {
        this.action = action;
        this.targetType = targetType;
        this.targetId = targetId;
        this.actorUserId = actorUserId;
        this.operatorName = operatorName;
        this.details = details;
        this.createdAt = LocalDateTime.now();
    }

    public AdminAuditLog(String action, String targetType, String targetId, Long actorUserId, String operatorName, String correlationId, String details) {
        this.action = action;
        this.targetType = targetType;
        this.targetId = targetId;
        this.actorUserId = actorUserId;
        this.operatorName = operatorName;
        this.correlationId = correlationId;
        this.details = details;
        this.createdAt = LocalDateTime.now();
    }

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getAction() {
        return action;
    }

    public void setAction(String action) {
        this.action = action;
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

    public Long getActorUserId() {
        return actorUserId;
    }

    public void setActorUserId(Long actorUserId) {
        this.actorUserId = actorUserId;
    }

    public String getCorrelationId() {
        return correlationId;
    }

    public void setCorrelationId(String correlationId) {
        this.correlationId = correlationId;
    }

    public String getOperatorName() {
        return operatorName;
    }

    public void setOperatorName(String operatorName) {
        this.operatorName = operatorName;
    }

    public String getDetails() {
        return details;
    }

    public void setDetails(String details) {
        this.details = details;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
