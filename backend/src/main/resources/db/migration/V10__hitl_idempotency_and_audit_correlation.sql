-- =====================================================================
-- HaemaLink Flyway Migration V10: Backend HITL Foundation
--   * admin_audit_logs: Add correlation_id and index
--   * hitl_tickets: Durable human-in-the-loop approval ticket table
--   * idempotent_requests: Transactional idempotency tracking table
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe and additive: preserves all existing data and V1-V9 schemas.
-- Actor references use ON DELETE RESTRICT with immutable actor_username snapshots.
-- =====================================================================

-- 1. admin_audit_logs.correlation_id
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE admin_audit_logs ADD COLUMN correlation_id VARCHAR(64) NULL AFTER actor_user_id',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'admin_audit_logs'
      AND COLUMN_NAME = 'correlation_id'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Index on admin_audit_logs.correlation_id
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE admin_audit_logs ADD INDEX idx_admin_audit_correlation_id (correlation_id)',
              'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'admin_audit_logs'
      AND INDEX_NAME = 'idx_admin_audit_correlation_id'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. hitl_tickets table
CREATE TABLE IF NOT EXISTS hitl_tickets (
    id                        BIGINT        NOT NULL AUTO_INCREMENT,
    ticket_reference_id       VARCHAR(64)   NOT NULL,
    idempotency_key           VARCHAR(64)   NOT NULL,
    actor_user_id             BIGINT        NULL,
    actor_username            VARCHAR(120)  NOT NULL,
    required_role             VARCHAR(40)   NOT NULL,
    tool_name                 VARCHAR(64)   NOT NULL,
    target_type               VARCHAR(40)   NOT NULL,
    target_id                 VARCHAR(64)   NOT NULL,
    canonical_parameters_hash VARCHAR(64)   NOT NULL,
    canonical_parameters_json LONGTEXT      NOT NULL,
    status                    VARCHAR(30)   NOT NULL DEFAULT 'PENDING',
    rejection_reason          VARCHAR(500)  NULL,
    correlation_id            VARCHAR(64)   NOT NULL,
    expires_at                DATETIME(6)   NOT NULL,
    execution_started_at      DATETIME(6)   NULL,
    completed_at              DATETIME(6)   NULL,
    created_at                DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at                DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uk_ht_ticket_reference (ticket_reference_id),
    UNIQUE KEY uk_ht_idempotency_key (idempotency_key),
    KEY idx_ht_status_expires (status, expires_at),
    KEY idx_ht_correlation (correlation_id),
    KEY idx_ht_actor_status (actor_user_id, status),
    KEY idx_ht_target (target_type, target_id),
    CONSTRAINT fk_ht_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 4. idempotent_requests table
CREATE TABLE IF NOT EXISTS idempotent_requests (
    idempotency_key        VARCHAR(64)   NOT NULL,
    actor_user_id          BIGINT        NULL,
    actor_username         VARCHAR(120)  NOT NULL,
    http_method            VARCHAR(10)   NOT NULL,
    canonical_endpoint     VARCHAR(255)  NOT NULL,
    canonical_request_hash VARCHAR(64)   NOT NULL,
    status                 VARCHAR(20)   NOT NULL,
    response_status        INT           NULL,
    response_body          LONGTEXT      NULL,
    correlation_id         VARCHAR(64)   NOT NULL,
    created_at             DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at             DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    completed_at           DATETIME(6)   NULL,
    PRIMARY KEY (idempotency_key),
    KEY idx_ir_actor_lookup (actor_user_id, canonical_endpoint, status),
    KEY idx_ir_correlation (correlation_id),
    CONSTRAINT fk_ir_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
