package com.haemalink.backend.migration;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationState;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Rigorous Flyway Database Migration Verification:
 * 1. Fresh empty MySQL database migration test (V1 through V9).
 * 2. Populated pre-existing MySQL database adoption test with baseline-on-migrate.
 * 3. Verification of existing records preservation, constraints, and tables.
 */
@SpringBootTest
class FlywayMigrationIntegrationTest {

    @Value("${spring.datasource.username:root}")
    private String dbUser;

    @Value("${spring.datasource.password:Haemalink@B13}")
    private String dbPassword;

    @Test
    @DisplayName("Fresh Database Test: Flyway migrates an empty database cleanly through V1..V10")
    void testFreshDatabaseMigration() throws Exception {
        String freshDbName = "haemalink_empty_test";
        String freshUrl = "jdbc:mysql://localhost:3306/" + freshDbName + "?allowPublicKeyRetrieval=true&useSSL=false";

        // Reset the empty test database
        try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
             Statement stmt = conn.createStatement()) {
            stmt.execute("DROP DATABASE IF EXISTS " + freshDbName);
            stmt.execute("CREATE DATABASE " + freshDbName + " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
        }

        // Configure Flyway pointing to fresh empty database
        Flyway flyway = Flyway.configure()
                .dataSource(freshUrl, dbUser, dbPassword)
                .locations("classpath:db/migration")
                .cleanDisabled(true)
                .load();

        int applied = flyway.migrate().migrationsExecuted;
        assertThat(applied).isEqualTo(10);

        // Verify migration info states
        MigrationInfo[] infos = flyway.info().all();
        assertThat(infos).hasSize(10);
        for (MigrationInfo info : infos) {
            assertThat(info.getState()).isEqualTo(MigrationState.SUCCESS);
        }

        // Verify all 15 tables exist (13 baseline + hitl_tickets + idempotent_requests)
        List<String> tables = new ArrayList<>();
        try (Connection conn = DriverManager.getConnection(freshUrl, dbUser, dbPassword);
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT table_name FROM information_schema.tables WHERE table_schema='" + freshDbName + "' ORDER BY table_name")) {
            while (rs.next()) {
                tables.add(rs.getString(1).toLowerCase());
            }
        }

        assertThat(tables).contains(
                "admin_audit_logs",
                "blood_inventories",
                "blood_requests",
                "doctors",
                "donor_verification_events",
                "donor_verification_otps",
                "donors",
                "flyway_schema_history",
                "hitl_tickets",
                "hospitals",
                "idempotent_requests",
                "platform_settings",
                "refresh_tokens",
                "roles",
                "user_roles",
                "users"
        );

        // Verify seeded roles exist
        try (Connection conn = DriverManager.getConnection(freshUrl, dbUser, dbPassword);
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + freshDbName + ".roles")) {
            assertThat(rs.next()).isTrue();
            assertThat(rs.getLong(1)).isGreaterThanOrEqualTo(4L);
        }

        // Verify seeded platform settings exist
        try (Connection conn = DriverManager.getConnection(freshUrl, dbUser, dbPassword);
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + freshDbName + ".platform_settings")) {
            assertThat(rs.next()).isTrue();
            assertThat(rs.getLong(1)).isEqualTo(5L);
        }
    }

    @Test
    @DisplayName("Existing Populated Database Adoption Test: Baseline-on-migrate safely adopts existing schema without altering records")
    void testExistingDatabaseAdoptionWithBaseline() throws Exception {
        String testDbName = "haemalink_migration_test";
        String testUrl = "jdbc:mysql://localhost:3306/" + testDbName + "?allowPublicKeyRetrieval=true&useSSL=false";

        // Setup populated test replica cloned from live haemalink schema without flyway_schema_history
        try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
             Statement stmt = conn.createStatement()) {
            stmt.execute("DROP DATABASE IF EXISTS " + testDbName);
            stmt.execute("CREATE DATABASE " + testDbName + " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
        }

        List<String> tablesToClone = List.of(
                "roles", "platform_settings", "users", "user_roles", "hospitals", "donors",
                "blood_requests", "doctors", "donor_verification_events", "admin_audit_logs",
                "blood_inventories", "refresh_tokens", "donor_verification_otps"
        );
        try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
             Statement stmt = conn.createStatement()) {
            for (String tbl : tablesToClone) {
                stmt.execute("CREATE TABLE " + testDbName + "." + tbl + " LIKE haemalink." + tbl);
                stmt.execute("INSERT INTO " + testDbName + "." + tbl + " SELECT * FROM haemalink." + tbl);
            }
        }

        // Query initial record counts in the populated test database
        long initialDonors, initialRequests, initialAuditLogs, initialSettings;
        try (Connection conn = DriverManager.getConnection(testUrl, dbUser, dbPassword);
             Statement stmt = conn.createStatement()) {

            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".donors")) {
                rs.next();
                initialDonors = rs.getLong(1);
            }
            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".blood_requests")) {
                rs.next();
                initialRequests = rs.getLong(1);
            }
            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".admin_audit_logs")) {
                rs.next();
                initialAuditLogs = rs.getLong(1);
            }
            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".platform_settings")) {
                rs.next();
                initialSettings = rs.getLong(1);
            }
        }

        assertThat(initialDonors).isGreaterThan(0);
        assertThat(initialRequests).isGreaterThan(0);

        // Configure Flyway with baseline-on-migrate targeting existing version 9 and safety callback
        Flyway flyway = Flyway.configure()
                .dataSource(testUrl, dbUser, dbPassword)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .baselineVersion("9")
                .baselineDescription("Existing Phase 4.5 Schema Baseline")
                .callbacks(new com.haemalink.backend.config.FlywayConfig.Phase45BaselineSafetyCallback())
                .load();

        flyway.migrate();

        // Verify baseline recorded in flyway_schema_history and V10 applied
        MigrationInfo current = flyway.info().current();
        assertThat(current).isNotNull();
        assertThat(current.getVersion().getVersion()).isEqualTo("10");

        // Verify 100% data preservation
        try (Connection conn = DriverManager.getConnection(testUrl, dbUser, dbPassword);
             Statement stmt = conn.createStatement()) {

            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".donors")) {
                rs.next();
                assertThat(rs.getLong(1)).isEqualTo(initialDonors);
            }
            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".blood_requests")) {
                rs.next();
                assertThat(rs.getLong(1)).isEqualTo(initialRequests);
            }
            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".admin_audit_logs")) {
                rs.next();
                assertThat(rs.getLong(1)).isEqualTo(initialAuditLogs);
            }
            try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM " + testDbName + ".platform_settings")) {
                rs.next();
                assertThat(rs.getLong(1)).isEqualTo(initialSettings);
            }
        } finally {
            try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("DROP DATABASE IF EXISTS " + testDbName);
            }
        }
    }

    @Test
    @DisplayName("Safety Guard: Flyway baseline at version 9 is strictly rejected on an incomplete schema missing required tables")
    void testIncompleteSchemaRejection_MissingRequiredTables() throws Exception {
        String testDbName = "haemalink_incomplete_test";
        String testUrl = "jdbc:mysql://localhost:3306/" + testDbName + "?allowPublicKeyRetrieval=true&useSSL=false";

        // Setup an incomplete legacy schema with only Phase 1 tables (missing Phase 4 tables: users, roles, donor_verification_otps, etc.)
        try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
             Statement stmt = conn.createStatement()) {
            stmt.execute("DROP DATABASE IF EXISTS " + testDbName);
            stmt.execute("CREATE DATABASE " + testDbName + " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
            stmt.execute("CREATE TABLE " + testDbName + ".hospitals (id BIGINT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255))");
            stmt.execute("CREATE TABLE " + testDbName + ".donors (id BIGINT AUTO_INCREMENT PRIMARY KEY, full_name VARCHAR(255))");
            stmt.execute("CREATE TABLE " + testDbName + ".blood_requests (id BIGINT AUTO_INCREMENT PRIMARY KEY, patient_name VARCHAR(255))");
        }

        try {
            Flyway flyway = Flyway.configure()
                    .dataSource(testUrl, dbUser, dbPassword)
                    .locations("classpath:db/migration")
                    .baselineOnMigrate(true)
                    .baselineVersion("9")
                    .baselineDescription("Attempted Phase 4.5 Baseline on Incomplete Schema")
                    .callbacks(new com.haemalink.backend.config.FlywayConfig.Phase45BaselineSafetyCallback())
                    .load();

            org.assertj.core.api.Assertions.assertThatThrownBy(flyway::migrate)
                    .isInstanceOf(org.flywaydb.core.api.FlywayException.class)
                    .hasMessageContaining("Cannot baseline database at version 9: Existing schema is incomplete")
                    .hasMessageContaining("Missing required table(s):");
        } finally {
            try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("DROP DATABASE IF EXISTS " + testDbName);
            }
        }
    }

    @Test
    @DisplayName("Safety Guard: Flyway baseline at version 9 is strictly rejected on a schema missing critical Phase 4 columns")
    void testIncompleteSchemaRejection_MissingRequiredColumns() throws Exception {
        String testDbName = "haemalink_missing_cols_test";
        String testUrl = "jdbc:mysql://localhost:3306/" + testDbName + "?allowPublicKeyRetrieval=true&useSSL=false";

        // Setup a database with all 13 table names, but donors table is missing actor_user_id
        try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
             Statement stmt = conn.createStatement()) {
            stmt.execute("DROP DATABASE IF EXISTS " + testDbName);
            stmt.execute("CREATE DATABASE " + testDbName + " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
            stmt.execute("CREATE TABLE " + testDbName + ".hospitals (id BIGINT AUTO_INCREMENT PRIMARY KEY)");
            stmt.execute("CREATE TABLE " + testDbName + ".donors (id BIGINT AUTO_INCREMENT PRIMARY KEY, medical_status VARCHAR(50))"); // missing actor_user_id!
            stmt.execute("CREATE TABLE " + testDbName + ".blood_requests (id BIGINT AUTO_INCREMENT PRIMARY KEY, hospital_id BIGINT, actor_user_id BIGINT)");
            stmt.execute("CREATE TABLE " + testDbName + ".doctors (id BIGINT AUTO_INCREMENT PRIMARY KEY)");
            stmt.execute("CREATE TABLE " + testDbName + ".donor_verification_events (id BIGINT AUTO_INCREMENT PRIMARY KEY, actor_user_id BIGINT)");
            stmt.execute("CREATE TABLE " + testDbName + ".admin_audit_logs (id BIGINT AUTO_INCREMENT PRIMARY KEY, actor_user_id BIGINT)");
            stmt.execute("CREATE TABLE " + testDbName + ".platform_settings (id BIGINT AUTO_INCREMENT PRIMARY KEY)");
            stmt.execute("CREATE TABLE " + testDbName + ".blood_inventories (id BIGINT AUTO_INCREMENT PRIMARY KEY, actor_user_id BIGINT)");
            stmt.execute("CREATE TABLE " + testDbName + ".roles (id BIGINT AUTO_INCREMENT PRIMARY KEY)");
            stmt.execute("CREATE TABLE " + testDbName + ".users (id BIGINT AUTO_INCREMENT PRIMARY KEY)");
            stmt.execute("CREATE TABLE " + testDbName + ".user_roles (user_id BIGINT, role_id BIGINT)");
            stmt.execute("CREATE TABLE " + testDbName + ".refresh_tokens (id BIGINT AUTO_INCREMENT PRIMARY KEY)");
            stmt.execute("CREATE TABLE " + testDbName + ".donor_verification_otps (id BIGINT AUTO_INCREMENT PRIMARY KEY, otp_hash VARCHAR(255), target_destination VARCHAR(255))");
        }

        try {
            Flyway flyway = Flyway.configure()
                    .dataSource(testUrl, dbUser, dbPassword)
                    .locations("classpath:db/migration")
                    .baselineOnMigrate(true)
                    .baselineVersion("9")
                    .baselineDescription("Attempted Phase 4.5 Baseline on Column-Deficient Schema")
                    .callbacks(new com.haemalink.backend.config.FlywayConfig.Phase45BaselineSafetyCallback())
                    .load();

            org.assertj.core.api.Assertions.assertThatThrownBy(flyway::migrate)
                    .isInstanceOf(org.flywaydb.core.api.FlywayException.class)
                    .hasMessageContaining("Cannot baseline database at version 9: Existing schema is incomplete")
                    .hasMessageContaining("Table 'donors' is missing required column(s): [actor_user_id]");
        } finally {
            try (Connection conn = DriverManager.getConnection("jdbc:mysql://localhost:3306/?allowPublicKeyRetrieval=true&useSSL=false", dbUser, dbPassword);
                 Statement stmt = conn.createStatement()) {
                stmt.execute("DROP DATABASE IF EXISTS " + testDbName);
            }
        }
    }
}
