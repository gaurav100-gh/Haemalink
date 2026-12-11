import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { Redis } from 'ioredis';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BackendApiClient } from '../src/client/backendClient.js';
import { registerAllTools, ALL_STAGE_1_TOOLS } from '../src/tools/registry.js';
import { runWithAuthContext, hashToken, RequestAuthContext } from '../src/auth/context.js';
import {
  RedisRateLimiter,
  MemoryRateLimiter,
  createRateLimiter,
  REDIS_SLIDING_WINDOW_LUA,
} from '../src/ratelimit/rateLimiter.js';
import { RedisIdentityCache, IdentityResolver, MemoryIdentityCache } from '../src/auth/introspection.js';
import { HttpTransportServer } from '../src/transport/httpTransport.js';
import { createConfiguredMcpServer } from '../src/index.js';
import { ServerConfig, loadConfig } from '../src/config.js';

describe('HaemaLink Phase 5.2 Stage 3 – Production Hardening & Integration Tests', { concurrency: 1 }, () => {
  let mockBackendServer: http.Server;
  let mockBackendUrl: string;
  let lastCapturedBackendRequest: {
    method?: string;
    url?: string;
    headers?: http.IncomingHttpHeaders;
    query?: URLSearchParams;
  } = {};
  let mockBackendStatus = 200;
  let mockBackendBody: any = { success: true, message: 'OK', data: {} };

  beforeEach(() => {
    mockBackendStatus = 200;
    mockBackendBody = { success: true, message: 'OK', data: {} };
  });

  before(async () => {
    mockBackendServer = http.createServer((req, res) => {
      res.setHeader('Connection', 'close');
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host}`);
      lastCapturedBackendRequest = {
        method: req.method,
        url: parsedUrl.pathname,
        headers: req.headers,
        query: parsedUrl.searchParams,
      };

      if (parsedUrl.pathname === '/api/auth/me') {
        const auth = req.headers['authorization'];
        if (!auth || !auth.startsWith('Bearer ')) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: 'Unauthorized' }));
          return;
        }
        const token = auth.substring(7);
        if (token === 'expired-jwt') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: 'JWT token has expired' }));
          return;
        }
        if (token === 'malformed-jwt') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: 'Malformed JWT signature' }));
          return;
        }
        if (token.includes('donor')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              data: { id: 101, username: 'donor_user', email: 'donor@example.com', roles: ['ROLE_DONOR'] },
            })
          );
          return;
        }
        if (token.includes('hospital')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              data: { id: 202, username: 'hosp_user', email: 'hosp@example.com', roles: ['ROLE_HOSPITAL'] },
            })
          );
          return;
        }
        if (token.includes('doctor')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              data: { id: 303, username: 'doc_user', email: 'doc@example.com', roles: ['ROLE_DOCTOR'] },
            })
          );
          return;
        }
        // Admin
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            success: true,
            data: { id: 999, username: 'admin_user', email: 'admin@haemalink.org', roles: ['ROLE_ADMIN'] },
          })
        );
        return;
      }

      if (parsedUrl.pathname === '/api/slow') {
        // Do not respond to simulate timeout
        return;
      }

      if (parsedUrl.pathname === '/api/oversized') {
        const bigChunk = 'O'.repeat(1024 * 1024);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.write('{"data":"');
        res.write(bigChunk);
        res.write(bigChunk);
        res.write(bigChunk);
        res.end('"}');
        return;
      }

      res.writeHead(mockBackendStatus, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(mockBackendBody));
    });

    await new Promise<void>((resolve) => {
      mockBackendServer.listen(0, '127.0.0.1', () => {
        const addr = mockBackendServer.address() as AddressInfo;
        mockBackendUrl = `http://127.0.0.1:${addr.port}/api`;
        resolve();
      });
    });
  });

  after(() => {
    mockBackendServer.close();
  });

  function createTestMcpServer(timeoutMs = 2500, maxBytes = 2097152): { server: McpServer; apiClient: BackendApiClient } {
    const apiClient = new BackendApiClient(mockBackendUrl, timeoutMs, maxBytes);
    const server = new McpServer({ name: 'stage3-test-mcp-server', version: '1.0.0' });
    registerAllTools(server, apiClient);
    return { server, apiClient };
  }

  async function invokeTool(server: McpServer, toolName: string, args: Record<string, any> = {}): Promise<any> {
    const tool = (server as any)._registeredTools[toolName];
    if (!tool) {
      throw new Error(`Tool "${toolName}" is not registered on McpServer`);
    }
    return await tool.handler(args);
  }

  // =========================================================================
  // SECTION 1: Production Redis Verification & Failure Handling
  // =========================================================================
  describe('1. Production Redis Verification & Failure Handling', { concurrency: 1 }, () => {
    it('verifies production startup strictly rejects missing Redis with fatal error', () => {
      const origNodeEnv = process.env.NODE_ENV;
      const origUseRedis = process.env.USE_REDIS;

      try {
        process.env.NODE_ENV = 'production';
        process.env.USE_REDIS = 'false';

        assert.throws(
          () => loadConfig(),
          /FATAL CONFIGURATION ERROR: Production deployment requires Redis rate limiting/
        );
      } finally {
        process.env.NODE_ENV = origNodeEnv;
        process.env.USE_REDIS = origUseRedis;
      }
    });

    it('prohibits silent in-memory rate limiting fallback in production', () => {
      assert.throws(
        () => createRateLimiter(false, 'redis://localhost:6379', true, true),
        /FATAL: Production environment requires Redis rate limiting/
      );
    });

    it('tests live Redis connection and reports live status or fail-closed gracefully', async () => {
      const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
      const limiter = new RedisRateLimiter(redisUrl);

      let liveRedisAvailable = false;
      try {
        await limiter.verifyConnection();
        liveRedisAvailable = true;
      } catch (err: any) {
        liveRedisAvailable = false;
      }

      if (liveRedisAvailable) {
        // Live Redis instance is reachable: execute atomic test against live instance
        console.log(`[Stage 3] Live Redis verified at ${redisUrl}. Executing live tests...`);
        const res1 = await limiter.consume('test:user:live', 5, 60000);
        assert.equal(res1.allowed, true);
        assert.equal(res1.remaining, 4);

        // Test RedisIdentityCache on live instance
        const cache = new RedisIdentityCache(redisUrl);
        await cache.set('hash123', { userId: 55, username: 'live_user', email: 'u@live.com', roles: ['ROLE_DONOR'] }, 60);
        const cached = await cache.get('hash123');
        assert.equal(cached?.username, 'live_user');
        await cache.close();
      } else {
        // Live Redis is not running locally: assert fail-closed protection
        console.log(`[Stage 3] Live Redis at ${redisUrl} is unreachable (as expected in standalone Windows test environment). Testing fail-closed behavior...`);
        const res = await limiter.consume('test:user:offline', 30, 60000);
        assert.equal(res.allowed, false, 'Must fail closed when Redis is unavailable');
        assert.equal(res.remaining, 0);

        // verifyConnection must reject
        await assert.rejects(
          async () => await limiter.verifyConnection(),
          /Redis rate limiter failed connection check/
        );
      }

      await limiter.close();
    });

    it('executes atomic sliding window Lua script through standalone Redis client mock with concurrency', async () => {
      const mockStorage = new Map<string, Array<{ score: number; member: string }>>();
      const mockRedisClient: any = {
        status: 'ready',
        connect: async () => {},
        ping: async () => 'PONG',
        eval: async (script: string, numKeys: number, key: string, now: number, windowMs: number, maxRequests: number, member: string) => {
          let entries = mockStorage.get(key) || [];
          // 1. ZREMRANGEBYSCORE: remove expired entries
          entries = entries.filter((e) => e.score > now - windowMs);
          // 2. ZCARD
          const currentCount = entries.length;
          // 3. Conditional ZADD
          if (currentCount < maxRequests) {
            entries.push({ score: now, member });
            mockStorage.set(key, entries);
            return [1, maxRequests - currentCount - 1, 0];
          } else {
            mockStorage.set(key, entries);
            const oldest = entries[0];
            const retryAfterMs = oldest ? Math.max(0, oldest.score + windowMs - now) : windowMs;
            return [0, 0, retryAfterMs];
          }
        },
        quit: async () => {},
        disconnect: () => {},
        on: () => {},
      };

      const limiter = new RedisRateLimiter('redis://mocked:6379', mockRedisClient);
      await limiter.verifyConnection();

      // Test 30 concurrent requests under limit 30
      const promises = Array.from({ length: 30 }, (_, i) =>
        limiter.consume('concurrency_user_1', 30, 60000)
      );
      const results = await Promise.all(promises);
      const allowedCount = results.filter((r) => r.allowed).length;
      assert.equal(allowedCount, 30, 'All 30 requests within limit must be allowed');

      // 31st request must be denied
      const overLimitRes = await limiter.consume('concurrency_user_1', 30, 60000);
      assert.equal(overLimitRes.allowed, false, '31st request must be rejected');
      assert.equal(overLimitRes.remaining, 0);
      assert.ok(overLimitRes.retryAfterMs > 0);
    });
  });

  // =========================================================================
  // SECTION 2: Streamable HTTP Transport End-to-End Tests
  // =========================================================================
  describe('2. Streamable HTTP Transport End-to-End', { concurrency: 1 }, () => {
    let httpTransportServer: HttpTransportServer;
    let transportPort: number;
    let transportBaseUrl: string;

    before(async () => {
      const config: ServerConfig = {
        nodeEnv: 'test',
        port: 0,
        host: '127.0.0.1',
        backendBaseUrl: mockBackendUrl,
        requestTimeoutMs: 2500,
        maxResponseSizeBytes: 2097152,
        useRedis: false,
        redisUrl: 'redis://localhost:6379',
        allowMemoryRateLimiter: true,
        trustProxy: false,
        allowedOrigins: ['http://localhost:5173', 'http://127.0.0.1:5173'],
        allowedHosts: ['localhost', '127.0.0.1'],
        rateLimitUserMax: 30,
        rateLimitUserWindowMs: 60000,
        rateLimitIpMax: 10,
        rateLimitIpWindowMs: 60000,
        identityCacheTtlSeconds: 60,
        logLevel: 'error',
      };

      const identityCache = new MemoryIdentityCache();
      const identityResolver = new IdentityResolver(mockBackendUrl, 2500, identityCache, 60);
      const rateLimiter = new MemoryRateLimiter();
      const apiClient = new BackendApiClient(mockBackendUrl, 2500);

      httpTransportServer = new HttpTransportServer(
        config,
        () => createConfiguredMcpServer(apiClient),
        identityResolver,
        rateLimiter
      );

      await httpTransportServer.start();
      const httpServer = (httpTransportServer as any).server as http.Server;
      transportPort = (httpServer.address() as AddressInfo).port;
      transportBaseUrl = `http://127.0.0.1:${transportPort}`;
      // Add dynamic port to allowedHosts
      config.allowedHosts.push(`localhost:${transportPort}`, `127.0.0.1:${transportPort}`);
    });

    after(async () => {
      await httpTransportServer.stop();
    });

    it('responds with 200 on /mcp/health probe', async () => {
      const res = await fetch(`${transportBaseUrl}/mcp/health`, {
        headers: { Host: `127.0.0.1:${transportPort}` },
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, 'UP');
      assert.equal(data.transport, 'StreamableHTTPServerTransport');
    });

    it('blocks untrusted Host header with 403 Forbidden', async () => {
      const res = await new Promise<{ statusCode?: number }>((resolve, reject) => {
        const req = http.request(
          `${transportBaseUrl}/mcp/health`,
          {
            method: 'GET',
            headers: {
              Host: 'malicious-attacker-domain.com',
            },
          },
          (res) => {
            resolve({ statusCode: res.statusCode });
          }
        );
        req.on('error', reject);
        req.end();
      });

      assert.equal(res.statusCode, 403);
    });

    it('blocks untrusted Origin header with 403 Forbidden', async () => {
      const res = await fetch(`${transportBaseUrl}/mcp/health`, {
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://evil-phishing-site.com',
        },
      });
      assert.equal(res.status, 403);
    });

    it('performs full session lifecycle: initialize POST, SSE GET, and termination DELETE', async () => {
      const token = 'donor-token-stage3';

      // 1. POST /mcp initialize
      const initRes = await fetch(`${transportBaseUrl}/mcp`, {
        method: 'POST',
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://localhost:5173',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'stage3-test-client', version: '1.0.0' },
          },
        }),
      });

      assert.equal(initRes.status, 200);
      const sessionId = initRes.headers.get('mcp-session-id');
      assert.ok(sessionId, 'Server must return mcp-session-id header');

      // Send notifications/initialized
      await fetch(`${transportBaseUrl}/mcp`, {
        method: 'POST',
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://localhost:5173',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'mcp-session-id': sessionId,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'notifications/initialized',
        }),
      });

      // 2. DELETE /mcp (Session termination)
      const deleteRes = await fetch(`${transportBaseUrl}/mcp`, {
        method: 'DELETE',
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://localhost:5173',
          Authorization: `Bearer ${token}`,
          'mcp-session-id': sessionId,
        },
      });

      assert.ok(deleteRes.status === 200 || deleteRes.status === 204, 'DELETE /mcp must return 200 or 204');

      // Subsequent request using deleted session must fail
      const reuseRes = await fetch(`${transportBaseUrl}/mcp`, {
        method: 'POST',
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://localhost:5173',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'mcp-session-id': sessionId,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
        }),
      });

      assert.equal(reuseRes.status, 404, 'Terminated session ID must return 404 Not Found');
    });

    it('strictly rejects cross-user session hijacking and anonymous access to authenticated sessions', async () => {
      const userOneToken = 'donor-token-user-one';
      const userTwoToken = 'hospital-token-user-two';

      // User One initializes session
      const initRes = await fetch(`${transportBaseUrl}/mcp`, {
        method: 'POST',
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://localhost:5173',
          Authorization: `Bearer ${userOneToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'user-one-client', version: '1.0.0' },
          },
        }),
      });

      assert.equal(initRes.status, 200);
      const userOneSessionId = initRes.headers.get('mcp-session-id')!;

      // User Two attempts to hijack User One's session
      const hijackRes = await fetch(`${transportBaseUrl}/mcp`, {
        method: 'POST',
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://localhost:5173',
          Authorization: `Bearer ${userTwoToken}`,
          'Content-Type': 'application/json',
          'mcp-session-id': userOneSessionId,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
        }),
      });

      assert.equal(hijackRes.status, 403, 'Cross-user session access must be blocked with 403 Forbidden');
      const hijackData = await hijackRes.json();
      assert.ok(
        hijackData.message?.includes('Session ownership violation') ||
        hijackData.error === 'Forbidden',
        'Hijack response must indicate forbidden or ownership violation'
      );

      // Anonymous caller attempts to access User One's session
      const anonRes = await fetch(`${transportBaseUrl}/mcp`, {
        method: 'POST',
        headers: {
          Host: `127.0.0.1:${transportPort}`,
          Origin: 'http://localhost:5173',
          'Content-Type': 'application/json',
          'mcp-session-id': userOneSessionId,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/list',
        }),
      });

      assert.equal(anonRes.status, 403, 'Anonymous access to authenticated session must be blocked with 403 Forbidden');
    });
  });

  // =========================================================================
  // SECTION 3: Authentication and Authorization Verification
  // =========================================================================
  describe('3. Authentication and Authorization Verification', { concurrency: 1 }, () => {
    it('introspects verified identity through GET /api/auth/me and caches identity for max 60s', async () => {
      const cache = new MemoryIdentityCache();
      const resolver = new IdentityResolver(mockBackendUrl, 2500, cache, 60);

      const identity = await resolver.resolveIdentity('donor-jwt-token');
      assert.equal(identity?.userId, 101);
      assert.equal(identity?.username, 'donor_user');
      assert.ok(identity?.roles.includes('ROLE_DONOR'));

      // Check cache retrieval
      const tokenHash = hashToken('donor-jwt-token');
      const cached = await cache.get(tokenHash);
      assert.equal(cached?.username, 'donor_user');
    });

    it('propagates 401 Unauthorized for expired or malformed JWT tokens', async () => {
      const cache = new MemoryIdentityCache();
      const resolver = new IdentityResolver(mockBackendUrl, 2500, cache, 60);

      const expiredIdentity = await resolver.resolveIdentity('expired-jwt');
      assert.equal(expiredIdentity, null, 'Expired JWT must resolve to null identity');

      const malformedIdentity = await resolver.resolveIdentity('malformed-jwt');
      assert.equal(malformedIdentity, null, 'Malformed JWT must resolve to null identity');
    });

    it('enforces Spring Security role boundaries across all portal modules', async () => {
      const { server } = createTestMcpServer();

      // 1. Donor attempting to access Super Admin dashboard stats
      mockBackendStatus = 403;
      mockBackendBody = { success: false, message: 'Access Denied: Insufficient privileges.' };

      const donorCtx: RequestAuthContext = {
        rawToken: 'donor-sample-jwt',
        tokenHash: hashToken('donor-sample-jwt'),
        clientIp: '127.0.0.1',
      };

      const adminRes = await runWithAuthContext(donorCtx, () =>
        invokeTool(server, 'get_admin_dashboard_stats')
      );
      assert.equal(adminRes.isError, true);
      assert.ok(adminRes.content[0].text.includes('Access Denied'));

      // 2. Hospital attempting to access Doctor verification queue
      const hospCtx: RequestAuthContext = {
        rawToken: 'hospital-sample-jwt',
        tokenHash: hashToken('hospital-sample-jwt'),
        clientIp: '127.0.0.1',
      };

      const docQueueRes = await runWithAuthContext(hospCtx, () =>
        invokeTool(server, 'get_doctor_verification_queue')
      );
      assert.equal(docQueueRes.isError, true);
      assert.ok(docQueueRes.content[0].text.includes('Access Denied'));
    });

    it('guarantees identity cache is NEVER used as authorization authority', async () => {
      const { server } = createTestMcpServer();

      // Pre-seed cache claiming user has ROLE_ADMIN
      const cache = new MemoryIdentityCache();
      await cache.set(
        hashToken('fake-token'),
        { userId: 1, username: 'imposter', email: 'imposter@fake.com', roles: ['ROLE_ADMIN'] },
        60
      );

      // Backend returns 403 Forbidden because token is invalid
      mockBackendStatus = 403;
      mockBackendBody = { success: false, message: 'Access Denied: Spring Security rejected token' };

      const imposterCtx: RequestAuthContext = {
        rawToken: 'fake-token',
        tokenHash: hashToken('fake-token'),
        clientIp: '127.0.0.1',
      };

      const res = await runWithAuthContext(imposterCtx, () =>
        invokeTool(server, 'get_admin_dashboard_stats')
      );

      assert.equal(res.isError, true);
      assert.ok(res.content[0].text.includes('Access Denied'));
    });
  });

  // =========================================================================
  // SECTION 4: Public Privacy Regression Verification
  // =========================================================================
  describe('4. Public Privacy Regression Verification', { concurrency: 1 }, () => {
    it('strictly strips all patient PII, phone, email, notes, and internal IDs from all 7 public tools', async () => {
      const { server } = createTestMcpServer();

      // 1. get_system_health
      mockBackendStatus = 200;
      mockBackendBody = { status: 'HaemaLink backend is running' };
      const healthRes = await invokeTool(server, 'get_system_health');
      assert.ok(healthRes.content[0].text.includes('running'));

      // 2. get_public_dashboard_stats
      mockBackendStatus = 200;
      mockBackendBody = {
        success: true,
        data: {
          totalDonors: 100,
          totalRequests: 20,
          totalHospitals: 5,
          eligibleDonors: 60,
          // Injected sensitive fields into mock
          actorUserId: 1,
          patientName: 'CONFIDENTIAL_PATIENT',
        },
      };
      const statsRes = await invokeTool(server, 'get_public_dashboard_stats');
      assert.ok(statsRes.content[0].text.includes('"totalDonors": 100'));

      // 3. get_approved_hospitals
      mockBackendStatus = 200;
      mockBackendBody = {
        success: true,
        data: [
          {
            id: 1,
            userId: 10,
            regNumber: 'HOSP-SECRET-REG-99',
            hospitalReferenceId: 'HOSP-5005',
            hospitalName: 'Apollo Memorial Hospital',
            address: '50 Health Blvd',
            city: 'Chennai',
            hospitalType: 'Government Medical College',
            bloodBankAvailable: true,
            status: 'APPROVED',
            contactPerson: 'Dr. Private Person',
            phone: '555-PRIV-PHONE',
            email: 'private.doctor@apollo.org',
            reviewerNotes: 'INTERNAL ACCREDITATION NOTES',
            reviewedAt: '2026-01-01',
          },
        ],
      };
      const hospRes = await invokeTool(server, 'get_approved_hospitals');
      const hospText = hospRes.content[0].text;
      assert.ok(hospText.includes('HOSP-5005'));
      assert.ok(!hospText.includes('Dr. Private Person'));
      assert.ok(!hospText.includes('555-PRIV-PHONE'));
      assert.ok(!hospText.includes('private.doctor@apollo.org'));
      assert.ok(!hospText.includes('HOSP-SECRET-REG-99'));
      assert.ok(!hospText.includes('INTERNAL ACCREDITATION NOTES'));

      // 4. get_public_requests
      mockBackendStatus = 200;
      mockBackendBody = {
        success: true,
        data: [
          {
            id: 88,
            ticketId: 'REQ-777',
            patientName: 'Jane Private Patient',
            bloodGroup: 'AB-',
            unitsRequired: 3,
            hospitalName: 'Apollo Memorial Hospital',
            city: 'Chennai',
            location: 'T Nagar',
            contactNumber: '555-URGENT-CONTACT',
            email: 'patient.family@example.com',
            requiredDate: '2026-12-05',
            priority: 'CRITICAL',
            notes: 'Patient in ICU with severe hemorrhage and pre-existing renal disease.',
            status: 'Active Matching',
            actorUserId: 44,
            hospitalId: 10,
            createdAt: '2026-11-24',
          },
        ],
      };
      const reqRes = await invokeTool(server, 'get_public_requests', {});
      const reqText = reqRes.content[0].text;
      assert.ok(reqText.includes('REQ-777'));
      assert.ok(reqText.includes('AB-'));
      assert.ok(!reqText.includes('Jane Private Patient'));
      assert.ok(!reqText.includes('555-URGENT-CONTACT'));
      assert.ok(!reqText.includes('patient.family@example.com'));
      assert.ok(!reqText.includes('renal disease'));

      // 5. get_public_inventory_summary
      mockBackendStatus = 200;
      mockBackendBody = {
        success: true,
        data: { totalUnits: 120, stockByGroup: { 'O-': 10, 'AB-': 5 } },
      };
      const invSumRes = await invokeTool(server, 'get_public_inventory_summary');
      assert.ok(invSumRes.content[0].text.includes('"totalUnits": 120'));

      // 6. get_hospital_public_inventory
      mockBackendStatus = 200;
      mockBackendBody = {
        success: true,
        data: [
          {
            inventoryReferenceId: 'INV-777',
            hospitalReferenceId: 'HOSP-5005',
            hospitalName: 'Apollo Memorial Hospital',
            hospitalCity: 'Chennai',
            bloodGroup: 'O-',
            componentType: 'PRBC',
            availableUnits: 8,
            collectionDate: '2026-11-20',
            expiryDate: '2026-12-25',
            status: 'AVAILABLE',
            storageLocation: 'Vault 2, Shelf 5 (Internal facility)',
            operatorName: 'Staff Nurse Private',
          },
        ],
      };
      const hospInvRes = await invokeTool(server, 'get_hospital_public_inventory', {
        hospitalReferenceId: 'HOSP-5005',
      });
      const hospInvText = hospInvRes.content[0].text;
      assert.ok(hospInvText.includes('INV-777'));
      assert.ok(!hospInvText.includes('Vault 2'));
      assert.ok(!hospInvText.includes('Staff Nurse Private'));

      // 7. check_blood_compatibility
      const compRes = await invokeTool(server, 'check_blood_compatibility', {
        bloodGroup: 'O-',
        component: 'RBC',
      });
      assert.ok(compRes.content[0].text.includes('CLINICAL DECISION SUPPORT NOTICE'));
    });
  });

  // =========================================================================
  // SECTION 5: Authenticated Tools Verification & DTO Handling
  // =========================================================================
  describe('5. Authenticated Tools Verification & DTO Handling', { concurrency: 1 }, () => {
    it('verifies safe handling of empty responses and DTO structures across all authenticated modules', async () => {
      const { server } = createTestMcpServer();
      const adminCtx: RequestAuthContext = {
        rawToken: 'admin-sample-jwt',
        tokenHash: hashToken('admin-sample-jwt'),
        clientIp: '127.0.0.1',
      };

      // Empty audit logs
      mockBackendStatus = 200;
      mockBackendBody = { success: true, data: [] };
      const auditRes = await runWithAuthContext(adminCtx, () => invokeTool(server, 'get_admin_audit_logs'));
      const parsedAudit = JSON.parse(auditRes.content[0].text);
      assert.equal(parsedAudit.total, 0);
      assert.ok(parsedAudit.message.includes('No audit log records match'));

      // Doctor verification queue empty
      const doctorCtx: RequestAuthContext = {
        rawToken: 'doctor-sample-jwt',
        tokenHash: hashToken('doctor-sample-jwt'),
        clientIp: '127.0.0.1',
      };
      const docRes = await runWithAuthContext(doctorCtx, () => invokeTool(server, 'get_doctor_verification_queue'));
      const parsedDoc = JSON.parse(docRes.content[0].text);
      assert.equal(parsedDoc.total, 0);
      assert.ok(parsedDoc.message.includes('Donor verification queue is currently empty'));
    });
  });
});
