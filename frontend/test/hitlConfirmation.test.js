import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';

describe('Frontend: HITL Confirmation & Security Boundary Tests', () => {
  let apiService;
  let getAccessToken;
  let setAccessToken;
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
    getAccessToken = apiModule.getAccessToken;
    setAccessToken = apiModule.setAccessToken;
  });

  after(() => {
    globalThis.fetch = origFetch;
  });

  it('1. confirmHitlTicket calls Spring Boot endpoint with Idempotency-Key and Bearer JWT', async () => {
    let capturedUrl = null;
    let capturedMethod = null;
    let capturedHeaders = null;
    let capturedBody = null;

    setAccessToken('in-memory-clinician-jwt-777');

    mockFetchHandler = async (url, options) => {
      capturedUrl = url;
      capturedMethod = options.method;
      capturedHeaders = options.headers;
      capturedBody = JSON.parse(options.body);

      return new Response(JSON.stringify({
        success: true,
        message: 'Ticket confirmed and executed',
        data: { status: 'EXECUTED' },
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotent-Replay': 'false',
        },
      });
    };

    try {
      const result = await apiService.confirmHitlTicket('TKT-1122-3344');

      assert.strictEqual(capturedMethod, 'POST');
      assert.ok(capturedUrl.includes('/hitl/tickets/TKT-1122-3344/confirm'), 'Must target Spring Boot backend HITL confirm URL');
      assert.ok(!capturedUrl.includes(':8082'), 'Must NEVER call Agent Service for confirmation');
      assert.ok(capturedHeaders['Idempotency-Key'], 'Must include client Idempotency-Key header');
      assert.strictEqual(capturedHeaders['Authorization'], 'Bearer in-memory-clinician-jwt-777');
      assert.strictEqual(result.data.status, 'EXECUTED');
    } finally {
      mockFetchHandler = null;
      setAccessToken(null);
    }
  });

  it('2. cancelHitlTicket calls Spring Boot cancel endpoint with reason', async () => {
    let capturedUrl = null;
    let capturedBody = null;

    mockFetchHandler = async (url, options) => {
      capturedUrl = url;
      capturedBody = JSON.parse(options.body);

      return new Response(JSON.stringify({
        success: true,
        message: 'Ticket cancelled',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };

    try {
      const result = await apiService.cancelHitlTicket('TKT-5566-7788', 'Rejected by operator in chat');

      assert.ok(capturedUrl.includes('/hitl/tickets/TKT-5566-7788/cancel'));
      assert.strictEqual(capturedBody.reason, 'Rejected by operator in chat');
      assert.strictEqual(result.success, true);
    } finally {
      mockFetchHandler = null;
    }
  });

  it('3. verifies Agent Service has zero confirmation routes or execution authority', () => {
    assert.strictEqual(typeof (apiService).confirmAgentTicket, 'undefined', 'apiService must not have confirmAgentTicket');
    assert.strictEqual(typeof (apiService).executeAgentOperation, 'undefined', 'apiService must not have executeAgentOperation');
  });

  it('4. verifies in-memory access token is strictly kept in memory and never written to storage', () => {
    setAccessToken('transient-memory-token-888');
    assert.strictEqual(getAccessToken(), 'transient-memory-token-888');

    if (typeof localStorage !== 'undefined') {
      assert.strictEqual(localStorage.getItem('token'), null);
      assert.strictEqual(localStorage.getItem('accessToken'), null);
      assert.strictEqual(localStorage.getItem('jwt'), null);
    }

    setAccessToken(null);
    assert.strictEqual(getAccessToken(), null);
  });
});
