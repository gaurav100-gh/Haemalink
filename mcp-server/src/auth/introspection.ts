import { Redis } from 'ioredis';
import { hashToken } from './context.js';
import { logger } from '../utils/logger.js';

export interface VerifiedUserIdentity {
  userId: number;
  username: string;
  roles: string[];
  cachedAt: number;
}

export interface IIdentityCache {
  get(tokenHash: string): Promise<VerifiedUserIdentity | null>;
  set(tokenHash: string, identity: VerifiedUserIdentity, ttlSeconds: number): Promise<void>;
  close(): Promise<void>;
}

export class MemoryIdentityCache implements IIdentityCache {
  private cache: Map<string, { identity: VerifiedUserIdentity; expiresAt: number }> = new Map();

  async get(tokenHash: string): Promise<VerifiedUserIdentity | null> {
    const entry = this.cache.get(tokenHash);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(tokenHash);
      return null;
    }
    return entry.identity;
  }

  async set(tokenHash: string, identity: VerifiedUserIdentity, ttlSeconds: number): Promise<void> {
    const expiresAt = Date.now() + ttlSeconds * 1000;
    this.cache.set(tokenHash, { identity, expiresAt });
  }

  async close(): Promise<void> {
    this.cache.clear();
  }
}

export class RedisIdentityCache implements IIdentityCache {
  private redis: Redis;

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 2) return null;
        return 100;
      },
    });
  }

  async get(tokenHash: string): Promise<VerifiedUserIdentity | null> {
    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      const data = await this.redis.get(`mcp:auth_cache:${tokenHash}`);
      if (!data) return null;
      return JSON.parse(data) as VerifiedUserIdentity;
    } catch (err: any) {
      logger.error('Redis IdentityCache get error:', err.message);
      return null;
    }
  }

  async set(tokenHash: string, identity: VerifiedUserIdentity, ttlSeconds: number): Promise<void> {
    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      await this.redis.set(
        `mcp:auth_cache:${tokenHash}`,
        JSON.stringify(identity),
        'EX',
        ttlSeconds
      );
    } catch (err: any) {
      logger.error('Redis IdentityCache set error:', err.message);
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

export class IdentityResolver {
  constructor(
    private backendBaseUrl: string,
    private requestTimeoutMs: number,
    private cache: IIdentityCache,
    private cacheTtlSeconds: number = 60
  ) {}

  /**
   * Introspects the original user JWT by calling Spring Boot's GET /api/auth/me.
   * Caches verified identity strictly for rate-limiting purposes with max 60s TTL.
   * NEVER used to authorize requests; Spring Boot authoritatively enforces RBAC on every call.
   */
  async resolveIdentity(rawToken: string): Promise<VerifiedUserIdentity | null> {
    const tokenHash = hashToken(rawToken);

    // 1. Check cache first
    const cached = await this.cache.get(tokenHash);
    if (cached) {
      return cached;
    }

    // 2. Authoritative introspection call to Spring Boot
    try {
      const url = `${this.backendBaseUrl}/auth/me`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${rawToken.trim()}`,
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(this.requestTimeoutMs),
      });

      if (!response.ok) {
        return null;
      }

      const body = (await response.json()) as any;
      if (!body || !body.success || !body.data || body.data.id == null) {
        return null;
      }

      const identity: VerifiedUserIdentity = {
        userId: Number(body.data.id),
        username: String(body.data.username || ''),
        roles: Array.isArray(body.data.roles) ? body.data.roles : [],
        cachedAt: Date.now(),
      };

      // 3. Cache for rate limiting with strict <= 60s TTL
      await this.cache.set(tokenHash, identity, this.cacheTtlSeconds);

      return identity;
    } catch (error: any) {
      logger.error('Identity introspection error:', error.message);
      return null;
    }
  }
}
