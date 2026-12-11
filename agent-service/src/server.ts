import http from 'node:http';
import crypto from 'node:crypto';
import { AgentServiceConfig, getLlmProviderStatus, isLoopbackHost } from './config.js';
import { extractBearerToken, hashToken, runWithAuthContext } from './auth/context.js';
import { IRateLimiter } from './ratelimit/rateLimiter.js';
import { AgentRuntime } from './agent/agentRuntime.js';
import { SseStreamEmitter } from './sse/eventModel.js';
import { logger } from './utils/logger.js';

export class AgentHttpServer {
  private server: http.Server;

  constructor(
    private config: AgentServiceConfig,
    private runtime: AgentRuntime,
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

  private validateOriginAndHost(req: http.IncomingMessage, res: http.ServerResponse): boolean {
    const host = req.headers['host'];
    const origin = req.headers['origin'];

    if (!host) {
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

    if (origin) {
      const isAllowedOrigin = this.config.allowedOrigins.includes(origin.trim().toLowerCase());
      if (!isAllowedOrigin) {
        logger.warn(`Blocked untrusted Origin: ${origin}`);
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden', message: 'Untrusted Origin blocked by security policy.' }));
        return false;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Correlation-Id');
    }

    return true;
  }

  private async parseJsonBody(req: http.IncomingMessage): Promise<any> {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > 65536) {
          reject(new Error('Payload too large'));
        }
      });
      req.on('end', () => {
        if (!data) return resolve({});
        try {
          resolve(JSON.parse(data));
        } catch {
          reject(new Error('Invalid JSON'));
        }
      });
      req.on('error', reject);
    });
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

    // Health probe (never exposes secrets or API keys)
    if (pathname === '/health' || pathname === '/api/agent/health') {
      const llmStatus = getLlmProviderStatus(this.config);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: llmStatus.configured ? 'UP' : 'DEGRADED',
          service: 'haemalink-agent-service',
          version: '1.0.0',
          provider: llmStatus.provider,
          mode: llmStatus.mode,
          model: llmStatus.model,
          configured: llmStatus.configured,
          message: llmStatus.message,
        })
      );
      return;
    }

    // Chat endpoint
    if (pathname === '/api/agent/chat' && req.method === 'POST') {
      const authHeader = req.headers['authorization'];
      const rawToken = extractBearerToken(authHeader);
      const tokenHash = rawToken ? hashToken(rawToken) : null;

      // Rate limit check
      const rateLimitKey = rawToken ? `token:${tokenHash}` : `ip:${clientIp}`;
      const maxAllowed = rawToken ? this.config.rateLimitAuthMax : this.config.rateLimitGuestMax;
      const limitCheck = await this.rateLimiter.consume(rateLimitKey, maxAllowed, this.config.rateLimitWindowMs);

      if (!limitCheck.allowed) {
        logger.warn(`Agent rate limit exceeded for [${rateLimitKey}]`);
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

      let body: any;
      try {
        body = await this.parseJsonBody(req);
      } catch (err: any) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Request', message: err.message }));
        return;
      }

      const message = body.message;
      if (!message || typeof message !== 'string' || message.trim().length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Request', message: 'Field "message" is required.' }));
        return;
      }

      const conversationId = body.conversation_id || body.conversationId || crypto.randomUUID();
      const turnId = crypto.randomUUID();
      const correlationId = (req.headers['x-correlation-id'] as string) || crypto.randomUUID();

      // Establish SSE Response Headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      const emitter = new SseStreamEmitter(res);

      await runWithAuthContext(
        {
          rawToken,
          tokenHash,
          clientIp,
          correlationId,
          conversationId,
          turnId,
        },
        async () => {
          await this.runtime.run({
            conversationId,
            turnId,
            userMessage: message.trim(),
            rawToken,
            emitter,
          });
        }
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  }

  async start(): Promise<void> {
    if (!isLoopbackHost(this.config.host)) {
      logger.warn(`Agent service bound to non-loopback host: ${this.config.host}`);
    }

    return new Promise((resolve) => {
      this.server.listen(this.config.port, this.config.host, () => {
        logger.info(`HaemaLink Agent Service running on http://${this.config.host}:${this.config.port}`);
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.close((err) => (err ? reject(err) : resolve()));
    });
  }

  getHttpServer(): http.Server {
    return this.server;
  }
}
