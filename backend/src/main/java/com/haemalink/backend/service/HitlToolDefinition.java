package com.haemalink.backend.service;

import java.util.Collections;
import java.util.Set;

/**
 * Immutable definition of an approved sensitive HITL tool.
 */
public record HitlToolDefinition(
        String toolName,
        String requiredRole,
        String permittedTargetType,
        Set<String> allowedParameterKeys,
        Set<String> requiredParameterKeys
) {
    public HitlToolDefinition {
        allowedParameterKeys = Collections.unmodifiableSet(allowedParameterKeys);
        requiredParameterKeys = Collections.unmodifiableSet(requiredParameterKeys);
    }
}
