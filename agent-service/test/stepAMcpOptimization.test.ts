import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { StreamableHttpMcpClient, McpTransportClientLike } from '../src/mcp/mcpClient.js';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';
import { MockLLMProvider } from '../src/providers/llmProvider.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';
import { runWithAuthContext } from '../src/auth/context.js';

describe('Preparatory Step A: MCP Tool Caching, Session Reuse & Isolation Tests', () => {
  it('1. caches MCP tool discovery for 5 minutes and avoids repeated listTools() calls across turns', async () => {
    let connectCount = 0;
    let listToolsCount = 0;
    let closeCount = 0;

    const client = new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', {
      toolsCacheTtlMs: 5 * 60 * 1000,
      clientFactory: (): McpTransportClientLike => ({
        connect: async () => {
          connectCount++;
        },
        listTools: async () => {
          listToolsCount++;
          return {
            tools: [
              {
                name: 'get_approved_hospitals',
                description: 'List approved hospitals',
                inputSchema: { type: 'object', properties: {} },
              },
            ],
          };
        },
        callTool: async () => ({ content: [{ type: 'text', text: '{}' }] }),
        close: async () => {
          closeCount++;
        },
      }),
    });

    const config = loadConfig();
    const memory = new MemoryConversationMemory();

    // Execute 4 consecutive guest turns with direct text answers
    for (let i = 1; i <= 4; i++) {
      const provider = new MockLLMProvider([`Answer ${i}`]);
      const runtime = new AgentRuntime(config, client, provider, memory);
      const mockRes = { writableEnded: false, write: () => true, end: () => {} } as unknown as http.ServerResponse;

      await runtime.run({
        conversationId: `conv-cache-${i}`,
        turnId: `turn-${i}`,
        userMessage: 'Hello',
        rawToken: null,
        emitter: new SseStreamEmitter(mockRes),
      });
    }

    assert.strictEqual(listToolsCount, 1, 'listTools() should execute once across all 4 turns within 5m TTL');
    assert.strictEqual(connectCount, 1, 'MCP transport should connect once only for initial cold discovery');
    assert.strictEqual(closeCount, 1, 'Initial cold session must close in finally');
  });

  it('2. refreshes tool cache after TTL expires and never caches failed listTools() responses', async () => {
    let listAttempt = 0;
    let shouldFail = true;

    const client = new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', {
      toolsCacheTtlMs: 30,
      clientFactory: (): McpTransportClientLike => ({
        connect: async () => {},
        listTools: async () => {
          listAttempt++;
          if (shouldFail) {
            throw new Error('Temporary MCP 503');
          }
          return {
            tools: [{ name: 'get_system_health', description: 'Health', inputSchema: { type: 'object', properties: {} } }],
          };
        },
        callTool: async () => ({ content: [] }),
        close: async () => {},
      }),
    });

    await assert.rejects(() => client.listTools(), /Temporary MCP 503/);
    shouldFail = false;

    const first = await client.listTools();
    assert.strictEqual(first.length, 1);
    const second = await client.listTools();
    assert.strictEqual(second.length, 1);
    assert.strictEqual(listAttempt, 2, 'Second call should hit cache without refetching');

    await new Promise((r) => setTimeout(r, 45));
    await client.listTools();
    assert.strictEqual(listAttempt, 3, 'Should refresh once TTL expires');
  });

  it('3. reuses one turn-scoped MCP session across profile + multiple tools and closes cleanly in finally', async () => {
    let connectCount = 0;
    let closeCount = 0;
    let profileCalls = 0;
    const callHeaders: Array<string | undefined> = [];

    const client = new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', {
      toolsCacheTtlMs: 5 * 60 * 1000,
      clientFactory: (_url, headers): McpTransportClientLike => ({
        connect: async () => {
          connectCount++;
        },
        listTools: async () => ({
          tools: [
            { name: 'get_hospital_profile', description: 'Profile', inputSchema: { type: 'object', properties: {} } },
            { name: 'get_hospital_inventory_summary', description: 'Summary', inputSchema: { type: 'object', properties: {} } },
          ],
        }),
        callTool: async ({ name }) => {
          callHeaders.push(headers['Authorization']);
          if (name === 'get_current_user_profile') {
            profileCalls++;
            return {
              content: [{
                type: 'text',
                text: JSON.stringify({ id: 55, username: 'hosp_ops', email: 'ops@hosp.org', roles: ['ROLE_HOSPITAL'] }),
              }],
            };
          }
          return { content: [{ type: 'text', text: JSON.stringify({ tool: name, ok: true }) }] };
        },
        close: async () => {
          closeCount++;
        },
      }),
    });

    const config = loadConfig();
    const provider = new MockLLMProvider();
    provider.setMockSteps([
      {
        toolCalls: [
          { id: 'c1', name: 'get_hospital_profile', arguments: {} },
          { id: 'c2', name: 'get_hospital_inventory_summary', arguments: {} },
        ],
      },
      { text: 'Hospital profile and inventory retrieved.' },
    ]);

    const runtime = new AgentRuntime(config, client, provider, new MemoryConversationMemory());
    const mockRes = { writableEnded: false, write: () => true, end: () => {} } as unknown as http.ServerResponse;

    await runWithAuthContext({ rawToken: 'jwt-hospital-55', tokenHash: 'hash-55', clientIp: '127.0.0.1' }, () =>
      runtime.run({
        conversationId: 'conv-reuse-1',
        turnId: 'turn-reuse-1',
        userMessage: 'Check my hospital profile and inventory',
        rawToken: 'jwt-hospital-55',
        emitter: new SseStreamEmitter(mockRes),
      })
    );

    assert.strictEqual(connectCount, 1, 'Expected single MCP session connect for profile + listTools + 2 tools');
    assert.strictEqual(closeCount, 1, 'Expected single MCP session close in finally');
    assert.strictEqual(profileCalls, 1);
    assert.strictEqual(callHeaders.length, 3); // profile + 2 tools
    assert.ok(callHeaders.every((h) => h === 'Bearer jwt-hospital-55'));

    // Next turn MUST NOT cache user profile across requests
    const provider2 = new MockLLMProvider(['Done']);
    const runtime2 = new AgentRuntime(config, client, provider2, new MemoryConversationMemory());
    await runWithAuthContext({ rawToken: 'jwt-hospital-55', tokenHash: 'hash-55', clientIp: '127.0.0.1' }, () =>
      runtime2.run({
        conversationId: 'conv-reuse-2',
        turnId: 'turn-reuse-2',
        userMessage: 'Hi again',
        rawToken: 'jwt-hospital-55',
        emitter: new SseStreamEmitter(mockRes),
      })
    );

    assert.strictEqual(profileCalls, 2, 'User profile must be introspected fresh per turn, never cached');
    assert.strictEqual(closeCount, 2, 'Every turn session must close in finally');
  });

  it('4. closes MCP session cleanly in finally even when an exception occurs mid-turn', async () => {
    let connectCount = 0;
    let closeCount = 0;

    const client = new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', {
      clientFactory: (): McpTransportClientLike => ({
        connect: async () => {
          connectCount++;
        },
        listTools: async () => ({ tools: [] }),
        callTool: async () => ({ content: [{ type: 'text', text: JSON.stringify({ id: 1, roles: ['ROLE_DONOR'] }) }] }),
        close: async () => {
          closeCount++;
        },
      }),
    });

    await assert.rejects(
      () =>
        runWithAuthContext({ rawToken: 'jwt-err-test', tokenHash: 'hash-err', clientIp: '127.0.0.1' }, () =>
          client.withSession(async (scoped) => {
            await scoped.getCurrentUserProfile();
            throw new Error('Simulated mid-turn runtime failure');
          })
        ),
      /Simulated mid-turn runtime failure/
    );

    assert.strictEqual(connectCount, 1);
    assert.strictEqual(closeCount, 1);
  });

  it('5. strictly isolates concurrent users with different JWTs across separate MCP sessions', async () => {
    const handles: Array<{ id: number; authHeader: string | undefined; observedCalls: string[] }> = [];
    let handleCounter = 0;

    const client = new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', {
      toolsCacheTtlMs: 5 * 60 * 1000,
      clientFactory: (_url, headers): McpTransportClientLike => {
        const handle = { id: ++handleCounter, authHeader: headers['Authorization'], observedCalls: [] as string[] };
        handles.push(handle);
        return {
          connect: async () => {
            await new Promise((r) => setTimeout(r, 15));
          },
          listTools: async () => ({
            tools: [
              { name: 'get_donor_profile', description: 'Donor', inputSchema: { type: 'object', properties: {} } },
              { name: 'get_hospital_profile', description: 'Hospital', inputSchema: { type: 'object', properties: {} } },
            ],
          }),
          callTool: async ({ name }) => {
            await new Promise((r) => setTimeout(r, 10));
            handle.observedCalls.push(`${name}@${headers['Authorization']}`);
            if (name === 'get_current_user_profile') {
              const isDonor = headers['Authorization'] === 'Bearer jwt-donor-A';
              return {
                content: [{
                  type: 'text',
                  text: JSON.stringify({
                    id: isDonor ? 101 : 202,
                    username: isDonor ? 'donor_a' : 'hosp_b',
                    email: isDonor ? 'a@d.org' : 'b@h.org',
                    roles: [isDonor ? 'ROLE_DONOR' : 'ROLE_HOSPITAL'],
                  }),
                }],
              };
            }
            return { content: [{ type: 'text', text: JSON.stringify({ ok: true }) }] };
          },
          close: async () => {},
        };
      },
    });

    const config = loadConfig();
    const memory = new MemoryConversationMemory();

    const runDonorTurn = () =>
      runWithAuthContext({ rawToken: 'jwt-donor-A', tokenHash: 'h-A', clientIp: '10.0.0.1' }, async () => {
        const provider = new MockLLMProvider();
        provider.setMockSteps([
          { toolCalls: [{ id: 'cA', name: 'get_donor_profile', arguments: {} }] },
          { text: 'Donor A done' },
        ]);
        const rt = new AgentRuntime(config, client, provider, memory);
        const res = { writableEnded: false, write: () => true, end: () => {} } as unknown as http.ServerResponse;
        await rt.run({
          conversationId: 'conv-conc-A',
          turnId: 'turn-conc-A',
          userMessage: 'My donor profile',
          rawToken: 'jwt-donor-A',
          emitter: new SseStreamEmitter(res),
        });
      });

    const runHospitalTurn = () =>
      runWithAuthContext({ rawToken: 'jwt-hospital-B', tokenHash: 'h-B', clientIp: '10.0.0.2' }, async () => {
        const provider = new MockLLMProvider();
        provider.setMockSteps([
          { toolCalls: [{ id: 'cB', name: 'get_hospital_profile', arguments: {} }] },
          { text: 'Hospital B done' },
        ]);
        const rt = new AgentRuntime(config, client, provider, memory);
        const res = { writableEnded: false, write: () => true, end: () => {} } as unknown as http.ServerResponse;
        await rt.run({
          conversationId: 'conv-conc-B',
          turnId: 'turn-conc-B',
          userMessage: 'My hospital profile',
          rawToken: 'jwt-hospital-B',
          emitter: new SseStreamEmitter(res),
        });
      });

    await Promise.all([runDonorTurn(), runHospitalTurn()]);

    assert.strictEqual(handles.length, 2, 'Concurrent callers must receive two separate MCP handles');
    const donorHandle = handles.find((h) => h.authHeader === 'Bearer jwt-donor-A')!;
    const hospitalHandle = handles.find((h) => h.authHeader === 'Bearer jwt-hospital-B')!;
    assert.ok(donorHandle);
    assert.ok(hospitalHandle);
    assert.ok(donorHandle.observedCalls.includes('get_donor_profile@Bearer jwt-donor-A'));
    assert.ok(donorHandle.observedCalls.every((c) => !c.includes('jwt-hospital-B')));
    assert.ok(hospitalHandle.observedCalls.includes('get_hospital_profile@Bearer jwt-hospital-B'));
    assert.ok(hospitalHandle.observedCalls.every((c) => !c.includes('jwt-donor-A')));
  });

  it('6. derives Host and Origin headers safely for default (8081/8082), custom (18081/18082), and localhost targets while preserving JWT forwarding', async () => {
    const captured: Array<{ mcpUrl: string; headers: Record<string, string> }> = [];

    const makeClient = (mcpUrl: string, opts: { agentHost?: string; agentPort?: number; agentOrigin?: string } = {}) =>
      new StreamableHttpMcpClient(mcpUrl, {
        ...opts,
        clientFactory: (url, headers) => {
          captured.push({ mcpUrl: url, headers });
          return {
            async connect() {},
            async listTools() {
              return { tools: [] };
            },
            async callTool() {
              return { content: [{ type: 'text', text: '{}' }], isError: false };
            },
            async close() {},
          };
        },
      });

    // Default ports 8081 / 8082
    await makeClient('http://127.0.0.1:8081/mcp').listTools();
    assert.strictEqual(captured[0].headers['Host'], '127.0.0.1:8081');
    assert.strictEqual(captured[0].headers['Origin'], 'http://127.0.0.1:8082');

    // Custom isolated ports 18081 / 18082 with JWT forwarding
    await runWithAuthContext({ rawToken: 'jwt-isolated-1', tokenHash: 'h-1', clientIp: '127.0.0.1' }, async () => {
      await makeClient('http://127.0.0.1:18081/mcp', { agentHost: '127.0.0.1', agentPort: 18082 }).listTools();
    });
    assert.strictEqual(captured[1].headers['Host'], '127.0.0.1:18081');
    assert.strictEqual(captured[1].headers['Origin'], 'http://127.0.0.1:18082');
    assert.strictEqual(captured[1].headers['Authorization'], 'Bearer jwt-isolated-1');

    // Localhost + bind-all normalization (0.0.0.0 -> 127.0.0.1)
    await makeClient('http://localhost:18081/mcp', { agentHost: 'localhost', agentPort: 18082 }).listTools();
    assert.strictEqual(captured[2].headers['Host'], 'localhost:18081');
    assert.strictEqual(captured[2].headers['Origin'], 'http://localhost:18082');

    await makeClient('http://127.0.0.1:18081/mcp', { agentHost: '0.0.0.0', agentPort: 18082 }).listTools();
    assert.strictEqual(captured[3].headers['Origin'], 'http://127.0.0.1:18082');
  });

  it('7. rejects invalid MCP URLs, embedded credentials, and malformed or injected Host/Origin configurations', () => {
    const invalidConfigs: Array<() => unknown> = [
      () => new StreamableHttpMcpClient('not-a-valid-url'),
      () => new StreamableHttpMcpClient('ftp://127.0.0.1:8081/mcp'),
      () => new StreamableHttpMcpClient('http://user:pass@127.0.0.1:8081/mcp'),
      () => new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', { agentHost: 'evil.com/path' }),
      () => new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', { agentHost: 'evil.com@127.0.0.1' }),
      () => new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', { agentPort: 0 }),
      () => new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', { agentPort: 70000 }),
      () => new StreamableHttpMcpClient('http://127.0.0.1:8081/mcp', { agentOrigin: 'http://127.0.0.1:8082/extra-path' }),
    ];

    for (const createFn of invalidConfigs) {
      assert.throws(createFn, /Invalid|Unsupported|credentials/);
    }
  });
});
