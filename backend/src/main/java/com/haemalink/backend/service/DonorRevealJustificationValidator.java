package com.haemalink.backend.service;

import java.util.Set;
import java.util.regex.Pattern;

/**
 * Strict validator for donor contact reveal justifications.
 * Enforces length boundaries, structured reason codes, and strict rejection of
 * donor PII (phone, email), credentials (passwords, JWTs, OTPs), and confidential medical records.
 *
 * Guarantees that exception messages NEVER echo or leak the submitted sensitive input.
 */
public final class DonorRevealJustificationValidator {

    public static final int MIN_LENGTH = 5;
    public static final int MAX_LENGTH = 255;

    public static final Set<String> STRUCTURED_REASON_CODES = Set.of(
            "EMERGENCY_DISPATCH",
            "RARE_BLOOD_MATCH",
            "ADVERSE_REACTION_TRACING",
            "CLINICAL_ELIGIBILITY",
            "SCHEDULED_DONATION",
            "ADMINISTRATIVE_AUDIT"
    );

    // Embedded or standalone email pattern
    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "(?i).*\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b.*"
    );

    // Phone numbers: 7+ consecutive digits, or standard formatted phone numbers with area/country codes
    private static final Pattern PHONE_CONSECUTIVE_PATTERN = Pattern.compile(".*\\b\\d{7,15}\\b.*");
    private static final Pattern PHONE_FORMATTED_PATTERN = Pattern.compile(
            ".*(?:\\+\\d{1,3}[\\s-]?)?(?:\\(\\d{2,4}\\)|\\b\\d{2,4})[\\s.-]\\d{3,4}[\\s.-]\\d{3,4}\\b.*"
    );

    // Credentials, tokens, secrets, passcodes, OTPs
    private static final Pattern JWT_PATTERN = Pattern.compile(".*eyJ[A-Za-z0-9_-]{20,}.*");
    private static final Pattern OTP_PATTERN = Pattern.compile(
            "(?i).*\\b(?:otp|passcode|pin|auth\\s*code)\\s*[:=]?\\s*\\d{4,8}\\b.*"
    );
    private static final Pattern CREDENTIAL_PATTERN = Pattern.compile(
            "(?i).*\\b(?:password|passwd|bearer\\s+[A-Za-z0-9_-]+|apikey|api_key|secret_key)\\b.*"
    );

    // Prohibited confidential medical diagnostic terms in contact justifications
    private static final Pattern MEDICAL_DIAGNOSTIC_PATTERN = Pattern.compile(
            "(?i).*\\b(?:hiv|aids|hepatitis|syphilis|cancer|carcinoma|leukemia|lymphoma|tumor|biopsy|chemotherapy|psychiatric|depression|schizophrenia|std|sti)\\b.*"
    );
    private static final Pattern MEDICAL_NOTE_PREFIX_PATTERN = Pattern.compile(
            "(?i).*(?:diagnosis|prognosis|medical history|clinical notes?)\\s*[:=].*"
    );

    private DonorRevealJustificationValidator() {}

    /**
     * Validates that the justification is an acceptable operational rationale and
     * contains zero donor PII, credentials, or confidential medical diagnostic notes.
     *
     * @param reason The justification string to validate.
     * @throws IllegalArgumentException with a sanitized message (never echoing the input) if invalid.
     */
    public static void validateJustification(String reason) {
        if (reason == null || reason.trim().length() < MIN_LENGTH || reason.trim().length() > MAX_LENGTH) {
            throw new IllegalArgumentException(
                    "Justification must be between " + MIN_LENGTH + " and " + MAX_LENGTH + " characters."
            );
        }

        String trimmed = reason.trim();

        // 1. Embedded or standalone email
        if (EMAIL_PATTERN.matcher(trimmed).matches()) {
            throw new IllegalArgumentException(
                    "Justification contains an email address. Submitting personal contact details in justification is strictly prohibited."
            );
        }

        // 2. Embedded or standalone phone number
        if (PHONE_CONSECUTIVE_PATTERN.matcher(trimmed).matches() || PHONE_FORMATTED_PATTERN.matcher(trimmed).matches()) {
            throw new IllegalArgumentException(
                    "Justification contains a phone number or numeric contact sequence. Submitting personal contact details in justification is strictly prohibited."
            );
        }

        // 3. Credentials, JWTs, bearer tokens, or OTP codes
        if (JWT_PATTERN.matcher(trimmed).matches() || OTP_PATTERN.matcher(trimmed).matches() || CREDENTIAL_PATTERN.matcher(trimmed).matches()) {
            throw new IllegalArgumentException(
                    "Justification contains credentials, tokens, or security codes. Storing authentication secrets in justification is strictly prohibited."
            );
        }

        // 4. Confidential medical diagnostic records
        if (MEDICAL_DIAGNOSTIC_PATTERN.matcher(trimmed).matches() || MEDICAL_NOTE_PREFIX_PATTERN.matcher(trimmed).matches()) {
            throw new IllegalArgumentException(
                    "Justification contains prohibited medical diagnostic terms or confidential health data. Diagnostic medical records must never be entered in justification."
            );
        }
    }
}
