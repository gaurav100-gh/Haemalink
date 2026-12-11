import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { IMcpClient } from '../src/mcp/mcpClient.js';
import { MockLLMProvider } from '../src/providers/llmProvider.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { MemoryRateLimiter } from '../src/ratelimit/rateLimiter.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';

describe('Agent Service: Safety Limits & Rate Limiting Tests', () => {
  it('1. enforces maximum 5 tool calls limit per turn', async () => {
    const config = loadConfig({
      AGENT_MAX_TOOL_CALLS: '5',
    });

    const mockMcpClient: IMcpClient = {
      listTools: async () => [],
      getCurrentUserProfile: async () => null,
      callTool: async () => ({ isError: false, content: 'tool ok' }),
    };

    const mockProvider = new MockLLMProvider();
    // Simulate model returning 6 tool calls
    mockProvider.setToolCalls([
      { id: '1', name: 'tool_1', arguments: {} },
      { id: '2', name: 'tool_2', arguments: {} },
      { id: '3', name: 'tool_3', arguments: {} },
      { id: '4', name: 'tool_4', arguments: {} },
      { id: '5', name: 'tool_5', arguments: {} },
      { id: '6', name: 'tool_6', arguments: {} },
    ]);

    const memory = new MemoryConversationMemory();
    const runtime = new AgentRuntime(config, mockMcpClient, mockProvider, memory);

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
      conversationId: 'conv-limits-1',
      turnId: 'turn-limits-1',
      userMessage: 'Run tools',
      rawToken: null,
      emitter,
    });

    assert.ok(emitted.includes('TOOL_LIMIT_EXCEEDED'), 'Expected TOOL_LIMIT_EXCEEDED error when 6th tool call requested');
    assert.ok(emitted.includes('tool_5'));
    assert.ok(!emitted.includes('tool_6'));
  });

  it('2. safely rejects oversized user input beyond configured token bounds', async () => {
    const config = loadConfig({
      AGENT_MAX_INPUT_TOKENS: '10', // 10 tokens = 40 chars
    });

    const mockMcpClient: IMcpClient = {
      listTools: async () => [],
      getCurrentUserProfile: async () => null,
      callTool: async () => ({ isError: false, content: 'ok' }),
    };

    const mockProvider = new MockLLMProvider();
    const memory = new MemoryConversationMemory();
    const runtime = new AgentRuntime(config, mockMcpClient, mockProvider, memory);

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
      conversationId: 'conv-oversized',
      turnId: 'turn-oversized',
      userMessage: 'This user message is deliberately much longer than forty characters in length to trigger bounds error.',
      rawToken: null,
      emitter,
    });

    assert.ok(emitted.includes('INPUT_TOO_LARGE'));
  });

  it('3. enforces independent sliding-window rate limits for authenticated vs guest callers', async () => {
    const limiter = new MemoryRateLimiter();
    const guestLimit = 5;
    const authLimit = 15;
    const windowMs = 60000;

    // Test Guest limit (5 req)
    for (let i = 1; i <= 5; i++) {
      const res = await limiter.consume('ip:127.0.0.1', guestLimit, windowMs);
      assert.strictEqual(res.allowed, true, `Guest request ${i} should be allowed`);
    }
    const guestBlocked = await limiter.consume('ip:127.0.0.1', guestLimit, windowMs);
    assert.strictEqual(guestBlocked.allowed, false, '6th Guest request should be blocked');

    // Test Authenticated limit (15 req)
    for (let i = 1; i <= 15; i++) {
      const res = await limiter.consume('token:user-hash-123', authLimit, windowMs);
      assert.strictEqual(res.allowed, true, `Auth request ${i} should be allowed`);
    }
    const authBlocked = await limiter.consume('token:user-hash-123', authLimit, windowMs);
    assert.strictEqual(authBlocked.allowed, false, '16th Auth request should be blocked');
  });
});
