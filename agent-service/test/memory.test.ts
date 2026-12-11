import { describe, it } from 'node:test';
import assert from 'node:assert';
import net from 'node:net';
import http from 'node:http';
import { MemoryConversationMemory, RedisConversationMemory } from '../src/memory/conversationMemory.js';
import { AgentRuntime } from '../src/agent/agentRuntime.js';
import { loadConfig } from '../src/config.js';
import { IMcpClient } from '../src/mcp/mcpClient.js';
import { MockLLMProvider } from '../src/providers/llmProvider.js';
import { SseStreamEmitter } from '../src/sse/eventModel.js';

describe('Agent Service: Conversation Memory Tests', () => {
  it('1. enforces maximum 10 turns bounded storage (prunes oldest turns beyond 10)', async () => {
    const memory = new MemoryConversationMemory(10, 1800);
    const convId = 'test-bounded-conv';

    // Append 12 turns
    for (let i = 1; i <= 12; i++) {
      await memory.appendTurn(convId, `User message ${i}`, `Assistant response ${i}`);
    }

    const history = await memory.getHistory(convId);
    // 10 turns * 2 messages per turn = 20 messages max
    assert.strictEqual(history.length, 20);

    // Oldest turns 1 and 2 should have been pruned
    assert.ok(!history.some((m) => m.content === 'User message 1'));
    assert.ok(!history.some((m) => m.content === 'User message 2'));

    // Newest turns should be present
    assert.ok(history.some((m) => m.content === 'User message 3'));
    assert.ok(history.some((m) => m.content === 'User message 12'));
  });

  it('2. sanitizes and redacts sensitive PII, JWTs, and passwords before storing in memory', async () => {
    const memory = new MemoryConversationMemory(10, 1800);
    const convId = 'test-pii-conv';

    const rawJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMDgifQ.signature';
    const userMsg = `Contact donor at donor.emergency@haemalink.org or +1-800-555-0199 with bearer Bearer ${rawJwt}`;
    const assistantMsg = `I found donor with password: {"password":"SuperSecretPassword123!"}`;

    await memory.appendTurn(convId, userMsg, assistantMsg);

    const history = await memory.getHistory(convId);
    assert.strictEqual(history.length, 2);

    const storedUser = history[0].content;
    const storedAssistant = history[1].content;

    assert.ok(!storedUser.includes('donor.emergency@haemalink.org'));
    assert.ok(!storedUser.includes('800-555-0199'));
    assert.ok(!storedUser.includes(rawJwt));

    assert.ok(storedUser.includes('[PROTECTED_EMAIL]'));
    assert.ok(storedUser.includes('[PROTECTED_PHONE]'));
    assert.ok(storedUser.includes('[REDACTED_JWT]'));

    assert.ok(!storedAssistant.includes('SuperSecretPassword123!'));
    assert.ok(storedAssistant.includes('[REDACTED]'));
  });

  it('3. respects idle TTL expiration and clears memory', async () => {
    // 1 millisecond TTL for testing immediate expiration
    const memory = new MemoryConversationMemory(10, 0.001);
    const convId = 'test-ttl-conv';

    await memory.appendTurn(convId, 'Expiring query', 'Expiring response');
    await new Promise((r) => setTimeout(r, 10));

    const history = await memory.getHistory(convId);
    assert.strictEqual(history.length, 0);
  });
});

describe('Agent Service: Redis Conversation Memory Lifecycle & Recovery Tests', () => {
  it('1. verifies explicit connect() + ping(), persists sanitized turns, isolates conversations, and closes cleanly', async () => {
    const convA = `stepA-redis-a-${Date.now()}`;
    const convB = `stepA-redis-b-${Date.now()}`;
    const memory = new RedisConversationMemory('redis://127.0.0.1:6379', 10, 1800, {
      maxReconnectAttempts: 2,
      reconnectCooldownMs: 50,
    });

    try {
      const connected = await memory.verifyConnection();
      assert.strictEqual(connected, true, 'Expected real Redis connection on 127.0.0.1:6379');

      // Append 11 turns to convA to verify max 10 turns + PII/JWT redaction
      for (let i = 1; i <= 11; i++) {
        await memory.appendTurn(
          convA,
          `Turn ${i} contact donor@haemalink.org phone +1-800-555-0199`,
          `Answer ${i}`
        );
      }

      const histA = await memory.getHistory(convA);
      assert.strictEqual(histA.length, 20, 'Redis memory must retain at most 10 turns (20 messages)');
      assert.ok(!histA.some((m) => m.content.includes('Turn 1 ')));
      assert.ok(histA.some((m) => m.content.includes('Turn 11 ')));
      assert.ok(histA.every((m) => !m.content.includes('donor@haemalink.org')));
      assert.ok(histA.every((m) => !m.content.includes('800-555-0199')));

      // Verify per-conversation isolation
      const histB = await memory.getHistory(convB);
      assert.strictEqual(histB.length, 0);
    } finally {
      await memory.clear(convA);
      await memory.clear(convB);
      await memory.close();
    }
  });

  it('2. fails safe cleanly when Redis is unavailable and allows chat requests to continue', async () => {
    const memory = new RedisConversationMemory('redis://127.0.0.1:59998', 10, 1800, {
      maxReconnectAttempts: 1,
      reconnectCooldownMs: 5000,
      connectTimeoutMs: 300,
    });

    try {
      const connected = await memory.verifyConnection();
      assert.strictEqual(connected, false);

      // Direct reads and writes fail safe without throwing
      const emptyHistory = await memory.getHistory('unavailable-conv');
      assert.deepStrictEqual(emptyHistory, []);
      await memory.appendTurn('unavailable-conv', 'hello', 'world');

      // Verify AgentRuntime continues executing chat turn safely despite Redis outage
      const config = loadConfig();
      const mockMcp: IMcpClient = {
        listTools: async () => [],
        getCurrentUserProfile: async () => null,
        callTool: async () => ({ isError: false, content: 'ok' }),
      };
      const mockProvider = new MockLLMProvider(['Safe chat response while Redis memory offline.']);
      const runtime = new AgentRuntime(config, mockMcp, mockProvider, memory);

      let sseOutput = '';
      const mockRes = {
        writableEnded: false,
        write: (chunk: string) => {
          sseOutput += chunk;
          return true;
        },
        end: () => {},
      } as unknown as http.ServerResponse;

      await runtime.run({
        conversationId: 'unavailable-conv',
        turnId: 'turn-redis-down',
        userMessage: 'Hello',
        rawToken: null,
        emitter: new SseStreamEmitter(mockRes),
      });

      assert.ok(sseOutput.includes('"Safe "') && sseOutput.includes('"chat "') && sseOutput.includes('"response "'));
      assert.ok(sseOutput.includes('event: message_complete'));
      assert.ok(!sseOutput.includes('event: error'));
    } finally {
      await memory.close();
    }
  });

  it('3. recovers cleanly after transient Redis outage once cooldown elapses', async () => {
    const activeSockets = new Set<net.Socket>();
    let allowForwarding = true;

    const proxy = net.createServer((clientSocket) => {
      if (!allowForwarding) {
        clientSocket.destroy();
        return;
      }
      const upstream = net.createConnection({ host: '127.0.0.1', port: 6379 });
      activeSockets.add(clientSocket);
      activeSockets.add(upstream);
      clientSocket.on('close', () => {
        activeSockets.delete(clientSocket);
        upstream.destroy();
      });
      upstream.on('close', () => {
        activeSockets.delete(upstream);
        clientSocket.destroy();
      });
      clientSocket.on('error', () => {});
      upstream.on('error', () => {});
      clientSocket.pipe(upstream);
      upstream.pipe(clientSocket);
    });

    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', () => resolve()));
    const proxyPort = (proxy.address() as net.AddressInfo).port;
    const convId = `stepA-recovery-${Date.now()}`;

    const memory = new RedisConversationMemory(`redis://127.0.0.1:${proxyPort}`, 10, 1800, {
      maxReconnectAttempts: 1,
      reconnectCooldownMs: 40,
      connectTimeoutMs: 300,
    });

    try {
      assert.strictEqual(await memory.verifyConnection(), true);
      await memory.appendTurn(convId, 'Initial question', 'Initial reply');
      assert.strictEqual((await memory.getHistory(convId)).length, 2);

      // Simulate Redis outage by blocking new connections and dropping active sockets
      allowForwarding = false;
      for (const s of activeSockets) {
        s.destroy();
      }
      await new Promise((r) => setTimeout(r, 250));

      // Outage fails safe without throwing
      assert.deepStrictEqual(await memory.getHistory(convId), []);

      // Restore Redis reachability and wait past bounded reconnectCooldownMs
      allowForwarding = true;
      await new Promise((r) => setTimeout(r, 80));

      await memory.appendTurn(convId, 'Recovered question', 'Recovered reply');
      const recovered = await memory.getHistory(convId);
      assert.strictEqual(recovered.length, 4);
      assert.strictEqual(recovered[2].content, 'Recovered question');
      assert.strictEqual(recovered[3].content, 'Recovered reply');
    } finally {
      try {
        await memory.clear(convId);
      } catch {}
      try {
        await memory.close();
      } catch {}
      for (const s of activeSockets) {
        s.destroy();
      }
      activeSockets.clear();
      await new Promise<void>((resolve) => proxy.close(() => resolve()));
    }
  });
});
