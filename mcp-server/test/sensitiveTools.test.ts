import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BackendApiClient } from '../src/client/backendClient.js';
import { registerSensitiveTools } from '../src/tools/sensitiveTools.js';
import {
  VERIFIED_SENSITIVE_TOOLS,
  SENSITIVE_TOOL_ALIASES,
  ALL_AVAILABLE_TOOLS,
} from '../src/tools/registry.js';

describe('Phase 5.3 Stage 4: MCP Sensitive Tools Staging & HITL Interception Tests', () => {
  it('registers all 14 server-authoritative sensitive staging tools and aliases', () => {
    assert.equal(VERIFIED_SENSITIVE_TOOLS.length, 14);

    // Verify 5 Hospital Portal Tools
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_adjust_hospital_stock'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_create_inventory_batch'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_update_inventory_status'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_discard_inventory_batch'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_update_hospital_request_status'));

    // Verify 9 Admin Governance Tools
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_update_request'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_review_hospital'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_suspend_hospital'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_reinstate_hospital'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_verify_doctor'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_suspend_doctor'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_reinstate_doctor'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_reveal_donor_contact'));
    assert.ok(VERIFIED_SENSITIVE_TOOLS.includes('request_admin_update_platform_setting'));

    // Verify Aliases
    assert.ok(SENSITIVE_TOOL_ALIASES.includes('request_adjust_inventory_stock'));
    assert.ok(SENSITIVE_TOOL_ALIASES.includes('request_update_hospital_request'));
    assert.ok(SENSITIVE_TOOL_ALIASES.includes('request_triage_blood_request'));
    assert.ok(SENSITIVE_TOOL_ALIASES.includes('request_reveal_donor_contact'));
    assert.ok(SENSITIVE_TOOL_ALIASES.includes('request_update_platform_setting'));
  });

  it('strictly prohibits direct mutation, confirmation, execution, or doctor medical decision tools', () => {
    const STRICTLY_PROHIBITED_TOOLS = [
      'confirm_ticket',
      'execute_ticket',
      'confirm_hitl_ticket',
      'execute_hitl_ticket',
      'confirm_action',
      'execute_action',
      'submit_donor_medical_decision',
      'record_doctor_decision',
      'doctor_verify_donor',
      'adjust_stock',
      'adjust_inventory_stock',
      'create_inventory_batch',
      'update_inventory_status',
      'discard_inventory_batch',
      'reveal_donor_contact',
      'update_platform_setting',
    ];

    for (const tool of STRICTLY_PROHIBITED_TOOLS) {
      assert.equal(
        ALL_AVAILABLE_TOOLS.includes(tool as any),
        false,
        `Security Violation: Prohibited tool '${tool}' must NOT be registered as an available MCP tool!`
      );
    }
  });

  it('stages a hospital inventory adjustment ticket via POST /api/hitl/tickets', async () => {
    let capturedOptions: any = null;

    const mockClient = {
      async request(options: any) {
        capturedOptions = options;
        return {
          status: 201,
          data: {
            ticketReferenceId: 'TKT-MOCK-1001',
            toolName: 'adjust_hospital_stock',
            requiredRole: 'ROLE_HOSPITAL',
            targetType: 'INVENTORY',
            targetId: 'BATCH-2001',
            canonicalParametersJson: JSON.stringify({
              adjustmentUnits: 5,
              batchReferenceId: 'BATCH-2001',
              reason: 'Replenishment stock delivery',
            }),
            status: 'PENDING',
            expiresAt: '2026-11-28T14:00:00Z',
            createdAt: '2026-11-28T13:55:00Z',
          },
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const registeredTools = (server as any)._registeredTools;
    const tool = registeredTools['request_adjust_hospital_stock'];
    assert.ok(tool, 'Tool request_adjust_hospital_stock must be registered on server');

    const result = await tool.handler({
      batchReferenceId: 'BATCH-2001',
      adjustmentUnits: 5,
      reason: 'Replenishment stock delivery',
      idempotencyKey: 'idemp-test-adjust-1',
    });

    assert.equal(result.isError, undefined);
    assert.ok(result.content);
    assert.equal(result.content[0].type, 'text');

    const parsed = JSON.parse(result.content[0].text);
    assert.equal(parsed.status, 'PENDING_APPROVAL');
    assert.equal(parsed.ticket.ticketReferenceId, 'TKT-MOCK-1001');
    assert.equal(parsed.ticket.status, 'PENDING');
    assert.equal(parsed.ticket.toolName, 'adjust_hospital_stock');

    // Verify backend client options dispatched
    assert.equal(capturedOptions.path, '/hitl/tickets');
    assert.equal(capturedOptions.method, 'POST');
    assert.equal(capturedOptions.requiresAuth, true);
    assert.equal(capturedOptions.headers['Idempotency-Key'], 'idemp-test-adjust-1');

    assert.equal(capturedOptions.body.toolName, 'adjust_hospital_stock');
    assert.equal(capturedOptions.body.targetType, 'INVENTORY');
    assert.equal(capturedOptions.body.targetId, 'BATCH-2001');
    assert.equal(capturedOptions.body.idempotencyKey, 'idemp-test-adjust-1');

    const parsedParams = JSON.parse(capturedOptions.body.canonicalParametersJson);
    assert.equal(parsedParams.batchReferenceId, 'BATCH-2001');
    assert.equal(parsedParams.adjustmentUnits, 5);
    assert.equal(parsedParams.reason, 'Replenishment stock delivery');
    assert.equal(parsedParams.idempotencyKey, undefined, 'idempotencyKey must not leak into canonical parameters');
  });

  it('stages a blood inventory batch registration ticket with targetId NEW_BATCH', async () => {
    let capturedOptions: any = null;

    const mockClient = {
      async request(options: any) {
        capturedOptions = options;
        return {
          status: 201,
          data: {
            ticketReferenceId: 'TKT-MOCK-BATCH-002',
            toolName: 'create_inventory_batch',
            requiredRole: 'ROLE_HOSPITAL',
            targetType: 'INVENTORY',
            targetId: 'NEW_BATCH',
            canonicalParametersJson: JSON.stringify({
              availableUnits: 10,
              bloodGroup: 'O+',
              collectionDate: '2026-11-28',
              componentType: 'PRBC',
              expiryDate: '2026-12-28',
              notes: 'Shelf A3',
            }),
            status: 'PENDING',
            expiresAt: '2026-11-28T14:05:00Z',
          },
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const tool = (server as any)._registeredTools['request_create_inventory_batch'];
    const result = await tool.handler({
      bloodGroup: 'O+',
      componentType: 'PRBC',
      availableUnits: 10,
      collectionDate: '2026-11-28',
      expiryDate: '2026-12-28',
      notes: 'Shelf A3',
    });

    assert.equal(result.isError, undefined);
    const parsed = JSON.parse(result.content[0].text);
    assert.equal(parsed.status, 'PENDING_APPROVAL');
    assert.equal(parsed.ticket.ticketReferenceId, 'TKT-MOCK-BATCH-002');
    assert.equal(capturedOptions.body.targetId, 'NEW_BATCH');
    assert.equal(capturedOptions.body.toolName, 'create_inventory_batch');
    assert.equal(capturedOptions.body.targetType, 'INVENTORY');
  });

  it('stages an admin hospital review ticket with APPROVED decision', async () => {
    let capturedOptions: any = null;

    const mockClient = {
      async request(options: any) {
        capturedOptions = options;
        return {
          status: 201,
          data: {
            ticketReferenceId: 'TKT-MOCK-HOSP-003',
            toolName: 'admin_review_hospital',
            requiredRole: 'ROLE_ADMIN',
            targetType: 'HOSPITAL',
            targetId: 'HOSP-1001',
            status: 'PENDING',
          },
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const tool = (server as any)._registeredTools['request_admin_review_hospital'];
    const result = await tool.handler({
      hospitalReferenceId: 'HOSP-1001',
      decision: 'APPROVED',
      reviewerNotes: 'Verified state health license and cold chain equipment',
    });

    assert.equal(result.isError, undefined);
    assert.equal(capturedOptions.body.toolName, 'admin_review_hospital');
    assert.equal(capturedOptions.body.targetType, 'HOSPITAL');
    assert.equal(capturedOptions.body.targetId, 'HOSP-1001');

    const params = JSON.parse(capturedOptions.body.canonicalParametersJson);
    assert.equal(params.decision, 'APPROVED');
    assert.equal(params.reviewerNotes, 'Verified state health license and cold chain equipment');
  });

  it('stages donor contact reveal ticket with clinical justification and PII protection', async () => {
    let capturedOptions: any = null;

    const mockClient = {
      async request(options: any) {
        capturedOptions = options;
        return {
          status: 201,
          data: {
            ticketReferenceId: 'TKT-MOCK-REVEAL-004',
            toolName: 'admin_reveal_donor_contact',
            requiredRole: 'ROLE_ADMIN',
            targetType: 'DONOR_REVEAL',
            targetId: 'DONOR-5501',
            status: 'PENDING',
          },
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const tool = (server as any)._registeredTools['request_admin_reveal_donor_contact'];
    const result = await tool.handler({
      donorReferenceId: 'DONOR-5501',
      reason: 'Urgent neonatal crossmatch transfusion match required',
    });

    assert.equal(result.isError, undefined);
    assert.equal(capturedOptions.body.toolName, 'admin_reveal_donor_contact');
    assert.equal(capturedOptions.body.targetType, 'DONOR_REVEAL');
    assert.equal(capturedOptions.body.targetId, 'DONOR-5501');

    const text = result.content[0].text;
    assert.ok(!text.includes('phone'), 'Donor phone must not be exposed');
    assert.ok(!text.includes('email'), 'Donor email must not be exposed');
  });

  it('stages platform setting update ticket with operational justification', async () => {
    let capturedOptions: any = null;

    const mockClient = {
      async request(options: any) {
        capturedOptions = options;
        return {
          status: 201,
          data: {
            ticketReferenceId: 'TKT-MOCK-SETTING-005',
            toolName: 'admin_update_platform_setting',
            requiredRole: 'ROLE_ADMIN',
            targetType: 'SETTING',
            targetId: 'EMERGENCY_BROADCAST_ENABLED',
            status: 'PENDING',
          },
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const tool = (server as any)._registeredTools['request_admin_update_platform_setting'];
    const result = await tool.handler({
      settingKey: 'EMERGENCY_BROADCAST_ENABLED',
      settingValue: 'true',
      description: 'Mass casualty response drills',
    });

    assert.equal(result.isError, undefined);
    assert.equal(capturedOptions.body.toolName, 'admin_update_platform_setting');
    assert.equal(capturedOptions.body.targetType, 'SETTING');
    assert.equal(capturedOptions.body.targetId, 'EMERGENCY_BROADCAST_ENABLED');
  });

  it('handles backend 403 Forbidden cleanly when caller lacks required role', async () => {
    const mockClient = {
      async request() {
        return {
          status: 403,
          data: null,
          error: 'Access Denied: You do not possess the required role [ROLE_ADMIN] for tool [admin_review_hospital].',
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const tool = (server as any)._registeredTools['request_admin_review_hospital'];
    const result = await tool.handler({
      hospitalReferenceId: 'HOSP-1001',
      decision: 'APPROVED',
    });

    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes('Access Denied'));
  });

  it('handles backend 401 Unauthorized cleanly when caller is not authenticated', async () => {
    const mockClient = {
      async request() {
        return {
          status: 401,
          data: null,
          error: 'Authentication required. This tool requires a valid user session. Please sign in to HaemaLink.',
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const tool = (server as any)._registeredTools['request_adjust_hospital_stock'];
    const result = await tool.handler({
      batchReferenceId: 'BATCH-2001',
      adjustmentUnits: 5,
      reason: 'Valid justification reason',
    });

    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes('Authentication required'));
  });

  it('handles backend 503 Service Unavailable cleanly when Spring Boot is offline', async () => {
    const mockClient = {
      async request() {
        return {
          status: 503,
          data: null,
          error: 'HaemaLink backend service is unreachable. Please verify Spring Boot is running on port 8080.',
        };
      },
    } as unknown as BackendApiClient;

    const server = new McpServer({ name: 'test', version: '1.0.0' });
    registerSensitiveTools(server, mockClient);

    const tool = (server as any)._registeredTools['request_discard_inventory_batch'];
    const result = await tool.handler({
      batchReferenceId: 'BATCH-2001',
      reason: 'Sample clotted during transit',
    });

    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes('HaemaLink backend service is unreachable'));
  });
});
