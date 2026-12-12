-- TiDB-compatible variant of db/migration/V4__blood_bank_inventory.sql.
-- Dynamic SQL blocks replaced with equivalent plain DDL (no prepared statements).
-- =====================================================================
-- HaemaLink Flyway Migration V4: Blood Bank Inventory Management
--   * blood_inventories: batch tracking with units, blood group, component, expiry
--   * foreign key to hospitals(id)
--   * indexes for fast queries on hospital, blood group, component, status, expiry
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Not re-runnable: tables use IF NOT EXISTS, but constraints/indexes are
-- applied unconditionally. Flyway applies this migration once.
-- =====================================================================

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

-- Foreign Key: fk_blood_inventories_hospital
ALTER TABLE blood_inventories ADD CONSTRAINT fk_blood_inventories_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE RESTRICT;

-- Indexes
CREATE INDEX idx_blood_inv_hospital ON blood_inventories(hospital_id);
CREATE INDEX idx_blood_inv_group_comp ON blood_inventories(blood_group, component_type);
CREATE INDEX idx_blood_inv_status ON blood_inventories(status);
CREATE INDEX idx_blood_inv_expiry ON blood_inventories(expiry_date);
