-- =====================================================================
-- HaemaLink Phase 4.5 Migration: Donor Portal Authentication & OTP System
--   * Ensures ROLE_DONOR exists in roles table
--   * Adds actor_user_id to donors table for availability audit attribution
--   * Creates donor_verification_otps table for secure OTP-based account linking
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe to re-run: Idempotent scripts with information_schema checks.
-- Preserves all existing records intact (zero automatic linking).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Ensure ROLE_DONOR exists in roles table
-- ---------------------------------------------------------------------
INSERT IGNORE INTO roles (name, description) VALUES
('ROLE_DONOR', 'Volunteer blood donor account');

-- ---------------------------------------------------------------------
-- 2. Add actor_user_id to donors table
-- ---------------------------------------------------------------------
SET @col_exists = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND COLUMN_NAME = 'actor_user_id'
);
SET @sql = IF(@col_exists = 0,
    'ALTER TABLE donors ADD COLUMN actor_user_id BIGINT NULL AFTER user_id',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Add index on donors.actor_user_id
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND INDEX_NAME = 'idx_donors_actor_user'
);
SET @sql = IF(@idx_exists = 0,
    'ALTER TABLE donors ADD INDEX idx_donors_actor_user (actor_user_id)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Add foreign key constraint fk_donors_actor_user
SET @fk_exists = (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND CONSTRAINT_NAME = 'fk_donors_actor_user'
);
SET @sql = IF(@fk_exists = 0,
    'ALTER TABLE donors ADD CONSTRAINT fk_donors_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- 3. Create donor_verification_otps table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS donor_verification_otps (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    donor_id BIGINT NOT NULL,
    target_destination VARCHAR(120) NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 3,
    expires_at DATETIME(6) NOT NULL,
    is_used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_dvo_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_dvo_donor FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE CASCADE,
    INDEX idx_dvo_lookup (user_id, donor_id, is_used, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
