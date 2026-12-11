import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { MemoryRateLimiter } from '../src/ratelimit/rateLimiter.js';
import { BackendApiClient } from '../src/client/backendClient.js';

describe('MCP Rate Limiting and Failure Handling Tests', () => {
  describe('MemoryRateLimiter', () => {
    it('enforces maximum request limits within sliding window', async () => {
      const limiter = new MemoryRateLimiter();
      const key = 'user:101';
      const maxRequests = 3;
      const windowMs = 500;

      // First 3 requests should be allowed
      const r1 = await limiter.consume(key, maxRequests, windowMs);
      assert.equal(r1.allowed, true);
      assert.equal(r1.remaining, 2);

      const r2 = await limiter.consume(key, maxRequests, windowMs);
      assert.equal(r2.allowed, true);
      assert.equal(r2.remaining, 1);

      const r3 = await limiter.consume(key, maxRequests, windowMs);
      assert.equal(r3.allowed, true);
      assert.equal(r3.remaining, 0);

      // 4th request must be rejected (rate limited)
      const r4 = await limiter.consume(key, maxRequests, windowMs);
      assert.equal(r4.allowed, false);
      assert.equal(r4.remaining, 0);
      assert.ok(r4.retryAfterMs > 0);

      // Wait for window to expire
      await new Promise((r) => setTimeout(r, 550));

      // 5th request should now be allowed
      const r5 = await limiter.consume(key, maxRequests, windowMs);
      assert.equal(r5.allowed, true);
    });

    it('isolates different user and IP keys independently', async () => {
      const limiter = new MemoryRateLimiter();
      const maxRequests = 1;
      const windowMs = 1000;

      await limiter.consume('user:1', maxRequests, windowMs);
      const user1Blocked = await limiter.consume('user:1', maxRequests, windowMs);
      assert.equal(user1Blocked.allowed, false);

      // user:2 should still be allowed
      const user2Allowed = await limiter.consume('user:2', maxRequests, windowMs);
      assert.equal(user2Allowed.allowed, true);
    });
  });

  describe('Backend Client Timeouts and Failure Handling', () => {
    let slowServer: http.Server;
    let slowPort: number;

    before(async () => {
      slowServer = http.createServer((req, res) => {
        // Deliberately delay response past timeout
        setTimeout(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ data: 'slow-data' }));
        }, 300);
      });

      await new Promise<void>((resolve) => {
        slowServer.listen(0, '127.0.0.1', () => {
          const address = slowServer.address() as any;
          slowPort = address.port;
          resolve();
        });
      });
    });

    after(async () => {
      await new Promise<void>((resolve) => {
        slowServer.close(() => resolve());
      });
    });

    it('returns 504 Gateway Timeout when backend exceeds configured request timeout', async () => {
      // Set short 100ms timeout
      const client = new BackendApiClient(`http://127.0.0.1:${slowPort}/api`, 100);

      const res = await client.request({ path: '/health' });
      assert.equal(res.status, 504);
      assert.ok(res.error?.includes('timed out after 100ms'));
    });

    it('returns 503 Service Unavailable when backend is completely offline', async () => {
      // Connect to non-existent port
      const client = new BackendApiClient('http://127.0.0.1:59999/api', 500);

      const res = await client.request({ path: '/health' });
      assert.equal(res.status, 503);
      assert.ok(res.error?.includes('backend service is unreachable'));
    });
  });
});
