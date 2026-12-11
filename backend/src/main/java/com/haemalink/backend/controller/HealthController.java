package com.haemalink.backend.controller;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class HealthController {

    private final String databaseSchema;

    public HealthController() {
        this("");
    }

    @Autowired
    public HealthController(@Value("${spring.datasource.url:}") String datasourceUrl) {
        this.databaseSchema = extractSchemaName(datasourceUrl);
    }

    @GetMapping("/health")
    public Map<String, Object> getHealth() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "HaemaLink backend is running");
        body.put("databaseSchema", databaseSchema);
        body.put("syntheticIsolation", "haemalink_empty_test".equalsIgnoreCase(databaseSchema)
                || "haemalink_synthetic_test".equalsIgnoreCase(databaseSchema));
        return body;
    }

    private static String extractSchemaName(String jdbcUrl) {
        if (jdbcUrl == null || jdbcUrl.trim().isEmpty()) {
            return "unknown";
        }
        String withoutQuery = jdbcUrl.split("\\?", 2)[0];
        int lastSlash = withoutQuery.lastIndexOf('/');
        if (lastSlash == -1 || lastSlash == withoutQuery.length() - 1) {
            return "unknown";
        }
        return withoutQuery.substring(lastSlash + 1).trim();
    }
}
