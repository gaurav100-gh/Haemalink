-- =====================================================================
-- HaemaLink Phase 4.2 Migration: Audit Identity Hardening
--   * Adds actor_user_id column to admin_audit_logs
--   * Links audit records directly to the authenticated users table
--   * Safe and additive: preserves all historical audit logs (NULL actor_user_id)
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Idempotent: checks information_schema before adding column, index, and FK.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. admin_audit_logs.actor_user_id
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE admin_audit_logs ADD COLUMN actor_user_id BIGINT NULL AFTER target_id',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'admin_audit_logs'
      AND COLUMN_NAME = 'actor_user_id'
);
PREPARE phase4_2_stmt FROM @sql;
EXECUTE phase4_2_stmt;
DEALLOCATE PREPARE phase4_2_stmt;

-- ---------------------------------------------------------------------
-- 2. Index on admin_audit_logs.actor_user_id
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE admin_audit_logs ADD INDEX idx_admin_audit_actor_user (actor_user_id)',
              'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'admin_audit_logs'
      AND INDEX_NAME = 'idx_admin_audit_actor_user'
);
PREPARE phase4_2_stmt FROM @sql;
EXECUTE phase4_2_stmt;
DEALLOCATE PREPARE phase4_2_stmt;

-- ---------------------------------------------------------------------
-- 3. Foreign key to users(id) ON DELETE SET NULL
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE admin_audit_logs ADD CONSTRAINT fk_audit_logs_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL',
              'DO 0')
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'admin_audit_logs'
      AND CONSTRAINT_NAME = 'fk_audit_logs_actor_user'
);
PREPARE phase4_2_stmt FROM @sql;
EXECUTE phase4_2_stmt;
DEALLOCATE PREPARE phase4_2_stmt;
