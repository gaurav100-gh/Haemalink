package com.haemalink.backend.security;

import com.github.benmanes.caffeine.cache.Ticker;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class PublicEndpointRateLimitingFilterTest {

    static class TestTicker implements Ticker {
        private final AtomicLong nanos = new AtomicLong();

        public void advance(long duration, TimeUnit unit) {
            nanos.addAndGet(unit.toNanos(duration));
        }

        @Override
        public long read() {
            return nanos.get();
        }
    }

    @Test
    @DisplayName("1. Cache Expiration: Inactive client entries are evicted after configured expiration time")
    void testCacheExpiration() {
        TestTicker testTicker = new TestTicker();
        // 5-minute access expiration, 20,000 max size
        PublicEndpointRateLimitingFilter filter = new PublicEndpointRateLimitingFilter(
                true, false, 10, 5, 60, 20000, 5, testTicker
        );

        long now = 100000L;
        boolean first = filter.recordRequestForTest("192.168.1.1", "LOGIN", now);
        assertThat(first).isTrue();
        assertThat(filter.getCacheEstimatedSize()).isEqualTo(1);

        // Advance ticker by 6 minutes (> 5 minutes expireAfterAccess) without any access
        testTicker.advance(6, TimeUnit.MINUTES);
        assertThat(filter.getCacheEstimatedSize()).isEqualTo(0);
        assertThat(filter.getClientWindow("192.168.1.1:LOGIN")).isNull();
    }

    @Test
    @DisplayName("2. Maximum-Size Eviction: Memory is strictly bounded to maxCacheSize entries")
    void testMaximumSizeEviction() {
        // Set maximum cache size to 5 entries
        PublicEndpointRateLimitingFilter filter = new PublicEndpointRateLimitingFilter(
                true, false, 10, 5, 60, 5, 10, Ticker.systemTicker()
        );

        // Insert requests from 20 distinct IP addresses
        for (int i = 1; i <= 20; i++) {
            filter.recordRequestForTest("10.0.0." + i, "LOGIN", System.currentTimeMillis());
        }

        // Cache must evict excess entries and remain bounded at or below maxCacheSize
        long size = filter.getCacheEstimatedSize();
        assertThat(size).isLessThanOrEqualTo(5);
    }

    @Test
    @DisplayName("3. Concurrent Requests: Thread-safe atomic counter prevents race conditions and over-allocation")
    void testConcurrentRequestsCounting() throws InterruptedException {
        // Limit: 10 login requests per window
        PublicEndpointRateLimitingFilter filter = new PublicEndpointRateLimitingFilter(
                true, false, 10, 5, 60, 20000, 5, Ticker.systemTicker()
        );

        int totalThreads = 40;
        ExecutorService executor = Executors.newFixedThreadPool(totalThreads);
        CountDownLatch readyLatch = new CountDownLatch(totalThreads);
        CountDownLatch startLatch = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger();
        AtomicInteger rejectedCount = new AtomicInteger();

        String testIp = "172.16.0.50";
        long now = System.currentTimeMillis();

        for (int i = 0; i < totalThreads; i++) {
            executor.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    boolean acquired = filter.recordRequestForTest(testIp, "LOGIN", now);
                    if (acquired) {
                        successCount.incrementAndGet();
                    } else {
                        rejectedCount.incrementAndGet();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            });
        }

        readyLatch.await(5, TimeUnit.SECONDS);
        startLatch.countDown(); // Fire all 40 requests simultaneously
        executor.shutdown();
        assertThat(executor.awaitTermination(5, TimeUnit.SECONDS)).isTrue();

        // Exactly 10 requests must succeed and exactly 30 must be rejected
        assertThat(successCount.get()).isEqualTo(10);
        assertThat(rejectedCount.get()).isEqualTo(30);
    }

    @Test
    @DisplayName("4. Sliding-Window Accuracy: Rolling window correctly evicts expired timestamps across time")
    void testSlidingWindowBehavior() {
        // Limit: 5 requests per 60 seconds
        PublicEndpointRateLimitingFilter filter = new PublicEndpointRateLimitingFilter(
                true, false, 10, 5, 60, 20000, 5, Ticker.systemTicker()
        );

        String ip = "192.168.10.5";
        long baseTime = 1000000L;

        // Make 5 requests at intervals of 10 seconds: 0s, 10s, 20s, 30s, 40s
        for (int i = 0; i < 5; i++) {
            assertThat(filter.recordRequestForTest(ip, "REGISTER", baseTime + (i * 10000))).isTrue();
        }

        // 6th request at baseTime + 45s is rejected (all 5 requests are within 45s < 60s)
        assertThat(filter.recordRequestForTest(ip, "REGISTER", baseTime + 45000)).isFalse();

        // At baseTime + 65s (window starts at baseTime + 5s):
        // Only request 0 (at 0s) is outside the window (< 5s).
        // Requests at 10s, 20s, 30s, 40s remain active.
        // Exactly one slot is freed, so request at 65s succeeds:
        assertThat(filter.recordRequestForTest(ip, "REGISTER", baseTime + 65000)).isTrue();

        // A second request at baseTime + 66s (window starts at baseTime + 6s):
        // Requests at 10s, 20s, 30s, 40s, 65s are all >= 6s (total 5 active).
        // It must be rejected:
        assertThat(filter.recordRequestForTest(ip, "REGISTER", baseTime + 66000)).isFalse();
    }

    @Test
    @DisplayName("5. Standard Limits: Login limit is 10 and Registration limit is 5")
    void testLoginAndRegisterLimits() {
        PublicEndpointRateLimitingFilter filter = new PublicEndpointRateLimitingFilter(
                true, false, 10, 5, 60, 20000, 5, Ticker.systemTicker()
        );

        String ip = "192.168.1.88";
        long now = System.currentTimeMillis();

        // Test login limit (10)
        for (int i = 0; i < 10; i++) {
            assertThat(filter.recordRequestForTest(ip, "LOGIN", now)).isTrue();
        }
        assertThat(filter.recordRequestForTest(ip, "LOGIN", now)).isFalse();

        // Test registration limit (5) for same IP (different category key)
        for (int i = 0; i < 5; i++) {
            assertThat(filter.recordRequestForTest(ip, "REGISTER", now)).isTrue();
        }
        assertThat(filter.recordRequestForTest(ip, "REGISTER", now)).isFalse();
    }

    @Test
    @DisplayName("6. HTTP 429 Filter Response: Blocked request receives HTTP 429 and Retry-After header")
    void testFilterHttp429Response() throws Exception {
        PublicEndpointRateLimitingFilter filter = new PublicEndpointRateLimitingFilter(
                true, false, 2, 2, 60, 20000, 5, Ticker.systemTicker()
        );

        MockHttpServletRequest req1 = new MockHttpServletRequest("POST", "/api/auth/login");
        req1.setRemoteAddr("203.0.113.10");
        MockHttpServletResponse res1 = new MockHttpServletResponse();
        MockFilterChain chain1 = new MockFilterChain();
        filter.doFilter(req1, res1, chain1);
        assertThat(res1.getStatus()).isEqualTo(200);

        MockHttpServletRequest req2 = new MockHttpServletRequest("POST", "/api/auth/login");
        req2.setRemoteAddr("203.0.113.10");
        MockHttpServletResponse res2 = new MockHttpServletResponse();
        MockFilterChain chain2 = new MockFilterChain();
        filter.doFilter(req2, res2, chain2);
        assertThat(res2.getStatus()).isEqualTo(200);

        // 3rd request exceeds limit
        MockHttpServletRequest req3 = new MockHttpServletRequest("POST", "/api/auth/login");
        req3.setRemoteAddr("203.0.113.10");
        MockHttpServletResponse res3 = new MockHttpServletResponse();
        MockFilterChain chain3 = new MockFilterChain();
        filter.doFilter(req3, res3, chain3);

        assertThat(res3.getStatus()).isEqualTo(429);
        assertThat(res3.getHeader("Retry-After")).isEqualTo("60");
        assertThat(res3.getContentAsString()).contains("Rate limit exceeded");
    }

    @Test
    @DisplayName("7. Forwarded Header Spoofing: Ignored by default; enabled only with explicit flag")
    void testForwardedHeaderSpoofingProtection() {
        // Default: trustForwardedHeaders = false
        PublicEndpointRateLimitingFilter secureFilter = new PublicEndpointRateLimitingFilter(
                true, false, 10, 5, 60
        );
        MockHttpServletRequest spoofedReq = new MockHttpServletRequest("POST", "/api/auth/login");
        spoofedReq.setRemoteAddr("127.0.0.1");
        spoofedReq.addHeader("X-Forwarded-For", "203.0.113.195, 10.0.0.1");
        spoofedReq.addHeader("X-Real-IP", "203.0.113.195");

        // Must resolve to remoteAddr, ignoring headers
        assertThat(secureFilter.resolveClientIp(spoofedReq)).isEqualTo("127.0.0.1");

        // When explicitly trusted in trusted proxy deployments
        PublicEndpointRateLimitingFilter trustedFilter = new PublicEndpointRateLimitingFilter(
                true, true, 10, 5, 60
        );
        assertThat(trustedFilter.resolveClientIp(spoofedReq)).isEqualTo("203.0.113.195");
    }
}
