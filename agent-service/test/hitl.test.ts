import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { IMcpClient, HitlPendingEnvelope } from '../src/mcp/mcpClient.js';
import { MockLLMProvider } from '../src/providers/llmProvider.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';
import { AgentHttpServer } from '../src/server.js';
import { MemoryRateLimiter } from '../src/ratelimit/rateLimiter.js';

describe('Agent Service: HITL Security & Approval Circuit Breaker Tests', () => {
  it('1. CAN stage PENDING approval tickets and emit structured hitl_pending SSE events', async () => {
    const config = loadConfig();

    const expectedEnvelope: HitlPendingEnvelope = {
      status: 'PENDING_APPROVAL',
      message: 'Sensitive operational change requires explicit human confirmation.',
      ticketReferenceId: 'TKT-12345678-abcd-ef01-2345-6789abcdef01',
      toolName: 'request_adjust_hospital_stock',
      targetType: 'HOSPITAL',
      targetId: 'HOSP-001',
      requiresRole: 'ROLE_HOSPITAL',
      expiresAt: '2026-11-28T18:45:00Z',
    };

    const mockMcpClient: IMcpClient = {
      listTools: async () => [],
      getCurrentUserProfile: async () => ({
        userId: 101,
        username: 'hospital_admin',
        email: 'hospital@haemalink.org',
        roles: ['ROLE_HOSPITAL'],
      }),
      callTool: async (name, args) => {
        return {
          isError: false,
          content: JSON.stringify(expectedEnvelope),
          isHitlPending: true,
          hitlEnvelope: expectedEnvelope,
        };
      },
    };

    const mockProvider = new MockLLMProvider();
    mockProvider.setToolCalls([
      {
        id: 'call-1',
        name: 'request_adjust_hospital_stock',
        arguments: { inventoryId: 10, unitsChange: -2, reason: 'Transfused to patient' },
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
      conversationId: 'conv-hitl-test',
      turnId: 'turn-hitl-test',
      userMessage: 'Adjust 2 units of A+ stock',
      rawToken: 'user-jwt-123',
      emitter,
    });

    // 1. Verify hitl_pending SSE event was emitted
    assert.ok(sseOutput.includes('event: hitl_pending\n'), 'Expected hitl_pending SSE event');
    assert.ok(sseOutput.includes('TKT-12345678-abcd-ef01-2345-6789abcdef01'));
    assert.ok(sseOutput.includes('request_adjust_hospital_stock'));
    assert.ok(sseOutput.includes('ROLE_HOSPITAL'));

    // 2. Verify notice was rendered to text stream
    assert.ok(sseOutput.includes('Approval Required: Ticket TKT-12345678-abcd-ef01-2345-6789abcdef01'));
  });

  it('2. CANNOT confirm HITL tickets: verifies zero confirmation routes exist in AgentHttpServer', async () => {
    const config = loadConfig();
    const mockMcpClient: IMcpClient = {
      listTools: async () => [],
      getCurrentUserProfile: async () => null,
      callTool: async () => ({ isError: false, content: '' }),
    };
    const mockProvider = new MockLLMProvider();
    const memory = new MemoryConversationMemory();
    const runtime = new AgentRuntime(config, mockMcpClient, mockProvider, memory);
    const rateLimiter = new MemoryRateLimiter();
    const server = new AgentHttpServer(config, runtime, rateLimiter);

    // Verify there are no routes or handlers for confirmation
    const req = {
      method: 'POST',
      url: '/api/agent/tickets/confirm',
      headers: { host: 'localhost:8082' },
      socket: { remoteAddress: '127.0.0.1' },
      on: () => {},
    } as unknown as http.IncomingMessage;

    let statusCode = 0;
    let responseBody = '';
    const res = {
      writeHead: (status: number) => {
        statusCode = status;
      },
      setHeader: () => {},
      end: (data: string) => {
        responseBody = data;
      },
    } as unknown as http.ServerResponse;

    // Dispatch request through internal handler
    await (server as any).handleRequest(req, res);

    // Confirmation endpoint MUST NOT exist -> 404 Not Found
    assert.strictEqual(statusCode, 404, 'Confirmation route must not exist in agent-service');
    assert.ok(responseBody.includes('Not Found'));
  });

  it('3. CANNOT bypass human confirmation: confirms agent runtime has zero execution authority', () => {
    // Assert that AgentRuntime prototype does not define any confirmation method
    assert.strictEqual((AgentRuntime.prototype as any).confirmTicket, undefined);
    assert.strictEqual((AgentRuntime.prototype as any).approveTicket, undefined);
    assert.strictEqual((AgentRuntime.prototype as any).executeTicket, undefined);
  });
});
