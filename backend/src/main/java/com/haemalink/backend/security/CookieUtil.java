package com.haemalink.backend.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Optional;

@Component
public class CookieUtil {

    public static final String REFRESH_COOKIE_NAME = "haemalink_refresh_token";

    private final boolean secure;
    private final String sameSite;
    private final long refreshExpirationDays;

    public CookieUtil(
            @Value("${haemalink.auth.cookie.secure:true}") boolean secure,
            @Value("${haemalink.auth.cookie.same-site:Strict}") String sameSite,
            @Value("${haemalink.auth.refresh-token-expiration-days:7}") long refreshExpirationDays) {
        this.secure = secure;
        this.sameSite = sameSite;
        this.refreshExpirationDays = refreshExpirationDays;
    }

    public ResponseCookie createRefreshTokenCookie(String refreshToken) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, refreshToken)
                .httpOnly(true)
                .secure(secure)
                .path("/api/auth")
                .maxAge(refreshExpirationDays * 24 * 60 * 60)
                .sameSite(sameSite)
                .build();
    }

    public ResponseCookie createCleanRefreshTokenCookie() {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(secure)
                .path("/api/auth")
                .maxAge(0)
                .sameSite(sameSite)
                .build();
    }

    public Optional<String> extractRefreshToken(HttpServletRequest request) {
        if (request.getCookies() == null) {
            return Optional.empty();
        }
        return Arrays.stream(request.getCookies())
                .filter(cookie -> REFRESH_COOKIE_NAME.equals(cookie.getName()))
                .map(Cookie::getValue)
                .filter(val -> val != null && !val.trim().isEmpty())
                .findFirst();
    }
}
