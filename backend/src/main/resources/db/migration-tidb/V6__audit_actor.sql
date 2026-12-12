-- TiDB-compatible variant of db/migration/V6__audit_actor.sql.
-- Dynamic SQL blocks replaced with equivalent plain DDL (no prepared statements).
-- =====================================================================
-- HaemaLink Flyway Migration V6: Audit Identity Hardening
--   * Adds actor_user_id column to admin_audit_logs
--   * Links audit records directly to the authenticated users table
--   * Safe and additive: preserves all historical audit logs (NULL actor_user_id)
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Not idempotent: the column, index and FK are applied unconditionally.
-- Flyway applies this migration exactly once.
-- =====================================================================

-- 1. admin_audit_logs.actor_user_id
ALTER TABLE admin_audit_logs ADD COLUMN actor_user_id BIGINT NULL AFTER target_id;

-- 2. Index on admin_audit_logs.actor_user_id
ALTER TABLE admin_audit_logs ADD INDEX idx_admin_audit_actor_user (actor_user_id);

-- 3. Foreign key to users(id) ON DELETE SET NULL
ALTER TABLE admin_audit_logs ADD CONSTRAINT fk_audit_logs_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL;
