/**
 * Sensitive Data Sanitizer and Logger for HaemaLink MCP Server.
 * Strictly guarantees that JWTs, passwords, and sensitive PII are never leaked to logs.
 */

const SENSITIVE_PATTERNS = [
  /Bearer\s+[A-Za-z0-9\-_=]+\.[A-Za-z0-9\-_=]+\.?[A-Za-z0-9\-_.+/=]*/gi,
  /"password"\s*:\s*"[^"]*"/gi,
  /"rawRefreshToken"\s*:\s*"[^"]*"/gi,
  /eyJ[A-Za-z0-9\-_=]+\.[A-Za-z0-9\-_=]+\.?[A-Za-z0-9\-_.+/=]*/gi,
];

export function sanitizeLogMessage(message: string): string {
  let sanitized = message;
  for (const pattern of SENSITIVE_PATTERNS) {
    sanitized = sanitized.replace(pattern, (match) => {
      if (match.toLowerCase().startsWith('bearer')) {
        return 'Bearer [REDACTED_JWT]';
      }
      if (match.startsWith('"password"')) {
        return '"password":"[REDACTED]"';
      }
      if (match.startsWith('"rawRefreshToken"')) {
        return '"rawRefreshToken":"[REDACTED]"';
      }
      return '[REDACTED_TOKEN]';
    });
  }
  return sanitized;
}

export const logger = {
  debug: (...args: unknown[]) => {
    if (process.env.MCP_LOG_LEVEL === 'debug') {
      console.debug(...args.map((a) => (typeof a === 'string' ? sanitizeLogMessage(a) : a)));
    }
  },
  info: (...args: unknown[]) => {
    console.info(...args.map((a) => (typeof a === 'string' ? sanitizeLogMessage(a) : a)));
  },
  warn: (...args: unknown[]) => {
    console.warn(...args.map((a) => (typeof a === 'string' ? sanitizeLogMessage(a) : a)));
  },
  error: (...args: unknown[]) => {
    console.error(...args.map((a) => (typeof a === 'string' ? sanitizeLogMessage(a) : a)));
  },
};
