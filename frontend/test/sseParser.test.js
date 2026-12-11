import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseSseBlock } from '../src/services/agentApi.js';

describe('Frontend: SSE Parser Tests', () => {
  it('1. correctly parses message_start SSE event block', () => {
    const rawBlock = 'event: message_start\ndata: {"conversationId":"conv-123","turnId":"turn-456"}';
    const parsed = parseSseBlock(rawBlock);

    assert.strictEqual(parsed.event, 'message_start');
    assert.strictEqual(parsed.data.conversationId, 'conv-123');
    assert.strictEqual(parsed.data.turnId, 'turn-456');
  });

  it('2. correctly parses assistant_delta SSE event block', () => {
    const rawBlock = 'event: assistant_delta\ndata: {"delta":"O-negative red blood cells "}';
    const parsed = parseSseBlock(rawBlock);

    assert.strictEqual(parsed.event, 'assistant_delta');
    assert.strictEqual(parsed.data.delta, 'O-negative red blood cells ');
  });

  it('3. correctly parses tool_start SSE event block', () => {
    const rawBlock = 'event: tool_start\ndata: {"toolName":"get_public_blood_availability","args":{"bloodGroup":"O-"}}';
    const parsed = parseSseBlock(rawBlock);

    assert.strictEqual(parsed.event, 'tool_start');
    assert.strictEqual(parsed.data.toolName, 'get_public_blood_availability');
    assert.strictEqual(parsed.data.args.bloodGroup, 'O-');
  });

  it('4. correctly parses tool_result SSE event block', () => {
    const rawBlock = 'event: tool_result\ndata: {"toolName":"get_public_blood_availability","result":"45 units available","isError":false}';
    const parsed = parseSseBlock(rawBlock);

    assert.strictEqual(parsed.event, 'tool_result');
    assert.strictEqual(parsed.data.toolName, 'get_public_blood_availability');
    assert.strictEqual(parsed.data.isError, false);
    assert.strictEqual(parsed.data.result, '45 units available');
  });

  it('5. correctly parses hitl_pending SSE event block', () => {
    const rawBlock = 'event: hitl_pending\ndata: {"ticketReferenceId":"TKT-9988-1122","toolName":"adjust_hospital_stock","targetType":"HOSPITAL_INVENTORY","targetId":"HOSP-001","requiresRole":"ROLE_HOSPITAL","expiresAt":"2026-11-28T18:00:00Z","message":"Adjust stock by -2 units"}';
    const parsed = parseSseBlock(rawBlock);

    assert.strictEqual(parsed.event, 'hitl_pending');
    assert.strictEqual(parsed.data.ticketReferenceId, 'TKT-9988-1122');
    assert.strictEqual(parsed.data.toolName, 'adjust_hospital_stock');
    assert.strictEqual(parsed.data.targetType, 'HOSPITAL_INVENTORY');
    assert.strictEqual(parsed.data.requiresRole, 'ROLE_HOSPITAL');
  });

  it('6. correctly parses message_complete SSE event block', () => {
    const rawBlock = 'event: message_complete\ndata: {"conversationId":"conv-123","turnId":"turn-456","finishReason":"stop"}';
    const parsed = parseSseBlock(rawBlock);

    assert.strictEqual(parsed.event, 'message_complete');
    assert.strictEqual(parsed.data.finishReason, 'stop');
  });

  it('7. correctly parses error SSE event block', () => {
    const rawBlock = 'event: error\ndata: {"code":"TOOL_NOT_ALLOWED","message":"This operation is not available.","retryable":false}';
    const parsed = parseSseBlock(rawBlock);

    assert.strictEqual(parsed.event, 'error');
    assert.strictEqual(parsed.data.code, 'TOOL_NOT_ALLOWED');
    assert.strictEqual(parsed.data.retryable, false);
  });

  it('8. gracefully handles malformed JSON without throwing unhandled exceptions', () => {
    const malformedBlock = 'event: custom_event\ndata: {unquoted-invalid-json...';
    const parsed = parseSseBlock(malformedBlock);

    assert.strictEqual(parsed.event, 'custom_event');
    assert.ok(parsed.data.raw);
    assert.strictEqual(parsed.data.raw, '{unquoted-invalid-json...');
  });

  it('9. safely returns null for empty or whitespace blocks', () => {
    assert.strictEqual(parseSseBlock(''), null);
    assert.strictEqual(parseSseBlock('   \n  \n  '), null);
    assert.strictEqual(parseSseBlock(null), null);
  });
});
