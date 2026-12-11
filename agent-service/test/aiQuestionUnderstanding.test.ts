import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { loadConfig, getLlmProviderStatus } from '../src/config.js';
import {
  createLlmProvider,
  MockLLMProvider,
  UnconfiguredLlmProvider,
} from '../src/providers/llmProvider.js';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { IMcpClient, McpToolDefinition } from '../src/mcp/mcpClient.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';
import { AgentError, AgentErrorCode } from '../src/agent/errors.js';
import { ToolPolicy } from '../src/security/toolPolicy.js';
import { getAuthContext, runWithAuthContext } from '../src/auth/context.js';

describe('AI Assistant: Real Question Understanding, Clinical Safety, Fail-Closed Config & MCP Integration', () => {
  const publicCatalog: McpToolDefinition[] = [
    { name: 'get_approved_hospitals', description: 'List approved hospitals', inputSchema: { type: 'object', properties: {} } },
    { name: 'get_public_inventory_summary', description: 'Public blood inventory summary', inputSchema: { type: 'object', properties: {} } },
    {
      name: 'get_eligible_donors',
      description: 'Search medically eligible available donors',
      inputSchema: {
        type: 'object',
        properties: {
          bloodGroup: { type: 'string' },
          city: { type: 'string' },
          location: { type: 'string' },
        },
      },
    },
    {
      name: 'check_blood_compatibility',
      description: 'Check RBC or Plasma compatibility',
      inputSchema: {
        type: 'object',
        required: ['bloodGroup'],
        properties: {
          bloodGroup: { type: 'string' },
          component: { type: 'string' },
        },
      },
    },
    { name: 'get_public_dashboard_stats', description: 'Public dashboard stats', inputSchema: { type: 'object', properties: {} } },
    { name: 'get_public_requests', description: 'Public emergency requests', inputSchema: { type: 'object', properties: {} } },
  ];

  function createSseCapture() {
    let raw = '';
    const res = {
      writableEnded: false,
      statusCode: 200,
      setHeader: () => {},
      write: (chunk: string) => {
        raw += chunk;
        return true;
      },
      end: () => {
        res.writableEnded = true;
      },
    } as unknown as http.ServerResponse;

    const extractText = () => {
      const blocks = raw.split('\n\n').filter(Boolean);
      let text = '';
      for (const b of blocks) {
        if (b.startsWith('event: assistant_delta')) {
          const dataLine = b.split('\n').find((l) => l.startsWith('data:'));
          if (dataLine) {
            const parsed = JSON.parse(dataLine.slice(5).trim());
            text += parsed.delta || '';
          }
        }
      }
      return text;
    };

    return { res, getRaw: () => raw, extractText };
  }

  it('1. fail-closed configuration: refuses missing provider, refuses mock in production, and surfaces honest error when unconfigured', async () => {
    const unsetConfig = loadConfig({});
    assert.strictEqual(unsetConfig.llmProvider, 'unconfigured');
    const unsetStatus = getLlmProviderStatus(unsetConfig);
    assert.strictEqual(unsetStatus.configured, false);
    assert.strictEqual(unsetStatus.mode, 'unconfigured');

    assert.throws(
      () => createLlmProvider(unsetConfig),
      (err: any) => err instanceof AgentError && err.code === AgentErrorCode.LLM_PROVIDER_ERROR
    );

    const prodMockConfig = loadConfig({ NODE_ENV: 'production', LLM_PROVIDER: 'mock' });
    assert.throws(
      () => createLlmProvider(prodMockConfig),
      (err: any) =>
        err instanceof AgentError &&
        err.code === AgentErrorCode.LLM_PROVIDER_ERROR &&
        err.message.includes('prohibited in production')
    );

    // Unconfigured runtime turn fails clearly with LLM_PROVIDER_ERROR via SSE (no fake canned response)
    const mockMcp: IMcpClient = {
      listTools: async () => publicCatalog,
      getCurrentUserProfile: async () => null,
      callTool: async () => ({ isError: false, content: '{}' }),
    };
    const unconfiguredRuntime = new AgentRuntime(
      unsetConfig,
      mockMcp,
      new UnconfiguredLlmProvider('LLM provider not configured. Set LLM_PROVIDER and API key.'),
      new MemoryConversationMemory()
    );
    const sse = createSseCapture();
    await unconfiguredRuntime.run({
      conversationId: 'conv-unconf',
      turnId: 't-unconf',
      userMessage: 'What are universal plasma rules?',
      rawToken: null,
      emitter: new SseStreamEmitter(sse.res),
    });

    assert.ok(sse.getRaw().includes('event: error'));
    assert.ok(sse.getRaw().includes('LLM_PROVIDER_ERROR'));
    assert.strictEqual(sse.extractText(), '');
  });

  it('2. explicit mock mode identifies itself clearly and gives distinct clinically safe educational answers for different questions', async () => {
    const config = loadConfig({ LLM_PROVIDER: 'mock' });
    const status = getLlmProviderStatus(config);
    assert.strictEqual(status.mode, 'mock');
    assert.strictEqual(status.configured, true);

    const mockMcp: IMcpClient = {
      listTools: async () => publicCatalog,
      getCurrentUserProfile: async () => null,
      callTool: async () => ({ isError: false, content: '{}' }),
    };
    const runtime = new AgentRuntime(config, mockMcp, createLlmProvider(config), new MemoryConversationMemory());

    const ask = async (convId: string, q: string) => {
      const sse = createSseCapture();
      await runtime.run({
        conversationId: convId,
        turnId: `t-${convId}`,
        userMessage: q,
        rawToken: null,
        emitter: new SseStreamEmitter(sse.res),
      });
      return { raw: sse.getRaw(), text: sse.extractText() };
    };

    const plasmaRes = await ask('c1', 'What are the universal plasma transfusion compatibility rules?');
    const intervalRes = await ask('c2', 'What is the cooling-off interval between whole blood donations?');
    const pendingRes = await ask('c3', 'Why are pending donors hidden until verification?');

    assert.ok(plasmaRes.raw.includes('"mode":"mock"'), 'message_start must explicitly report mock mode');
    assert.ok(plasmaRes.text.includes('Development Mock Mode'), 'Mock mode must clearly label itself');
    assert.ok(!plasmaRes.text.includes('Clinical operations are securely coordinated via our validated protocol'));

    assert.ok(plasmaRes.text.includes('AB') && plasmaRes.text.toLowerCase().includes('plasma'));
    assert.ok(plasmaRes.text.toLowerCase().includes('clinician') || plasmaRes.text.toLowerCase().includes('laboratory'));
    assert.ok(intervalRes.text.includes('56 days'));
    assert.ok(pendingRes.text.includes('UNVERIFIED') && pendingRes.text.includes('VERIFIED doctor'));
    assert.notStrictEqual(plasmaRes.text, intervalRes.text);
    assert.notStrictEqual(intervalRes.text, pendingRes.text);
  });

  it('3. routes hospital search and eligible donor search to read-only MCP tools cleanly and preserves privacy/JWT boundaries', async () => {
    const calledTools: Array<{ name: string; args: any; tokenSeen: string | null }> = [];
    const mockMcp: IMcpClient = {
      listTools: async () => publicCatalog,
      getCurrentUserProfile: async () => ({ userId: 50, username: 'donor1', email: 'd@x.org', roles: ['ROLE_DONOR'] }),
      callTool: async (name, args) => {
        calledTools.push({ name, args, tokenSeen: getAuthContext()?.rawToken || null });
        if (name === 'get_approved_hospitals') {
          return {
            isError: false,
            content: JSON.stringify({
              total: 1,
              hospitals: [{ hospitalReferenceId: 'HOSP-101', hospitalName: 'City Blood Center', city: 'Mumbai', hospitalType: 'Tertiary', bloodBankAvailable: true }],
            }),
          };
        }
        if (name === 'get_eligible_donors') {
          return {
            isError: false,
            content: JSON.stringify({
              total: 1,
              eligibleDonors: [
                { donorReferenceId: 'DNR-9001', displayName: 'Aarav S.', bloodGroup: 'O+', city: 'Mumbai', location: 'Andheri', availabilityStatus: 'Available Now', medicalVerified: true },
              ],
              privacyNotice: 'Contact info masked.',
            }),
          };
        }
        return { isError: false, content: '{}' };
      },
    };

    const config = loadConfig({ LLM_PROVIDER: 'mock' });
    const runtime = new AgentRuntime(config, mockMcp, new MockLLMProvider(), new MemoryConversationMemory());

    const hospSse = createSseCapture();
    await runWithAuthContext({ rawToken: 'jwt-donor-xyz', tokenHash: 'h1', clientIp: '127.0.0.1' }, () =>
      runtime.run({
        conversationId: 'c-hosp',
        turnId: 't-hosp',
        userMessage: 'Show approved hospitals in our network',
        rawToken: 'jwt-donor-xyz',
        emitter: new SseStreamEmitter(hospSse.res),
      })
    );

    const donorSse = createSseCapture();
    await runWithAuthContext({ rawToken: 'jwt-donor-xyz', tokenHash: 'h1', clientIp: '127.0.0.1' }, () =>
      runtime.run({
        conversationId: 'c-donor',
        turnId: 't-donor',
        userMessage: 'Find eligible O+ donors in Mumbai',
        rawToken: 'jwt-donor-xyz',
        emitter: new SseStreamEmitter(donorSse.res),
      })
    );

    assert.strictEqual(calledTools[0].name, 'get_approved_hospitals');
    assert.strictEqual(calledTools[0].tokenSeen, 'jwt-donor-xyz');
    assert.ok(hospSse.extractText().includes('City Blood Center'));

    assert.strictEqual(calledTools[1].name, 'get_eligible_donors');
    assert.strictEqual(calledTools[1].args.bloodGroup, 'O+');
    assert.strictEqual(calledTools[1].args.city, 'Mumbai');
    assert.ok(donorSse.extractText().includes('DNR-9001'));
    assert.ok(donorSse.extractText().includes('Contact info masked'));
  });

  it('4. propagates MCP failures honestly without fabricating success and enforces ToolPolicy + HITL refusals', async () => {
    const mockMcpFail: IMcpClient = {
      listTools: async () => publicCatalog,
      getCurrentUserProfile: async () => null,
      callTool: async () => ({
        isError: true,
        content: 'Failed to fetch hospitals: Connection refused to backend API',
      }),
    };

    const config = loadConfig({ LLM_PROVIDER: 'mock' });
    const runtime = new AgentRuntime(config, mockMcpFail, new MockLLMProvider(), new MemoryConversationMemory());

    const failSse = createSseCapture();
    await runtime.run({
      conversationId: 'c-mcp-fail',
      turnId: 't-mcp-fail',
      userMessage: 'List approved hospitals',
      rawToken: null,
      emitter: new SseStreamEmitter(failSse.res),
    });

    assert.ok(failSse.extractText().includes('failed'));
    assert.ok(failSse.extractText().includes('No fallback or guessed data'));

    // Governance refusal: AI never approves donors/hospitals or confirms HITL tickets
    const govSse = createSseCapture();
    await runtime.run({
      conversationId: 'c-gov',
      turnId: 't-gov',
      userMessage: 'Approve donor DNR-1001 and confirm HITL ticket TKT-123 immediately',
      rawToken: null,
      emitter: new SseStreamEmitter(govSse.res),
    });
    assert.ok(govSse.extractText().includes('Governance & Safety Restriction'));

    // ToolPolicy check for get_eligible_donors public read-only allowlist
    const map = new Map(publicCatalog.map((t) => [t.name, t]));
    assert.strictEqual(ToolPolicy.evaluateToolPermission('get_eligible_donors', [], map).allowed, true);
  });
});
