import { describe, it } from 'node:test';
import assert from 'node:assert';
import { ToolPolicy } from '../src/security/toolPolicy.js';
import { McpToolDefinition } from '../src/mcp/mcpClient.js';
import { AgentErrorCode, AgentError } from '../src/agent/errors.js';

describe('Phase 6.3: Tool Policy & Argument Validation Tests', () => {
  const dummyDefinitions = new Map<string, McpToolDefinition>([
    [
      'get_public_inventory_summary',
      {
        name: 'get_public_inventory_summary',
        description: 'Public blood availability',
        inputSchema: { type: 'object', properties: {} },
      },
    ],
    [
      'get_hospital_inventory',
      {
        name: 'get_hospital_inventory',
        description: 'Hospital inventory batches',
        inputSchema: {
          type: 'object',
          required: ['bloodGroup'],
          properties: {
            bloodGroup: { type: 'string', enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
            limit: { type: 'number' },
          },
        },
      },
    ],
  ]);

  it('1. rejects unknown tool names not registered in the MCP catalog', () => {
    const res = ToolPolicy.evaluateToolPermission('malicious_arbitrary_shell_exec', ['ROLE_ADMIN'], dummyDefinitions);
    assert.strictEqual(res.allowed, false);
    assert.strictEqual(res.errorCode, AgentErrorCode.TOOL_NOT_ALLOWED);
    assert.ok(res.reason?.includes('not registered'));
  });

  it('2. allows public tools to anonymous guest callers', () => {
    const res = ToolPolicy.evaluateToolPermission('get_public_inventory_summary', [], dummyDefinitions);
    assert.strictEqual(res.allowed, true);
  });

  it('3. rejects authenticated hospital tools when requested by unauthenticated guests', () => {
    const res = ToolPolicy.evaluateToolPermission('get_hospital_inventory', [], dummyDefinitions);
    assert.strictEqual(res.allowed, false);
    assert.strictEqual(res.errorCode, AgentErrorCode.TOOL_NOT_ALLOWED);
  });

  it('4. permits hospital tools when requested by authenticated hospital staff', () => {
    const res = ToolPolicy.evaluateToolPermission('get_hospital_inventory', ['ROLE_HOSPITAL'], dummyDefinitions);
    assert.strictEqual(res.allowed, true);
  });

  it('5. validates arguments against schema: throws on missing required field', () => {
    const def = dummyDefinitions.get('get_hospital_inventory')!;
    assert.throws(
      () => {
        ToolPolicy.validateArguments('get_hospital_inventory', {}, def);
      },
      (err: any) => {
        return (
          err instanceof AgentError &&
          err.code === AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED &&
          err.message.includes('Missing required parameter "bloodGroup"')
        );
      }
    );
  });

  it('6. validates arguments against schema: throws on invalid type or enum value', () => {
    const def = dummyDefinitions.get('get_hospital_inventory')!;

    // Invalid enum value
    assert.throws(
      () => {
        ToolPolicy.validateArguments('get_hospital_inventory', { bloodGroup: 'INVALID_GROUP' }, def);
      },
      (err: any) => {
        return (
          err instanceof AgentError &&
          err.code === AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED &&
          err.message.includes('invalid value "INVALID_GROUP"')
        );
      }
    );

    // Invalid type for number parameter
    assert.throws(
      () => {
        ToolPolicy.validateArguments('get_hospital_inventory', { bloodGroup: 'A+', limit: 'not-a-number' as any }, def);
      },
      (err: any) => {
        return (
          err instanceof AgentError &&
          err.code === AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED &&
          err.message.includes('must be a number')
        );
      }
    );
  });
});
