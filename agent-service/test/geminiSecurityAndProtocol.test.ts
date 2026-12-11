import { describe, it } from 'node:test';
import assert from 'node:assert';
import { loadConfig } from '../src/config.js';
import { GeminiLiveProvider, sanitizeSchemaForGemini } from '../src/providers/llmProvider.js';
import { Sanitizer } from '../src/security/sanitizer.js';
import { ToolPolicy } from '../src/security/toolPolicy.js';
import { AgentRuntime, SseEventEmitter } from '../src/agent/agentRuntime.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { IMcpClient, McpToolDefinition, McpToolResult, UserProfileContext } from '../src/mcp/mcpClient.js';

function createSseResponse(blocks: string[], status = 200, headers: Record<string, string> = {}): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const b of blocks) {
        controller.enqueue(encoder.encode(b));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status,
    headers: { 'Content-Type': 'text/event-stream', ...headers },
  });
}

describe('Phase 6.6 Gemini Security, Protocol & Synthetic-Only Remediation Tests', () => {
  it('1. GeminiLiveProvider captures & replays thoughtSignature, skips internal thought chunks, uses role=user for functionResponse, and flushes trailing SSE', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    let callNum = 0;

    globalThis.fetch = (async (_url: any, init: any) => {
      callNum++;
      capturedBodies.push(JSON.parse(init.body));

      if (callNum === 1) {
        // Chunk with internal thinking summary + tool call with thoughtSignature, NO trailing blank line at EOF
        const payload = {
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: 'INTERNAL_SECRET_THOUGHT_DO_NOT_LEAK' },
                  {
                    functionCall: { name: 'get_public_inventory_summary', args: { bloodGroup: 'O+' } },
                    thoughtSignature: 'sig-opaque-gemini-25-flash-xyz',
                  },
                ],
              },
            },
          ],
        };
        return createSseResponse([`data: ${JSON.stringify(payload)}`]); // intentionally omit \n\n
      }

      const finalPayload = {
        candidates: [{ content: { parts: [{ text: 'Verified O+ stock summary from synthetic test.' }] } }],
      };
      return createSseResponse([`data: ${JSON.stringify(finalPayload)}\n\n`]);
    }) as any;

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-2.5-flash',
        GEMINI_THINKING_BUDGET: '0',
        AGENT_SYNTHETIC_ONLY: 'false',
      });
      const provider = new GeminiLiveProvider(config);

      // Step 1 stream
      const step1Chunks: any[] = [];
      for await (const c of provider.streamCompletion({
        messages: [{ role: 'user', content: 'Check O+ stock' }],
      })) {
        step1Chunks.push(c);
      }

      const leakedThought = step1Chunks.find(
        (c) => c.type === 'token' && c.content?.includes('INTERNAL_SECRET_THOUGHT')
      );
      assert.strictEqual(leakedThought, undefined, 'Internal part.thought=true must never emit token chunks');

      const toolChunk = step1Chunks.find((c) => c.type === 'tool_call');
      assert.ok(toolChunk, 'Trailing SSE functionCall without blank line must still be flushed and emitted');
      assert.strictEqual(toolChunk.toolCall.thoughtSignature, 'sig-opaque-gemini-25-flash-xyz');

      // Step 2 stream replays assistant toolCall (with thoughtSignature) + tool output
      const step2Chunks: any[] = [];
      for await (const c of provider.streamCompletion({
        messages: [
          { role: 'user', content: 'Check O+ stock' },
          { role: 'assistant', content: '', toolCalls: [toolChunk.toolCall] },
          { role: 'tool', name: 'get_public_inventory_summary', toolCallId: toolChunk.toolCall.id, content: '{"units":4}' },
        ],
      })) {
        step2Chunks.push(c);
      }

      assert.strictEqual(capturedBodies[0].generationConfig.thinkingConfig.thinkingBudget, 0);
      assert.strictEqual(
        capturedBodies[1].contents[1].parts[0].thoughtSignature,
        'sig-opaque-gemini-25-flash-xyz',
        'thoughtSignature must be replayed verbatim on model functionCall part'
      );
      assert.strictEqual(
        capturedBodies[1].contents[2].role,
        'user',
        'Gemini functionResponse turns must use role=user'
      );
      assert.ok(
        step2Chunks.some((c) => c.type === 'token' && c.content.includes('Verified O+ stock summary')),
        'Step 2 text output emitted'
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('2. sanitizeSchemaForGemini strips unsupported keywords (const, exclusiveMinimum, unsupported format) while retaining valid OpenAPI fields', () => {
    const rawSchema = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      type: 'object',
      additionalProperties: false,
      properties: {
        email: { type: 'string', format: 'email', examples: ['a@b.com'] },
        createdAt: { type: 'string', format: 'date-time' },
        units: { type: 'integer', exclusiveMinimum: 0, maximum: 50 },
        status: { const: 'AVAILABLE' },
      },
      required: ['status'],
    };

    const cleaned = sanitizeSchemaForGemini(rawSchema);
    assert.strictEqual(cleaned.$schema, undefined);
    assert.strictEqual(cleaned.additionalProperties, undefined);
    assert.strictEqual(cleaned.properties.email.format, undefined, 'Unsupported format=email must be stripped');
    assert.strictEqual(cleaned.properties.email.examples, undefined);
    assert.strictEqual(cleaned.properties.createdAt.format, 'date-time', 'Supported format=date-time kept');
    assert.strictEqual(cleaned.properties.units.exclusiveMinimum, undefined);
    assert.deepStrictEqual(cleaned.properties.status.enum, ['AVAILABLE']);
    assert.strictEqual(cleaned.properties.status.const, undefined);
  });

  it('3. Sanitizer redacts Indian (+91 98765 43210 variations) and international phones, emails, JWTs, API keys while preserving HaemaLink IDs & dates', () => {
    const samples = [
      'Call +91 98765 43210 urgently',
      'Alt +91-98765-43210 or +919876543210',
      'Local 09876543210 or 98765 43210 or 9876543210',
      'US +1 (555) 234-5678 and UK +44 20 7946 0958',
      'Mail priya.synthetic@example.org',
      'Key AIzaSySyntheticTestKey1234567890abcdef and sk-proj-synthetic1234567890',
      'Token Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig123',
      'Safe IDs DNR-9876543210 TKT-1234567890 HOSP-1122334455 Date 2026-12-11',
    ];

    const out = samples.map((s) => Sanitizer.redactSensitive(s));
    assert.ok(!out[0].includes('98765 43210'));
    assert.ok(!out[1].includes('98765-43210') && !out[1].includes('9876543210'));
    assert.ok(!out[2].includes('09876543210') && !out[2].includes('98765 43210') && !out[2].includes('9876543210'));
    assert.ok(!out[3].includes('555') && !out[3].includes('7946'));
    assert.ok(!out[4].includes('priya.synthetic@example.org'));
    assert.ok(!out[5].includes('AIzaSy') && !out[5].includes('sk-proj-'));
    assert.ok(!out[6].includes('eyJhbGciOiJIUzI1NiJ9'));
    assert.ok(out[7].includes('DNR-9876543210') && out[7].includes('TKT-1234567890') && out[7].includes('HOSP-1122334455'));
    assert.ok(out[7].includes('2026-12-11'));
  });

  it('4. ToolPolicy.sanitizeToolResult applies strict per-tool allowlists + recursive PII scrubbing beyond regex', () => {
    const rawDonorPayload = JSON.stringify({
      donorReferenceId: 'DNR-SYNTH-1001',
      fullName: 'Priya Synthetic',
      phone: 'short-99', // even short non-regex strings must be stripped by allowlist & key filter!
      email: 'not-matching-regex-at-all',
      bloodGroup: 'O+',
      city: 'Bengaluru',
      medicalStatus: 'APPROVED',
      availabilityStatus: 'Available Now',
      medicalNotes: 'Private clinical note that must never reach LLM',
      nested: { contactNumber: 'custom-secret', patientName: 'Hidden Patient' },
    });

    const cleanedDonor = ToolPolicy.sanitizeToolResult(rawDonorPayload, 8000, 'get_donor_profile');
    assert.ok(cleanedDonor.includes('DNR-SYNTH-1001'));
    assert.ok(cleanedDonor.includes('O+'));
    assert.ok(cleanedDonor.includes('APPROVED'));
    assert.ok(!cleanedDonor.includes('Priya Synthetic'));
    assert.ok(!cleanedDonor.includes('short-99'));
    assert.ok(!cleanedDonor.includes('not-matching-regex-at-all'));
    assert.ok(!cleanedDonor.includes('Private clinical note'));
    assert.ok(!cleanedDonor.includes('Hidden Patient'));
  });

  it('5. AgentRuntime filters MCP tools by caller role before Gemini, omits raw username from system prompt, and blocks PII from Gemini & memory', async () => {
    const origFetch = globalThis.fetch;
    const capturedGeminiRequests: any[] = [];
    let turn = 0;

    globalThis.fetch = (async (_url: any, init: any) => {
      turn++;
      capturedGeminiRequests.push(JSON.parse(init.body));
      if (turn === 1) {
        return createSseResponse([
          `data: ${JSON.stringify({
            candidates: [{ content: { parts: [{ functionCall: { name: 'get_donor_profile', args: {} } }] } }],
          })}\n\n`,
        ]);
      }
      return createSseResponse([
        `data: ${JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Your donor record DNR-SYN-1 is O+ and UNVERIFIED.' }] } }],
        })}\n\n`,
      ]);
    }) as any;

    const allCatalogTools: McpToolDefinition[] = [
      { name: 'get_approved_hospitals', description: 'Public hospital directory', inputSchema: { type: 'object', properties: {} } },
      { name: 'get_donor_profile', description: 'Donor profile', inputSchema: { type: 'object', properties: {} } },
      { name: 'admin_reveal_donor_contact', description: 'Admin reveal PII', inputSchema: { type: 'object', properties: {} } },
      { name: 'request_create_inventory_batch', description: 'Hospital inventory stage', inputSchema: { type: 'object', properties: {} } },
    ];

    const donorMcp: IMcpClient = {
      async listTools() {
        return allCatalogTools;
      },
      async getCurrentUserProfile(): Promise<UserProfileContext> {
        return { userId: 42, username: 'priya_private_login_id', roles: ['ROLE_DONOR'] };
      },
      async callTool(name: string): Promise<McpToolResult> {
        if (name === 'get_donor_profile') {
          return {
            content: JSON.stringify({
              donorReferenceId: 'DNR-SYN-1',
              fullName: 'Priya Synthetic',
              phone: '+91 98765 43210',
              email: 'priya@synthetic.invalid',
              bloodGroup: 'O+',
              medicalStatus: 'UNVERIFIED',
              medicalNotes: 'Confidential allergy info',
            }),
            isError: false,
          };
        }
        return { content: '{}', isError: false };
      },
      async close() {},
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-2.5-flash',
        AGENT_SYNTHETIC_ONLY: 'false',
      });
      const memory = new MemoryConversationMemory(10);
      const runtime = new AgentRuntime(config, donorMcp, new GeminiLiveProvider(config), memory);

      const events: any[] = [];
      const emitter = {
        emit(event: string, data: unknown) {
          events.push({ event, data });
        },
        emitDelta() {},
        emitHitlPending() {},
        emitError(code: string, message: string) {
          events.push({ event: 'error', data: { code, message } });
        },
        end() {},
      } as unknown as SseEventEmitter;

      await runtime.run({
        conversationId: 'conv-pii-check',
        turnId: 'turn-1',
        userMessage: 'Check my profile; my phone is +91 98765 43210',
        emitter,
      });

      assert.strictEqual(capturedGeminiRequests.length, 2);

      // Verify tool schema filtering before Gemini (no admin or hospital tools sent to ROLE_DONOR)
      const declaredToolNames = capturedGeminiRequests[0].tools[0].function_declarations.map((t: any) => t.name);
      assert.deepStrictEqual(declaredToolNames, ['get_approved_hospitals', 'get_donor_profile']);
      assert.ok(!declaredToolNames.includes('admin_reveal_donor_contact'));
      assert.ok(!declaredToolNames.includes('request_create_inventory_batch'));

      // Verify system prompt excludes raw username and includes roles
      const serializedFirstReq = JSON.stringify(capturedGeminiRequests[0]);
      const serializedSecondReq = JSON.stringify(capturedGeminiRequests[1]);
      for (const forbidden of [
        'priya_private_login_id',
        'Priya Synthetic',
        '+91 98765 43210',
        '98765 43210',
        'priya@synthetic.invalid',
        'Confidential allergy info',
      ]) {
        assert.ok(!serializedFirstReq.includes(forbidden), `First Gemini request leaked ${forbidden}`);
        assert.ok(!serializedSecondReq.includes(forbidden), `Second Gemini request leaked ${forbidden}`);
      }

      // Verify memory also never stores raw PII
      const savedHistory = await memory.getHistory('conv-pii-check');
      const serializedMem = JSON.stringify(savedHistory);
      assert.ok(!serializedMem.includes('98765 43210'));
      assert.ok(!serializedMem.includes('priya@synthetic.invalid'));
      assert.ok(!serializedMem.includes('Confidential allergy info'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('6. Synthetic-only safeguard blocks GeminiLiveProvider when backend reports shared haemalink DB', async () => {
    const origFetch = globalThis.fetch;
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return createSseResponse([]);
    }) as any;

    const prodLikeMcp: IMcpClient = {
      async listTools() {
        return [{ name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } }];
      },
      async getCurrentUserProfile() {
        return { roles: [] };
      },
      async callTool(name: string) {
        if (name === 'get_system_health') {
          return {
            content: JSON.stringify({ status: 'UP', databaseSchema: 'haemalink', syntheticIsolation: false }),
            isError: false,
          };
        }
        return { content: '{}', isError: false };
      },
      async close() {},
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-2.5-flash',
        AGENT_SYNTHETIC_ONLY: 'true',
      });
      const runtime = new AgentRuntime(config, prodLikeMcp, new GeminiLiveProvider(config), new MemoryConversationMemory());
      const errors: any[] = [];
      const emitter = {
        emit() {},
        emitDelta() {},
        emitHitlPending() {},
        emitError(code: string, message: string) {
          errors.push({ code, message });
        },
        end() {},
      } as unknown as SseEventEmitter;

      await runtime.run({
        conversationId: 'conv-db-guard',
        turnId: 'turn-guard',
        userMessage: 'Hello',
        emitter,
      });

      assert.strictEqual(fetchCalled, false, 'Gemini API must never be called when shared haemalink DB is detected');
      assert.strictEqual(errors.length, 1);
      assert.ok(errors[0].message.includes('haemalink_empty_test'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('7. Free-tier pacing (LLM_MIN_INTERVAL_MS), 429 Retry-After parsing, and sanitized error propagation', async () => {
    const origFetch = globalThis.fetch;
    let calls = 0;

    globalThis.fetch = (async () => {
      calls++;
      if (calls <= 2) {
        return createSseResponse([
          `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })}\n\n`,
        ]);
      }
      if (calls === 3) {
        return new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), {
          status: 429,
          headers: { 'Retry-After': '15' },
        });
      }
      return new Response(
        JSON.stringify({
          error: { message: 'Bad request with leaked AIzaSySecretKey1234567890abcdef and +91 98765 43210' },
        }),
        { status: 400 }
      );
    }) as any;

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-2.5-flash',
        LLM_MIN_INTERVAL_MS: '60',
      });
      const provider = new GeminiLiveProvider(config);

      const t0 = Date.now();
      for await (const _ of provider.streamCompletion({ messages: [{ role: 'user', content: 'hi 1' }] })) {}
      for await (const _ of provider.streamCompletion({ messages: [{ role: 'user', content: 'hi 2' }] })) {}
      const elapsed = Date.now() - t0;
      assert.ok(elapsed >= 45, `Expected min-interval pacing delay >= 45ms, got ${elapsed}ms`);

      await assert.rejects(
        async () => {
          for await (const _ of provider.streamCompletion({ messages: [{ role: 'user', content: 'hi 3' }] })) {}
        },
        (err: any) => err.code === 'LLM_RATE_LIMITED' && err.message.includes('15 seconds')
      );

      await assert.rejects(
        async () => {
          for await (const _ of provider.streamCompletion({ messages: [{ role: 'user', content: 'hi 4' }] })) {}
        },
        (err: any) =>
          err.code === 'LLM_PROVIDER_ERROR' &&
          !err.message.includes('AIzaSySecretKey') &&
          !err.message.includes('98765 43210')
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('8. Guest session sends ONLY public tool schemas to Gemini and allowlist scrubs hospital/doctor/eligible_donor PII', async () => {
    const hospProfile = ToolPolicy.sanitizeToolResult(
      JSON.stringify({
        hospitalReferenceId: 'HOSP-SYN-1',
        hospitalName: 'Synthetic General',
        regNumber: 'REG-SECRET-999',
        email: 'admin@synth-hospital.org',
        phone: '+91 98765 43210',
        contactPerson: 'Dr. Contact Person',
        address: '42 Secret Street',
        city: 'Pune',
        status: 'APPROVED',
      }),
      8000,
      'get_hospital_profile'
    );
    assert.ok(hospProfile.includes('HOSP-SYN-1') && hospProfile.includes('APPROVED'));
    for (const s of ['REG-SECRET-999', 'synth-hospital.org', '98765 43210', 'Dr. Contact Person', '42 Secret Street']) {
      assert.ok(!hospProfile.includes(s), `Hospital profile leaked ${s}`);
    }

    const docQueue = ToolPolicy.sanitizeToolResult(
      JSON.stringify([
        {
          donorReferenceId: 'DNR-SYN-2',
          fullName: 'Confidential Donor Name',
          phone: '9876543210',
          email: 'hidden@donor.org',
          bloodGroup: 'A+',
          city: 'Chennai',
          medicalStatus: 'UNVERIFIED',
          medicalNotes: 'Private patient diagnosis',
        },
      ]),
      8000,
      'get_doctor_verification_queue'
    );
    assert.ok(docQueue.includes('DNR-SYN-2') && docQueue.includes('UNVERIFIED'));
    for (const s of ['Confidential Donor Name', '9876543210', 'hidden@donor.org', 'Private patient diagnosis']) {
      assert.ok(!docQueue.includes(s), `Doctor queue leaked ${s}`);
    }

    const hospReqs = ToolPolicy.sanitizeToolResult(
      JSON.stringify([
        {
          ticketId: 'REQ-SYN-9',
          patientName: 'Secret Patient Name',
          contactPhone: '+91 98765 43210',
          bloodGroup: 'B+',
          unitsRequired: 2,
          priority: 'CRITICAL',
          city: 'Delhi',
          status: 'Active Matching',
        },
      ]),
      8000,
      'get_hospital_requests'
    );
    assert.ok(hospReqs.includes('REQ-SYN-9') && hospReqs.includes('CRITICAL'));
    assert.ok(!hospReqs.includes('Secret Patient Name'));
    assert.ok(!hospReqs.includes('98765 43210'));

    // Guest runtime only exposes public tools to Gemini
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBodies.push(JSON.parse(init.body));
      return createSseResponse([
        `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Public answer' }] } }] })}\n\n`,
      ]);
    }) as any;

    const guestMcp: IMcpClient = {
      async listTools() {
        return [
          { name: 'get_approved_hospitals', description: 'Public', inputSchema: { type: 'object', properties: {} } },
          { name: 'get_donor_profile', description: 'Donor', inputSchema: { type: 'object', properties: {} } },
          { name: 'get_doctor_profile', description: 'Doctor', inputSchema: { type: 'object', properties: {} } },
          { name: 'get_admin_audit_logs', description: 'Admin', inputSchema: { type: 'object', properties: {} } },
        ];
      },
      async getCurrentUserProfile() {
        return null;
      },
      async callTool() {
        return { content: '{}', isError: false };
      },
      async close() {},
    };

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-2.5-flash',
        AGENT_SYNTHETIC_ONLY: 'false',
      });
      const runtime = new AgentRuntime(config, guestMcp, new GeminiLiveProvider(config), new MemoryConversationMemory());
      const emitter = {
        emit() {},
        emitDelta() {},
        emitHitlPending() {},
        emitError() {},
        end() {},
      } as unknown as SseEventEmitter;

      await runtime.run({
        conversationId: 'conv-guest-filter',
        turnId: 'turn-guest',
        userMessage: 'List hospitals',
        emitter,
      });

      const toolNames = capturedBodies[0].tools[0].function_declarations.map((t: any) => t.name);
      assert.deepStrictEqual(toolNames, ['get_approved_hospitals']);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('9. Fail-closed synthetic-only guard blocks Gemini on missing health tool, listTools failure, health error, invalid schema, and allows only explicit synthetic schemas', async () => {
    const origFetch = globalThis.fetch;
    let fetchCalls = 0;

    globalThis.fetch = (async () => {
      fetchCalls++;
      return createSseResponse([
        `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Synthetic OK' }] } }] })}\n\n`,
      ]);
    }) as any;

    const config = loadConfig({
      LLM_PROVIDER: 'gemini',
      LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
      LLM_MODEL: 'gemini-2.5-flash',
      AGENT_SYNTHETIC_ONLY: 'true',
    });

    const runWithMcp = async (mcp: IMcpClient) => {
      const errors: Array<{ code: string; message: string }> = [];
      const runtime = new AgentRuntime(config, mcp, new GeminiLiveProvider(config), new MemoryConversationMemory());
      const emitter = {
        emit() {},
        emitDelta() {},
        emitHitlPending() {},
        emitError(code: string, message: string) {
          errors.push({ code, message });
        },
        end() {},
      } as unknown as SseEventEmitter;

      await runtime.run({
        conversationId: `conv-failclosed-${Math.random()}`,
        turnId: 'turn-fc',
        userMessage: 'Hello',
        emitter,
      });
      return errors;
    };

    try {
      // A. Missing get_system_health tool in catalog
      const errMissingTool = await runWithMcp({
        async listTools() {
          return [{ name: 'get_approved_hospitals', description: 'Public', inputSchema: { type: 'object', properties: {} } }];
        },
        async getCurrentUserProfile() {
          return { roles: [] };
        },
        async callTool() {
          return { content: '{}', isError: false };
        },
        async close() {},
      });
      assert.strictEqual(errMissingTool.length, 1);
      assert.strictEqual(fetchCalls, 0);

      // B. listTools() failure / exception
      const errDiscoveryThrow = await runWithMcp({
        async listTools() {
          throw new Error('MCP offline');
        },
        async getCurrentUserProfile() {
          return { roles: [] };
        },
        async callTool() {
          return { content: '{}', isError: false };
        },
        async close() {},
      });
      assert.strictEqual(errDiscoveryThrow.length, 1);
      assert.strictEqual(fetchCalls, 0);

      // C. Empty / malformed catalog
      const errEmptyCatalog = await runWithMcp({
        async listTools() {
          return [];
        },
        async getCurrentUserProfile() {
          return { roles: [] };
        },
        async callTool() {
          return { content: '{}', isError: false };
        },
        async close() {},
      });
      assert.strictEqual(errEmptyCatalog.length, 1);
      assert.strictEqual(fetchCalls, 0);

      // D. Health tool execution failure / isError / invalid JSON
      for (const mode of ['throw', 'isError', 'badJson']) {
        const errs = await runWithMcp({
          async listTools() {
            return [{ name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } }];
          },
          async getCurrentUserProfile() {
            return { roles: [] };
          },
          async callTool() {
            if (mode === 'throw') throw new Error('timeout');
            if (mode === 'isError') return { content: 'error', isError: true };
            return { content: 'not-json', isError: false };
          },
          async close() {},
        });
        assert.strictEqual(errs.length, 1, `Expected block for health mode ${mode}`);
        assert.strictEqual(fetchCalls, 0);
      }

      // E. Unexpected databaseSchema even when syntheticIsolation === true, plus null/undefined/haemalink
      const blockedPayloads = [
        { status: 'UP', databaseSchema: 'haemalink', syntheticIsolation: false },
        { status: 'UP', databaseSchema: 'haemalink', syntheticIsolation: true },
        { status: 'UP', databaseSchema: 'haemalink_prod', syntheticIsolation: true },
        { status: 'UP', databaseSchema: 'unknown', syntheticIsolation: true },
        { status: 'UP', databaseSchema: null, syntheticIsolation: true },
        { status: 'UP', syntheticIsolation: true },
        { status: 'UP', databaseSchema: 'haemalink_empty_test', syntheticIsolation: false },
      ];
      for (const payload of blockedPayloads) {
        const errs = await runWithMcp({
          async listTools() {
            return [{ name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } }];
          },
          async getCurrentUserProfile() {
            return { roles: [] };
          },
          async callTool() {
            return { content: JSON.stringify(payload), isError: false };
          },
          async close() {},
        });
        assert.strictEqual(errs.length, 1, `Expected block for payload ${JSON.stringify(payload)}`);
        assert.strictEqual(fetchCalls, 0);
      }

      // F. Both explicitly allowed synthetic schemas succeed
      for (const allowedSchema of ['haemalink_empty_test', 'haemalink_synthetic_test']) {
        const errs = await runWithMcp({
          async listTools() {
            return [{ name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } }];
          },
          async getCurrentUserProfile() {
            return { roles: [] };
          },
          async callTool() {
            return {
              content: JSON.stringify({ status: 'UP', databaseSchema: allowedSchema, syntheticIsolation: true }),
              isError: false,
            };
          },
          async close() {},
        });
        assert.strictEqual(errs.length, 0, `Expected success for allowed schema ${allowedSchema}`);
      }
      assert.strictEqual(fetchCalls, 2);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('10. ToolPolicy strips case-insensitive PII key variations and scrubs get_hospital_activity strictly', () => {
    const caseVariedPayload = JSON.stringify({
      donorReferenceId: 'DNR-CASE-1',
      bloodGroup: 'AB+',
      EMAIL: 'upper@synthetic.invalid',
      Phone_Number: 'custom-phone-val',
      PatientName: 'Upper Patient',
      Medical_Notes: 'Private note',
      API_KEY: 'custom-api-key',
      safeField: 'allowed-value',
    });
    const scrubbedGeneric = ToolPolicy.sanitizeToolResult(caseVariedPayload, 8000, 'custom_unlisted_tool');
    assert.ok(scrubbedGeneric.includes('DNR-CASE-1') && scrubbedGeneric.includes('allowed-value'));
    for (const forbidden of ['upper@synthetic.invalid', 'custom-phone-val', 'Upper Patient', 'Private note', 'custom-api-key']) {
      assert.ok(!scrubbedGeneric.includes(forbidden), `Case variation leaked: ${forbidden}`);
    }

    const hospitalActivityPayload = JSON.stringify({
      total: 1,
      activity: [
        {
          action: 'INVENTORY_ADJUSTED',
          targetType: 'BLOOD_INVENTORY',
          targetId: 'BATCH-SYN-1',
          createdAt: '2026-12-11T10:00:00Z',
          operatorName: 'Dr. Secret Operator',
          actorUserId: 99,
          details: 'Adjusted for patient Rohan Mehta (+91 98765 43210)',
          email: 'staff@hospital.org',
        },
      ],
    });
    const scrubbedActivity = ToolPolicy.sanitizeToolResult(hospitalActivityPayload, 8000, 'get_hospital_activity');
    assert.ok(scrubbedActivity.includes('INVENTORY_ADJUSTED'));
    assert.ok(scrubbedActivity.includes('BATCH-SYN-1'));
    for (const forbidden of ['Dr. Secret Operator', 'Rohan Mehta', '98765 43210', 'staff@hospital.org', 'actorUserId']) {
      assert.ok(!scrubbedActivity.includes(forbidden), `Hospital activity leaked: ${forbidden}`);
    }

    const synthCfg = loadConfig({
      LLM_PROVIDER: 'gemini',
      AGENT_REDIS_KEY_PREFIX: 'agent:synth:memory',
      AGENT_SYNTHETIC_ONLY: 'true',
    });
    assert.strictEqual(synthCfg.redisKeyPrefix, 'agent:synth:memory:');
    assert.strictEqual(synthCfg.syntheticOnlyMode, true);
  });

  it('11. Omits parameters for zero-argument tools, preserves non-empty schemas, respects model-aware thinkingConfig, and redacts structured 400 error details', async () => {
    const origFetch = globalThis.fetch;
    const capturedBodies: any[] = [];
    let mode: 'ok' | 'bad400' = 'ok';

    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBodies.push(JSON.parse(init.body));
      if (mode === 'bad400') {
        return new Response(
          JSON.stringify({
            error: {
              code: 400,
              message: 'Request contains an invalid argument.',
              details: [
                {
                  '@type': 'type.googleapis.com/google.rpc.BadRequest',
                  fieldViolations: [
                    {
                      field: 'tools[0].function_declarations[0].parameters.properties',
                      description: 'should be non-empty for OBJECT type; contact +91 98765 43210 key AIzaSySecretKey1234567890abcdef',
                    },
                  ],
                },
              ],
            },
          }),
          { status: 400 }
        );
      }
      return createSseResponse([
        `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] })}\n\n`,
      ]);
    }) as any;

    const sampleTools: McpToolDefinition[] = [
      { name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } },
      {
        name: 'check_blood_compatibility',
        description: 'Check compatibility',
        inputSchema: {
          type: 'object',
          properties: {
            bloodGroup: { type: 'string', enum: ['O-', 'O+', 'A+'] },
          },
          required: ['bloodGroup'],
        },
      },
    ];

    try {
      // A. Gemini 3.5 Flash-Lite: omits thinkingBudget even if GEMINI_THINKING_BUDGET=0, omits parameters on empty tool, keeps non-empty tool schema
      const cfgGemini3 = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-3.5-flash-lite',
        GEMINI_THINKING_BUDGET: '0',
      });
      const provider3 = new GeminiLiveProvider(cfgGemini3);
      for await (const _ of provider3.streamCompletion({
        messages: [{ role: 'user', content: 'Hello' }],
        tools: sampleTools,
      })) {}

      assert.strictEqual(capturedBodies[0].generationConfig.thinkingConfig, undefined, 'Gemini 3.x must not receive thinkingBudget');
      const decls = capturedBodies[0].tools[0].function_declarations;
      assert.strictEqual('parameters' in decls[0], false, 'Parameterless tool must omit parameters');
      assert.strictEqual(decls[1].parameters.type, 'object');
      assert.ok(decls[1].parameters.properties.bloodGroup, 'Non-empty tool schema preserved');

      // B. Gemini 2.5 Flash retains thinkingBudget when configured
      const cfgGemini25 = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-2.5-flash',
        GEMINI_THINKING_BUDGET: '0',
      });
      const provider25 = new GeminiLiveProvider(cfgGemini25);
      for await (const _ of provider25.streamCompletion({
        messages: [{ role: 'user', content: 'Hello' }],
      })) {}
      assert.deepStrictEqual(capturedBodies[1].generationConfig.thinkingConfig, { thinkingBudget: 0 });

      // C. Missing thinking configuration omits thinkingConfig
      const cfgNoThinking = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-2.5-flash',
      });
      const providerNoThink = new GeminiLiveProvider(cfgNoThinking);
      for await (const _ of providerNoThink.streamCompletion({
        messages: [{ role: 'user', content: 'Hello' }],
      })) {}
      assert.strictEqual(capturedBodies[2].generationConfig.thinkingConfig, undefined);

      // D. Structured 400 error extracts fieldViolation path while redacting API keys & phone numbers
      mode = 'bad400';
      await assert.rejects(
        async () => {
          for await (const _ of provider3.streamCompletion({
            messages: [{ role: 'user', content: 'Hello' }],
          })) {}
        },
        (err: any) =>
          err.code === 'LLM_PROVIDER_ERROR' &&
          err.message.includes('tools[0].function_declarations[0].parameters.properties') &&
          !err.message.includes('AIzaSySecretKey') &&
          !err.message.includes('98765 43210')
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('12. AgentRuntime filters MCP tool schemas strictly for ROLE_DOCTOR, ROLE_HOSPITAL, and ROLE_ADMIN before Gemini', async () => {
    const origFetch = globalThis.fetch;
    let lastDeclaredTools: string[] = [];

    globalThis.fetch = (async (_url: any, init: any) => {
      const body = JSON.parse(init.body);
      lastDeclaredTools = (body.tools?.[0]?.function_declarations || []).map((t: any) => t.name);
      return createSseResponse([
        `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Authorized response.' }] } }] })}\n\n`,
      ]);
    }) as any;

    const fullCatalog: McpToolDefinition[] = [
      { name: 'get_approved_hospitals', description: 'Public', inputSchema: { type: 'object', properties: {} } },
      { name: 'get_current_user_profile', description: 'Common', inputSchema: { type: 'object', properties: {} } },
      { name: 'get_donor_profile', description: 'Donor', inputSchema: { type: 'object', properties: {} } },
      { name: 'get_doctor_profile', description: 'Doctor', inputSchema: { type: 'object', properties: {} } },
      { name: 'get_doctor_verification_queue', description: 'Doctor queue', inputSchema: { type: 'object', properties: {} } },
      { name: 'get_hospital_profile', description: 'Hospital', inputSchema: { type: 'object', properties: {} } },
      { name: 'request_create_inventory_batch', description: 'Hospital HITL', inputSchema: { type: 'object', properties: {} } },
      { name: 'get_admin_dashboard_stats', description: 'Admin stats', inputSchema: { type: 'object', properties: {} } },
      { name: 'request_admin_reveal_donor_contact', description: 'Admin HITL', inputSchema: { type: 'object', properties: {} } },
    ];

    const roleCases: Array<{ role: string; expected: string[]; forbidden: string[] }> = [
      {
        role: 'ROLE_DOCTOR',
        expected: ['get_approved_hospitals', 'get_current_user_profile', 'get_doctor_profile', 'get_doctor_verification_queue'],
        forbidden: ['get_donor_profile', 'get_hospital_profile', 'request_create_inventory_batch', 'get_admin_dashboard_stats', 'request_admin_reveal_donor_contact'],
      },
      {
        role: 'ROLE_HOSPITAL',
        expected: ['get_approved_hospitals', 'get_current_user_profile', 'get_hospital_profile', 'request_create_inventory_batch'],
        forbidden: ['get_donor_profile', 'get_doctor_profile', 'get_doctor_verification_queue', 'get_admin_dashboard_stats', 'request_admin_reveal_donor_contact'],
      },
      {
        role: 'ROLE_ADMIN',
        expected: ['get_approved_hospitals', 'get_current_user_profile', 'get_admin_dashboard_stats', 'request_admin_reveal_donor_contact'],
        forbidden: ['get_donor_profile', 'get_doctor_profile', 'get_doctor_verification_queue', 'get_hospital_profile', 'request_create_inventory_batch'],
      },
    ];

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-3.5-flash-lite',
        AGENT_SYNTHETIC_ONLY: 'false',
      });

      for (const rc of roleCases) {
        lastDeclaredTools = [];
        const mcp: IMcpClient = {
          async listTools() {
            return fullCatalog;
          },
          async getCurrentUserProfile(): Promise<UserProfileContext> {
            return { userId: 77, username: 'synth_role_user', roles: [rc.role] };
          },
          async callTool() {
            return { content: '{}', isError: false };
          },
          async close() {},
        };

        const runtime = new AgentRuntime(config, mcp, new GeminiLiveProvider(config), new MemoryConversationMemory());
        const emitter = {
          emit() {},
          emitDelta() {},
          emitHitlPending() {},
          emitError() {},
          end() {},
        } as unknown as SseEventEmitter;

        await runtime.run({
          conversationId: `conv-${rc.role}`,
          turnId: `turn-${rc.role}`,
          userMessage: 'What can I do?',
          emitter,
        });

        assert.deepStrictEqual(lastDeclaredTools, rc.expected, `${rc.role} tool declarations mismatch`);
        for (const f of rc.forbidden) {
          assert.ok(!lastDeclaredTools.includes(f), `${rc.role} must not expose ${f} to Gemini`);
        }
      }
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('13. Synthetic health-check timeout blocks Gemini execution fail-closed', async () => {
    const origFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return createSseResponse([]);
    }) as any;

    try {
      const config = loadConfig({
        LLM_PROVIDER: 'gemini',
        LLM_API_KEY: 'AIzaSyntheticUnitTestKeyOnlyDoNotUse1234',
        LLM_MODEL: 'gemini-3.5-flash-lite',
        AGENT_SYNTHETIC_ONLY: 'true',
        AGENT_REQUEST_TIMEOUT_MS: '60',
      });

      // A. Health tool rejects with timeout error
      const timeoutErrMcp: IMcpClient = {
        async listTools() {
          return [{ name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } }];
        },
        async getCurrentUserProfile() {
          return { roles: [] };
        },
        async callTool() {
          throw new Error('MCP request timed out after 5000ms');
        },
        async close() {},
      };

      const errorsA: Array<{ code: string; message: string }> = [];
      const runtimeA = new AgentRuntime(config, timeoutErrMcp, new GeminiLiveProvider(config), new MemoryConversationMemory());
      await runtimeA.run({
        conversationId: 'conv-health-timeout-a',
        turnId: 'turn-ht-a',
        userMessage: 'Hello',
        emitter: {
          emit() {},
          emitDelta() {},
          emitHitlPending() {},
          emitError(code: string, message: string) {
            errorsA.push({ code, message });
          },
          end() {},
        } as unknown as SseEventEmitter,
      });
      assert.strictEqual(errorsA.length, 1);
      assert.strictEqual(fetchCalls, 0);

      // B. Health tool hangs past AGENT_REQUEST_TIMEOUT_MS
      const hangingMcp: IMcpClient = {
        async listTools() {
          return [{ name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } }];
        },
        async getCurrentUserProfile() {
          return { roles: [] };
        },
        async callTool() {
          return new Promise<McpToolResult>((resolve) => {
            setTimeout(() => resolve({ content: '{"status":"UP"}', isError: false }), 150);
          });
        },
        async close() {},
      };

      const errorsB: Array<{ code: string; message: string }> = [];
      const runtimeB = new AgentRuntime(config, hangingMcp, new GeminiLiveProvider(config), new MemoryConversationMemory());
      await runtimeB.run({
        conversationId: 'conv-health-timeout-b',
        turnId: 'turn-ht-b',
        userMessage: 'Hello',
        emitter: {
          emit() {},
          emitDelta() {},
          emitHitlPending() {},
          emitError(code: string, message: string) {
            errorsB.push({ code, message });
          },
          end() {},
        } as unknown as SseEventEmitter,
      });
      assert.ok(errorsB.some((e) => e.code === 'REQUEST_TIMEOUT'));
      assert.strictEqual(fetchCalls, 0);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('14. RedisConversationMemory persists, isolates conversations, and enforces 10-turn limit on real Redis DB 1 with agent:synth:memory: prefix', async () => {
    const { RedisConversationMemory } = await import('../src/memory/conversationMemory.js');
    const memory = new RedisConversationMemory('redis://127.0.0.1:6379/1', 10, 120, {
      keyPrefix: 'agent:synth:memory:',
    });
    const convA = `test-synth-a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const convB = `test-synth-b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    try {
      const connected = await memory.verifyConnection();
      assert.strictEqual(connected, true, 'Must connect to live Redis DB 1');

      for (let i = 1; i <= 12; i++) {
        await memory.appendTurn(convA, `Turn ${i} user`, `Turn ${i} assistant`);
      }
      await memory.appendTurn(convB, 'Isolated B user', 'Isolated B assistant');

      const historyA = await memory.getHistory(convA);
      const historyB = await memory.getHistory(convB);

      assert.strictEqual(historyA.length, 20, '10-turn limit keeps 20 messages');
      assert.strictEqual(historyA[0].content, 'Turn 3 user', 'Oldest turns 1 and 2 pruned');
      assert.strictEqual(historyA[19].content, 'Turn 12 assistant');

      assert.strictEqual(historyB.length, 2);
      assert.strictEqual(historyB[0].content, 'Isolated B user');
    } finally {
      await memory.clear(convA);
      await memory.clear(convB);
      await memory.close();
    }
  });
});
