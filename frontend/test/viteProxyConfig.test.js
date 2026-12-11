import { describe, it } from 'node:test';
import assert from 'node:assert';
import { resolveProxyTargets } from '../vite.config.js';

describe('Frontend: Vite Proxy Target Configuration', () => {
  it('1. preserves default proxy targets for normal local development', () => {
    const targets = resolveProxyTargets({});
    assert.strictEqual(targets.agentTarget, 'http://127.0.0.1:8082');
    assert.strictEqual(targets.apiTarget, 'http://localhost:8085');
  });

  it('2. allows overriding proxy targets via VITE_AGENT_PROXY_TARGET and VITE_API_PROXY_TARGET', () => {
    const targets = resolveProxyTargets({
      VITE_AGENT_PROXY_TARGET: 'http://127.0.0.1:18082',
      VITE_API_PROXY_TARGET: 'http://127.0.0.1:18085',
    });
    assert.strictEqual(targets.agentTarget, 'http://127.0.0.1:18082');
    assert.strictEqual(targets.apiTarget, 'http://127.0.0.1:18085');
  });
});
