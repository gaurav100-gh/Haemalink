import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RedisRateLimiter, createRateLimiter, REDIS_SLIDING_WINDOW_LUA } from '../src/ratelimit/rateLimiter.js';
import { runWithAuthContext, getAuthContext, hashToken } from '../src/auth/context.js';

/**
 * Mock Redis client implementing eval() for atomic sliding-window Lua execution.
 */
class MockRedisClient {
  public status = 'ready';
  public memory: Map<string, { score: number; member: string }[]> = new Map();
  public shouldFail = false;

  async connect(): Promise<void> {}
  async ping(): Promise<string> {
    if (this.shouldFail) throw new Error('Redis connection refused: ECONNREFUSED');
    return 'PONG';
  }

  async eval(
    _script: string,
    _numkeys: number,
    key: string,
    now: number,
    windowMs: number,
    maxRequests: number,
    member: string
  ): Promise<[number, number, number]> {
    if (this.shouldFail) {
      throw new Error('Redis cluster connection failure: CLUSTERDOWN');
    }

    // Atomic evaluation replicating REDIS_SLIDING_WINDOW_LUA in memory
    let list = this.memory.get(key) || [];

    // 1. ZREMRANGEBYSCORE key -inf now - windowMs
    list = list.filter((item) => item.score > now - windowMs);

    // 2. ZCARD key
    const currentCount = list.length;

    // 3. Atomic decision: Only insert if under limit
    if (currentCount < maxRequests) {
      list.push({ score: now, member });
      this.memory.set(key, list);
      return [1, maxRequests - currentCount - 1, 0];
    } else {
      const oldest = list[0]?.score || now;
      const retryAfterMs = Math.max(0, oldest + windowMs - now);
      return [0, 0, retryAfterMs];
    }
  }

  async quit(): Promise<void> {}
  disconnect(): void {}
}

describe('RedisRateLimiter Atomic Lua & Concurrency Tests', () => {
  it('contains the complete sliding-window Lua script with ZREMRANGEBYSCORE, ZCARD, conditional ZADD, and PEXPIRE', () => {
    assert.ok(REDIS_SLIDING_WINDOW_LUA.includes('ZREMRANGEBYSCORE'));
    assert.ok(REDIS_SLIDING_WINDOW_LUA.includes('ZCARD'));
    assert.ok(REDIS_SLIDING_WINDOW_LUA.includes('ZADD'));
    assert.ok(REDIS_SLIDING_WINDOW_LUA.includes('PEXPIRE'));
    assert.ok(REDIS_SLIDING_WINDOW_LUA.includes('if currentCount < maxRequests then'));
  });

  it('enforces atomic limits using Redis Lua script execution', async () => {
    const mockClient = new MockRedisClient();
    const limiter = new RedisRateLimiter('redis://localhost:6379', mockClient as any);

    const max = 3;
    const windowMs = 500;

    const r1 = await limiter.consume('user:99', max, windowMs);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 2);

    const r2 = await limiter.consume('user:99', max, windowMs);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 1);

    const r3 = await limiter.consume('user:99', max, windowMs);
    assert.equal(r3.allowed, true);
    assert.equal(r3.remaining, 0);

    // 4th request must be rejected
    const r4 = await limiter.consume('user:99', max, windowMs);
    assert.equal(r4.allowed, false);
    assert.equal(r4.remaining, 0);
    assert.ok(r4.retryAfterMs > 0);
  });

  it('prunes expired timestamps when sliding window elapses', async () => {
    const mockClient = new MockRedisClient();
    const limiter = new RedisRateLimiter('redis://localhost:6379', mockClient as any);

    const max = 2;
    const windowMs = 100;

    await limiter.consume('user:expire', max, windowMs);
    await limiter.consume('user:expire', max, windowMs);
    const blocked = await limiter.consume('user:expire', max, windowMs);
    assert.equal(blocked.allowed, false);

    // Wait for sliding window to elapse
    await new Promise((r) => setTimeout(r, 150));

    // Request should now be allowed again
    const allowedAfterWindow = await limiter.consume('user:expire', max, windowMs);
    assert.equal(allowedAfterWindow.allowed, true);
  });

  it('handles 50 concurrent requests at the limit without race conditions or counter over-allocation', async () => {
    const mockClient = new MockRedisClient();
    const limiter = new RedisRateLimiter('redis://localhost:6379', mockClient as any);

    const max = 10;
    const windowMs = 1000;

    // Fire 50 parallel requests simultaneously
    const promises = Array.from({ length: 50 }, () =>
      limiter.consume('user:concurrent_limit', max, windowMs)
    );

    const results = await Promise.all(promises);
    const allowedCount = results.filter((r) => r.allowed).length;
    const blockedCount = results.filter((r) => !r.allowed).length;

    // Exactly 10 must be allowed and 40 rejected
    assert.equal(allowedCount, 10);
    assert.equal(blockedCount, 40);
  });

  it('fails closed securely when Redis cluster or connection fails', async () => {
    const mockClient = new MockRedisClient();
    mockClient.shouldFail = true;
    const limiter = new RedisRateLimiter('redis://localhost:6379', mockClient as any);

    const result = await limiter.consume('user:failure', 10, 1000);
    // In production fail-closed security mode: denied
    assert.equal(result.allowed, false);
    assert.equal(result.remaining, 0);
  });

  it('fails fast on startup in production if Redis is required but unavailable or disabled', () => {
    assert.throws(
      () => createRateLimiter(false, 'redis://localhost:6379', false, true),
      /Production environment requires Redis rate limiting/
    );

    assert.throws(
      () => createRateLimiter(false, 'redis://localhost:6379', true, true),
      /Production environment requires Redis rate limiting/
    );
  });

  it('allows in-memory rate limiter only when explicitly permitted in dev/test', () => {
    const devLimiter = createRateLimiter(false, 'redis://localhost:6379', true, false);
    assert.ok(devLimiter != null);

    assert.throws(
      () => createRateLimiter(false, 'redis://localhost:6379', false, false),
      /in-memory rate limiter is not permitted/
    );
  });
});

describe('AsyncLocalStorage Request Isolation Tests', () => {
  it('guarantees context cannot leak between concurrent users or sessions', async () => {
    const concurrentCount = 50;
    const results: { index: number; expectedToken: string; actualToken: string | null }[] = [];

    // Simulate 50 concurrent requests running with distinct user tokens
    const tasks = Array.from({ length: concurrentCount }, (_, i) => {
      const userToken = `jwt-token-user-${i}`;
      const tokenHash = hashToken(userToken);

      return runWithAuthContext(
        { rawToken: userToken, tokenHash, clientIp: `192.168.1.${i}` },
        async () => {
          // Add artificial jitter to simulate async I/O
          await new Promise((r) => setTimeout(r, Math.random() * 20));

          const ctx = getAuthContext();
          results.push({
            index: i,
            expectedToken: userToken,
            actualToken: ctx?.rawToken || null,
          });
        }
      );
    });

    await Promise.all(tasks);

    assert.equal(results.length, concurrentCount);
    for (const r of results) {
      assert.equal(
        r.actualToken,
        r.expectedToken,
        `Context leakage detected for task ${r.index}! Expected ${r.expectedToken} but got ${r.actualToken}`
      );
    }
  });
});
