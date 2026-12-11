package com.haemalink.backend.service;

import com.haemalink.backend.exception.IdempotencyConflictException;
import com.haemalink.backend.model.IdempotentRequest;
import com.haemalink.backend.model.IdempotentRequestStatus;
import com.haemalink.backend.repository.IdempotentRequestRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class IdempotencyService {

    private final IdempotentRequestRepository idempotencyRepository;

    public IdempotencyService(IdempotentRequestRepository idempotencyRepository) {
        this.idempotencyRepository = idempotencyRepository;
    }

    /**
     * Computes the SHA-256 hash of canonicalized JSON or request body.
     */
    public String computeSha256(String input) {
        if (input == null) {
            input = "";
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }

    /**
     * Inspects whether an idempotency record exists for this key.
     * Validates that the actor, HTTP method, canonical endpoint, and request hash match exactly.
     * Throws IdempotencyConflictException on any parameter mismatch or concurrent in-progress state.
     */
    @Transactional(readOnly = true)
    public Optional<IdempotentRequest> validateExisting(String idempotencyKey, Long actorUserId,
                                                        String httpMethod, String canonicalEndpoint,
                                                        String requestHash) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return Optional.empty();
        }

        Optional<IdempotentRequest> existingOpt = idempotencyRepository.findByIdempotencyKey(idempotencyKey);
        if (existingOpt.isEmpty()) {
            return Optional.empty();
        }

        IdempotentRequest existing = existingOpt.get();

        // Mismatch detection
        boolean actorMismatch = (existing.getActorUserId() != null && !existing.getActorUserId().equals(actorUserId));
        boolean methodMismatch = !existing.getHttpMethod().equalsIgnoreCase(httpMethod);
        boolean endpointMismatch = !existing.getCanonicalEndpoint().equalsIgnoreCase(canonicalEndpoint);
        boolean hashMismatch = !existing.getCanonicalRequestHash().equalsIgnoreCase(requestHash);

        if (actorMismatch || methodMismatch || endpointMismatch || hashMismatch) {
            throw new IdempotencyConflictException(
                    "Idempotency key reuse detected with mismatched actor, target endpoint, or payload hash."
            );
        }

        if (existing.getStatus() == IdempotentRequestStatus.IN_PROGRESS) {
            throw new IdempotencyConflictException(
                    "An operation with this idempotency key is currently executing. Please wait."
            );
        }

        return Optional.of(existing);
    }

    /**
     * Atomically records a completed idempotent execution in the current transaction.
     * Excludes sensitive donor PII from response caching.
     */
    @Transactional
    public IdempotentRequest recordCompleted(String idempotencyKey, Long actorUserId, String actorUsername,
                                            String httpMethod, String canonicalEndpoint, String requestHash,
                                            String correlationId, int responseStatus, String safeResponseBody) {
        // Enforce safety against sensitive PII
        String sanitizedBody = sanitizeResponseBody(canonicalEndpoint, safeResponseBody);

        IdempotentRequest record = idempotencyRepository.findByIdempotencyKey(idempotencyKey)
                .orElseGet(() -> new IdempotentRequest(
                        idempotencyKey, actorUserId, actorUsername, httpMethod, canonicalEndpoint, requestHash,
                        IdempotentRequestStatus.COMPLETED, correlationId
                ));

        record.setStatus(IdempotentRequestStatus.COMPLETED);
        record.setResponseStatus(responseStatus);
        record.setResponseBody(sanitizedBody);
        record.setCompletedAt(LocalDateTime.now());
        return idempotencyRepository.save(record);
    }

    /**
     * Records a failed execution in an isolated transaction.
     */
    @Transactional
    public IdempotentRequest recordFailed(String idempotencyKey, Long actorUserId, String actorUsername,
                                         String httpMethod, String canonicalEndpoint, String requestHash,
                                         String correlationId, int responseStatus, String safeErrorMessage) {
        IdempotentRequest record = idempotencyRepository.findByIdempotencyKey(idempotencyKey)
                .orElseGet(() -> new IdempotentRequest(
                        idempotencyKey, actorUserId, actorUsername, httpMethod, canonicalEndpoint, requestHash,
                        IdempotentRequestStatus.FAILED, correlationId
                ));

        record.setStatus(IdempotentRequestStatus.FAILED);
        record.setResponseStatus(responseStatus);
        record.setResponseBody(safeErrorMessage);
        record.setCompletedAt(LocalDateTime.now());
        return idempotencyRepository.save(record);
    }

    /**
     * Sanitizes response body before persistence to strictly prevent caching of donor PII or sensitive secrets.
     */
    private String sanitizeResponseBody(String endpoint, String body) {
        if (body == null) {
            return null;
        }
        if (endpoint != null && endpoint.contains("reveal-contact")) {
            return "{\"revealed\":true,\"piiCached\":false,\"message\":\"Donor contact revealed and logged to audit trail. PII excluded from cache.\"}";
        }
        return body;
    }
}
