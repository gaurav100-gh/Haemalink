import { describe, it } from 'node:test';
import assert from 'node:assert';
import { 
  sendAgentChatMessage, 
  getAgentHealth,
  getFriendlyErrorMessage, 
  formatToolActivity 
} from '../src/services/agentApi.js';

describe('Frontend: Agent API & Stream Client Tests', () => {
  it('1. formats friendly error messages from standardized error codes', () => {
    assert.strictEqual(getFriendlyErrorMessage('AUTHENTICATION_FAILED'), 'Please sign in again.');
    assert.strictEqual(getFriendlyErrorMessage('AUTHORIZATION_DENIED'), 'You are not authorized to perform this action.');
    assert.strictEqual(getFriendlyErrorMessage('TOOL_NOT_ALLOWED'), 'This operation is not available for your account.');
    assert.strictEqual(getFriendlyErrorMessage('REQUEST_TIMEOUT'), 'The request timed out. Please try again.');
    assert.strictEqual(getFriendlyErrorMessage('UNKNOWN_CODE', 'Custom error'), 'Custom error');
  });

  it('2. translates internal tool names into user-friendly clinical activity labels', () => {
    assert.strictEqual(formatToolActivity('get_public_blood_availability'), 'Checking live blood bank availability...');
    assert.strictEqual(formatToolActivity('get_eligible_donors'), 'Searching verified eligible blood donors...');
    assert.strictEqual(formatToolActivity('check_blood_compatibility'), 'Evaluating ABO/Rh clinical compatibility rules...');
    assert.strictEqual(formatToolActivity('request_hospital_adjust_stock'), 'Staging stock adjustment...');
  });

  it('3. forwards Bearer Authorization header when token is supplied', async () => {
    let capturedHeaders = null;
    let capturedBody = null;

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      capturedHeaders = options.headers;
      capturedBody = JSON.parse(options.body);

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('event: message_complete\ndata: {"finishReason":"stop"}\n\n'));
          controller.close();
        },
      });

      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    };

    try {
      let completeCalled = false;
      await sendAgentChatMessage({
        message: 'Hello Assistant',
        conversationId: 'conv-test-auth',
        token: 'test-jwt-token-xyz',
        onComplete: () => {
          completeCalled = true;
        },
      });

      assert.ok(capturedHeaders);
      assert.strictEqual(capturedHeaders['Authorization'], 'Bearer test-jwt-token-xyz');
      assert.strictEqual(capturedHeaders['Accept'], 'text/event-stream');
      assert.strictEqual(capturedBody.message, 'Hello Assistant');
      assert.strictEqual(capturedBody.conversation_id, 'conv-test-auth');
      assert.strictEqual(completeCalled, true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('4. omits Authorization header for anonymous guest callers', async () => {
    let capturedHeaders = null;

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      capturedHeaders = options.headers;
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('event: message_complete\ndata: {"finishReason":"stop"}\n\n'));
          controller.close();
        },
      });
      return new Response(stream, { status: 200 });
    };

    try {
      await sendAgentChatMessage({
        message: 'Guest query',
        conversationId: 'conv-guest',
        token: null,
      });

      assert.strictEqual(capturedHeaders['Authorization'], undefined);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('5. handles chunked streaming across arbitrary network byte boundaries', async () => {
    const origFetch = globalThis.fetch;

    // Simulate partial chunks delivered piecemeal
    const chunk1 = 'event: assistant_del';
    const chunk2 = 'ta\ndata: {"delta":"Hello';
    const chunk3 = ' world"}\n\nevent: message_comp';
    const chunk4 = 'lete\ndata: {"finishReason":"stop"}\n\n';

    globalThis.fetch = async () => {
      const stream = new ReadableStream({
        async start(controller) {
          controller.enqueue(new TextEncoder().encode(chunk1));
          controller.enqueue(new TextEncoder().encode(chunk2));
          controller.enqueue(new TextEncoder().encode(chunk3));
          controller.enqueue(new TextEncoder().encode(chunk4));
          controller.close();
        },
      });
      return new Response(stream, { status: 200 });
    };

    try {
      let accumulatedText = '';
      let isComplete = false;

      await sendAgentChatMessage({
        message: 'Hi',
        conversationId: 'conv-chunks',
        onDelta: (delta) => {
          accumulatedText += delta;
        },
        onComplete: () => {
          isComplete = true;
        },
      });

      assert.strictEqual(accumulatedText, 'Hello world');
      assert.strictEqual(isComplete, true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('6. safely handles HTTP 401 Unauthorized without crashing or looping', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({ message: 'Token expired' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      let emittedError = null;
      await sendAgentChatMessage({
        message: 'Query with expired token',
        conversationId: 'conv-401',
        onError: (err) => {
          emittedError = err;
        },
      });

      assert.ok(emittedError);
      assert.strictEqual(emittedError.code, 'AUTHENTICATION_FAILED');
      assert.strictEqual(emittedError.retryable, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('7. safely handles HTTP 403 Forbidden without crashing or looping', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({ message: 'Lacks required role' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      let emittedError = null;
      await sendAgentChatMessage({
        message: 'Query without role',
        conversationId: 'conv-403',
        onError: (err) => {
          emittedError = err;
        },
      });

      assert.ok(emittedError);
      assert.strictEqual(emittedError.code, 'AUTHORIZATION_DENIED');
      assert.strictEqual(emittedError.retryable, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('8. safely handles HTTP 429 Rate Limit without crashing or looping', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({ message: 'Too many requests' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      let emittedError = null;
      await sendAgentChatMessage({
        message: 'Query rate limited',
        conversationId: 'conv-429',
        onError: (err) => {
          emittedError = err;
        },
      });

      assert.ok(emittedError);
      assert.strictEqual(emittedError.code, 'RATE_LIMIT_EXCEEDED');
      assert.strictEqual(emittedError.retryable, true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('9. supports cancellation via AbortController', async () => {
    const origFetch = globalThis.fetch;
    const controller = new AbortController();

    globalThis.fetch = async (url, options) => {
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    };

    try {
      let errorCalled = false;
      const promise = sendAgentChatMessage({
        message: 'Query to cancel',
        conversationId: 'conv-cancel',
        signal: controller.signal,
        onError: () => {
          errorCalled = true;
        },
      });

      controller.abort();
      await promise;

      // AbortError should be cleanly swallowed and not emit an error event
      assert.strictEqual(errorCalled, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('10. getAgentHealth reports provider status cleanly and AIAssistantPage displays honest mock/unconfigured/live indicators', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      assert.ok(String(url).endsWith('/health'));
      return new Response(
        JSON.stringify({ status: 'DEGRADED', mode: 'unconfigured', configured: false, provider: 'unconfigured', message: 'Missing key' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      const health = await getAgentHealth();
      assert.strictEqual(health.mode, 'unconfigured');
      assert.strictEqual(health.configured, false);
    } finally {
      globalThis.fetch = origFetch;
    }

    assert.strictEqual(
      getFriendlyErrorMessage('LLM_PROVIDER_ERROR', 'Configuration Error: No LLM provider configured.'),
      'Configuration Error: No LLM provider configured.'
    );

    const pagePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/pages/AIAssistantPage.jsx');
    const pageSrc = fs.readFileSync(pagePath, 'utf8');
    assert.ok(pageSrc.includes('Mock / Dev Mode'), 'Must clearly label explicit mock mode');
    assert.ok(pageSrc.includes('LLM Unconfigured'), 'Must clearly surface unconfigured provider state');
    assert.ok(pageSrc.includes('Live AI'), 'Must display Live AI only when live provider is active');
    assert.ok(pageSrc.includes('getAgentHealth()'), 'Must query agent health on mount');
  });
});
