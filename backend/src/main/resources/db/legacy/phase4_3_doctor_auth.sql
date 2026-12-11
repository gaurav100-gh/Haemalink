-- =====================================================================
-- HaemaLink Phase 4.3 Migration: Doctor Portal Authentication & Linking
--   * Adds actor_user_id to donor_verification_events table
--   * Links medical verification decisions directly to authenticated user accounts
--   * Safe and additive: preserves all historical verification events
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Idempotent: checks information_schema before adding column, index, and FK.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. donor_verification_events.actor_user_id
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donor_verification_events ADD COLUMN actor_user_id BIGINT NULL AFTER doctor_id',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donor_verification_events'
      AND COLUMN_NAME = 'actor_user_id'
);
PREPARE phase4_3_stmt FROM @sql;
EXECUTE phase4_3_stmt;
DEALLOCATE PREPARE phase4_3_stmt;

-- ---------------------------------------------------------------------
-- 2. Index on donor_verification_events.actor_user_id
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donor_verification_events ADD INDEX idx_dve_actor_user (actor_user_id)',
              'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donor_verification_events'
      AND INDEX_NAME = 'idx_dve_actor_user'
);
PREPARE phase4_3_stmt FROM @sql;
EXECUTE phase4_3_stmt;
DEALLOCATE PREPARE phase4_3_stmt;

-- ---------------------------------------------------------------------
-- 3. Foreign key to users(id) ON DELETE SET NULL
-- ---------------------------------------------------------------------
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donor_verification_events ADD CONSTRAINT fk_dve_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL',
              'DO 0')
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donor_verification_events'
      AND CONSTRAINT_NAME = 'fk_dve_actor_user'
);
PREPARE phase4_3_stmt FROM @sql;
EXECUTE phase4_3_stmt;
DEALLOCATE PREPARE phase4_3_stmt;
