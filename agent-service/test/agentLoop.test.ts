import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { IMcpClient, McpToolDefinition } from '../src/mcp/mcpClient.js';
import { MockLLMProvider } from '../src/providers/llmProvider.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';

describe('Phase 6.3: Controlled Agentic Loop Integration Tests', () => {
  const dummyDefinitions: McpToolDefinition[] = [
    {
      name: 'get_approved_hospitals',
      description: 'Lists accredited hospitals',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'get_hospital_public_inventory',
      description: 'Gets public inventory for a hospital',
      inputSchema: {
        type: 'object',
        required: ['hospitalReferenceId'],
        properties: { hospitalReferenceId: { type: 'string' } },
      },
    },
  ];

  it('1. executes single-step tool execution loop: user -> tool -> result -> final answer', async () => {
    const config = loadConfig();

    const executedTools: string[] = [];
    const mockMcpClient: IMcpClient = {
      listTools: async () => dummyDefinitions,
      getCurrentUserProfile: async () => null,
      callTool: async (name, args) => {
        executedTools.push(name);
        return {
          isError: false,
          content: JSON.stringify([{ id: 'HOSP-001', name: 'Metro Central Hospital' }]),
        };
      },
    };

    const mockProvider = new MockLLMProvider();
    // Configure multi-step mock sequence:
    // Step 1: Model decides to call get_public_hospitals
    // Step 2: Model consumes tool result and yields final synthesis text
    mockProvider.setMockSteps([
      {
        toolCalls: [{ id: 'call-1', name: 'get_approved_hospitals', arguments: {} }],
      },
      {
        text: 'I found Metro Central Hospital (HOSP-001) in the accredited network.',
      },
    ]);

    const memory = new MemoryConversationMemory();
    const runtime = new AgentRuntime(config, mockMcpClient, mockProvider, memory);

    let sseOutput = '';
    const mockRes = {
      writableEnded: false,
      write: (chunk: string) => {
        sseOutput += chunk;
        return true;
      },
      end: () => {},
    } as unknown as http.ServerResponse;

    const emitter = new SseStreamEmitter(mockRes);

    await runtime.run({
      conversationId: 'conv-single-step',
      turnId: 'turn-single-step',
      userMessage: 'Which hospitals are accredited?',
      rawToken: null,
      emitter,
    });

    // Verify tool execution
    assert.deepStrictEqual(executedTools, ['get_approved_hospitals']);

    // Verify SSE stream events
    assert.ok(sseOutput.includes('event: tool_start\n'));
    assert.ok(sseOutput.includes('get_approved_hospitals'));
    assert.ok(sseOutput.includes('event: tool_result\n'));
    assert.ok(sseOutput.includes('Metro Central Hospital'));
    assert.ok(sseOutput.includes('event: assistant_delta\n'));
    assert.ok(sseOutput.includes('(HOSP-001)'));
    assert.ok(sseOutput.includes('event: message_complete\n'));

    // Verify memory persistence
    const history = await memory.getHistory('conv-single-step');
    assert.strictEqual(history.length, 2);
    assert.strictEqual(history[0].content, 'Which hospitals are accredited?');
    assert.ok(history[1].content.includes('Metro Central Hospital (HOSP-001)'));
  });

  it('2. executes multi-step tool execution loop: user -> Tool A -> Result A -> Tool B -> Result B -> final answer', async () => {
    const config = loadConfig();

    const executedTools: Array<{ name: string; args: any }> = [];
    const mockMcpClient: IMcpClient = {
      listTools: async () => dummyDefinitions,
      getCurrentUserProfile: async () => null,
      callTool: async (name, args) => {
        executedTools.push({ name, args });
        if (name === 'get_approved_hospitals') {
          return {
            isError: false,
            content: JSON.stringify([{ id: 'HOSP-001', name: 'Metro Central Hospital' }]),
          };
        }
        if (name === 'get_hospital_public_inventory') {
          return {
            isError: false,
            content: JSON.stringify({ hospitalId: 'HOSP-001', availableUnits: 45, criticalUnits: 2 }),
          };
        }
        return { isError: false, content: 'ok' };
      },
    };

    const mockProvider = new MockLLMProvider();
    // Multi-step progression:
    // Step 1: Tool A (get_public_hospitals)
    // Step 2: Tool B (get_hospital_inventory_summary for HOSP-001)
    // Step 3: Final synthesis
    mockProvider.setMockSteps([
      {
        toolCalls: [{ id: 'call-1', name: 'get_approved_hospitals', arguments: {} }],
      },
      {
        toolCalls: [
          {
            id: 'call-2',
            name: 'get_hospital_public_inventory',
            arguments: { hospitalReferenceId: 'HOSP-001' },
          },
        ],
      },
      {
        text: 'Metro Central Hospital has 45 units available with 2 critical units.',
      },
    ]);

    const memory = new MemoryConversationMemory();
    const runtime = new AgentRuntime(config, mockMcpClient, mockProvider, memory);

    let sseOutput = '';
    const mockRes = {
      writableEnded: false,
      write: (chunk: string) => {
        sseOutput += chunk;
        return true;
      },
      end: () => {},
    } as unknown as http.ServerResponse;

    const emitter = new SseStreamEmitter(mockRes);

    await runtime.run({
      conversationId: 'conv-multi-step',
      turnId: 'turn-multi-step',
      userMessage: 'Check inventory for Metro Central Hospital',
      rawToken: null,
      emitter,
    });

    // Verify ordered tool execution sequence
    assert.strictEqual(executedTools.length, 2);
    assert.strictEqual(executedTools[0].name, 'get_approved_hospitals');
    assert.strictEqual(executedTools[1].name, 'get_hospital_public_inventory');
    assert.strictEqual(executedTools[1].args.hospitalReferenceId, 'HOSP-001');

    // Verify final streamed synthesis
    assert.ok(sseOutput.includes('45'));
    assert.ok(sseOutput.includes('units'));
    assert.ok(sseOutput.includes('event: message_complete\n'));

    // Verify persisted history
    const history = await memory.getHistory('conv-multi-step');
    assert.strictEqual(history.length, 2);
    assert.ok(history[1].content.includes('Metro Central Hospital has 45 units available'));
  });
});
