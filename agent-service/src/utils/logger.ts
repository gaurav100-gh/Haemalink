import { getAuthContext } from '../auth/context.js';
import { Sanitizer } from '../security/sanitizer.js';

export interface StructuredLogFields {
  conversationId?: string;
  turnId?: string;
  actorUserId?: number | null;
  actorRole?: string | null;
  correlationId?: string;
  toolName?: string;
  toolStatus?: 'STARTED' | 'SUCCESS' | 'ERROR';
  ticketReferenceId?: string;
  latencyMs?: number;
  model?: string;
  errorCategory?: string;
  [key: string]: any;
}

export class Logger {
  private sanitize(message: string): string {
    return Sanitizer.redactSensitive(message);
  }

  private sanitizeFields(fields?: StructuredLogFields): StructuredLogFields | undefined {
    if (!fields) return undefined;
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(fields)) {
      if (typeof val === 'string') {
        clean[key] = this.sanitize(val);
      } else {
        clean[key] = val;
      }
    }
    return clean;
  }

  private format(level: string, message: string, fields?: StructuredLogFields): string {
    const authCtx = getAuthContext();
    const payload = {
      timestamp: new Date().toISOString(),
      level,
      message: this.sanitize(message),
      conversationId: fields?.conversationId || authCtx?.conversationId,
      turnId: fields?.turnId || authCtx?.turnId,
      correlationId: fields?.correlationId || authCtx?.correlationId,
      actorUserId: fields?.actorUserId !== undefined ? fields.actorUserId : authCtx?.actorUserId,
      actorRole: fields?.actorRole || authCtx?.actorRole,
      ...this.sanitizeFields(fields),
    };
    return JSON.stringify(payload);
  }

  info(message: string, fields?: StructuredLogFields): void {
    console.log(this.format('INFO', message, fields));
  }

  warn(message: string, fields?: StructuredLogFields): void {
    console.warn(this.format('WARN', message, fields));
  }

  error(message: string, fields?: StructuredLogFields): void {
    console.error(this.format('ERROR', message, fields));
  }

  debug(message: string, fields?: StructuredLogFields): void {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(this.format('DEBUG', message, fields));
    }
  }
}

export const logger = new Logger();
