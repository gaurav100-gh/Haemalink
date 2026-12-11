-- =====================================================================
-- HaemaLink Phase 3.3 migration: Blood Bank Inventory
--   * blood_inventories table
--   * foreign key to hospitals(id)
--   * indexes for fast queries on hospital, blood group, component, status, expiry
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe to re-run: table creation uses IF NOT EXISTS and indexes are guarded
-- by information_schema lookups.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Create blood_inventories table
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blood_inventories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    inventory_reference_id VARCHAR(32) NOT NULL,
    hospital_id BIGINT NOT NULL,
    blood_group VARCHAR(10) NOT NULL,
    component_type VARCHAR(30) NOT NULL,
    available_units INT NOT NULL DEFAULT 0,
    collection_date DATE NOT NULL,
    expiry_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
    storage_location VARCHAR(500) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_blood_inventory_ref UNIQUE (inventory_reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. Foreign Key: fk_blood_inventories_hospital
-- ---------------------------------------------------------------------
SET @fk_exists = (
    SELECT COUNT(*)
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND CONSTRAINT_NAME = 'fk_blood_inventories_hospital'
);

SET @sql = IF(@fk_exists = 0,
    'ALTER TABLE blood_inventories ADD CONSTRAINT fk_blood_inventories_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE RESTRICT',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- 3. Indexes for fast filtering and aggregate monitoring
-- ---------------------------------------------------------------------

-- idx_blood_inv_hospital
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND INDEX_NAME = 'idx_blood_inv_hospital'
);
SET @sql = IF(@idx_exists = 0,
    'CREATE INDEX idx_blood_inv_hospital ON blood_inventories(hospital_id)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- idx_blood_inv_group_comp
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND INDEX_NAME = 'idx_blood_inv_group_comp'
);
SET @sql = IF(@idx_exists = 0,
    'CREATE INDEX idx_blood_inv_group_comp ON blood_inventories(blood_group, component_type)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- idx_blood_inv_status
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND INDEX_NAME = 'idx_blood_inv_status'
);
SET @sql = IF(@idx_exists = 0,
    'CREATE INDEX idx_blood_inv_status ON blood_inventories(status)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- idx_blood_inv_expiry
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'blood_inventories'
      AND INDEX_NAME = 'idx_blood_inv_expiry'
);
SET @sql = IF(@idx_exists = 0,
    'CREATE INDEX idx_blood_inv_expiry ON blood_inventories(expiry_date)',
    'DO 0'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
