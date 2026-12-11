import { describe, it } from 'node:test';
import assert from 'node:assert';
import { runWithAuthContext, getAuthContext } from '../src/auth/context.js';
import { MemoryConversationMemory } from '../src/memory/conversationMemory.js';

describe('Agent Service: Request & Session Isolation Tests', () => {
  it('1. guarantees concurrent requests cannot leak JWT context or IDs across AsyncLocalStorage', async () => {
    const user1Ctx = {
      rawToken: 'jwt-user-1111',
      tokenHash: 'hash-1111',
      clientIp: '192.168.1.10',
      correlationId: 'corr-1111',
      conversationId: 'conv-1111',
      turnId: 'turn-1111',
      actorUserId: 101,
      actorRole: 'ROLE_DONOR',
    };

    const user2Ctx = {
      rawToken: 'jwt-user-2222',
      tokenHash: 'hash-2222',
      clientIp: '192.168.1.20',
      correlationId: 'corr-2222',
      conversationId: 'conv-2222',
      turnId: 'turn-2222',
      actorUserId: 202,
      actorRole: 'ROLE_HOSPITAL',
    };

    // Run concurrently with randomized sleep
    const task1 = runWithAuthContext(user1Ctx, async () => {
      await new Promise((r) => setTimeout(r, 20));
      const active = getAuthContext();
      assert.strictEqual(active?.rawToken, 'jwt-user-1111');
      assert.strictEqual(active?.conversationId, 'conv-1111');
      assert.strictEqual(active?.actorUserId, 101);
      return active?.actorRole;
    });

    const task2 = runWithAuthContext(user2Ctx, async () => {
      await new Promise((r) => setTimeout(r, 10));
      const active = getAuthContext();
      assert.strictEqual(active?.rawToken, 'jwt-user-2222');
      assert.strictEqual(active?.conversationId, 'conv-2222');
      assert.strictEqual(active?.actorUserId, 202);
      return active?.actorRole;
    });

    const [res1, res2] = await Promise.all([task1, task2]);
    assert.strictEqual(res1, 'ROLE_DONOR');
    assert.strictEqual(res2, 'ROLE_HOSPITAL');
  });

  it('2. guarantees concurrent conversation histories are strictly isolated in memory', async () => {
    const memory = new MemoryConversationMemory(10, 1800);

    await memory.appendTurn('session-alpha', 'Hello from Alpha', 'Hi Alpha, how can I help?');
    await memory.appendTurn('session-beta', 'Hello from Beta', 'Hi Beta, how can I assist?');

    const historyAlpha = await memory.getHistory('session-alpha');
    const historyBeta = await memory.getHistory('session-beta');

    assert.strictEqual(historyAlpha.length, 2);
    assert.strictEqual(historyBeta.length, 2);

    assert.strictEqual(historyAlpha[0].content, 'Hello from Alpha');
    assert.strictEqual(historyBeta[0].content, 'Hello from Beta');

    assert.ok(!historyAlpha.some((m) => m.content.includes('Beta')));
    assert.ok(!historyBeta.some((m) => m.content.includes('Alpha')));
  });
});
