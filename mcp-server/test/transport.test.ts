import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { HttpTransportServer } from '../src/transport/httpTransport.js';
import { createConfiguredMcpServer } from '../src/index.js';
import { BackendApiClient } from '../src/client/backendClient.js';
import { IdentityResolver, MemoryIdentityCache } from '../src/auth/introspection.js';
import { MemoryRateLimiter } from '../src/ratelimit/rateLimiter.js';
import { ServerConfig } from '../src/config.js';

describe('HttpTransportServer Security, Origin, Host & Session Ownership Tests', () => {
  let transportServer: HttpTransportServer;
  let serverPort: number;
  let mockBackendServer: http.Server;
  let backendPort: number;

  before(async () => {
    // 1. Setup mock backend for identity introspection
    mockBackendServer = http.createServer((req, res) => {
      const auth = req.headers['authorization'];
      if (req.url === '/api/auth/me') {
        if (auth === 'Bearer token-user-1') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              data: { id: 101, username: 'user_one', roles: ['ROLE_DONOR'] },
            })
          );
          return;
        }
        if (auth === 'Bearer token-user-2') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              data: { id: 202, username: 'user_two', roles: ['ROLE_HOSPITAL'] },
            })
          );
          return;
        }
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: 'Invalid token' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, data: 'mock-ok' }));
    });

    await new Promise<void>((resolve) => {
      mockBackendServer.listen(0, '127.0.0.1', () => {
        backendPort = (mockBackendServer.address() as any).port;
        resolve();
      });
    });

    // 2. Setup MCP server
    const config: ServerConfig = {
      nodeEnv: 'test',
      port: 0,
      host: '127.0.0.1',
      backendBaseUrl: `http://127.0.0.1:${backendPort}/api`,
      requestTimeoutMs: 2000,
      useRedis: false,
      redisUrl: '',
      allowMemoryRateLimiter: true,
      trustProxy: false,
      allowedOrigins: ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:8082'],
      allowedHosts: ['localhost', '127.0.0.1'],
      rateLimitUserMax: 50,
      rateLimitUserWindowMs: 60000,
      rateLimitIpMax: 50,
      rateLimitIpWindowMs: 60000,
      identityCacheTtlSeconds: 60,
      logLevel: 'error',
    };

    const apiClient = new BackendApiClient(config.backendBaseUrl, config.requestTimeoutMs);
    const identityCache = new MemoryIdentityCache();
    const identityResolver = new IdentityResolver(config.backendBaseUrl, 1000, identityCache, 60);
    const rateLimiter = new MemoryRateLimiter();

    transportServer = new HttpTransportServer(
      config,
      () => createConfiguredMcpServer(apiClient),
      identityResolver,
      rateLimiter
    );

    await transportServer.start();

    const address = (transportServer as any).server.address();
    serverPort = address.port;
  });

  after(async () => {
    await transportServer.stop();
    await new Promise<void>((resolve) => mockBackendServer.close(() => resolve()));
  });

  it('binds to 127.0.0.1 loopback address by default', () => {
    const address = (transportServer as any).server.address();
    assert.equal(address.address, '127.0.0.1', 'Server must strictly bind to 127.0.0.1 by default');
  });

  it('responds with 200 and transport name on /mcp/health probe', async () => {
    const res = await fetch(`http://127.0.0.1:${serverPort}/mcp/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.status, 'UP');
    assert.equal(body.transport, 'StreamableHTTPServerTransport');
  });

  it('permits requests from configured allowed Origin and sets CORS header', async () => {
    const res = await fetch(`http://127.0.0.1:${serverPort}/mcp/health`, {
      headers: {
        'Origin': 'http://localhost:5173',
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  });

  it('permits requests from local Agent Service Origin http://127.0.0.1:8082', async () => {
    const res = await fetch(`http://127.0.0.1:${serverPort}/mcp/health`, {
      headers: {
        'Origin': 'http://127.0.0.1:8082',
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://127.0.0.1:8082');
  });

  it('blocks requests from untrusted Origin with 403 Forbidden', async () => {
    const res = await fetch(`http://127.0.0.1:${serverPort}/mcp/health`, {
      headers: {
        'Origin': 'http://evil-attacker.com',
      },
    });
    assert.equal(res.status, 403);
    const body = (await res.json()) as any;
    assert.equal(body.error, 'Forbidden');
    assert.ok(body.message?.includes('Untrusted Origin'));
  });

  it('blocks requests with untrusted Host header to protect against DNS rebinding', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: serverPort,
          path: '/mcp/health',
          method: 'GET',
          headers: {
            'Host': 'attacker-rebinding-domain.com',
          },
        },
        (res) => {
          resolve(res.statusCode || 0);
        }
      );
      req.on('error', reject);
      req.end();
    });

    assert.equal(status, 403);
  });

  it('blocks requests having trusted Origin but untrusted Host independently with 403', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: serverPort,
          path: '/mcp/health',
          method: 'GET',
          headers: {
            'Origin': 'http://localhost:5173', // Valid trusted origin
            'Host': 'attacker-rebinding-host.com', // Malicious host
          },
        },
        (res) => {
          resolve(res.statusCode || 0);
        }
      );
      req.on('error', reject);
      req.end();
    });

    assert.equal(status, 403);
  });

  it('enforces session ownership and prevents cross-user session hijacking', async () => {
    // 1. User 1 establishes a Streamable HTTP session
    const res1 = await fetch(`http://127.0.0.1:${serverPort}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Origin': 'http://localhost:5173',
        'Authorization': 'Bearer token-user-1',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'agent-user-1', version: '1.0' },
        },
      }),
    });

    assert.equal(res1.status, 200);
    const session1Id = res1.headers.get('mcp-session-id');
    assert.ok(session1Id != null, 'Expected session1 ID');

    // Send initialized notification for User 1 session
    await fetch(`http://127.0.0.1:${serverPort}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Origin': 'http://localhost:5173',
        'Authorization': 'Bearer token-user-1',
        'mcp-session-id': session1Id,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      }),
    });

    // 2. User 2 establishes a separate Streamable HTTP session
    const res2 = await fetch(`http://127.0.0.1:${serverPort}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Origin': 'http://localhost:5173',
        'Authorization': 'Bearer token-user-2',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'agent-user-2', version: '1.0' },
        },
      }),
    });

    assert.equal(res2.status, 200);
    const session2Id = res2.headers.get('mcp-session-id');
    assert.ok(session2Id != null, 'Expected session2 ID');
    assert.notEqual(session1Id, session2Id);

    // 3. User 2 attempts to issue a request using User 1's session ID -> MUST BE REJECTED 403
    const hijackAttempt = await fetch(`http://127.0.0.1:${serverPort}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Origin': 'http://localhost:5173',
        'Authorization': 'Bearer token-user-2', // User 2 token
        'mcp-session-id': session1Id, // User 1 session!
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/list',
      }),
    });

    assert.equal(hijackAttempt.status, 403);
    const hijackBody = (await hijackAttempt.json()) as any;
    assert.ok(hijackBody.message?.includes('Cross-user session access detected'));

    // 4. Anonymous caller attempts to access User 1's session -> MUST BE REJECTED 403
    const anonAttempt = await fetch(`http://127.0.0.1:${serverPort}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Origin': 'http://localhost:5173',
        'mcp-session-id': session1Id,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/list',
      }),
    });

    assert.equal(anonAttempt.status, 403);

    // 5. User 1 accesses User 1's session with legitimate token -> MUST BE ALLOWED 200
    const legitimateAttempt = await fetch(`http://127.0.0.1:${serverPort}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'Origin': 'http://localhost:5173',
        'Authorization': 'Bearer token-user-1',
        'mcp-session-id': session1Id,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/list',
      }),
    });

    assert.equal(legitimateAttempt.status, 200);
  });
});
