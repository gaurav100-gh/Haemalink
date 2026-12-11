-- =====================================================================
-- HaemaLink Phase 4.4 Migration: Hospital Portal Authentication & Migration
--   * Ensures ROLE_HOSPITAL exists in roles table
--   * Adds hospital_id BIGINT NULL to blood_requests with index & foreign key to hospitals(id)
--   * Adds actor_user_id BIGINT NULL to blood_requests with index & foreign key to users(id)
--   * Adds actor_user_id BIGINT NULL to blood_inventories with index & foreign key to users(id)
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe to re-run: tables use IF NOT EXISTS; indexes and foreign keys
-- are guarded by information_schema lookups.
--
-- STRICT PRESERVATION GUARANTEES:
--   * Preserves all existing hospitals, inventory batches, blood requests, and audit logs.
--   * Zero auto-linking or auto-approval of existing hospital records.
-- =====================================================================

-- 1. Ensure ROLE_HOSPITAL exists
INSERT IGNORE INTO roles (name, description) VALUES
('ROLE_HOSPITAL', 'Partner hospital / blood bank institutional account');

-- 2. Add hospital_id to blood_requests
SET @col_exists = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_requests'
      AND COLUMN_NAME = 'hospital_id'
);
SET @sql = IF(@col_exists = 0,
    'ALTER TABLE blood_requests ADD COLUMN hospital_id BIGINT NULL AFTER hospital_name',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Index on blood_requests(hospital_id)
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_requests'
      AND INDEX_NAME = 'idx_blood_req_hospital'
);
SET @sql = IF(@idx_exists = 0,
    'CREATE INDEX idx_blood_req_hospital ON blood_requests(hospital_id)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Foreign key fk_blood_req_hospital
SET @fk_exists = (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_requests'
      AND CONSTRAINT_NAME = 'fk_blood_req_hospital'
);
SET @sql = IF(@fk_exists = 0,
    'ALTER TABLE blood_requests ADD CONSTRAINT fk_blood_req_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE SET NULL',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Add actor_user_id to blood_requests
SET @col_exists = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_requests'
      AND COLUMN_NAME = 'actor_user_id'
);
SET @sql = IF(@col_exists = 0,
    'ALTER TABLE blood_requests ADD COLUMN actor_user_id BIGINT NULL AFTER hospital_id',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Index on blood_requests(actor_user_id)
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_requests'
      AND INDEX_NAME = 'idx_blood_req_actor_user'
);
SET @sql = IF(@idx_exists = 0,
    'CREATE INDEX idx_blood_req_actor_user ON blood_requests(actor_user_id)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Foreign key fk_blood_req_actor_user
SET @fk_exists = (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_requests'
      AND CONSTRAINT_NAME = 'fk_blood_req_actor_user'
);
SET @sql = IF(@fk_exists = 0,
    'ALTER TABLE blood_requests ADD CONSTRAINT fk_blood_req_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. Add actor_user_id to blood_inventories
SET @col_exists = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND COLUMN_NAME = 'actor_user_id'
);
SET @sql = IF(@col_exists = 0,
    'ALTER TABLE blood_inventories ADD COLUMN actor_user_id BIGINT NULL AFTER hospital_id',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Index on blood_inventories(actor_user_id)
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND INDEX_NAME = 'idx_blood_inv_actor_user'
);
SET @sql = IF(@idx_exists = 0,
    'CREATE INDEX idx_blood_inv_actor_user ON blood_inventories(actor_user_id)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Foreign key fk_blood_inv_actor_user
SET @fk_exists = (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND CONSTRAINT_NAME = 'fk_blood_inv_actor_user'
);
SET @sql = IF(@fk_exists = 0,
    'ALTER TABLE blood_inventories ADD CONSTRAINT fk_blood_inv_actor_user FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
