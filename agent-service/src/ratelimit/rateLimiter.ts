import { Redis } from 'ioredis';
import { logger } from '../utils/logger.js';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export interface IRateLimiter {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  verifyConnection?(): Promise<boolean>;
  close?(): Promise<void>;
}

export class MemoryRateLimiter implements IRateLimiter {
  private hits: Map<string, number[]> = new Map();

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const windowStart = now - windowMs;

    const timestamps = (this.hits.get(key) || []).filter((t) => t > windowStart);

    if (timestamps.length >= limit) {
      const oldestInWindow = timestamps[0];
      const retryAfterMs = Math.max(0, oldestInWindow + windowMs - now);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    timestamps.push(now);
    this.hits.set(key, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, limit - timestamps.length),
      retryAfterMs: 0,
    };
  }

  reset(): void {
    this.hits.clear();
  }

  async close(): Promise<void> {}
}

export class RedisRateLimiter implements IRateLimiter {
  private redis: Redis;

  // Atomic Lua script for sliding window rate limiting
  private static readonly SLIDING_WINDOW_LUA = `
    local key = KEYS[1]
    local now = tonumber(ARGV[1])
    local window = tonumber(ARGV[2])
    local limit = tonumber(ARGV[3])
    local clearBefore = now - window

    redis.call('ZREMRANGEBYSCORE', key, 0, clearBefore)
    local currentRequests = redis.call('ZCARD', key)

    if currentRequests < limit then
      redis.call('ZADD', key, now, now)
      redis.call('PEXPIRE', key, window)
      return {1, limit - currentRequests - 1, 0}
    else
      local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
      local retryAfter = 0
      if #oldest > 0 then
        retryAfter = math.max(0, math.floor(tonumber(oldest[2]) + window - now))
      end
      return {0, 0, retryAfter}
    end
  `;

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
      lazyConnect: true,
    });

    this.redis.on('error', (err: any) => {
      logger.warn(`Agent Redis RateLimiter error: ${err.message}`);
    });
  }

  async verifyConnection(): Promise<boolean> {
    try {
      await this.redis.connect();
      await this.redis.ping();
      return true;
    } catch {
      return false;
    }
  }

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    try {
      const now = Date.now();
      const res = (await this.redis.eval(
        RedisRateLimiter.SLIDING_WINDOW_LUA,
        1,
        `agent:ratelimit:${key}`,
        now,
        windowMs,
        limit
      )) as [number, number, number];

      return {
        allowed: res[0] === 1,
        remaining: res[1],
        retryAfterMs: res[2],
      };
    } catch (err: any) {
      logger.warn(`Redis rate limit error for key ${key}: ${err.message}. Failing safe to allow request.`);
      return { allowed: true, remaining: 1, retryAfterMs: 0 };
    }
  }

  async close(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }
}
