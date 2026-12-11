import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Redis } from 'ioredis';
import { RedisRateLimiter } from '../src/ratelimit/rateLimiter.js';
import { RedisIdentityCache } from '../src/auth/introspection.js';
import { loadConfig } from '../src/config.js';

describe('Real Redis (127.0.0.1:6379) Integration Tests', { concurrency: 1 }, () => {
  const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
  let directClient: Redis;

  before(async () => {
    directClient = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
    });
    await directClient.connect();
    // Flush test-specific keys before running
    const keys = await directClient.keys('mcp:test:*');
    if (keys.length > 0) {
      await directClient.del(...keys);
    }
  });

  after(async () => {
    try {
      const keys = await directClient.keys('mcp:test:*');
      if (keys.length > 0) {
        await directClient.del(...keys);
      }
      await directClient.quit();
    } catch {
      directClient.disconnect();
    }
  });

  it('1. connects to real Redis instance and verifies connection via PING', async () => {
    const limiter = new RedisRateLimiter(redisUrl);
    await limiter.verifyConnection();
    const pingRes = await directClient.ping();
    assert.equal(pingRes, 'PONG', 'Real Redis must respond to PING with PONG');
    await limiter.close();
  });

  it('2. executes atomic sliding-window Lua script directly in real Redis', async () => {
    const limiter = new RedisRateLimiter(redisUrl);
    const key = 'mcp:test:ratelimit:single_user';
    const max = 3;
    const windowMs = 2000;

    // 1st request
    const r1 = await limiter.consume(key, max, windowMs);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 2);

    // 2nd request
    const r2 = await limiter.consume(key, max, windowMs);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 1);

    // 3rd request (at limit)
    const r3 = await limiter.consume(key, max, windowMs);
    assert.equal(r3.allowed, true);
    assert.equal(r3.remaining, 0);

    // 4th request (must be rejected by Lua script atomically)
    const r4 = await limiter.consume(key, max, windowMs);
    assert.equal(r4.allowed, false, '4th request must be denied by atomic Lua script in real Redis');
    assert.equal(r4.remaining, 0);
    assert.ok(r4.retryAfterMs > 0, 'Must calculate positive retryAfterMs based on oldest timestamp');

    await limiter.close();
  });

  it('3. handles 50 concurrent requests at the limit against real Redis without race conditions', async () => {
    const limiter = new RedisRateLimiter(redisUrl);
    await limiter.verifyConnection();
    const key = 'mcp:test:ratelimit:concurrency';
    const limit = 12;
    const windowMs = 5000;

    // Dispatch 50 simultaneous parallel requests to real Redis
    const promises = Array.from({ length: 50 }, () =>
      limiter.consume(key, limit, windowMs)
    );

    const results = await Promise.all(promises);
    const allowedResults = results.filter((r) => r.allowed);
    const blockedResults = results.filter((r) => !r.allowed);

    assert.equal(
      allowedResults.length,
      limit,
      `Real Redis atomic Lua script must allow exactly ${limit} requests under concurrency`
    );
    assert.equal(
      blockedResults.length,
      50 - limit,
      `Real Redis atomic Lua script must reject exactly ${50 - limit} requests under concurrency`
    );

    // Verify key in real Redis has exactly limit elements
    const card = await directClient.zcard(`mcp:ratelimit:${key}`);
    assert.equal(card, limit, 'Sorted set in real Redis must contain exactly limit entries');

    await limiter.close();
  });

  it('4. prunes expired entries in real Redis and allows new requests after sliding window elapses', async () => {
    const limiter = new RedisRateLimiter(redisUrl);
    const key = 'mcp:test:ratelimit:expiry';
    const max = 2;
    const shortWindowMs = 300;

    await limiter.consume(key, max, shortWindowMs);
    await limiter.consume(key, max, shortWindowMs);
    const blocked = await limiter.consume(key, max, shortWindowMs);
    assert.equal(blocked.allowed, false, 'Must be blocked at max');

    // Wait for window to elapse in real time
    await new Promise((resolve) => setTimeout(resolve, 350));

    // ZREMRANGEBYSCORE in Lua script will prune expired entries
    const afterExpiry = await limiter.consume(key, max, shortWindowMs);
    assert.equal(afterExpiry.allowed, true, 'Request after sliding window must be allowed');
    assert.equal(afterExpiry.remaining, 1);

    await limiter.close();
  });

  it('5. stores, retrieves, and expires identity cache entries in real Redis', async () => {
    const cache = new RedisIdentityCache(redisUrl);
    const tokenHash = 'test_token_hash_abc123';
    const identity = {
      userId: 777,
      username: 'real_redis_user',
      email: 'redis@haemalink.org',
      roles: ['ROLE_DOCTOR'],
    };

    // Store in real Redis with 2s TTL
    await cache.set(tokenHash, identity, 2);

    // Retrieve from real Redis
    const cached = await cache.get(tokenHash);
    assert.ok(cached, 'Identity must be retrieved from real Redis');
    assert.equal(cached.userId, 777);
    assert.equal(cached.username, 'real_redis_user');
    assert.deepEqual(cached.roles, ['ROLE_DOCTOR']);

    // Check TTL directly in real Redis
    const ttl = await directClient.ttl(`mcp:auth_cache:${tokenHash}`);
    assert.ok(ttl > 0 && ttl <= 2, 'TTL in real Redis must be positive');

    await cache.close();
  });

  it('6. fails closed safely when Redis connection drops or is unreachable', async () => {
    // Connect to invalid port to test failure handling
    const unreachableLimiter = new RedisRateLimiter('redis://127.0.0.1:63799');
    
    // consume() must catch error and fail closed
    const res = await unreachableLimiter.consume('mcp:test:fail', 10, 60000);
    assert.equal(res.allowed, false, 'Must fail closed when Redis connection drops');
    assert.equal(res.remaining, 0);
    assert.ok(res.retryAfterMs > 0, 'Must provide retryAfterMs upon failure');

    // verifyConnection() must reject
    await assert.rejects(
      async () => await unreachableLimiter.verifyConnection(),
      /Redis rate limiter failed connection check/
    );

    await unreachableLimiter.close();
  });

  it('7. verifies production configuration succeeds when real Redis is available', () => {
    const origNodeEnv = process.env.NODE_ENV;
    const origUseRedis = process.env.USE_REDIS;
    const origRedisUrl = process.env.REDIS_URL;

    try {
      process.env.NODE_ENV = 'production';
      process.env.USE_REDIS = 'true';
      process.env.REDIS_URL = redisUrl;
      delete process.env.ALLOW_MEMORY_RATE_LIMITER;

      const config = loadConfig();
      assert.equal(config.nodeEnv, 'production');
      assert.equal(config.useRedis, true);
      assert.equal(config.redisUrl, redisUrl);
      assert.equal(config.allowMemoryRateLimiter, false);
    } finally {
      process.env.NODE_ENV = origNodeEnv;
      process.env.USE_REDIS = origUseRedis;
      process.env.REDIS_URL = origRedisUrl;
    }
  });
});
