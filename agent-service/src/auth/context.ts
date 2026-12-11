import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';

export interface RequestAuthContext {
  rawToken: string | null;
  tokenHash: string | null;
  clientIp: string;
  correlationId: string;
  conversationId: string;
  turnId: string;
  actorUserId?: number | null;
  actorRole?: string | null;
}

const asyncLocalStorage = new AsyncLocalStorage<RequestAuthContext>();

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

export function extractBearerToken(authHeader: string | null | undefined): string | null {
  if (!authHeader) return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
    return parts[1].trim();
  }
  return null;
}

export function runWithAuthContext<T>(context: RequestAuthContext, fn: () => T): T {
  return asyncLocalStorage.run(context, fn);
}

export function getAuthContext(): RequestAuthContext | undefined {
  return asyncLocalStorage.getStore();
}
