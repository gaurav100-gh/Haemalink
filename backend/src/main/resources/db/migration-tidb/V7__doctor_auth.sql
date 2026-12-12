-- TiDB-compatible variant of db/migration/V7__doctor_auth.sql.
-- Dynamic SQL blocks replaced with equivalent plain DDL (no prepared statements).
-- =====================================================================
-- HaemaLink Flyway Migration V7: Doctor Portal Authentication & Linking
--   * Adds actor_user_id to donor_verification_events table
--   * Links medical verification decisions directly to authenticated user accounts
--   * Safe and additive: preserves all historical verification events
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Not idempotent: the column, index and FK are applied unconditionally.
-- Flyway applies this migration exactly once.
-- =====================================================================

-- 1. donor_verification_events.actor_user_id
ALTER TABLE donor_verification_events ADD COLUMN actor_user_id BIGINT NULL AFTER doctor_id;

-- 2. Index on donor_verification_events.actor_user_id
ALTER TABLE donor_verification_events ADD INDEX idx_dve_actor_user (actor_user_id);

-- 3. Foreign key to users(id) ON DELETE SET NULL
ALTER TABLE donor_verification_events ADD CONSTRAINT fk_dve_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL;
