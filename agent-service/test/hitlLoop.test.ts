import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { IMcpClient, McpToolDefinition } from '../src/mcp/mcpClient.js';
import { MockLLMProvider } from '../src/providers/llmProvider.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';

describe('Phase 6.3: HITL Staging & Loop Termination Tests', () => {
  const dummyDefinitions: McpToolDefinition[] = [
    {
      name: 'request_create_inventory_batch',
      description: 'Stages a blood inventory batch',
      inputSchema: {
        type: 'object',
        required: ['bloodGroup', 'componentType', 'units'],
        properties: {
          bloodGroup: { type: 'string' },
          componentType: { type: 'string' },
          units: { type: 'number' },
        },
      },
    },
    {
      name: 'get_public_dashboard_stats',
      description: 'Gets platform statistics',
      inputSchema: { type: 'object', properties: {} },
    },
  ];

  it('1. immediately stops agentic loop upon PENDING_APPROVAL and blocks subsequent tool execution', async () => {
    const config = loadConfig();

    const executedTools: string[] = [];
    const mockMcpClient: IMcpClient = {
      listTools: async () => dummyDefinitions,
      getCurrentUserProfile: async () => ({
        userId: 101,
        username: 'hospital_user',
        email: 'hospital@haemalink.org',
        roles: ['ROLE_HOSPITAL'],
      }),
      callTool: async (name, args) => {
        executedTools.push(name);
        if (name === 'request_create_inventory_batch') {
          return {
            isError: false,
            content: JSON.stringify({
              status: 'PENDING_APPROVAL',
              message: 'Batch addition staged. Requires human confirmation.',
              ticketReferenceId: 'TKT-batch-add-12345',
              toolName: name,
              targetType: 'HOSPITAL',
              targetId: 'HOSP-001',
              requiresRole: 'ROLE_HOSPITAL',
              expiresAt: '2026-11-28T19:00:00Z',
            }),
            isHitlPending: true,
            hitlEnvelope: {
              status: 'PENDING_APPROVAL',
              message: 'Batch addition staged. Requires human confirmation.',
              ticketReferenceId: 'TKT-batch-add-12345',
              toolName: name,
              targetType: 'HOSPITAL',
              targetId: 'HOSP-001',
              requiresRole: 'ROLE_HOSPITAL',
              expiresAt: '2026-11-28T19:00:00Z',
            },
          };
        }
        return { isError: false, content: 'other' };
      },
    };

    const mockProvider = new MockLLMProvider();
    // Simulate model attempting to call sensitive tool in step 1, then another tool in step 2
    mockProvider.setMockSteps([
      {
        toolCalls: [
          {
            id: 'call-1',
            name: 'request_create_inventory_batch',
            arguments: { bloodGroup: 'O-', componentType: 'WHOLE_BLOOD', units: 10 },
          },
        ],
      },
      {
        toolCalls: [{ id: 'call-2', name: 'get_public_dashboard_stats', arguments: {} }],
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
      conversationId: 'conv-hitl-stop',
      turnId: 'turn-hitl-stop',
      userMessage: 'Add 10 units of O- whole blood to inventory',
      rawToken: 'hospital-jwt',
      emitter,
    });

    // 1. Verify sensitive tool was staged
    assert.deepStrictEqual(executedTools, ['request_create_inventory_batch']);

    // 2. Verify subsequent step was NEVER called (loop terminated)
    assert.ok(!executedTools.includes('get_public_dashboard_stats'), 'Subsequent tool was executed after HITL staging!');

    // 3. Verify hitl_pending event and notice emitted
    assert.ok(sseOutput.includes('event: hitl_pending\n'));
    assert.ok(sseOutput.includes('TKT-batch-add-12345'));
    assert.ok(sseOutput.includes('finishReason":"hitl_pending"'));
  });
});
