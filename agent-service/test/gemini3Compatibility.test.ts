import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { loadConfig } from '../src/config.js';
import {
  GeminiLiveProvider,
  OpenAILiveProvider,
  MockLLMProvider,
} from '../src/providers/llmProvider.js';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { IMcpClient, McpToolDefinition } from '../src/mcp/mcpClient.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';
import { AgentError, AgentErrorCode } from '../src/agent/errors.js';

const GEMINI3_MODEL = 'gemini-3.8-flash';
const TEST_KEY = 'AIzaSyntheticGemini3CompatibilityKeyDoNotUse';

function sseResponse(blocks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const block of blocks) {
        controller.enqueue(encoder.encode(block));
      }
      controller.close();
    },
  });
  return new Response(stream, { status, headers: { 'Content-Type': 'text/event-stream' } });
}

function sseData(payload: unknown, terminator = '\n\n'): string {
  return `data: ${JSON.stringify(payload)}${terminator}`;
}

async function collect(
  provider: { streamCompletion: (r: any) => AsyncIterable<any> },
  request: any
): Promise<any[]> {
  const chunks: any[] = [];
  for await (const chunk of provider.streamCompletion(request)) {
    chunks.push(chunk);
  }
  return chunks;
}

function gemini3Config(extra: Record<string, string> = {}) {
  return loadConfig({
    LLM_PROVIDER: 'gemini',
    LLM_API_KEY: TEST_KEY,
    LLM_MODEL: GEMINI3_MODEL,
    AGENT_SYNTHETIC_ONLY: 'false',
    ...extra,
  });
}

function createMockResponse(): { res: http.ServerResponse; getOutput: () => string } {
  let output = '';
  const mockRes = {
    writableEnded: false,
    setHeader: () => {},
    write: (chunk: string) => {
      output += chunk;
      return true;
    },
    end: () => {
      mockRes.writableEnded = true;
    },
  } as unknown as http.ServerResponse;
  return { res: mockRes, getOutput: () => output };
}

function assertTypedProviderError(err: any, fragment: string): boolean {
  assert.ok(err instanceof AgentError, 'Error must be an AgentError');
  assert.strictEqual(err.code, AgentErrorCode.LLM_PROVIDER_ERROR);
  assert.ok(
    String(err.message).toLowerCase().includes(fragment.toLowerCase()),
    `Expected error message to include "${fragment}", got: ${err.message}`
  );
  assert.strictEqual(err.retryable, false);
  return true;
}

describe('Gemini 3.x Function Calling & Response Safety Compatibility', () => {
  it('1. preserves the provider functionCall id and echoes it in functionCall history and functionResponse', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    let callNum = 0;

    globalThis.fetch = (async (_url: any, init: any) => {
      callNum++;
      capturedBodies.push(JSON.parse(init.body));
      if (callNum === 1) {
        return sseResponse([
          sseData({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      functionCall: {
                        id: 'gemini-call-abc123',
                        name: 'get_public_inventory_summary',
                        args: { bloodGroup: 'O+' },
                      },
                      thoughtSignature: 'opaque-signature-xyz',
                    },
                  ],
                  role: 'model',
                },
              },
            ],
          }),
        ]);
      }
      return sseResponse([
        sseData({
          candidates: [{ content: { parts: [{ text: 'O+ stock verified.' }], role: 'model' } }],
        }),
      ]);
    }) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      const step1 = await collect(provider, {
        messages: [{ role: 'user', content: 'Check O+ stock' }],
      });
      const toolCall = step1.find((c) => c.type === 'tool_call')?.toolCall;
      assert.ok(toolCall, 'Must emit a tool call');
      assert.strictEqual(toolCall.id, 'gemini-call-abc123');
      assert.strictEqual(toolCall.idSource, 'provider');
      assert.strictEqual(toolCall.thoughtSignature, 'opaque-signature-xyz');

      await collect(provider, {
        messages: [
          { role: 'user', content: 'Check O+ stock' },
          { role: 'assistant', content: '', toolCalls: [toolCall] },
          {
            role: 'tool',
            name: 'get_public_inventory_summary',
            toolCallId: toolCall.id,
            content: '{"units":4}',
          },
        ],
      });

      const step2Body = capturedBodies[1];
      assert.strictEqual(
        step2Body.contents[1].parts[0].functionCall.id,
        'gemini-call-abc123',
        'Model functionCall history must replay the provider id'
      );
      assert.strictEqual(
        step2Body.contents[2].parts[0].functionResponse.id,
        'gemini-call-abc123',
        'FunctionResponse must echo the matching provider call id'
      );
      assert.strictEqual(
        step2Body.contents[2].parts[0].functionResponse.name,
        'get_public_inventory_summary'
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('2. correlates multiple parallel function calls and responses by id', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    let callNum = 0;

    globalThis.fetch = (async (_url: any, init: any) => {
      callNum++;
      capturedBodies.push(JSON.parse(init.body));
      if (callNum === 1) {
        return sseResponse([
          sseData({
            candidates: [
              {
                content: {
                  parts: [
                    { functionCall: { id: 'call-a', name: 'get_approved_hospitals', args: {} } },
                    {
                      functionCall: {
                        id: 'call-b',
                        name: 'get_public_dashboard_stats',
                        args: {},
                      },
                    },
                  ],
                  role: 'model',
                },
              },
            ],
          }),
        ]);
      }
      return sseResponse([
        sseData({ candidates: [{ content: { parts: [{ text: 'Done.' }], role: 'model' } }] }),
      ]);
    }) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      const step1 = await collect(provider, {
        messages: [{ role: 'user', content: 'Fetch both' }],
      });
      const toolCalls = step1.filter((c) => c.type === 'tool_call').map((c) => c.toolCall);
      assert.deepStrictEqual(
        toolCalls.map((t) => t.id),
        ['call-a', 'call-b']
      );

      await collect(provider, {
        messages: [
          { role: 'user', content: 'Fetch both' },
          { role: 'assistant', content: '', toolCalls },
          { role: 'tool', name: 'get_approved_hospitals', toolCallId: 'call-a', content: '[]' },
          {
            role: 'tool',
            name: 'get_public_dashboard_stats',
            toolCallId: 'call-b',
            content: '{}',
          },
        ],
      });

      const body = capturedBodies[1];
      const responseTurn = body.contents[2];
      assert.strictEqual(responseTurn.role, 'user', 'Consecutive responses must merge into one user turn');
      assert.deepStrictEqual(
        responseTurn.parts.map((p: any) => p.functionResponse.id),
        ['call-a', 'call-b'],
        'Each functionResponse must carry its own matching id'
      );
      assert.deepStrictEqual(
        responseTurn.parts.map((p: any) => p.functionResponse.name),
        ['get_approved_hospitals', 'get_public_dashboard_stats']
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('3. fails closed when Gemini 3 omits the required functionCall id (no synthetic substitute)', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      sseResponse([
        sseData({
          candidates: [
            {
              content: {
                parts: [
                  { functionCall: { name: 'get_approved_hospitals', args: {} } },
                ],
                role: 'model',
              },
            },
          ],
        }),
      ])) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () => collect(provider, { messages: [{ role: 'user', content: 'Hi' }] }),
        (err: any) => assertTypedProviderError(err, 'call identifier')
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('3b. fails closed when Gemini 3 returns a malformed (non-string or blank) functionCall id', async () => {
    const malformedIds: unknown[] = [12345, { nested: true }, null, '', '   '];

    for (const malformedId of malformedIds) {
      const origFetch = globalThis.fetch;
      globalThis.fetch = (async () =>
        sseResponse([
          sseData({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      functionCall: {
                        id: malformedId,
                        name: 'get_approved_hospitals',
                        args: {},
                      },
                    },
                  ],
                  role: 'model',
                },
              },
            ],
          }),
        ])) as any;

      try {
        const provider = new GeminiLiveProvider(gemini3Config());
        await assert.rejects(
          async () => collect(provider, { messages: [{ role: 'user', content: 'Hi' }] }),
          (err: any) => assertTypedProviderError(err, 'call identifier')
        );
      } finally {
        globalThis.fetch = origFetch;
      }
    }
  });

  it('4. fails closed when a Gemini 3 tool message has no matching toolCallId', async () => {
    const origFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return sseResponse([
        sseData({ candidates: [{ content: { parts: [{ text: 'unused' }] } }] }),
      ]);
    }) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () =>
          collect(provider, {
            messages: [
              { role: 'user', content: 'Hi' },
              {
                role: 'assistant',
                content: '',
                toolCalls: [
                  {
                    id: 'call-a',
                    idSource: 'provider',
                    name: 'get_approved_hospitals',
                    arguments: {},
                  },
                ],
              },
              { role: 'tool', name: 'get_approved_hospitals', content: '[]' },
            ],
          }),
        (err: any) => assertTypedProviderError(err, 'identifier is missing')
      );
      assert.strictEqual(fetchCalled, false, 'Invalid history must be rejected before any network call');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('4b. rejects locally generated synthetic ids when replaying Gemini 3 tool history', async () => {
    const origFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return sseResponse([
        sseData({ candidates: [{ content: { parts: [{ text: 'unused' }] } }] }),
      ]);
    }) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () =>
          collect(provider, {
            messages: [
              { role: 'user', content: 'Hi' },
              {
                role: 'assistant',
                content: '',
                toolCalls: [
                  {
                    id: 'call-synthetic-1',
                    idSource: 'synthetic',
                    name: 'get_approved_hospitals',
                    arguments: {},
                  },
                ],
              },
              {
                role: 'tool',
                name: 'get_approved_hospitals',
                toolCallId: 'call-synthetic-1',
                content: '[]',
              },
            ],
          }),
        (err: any) => assertTypedProviderError(err, 'locally generated')
      );
      assert.strictEqual(fetchCalled, false, 'Synthetic history must be rejected before any network call');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('5. Gemini 3 omits deprecated temperature and legacy thinkingBudget, and sends thinkingLevel when configured', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBodies.push(JSON.parse(init.body));
      return sseResponse([
        sseData({ candidates: [{ content: { parts: [{ text: 'Ok.' }], role: 'model' } }] }),
      ]);
    }) as any;

    try {
      const provider = new GeminiLiveProvider(
        gemini3Config({ GEMINI_THINKING_BUDGET: '0', GEMINI_THINKING_LEVEL: 'high' })
      );
      await collect(provider, { messages: [{ role: 'user', content: 'Hello' }] });

      const generationConfig = capturedBodies[0].generationConfig;
      assert.strictEqual('temperature' in generationConfig, false, 'Gemini 3 must omit temperature');
      assert.deepStrictEqual(
        generationConfig.thinkingConfig,
        { thinkingLevel: 'HIGH' },
        'Gemini 3 must use the string thinkingLevel enum'
      );
      assert.strictEqual(generationConfig.maxOutputTokens, 2048);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('6. Gemini 3 omits thinkingConfig entirely when no thinking level is configured', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBodies.push(JSON.parse(init.body));
      return sseResponse([
        sseData({ candidates: [{ content: { parts: [{ text: 'Ok.' }], role: 'model' } }] }),
      ]);
    }) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config({ GEMINI_THINKING_BUDGET: '0' }));
      await collect(provider, { messages: [{ role: 'user', content: 'Hello' }] });
      assert.strictEqual(
        capturedBodies[0].generationConfig.thinkingConfig,
        undefined,
        'Legacy thinkingBudget must never be sent to Gemini 3'
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('7. Gemini 2.x retains legacy temperature/thinkingBudget and does not attach response ids', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    let callNum = 0;

    globalThis.fetch = (async (_url: any, init: any) => {
      callNum++;
      capturedBodies.push(JSON.parse(init.body));
      if (callNum === 1) {
        return sseResponse([
          sseData({
            candidates: [
              {
                content: {
                  parts: [{ functionCall: { name: 'get_approved_hospitals', args: {} } }],
                  role: 'model',
                },
              },
            ],
          }),
        ]);
      }
      return sseResponse([
        sseData({ candidates: [{ content: { parts: [{ text: 'Done.' }], role: 'model' } }] }),
      ]);
    }) as any;

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: TEST_KEY,
        LLM_MODEL: 'gemini-2.5-flash',
        GEMINI_THINKING_BUDGET: '0',
      });
      const provider = new GeminiLiveProvider(config);

      const step1 = await collect(provider, {
        messages: [{ role: 'user', content: 'Fetch' }],
      });
      const toolCall = step1.find((c) => c.type === 'tool_call')?.toolCall;
      assert.ok(toolCall, 'Legacy model must still support tool calls');
      assert.strictEqual(toolCall.idSource, 'synthetic');

      await collect(provider, {
        messages: [
          { role: 'user', content: 'Fetch' },
          { role: 'assistant', content: '', toolCalls: [toolCall] },
          {
            role: 'tool',
            name: 'get_approved_hospitals',
            toolCallId: toolCall.id,
            content: '[]',
          },
        ],
      });

      assert.strictEqual(capturedBodies[0].generationConfig.temperature, 0.2);
      assert.deepStrictEqual(capturedBodies[0].generationConfig.thinkingConfig, {
        thinkingBudget: 0,
      });
      assert.strictEqual(
        'id' in capturedBodies[1].contents[1].parts[0].functionCall,
        false,
        'Legacy Gemini must not receive a functionCall id'
      );
      assert.strictEqual(
        'id' in capturedBodies[1].contents[2].parts[0].functionResponse,
        false,
        'Legacy Gemini must not receive a functionResponse id'
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('8. OpenAI provider keeps temperature and tool_call_id correlation unchanged', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    let callNum = 0;

    globalThis.fetch = (async (_url: any, init: any) => {
      callNum++;
      capturedBodies.push(JSON.parse(init.body));
      if (callNum === 1) {
        return sseResponse([
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call-open-1","type":"function","function":{"name":"get_approved_hospitals","arguments":"{}"}}]}}]}\n\n',
          'data: {"choices":[{"finish_reason":"tool_calls"}]}\n\n',
        ]);
      }
      return sseResponse([
        'data: {"choices":[{"delta":{"content":"Done."}}]}\n\n',
      ]);
    }) as any;

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'openai',
        LLM_API_KEY: 'sk-synthetic-openai-key',
        LLM_MODEL: 'gpt-4o-mini',
      });
      const provider = new OpenAILiveProvider(config);
      const step1 = await collect(provider, {
        messages: [{ role: 'user', content: 'Fetch' }],
      });
      const toolCall = step1.find((c) => c.type === 'tool_call')?.toolCall;
      assert.ok(toolCall);
      assert.strictEqual(toolCall.id, 'call-open-1');
      assert.strictEqual(toolCall.idSource, 'provider');

      await collect(provider, {
        messages: [
          { role: 'user', content: 'Fetch' },
          { role: 'assistant', content: '', toolCalls: [toolCall] },
          { role: 'tool', name: 'get_approved_hospitals', toolCallId: 'call-open-1', content: '[]' },
        ],
      });

      assert.strictEqual(capturedBodies[0].temperature, 0.2);
      const toolMessage = capturedBodies[1].messages.find((m: any) => m.role === 'tool');
      assert.strictEqual(toolMessage.tool_call_id, 'call-open-1');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('9. Mock provider tool calls remain unchanged', async () => {
    const provider = new MockLLMProvider();
    provider.setToolCalls([
      { id: 'mock-call-1', name: 'get_approved_hospitals', arguments: { city: 'Pune' } },
    ]);
    const chunks = await collect(provider, { messages: [{ role: 'user', content: 'Hi' }] });
    assert.deepStrictEqual(chunks[0].toolCall, {
      id: 'mock-call-1',
      name: 'get_approved_hospitals',
      arguments: { city: 'Pune' },
    });
  });

  it('10. promptFeedback.blockReason fails closed with a typed, sanitized error', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      sseResponse([
        sseData({
          promptFeedback: {
            blockReason: 'SAFETY',
            safetyRatings: [{ category: 'HARM_CATEGORY_DANGEROUS_CONTENT', probability: 'HIGH' }],
          },
        }),
      ])) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () =>
          collect(provider, {
            messages: [{ role: 'user', content: 'AIzaSyntheticGemini3CompatibilityKeyDoNotUse' }],
          }),
        (err: any) => {
          assertTypedProviderError(err, 'blocked');
          assert.ok(!String(err.message).includes(TEST_KEY), 'Error must not echo the API key');
          return true;
        }
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('11. candidate finishReason SAFETY fails closed even when text was returned', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      sseResponse([
        sseData({
          candidates: [
            {
              finishReason: 'SAFETY',
              content: { parts: [{ text: 'unsafe partial output' }], role: 'model' },
            },
          ],
        }),
      ])) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () => collect(provider, { messages: [{ role: 'user', content: 'Hi' }] }),
        (err: any) => assertTypedProviderError(err, 'finish reason: SAFETY')
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('12. an empty candidate list fails closed instead of returning an empty completion', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => sseResponse([sseData({ candidates: [] })])) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () => collect(provider, { messages: [{ role: 'user', content: 'Hi' }] }),
        (err: any) => assertTypedProviderError(err, 'no response candidates')
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('13. a candidate with no content parts fails closed', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      sseResponse([
        sseData({
          candidates: [{ finishReason: 'STOP', content: { parts: [], role: 'model' } }],
        }),
      ])) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () => collect(provider, { messages: [{ role: 'user', content: 'Hi' }] }),
        (err: any) => assertTypedProviderError(err, 'empty response')
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('14. malformed SSE data fails closed as an unreadable stream', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => sseResponse(['data: {this is not valid json}\n\n'])) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () => collect(provider, { messages: [{ role: 'user', content: 'Hi' }] }),
        (err: any) => assertTypedProviderError(err, 'malformed')
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('15. provider HTTP errors stay sanitized (no API key or PII leakage)', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 400,
            message: `invalid argument for key ${TEST_KEY} donor +91 98765 43210`,
          },
        }),
        { status: 400 }
      )) as any;

    try {
      const provider = new GeminiLiveProvider(gemini3Config());
      await assert.rejects(
        async () => collect(provider, { messages: [{ role: 'user', content: 'Hi' }] }),
        (err: any) => {
          assert.strictEqual(err.code, AgentErrorCode.LLM_PROVIDER_ERROR);
          assert.ok(!String(err.message).includes(TEST_KEY), 'API key must be redacted');
          assert.ok(!String(err.message).includes('98765 43210'), 'Phone number must be redacted');
          return true;
        }
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('16. AgentRuntime multi-turn MCP orchestration works with Gemini 3 ids end to end', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    let step = 0;

    const catalog: McpToolDefinition[] = [
      {
        name: 'check_blood_compatibility',
        description: 'Public: checks recipient and donor blood compatibility',
        inputSchema: {
          type: 'object',
          required: ['recipientGroup', 'donorGroup'],
          properties: {
            recipientGroup: { type: 'string' },
            donorGroup: { type: 'string' },
          },
        },
      },
    ];

    const mockMcpClient: IMcpClient = {
      listTools: async () => catalog,
      getCurrentUserProfile: async () => null,
      callTool: async () => ({
        isError: false,
        content: JSON.stringify({ compatible: true }),
      }),
    };

    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBodies.push(JSON.parse(init.body));
      step++;
      if (step === 1) {
        return sseResponse([
          sseData({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      functionCall: {
                        id: 'gemini-runtime-call-1',
                        name: 'check_blood_compatibility',
                        args: { recipientGroup: 'AB+', donorGroup: 'O-' },
                      },
                    },
                  ],
                  role: 'model',
                },
              },
            ],
          }),
        ]);
      }
      return sseResponse([
        sseData({
          candidates: [
            { content: { parts: [{ text: 'Yes, O- is compatible with AB+.' }], role: 'model' } },
          ],
        }),
      ]);
    }) as any;

    try {
      const config = gemini3Config();
      const provider = new GeminiLiveProvider(config);
      const runtime = new AgentRuntime(
        config,
        mockMcpClient,
        provider,
        new MemoryConversationMemory()
      );

      const { res, getOutput } = createMockResponse();
      const emitter = new SseStreamEmitter(res);
      await runtime.run({
        conversationId: 'conv-gemini3-e2e',
        turnId: 'turn-gemini3-e2e',
        userMessage: 'Can AB+ receive from O-?',
        rawToken: null,
        emitter,
      });

      const output = getOutput();
      assert.ok(output.includes('event: tool_start'));
      assert.ok(output.includes('event: tool_result'));
      assert.ok(output.includes('Yes, O- is compatible with AB+.'));

      const secondBody = capturedBodies[1];
      const functionResponsePart = secondBody.contents
        .flatMap((c: any) => c.parts)
        .find((p: any) => p && p.functionResponse);
      assert.ok(functionResponsePart, 'Second turn must include a functionResponse');
      assert.strictEqual(functionResponsePart.functionResponse.id, 'gemini-runtime-call-1');
      assert.strictEqual(functionResponsePart.functionResponse.name, 'check_blood_compatibility');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
