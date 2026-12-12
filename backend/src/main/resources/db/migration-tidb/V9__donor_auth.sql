-- TiDB-compatible variant of db/migration/V9__donor_auth.sql.
-- Dynamic SQL blocks replaced with equivalent plain DDL (no prepared statements).
-- =====================================================================
-- HaemaLink Flyway Migration V9: Donor Portal Authentication & OTP System
--   * Ensures ROLE_DONOR exists in roles table
--   * Adds actor_user_id to donors table for availability audit attribution
--   * Creates donor_verification_otps table for secure OTP-based account linking
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Not re-runnable: the column, index and FK are applied unconditionally.
-- Flyway applies this migration once.
-- =====================================================================

-- 1. Ensure ROLE_DONOR exists in roles table
INSERT IGNORE INTO roles (name, description) VALUES
('ROLE_DONOR', 'Volunteer blood donor account');

-- 2. Add actor_user_id to donors table
ALTER TABLE donors ADD COLUMN actor_user_id BIGINT NULL AFTER user_id;

-- Add index on donors.actor_user_id
ALTER TABLE donors ADD INDEX idx_donors_actor_user (actor_user_id);

-- Add foreign key constraint fk_donors_actor_user
ALTER TABLE donors ADD CONSTRAINT fk_donors_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL;

-- 3. Create donor_verification_otps table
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
