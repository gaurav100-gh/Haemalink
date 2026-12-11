package com.haemalink.backend.security;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Utility for safely validating and normalizing phone number identifiers during
 * donor authentication. Preserves country-code boundaries so different
 * international numbers never accidentally collide.
 */
public final class PhoneNumberNormalizer {

    private static final Pattern ALLOWED_PHONE_CHARS = Pattern.compile("^\\+?[0-9(][0-9\\s\\-().]*$");
    private static final int MIN_PHONE_DIGITS = 10;
    private static final int MAX_PHONE_DIGITS = 15;
    private static final String DEFAULT_COUNTRY_CODE = "91";

    private PhoneNumberNormalizer() {
    }

    /**
     * Returns true if the trimmed identifier has strictly valid phone syntax
     * (optional leading '+' followed by digits and standard separators, no letters
     * or '@' characters) and between 10 and 15 digits.
     */
    public static boolean isValidPhoneCandidate(String raw) {
        return parse(raw) != null;
    }

    /**
     * Builds the set of digit-only canonical representations accepted for database lookup.
     * Returns an empty set if the input is not a valid phone candidate.
     */
    public static Set<String> buildQueryDigitVariants(String raw) {
        ParsedPhone parsed = parse(raw);
        if (parsed == null) {
            return Collections.emptySet();
        }
        return parsed.digitVariants;
    }

    /**
     * Verifies symmetric equivalence between a stored donor phone string and a login
     * phone input. Rejects conflicting country codes (for example, +1 vs +91).
     */
    public static boolean matches(String storedPhone, String inputPhone) {
        ParsedPhone stored = parse(storedPhone);
        ParsedPhone input = parse(inputPhone);
        if (stored == null || input == null) {
            return false;
        }
        return stored.digitVariants.contains(input.digits)
                && input.digitVariants.contains(stored.digits);
    }

    private static ParsedPhone parse(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || !ALLOWED_PHONE_CHARS.matcher(trimmed).matches()) {
            return null;
        }

        boolean hasPlus = trimmed.startsWith("+");
        String digits = trimmed.replaceAll("[^0-9]", "");
        if (digits.length() < MIN_PHONE_DIGITS || digits.length() > MAX_PHONE_DIGITS) {
            return null;
        }

        Set<String> variants = new LinkedHashSet<>();
        variants.add(digits);

        if (hasPlus) {
            // Allow "+91 <10-digit>" to match stored local 10-digit or trunk "0"-prefixed local numbers
            if (digits.length() == 12 && digits.startsWith(DEFAULT_COUNTRY_CODE)) {
                String local10 = digits.substring(2);
                variants.add(local10);
                variants.add("0" + local10);
            }
        } else {
            if (digits.length() == 10) {
                variants.add(DEFAULT_COUNTRY_CODE + digits);
                variants.add("0" + digits);
            } else if (digits.length() == 11 && digits.startsWith("0")) {
                String local10 = digits.substring(1);
                variants.add(local10);
                variants.add(DEFAULT_COUNTRY_CODE + local10);
            } else if (digits.length() == 12 && digits.startsWith(DEFAULT_COUNTRY_CODE)) {
                String local10 = digits.substring(2);
                variants.add(local10);
                variants.add("0" + local10);
            }
        }

        return new ParsedPhone(digits, Collections.unmodifiableSet(variants));
    }

    private static final class ParsedPhone {
        private final String digits;
        private final Set<String> digitVariants;

        private ParsedPhone(String digits, Set<String> digitVariants) {
            this.digits = digits;
            this.digitVariants = digitVariants;
        }
    }
}
