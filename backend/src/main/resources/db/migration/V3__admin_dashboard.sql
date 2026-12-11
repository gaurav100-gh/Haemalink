-- =====================================================================
-- HaemaLink Flyway Migration V3: Super Admin Governance & Audit Trail
--   * hospitals: status, reviewed_at, reviewer_notes, idx_hospitals_status
--   * admin_audit_logs: immutable append-only audit trail
--   * platform_settings: operational platform toggles & seed records
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe to re-run: tables use IF NOT EXISTS; columns/indexes guarded.
-- =====================================================================

-- 1. hospitals.status
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT ''PENDING'' AFTER blood_bank_available',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND COLUMN_NAME = 'status'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. hospitals.reviewed_at
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD COLUMN reviewed_at DATETIME(6) NULL AFTER status',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND COLUMN_NAME = 'reviewed_at'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. hospitals.reviewer_notes
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD COLUMN reviewer_notes VARCHAR(500) NULL AFTER reviewed_at',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND COLUMN_NAME = 'reviewer_notes'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. Index idx_hospitals_status
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD INDEX idx_hospitals_status (status)',
              'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND INDEX_NAME = 'idx_hospitals_status'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5. admin_audit_logs table
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id            BIGINT        NOT NULL AUTO_INCREMENT,
    action        VARCHAR(60)   NOT NULL,
    target_type   VARCHAR(40)   NOT NULL,
    target_id     VARCHAR(64)   NOT NULL,
    operator_name VARCHAR(120)  NULL,
    details       VARCHAR(1000) NULL,
    created_at    DATETIME(6)   NOT NULL,
    PRIMARY KEY (id),
    KEY idx_admin_audit_action (action),
    KEY idx_admin_audit_target (target_type, target_id),
    KEY idx_admin_audit_created_at (created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 6. platform_settings table
CREATE TABLE IF NOT EXISTS platform_settings (
    setting_key   VARCHAR(80)  NOT NULL,
    setting_value VARCHAR(255) NOT NULL,
    description   VARCHAR(255) NULL,
    updated_at    DATETIME(6)  NOT NULL,
    PRIMARY KEY (setting_key)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 7. Seed default operational settings
INSERT IGNORE INTO platform_settings (setting_key, setting_value, description, updated_at) VALUES
('emergency_broadcast_mode', 'REGIONAL', 'Emergency alert scope: REGIONAL or NATIONAL', NOW(6)),
('donor_registration_open', 'TRUE', 'Public volunteer donor registration availability', NOW(6)),
('doctor_registration_open', 'TRUE', 'Clinician credential submission availability', NOW(6)),
('hospital_registration_open', 'TRUE', 'Healthcare facility partner registration availability', NOW(6)),
('maintenance_mode', 'FALSE', 'Administrative maintenance state flag', NOW(6));
