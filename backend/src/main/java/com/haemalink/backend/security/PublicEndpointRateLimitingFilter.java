package com.haemalink.backend.security;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/**
 * IP-based rate limiting filter for public authentication and registration entrypoints.
 *
 * <p>Protects against brute-force credential stuffing and abusive account registration.
 * Uses a thread-safe bounded Caffeine cache with LRU/W-TinyLFU eviction and access expiration
 * to prevent unbounded memory growth from arbitrary or distributed IP addresses.</p>
 *
 * <p>By default, ignores client-supplied forwarding headers (e.g. {@code X-Forwarded-For})
 * to prevent spoofing, unless explicitly enabled in trusted reverse-proxy deployments
 * via {@code haemalink.rate-limit.trust-forwarded-headers=true}.</p>
 */
@Component
public class PublicEndpointRateLimitingFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(PublicEndpointRateLimitingFilter.class);

    private static final Set<String> LOGIN_PATHS = Set.of(
            "/api/auth/login"
    );

    private static final Set<String> REGISTER_PATHS = Set.of(
            "/api/auth/register-doctor",
            "/api/doctors/register",
            "/api/auth/register-hospital",
            "/api/hospital/register",
            "/api/auth/register-donor",
            "/api/donor/register",
            "/api/donors",
            "/api/donors/register",
            "/api/hospitals"
    );

    private final boolean enabled;
    private final boolean trustForwardedHeaders;
    private final int loginMaxRequests;
    private final int registerMaxRequests;
    private final long windowMillis;
    private final long windowSeconds;
    private final long maxCacheSize;
    private final long expireAfterAccessMinutes;

    // Bounded thread-safe Caffeine cache for sliding-window tracker entries
    private final Cache<String, ClientSlidingWindow> requestCache;

    @org.springframework.beans.factory.annotation.Autowired
    public PublicEndpointRateLimitingFilter(
            @Value("${haemalink.rate-limit.enabled:${HAEMALINK_RATE_LIMIT_ENABLED:true}}") boolean enabled,
            @Value("${haemalink.rate-limit.trust-forwarded-headers:${HAEMALINK_RATE_LIMIT_TRUST_FORWARDED:false}}") boolean trustForwardedHeaders,
            @Value("${haemalink.rate-limit.login.max-requests:${HAEMALINK_RATE_LIMIT_LOGIN_MAX:10}}") int loginMaxRequests,
            @Value("${haemalink.rate-limit.register.max-requests:${HAEMALINK_RATE_LIMIT_REGISTER_MAX:5}}") int registerMaxRequests,
            @Value("${haemalink.rate-limit.window-seconds:${HAEMALINK_RATE_LIMIT_WINDOW_SECONDS:60}}") long windowSeconds,
            @Value("${haemalink.rate-limit.cache.max-size:${HAEMALINK_RATE_LIMIT_CACHE_MAX_SIZE:20000}}") long maxCacheSize,
            @Value("${haemalink.rate-limit.cache.expire-minutes:${HAEMALINK_RATE_LIMIT_CACHE_EXPIRE_MINUTES:5}}") long expireAfterAccessMinutes) {
        this(enabled, trustForwardedHeaders, loginMaxRequests, registerMaxRequests, windowSeconds, maxCacheSize, expireAfterAccessMinutes, Ticker.systemTicker());
    }

    public PublicEndpointRateLimitingFilter(
            boolean enabled,
            boolean trustForwardedHeaders,
            int loginMaxRequests,
            int registerMaxRequests,
            long windowSeconds) {
        this(enabled, trustForwardedHeaders, loginMaxRequests, registerMaxRequests, windowSeconds, 20000L, 5L, Ticker.systemTicker());
    }

    public PublicEndpointRateLimitingFilter(
            boolean enabled,
            boolean trustForwardedHeaders,
            int loginMaxRequests,
            int registerMaxRequests,
            long windowSeconds,
            long maxCacheSize,
            long expireAfterAccessMinutes,
            Ticker ticker) {
        this.enabled = enabled;
        this.trustForwardedHeaders = trustForwardedHeaders;
        this.loginMaxRequests = loginMaxRequests;
        this.registerMaxRequests = registerMaxRequests;
        this.windowSeconds = windowSeconds;
        this.windowMillis = windowSeconds * 1000L;
        this.maxCacheSize = maxCacheSize;
        this.expireAfterAccessMinutes = expireAfterAccessMinutes;

        Caffeine<Object, Object> builder = Caffeine.newBuilder()
                .maximumSize(maxCacheSize)
                .expireAfterAccess(expireAfterAccessMinutes, TimeUnit.MINUTES);
        if (ticker != null) {
            builder.ticker(ticker);
        }
        this.requestCache = builder.build();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        if (!enabled || !"POST".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = request.getRequestURI();
        // Remove trailing slash if present for uniform matching
        if (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }

        int maxLimit;
        String category;

        if (LOGIN_PATHS.contains(path)) {
            maxLimit = loginMaxRequests;
            category = "LOGIN";
        } else if (REGISTER_PATHS.contains(path)) {
            maxLimit = registerMaxRequests;
            category = "REGISTER";
        } else {
            // Not a protected public rate-limited entrypoint
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = resolveClientIp(request);
        String trackerKey = clientIp + ":" + category;
        long now = System.currentTimeMillis();
        long windowStart = now - windowMillis;

        // Retrieve or compute client's sliding window container
        ClientSlidingWindow window = requestCache.get(trackerKey, k -> new ClientSlidingWindow());
        // Synchronized only on this client's window instance, eliminating global filter contention
        boolean acquired = window.tryAcquire(now, windowStart, maxLimit);

        if (!acquired) {
            log.warn("Rate limit exceeded for category '{}' from client IP '{}'. Returning HTTP 429.", category, clientIp);
            response.setStatus(429); // HTTP 429 Too Many Requests
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setHeader("Retry-After", String.valueOf(windowSeconds));
            response.getWriter().write("{\"success\":false,\"message\":\"Rate limit exceeded. Too many requests. Please wait before attempting again.\",\"data\":null}");
            return;
        }

        filterChain.doFilter(request, response);
    }

    public String resolveClientIp(HttpServletRequest request) {
        if (trustForwardedHeaders) {
            String forwardedFor = request.getHeader("X-Forwarded-For");
            if (forwardedFor != null && !forwardedFor.trim().isEmpty()) {
                String[] ips = forwardedFor.split(",");
                if (ips.length > 0 && !ips[0].trim().isEmpty()) {
                    return ips[0].trim();
                }
            }
            String realIp = request.getHeader("X-Real-IP");
            if (realIp != null && !realIp.trim().isEmpty()) {
                return realIp.trim();
            }
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    public void clearRateLimitCache() {
        requestCache.invalidateAll();
        requestCache.cleanUp();
    }

    public long getCacheEstimatedSize() {
        requestCache.cleanUp();
        return requestCache.estimatedSize();
    }

    public ClientSlidingWindow getClientWindow(String trackerKey) {
        return requestCache.getIfPresent(trackerKey);
    }

    // Testing helper for deterministic timestamp insertion and window verification
    boolean recordRequestForTest(String clientIp, String category, long timestamp) {
        String trackerKey = clientIp + ":" + category;
        int maxLimit = "LOGIN".equalsIgnoreCase(category) ? loginMaxRequests : registerMaxRequests;
        long windowStart = timestamp - windowMillis;
        ClientSlidingWindow window = requestCache.get(trackerKey, k -> new ClientSlidingWindow());
        return window.tryAcquire(timestamp, windowStart, maxLimit);
    }

    public boolean isEnabled() {
        return enabled;
    }

    public boolean isTrustForwardedHeaders() {
        return trustForwardedHeaders;
    }

    public int getLoginMaxRequests() {
        return loginMaxRequests;
    }

    public int getRegisterMaxRequests() {
        return registerMaxRequests;
    }

    public long getWindowSeconds() {
        return windowSeconds;
    }

    public long getMaxCacheSize() {
        return maxCacheSize;
    }

    public long getExpireAfterAccessMinutes() {
        return expireAfterAccessMinutes;
    }

    /**
     * Thread-safe sliding window container per client tracking key.
     * Synchronization is isolated to this specific client instance,
     * completely eliminating global filter lock contention.
     */
    public static class ClientSlidingWindow {
        private final Deque<Long> timestamps = new ArrayDeque<>();

        public synchronized boolean tryAcquire(long now, long windowStart, int maxLimit) {
            // Evict expired timestamps outside the rolling window
            while (!timestamps.isEmpty() && timestamps.peekFirst() < windowStart) {
                timestamps.pollFirst();
            }

            if (timestamps.size() >= maxLimit) {
                return false; // Limit exceeded
            }

            timestamps.addLast(now);
            return true; // Acquired
        }

        public synchronized int getActiveCount(long windowStart) {
            while (!timestamps.isEmpty() && timestamps.peekFirst() < windowStart) {
                timestamps.pollFirst();
            }
            return timestamps.size();
        }

        public synchronized void clear() {
            timestamps.clear();
        }
    }
}
