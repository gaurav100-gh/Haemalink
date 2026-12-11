import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { BackendApiClient } from '../src/client/backendClient.js';
import { IdentityResolver, MemoryIdentityCache } from '../src/auth/introspection.js';
import { runWithAuthContext, hashToken } from '../src/auth/context.js';

describe('MCP Authentication, JWT Forwarding & Introspection Tests', () => {
  let mockBackendServer: http.Server;
  let backendPort: number;
  let backendBaseUrl: string;

  let lastReceivedAuthHeader: string | undefined;

  before(async () => {
    mockBackendServer = http.createServer((req, res) => {
      lastReceivedAuthHeader = req.headers['authorization'];
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

      // Mock /api/auth/me
      if (url.pathname === '/api/auth/me') {
        if (req.headers['authorization'] === 'Bearer valid-donor-jwt') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              message: 'Current user profile retrieved successfully',
              data: {
                id: 42,
                username: 'donor_alice',
                email: 'alice@example.com',
                fullName: 'Alice Donor',
                roles: ['ROLE_DONOR'],
                passwordChangeRequired: false,
              },
            })
          );
          return;
        }

        if (req.headers['authorization'] === 'Bearer expired-jwt') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, message: 'JWT expired', data: null }));
          return;
        }

        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            success: false,
            message: 'Full authentication is required to access this resource.',
            data: null,
          })
        );
        return;
      }

      // Mock /api/donor/profile
      if (url.pathname === '/api/donor/profile') {
        if (req.headers['authorization'] === 'Bearer valid-donor-jwt' || req.headers['authorization'] === 'Bearer my-custom-jwt-token-123') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              message: 'Donor profile fetched',
              data: { donorReferenceId: 'DNR-1001', displayName: 'Alice D.' },
            })
          );
          return;
        }
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: 'Full authentication is required.' }));
        return;
      }

      // Mock /api/hospital/inventory (requires ROLE_HOSPITAL)
      if (url.pathname === '/api/hospital/inventory') {
        if (req.headers['authorization'] === 'Bearer valid-donor-jwt') {
          // Donor trying to access hospital inventory -> 403 Forbidden
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: false,
              message: 'Access Denied: Insufficient privileges.',
              data: null,
            })
          );
          return;
        }
        if (req.headers['authorization'] === 'Bearer valid-hospital-jwt') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: true,
              message: 'Inventory fetched',
              data: [{ referenceId: 'BLD-1', availableUnits: 5 }],
            })
          );
          return;
        }
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: 'Unauthorized' }));
        return;
      }

      // Default 404
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    });

    await new Promise<void>((resolve) => {
      mockBackendServer.listen(0, '127.0.0.1', () => {
        const address = mockBackendServer.address() as any;
        backendPort = address.port;
        backendBaseUrl = `http://127.0.0.1:${backendPort}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => {
      mockBackendServer.close(() => resolve());
    });
  });

  it('unconditionally forwards the user Bearer JWT unmodified to Spring Boot', async () => {
    const client = new BackendApiClient(backendBaseUrl);

    await runWithAuthContext(
      { rawToken: 'my-custom-jwt-token-123', tokenHash: hashToken('my-custom-jwt-token-123'), clientIp: '127.0.0.1' },
      async () => {
        await client.request({ path: '/donor/profile' });
      }
    );

    assert.equal(lastReceivedAuthHeader, 'Bearer my-custom-jwt-token-123');
  });

  it('propagates 401 Unauthorized cleanly when calling protected endpoint without token', async () => {
    const client = new BackendApiClient(backendBaseUrl);

    await runWithAuthContext(
      { rawToken: null, tokenHash: null, clientIp: '127.0.0.1' },
      async () => {
        const res = await client.request({ path: '/donor/profile', requiresAuth: true });
        assert.equal(res.status, 401);
        assert.ok(res.error?.includes('Authentication required'));
      }
    );
  });

  it('propagates 403 Forbidden cleanly when caller lacks required role (Spring Boot RBAC)', async () => {
    const client = new BackendApiClient(backendBaseUrl);

    await runWithAuthContext(
      { rawToken: 'valid-donor-jwt', tokenHash: hashToken('valid-donor-jwt'), clientIp: '127.0.0.1' },
      async () => {
        const res = await client.request({ path: '/hospital/inventory', requiresAuth: true });
        assert.equal(res.status, 403);
        assert.ok(res.error?.includes('Access Denied: Insufficient privileges'));
      }
    );
  });

  it('introspects user identity via GET /api/auth/me and extracts verified DTO fields', async () => {
    const cache = new MemoryIdentityCache();
    const resolver = new IdentityResolver(backendBaseUrl, 2000, cache, 60);

    const identity = await resolver.resolveIdentity('valid-donor-jwt');
    assert.ok(identity != null);
    assert.equal(identity.userId, 42);
    assert.equal(identity.username, 'donor_alice');
    assert.deepEqual(identity.roles, ['ROLE_DONOR']);

    // Check that identity is cached
    const cached = await cache.get(hashToken('valid-donor-jwt'));
    assert.ok(cached != null);
    assert.equal(cached.userId, 42);
  });

  it('expires identity cache after TTL (60s maximum)', async () => {
    const cache = new MemoryIdentityCache();
    // Use 1 second TTL for test
    const resolver = new IdentityResolver(backendBaseUrl, 2000, cache, 1);

    await resolver.resolveIdentity('valid-donor-jwt');
    const cachedBefore = await cache.get(hashToken('valid-donor-jwt'));
    assert.ok(cachedBefore != null);

    // Wait 1.1s for cache to expire
    await new Promise((r) => setTimeout(r, 1100));

    const cachedAfter = await cache.get(hashToken('valid-donor-jwt'));
    assert.equal(cachedAfter, null);
  });

  it('guarantees cached identity is NEVER used as authorization (Spring Boot makes authoritative check)', async () => {
    const client = new BackendApiClient(backendBaseUrl);
    const cache = new MemoryIdentityCache();

    // Even if cache is artificially populated with fake admin roles
    await cache.set(
      hashToken('valid-donor-jwt'),
      { userId: 42, username: 'donor_alice', roles: ['ROLE_ADMIN', 'ROLE_HOSPITAL'], cachedAt: Date.now() },
      60
    );

    // When invoking a hospital-protected tool, the raw JWT is sent to Spring Boot
    await runWithAuthContext(
      { rawToken: 'valid-donor-jwt', tokenHash: hashToken('valid-donor-jwt'), clientIp: '127.0.0.1' },
      async () => {
        const res = await client.request({ path: '/hospital/inventory', requiresAuth: true });
        // Spring Boot evaluates real token and returns 403 Forbidden!
        assert.equal(res.status, 403);
      }
    );
  });

  it('never possesses HAEMALINK_JWT_SECRET in process environment or runtime code', () => {
    assert.equal(
      process.env.HAEMALINK_JWT_SECRET,
      undefined,
      'Security violation: HAEMALINK_JWT_SECRET found in MCP environment!'
    );
  });
});
