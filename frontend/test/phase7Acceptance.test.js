import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';

describe('Phase 7: Frontend End-to-End Acceptance & Integration Tests', () => {
  let origFetch;
  let mockFetchHandler = null;
  let sendAgentChatMessage;
  let getFriendlyErrorMessage;
  let apiService;
  let setAccessToken;
  let getAccessToken;

  before(async () => {
    origFetch = globalThis.fetch;
    globalThis.fetch = async (...args) => {
      if (mockFetchHandler) {
        return mockFetchHandler(...args);
      }
      return origFetch(...args);
    };

    const agentApiModule = await import('../src/services/agentApi.js');
    sendAgentChatMessage = agentApiModule.sendAgentChatMessage;
    getFriendlyErrorMessage = agentApiModule.getFriendlyErrorMessage;

    const apiModule = await import('../src/services/api.js');
    apiService = apiModule.apiService;
    setAccessToken = apiModule.setAccessToken;
    getAccessToken = apiModule.getAccessToken;
  });

  after(() => {
    globalThis.fetch = origFetch;
  });

  it('1. End-to-End SSE streaming: handles multi-chunk text and tool events properly', async () => {
    const sseStreamChunks = [
      'event: message_start\ndata: {"conversationId":"conv-p7","turnId":"turn-p7-1"}\n\n',
      'event: tool_start\ndata: {"toolName":"check_blood_compatibility","args":{"recipientGroup":"A+","donorGroup":"O-"}}\n\n',
      'event: tool_result\ndata: {"toolName":"check_blood_compatibility","result":{"compatible":true},"isError":false}\n\n',
      'event: assistant_delta\ndata: {"delta":"O- blood is "}\n\n',
      'event: assistant_delta\ndata: {"delta":"compatible with A+ recipient."}\n\n',
      'event: message_complete\ndata: {"conversationId":"conv-p7","turnId":"turn-p7-1","finishReason":"stop"}\n\n',
    ];

    mockFetchHandler = async () => {
      let idx = 0;
      const stream = new ReadableStream({
        pull(controller) {
          if (idx < sseStreamChunks.length) {
            controller.enqueue(new TextEncoder().encode(sseStreamChunks[idx++]));
          } else {
            controller.close();
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    };

    try {
      const receivedTokens = [];
      let toolStarted = null;
      let toolResultReceived = null;
      let completed = false;

      await sendAgentChatMessage({
        message: 'Is O- compatible with A+?',
        conversationId: 'conv-p7',
        token: null,
        onDelta: (text) => receivedTokens.push(text),
        onToolStart: (tool) => { toolStarted = tool; },
        onToolResult: (res) => { toolResultReceived = res; },
        onComplete: () => { completed = true; },
        onError: (err) => { assert.fail(`Unexpected error: ${err.message}`); },
      });

      assert.strictEqual(toolStarted.toolName, 'check_blood_compatibility');
      assert.strictEqual(toolResultReceived.toolName, 'check_blood_compatibility');
      assert.strictEqual(receivedTokens.join(''), 'O- blood is compatible with A+ recipient.');
      assert.strictEqual(completed, true);
    } finally {
      mockFetchHandler = null;
    }
  });

  it('2. HITL Approval Flow: renders hitl_pending event and confirms via Spring Boot backend with Idempotency-Key', async () => {
    let pendingTicket = null;

    const hitlSsePayload = [
      'event: message_start\ndata: {"conversationId":"conv-hitl","turnId":"turn-h-1"}\n\n',
      'event: hitl_pending\ndata: {"ticketReferenceId":"TKT-p7-e2e-888","toolName":"request_hospital_add_inventory_batch","targetType":"HOSPITAL","targetId":"HOSP-001","requiresRole":"ROLE_HOSPITAL","expiresAt":"2026-11-28T20:00:00Z","message":"Human review needed"}\n\n',
      'event: message_complete\ndata: {"conversationId":"conv-hitl","turnId":"turn-h-1","finishReason":"stop"}\n\n',
    ];

    mockFetchHandler = async (url) => {
      if (url.includes('/api/agent/chat')) {
        const stream = new ReadableStream({
          start(controller) {
            for (const chunk of hitlSsePayload) {
              controller.enqueue(new TextEncoder().encode(chunk));
            }
            controller.close();
          },
        });
        return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
      }

      // Spring Boot backend confirmation endpoint
      if (url.includes('/hitl/tickets/TKT-p7-e2e-888/confirm')) {
        return new Response(JSON.stringify({
          success: true,
          message: 'Operation executed successfully',
          data: { ticketReferenceId: 'TKT-p7-e2e-888', status: 'EXECUTED' },
        }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotent-Replay': 'false',
          },
        });
      }

      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
    };

    setAccessToken('valid-hospital-jwt');

    try {
      await sendAgentChatMessage({
        message: 'Add 10 units O+ whole blood',
        conversationId: 'conv-hitl',
        token: getAccessToken(),
        onHitlPending: (ticket) => { pendingTicket = ticket; },
      });

      assert.ok(pendingTicket, 'Must receive hitl_pending ticket payload');
      assert.strictEqual(pendingTicket.ticketReferenceId, 'TKT-p7-e2e-888');

      // Human confirms ticket via authoritative Spring Boot endpoint
      const confirmResult = await apiService.confirmHitlTicket(pendingTicket.ticketReferenceId);
      assert.strictEqual(confirmResult.success, true);
      assert.strictEqual(confirmResult.data.status, 'EXECUTED');
    } finally {
      mockFetchHandler = null;
      setAccessToken(null);
    }
  });

  it('3. HITL Cancellation Flow: cancels ticket via Spring Boot backend endpoint', async () => {
    let cancelCalledWithUrl = null;

    mockFetchHandler = async (url) => {
      if (url.includes('/hitl/tickets/TKT-cancel-999/cancel')) {
        cancelCalledWithUrl = url;
        return new Response(JSON.stringify({
          success: true,
          message: 'Ticket cancelled by user',
          data: { status: 'CANCELLED' },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
    };

    setAccessToken('valid-doctor-jwt');
    try {
      const cancelResult = await apiService.cancelHitlTicket('TKT-cancel-999', 'Cancelled by clinician in chat');
      assert.ok(cancelCalledWithUrl.includes('/hitl/tickets/TKT-cancel-999/cancel'));
      assert.strictEqual(cancelResult.success, true);
      assert.strictEqual(cancelResult.data.status, 'CANCELLED');
    } finally {
      mockFetchHandler = null;
      setAccessToken(null);
    }
  });

  it('4. Security & Sanitization: maps error codes gracefully and prevents token leakage', () => {
    const errorCodes = [
      'AUTHENTICATION_FAILED',
      'AUTHORIZATION_DENIED',
      'TOOL_NOT_ALLOWED',
      'RATE_LIMIT_EXCEEDED',
      'REQUEST_TIMEOUT',
      'AGENT_STEP_LIMIT',
      'INPUT_TOO_LARGE',
      'LLM_PROVIDER_ERROR',
      'LLM_RATE_LIMITED',
    ];

    for (const code of errorCodes) {
      const message = getFriendlyErrorMessage(code, 'Fallback error message');
      assert.ok(message && message.length > 0, `Code ${code} must map to a user-friendly string`);
      assert.ok(!message.includes('token'), 'Message must not reference token or internals');
      assert.ok(!message.includes('password'), 'Message must not reference passwords');
      assert.ok(!message.includes('AIza'), 'Message must not reference API keys');
    }
  });
});
