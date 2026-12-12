-- TiDB-compatible variant of db/migration/V5__auth_schema.sql.
-- Dynamic SQL blocks replaced with equivalent plain DDL (no prepared statements).
-- =====================================================================
-- HaemaLink Flyway Migration V5: Security Core & User Service Architecture
--   * roles table & standard role seeding
--   * users table for credentials, account status, and password flags
--   * user_roles mapping table
--   * refresh_tokens table (stores SHA-256 hashed tokens with rotation & family tracking)
--   * Nullable user_id foreign keys on donors, doctors, and hospitals
--
-- Target: MySQL 8.0 (verified 8.0.46)
-- Not re-runnable: tables use IF NOT EXISTS, but indexes, columns and foreign
-- keys are applied unconditionally. Flyway applies this migration once.
-- =====================================================================

-- 1. Create roles table
CREATE TABLE IF NOT EXISTS roles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    description VARCHAR(255) NULL,
    CONSTRAINT uk_roles_name UNIQUE (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed standard roles
INSERT IGNORE INTO roles (name, description) VALUES
('ROLE_DONOR', 'Volunteer blood donor account'),
('ROLE_DOCTOR', 'Licensed clinician / medical reviewer account'),
('ROLE_HOSPITAL', 'Partner hospital / blood bank institutional account'),
('ROLE_ADMIN', 'Platform super administrator account');

-- 2. Create users table
CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    password_change_required BOOLEAN NOT NULL DEFAULT FALSE,
    failed_login_attempts INT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT uk_users_email UNIQUE (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Create user_roles table
CREATE TABLE IF NOT EXISTS user_roles (
    user_id BIGINT NOT NULL,
    role_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Create refresh_tokens table
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    family_id VARCHAR(64) NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME(6) NOT NULL,
    replaced_by_hash VARCHAR(64) NULL,
    CONSTRAINT uk_refresh_tokens_hash UNIQUE (token_hash),
    CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Index on family_id
CREATE INDEX idx_refresh_tokens_family ON refresh_tokens(family_id);

-- Index on user_id
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);

-- 5. Add nullable user_id foreign key columns on donors, doctors, hospitals

-- Donors
ALTER TABLE donors ADD COLUMN user_id BIGINT NULL AFTER id;
ALTER TABLE donors ADD UNIQUE INDEX user_id (user_id);
ALTER TABLE donors ADD CONSTRAINT fk_donors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

-- Doctors
ALTER TABLE doctors ADD COLUMN user_id BIGINT NULL AFTER id;
ALTER TABLE doctors ADD UNIQUE INDEX user_id (user_id);
ALTER TABLE doctors ADD CONSTRAINT fk_doctors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

-- Hospitals
ALTER TABLE hospitals ADD COLUMN user_id BIGINT NULL AFTER id;
ALTER TABLE hospitals ADD UNIQUE INDEX user_id (user_id);
ALTER TABLE hospitals ADD CONSTRAINT fk_hospitals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
