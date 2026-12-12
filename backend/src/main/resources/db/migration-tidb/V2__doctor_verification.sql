-- TiDB-compatible variant of db/migration/V2__doctor_verification.sql.
-- Dynamic SQL blocks replaced with equivalent plain DDL (no prepared statements).
-- =====================================================================
-- HaemaLink Flyway Migration V2: Doctor Medical Verification & Eligibility
--   * doctors: clinician registry with PENDING/VERIFIED workflow
--   * donor_verification_events: append-only clinical audit ledger
--   * donors: medical verification columns & eligibility indexes
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Not re-runnable: tables use IF NOT EXISTS, but added columns, indexes and
-- constraints are applied unconditionally. Flyway applies this migration once.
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
ALTER TABLE donors ADD COLUMN medical_status VARCHAR(20) NOT NULL DEFAULT 'UNVERIFIED' AFTER availability_status;

-- 4. donors.medical_reviewed_by
ALTER TABLE donors ADD COLUMN medical_reviewed_by BIGINT NULL;

-- 5. donors.medical_reviewed_at
ALTER TABLE donors ADD COLUMN medical_reviewed_at DATETIME(6) NULL;

-- 6. donors.medical_notes
ALTER TABLE donors ADD COLUMN medical_notes VARCHAR(500) NULL;

-- 7. donors.availability_updated_at
ALTER TABLE donors ADD COLUMN availability_updated_at DATETIME(6) NULL;

-- 8. Index idx_donors_medical_status
ALTER TABLE donors ADD INDEX idx_donors_medical_status (medical_status);

-- 9. Index idx_donors_medical_reviewer
ALTER TABLE donors ADD INDEX idx_donors_medical_reviewer (medical_reviewed_by);

-- 10. Foreign key fk_donors_reviewer
ALTER TABLE donors ADD CONSTRAINT fk_donors_reviewer FOREIGN KEY (medical_reviewed_by) REFERENCES doctors (id);
