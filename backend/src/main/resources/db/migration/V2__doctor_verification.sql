-- =====================================================================
-- HaemaLink Flyway Migration V2: Doctor Medical Verification & Eligibility
--   * doctors: clinician registry with PENDING/VERIFIED workflow
--   * donor_verification_events: append-only clinical audit ledger
--   * donors: medical verification columns & eligibility indexes
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe to re-run: tables use IF NOT EXISTS; columns/indexes guarded.
-- =====================================================================

-- 1. doctors table
CREATE TABLE IF NOT EXISTS doctors (
    id                  BIGINT       NOT NULL AUTO_INCREMENT,
    doctor_reference_id VARCHAR(32)  NOT NULL,
    full_name           VARCHAR(120) NOT NULL,
    email               VARCHAR(120) NOT NULL,
    phone               VARCHAR(30)  NOT NULL,
    reg_number          VARCHAR(80)  NOT NULL,
    specialization      VARCHAR(120) NOT NULL,
    hospital_id         BIGINT       NULL,
    status              VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    registered_at       DATETIME(6)  NOT NULL,
    verified_at         DATETIME(6)  NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_doctors_reference_id (doctor_reference_id),
    UNIQUE KEY uk_doctors_email (email),
    UNIQUE KEY uk_doctors_reg_number (reg_number),
    KEY idx_doctors_status (status),
    CONSTRAINT fk_doctors_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 2. donor_verification_events table
CREATE TABLE IF NOT EXISTS donor_verification_events (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    donor_id   BIGINT       NOT NULL,
    doctor_id  BIGINT       NOT NULL,
    decision   VARCHAR(20)  NOT NULL,
    notes      VARCHAR(500) NULL,
    created_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_dve_donor (donor_id),
    KEY idx_dve_doctor (doctor_id),
    CONSTRAINT fk_dve_donor FOREIGN KEY (donor_id) REFERENCES donors (id),
    CONSTRAINT fk_dve_doctor FOREIGN KEY (doctor_id) REFERENCES doctors (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

-- 3. donors.medical_status
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD COLUMN medical_status VARCHAR(20) NOT NULL DEFAULT ''UNVERIFIED'' AFTER availability_status',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND COLUMN_NAME = 'medical_status'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. donors.medical_reviewed_by
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD COLUMN medical_reviewed_by BIGINT NULL',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND COLUMN_NAME = 'medical_reviewed_by'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5. donors.medical_reviewed_at
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD COLUMN medical_reviewed_at DATETIME(6) NULL',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND COLUMN_NAME = 'medical_reviewed_at'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6. donors.medical_notes
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD COLUMN medical_notes VARCHAR(500) NULL',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND COLUMN_NAME = 'medical_notes'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 7. donors.availability_updated_at
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD COLUMN availability_updated_at DATETIME(6) NULL',
              'DO 0')
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND COLUMN_NAME = 'availability_updated_at'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 8. Index idx_donors_medical_status
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD INDEX idx_donors_medical_status (medical_status)',
              'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND INDEX_NAME = 'idx_donors_medical_status'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 9. Index idx_donors_medical_reviewer
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD INDEX idx_donors_medical_reviewer (medical_reviewed_by)',
              'DO 0')
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND INDEX_NAME = 'idx_donors_medical_reviewer'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 10. Foreign key fk_donors_reviewer
SET @sql = (
    SELECT IF(COUNT(*) = 0,
              'ALTER TABLE donors ADD CONSTRAINT fk_donors_reviewer FOREIGN KEY (medical_reviewed_by) REFERENCES doctors (id)',
              'DO 0')
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'donors'
      AND CONSTRAINT_NAME = 'fk_donors_reviewer'
      AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
