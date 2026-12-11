import { describe, it } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { SseStreamEmitter } from '../src/sse/eventModel.js';

describe('Agent Service: SSE Event Model Tests', () => {
  it('1. formats SSE events with strict event name and data JSON payload', () => {
    let captured = '';
    const mockRes = {
      writableEnded: false,
      write: (chunk: string) => {
        captured += chunk;
        return true;
      },
      end: () => {},
    } as unknown as http.ServerResponse;

    const emitter = new SseStreamEmitter(mockRes);
    emitter.emit('message_start', { conversationId: 'conv-101', turnId: 'turn-101' });

    assert.ok(captured.startsWith('event: message_start\n'));
    assert.ok(captured.includes('"conversationId":"conv-101"'));
    assert.ok(captured.endsWith('\n\n'));
  });

  it('2. streams assistant text deltas and redacts any stray PII', () => {
    let captured = '';
    const mockRes = {
      writableEnded: false,
      write: (chunk: string) => {
        captured += chunk;
        return true;
      },
      end: () => {},
    } as unknown as http.ServerResponse;

    const emitter = new SseStreamEmitter(mockRes);
    emitter.emitDelta('Hello user@example.com, how can I help?');

    assert.ok(captured.includes('event: assistant_delta\n'));
    assert.ok(!captured.includes('user@example.com'));
    assert.ok(captured.includes('[PROTECTED_EMAIL]'));
  });

  it('3. emits structured hitl_pending events containing safe ticket metadata', () => {
    let captured = '';
    const mockRes = {
      writableEnded: false,
      write: (chunk: string) => {
        captured += chunk;
        return true;
      },
      end: () => {},
    } as unknown as http.ServerResponse;

    const emitter = new SseStreamEmitter(mockRes);
    emitter.emitHitlPending({
      status: 'PENDING_APPROVAL',
      message: 'Approval required for inventory batch creation.',
      ticketReferenceId: 'TKT-99887766-5544-3322-1100-aabbccddeeff',
      toolName: 'request_create_inventory_batch',
      targetType: 'HOSPITAL',
      targetId: 'HOSP-METRO-01',
      requiresRole: 'ROLE_HOSPITAL',
      expiresAt: '2026-11-28T18:30:00Z',
    });

    assert.ok(captured.includes('event: hitl_pending\n'));
    assert.ok(captured.includes('TKT-99887766-5544-3322-1100-aabbccddeeff'));
    assert.ok(captured.includes('request_create_inventory_batch'));
    assert.ok(captured.includes('HOSP-METRO-01'));
    assert.ok(captured.includes('ROLE_HOSPITAL'));
  });

  it('4. emits safe structured error events without leaking backend secrets', () => {
    let captured = '';
    const mockRes = {
      writableEnded: false,
      write: (chunk: string) => {
        captured += chunk;
        return true;
      },
      end: () => {},
    } as unknown as http.ServerResponse;

    const emitter = new SseStreamEmitter(mockRes);
    emitter.emitError('RATE_LIMITED', 'Limit exceeded for token eyJhbGciOiJIUzI1NiJ9.test.sig', true);

    assert.ok(captured.includes('event: error\n'));
    assert.ok(captured.includes('"code":"RATE_LIMITED"'));
    assert.ok(!captured.includes('eyJhbGciOiJIUzI1NiJ9'));
    assert.ok(captured.includes('[REDACTED_JWT]'));
    assert.ok(captured.includes('"retryable":true'));
  });
});
