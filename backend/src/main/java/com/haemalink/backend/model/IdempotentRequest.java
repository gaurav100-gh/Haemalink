package com.haemalink.backend.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Transactional idempotency tracking entity.
 * Guarantees exactly-once execution semantics across network retries.
 */
@Entity
@Table(name = "idempotent_requests")
public class IdempotentRequest {

    @Id
    @Column(name = "idempotency_key", nullable = false, length = 64)
    private String idempotencyKey;

    @Column(name = "actor_user_id")
    private Long actorUserId;

    @Column(name = "actor_username", nullable = false, length = 120)
    private String actorUsername;

    @Column(name = "http_method", nullable = false, length = 10)
    private String httpMethod;

    @Column(name = "canonical_endpoint", nullable = false, length = 255)
    private String canonicalEndpoint;

    @Column(name = "canonical_request_hash", nullable = false, length = 64)
    private String canonicalRequestHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private IdempotentRequestStatus status = IdempotentRequestStatus.IN_PROGRESS;

    @Column(name = "response_status")
    private Integer responseStatus;

    @Lob
    @Column(name = "response_body", columnDefinition = "LONGTEXT")
    private String responseBody;

    @Column(name = "correlation_id", nullable = false, length = 64)
    private String correlationId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    public IdempotentRequest() {
    }

    public IdempotentRequest(String idempotencyKey, Long actorUserId, String actorUsername,
                             String httpMethod, String canonicalEndpoint, String canonicalRequestHash,
                             IdempotentRequestStatus status, String correlationId) {
        this.idempotencyKey = idempotencyKey;
        this.actorUserId = actorUserId;
        this.actorUsername = actorUsername;
        this.httpMethod = httpMethod;
        this.canonicalEndpoint = canonicalEndpoint;
        this.canonicalRequestHash = canonicalRequestHash;
        this.status = status;
        this.correlationId = correlationId;
    }

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        if (this.updatedAt == null) {
            this.updatedAt = now;
        }
        if (this.status == null) {
            this.status = IdempotentRequestStatus.IN_PROGRESS;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public void setIdempotencyKey(String idempotencyKey) {
        this.idempotencyKey = idempotencyKey;
    }

    public Long getActorUserId() {
        return actorUserId;
    }

    public void setActorUserId(Long actorUserId) {
        this.actorUserId = actorUserId;
    }

    public String getActorUsername() {
        return actorUsername;
    }

    public void setActorUsername(String actorUsername) {
        this.actorUsername = actorUsername;
    }

    public String getHttpMethod() {
        return httpMethod;
    }

    public void setHttpMethod(String httpMethod) {
        this.httpMethod = httpMethod;
    }

    public String getCanonicalEndpoint() {
        return canonicalEndpoint;
    }

    public void setCanonicalEndpoint(String canonicalEndpoint) {
        this.canonicalEndpoint = canonicalEndpoint;
    }

    public String getCanonicalRequestHash() {
        return canonicalRequestHash;
    }

    public void setCanonicalRequestHash(String canonicalRequestHash) {
        this.canonicalRequestHash = canonicalRequestHash;
    }

    public IdempotentRequestStatus getStatus() {
        return status;
    }

    public void setStatus(IdempotentRequestStatus status) {
        this.status = status;
    }

    public Integer getResponseStatus() {
        return responseStatus;
    }

    public void setResponseStatus(Integer responseStatus) {
        this.responseStatus = responseStatus;
    }

    public String getResponseBody() {
        return responseBody;
    }

    public void setResponseBody(String responseBody) {
        this.responseBody = responseBody;
    }

    public String getCorrelationId() {
        return correlationId;
    }

    public void setCorrelationId(String correlationId) {
        this.correlationId = correlationId;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public LocalDateTime getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(LocalDateTime completedAt) {
        this.completedAt = completedAt;
    }
}
