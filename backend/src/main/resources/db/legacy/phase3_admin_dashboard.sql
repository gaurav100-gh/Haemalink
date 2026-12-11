-- =====================================================================
-- HaemaLink Phase 3 migration
--   * hospital verification & governance metadata
--   * append-only administrative audit trail
--   * platform operational settings
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe to re-run: every column, index and constraint is guarded by an
-- information_schema lookup, so no duplicate objects are created.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. hospitals.status
--    Existing and new hospitals default to PENDING. No hospital is
--    auto-approved without administrative verification.
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT ''PENDING'' AFTER blood_bank_available',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND COLUMN_NAME = 'status'
);
PREPARE phase3_stmt FROM @sql;
EXECUTE phase3_stmt;
DEALLOCATE PREPARE phase3_stmt;

-- ---------------------------------------------------------------------
-- 2. hospitals.reviewed_at
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD COLUMN reviewed_at DATETIME(6) NULL AFTER status',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND COLUMN_NAME = 'reviewed_at'
);
PREPARE phase3_stmt FROM @sql;
EXECUTE phase3_stmt;
DEALLOCATE PREPARE phase3_stmt;

-- ---------------------------------------------------------------------
-- 3. hospitals.reviewer_notes
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD COLUMN reviewer_notes VARCHAR(500) NULL AFTER reviewed_at',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND COLUMN_NAME = 'reviewer_notes'
);
PREPARE phase3_stmt FROM @sql;
EXECUTE phase3_stmt;
DEALLOCATE PREPARE phase3_stmt;

-- ---------------------------------------------------------------------
-- 4. Index on hospitals.status
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE hospitals ADD INDEX idx_hospitals_status (status)',
              'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hospitals'
      AND INDEX_NAME = 'idx_hospitals_status'
);
PREPARE phase3_stmt FROM @sql;
EXECUTE phase3_stmt;
DEALLOCATE PREPARE phase3_stmt;

-- ---------------------------------------------------------------------
-- 5. admin_audit_logs: immutable, append-only administrative audit log.
--    Every privileged administrative action generates an audit record.
-- ---------------------------------------------------------------------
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
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 6. platform_settings: operational platform configuration.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_settings (
    setting_key   VARCHAR(80)  NOT NULL,
    setting_value VARCHAR(255) NOT NULL,
    description   VARCHAR(255) NULL,
    updated_at    DATETIME(6)  NOT NULL,
    PRIMARY KEY (setting_key)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------
-- 7. Seed default operational platform settings if not already present
-- ---------------------------------------------------------------------
INSERT IGNORE INTO platform_settings (setting_key, setting_value, description, updated_at) VALUES
('emergency_broadcast_mode', 'REGIONAL', 'Emergency alert scope: REGIONAL or NATIONAL', NOW(6)),
('donor_registration_open', 'TRUE', 'Public volunteer donor registration availability', NOW(6)),
('doctor_registration_open', 'TRUE', 'Clinician credential submission availability', NOW(6)),
('hospital_registration_open', 'TRUE', 'Healthcare facility partner registration availability', NOW(6)),
('maintenance_mode', 'FALSE', 'Administrative maintenance state flag', NOW(6));

-- ---------------------------------------------------------------------
-- Verification output
-- ---------------------------------------------------------------------
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'hospitals'
  AND COLUMN_NAME IN ('status', 'reviewed_at', 'reviewer_notes')
ORDER BY COLUMN_NAME;
