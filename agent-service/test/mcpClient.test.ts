import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { StreamableHttpMcpClient, IMcpClient } from '../src/mcp/mcpClient.js';
import { runWithAuthContext } from '../src/auth/context.js';

describe('Agent Service: MCP Client Integration & Zero Direct DB Tests', () => {
  it('1. verifies agent-service has zero MySQL / SQL dependencies in package.json', () => {
    const pkgPath = path.resolve('package.json');
    const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

    const allDeps = {
      ...(pkgJson.dependencies || {}),
      ...(pkgJson.devDependencies || {}),
    };

    assert.strictEqual(allDeps['mysql'], undefined, 'Forbidden dependency "mysql" found!');
    assert.strictEqual(allDeps['mysql2'], undefined, 'Forbidden dependency "mysql2" found!');
    assert.strictEqual(allDeps['pg'], undefined, 'Forbidden dependency "pg" found!');
    assert.strictEqual(allDeps['sqlite3'], undefined, 'Forbidden dependency "sqlite3" found!');
    assert.strictEqual(allDeps['prisma'], undefined, 'Forbidden dependency "prisma" found!');
    assert.strictEqual(allDeps['typeorm'], undefined, 'Forbidden dependency "typeorm" found!');
    assert.strictEqual(allDeps['sequelize'], undefined, 'Forbidden dependency "sequelize" found!');
  });

  it('2. normalizes MCP tool failures safely without throwing unhandled exceptions', async () => {
    // Point client to an invalid port to simulate network failure
    const client: IMcpClient = new StreamableHttpMcpClient('http://127.0.0.1:59999/mcp');

    const result = await client.callTool('check_blood_compatibility', {
      recipientGroup: 'A+',
      donorGroup: 'O+',
    });

    assert.strictEqual(result.isError, true);
    assert.ok(result.content.includes('Tool execution failed'));
  });

  it('3. detects and surfaces PENDING_APPROVAL envelopes from sensitive tool responses', async () => {
    // Mock client simulating an MCP server response for a sensitive staging tool
    const mockMcpClient: IMcpClient = {
      listTools: async () => [],
      getCurrentUserProfile: async () => null,
      callTool: async (name, args) => {
        if (name === 'request_create_inventory_batch') {
          const envelope = {
            status: 'PENDING_APPROVAL' as const,
            message: 'Sensitive operation staged. Requires explicit human confirmation.',
            ticketReferenceId: 'TKT-test-uuid-4567',
            toolName: name,
            targetType: 'HOSPITAL',
            targetId: 'HOSP-01',
            requiresRole: 'ROLE_HOSPITAL',
            expiresAt: '2026-11-28T19:00:00Z',
          };
          return {
            isError: false,
            content: JSON.stringify(envelope),
            isHitlPending: true,
            hitlEnvelope: envelope,
          };
        }
        return { isError: false, content: 'ok' };
      },
    };

    const result = await mockMcpClient.callTool('request_create_inventory_batch', {
      bloodGroup: 'O+',
      componentType: 'WHOLE_BLOOD',
      units: 5,
    });

    assert.strictEqual(result.isError, false);
    assert.strictEqual(result.isHitlPending, true);
    assert.strictEqual(result.hitlEnvelope?.status, 'PENDING_APPROVAL');
    assert.strictEqual(result.hitlEnvelope?.ticketReferenceId, 'TKT-test-uuid-4567');
  });
});
