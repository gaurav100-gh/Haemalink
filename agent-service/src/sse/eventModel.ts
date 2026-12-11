import http from 'node:http';
import { HitlPendingEnvelope } from '../mcp/mcpClient.js';
import { Sanitizer } from '../security/sanitizer.js';

export type AgentSseEventType =
  | 'message_start'
  | 'assistant_delta'
  | 'tool_start'
  | 'tool_result'
  | 'hitl_pending'
  | 'message_complete'
  | 'error';

export interface MessageStartEvent {
  conversationId: string;
  turnId: string;
}

export interface AssistantDeltaEvent {
  delta: string;
}

export interface ToolStartEvent {
  toolName: string;
  args?: Record<string, any>;
}

export interface ToolResultEvent {
  toolName: string;
  result: string;
  isError: boolean;
}

export interface HitlPendingEvent {
  ticketReferenceId: string;
  toolName: string;
  targetType: string;
  targetId: string;
  requiresRole: string;
  expiresAt: string;
  message: string;
}

export interface MessageCompleteEvent {
  conversationId: string;
  turnId: string;
  finishReason?: string;
}

export interface ErrorEvent {
  code: string;
  message: string;
  retryable: boolean;
}

export class SseStreamEmitter {
  constructor(private res: http.ServerResponse) {}

  emit(eventType: AgentSseEventType, data: any): void {
    if (this.res.writableEnded) return;

    let sanitizedData: any = data;
    if (typeof data === 'object' && data !== null) {
      const jsonStr = JSON.stringify(data);
      sanitizedData = JSON.parse(Sanitizer.redactSensitive(jsonStr));
    }

    const payload = `event: ${eventType}\ndata: ${JSON.stringify(sanitizedData)}\n\n`;
    this.res.write(payload);
  }

  emitDelta(delta: string): void {
    this.emit('assistant_delta', { delta: Sanitizer.redactSensitive(delta) });
  }

  emitHitlPending(envelope: HitlPendingEnvelope): void {
    const event: HitlPendingEvent = {
      ticketReferenceId: envelope.ticketReferenceId,
      toolName: envelope.toolName,
      targetType: envelope.targetType,
      targetId: envelope.targetId,
      requiresRole: envelope.requiresRole,
      expiresAt: envelope.expiresAt,
      message: envelope.message || 'Operation requires human confirmation.',
    };
    this.emit('hitl_pending', event);
  }

  emitError(code: string, message: string, retryable: boolean = false): void {
    const event: ErrorEvent = {
      code,
      message: Sanitizer.redactSensitive(message),
      retryable,
    };
    this.emit('error', event);
  }

  end(): void {
    if (!this.res.writableEnded) {
      this.res.end();
    }
  }
}
