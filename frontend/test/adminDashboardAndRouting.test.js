import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  VALID_ROUTES,
  normalizePageId,
  parsePageFromHash,
  formatHashForPage,
} from '../src/utils/routing.js';

describe('Frontend: Super Admin Dashboard JWT Fetching & URL Hash Routing Tests', () => {
  let apiService;
  let setAccessToken;
  let getAccessToken;
  let mockFetchHandler = null;
  const origFetch = globalThis.fetch;

  before(async () => {
    globalThis.fetch = async (...args) => {
      if (mockFetchHandler) {
        return mockFetchHandler(...args);
      }
      return origFetch(...args);
    };

    const apiModule = await import('../src/services/api.js');
    apiService = apiModule.apiService;
    setAccessToken = apiModule.setAccessToken;
    getAccessToken = apiModule.getAccessToken;
  });

  after(() => {
    setAccessToken(null);
    globalThis.fetch = origFetch;
  });

  it('1. getAccessToken is a named export (not on apiService) and getAdminStats / getAdminHospitals send Bearer JWT without X-Admin-Key', async () => {
    assert.strictEqual(typeof getAccessToken, 'function');
    assert.strictEqual(apiService.getAccessToken, undefined);

    const calls = [];
    setAccessToken('admin-jwt-token-123');

    mockFetchHandler = async (url, options) => {
      calls.push({ url, method: options.method, headers: options.headers });

      if (url.includes('/admin/dashboard/stats')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              totalHospitals: 1,
              approvedHospitals: 0,
              pendingHospitals: 1,
              suspendedHospitals: 0,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/admin/hospitals')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                hospitalReferenceId: 'HOSP-9519',
                hospitalName: 'Demo Hospital',
                status: 'PENDING',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    };

    const statsRes = await apiService.getAdminStats(null);
    assert.strictEqual(statsRes.data.totalHospitals, 1);
    assert.strictEqual(statsRes.data.pendingHospitals, 1);

    const hospRes = await apiService.getAdminHospitals(null, null);
    assert.strictEqual(hospRes.data.length, 1);
    assert.strictEqual(hospRes.data[0].hospitalReferenceId, 'HOSP-9519');
    assert.strictEqual(hospRes.data[0].status, 'PENDING');

    assert.strictEqual(calls.length, 2);
    for (const c of calls) {
      assert.strictEqual(c.headers.Authorization, 'Bearer admin-jwt-token-123');
      assert.strictEqual(c.headers['X-Admin-Key'], undefined);
    }

    setAccessToken(null);
  });

  it('2. Transparent 401 refresh restores in-memory JWT via HttpOnly cookie and retries admin stats fetch once', async () => {
    const calls = [];
    setAccessToken('expired-jwt-token');

    mockFetchHandler = async (url, options) => {
      calls.push({
        url,
        method: options.method,
        headers: options.headers,
        credentials: options.credentials,
      });

      if (url.includes('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: 'refreshed-jwt-token-456',
              user: { username: 'admin', roles: ['ROLE_ADMIN'] },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/admin/dashboard/stats')) {
        if (options.headers?.Authorization === 'Bearer expired-jwt-token') {
          return new Response(
            JSON.stringify({ success: false, message: 'Token expired' }),
            { status: 401, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ success: true, data: { totalHospitals: 1, pendingHospitals: 1 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 500 });
    };

    const statsRes = await apiService.getAdminStats(null);
    assert.strictEqual(statsRes.data.pendingHospitals, 1);
    assert.strictEqual(getAccessToken(), 'refreshed-jwt-token-456');

    assert.strictEqual(calls.length, 3);
    assert.ok(calls[1].url.includes('/auth/refresh'));
    assert.strictEqual(calls[1].credentials, 'include');
    assert.strictEqual(calls[1].headers['X-Requested-With'], 'XMLHttpRequest');
    assert.strictEqual(calls[2].headers.Authorization, 'Bearer refreshed-jwt-token-456');

    setAccessToken(null);
  });

  it('3. AdminDashboardPage contains zero dead adminKey, apiService.getAccessToken, or HAEMALINK_ADMIN_KEY references', () => {
    const dashboardPath = path.resolve(process.cwd(), 'src/pages/AdminDashboardPage.jsx');
    const source = fs.readFileSync(dashboardPath, 'utf8');

    assert.strictEqual(/\badminKey\b/.test(source), false, 'Found stale adminKey reference');
    assert.strictEqual(/apiService\.getAccessToken/.test(source), false, 'Found invalid apiService.getAccessToken call');
    assert.strictEqual(/HAEMALINK_ADMIN_KEY/.test(source), false, 'Found outdated HAEMALINK_ADMIN_KEY message');
    assert.ok(source.includes("import { apiService, getAccessToken } from '../services/api'"));
  });

  it('4. URL hash routing restores valid pages, normalizes case/queries, and falls back unknown routes to home', () => {
    assert.strictEqual(parsePageFromHash('#/admin-dashboard'), 'admin-dashboard');
    assert.strictEqual(parsePageFromHash('#admin-dashboard'), 'admin-dashboard');
    assert.strictEqual(parsePageFromHash('#/ADMIN-DASHBOARD/'), 'admin-dashboard');
    assert.strictEqual(parsePageFromHash('#/hospital-portal?tab=doctors'), 'hospital-portal');
    assert.strictEqual(parsePageFromHash('#/doctor-register'), 'doctor-register');

    assert.strictEqual(parsePageFromHash(''), 'home');
    assert.strictEqual(parsePageFromHash('#'), 'home');
    assert.strictEqual(parsePageFromHash('#/unknown-route'), 'home');
    assert.strictEqual(parsePageFromHash('#/../../etc/passwd'), 'home');
    assert.strictEqual(parsePageFromHash('#/<script>alert(1)</script>'), 'home');
    assert.strictEqual(parsePageFromHash('#/access_token=secret'), 'home');

    assert.strictEqual(formatHashForPage('admin-dashboard'), '#/admin-dashboard');
    assert.strictEqual(formatHashForPage('not-a-route'), '#/home');
    assert.strictEqual(normalizePageId('login'), 'login');
    assert.ok(VALID_ROUTES.has('admin-dashboard'));
  });

  it('5. Browser back/forward hash navigation simulation resolves every route step deterministically', () => {
    const historyStack = ['#/home', '#/login', '#/admin-dashboard', '#/hospitals', '#/admin-dashboard', '#/bogus'];
    const resolvedPages = historyStack.map((hash) => parsePageFromHash(hash));

    assert.deepStrictEqual(resolvedPages, [
      'home',
      'login',
      'admin-dashboard',
      'hospitals',
      'admin-dashboard',
      'home',
    ]);
  });
});
