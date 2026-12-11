import { Redis } from 'ioredis';
import { Sanitizer } from '../security/sanitizer.js';
import { logger } from '../utils/logger.js';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  timestamp: number;
}

export interface IConversationMemory {
  getHistory(conversationId: string): Promise<ChatMessage[]>;
  appendTurn(conversationId: string, userMessage: string, assistantMessage: string): Promise<void>;
  clear(conversationId: string): Promise<void>;
  close?(): Promise<void>;
}

export class MemoryConversationMemory implements IConversationMemory {
  private sessions: Map<string, { messages: ChatMessage[]; lastAccess: number }> = new Map();

  constructor(
    private maxTurns: number = 10,
    private ttlSeconds: number = 1800
  ) {}

  private cleanExpired(): void {
    const now = Date.now();
    for (const [id, entry] of this.sessions.entries()) {
      if (now - entry.lastAccess > this.ttlSeconds * 1000) {
        this.sessions.delete(id);
      }
    }
  }

  async getHistory(conversationId: string): Promise<ChatMessage[]> {
    this.cleanExpired();
    const entry = this.sessions.get(conversationId);
    if (!entry) return [];
    entry.lastAccess = Date.now();
    return [...entry.messages];
  }

  async appendTurn(conversationId: string, userMessage: string, assistantMessage: string): Promise<void> {
    this.cleanExpired();
    const entry = this.sessions.get(conversationId) || { messages: [], lastAccess: Date.now() };

    // Apply strict redaction before storing in memory
    const cleanUser = Sanitizer.redactSensitive(userMessage);
    const cleanAssistant = Sanitizer.redactSensitive(assistantMessage);

    entry.messages.push({ role: 'user', content: cleanUser, timestamp: Date.now() });
    entry.messages.push({ role: 'assistant', content: cleanAssistant, timestamp: Date.now() });

    // Enforce max turns (each turn has 2 messages: user + assistant)
    const maxMessages = this.maxTurns * 2;
    if (entry.messages.length > maxMessages) {
      entry.messages = entry.messages.slice(entry.messages.length - maxMessages);
    }

    entry.lastAccess = Date.now();
    this.sessions.set(conversationId, entry);
  }

  async clear(conversationId: string): Promise<void> {
    this.sessions.delete(conversationId);
  }

  async close(): Promise<void> {}
}

export interface RedisMemoryOptions {
  maxReconnectAttempts?: number;
  reconnectCooldownMs?: number;
  connectTimeoutMs?: number;
  keyPrefix?: string;
}

export class RedisConversationMemory implements IConversationMemory {
  private redis: Redis;
  private isClosed = false;
  private connectInFlight: Promise<boolean> | null = null;
  private lastFailedAttemptAt = 0;
  private readonly maxReconnectAttempts: number;
  private readonly reconnectCooldownMs: number;
  private readonly connectTimeoutMs: number;
  private readonly keyPrefix: string;

  constructor(
    private readonly redisUrl: string,
    private maxTurns: number = 10,
    private ttlSeconds: number = 1800,
    options: RedisMemoryOptions = {}
  ) {
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 3;
    this.reconnectCooldownMs = options.reconnectCooldownMs ?? 5000;
    this.connectTimeoutMs = options.connectTimeoutMs ?? 2000;
    const rawPrefix = (options.keyPrefix || 'agent:memory:').trim();
    this.keyPrefix = rawPrefix.endsWith(':') ? rawPrefix : `${rawPrefix}:`;
    this.redis = this.createClient();
  }

  private createClient(): Redis {
    const client = new Redis(this.redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: this.connectTimeoutMs,
      lazyConnect: true,
      retryStrategy: (times: number) => {
        if (this.isClosed || times > this.maxReconnectAttempts) {
          return null;
        }
        return Math.min(times * 200, 1000);
      },
    });

    client.on('error', (err: any) => {
      logger.warn(`Agent Redis ConversationMemory error: ${err.message}`);
    });

    return client;
  }

  async verifyConnection(): Promise<boolean> {
    if (this.isClosed) {
      return false;
    }

    if (this.redis.status === 'ready') {
      try {
        await this.redis.ping();
        return true;
      } catch {
        // Fall through to bounded reconnect below
      }
    }

    if (this.connectInFlight) {
      return this.connectInFlight;
    }

    this.connectInFlight = (async () => {
      try {
        if (
          this.redis.status === 'end' ||
          this.redis.status === 'close' ||
          this.redis.status === 'reconnecting'
        ) {
          try {
            this.redis.disconnect();
          } catch {}
          this.redis = this.createClient();
        }
        if (this.redis.status === 'wait') {
          await this.redis.connect();
        }
        await this.redis.ping();
        this.lastFailedAttemptAt = 0;
        return true;
      } catch (err: any) {
        this.lastFailedAttemptAt = Date.now();
        logger.warn(`Agent Redis ConversationMemory connection check failed: ${err.message}`);
        return false;
      } finally {
        this.connectInFlight = null;
      }
    })();

    return this.connectInFlight;
  }

  private async ensureReady(): Promise<boolean> {
    if (this.isClosed) {
      return false;
    }
    if (this.redis.status === 'ready') {
      return true;
    }
    if (this.lastFailedAttemptAt > 0 && Date.now() - this.lastFailedAttemptAt < this.reconnectCooldownMs) {
      return false;
    }
    return this.verifyConnection();
  }

  private getKey(conversationId: string): string {
    return `${this.keyPrefix}${conversationId}`;
  }

  async getHistory(conversationId: string): Promise<ChatMessage[]> {
    try {
      if (!(await this.ensureReady())) {
        return [];
      }
      const key = this.getKey(conversationId);
      const data = await this.redis.get(key);
      if (!data) return [];

      // Refresh TTL on read
      await this.redis.expire(key, this.ttlSeconds);

      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err: any) {
      logger.warn(`Failed to read conversation memory for ${conversationId}: ${err.message}. Failing safe.`);
      return [];
    }
  }

  async appendTurn(conversationId: string, userMessage: string, assistantMessage: string): Promise<void> {
    try {
      if (!(await this.ensureReady())) {
        return;
      }
      const key = this.getKey(conversationId);
      const existing = await this.getHistory(conversationId);

      const cleanUser = Sanitizer.redactSensitive(userMessage);
      const cleanAssistant = Sanitizer.redactSensitive(assistantMessage);

      existing.push({ role: 'user', content: cleanUser, timestamp: Date.now() });
      existing.push({ role: 'assistant', content: cleanAssistant, timestamp: Date.now() });

      const maxMessages = this.maxTurns * 2;
      const bounded = existing.length > maxMessages ? existing.slice(existing.length - maxMessages) : existing;

      await this.redis.set(key, JSON.stringify(bounded), 'EX', this.ttlSeconds);
    } catch (err: any) {
      logger.warn(`Failed to persist conversation turn for ${conversationId}: ${err.message}. Failing safe.`);
    }
  }

  async clear(conversationId: string): Promise<void> {
    try {
      if (!(await this.ensureReady())) {
        return;
      }
      await this.redis.del(this.getKey(conversationId));
    } catch (err: any) {
      logger.warn(`Failed to clear conversation ${conversationId}: ${err.message}`);
    }
  }

  async close(): Promise<void> {
    this.isClosed = true;
    try {
      if (this.redis.status === 'ready' || this.redis.status === 'connect' || this.redis.status === 'connecting') {
        await this.redis.quit();
      } else {
        this.redis.disconnect();
      }
    } catch {
      this.redis.disconnect();
    }
  }
}
