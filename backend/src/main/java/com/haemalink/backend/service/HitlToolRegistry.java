package com.haemalink.backend.service;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.haemalink.backend.exception.ForbiddenOperationException;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.regex.Pattern;

/**
 * Immutable server-authoritative registry of approved sensitive HITL tools.
 * Maps exact tool names to required roles, permitted target types, and strict parameter schemas.
 * Rejects unknown tools, unauthorized target types, unexpected parameters, and sensitive PII/secrets.
 */
@Component
public class HitlToolRegistry {

    private static final ObjectMapper objectMapper = new ObjectMapper();

    private static final Pattern SENSITIVE_KEY_PATTERN =
            Pattern.compile(".*(password|secret|token|jwt|otp|bearer|apikey).*$", Pattern.CASE_INSENSITIVE);

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("(?i).*\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b.*");

    private static final Pattern PHONE_CONSECUTIVE_PATTERN =
            Pattern.compile(".*\\b\\d{7,15}\\b.*");

    private static final Pattern PHONE_FORMATTED_PATTERN =
            Pattern.compile(".*(?:\\+\\d{1,3}[\\s-]?)?(?:\\(\\d{2,4}\\)|\\b\\d{2,4})[\\s.-]\\d{3,4}[\\s.-]\\d{3,4}\\b.*");

    private final Map<String, HitlToolDefinition> registry;

    public HitlToolRegistry() {
        Map<String, HitlToolDefinition> map = new HashMap<>();

        // 1. adjust_hospital_stock
        map.put("adjust_hospital_stock", new HitlToolDefinition(
                "adjust_hospital_stock",
                "ROLE_HOSPITAL",
                "INVENTORY",
                Set.of("batchReferenceId", "adjustmentUnits", "reason"),
                Set.of("adjustmentUnits", "reason")
        ));

        // 2. create_inventory_batch
        map.put("create_inventory_batch", new HitlToolDefinition(
                "create_inventory_batch",
                "ROLE_HOSPITAL",
                "INVENTORY",
                Set.of("bloodGroup", "componentType", "availableUnits", "collectionDate", "expiryDate", "notes"),
                Set.of("bloodGroup", "componentType", "availableUnits", "collectionDate", "expiryDate")
        ));

        // 3. update_inventory_status
        map.put("update_inventory_status", new HitlToolDefinition(
                "update_inventory_status",
                "ROLE_HOSPITAL",
                "INVENTORY",
                Set.of("batchReferenceId", "status", "reason"),
                Set.of("status", "reason")
        ));

        // 4. discard_inventory_batch
        map.put("discard_inventory_batch", new HitlToolDefinition(
                "discard_inventory_batch",
                "ROLE_HOSPITAL",
                "INVENTORY",
                Set.of("batchReferenceId", "reason"),
                Set.of("reason")
        ));

        // 5. update_hospital_request_status
        map.put("update_hospital_request_status", new HitlToolDefinition(
                "update_hospital_request_status",
                "ROLE_HOSPITAL",
                "BLOOD_REQUEST",
                Set.of("ticketId", "status", "notes"),
                Set.of("status")
        ));

        // 6. admin_update_request
        map.put("admin_update_request", new HitlToolDefinition(
                "admin_update_request",
                "ROLE_ADMIN",
                "REQUEST",
                Set.of("ticketId", "status", "priority", "notes"),
                Set.of("status")
        ));

        // 7. admin_review_hospital
        map.put("admin_review_hospital", new HitlToolDefinition(
                "admin_review_hospital",
                "ROLE_ADMIN",
                "HOSPITAL",
                Set.of("hospitalReferenceId", "decision", "reviewerNotes"),
                Set.of("decision")
        ));

        // 8. admin_suspend_hospital
        map.put("admin_suspend_hospital", new HitlToolDefinition(
                "admin_suspend_hospital",
                "ROLE_ADMIN",
                "HOSPITAL",
                Set.of("hospitalReferenceId", "reason"),
                Set.of("reason")
        ));

        // 9. admin_reinstate_hospital
        map.put("admin_reinstate_hospital", new HitlToolDefinition(
                "admin_reinstate_hospital",
                "ROLE_ADMIN",
                "HOSPITAL",
                Set.of("hospitalReferenceId", "notes"),
                Set.of()
        ));

        // 10. admin_verify_doctor
        map.put("admin_verify_doctor", new HitlToolDefinition(
                "admin_verify_doctor",
                "ROLE_ADMIN",
                "DOCTOR",
                Set.of("doctorReferenceId", "notes"),
                Set.of()
        ));

        // 11. admin_suspend_doctor
        map.put("admin_suspend_doctor", new HitlToolDefinition(
                "admin_suspend_doctor",
                "ROLE_ADMIN",
                "DOCTOR",
                Set.of("doctorReferenceId", "reason"),
                Set.of("reason")
        ));

        // 12. admin_reinstate_doctor
        map.put("admin_reinstate_doctor", new HitlToolDefinition(
                "admin_reinstate_doctor",
                "ROLE_ADMIN",
                "DOCTOR",
                Set.of("doctorReferenceId", "notes"),
                Set.of()
        ));

        // 13. admin_reveal_donor_contact
        map.put("admin_reveal_donor_contact", new HitlToolDefinition(
                "admin_reveal_donor_contact",
                "ROLE_ADMIN",
                "DONOR_REVEAL",
                Set.of("donorReferenceId", "reason"),
                Set.of("reason")
        ));

        // 14. admin_update_platform_setting
        map.put("admin_update_platform_setting", new HitlToolDefinition(
                "admin_update_platform_setting",
                "ROLE_ADMIN",
                "SETTING",
                Set.of("settingKey", "settingValue", "description"),
                Set.of("settingKey", "settingValue")
        ));

        this.registry = Collections.unmodifiableMap(map);
    }

    /**
     * Resolves the authoritative tool definition or throws IllegalArgumentException.
     */
    public HitlToolDefinition getDefinition(String toolName) {
        if (toolName == null || !registry.containsKey(toolName.trim())) {
            throw new IllegalArgumentException("Unknown or unapproved sensitive tool: " + toolName);
        }
        return registry.get(toolName.trim());
    }

    /**
     * Validates target type against the server-authoritative permitted target type.
     */
    public void validateTargetType(HitlToolDefinition definition, String targetType) {
        if (targetType == null || !definition.permittedTargetType().equalsIgnoreCase(targetType.trim())) {
            throw new IllegalArgumentException(
                    "Invalid target type [" + targetType + "] for tool [" + definition.toolName() +
                    "]. Permitted target type is: " + definition.permittedTargetType()
            );
        }
    }

    /**
     * Strictly validates the canonical JSON payload against the tool's permitted parameter schema.
     * Rejects unexpected fields, missing required fields, and sensitive values (passwords, JWTs, OTPs, donor PII).
     *
     * @param definition Tool definition.
     * @param jsonString Canonical JSON string.
     * @return Deterministically normalized, sorted JSON string.
     */
    public String validateAndNormalizeParameters(HitlToolDefinition definition, String jsonString) {
        if (jsonString == null || jsonString.isBlank()) {
            throw new IllegalArgumentException("Canonical parameters JSON cannot be null or blank");
        }

        JsonNode rootNode;
        try {
            rootNode = objectMapper.readTree(jsonString);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Malformed JSON in canonical parameters: " + e.getMessage(), e);
        }

        if (!rootNode.isObject()) {
            throw new IllegalArgumentException("Canonical parameters must be a valid JSON object");
        }

        Map<String, Object> validatedMap = new TreeMap<>(); // Lexicographical sort
        Set<String> presentKeys = new HashSet<>();

        for (Map.Entry<String, JsonNode> field : rootNode.properties()) {
            String key = field.getKey();
            JsonNode valueNode = field.getValue();

            // 1. Check if key is permitted
            if (!definition.allowedParameterKeys().contains(key)) {
                throw new IllegalArgumentException(
                        "Unexpected parameter field [" + key + "] for tool [" + definition.toolName() + "]"
                );
            }

            // 2. Sensitive key pattern check
            if (SENSITIVE_KEY_PATTERN.matcher(key).matches()) {
                throw new IllegalArgumentException("Sensitive parameter key rejected: " + key);
            }

            // 3. Inspect text values for forbidden sensitive data (OTPs, passwords, JWTs, donor phone/email)
            if (valueNode.isTextual()) {
                String text = valueNode.asText().trim();

                // Dedicated strict validation for donor contact reveal justifications
                if ("admin_reveal_donor_contact".equalsIgnoreCase(definition.toolName()) && "reason".equals(key)) {
                    DonorRevealJustificationValidator.validateJustification(text);
                }

                if (text.startsWith("eyJ") && text.length() > 50) {
                    throw new IllegalArgumentException("JWT or bearer token detected in parameters. Storing credentials in approval tickets is strictly prohibited.");
                }

                if (EMAIL_PATTERN.matcher(text).matches()) {
                    throw new IllegalArgumentException("Personal email address detected in parameters. Storing donor PII in approval tickets is strictly prohibited.");
                }

                if (PHONE_CONSECUTIVE_PATTERN.matcher(text).matches() || PHONE_FORMATTED_PATTERN.matcher(text).matches()) {
                    throw new IllegalArgumentException("Personal phone number detected in parameters. Storing donor PII in approval tickets is strictly prohibited.");
                }

                validatedMap.put(key, text);
            } else if (valueNode.isInt() || valueNode.isLong()) {
                validatedMap.put(key, valueNode.asLong());
            } else if (valueNode.isBoolean()) {
                validatedMap.put(key, valueNode.asBoolean());
            } else if (valueNode.isNull()) {
                validatedMap.put(key, null);
            } else {
                throw new IllegalArgumentException("Unsupported JSON value type for parameter [" + key + "]");
            }

            presentKeys.add(key);
        }

        // 4. Verify required keys
        for (String reqKey : definition.requiredParameterKeys()) {
            if (!presentKeys.contains(reqKey)) {
                throw new IllegalArgumentException(
                        "Missing required parameter field [" + reqKey + "] for tool [" + definition.toolName() + "]"
                );
            }
        }

        try {
            return objectMapper.writeValueAsString(validatedMap);
        } catch (JacksonException e) {
            throw new IllegalStateException("Failed to serialize normalized canonical parameters", e);
        }
    }
}
