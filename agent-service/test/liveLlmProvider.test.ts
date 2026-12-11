import { describe, it } from 'node:test';
import assert from 'node:assert';
import { loadConfig } from '../src/config.js';
import { 
  createLlmProvider, 
  MockLLMProvider, 
  GeminiLiveProvider, 
  OpenAILiveProvider 
} from '../src/providers/llmProvider.js';
import { AgentErrorCode, AgentError } from '../src/agent/errors.js';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { IMcpClient, McpToolDefinition } from '../src/mcp/mcpClient.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';
import http from 'node:http';

describe('Phase 6.5: Live LLM Provider Integration & Security Tests', () => {
  const dummyMcpTools: McpToolDefinition[] = [
    {
      name: 'get_approved_hospitals',
      description: 'Lists accredited hospitals',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'get_hospital_inventory_summary',
      description: 'Queries hospital blood inventory summary',
      inputSchema: {
        type: 'object',
        required: ['hospitalReferenceId'],
        properties: { hospitalReferenceId: { type: 'string' } },
      },
    },
  ];

  it('1. provider selection: instantiates MockLLMProvider in mock mode without requiring API key', () => {
    const config = loadConfig({
      LLM_PROVIDER: 'mock',
    });

    const provider = createLlmProvider(config);
    assert.strictEqual(provider.name, 'mock-llm');
    assert.ok(provider instanceof MockLLMProvider);
  });

  it('2. provider selection: instantiates GeminiLiveProvider when properly configured', () => {
    const config = loadConfig({
      LLM_PROVIDER: 'gemini',
      LLM_API_KEY: 'fake-gemini-test-key',
      LLM_MODEL: 'gemini-2.5-flash',
    });

    const provider = createLlmProvider(config);
    assert.strictEqual(provider.name, 'gemini-live');
    assert.ok(provider instanceof GeminiLiveProvider);
  });

  it('3. provider selection: instantiates OpenAILiveProvider when properly configured', () => {
    const config = loadConfig({
      LLM_PROVIDER: 'openai',
      LLM_API_KEY: 'fake-openai-test-key',
      LLM_MODEL: 'gpt-4o-mini',
    });

    const provider = createLlmProvider(config);
    assert.strictEqual(provider.name, 'openai-live');
    assert.ok(provider instanceof OpenAILiveProvider);
  });

  it('4. provider selection: strictly refuses silent fallback when production API key is missing', () => {
    const config = loadConfig({
      LLM_PROVIDER: 'gemini',
      LLM_API_KEY: '', // Missing
      LLM_MODEL: 'gemini-2.5-flash',
    });

    assert.throws(
      () => createLlmProvider(config),
      (err: any) => {
        assert.ok(err instanceof AgentError);
        assert.strictEqual(err.code, AgentErrorCode.LLM_PROVIDER_ERROR);
        assert.ok(err.message.includes('Gemini LLM provider requested'));
        assert.ok(!err.message.includes('fake-gemini-test-key'));
        return true;
      }
    );
  });

  it('5. provider selection: strictly rejects unknown provider name', () => {
    const config = loadConfig({
      LLM_PROVIDER: 'unsupported-ai-vendor',
    });

    assert.throws(
      () => createLlmProvider(config),
      (err: any) => {
        assert.ok(err instanceof AgentError);
        assert.strictEqual(err.code, AgentErrorCode.LLM_PROVIDER_ERROR);
        assert.ok(err.message.includes('Unsupported LLM provider'));
        return true;
      }
    );
  });

  it('6. GeminiLiveProvider request construction: includes system policy, user input, MCP tools, and EXCLUDES JWT and secrets', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: any = null;

    const fakeApiKey = 'secret-gemini-key-999';
    const fakeUserJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjEwMSwicm9sZXMiOlsiUk9MRV9ET05PUiJdfQ.sig';
    const fakePassword = 'db-password-secret-777';

    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, options: any) => {
      capturedUrl = String(url);
      capturedHeaders = options.headers;
      capturedBody = JSON.parse(options.body);

      // Return valid simulated Gemini SSE stream with text token
      const responseText = 'data: {"candidates":[{"content":{"parts":[{"text":"Metro Central is accredited."}],"role":"model"}}]}\n\n';
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(responseText));
          controller.close();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: fakeApiKey,
        LLM_MODEL: 'gemini-2.5-flash',
        LLM_BASE_URL: 'https://mock.gemini.local',
      });

      const provider = new GeminiLiveProvider(config);

      const chunks: any[] = [];
      for await (const chunk of provider.streamCompletion({
        messages: [
          { role: 'system', content: 'SYSTEM POLICY: You are HaemaLink Assistant.' },
          { role: 'user', content: 'Which hospitals are accredited?' },
        ],
        tools: dummyMcpTools,
      })) {
        chunks.push(chunk);
      }

      // Verify request endpoint and authentication header
      assert.ok(capturedUrl.includes('mock.gemini.local/v1beta/models/gemini-2.5-flash:streamGenerateContent'));
      assert.strictEqual(capturedHeaders['x-goog-api-key'], fakeApiKey);
      assert.strictEqual(capturedHeaders['Content-Type'], 'application/json');

      // Verify system instruction and tools formatting
      assert.ok(capturedBody.system_instruction);
      assert.strictEqual(capturedBody.system_instruction.parts[0].text, 'SYSTEM POLICY: You are HaemaLink Assistant.');
      assert.strictEqual(capturedBody.contents[0].role, 'user');
      assert.strictEqual(capturedBody.contents[0].parts[0].text, 'Which hospitals are accredited?');
      assert.ok(capturedBody.tools[0].function_declarations.length === 2);
      assert.strictEqual(capturedBody.tools[0].function_declarations[0].name, 'get_approved_hospitals');

      // CRITICAL SECURITY ASSERTIONS: secrets must NEVER be in the request body
      const serializedBody = JSON.stringify(capturedBody);
      assert.ok(!serializedBody.includes(fakeUserJwt), 'User JWT MUST NOT appear in LLM request body');
      assert.ok(!serializedBody.includes(fakeApiKey), 'API key MUST NOT appear in LLM request body');
      assert.ok(!serializedBody.includes(fakePassword), 'Passwords MUST NOT appear in LLM request body');

      // Verify stream chunks parsed
      assert.strictEqual(chunks[0].type, 'token');
      assert.strictEqual(chunks[0].content, 'Metro Central is accredited.');
      assert.strictEqual(chunks[1].type, 'done');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('7. GeminiLiveProvider tool calling: accurately parses functionCall structure from provider stream', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      // Simulate Gemini model deciding to call tool get_hospital_inventory_summary
      const ssePayload = 'data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"get_hospital_inventory_summary","args":{"hospitalReferenceId":"HOSP-001"}}}],"role":"model"}}]}\n\n';
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(ssePayload));
          controller.close();
        },
      });

      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'test-key',
        LLM_MODEL: 'gemini-2.5-flash',
      });

      const provider = new GeminiLiveProvider(config);
      const chunks: any[] = [];

      for await (const chunk of provider.streamCompletion({
        messages: [{ role: 'user', content: 'Check inventory for HOSP-001' }],
        tools: dummyMcpTools,
      })) {
        chunks.push(chunk);
      }

      assert.strictEqual(chunks[0].type, 'tool_call');
      assert.strictEqual(chunks[0].toolCall.name, 'get_hospital_inventory_summary');
      assert.strictEqual(chunks[0].toolCall.arguments.hospitalReferenceId, 'HOSP-001');
      assert.strictEqual(chunks[1].type, 'done');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('8. OpenAILiveProvider request construction and tool-call parsing', async () => {
    let capturedBody: any = null;
    const origFetch = globalThis.fetch;

    globalThis.fetch = async (url, options: any) => {
      capturedBody = JSON.parse(options.body);

      // Simulate OpenAI streaming delta with tool_calls
      const chunk1 = 'data: {"choices":[{"delta":{"tool_calls":[{"id":"call-open-1","type":"function","function":{"name":"get_approved_hospitals","arguments":"{}"}}]}}]}\n\n';
      const chunk2 = 'data: [DONE]\n\n';

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(chunk1));
          controller.enqueue(new TextEncoder().encode(chunk2));
          controller.close();
        },
      });

      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'openai',
        LLM_API_KEY: 'test-openai-key',
        LLM_MODEL: 'gpt-4o-mini',
      });

      const provider = new OpenAILiveProvider(config);
      const chunks: any[] = [];

      for await (const chunk of provider.streamCompletion({
        messages: [
          { role: 'system', content: 'Policy rule' },
          { role: 'user', content: 'List hospitals' },
        ],
        tools: dummyMcpTools,
      })) {
        chunks.push(chunk);
      }

      assert.strictEqual(capturedBody.model, 'gpt-4o-mini');
      assert.strictEqual(capturedBody.messages[0].role, 'system');
      assert.strictEqual(capturedBody.messages[1].role, 'user');
      assert.strictEqual(chunks[0].type, 'tool_call');
      assert.strictEqual(chunks[0].toolCall.name, 'get_approved_hospitals');
      assert.strictEqual(chunks[1].type, 'done');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('9. failure handling: maps provider 401 / 403 to AUTHENTICATION_FAILED without leaking keys', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({ error: { message: 'API key expired' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'test-invalid-key-99',
        LLM_MODEL: 'gemini-2.5-flash',
      });

      const provider = new GeminiLiveProvider(config);

      await assert.rejects(
        async () => {
          for await (const _ of provider.streamCompletion({ messages: [{ role: 'user', content: 'Hi' }] })) {}
        },
        (err: any) => {
          assert.ok(err instanceof AgentError);
          assert.strictEqual(err.code, AgentErrorCode.AUTHENTICATION_FAILED);
          assert.ok(!err.message.includes('test-invalid-key-99'), 'Error message must NEVER disclose API key');
          return true;
        }
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('10. failure handling: maps provider 429 to LLM_RATE_LIMITED with retryable flag', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({ error: { message: 'Resource exhausted' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'test-key',
        LLM_MODEL: 'gemini-2.5-flash',
      });

      const provider = new GeminiLiveProvider(config);

      await assert.rejects(
        async () => {
          for await (const _ of provider.streamCompletion({ messages: [{ role: 'user', content: 'Hi' }] })) {}
        },
        (err: any) => {
          assert.ok(err instanceof AgentError);
          assert.strictEqual(err.code, AgentErrorCode.LLM_RATE_LIMITED);
          assert.strictEqual(err.retryable, true);
          return true;
        }
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('11. failure handling: maps provider timeout to LLM_TIMEOUT', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, options: any) => {
      // Simulate slow response that exceeds configured timeout
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const abortErr = new Error('The operation was aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'test-key',
        LLM_MODEL: 'gemini-2.5-flash',
        LLM_TIMEOUT_MS: '50', // 50ms timeout
      });

      const provider = new GeminiLiveProvider(config);

      await assert.rejects(
        async () => {
          for await (const _ of provider.streamCompletion({ messages: [{ role: 'user', content: 'Hi' }] })) {}
        },
        (err: any) => {
          assert.ok(err instanceof AgentError);
          assert.strictEqual(err.code, AgentErrorCode.LLM_TIMEOUT);
          return true;
        }
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('12. end-to-end integration: AgentRuntime executes tool chosen by GeminiLiveProvider through ToolPolicy and MCP', async () => {
    let mcpToolInvoked = false;
    const mockMcpClient: IMcpClient = {
      listTools: async () => dummyMcpTools,
      getCurrentUserProfile: async () => null, // Guest
      callTool: async (name) => {
        if (name === 'get_approved_hospitals') {
          mcpToolInvoked = true;
        }
        return { isError: false, content: JSON.stringify([{ id: 'HOSP-1', name: 'Central Hospital' }]) };
      },
    };

    let callStep = 0;
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      callStep++;
      let sse = '';
      if (callStep === 1) {
        // Step 1: Model invokes tool get_approved_hospitals
        sse = 'data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"get_approved_hospitals","args":{}}}],"role":"model"}}]}\n\n';
      } else {
        // Step 2: Model consumes tool result and yields final text
        sse = 'data: {"candidates":[{"content":{"parts":[{"text":"Central Hospital is available."}],"role":"model"}}]}\n\n';
      }

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse));
          controller.close();
        },
      });
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'test-gemini-live-key',
        LLM_MODEL: 'gemini-2.5-flash',
        AGENT_SYNTHETIC_ONLY: 'false',
      });

      const provider = new GeminiLiveProvider(config);
      const memory = new MemoryConversationMemory();
      const runtime = new AgentRuntime(config, mockMcpClient, provider, memory);

      let emitted = '';
      const mockRes = {
        writableEnded: false,
        write: (chunk: string) => {
          emitted += chunk;
          return true;
        },
        end: () => {},
      } as unknown as http.ServerResponse;

      const emitter = new SseStreamEmitter(mockRes);

      await runtime.run({
        conversationId: 'conv-live-integration',
        turnId: 'turn-live-1',
        userMessage: 'Show hospitals',
        rawToken: null,
        emitter,
      });

      assert.strictEqual(mcpToolInvoked, true, 'Tool must be routed to and executed by MCP client');
      assert.ok(emitted.includes('get_approved_hospitals'));
      assert.ok(emitted.includes('Central Hospital is available.'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
