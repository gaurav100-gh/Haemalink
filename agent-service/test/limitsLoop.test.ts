import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { IMcpClient, McpToolDefinition } from '../src/mcp/mcpClient.js';
import { MockLLMProvider } from '../src/providers/llmProvider.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';

describe('Phase 6.3: Agentic Loop Limits & Edge Cases Tests', () => {
  const dummyDefinitions: McpToolDefinition[] = [
    {
      name: 'get_approved_hospitals',
      description: 'Lists accredited hospitals',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'get_public_inventory_summary',
      description: 'Public blood inventory summary',
      inputSchema: { type: 'object', properties: {} },
    },
  ];

  it('1. enforces maximum step limit (AGENT_STEP_LIMIT) when model loops indefinitely', async () => {
    const config = loadConfig({
      AGENT_MAX_STEPS: '3',
      AGENT_MAX_TOOL_CALLS: '10',
    });

    let callsMade = 0;
    const mockMcpClient: IMcpClient = {
      listTools: async () => dummyDefinitions,
      getCurrentUserProfile: async () => null,
      callTool: async (name, args) => {
        callsMade++;
        return { isError: false, content: JSON.stringify({ step: callsMade }) };
      },
    };

    const mockProvider = new MockLLMProvider();
    // Simulate model endlessly requesting distinct tool calls across steps
    mockProvider.setMockSteps([
      { toolCalls: [{ id: 'c1', name: 'get_approved_hospitals', arguments: { step: 1 } }] },
      { toolCalls: [{ id: 'c2', name: 'get_public_inventory_summary', arguments: { step: 2 } }] },
      { toolCalls: [{ id: 'c3', name: 'get_approved_hospitals', arguments: { step: 3 } }] },
      { toolCalls: [{ id: 'c4', name: 'get_public_inventory_summary', arguments: { step: 4 } }] },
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
      conversationId: 'conv-step-limit',
      turnId: 'turn-step-limit',
      userMessage: 'Keep looping tools',
      rawToken: null,
      emitter,
    });

    assert.ok(emitted.includes('AGENT_STEP_LIMIT'), 'Expected AGENT_STEP_LIMIT error event');
    assert.strictEqual(callsMade, 3, 'Should have executed exactly 3 steps before hitting limit');
  });

  it('2. detects repeated identical tool calls and halts loop (REPEATED_TOOL_CALL)', async () => {
    const config = loadConfig();

    let callsMade = 0;
    const mockMcpClient: IMcpClient = {
      listTools: async () => dummyDefinitions,
      getCurrentUserProfile: async () => null,
      callTool: async (name, args) => {
        callsMade++;
        return { isError: false, content: 'same result' };
      },
    };

    const mockProvider = new MockLLMProvider();
    // Step 1 calls get_approved_hospitals with {}
    // Step 2 calls get_approved_hospitals with {} again (identical signature)
    mockProvider.setMockSteps([
      { toolCalls: [{ id: 'c1', name: 'get_approved_hospitals', arguments: {} }] },
      { toolCalls: [{ id: 'c2', name: 'get_approved_hospitals', arguments: {} }] },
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
      conversationId: 'conv-repeated-call',
      turnId: 'turn-repeated-call',
      userMessage: 'Call same tool repeatedly',
      rawToken: null,
      emitter,
    });

    assert.ok(emitted.includes('REPEATED_TOOL_CALL'), 'Expected REPEATED_TOOL_CALL error');
    assert.strictEqual(callsMade, 1, 'Second identical call should have been blocked');
  });

  it('3. safely bounds and truncates oversized tool result content', async () => {
    const config = loadConfig({
      AGENT_MAX_TOOL_RESULT_LENGTH: '500', // max 500 chars
    });

    const hugeData = 'X'.repeat(5000);
    const mockMcpClient: IMcpClient = {
      listTools: async () => dummyDefinitions,
      getCurrentUserProfile: async () => null,
      callTool: async () => ({ isError: false, content: hugeData }),
    };

    let receivedMessagesInSecondStep: any[] = [];
    const mockProvider = new MockLLMProvider();
    mockProvider.setMockSteps([
      { toolCalls: [{ id: 'c1', name: 'get_approved_hospitals', arguments: {} }] },
      { text: 'Synthesis based on bounded data' },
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
      conversationId: 'conv-huge-tool-result',
      turnId: 'turn-huge-tool-result',
      userMessage: 'Fetch massive hospital dataset',
      rawToken: null,
      emitter,
    });

    assert.ok(emitted.includes('Synthesis'));
    assert.ok(emitted.includes('bounded'));
    const history = await memory.getHistory('conv-huge-tool-result');
    assert.strictEqual(history.length, 2);
    assert.ok(history[1].content.includes('Synthesis based on bounded data'));
    // Verify tool result emitted to SSE and stored was truncated
    assert.ok(emitted.includes('TRUNCATED'), 'SSE tool_result or payload should include truncation notice');
  });
});
