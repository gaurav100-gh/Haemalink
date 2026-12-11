import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeLogMessage } from '../src/utils/logger.js';
import { extractBearerToken, hashToken } from '../src/auth/context.js';

describe('MCP Security Invariants and Logging Tests', () => {
  describe('Sensitive Data Log Sanitization', () => {
    it('redacts Authorization Bearer JWTs completely from log messages', () => {
      const sampleLog = 'User request with header Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.doNotLeakThisSignature';
      const sanitized = sanitizeLogMessage(sampleLog);

      assert.ok(!sanitized.includes('doNotLeakThisSignature'));
      assert.ok(!sanitized.includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'));
      assert.ok(sanitized.includes('Bearer [REDACTED_JWT]'));
    });

    it('redacts standalone JWT token strings from log messages', () => {
      const rawJwt = 'Token detected: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c in payload';
      const sanitized = sanitizeLogMessage(rawJwt);

      assert.ok(!sanitized.includes('SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'));
      assert.ok(sanitized.includes('[REDACTED_TOKEN]'));
    });

    it('redacts password and rawRefreshToken JSON fields', () => {
      const jsonLog = 'Payload: {"username":"admin","password":"SuperSecretPassword!","rawRefreshToken":"cookie-token-123"}';
      const sanitized = sanitizeLogMessage(jsonLog);

      assert.ok(!sanitized.includes('SuperSecretPassword!'));
      assert.ok(!sanitized.includes('cookie-token-123'));
      assert.ok(sanitized.includes('"password":"[REDACTED]"'));
      assert.ok(sanitized.includes('"rawRefreshToken":"[REDACTED]"'));
    });
  });

  describe('Token Extraction and Hashing', () => {
    it('extracts Bearer tokens case-insensitively and ignores invalid formats', () => {
      assert.equal(extractBearerToken('Bearer token-abc-123'), 'token-abc-123');
      assert.equal(extractBearerToken('bearer token-xyz-789'), 'token-xyz-789');
      assert.equal(extractBearerToken('BEARER token-uppercase'), 'token-uppercase');
      assert.equal(extractBearerToken('Basic admin:secret'), null);
      assert.equal(extractBearerToken(''), null);
      assert.equal(extractBearerToken(undefined), null);
    });

    it('hashes tokens deterministically with SHA-256 for non-reversible indexing', () => {
      const hash1 = hashToken('my-secret-jwt');
      const hash2 = hashToken('my-secret-jwt');
      const hash3 = hashToken('different-jwt');

      assert.equal(hash1, hash2);
      assert.notEqual(hash1, hash3);
      assert.equal(hash1.length, 64); // Standard SHA-256 hex length
    });
  });
});
