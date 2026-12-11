import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { ToolPolicy } from '../src/security/toolPolicy.js';
import { IMcpClient, McpToolDefinition, parseHitlToolResponse } from '../src/mcp/mcpClient.js';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';
import {
  GeminiLiveProvider,
  OpenAILiveProvider,
  ILlmProvider,
  LlmCompletionRequest,
  LlmStreamChunk,
  sanitizeSchemaForGemini,
} from '../src/providers/llmProvider.js';
import { AgentError, AgentErrorCode } from '../src/agent/errors.js';

describe('Phase 1 Step 4: Agentic AI & MCP Integration Remediation Tests', () => {
  // =========================================================================
  // Task 3: ToolPolicy Least-Privilege Alignment Tests
  // =========================================================================
  describe('Task 3: ToolPolicy Exact Registry Alignment & Least Privilege', () => {
    const emptyCatalog = new Map<string, McpToolDefinition>();

    it('permits public tools for GUEST but denies get_current_user_profile and get_hospital_inventory_summary', () => {
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_approved_hospitals', [], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_public_inventory_summary', [], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_current_user_profile', [], emptyCatalog).allowed,
        false
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_hospital_inventory_summary', [], emptyCatalog).allowed,
        false
      );
    });

    it('enforces strict role isolation: ROLE_ADMIN cannot invoke hospital, donor, or doctor tools', () => {
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_current_user_profile', ['ROLE_ADMIN'], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_admin_dashboard_stats', ['ROLE_ADMIN'], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('request_admin_reveal_donor_contact', ['ROLE_ADMIN'], emptyCatalog).allowed,
        true
      );

      // Must deny non-admin portal tools
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_hospital_inventory', ['ROLE_ADMIN'], emptyCatalog).allowed,
        false
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('request_create_inventory_batch', ['ROLE_ADMIN'], emptyCatalog).allowed,
        false
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_donor_profile', ['ROLE_ADMIN'], emptyCatalog).allowed,
        false
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_doctor_verification_queue', ['ROLE_ADMIN'], emptyCatalog).allowed,
        false
      );
    });

    it('prohibits AI from approving donor medical eligibility under ROLE_DOCTOR', () => {
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_doctor_profile', ['ROLE_DOCTOR'], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_doctor_verification_queue', ['ROLE_DOCTOR'], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('doctor_verify_donor', ['ROLE_DOCTOR'], emptyCatalog).allowed,
        false
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('request_doctor_verify_donor', ['ROLE_DOCTOR'], emptyCatalog).allowed,
        false
      );
    });

    it('isolates ROLE_DONOR and ROLE_HOSPITAL to their own verified MCP tools', () => {
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_donor_profile', ['ROLE_DONOR'], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_hospital_inventory', ['ROLE_DONOR'], emptyCatalog).allowed,
        false
      );

      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_hospital_inventory_summary', ['ROLE_HOSPITAL'], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('request_create_inventory_batch', ['ROLE_HOSPITAL'], emptyCatalog).allowed,
        true
      );
      assert.strictEqual(
        ToolPolicy.evaluateToolPermission('get_admin_audit_logs', ['ROLE_HOSPITAL'], emptyCatalog).allowed,
        false
      );
    });
  });

  // =========================================================================
  // Task 4: HITL Nested Ticket Envelope Parsing Tests
  // =========================================================================
  describe('Task 4: HITL Nested Ticket Response Parsing', () => {
    it('recognizes nested { status: PENDING_APPROVAL, ticket: { ticketReferenceId } } envelope from MCP', () => {
      const mcpJson = JSON.stringify({
        status: 'PENDING_APPROVAL',
        message: 'Human approval required before execution. A pending ticket has been staged.',
        ticket: {
          ticketReferenceId: 'TKT-NESTED-9876',
          toolName: 'request_adjust_hospital_stock',
          targetType: 'HOSPITAL_INVENTORY',
          targetId: 'BATCH-1001',
          requiredRole: 'ROLE_HOSPITAL',
          expiresAt: '2026-12-10T20:00:00Z',
          correlationId: 'corr-123',
        },
      });

      const parsed = parseHitlToolResponse('request_adjust_hospital_stock', mcpJson);
      assert.strictEqual(parsed.malformedHitl, false);
      assert.ok(parsed.envelope);
      assert.strictEqual(parsed.envelope!.status, 'PENDING_APPROVAL');
      assert.strictEqual(parsed.envelope!.ticketReferenceId, 'TKT-NESTED-9876');
      assert.strictEqual(parsed.envelope!.requiresRole, 'ROLE_HOSPITAL');
      assert.strictEqual(parsed.envelope!.targetId, 'BATCH-1001');
      assert.strictEqual(parsed.envelope!.correlationId, 'corr-123');
    });

    it('handles normal successful tool JSON payloads without setting HITL pending', () => {
      const normalJson = JSON.stringify({ totalUnits: 120, stockByGroup: { 'O-': 15 } });
      const parsed = parseHitlToolResponse('get_public_inventory_summary', normalJson);
      assert.strictEqual(parsed.malformedHitl, false);
      assert.strictEqual(parsed.envelope, undefined);
    });

    it('flags malformed PENDING_APPROVAL envelopes missing ticketReferenceId', () => {
      const malformed = JSON.stringify({
        status: 'PENDING_APPROVAL',
        message: 'Missing ticket ref',
        ticket: { toolName: 'request_adjust_hospital_stock' },
      });
      const parsed = parseHitlToolResponse('request_adjust_hospital_stock', malformed);
      assert.strictEqual(parsed.malformedHitl, true);
      assert.strictEqual(parsed.envelope, undefined);
    });

    it('treats non-JSON error text safely without triggering HITL pending', () => {
      const failedText = 'Failed to stage approval ticket: HTTP 403 Forbidden (PENDING_APPROVAL denied)';
      const parsed = parseHitlToolResponse('request_adjust_hospital_stock', failedText);
      assert.strictEqual(parsed.malformedHitl, false);
      assert.strictEqual(parsed.envelope, undefined);
    });
  });

  // =========================================================================
  // Task 5: AgentRuntime Assistant + Tool Message Sequence Tests
  // =========================================================================
  describe('Task 5: AgentRuntime Message Sequence (Assistant ToolCalls Before Tool Results)', () => {
    it('records assistant toolCalls message before tool result for single and multiple simultaneous calls', async () => {
      const config = loadConfig();
      const recordedRequests: LlmCompletionRequest[] = [];

      const catalog: McpToolDefinition[] = [
        { name: 'get_approved_hospitals', description: 'List hospitals', inputSchema: { type: 'object', properties: {} } },
        { name: 'get_public_dashboard_stats', description: 'Dashboard stats', inputSchema: { type: 'object', properties: {} } },
      ];

      const mockMcpClient: IMcpClient = {
        listTools: async () => catalog,
        getCurrentUserProfile: async () => null,
        callTool: async (name) => ({
          isError: false,
          content: JSON.stringify({ tool: name, ok: true }),
        }),
      };

      let step = 0;
      const inspectingProvider: ILlmProvider = {
        name: 'inspecting-mock',
        async *streamCompletion(request: LlmCompletionRequest): AsyncIterable<LlmStreamChunk> {
          recordedRequests.push({
            ...request,
            messages: request.messages.map((m) => ({ ...m })),
          });
          step++;
          if (step === 1) {
            // Multiple simultaneous tool calls
            yield {
              type: 'tool_call',
              toolCall: { id: 'call-a', name: 'get_approved_hospitals', arguments: {} },
            };
            yield {
              type: 'tool_call',
              toolCall: { id: 'call-b', name: 'get_public_dashboard_stats', arguments: {} },
            };
            yield { type: 'done' };
            return;
          }
          yield { type: 'token', content: 'Combined summary ready.' };
          yield { type: 'done' };
        },
      };

      const memory = new MemoryConversationMemory();
      const runtime = new AgentRuntime(config, mockMcpClient, inspectingProvider, memory);
      const mockRes = {
        writableEnded: false,
        write: () => true,
        end: () => {},
      } as unknown as http.ServerResponse;

      await runtime.run({
        conversationId: 'conv-seq-multi',
        turnId: 'turn-seq-multi',
        userMessage: 'Show hospitals and overall platform stats',
        rawToken: null,
        emitter: new SseStreamEmitter(mockRes),
      });

      assert.strictEqual(recordedRequests.length, 2);
      const secondStepMessages = recordedRequests[1].messages;

      // Tail of secondStepMessages must be: user -> assistant(toolCalls=[call-a, call-b]) -> tool(call-a) -> tool(call-b)
      const tail = secondStepMessages.slice(-4);
      assert.strictEqual(tail[0].role, 'user');
      assert.strictEqual(tail[1].role, 'assistant');
      assert.strictEqual(tail[1].toolCalls?.length, 2);
      assert.strictEqual(tail[1].toolCalls?.[0].id, 'call-a');
      assert.strictEqual(tail[1].toolCalls?.[1].id, 'call-b');
      assert.strictEqual(tail[2].role, 'tool');
      assert.strictEqual(tail[2].toolCallId, 'call-a');
      assert.strictEqual(tail[3].role, 'tool');
      assert.strictEqual(tail[3].toolCallId, 'call-b');
    });
  });

  // =========================================================================
  // Task 6: Gemini Tool Schema Compatibility Tests
  // =========================================================================
  describe('Task 6: Gemini Tool Schema Sanitization', () => {
    it('strips $schema, additionalProperties, and nested unsupported keys while preserving validation fields', () => {
      const zodGeneratedMcpSchema = {
        type: 'object',
        properties: {
          bloodGroup: {
            type: 'string',
            enum: ['A+', 'O-'],
            description: 'ABO/Rh blood group',
          },
          reason: {
            anyOf: [{ type: 'string' }, { type: 'null' }],
            description: 'Optional reason',
          },
          tags: {
            type: 'array',
            items: {
              type: 'string',
              additionalProperties: false,
            },
          },
        },
        required: ['bloodGroup'],
        additionalProperties: false,
        $schema: 'http://json-schema.org/draft-07/schema#',
      };

      const sanitized = sanitizeSchemaForGemini(zodGeneratedMcpSchema);
      const json = JSON.stringify(sanitized);

      assert.ok(!json.includes('$schema'));
      assert.ok(!json.includes('additionalProperties'));
      assert.strictEqual(sanitized.type, 'object');
      assert.deepStrictEqual(sanitized.required, ['bloodGroup']);
      assert.deepStrictEqual(sanitized.properties.bloodGroup.enum, ['A+', 'O-']);
      assert.strictEqual(sanitized.properties.reason.type, 'string');
      assert.strictEqual(sanitized.properties.reason.nullable, true);
      assert.strictEqual(sanitized.properties.tags.items.type, 'string');
    });

    it('GeminiLiveProvider sends sanitized tool schemas and groups consecutive function responses', async () => {
      let capturedBody: any = null;
      const origFetch = globalThis.fetch;

      globalThis.fetch = async (_url, options: any) => {
        capturedBody = JSON.parse(options.body);
        const sse = 'data: {"candidates":[{"content":{"parts":[{"text":"Done."}],"role":"model"}}]}\n\n';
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
          LLM_API_KEY: 'test-gemini-key',
          LLM_MODEL: 'gemini-2.5-flash',
        });
        const provider = new GeminiLiveProvider(config);

        for await (const _chunk of provider.streamCompletion({
          messages: [
            { role: 'user', content: 'Check two tools' },
            {
              role: 'assistant',
              content: '',
              toolCalls: [
                { id: 'c1', name: 'get_approved_hospitals', arguments: {} },
                { id: 'c2', name: 'get_public_dashboard_stats', arguments: {} },
              ],
            },
            { role: 'tool', name: 'get_approved_hospitals', toolCallId: 'c1', content: '[]' },
            { role: 'tool', name: 'get_public_dashboard_stats', toolCallId: 'c2', content: '{}' },
          ],
          tools: [
            {
              name: 'get_hospital_public_inventory',
              description: 'Check hospital public stock',
              inputSchema: {
                type: 'object',
                required: ['hospitalReferenceId'],
                properties: {
                  hospitalReferenceId: { type: 'string' },
                },
                additionalProperties: false,
                $schema: 'http://json-schema.org/draft-07/schema#',
              },
            },
          ],
        })) {
          // consume stream
        }

        const serializedTools = JSON.stringify(capturedBody.tools);
        assert.ok(!serializedTools.includes('$schema'));
        assert.ok(!serializedTools.includes('additionalProperties'));
        assert.deepStrictEqual(
          capturedBody.tools[0].function_declarations[0].parameters.required,
          ['hospitalReferenceId']
        );

        // Two consecutive tool messages must merge into a single user turn with 2 functionResponse parts
        assert.strictEqual(capturedBody.contents.length, 3);
        assert.strictEqual(capturedBody.contents[1].role, 'model');
        assert.strictEqual(capturedBody.contents[1].parts.length, 2);
        assert.strictEqual(capturedBody.contents[2].role, 'user');
        assert.strictEqual(capturedBody.contents[2].parts.length, 2);
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });

  // =========================================================================
  // Task 7: OpenAI Streamed Multi-Tool Argument Accumulation Tests
  // =========================================================================
  describe('Task 7: OpenAILiveProvider Fragmented Tool-Call Stream Parsing', () => {
    it('accumulates fragmented argument deltas across multiple simultaneous tool_calls by index', async () => {
      const origFetch = globalThis.fetch;

      globalThis.fetch = async () => {
        const chunks = [
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_0","type":"function","function":{"name":"check_blood_compatibility","arguments":"{\\"blood"}},{"index":1,"id":"call_1","type":"function","function":{"name":"get_hospital_public_inventory","arguments":"{\\"hospital"}}]}}]}\n\n',
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"Group\\":\\"O-\\""}},{"index":1,"function":{"arguments":"ReferenceId\\":\\""}}]}}]}\n\n',
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":",\\"component\\":\\"RBC\\"}"}},{"index":1,"function":{"arguments":"HOSP-001\\"}"}}]}}]}\n\n',
          'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\n',
          'data: [DONE]\n\n',
        ];

        const stream = new ReadableStream({
          start(controller) {
            for (const c of chunks) {
              controller.enqueue(new TextEncoder().encode(c));
            }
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
        const emitted: LlmStreamChunk[] = [];

        for await (const chunk of provider.streamCompletion({
          messages: [{ role: 'user', content: 'Check blood and inventory' }],
        })) {
          emitted.push(chunk);
        }

        const toolCalls = emitted.filter((c) => c.type === 'tool_call').map((c) => c.toolCall!);
        assert.strictEqual(toolCalls.length, 2);

        assert.strictEqual(toolCalls[0].id, 'call_0');
        assert.strictEqual(toolCalls[0].name, 'check_blood_compatibility');
        assert.deepStrictEqual(toolCalls[0].arguments, { bloodGroup: 'O-', component: 'RBC' });

        assert.strictEqual(toolCalls[1].id, 'call_1');
        assert.strictEqual(toolCalls[1].name, 'get_hospital_public_inventory');
        assert.deepStrictEqual(toolCalls[1].arguments, { hospitalReferenceId: 'HOSP-001' });
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it('rejects incomplete or malformed streamed tool arguments with AgentError instead of partial {}', async () => {
      const origFetch = globalThis.fetch;

      globalThis.fetch = async () => {
        const chunks = [
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_bad","type":"function","function":{"name":"check_blood_compatibility","arguments":"{\\"bloodGroup\\":\\"O-"}}]}}]}\n\n',
          'data: [DONE]\n\n',
        ];

        const stream = new ReadableStream({
          start(controller) {
            for (const c of chunks) {
              controller.enqueue(new TextEncoder().encode(c));
            }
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

        await assert.rejects(
          async () => {
            for await (const _chunk of provider.streamCompletion({
              messages: [{ role: 'user', content: 'Check broken stream' }],
            })) {
              // consume
            }
          },
          (err: any) =>
            err instanceof AgentError &&
            err.code === AgentErrorCode.LLM_PROVIDER_ERROR &&
            err.message.includes('Malformed JSON tool arguments')
        );
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });
});
