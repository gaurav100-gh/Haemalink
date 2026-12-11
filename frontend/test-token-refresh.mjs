/**
 * Frontend Token Refresh & Concurrency Verification Test
 * Tests:
 * 1. Automatic 401 refresh and retry
 * 2. Deduplicated single shared refresh across simultaneous requests
 * 3. Retry each request at most once (infinite loop prevention)
 * 4. In-memory state wiping and onAuthExpired notification on refresh failure
 * 5. Bypassing refresh for auth entrypoints (login/refresh)
 */

import assert from 'node:assert';

// Mock browser globals for Node test environment
let networkCalls = [];
let refreshCallCount = 0;
let endpointCallCount = 0;
let refreshShouldSucceed = true;
let endpointShouldSucceedAfterRefresh = true;

// Mock window.fetch
globalThis.window = globalThis;
globalThis.fetch = async (url, options = {}) => {
  networkCalls.push({ url, options });

  const urlStr = typeof url === 'string' ? url : url.toString();

  // Simulated /auth/refresh endpoint
  if (urlStr.includes('/auth/refresh')) {
    refreshCallCount++;
    assert.strictEqual(options.credentials, 'include', 'Refresh must use credentials: include');
    assert.strictEqual(options.headers['X-Requested-With'], 'XMLHttpRequest', 'Refresh must send X-Requested-With');

    if (!refreshShouldSucceed) {
      return {
        ok: false,
        status: 401,
        headers: { get: () => 'application/json' },
        json: async () => ({ success: false, message: 'Refresh token expired or invalid' }),
      };
    }

    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: true,
        message: 'Session refreshed successfully',
        data: {
          accessToken: 'fresh-mock-access-token-999',
          tokenType: 'Bearer',
          user: { id: 1, username: 'admin' },
        },
      }),
    };
  }

  // Simulated protected API endpoint e.g. /api/admin/hospitals
  if (urlStr.includes('/api/admin/hospitals')) {
    endpointCallCount++;
    const authHeader = options.headers?.['Authorization'] || options.headers?.['authorization'];

    // If token is the new fresh token and endpointShouldSucceedAfterRefresh is true
    if (authHeader === 'Bearer fresh-mock-access-token-999' && endpointShouldSucceedAfterRefresh) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ success: true, message: 'Loaded hospitals', data: [] }),
      };
    }

    // Otherwise, simulate expired token (401)
    return {
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: false, message: 'Full authentication is required to access this resource.' }),
    };
  }

  // Simulated /api/auth/login endpoint
  if (urlStr.includes('/auth/login')) {
    return {
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: false, message: 'Invalid credentials' }),
    };
  }

  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => ({ success: true, data: null }),
  };
};

// Import apiService after mocking fetch
const { apiService, setAccessToken, getAccessToken, setOnAuthExpired } = await import('./src/services/api.js');

async function runTests() {
  console.log('--- Starting Token Refresh Verification Suite ---');

  // Test 1: Single expired-token request triggers refresh and retries successfully
  {
    console.log('Test 1: Single expired-token request triggers refresh and succeeds');
    networkCalls = [];
    refreshCallCount = 0;
    endpointCallCount = 0;
    refreshShouldSucceed = true;
    endpointShouldSucceedAfterRefresh = true;
    setAccessToken('expired-old-token-111');

    const result = await apiService.getAdminHospitals();
    assert.strictEqual(result.success, true);
    assert.strictEqual(refreshCallCount, 1, 'Exactly one refresh call should be made');
    assert.strictEqual(endpointCallCount, 2, 'Endpoint should be called once (401) and retried once (200)');
    assert.strictEqual(getAccessToken(), 'fresh-mock-access-token-999', 'In-memory token should be updated');
    console.log('✓ Test 1 passed\n');
  }

  // Test 2: Simultaneous expired-token requests deduplicate into a SINGLE refresh operation
  {
    console.log('Test 2: Simultaneous expired-token requests deduplicate refresh operation');
    networkCalls = [];
    refreshCallCount = 0;
    endpointCallCount = 0;
    refreshShouldSucceed = true;
    endpointShouldSucceedAfterRefresh = true;
    setAccessToken('expired-old-token-222');

    // Fire 5 concurrent requests simultaneously
    const promises = [
      apiService.getAdminHospitals(),
      apiService.getAdminHospitals(),
      apiService.getAdminHospitals(),
      apiService.getAdminHospitals(),
      apiService.getAdminHospitals(),
    ];

    const results = await Promise.all(promises);
    assert.strictEqual(results.length, 5);
    results.forEach(res => assert.strictEqual(res.success, true));

    // CRITICAL ASSERTION: exactly 1 refresh call made despite 5 concurrent requests!
    assert.strictEqual(refreshCallCount, 1, 'Only 1 shared refresh call must be made for all 5 concurrent requests');
    // Each request called initially (5) + retried once (5) = 10 calls
    assert.strictEqual(endpointCallCount, 10, 'Each of the 5 requests retried once');
    assert.strictEqual(getAccessToken(), 'fresh-mock-access-token-999');
    console.log('✓ Test 2 passed\n');
  }

  // Test 3: Retry each original request at most once (infinite loop prevention)
  {
    console.log('Test 3: Retry each original request at most once');
    networkCalls = [];
    refreshCallCount = 0;
    endpointCallCount = 0;
    refreshShouldSucceed = true;
    endpointShouldSucceedAfterRefresh = false; // Simulated backend still returning 401 even after refresh
    setAccessToken('expired-old-token-333');

    let errorThrown = null;
    try {
      await apiService.getAdminHospitals();
    } catch (err) {
      errorThrown = err;
    }

    assert.ok(errorThrown, 'Error should be thrown when retry also fails');
    assert.strictEqual(errorThrown.status, 401);
    assert.strictEqual(refreshCallCount, 1, 'Only 1 refresh attempt allowed');
    assert.strictEqual(endpointCallCount, 2, 'Initial call + exactly 1 retry = 2 endpoint calls, no infinite loop');
    console.log('✓ Test 3 passed\n');
  }

  // Test 4: Failed refresh clears in-memory auth state and notifies listener
  {
    console.log('Test 4: Failed refresh clears state and triggers onAuthExpired');
    networkCalls = [];
    refreshCallCount = 0;
    endpointCallCount = 0;
    refreshShouldSucceed = false; // Refresh token invalid/expired
    setAccessToken('expired-old-token-444');

    let authExpiredFired = false;
    setOnAuthExpired(() => {
      authExpiredFired = true;
    });

    let errorThrown = null;
    try {
      await apiService.getAdminHospitals();
    } catch (err) {
      errorThrown = err;
    }

    assert.ok(errorThrown, 'Error should be thrown when refresh fails');
    assert.strictEqual(refreshCallCount, 1);
    assert.strictEqual(getAccessToken(), null, 'In-memory token must be cleared to null');
    assert.strictEqual(authExpiredFired, true, 'onAuthExpired listener must be invoked');
    console.log('✓ Test 4 passed\n');
  }

  // Test 5: Auth entrypoints (login) never attempt 401 refresh
  {
    console.log('Test 5: Login endpoint does not trigger refresh on 401');
    networkCalls = [];
    refreshCallCount = 0;
    setAccessToken(null);

    let errorThrown = null;
    try {
      await apiService.login('baduser', 'wrongpass');
    } catch (err) {
      errorThrown = err;
    }

    assert.ok(errorThrown);
    assert.strictEqual(errorThrown.status, 401);
    assert.strictEqual(refreshCallCount, 0, 'No refresh call should be made on login 401');
    console.log('✓ Test 5 passed\n');
  }

  console.log('=== All 5 Token Refresh Verification Tests Passed Successfully! ===');
}

runTests().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
