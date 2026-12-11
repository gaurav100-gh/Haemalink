package com.haemalink.backend.config;

import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.callback.Callback;
import org.flywaydb.core.api.callback.Context;
import org.flywaydb.core.api.callback.Event;
import org.springframework.boot.flyway.autoconfigure.FlywayConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;

/**
 * Flyway configuration and baseline safety enforcement.
 *
 * <p>Prevents incomplete, older (e.g. Phase 1-3), or corrupted schemas from being
 * silently baselined at version 9. Guarantees that only a schema verified to contain
 * all 13 Phase 4.5 tables and critical authentication/attribution columns can be
 * adopted as the Phase 4.5 baseline.</p>
 */
@Configuration
public class FlywayConfig {

    @Bean
    public FlywayConfigurationCustomizer flywayConfigurationCustomizer(Phase45BaselineSafetyCallback callback) {
        return configuration -> configuration.callbacks(callback);
    }

    @Bean
    public Phase45BaselineSafetyCallback phase45BaselineSafetyCallback() {
        return new Phase45BaselineSafetyCallback();
    }

    public static class Phase45BaselineSafetyCallback implements Callback {

        private static final Set<String> REQUIRED_TABLES = Set.of(
                "hospitals",
                "donors",
                "blood_requests",
                "doctors",
                "donor_verification_events",
                "admin_audit_logs",
                "platform_settings",
                "blood_inventories",
                "roles",
                "users",
                "user_roles",
                "refresh_tokens",
                "donor_verification_otps"
        );

        private static final Map<String, Set<String>> REQUIRED_COLUMNS = Map.of(
                "donors", Set.of("medical_status", "actor_user_id"),
                "blood_requests", Set.of("hospital_id", "actor_user_id"),
                "admin_audit_logs", Set.of("actor_user_id"),
                "blood_inventories", Set.of("actor_user_id"),
                "donor_verification_events", Set.of("actor_user_id"),
                "donor_verification_otps", Set.of("otp_hash", "target_destination")
        );

        @Override
        public boolean supports(Event event, Context context) {
            return event == Event.BEFORE_BASELINE;
        }

        @Override
        public boolean canHandleInTransaction(Event event, Context context) {
            return true;
        }

        @Override
        public String getCallbackName() {
            return "Phase45BaselineSafetyCallback";
        }

        @Override
        public void handle(Event event, Context context) {
            if (event != Event.BEFORE_BASELINE) {
                return;
            }

            Connection conn = context.getConnection();
            try {
                String schema = conn.getCatalog();
                if (schema == null || schema.isBlank()) {
                    schema = conn.getSchema();
                }

                // Verify all required tables exist in the schema being baselined
                Set<String> existingTables = new HashSet<>();
                try (PreparedStatement stmt = conn.prepareStatement(
                        "SELECT table_name FROM information_schema.tables WHERE table_schema = ?")) {
                    stmt.setString(1, schema);
                    try (ResultSet rs = stmt.executeQuery()) {
                        while (rs.next()) {
                            existingTables.add(rs.getString("table_name").toLowerCase());
                        }
                    }
                }

                List<String> missingTables = new ArrayList<>();
                for (String reqTable : REQUIRED_TABLES) {
                    if (!existingTables.contains(reqTable.toLowerCase())) {
                        missingTables.add(reqTable);
                    }
                }

                if (!missingTables.isEmpty()) {
                    throw new FlywayException(
                            "Cannot baseline database at version 9: Existing schema is incomplete or does not match verified Phase 4.5 schema. Missing required table(s): " + missingTables
                    );
                }

                // Verify all critical Phase 4.5 columns exist
                for (Map.Entry<String, Set<String>> entry : REQUIRED_COLUMNS.entrySet()) {
                    String tableName = entry.getKey();
                    Set<String> reqCols = entry.getValue();

                    Set<String> existingCols = new HashSet<>();
                    try (PreparedStatement stmt = conn.prepareStatement(
                            "SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = ?")) {
                        stmt.setString(1, schema);
                        stmt.setString(2, tableName);
                        try (ResultSet rs = stmt.executeQuery()) {
                            while (rs.next()) {
                                existingCols.add(rs.getString("column_name").toLowerCase());
                            }
                        }
                    }

                    List<String> missingCols = new ArrayList<>();
                    for (String reqCol : reqCols) {
                        if (!existingCols.contains(reqCol.toLowerCase())) {
                            missingCols.add(reqCol);
                        }
                    }

                    if (!missingCols.isEmpty()) {
                        throw new FlywayException(
                                "Cannot baseline database at version 9: Existing schema is incomplete or does not match verified Phase 4.5 schema. Table '" + tableName + "' is missing required column(s): " + missingCols
                        );
                    }
                }

            } catch (SQLException e) {
                throw new FlywayException("Failed to verify existing schema before baseline", e);
            }
        }
    }
}
