import { Redis } from 'ioredis';
import { logger } from '../utils/logger.js';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export interface IRateLimiter {
  consume(key: string, maxRequests: number, windowMs: number): Promise<RateLimitResult>;
  verifyConnection(): Promise<void>;
  close(): Promise<void>;
}

/**
 * In-memory sliding window rate limiter for development and unit testing.
 * Strictly prohibited in production deployments.
 */
export class MemoryRateLimiter implements IRateLimiter {
  private windows: Map<string, number[]> = new Map();

  async consume(key: string, maxRequests: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const windowStart = now - windowMs;

    let timestamps = this.windows.get(key) || [];
    timestamps = timestamps.filter((t) => t > windowStart);

    if (timestamps.length >= maxRequests) {
      const oldest = timestamps[0];
      const retryAfterMs = Math.max(0, oldest + windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    }

    timestamps.push(now);
    this.windows.set(key, timestamps);

    return {
      allowed: true,
      remaining: maxRequests - timestamps.length,
      retryAfterMs: 0,
    };
  }

  async verifyConnection(): Promise<void> {
    // In-memory limiter is always available in dev/test
  }

  async close(): Promise<void> {
    this.windows.clear();
  }
}

/**
 * Complete sliding-window rate limiting Lua script executed atomically in Redis.
 * Eliminates race conditions by performing ZREMRANGEBYSCORE, ZCARD, conditional ZADD,
 * and PEXPIRE in a single non-blocking atomic transaction.
 */
export const REDIS_SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local maxRequests = tonumber(ARGV[3])
local member = ARGV[4]

-- 1. Remove expired timestamps outside the sliding window
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - windowMs)

-- 2. Count active events currently in window
local currentCount = redis.call('ZCARD', key)

-- 3. Atomic conditional decision: Only insert if within quota limit
if currentCount < maxRequests then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, windowMs)
  return {1, maxRequests - currentCount - 1, 0}
else
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryAfterMs = windowMs
  if oldest and #oldest >= 2 then
    retryAfterMs = math.max(0, tonumber(oldest[2]) + windowMs - now)
  end
  return {0, 0, retryAfterMs}
end
`;

/**
 * Distributed sliding window rate limiter backed by Redis.
 * Executes REDIS_SLIDING_WINDOW_LUA for 100% atomic evaluation without pipelines.
 */
export class RedisRateLimiter implements IRateLimiter {
  private redis: Redis;

  constructor(private redisUrl: string, redisClient?: Redis) {
    if (redisClient) {
      this.redis = redisClient;
    } else {
      this.redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        enableOfflineQueue: false,
        lazyConnect: true,
        retryStrategy: (times) => {
          if (times > 2) return null;
          return 100;
        },
      });

      this.redis.on('error', (err: any) => {
        logger.error('Redis RateLimiter error:', err.message);
      });
    }
  }

  async verifyConnection(): Promise<void> {
    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      await this.redis.ping();
      logger.info(`Redis rate limiter connected successfully to ${this.redisUrl}`);
    } catch (err: any) {
      throw new Error(`Redis rate limiter failed connection check at ${this.redisUrl}: ${err.message}`);
    }
  }

  async consume(key: string, maxRequests: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const redisKey = `mcp:ratelimit:${key}`;
    const uniqueMember = `${now}-${Math.random()}`;

    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }

      // Execute atomic sliding-window Lua script in Redis
      const result = (await this.redis.eval(
        REDIS_SLIDING_WINDOW_LUA,
        1,
        redisKey,
        now,
        windowMs,
        maxRequests,
        uniqueMember
      )) as [number, number, number];

      const allowed = Number(result[0]) === 1;
      const remaining = Number(result[1]);
      const retryAfterMs = Number(result[2]);

      return {
        allowed,
        remaining,
        retryAfterMs,
      };
    } catch (err: any) {
      logger.error(`Redis rate limit error for key ${key}:`, err.message);
      // In production/distributed setup, if Redis is unavailable, fail closed (deny request)
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: windowMs,
      };
    }
  }

  async close(): Promise<void> {
    try {
      this.redis.disconnect();
    } catch {
      // ignore
    }
  }
}

export function createRateLimiter(
  useRedis: boolean,
  redisUrl: string,
  allowMemoryFallback: boolean,
  isProduction: boolean
): IRateLimiter {
  if (isProduction && !useRedis) {
    throw new Error(
      'FATAL: Production environment requires Redis rate limiting (USE_REDIS=true). ' +
      'In-memory rate limiting is strictly prohibited in production to prevent bypass.'
    );
  }

  if (useRedis) {
    logger.info(`Initializing Redis rate limiter connecting to ${redisUrl}`);
    return new RedisRateLimiter(redisUrl);
  }

  if (!allowMemoryFallback) {
    throw new Error(
      'Rate limiting configuration error: Redis is disabled and in-memory rate limiter is not permitted. ' +
      'Set USE_REDIS=true or enable ALLOW_MEMORY_RATE_LIMITER=true for dev/test.'
    );
  }

  logger.warn('WARNING: Initializing In-Memory rate limiter (Development/Test only).');
  return new MemoryRateLimiter();
}
