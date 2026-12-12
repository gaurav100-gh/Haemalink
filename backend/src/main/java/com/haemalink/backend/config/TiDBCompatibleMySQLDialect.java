package com.haemalink.backend.config;

import org.hibernate.dialect.MySQLDialect;

/**
 * MySQLDialect variant for TiDB releases that reject aliases in the
 * {@code FOR UPDATE OF <alias>} clause (alias support starts at TiDB v8.5.6 /
 * CLOUD.202603.1; older clusters resolve the alias as a table name).
 *
 * <p>Disabling alias locks makes Hibernate emit a plain {@code FOR UPDATE},
 * which acquires the same row locks for this application's single-table
 * locking queries. Selected for TiDB only, via the
 * {@code SPRING_JPA_PROPERTIES_HIBERNATE_DIALECT} environment variable; the
 * default MySQL dialect configured in application.properties is unchanged.
 */
public class TiDBCompatibleMySQLDialect extends MySQLDialect {

    @Override
    protected boolean supportsAliasLocks() {
        return false;
    }
}
