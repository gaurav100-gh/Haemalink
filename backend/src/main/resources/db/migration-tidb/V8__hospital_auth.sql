-- TiDB-compatible variant of db/migration/V8__hospital_auth.sql.
-- Dynamic SQL blocks replaced with equivalent plain DDL (no prepared statements).
-- =====================================================================
-- HaemaLink Flyway Migration V8: Hospital Portal Authentication & Migration
--   * Ensures ROLE_HOSPITAL exists in roles table
--   * Adds hospital_id BIGINT NULL to blood_requests with index & foreign key to hospitals(id)
--   * Adds actor_user_id BIGINT NULL to blood_requests with index & foreign key to users(id)
--   * Adds actor_user_id BIGINT NULL to blood_inventories with index & foreign key to users(id)
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Not re-runnable: columns, indexes and foreign keys are applied
-- unconditionally. Flyway applies this migration once.
-- =====================================================================

-- 1. Ensure ROLE_HOSPITAL exists
INSERT IGNORE INTO roles (name, description) VALUES
('ROLE_HOSPITAL', 'Partner hospital / blood bank institutional account');

-- 2. Add hospital_id to blood_requests
ALTER TABLE blood_requests ADD COLUMN hospital_id BIGINT NULL AFTER hospital_name;

-- Index on blood_requests(hospital_id)
CREATE INDEX idx_blood_req_hospital ON blood_requests(hospital_id);

-- Foreign key fk_blood_req_hospital
ALTER TABLE blood_requests ADD CONSTRAINT fk_blood_req_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE SET NULL;

-- 3. Add actor_user_id to blood_requests
ALTER TABLE blood_requests ADD COLUMN actor_user_id BIGINT NULL AFTER hospital_id;

-- Index on blood_requests(actor_user_id)
CREATE INDEX idx_blood_req_actor_user ON blood_requests(actor_user_id);

-- Foreign key fk_blood_req_actor_user
ALTER TABLE blood_requests ADD CONSTRAINT fk_blood_req_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL;

-- 4. Add actor_user_id to blood_inventories
ALTER TABLE blood_inventories ADD COLUMN actor_user_id BIGINT NULL AFTER hospital_id;

-- Index on blood_inventories(actor_user_id)
CREATE INDEX idx_blood_inv_actor_user ON blood_inventories(actor_user_id);

-- Foreign key fk_blood_inv_actor_user
ALTER TABLE blood_inventories ADD CONSTRAINT fk_blood_inv_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL;
