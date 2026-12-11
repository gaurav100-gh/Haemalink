package com.haemalink.backend.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;

/**
 * Utility for parsing optional date-only (yyyy-MM-dd) or ISO-8601 strings into LocalDateTime boundaries.
 */
public final class DateRangeHelper {

    private DateRangeHelper() {
    }

    public static LocalDateTime parseStart(String str) {
        if (str == null || str.trim().isEmpty()) {
            return null;
        }
        String s = str.trim();
        try {
            if (s.length() == 10) {
                return LocalDate.parse(s).atStartOfDay();
            }
            return LocalDateTime.parse(s);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    public static LocalDateTime parseEnd(String str) {
        if (str == null || str.trim().isEmpty()) {
            return null;
        }
        String s = str.trim();
        try {
            if (s.length() == 10) {
                return LocalDate.parse(s).atTime(LocalTime.MAX);
            }
            return LocalDateTime.parse(s);
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
