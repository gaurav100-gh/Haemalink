-- TiDB-compatible variant of db/migration/V1__initial_schema.sql.
-- No dynamic SQL present; statements are unchanged.
-- =====================================================================
-- HaemaLink Flyway Migration V1: Initial Foundational Schema
--   * hospitals: healthcare facility partner registry
--   * donors: volunteer donor registry
--   * blood_requests: emergency blood requests registry
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Safe to re-run: tables use IF NOT EXISTS.
-- =====================================================================

CREATE TABLE IF NOT EXISTS hospitals (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    hospital_reference_id VARCHAR(32) NOT NULL,
    hospital_name VARCHAR(150) NOT NULL,
    reg_number VARCHAR(80) NOT NULL,
    email VARCHAR(120) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    address VARCHAR(255) NOT NULL,
    city VARCHAR(80) NOT NULL,
    contact_person VARCHAR(120) NOT NULL,
    hospital_type VARCHAR(100) NOT NULL,
    blood_bank_available BIT(1) NOT NULL,
    registered_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_hospitals_reference_id UNIQUE (hospital_reference_id),
    CONSTRAINT uk_hospitals_reg_number UNIQUE (reg_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS donors (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    donor_reference_id VARCHAR(32) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    age INT NOT NULL,
    gender VARCHAR(20) NOT NULL,
    blood_group VARCHAR(10) NOT NULL,
    city VARCHAR(80) NOT NULL,
    location VARCHAR(255) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    email VARCHAR(120) NOT NULL,
    availability_status VARCHAR(60) NOT NULL,
    last_donated VARCHAR(60) NULL,
    consent_agreed BIT(1) NOT NULL,
    registered_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_donors_reference_id UNIQUE (donor_reference_id),
    CONSTRAINT uk_donors_email UNIQUE (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS blood_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(32) NOT NULL,
    patient_name VARCHAR(120) NOT NULL,
    blood_group VARCHAR(10) NOT NULL,
    units_required INT NOT NULL,
    hospital_name VARCHAR(150) NOT NULL,
    city VARCHAR(80) NOT NULL,
    location VARCHAR(255) NOT NULL,
    contact_number VARCHAR(30) NOT NULL,
    required_date VARCHAR(30) NOT NULL,
    priority VARCHAR(60) NOT NULL,
    notes VARCHAR(1000) NULL,
    status VARCHAR(60) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_blood_requests_ticket_id UNIQUE (ticket_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
