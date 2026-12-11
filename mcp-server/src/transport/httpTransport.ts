import http from 'node:http';
import crypto from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ServerConfig, isLoopbackHost } from '../config.js';
import { extractBearerToken, hashToken, runWithAuthContext } from '../auth/context.js';
import { IdentityResolver, VerifiedUserIdentity } from '../auth/introspection.js';
import { IRateLimiter } from '../ratelimit/rateLimiter.js';
import { logger } from '../utils/logger.js';

export interface SessionBinding {
  sessionId: string;
  ownerUserId: number | null;
  ownerUsername: string | null;
  ownerTokenHash: string | null;
  clientIp: string;
  createdAt: number;
  lastAccessAt: number;
}

interface ActiveSessionEntry {
  transport: StreamableHTTPServerTransport;
  mcpServer: McpServer;
  binding: SessionBinding;
}

export class HttpTransportServer {
  private server: http.Server;
  private sessions: Map<string, ActiveSessionEntry> = new Map();

  constructor(
    private config: ServerConfig,
    private createMcpServer: () => McpServer,
    private identityResolver: IdentityResolver,
    private rateLimiter: IRateLimiter
  ) {
    this.server = http.createServer((req, res) => this.handleRequest(req, res));
  }

  private getClientIp(req: http.IncomingMessage): string {
    if (this.config.trustProxy && req.headers['x-forwarded-for']) {
      const forwarded = req.headers['x-forwarded-for'];
      const rawIp = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
      return rawIp.trim();
    }
    return req.socket.remoteAddress || '127.0.0.1';
  }

  /**
   * Validates Host and Origin headers independently on every request.
   * Host validation is mandatory to prevent DNS rebinding attacks.
   * Origin validation is mandatory when Origin header is present.
   */
  private validateOriginAndHost(req: http.IncomingMessage, res: http.ServerResponse): boolean {
    const host = req.headers['host'];
    const origin = req.headers['origin'];

    // 1. Mandatory Host validation on EVERY request (even if Origin is present)
    if (!host) {
      logger.warn('Rejected request missing Host header');
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Bad Request', message: 'Missing Host header.' }));
      return false;
    }

    if (this.config.allowedHosts.length > 0) {
      const hostNormalized = host.trim().toLowerCase();
      const isAllowedHost = this.config.allowedHosts.some(
        (allowed) => hostNormalized === allowed || hostNormalized.startsWith(allowed + ':')
      );
      if (!isAllowedHost) {
        logger.warn(`Blocked untrusted Host: ${host}`);
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden', message: 'Untrusted Host header blocked by security policy.' }));
        return false;
      }
    }

    // 2. Mandatory Origin validation whenever Origin header is present
    if (origin) {
      const isAllowedOrigin = this.config.allowedOrigins.includes(origin.trim().toLowerCase());
      if (!isAllowedOrigin) {
        logger.warn(`Blocked untrusted Origin: ${origin}`);
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden', message: 'Untrusted Origin blocked by security policy.' }));
        return false;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, mcp-session-id');
      res.setHeader('Access-Control-Expose-Headers', 'mcp-session-id');
    }

    return true;
  }

  /**
   * Enforces session ownership binding:
   * Verifies that the request's caller matches the authenticated owner of the session.
   * Prevents session hijacking, cross-user session reuse, and stale token session continuation.
   */
  private verifySessionOwnership(
    sessionId: string,
    currentIdentity: VerifiedUserIdentity | null,
    currentTokenHash: string | null,
    res: http.ServerResponse
  ): boolean {
    const entry = this.sessions.get(sessionId);
    if (!entry) {
      logger.warn(`Session [${sessionId}] not found`);
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not Found', message: 'Session ID not found or expired.' }));
      return false;
    }

    const binding = entry.binding;

    // If session is bound to an authenticated user:
    if (binding.ownerUserId !== null) {
      if (!currentIdentity || currentIdentity.userId !== binding.ownerUserId) {
        logger.warn(
          `Security violation: Cross-user session access detected! Session [${sessionId}] owned by userId ${binding.ownerUserId}, ` +
          `attempted by userId ${currentIdentity ? currentIdentity.userId : 'anonymous'}`
        );
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'Forbidden',
            message: 'Session ownership violation: Cross-user session access detected.',
          })
        );
        return false;
      }

      // Token rotation or update within same authenticated user
      if (currentTokenHash && binding.ownerTokenHash && currentTokenHash !== binding.ownerTokenHash) {
        logger.info(`Session [${sessionId}] token rotated for userId ${binding.ownerUserId}`);
        binding.ownerTokenHash = currentTokenHash;
      }
    } else {
      // Session was created as anonymous: authenticated caller cannot hijack an anonymous session
      if (currentIdentity) {
        logger.warn(`Rejected attempt to attach authenticated user ${currentIdentity.userId} to anonymous session [${sessionId}]`);
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'Forbidden',
            message: 'Session ownership violation: Cannot bind authenticated user to anonymous session.',
          })
        );
        return false;
      }
    }

    binding.lastAccessAt = Date.now();
    return true;
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    if (!this.validateOriginAndHost(req, res)) {
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const clientIp = this.getClientIp(req);
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    // 1. Health check probe for MCP server itself
    if (pathname === '/health' || pathname === '/mcp/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'UP',
          service: 'haemalink-mcp-server',
          transport: 'StreamableHTTPServerTransport',
          activeSessions: this.sessions.size,
        })
      );
      return;
    }

    // 2. Match MCP endpoint (/mcp, /mcp/*)
    if (pathname.startsWith('/mcp')) {
      // Extract Bearer token independently per request
      const authHeader = req.headers['authorization'];
      const rawToken = extractBearerToken(authHeader);
      const tokenHash = rawToken ? hashToken(rawToken) : null;

      // Extract session ID from header or query param
      const headerSessionId = req.headers['mcp-session-id'];
      const querySessionId = parsedUrl.searchParams.get('sessionId');
      const sessionId = (typeof headerSessionId === 'string' ? headerSessionId : querySessionId) || null;

      // Resolve user identity through backend introspection
      let identity: VerifiedUserIdentity | null = null;
      if (rawToken) {
        identity = await this.identityResolver.resolveIdentity(rawToken);
      }

      // If session ID is provided, verify ownership against bound user
      if (sessionId) {
        if (!this.verifySessionOwnership(sessionId, identity, tokenHash, res)) {
          return;
        }
      }

      // Resolve rate-limiting key
      let rateLimitKey: string;
      let maxAllowed: number;
      let windowMs: number;

      if (identity) {
        rateLimitKey = `user:${identity.userId}`;
        maxAllowed = this.config.rateLimitUserMax;
        windowMs = this.config.rateLimitUserWindowMs;
      } else if (rawToken) {
        rateLimitKey = `token:${tokenHash}`;
        maxAllowed = this.config.rateLimitUserMax;
        windowMs = this.config.rateLimitUserWindowMs;
      } else {
        rateLimitKey = `ip:${clientIp}`;
        maxAllowed = this.config.rateLimitIpMax;
        windowMs = this.config.rateLimitIpWindowMs;
      }

      // Check rate limits
      const limitCheck = await this.rateLimiter.consume(rateLimitKey, maxAllowed, windowMs);
      if (!limitCheck.allowed) {
        logger.warn(`Rate limit exceeded for key [${rateLimitKey}]`);
        res.writeHead(429, {
          'Content-Type': 'application/json',
          'Retry-After': String(Math.ceil(limitCheck.retryAfterMs / 1000)),
        });
        res.end(
          JSON.stringify({
            error: 'Too Many Requests',
            message: 'Rate limit exceeded. Please wait before retrying.',
            retryAfterMs: limitCheck.retryAfterMs,
          })
        );
        return;
      }

      // Wrap request execution inside isolated AsyncLocalStorage context
      await runWithAuthContext(
        {
          rawToken,
          tokenHash,
          clientIp,
        },
        async () => {
          let transportToUse: StreamableHTTPServerTransport;

          if (sessionId && this.sessions.has(sessionId)) {
            // Use existing session's dedicated transport
            const sessionEntry = this.sessions.get(sessionId)!;
            transportToUse = sessionEntry.transport;

            // Handle explicit session DELETE
            if (req.method === 'DELETE') {
              this.sessions.delete(sessionId);
              logger.info(`Terminated MCP session [${sessionId}]`);
            }
          } else {
            // New session initialization: Create fresh isolated transport and McpServer
            const newMcpServer = this.createMcpServer();
            transportToUse = new StreamableHTTPServerTransport({
              sessionIdGenerator: () => crypto.randomUUID(),
            });
            await newMcpServer.connect(transportToUse);

            // Hook response finish to register newly generated session ID
            res.on('finish', () => {
              const newSessionId = transportToUse.sessionId;
              if (newSessionId && !this.sessions.has(newSessionId)) {
                this.sessions.set(newSessionId, {
                  transport: transportToUse,
                  mcpServer: newMcpServer,
                  binding: {
                    sessionId: newSessionId,
                    ownerUserId: identity ? identity.userId : null,
                    ownerUsername: identity ? identity.username : null,
                    ownerTokenHash: tokenHash,
                    clientIp,
                    createdAt: Date.now(),
                    lastAccessAt: Date.now(),
                  },
                });
                logger.info(
                  `Bound new stateful MCP session [${newSessionId}] to owner: ${
                    identity ? `User #${identity.userId} (${identity.username})` : 'Anonymous'
                  }`
                );
              }
            });
          }

          await transportToUse.handleRequest(req, res);
        }
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  }

  async start(): Promise<void> {
    if (!isLoopbackHost(this.config.host)) {
      logger.warn(
        `SECURITY WARNING: HaemaLink MCP server is bound to external interface (${this.config.host}). ` +
          `External network traffic can reach this unencrypted HTTP port directly. ` +
          `In production, ensure this interface is protected by a TLS-terminating reverse proxy, firewall, or security group.`
      );
    }

    return new Promise((resolve) => {
      this.server.listen(this.config.port, this.config.host, () => {
        logger.info(
          `HaemaLink MCP Streamable HTTP server listening on http://${this.config.host}:${this.config.port}/mcp ` +
            `(Transport: StreamableHTTPServerTransport)`
        );
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    return new Promise((resolve, reject) => {
      for (const [, sessionEntry] of this.sessions) {
        sessionEntry.transport.close().catch(() => {});
      }
      this.sessions.clear();
      this.server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}
