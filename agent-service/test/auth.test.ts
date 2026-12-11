import { describe, it } from 'node:test';
import assert from 'node:assert';
import { extractBearerToken, hashToken, runWithAuthContext, getAuthContext } from '../src/auth/context.js';
import { Sanitizer } from '../src/security/sanitizer.js';
import { logger } from '../src/utils/logger.js';

describe('Agent Service: Authentication & Context Security Tests', () => {
  it('1. extracts Bearer token correctly from standard Authorization headers', () => {
    const validJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMDgifQ.signature';
    const extracted = extractBearerToken(`Bearer ${validJwt}`);
    assert.strictEqual(extracted, validJwt);
  });

  it('2. safely handles missing or malformed Authorization headers', () => {
    assert.strictEqual(extractBearerToken(null), null);
    assert.strictEqual(extractBearerToken(undefined), null);
    assert.strictEqual(extractBearerToken(''), null);
    assert.strictEqual(extractBearerToken('Basic dXNlcjpwYXNz'), null);
    assert.strictEqual(extractBearerToken('Bearer'), null);
    assert.strictEqual(extractBearerToken('Bearer token1 token2'), null);
  });

  it('3. hashes tokens deterministically using SHA-256 for non-reversible tracing', () => {
    const token = 'test-token-12345';
    const hash1 = hashToken(token);
    const hash2 = hashToken(token);
    assert.strictEqual(hash1, hash2);
    assert.strictEqual(hash1.length, 64);
    assert.notStrictEqual(hash1, token);
  });

  it('4. guarantees JWTs, emails, and phones are redacted by the Sanitizer', () => {
    const rawJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMDgifQ.signature';
    const inputWithPii = `User test@example.com called +1-555-123-4567 with token ${rawJwt}`;
    const sanitized = Sanitizer.redactSensitive(inputWithPii);

    assert.ok(!sanitized.includes(rawJwt));
    assert.ok(!sanitized.includes('test@example.com'));
    assert.ok(!sanitized.includes('555-123-4567'));
    assert.ok(sanitized.includes('[REDACTED_JWT]'));
    assert.ok(sanitized.includes('[PROTECTED_EMAIL]'));
    assert.ok(sanitized.includes('[PROTECTED_PHONE]'));
  });

  it('5. guarantees raw JWTs never appear in structured logger output', () => {
    const rawJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMDgifQ.signature';
    const captured: string[] = [];
    const origLog = console.log;
    console.log = (msg: string) => captured.push(msg);

    try {
      logger.info(`Processing request with Bearer ${rawJwt} and user test@haemalink.org`);
    } finally {
      console.log = origLog;
    }

    assert.strictEqual(captured.length, 1);
    const logOutput = captured[0];
    assert.ok(!logOutput.includes(rawJwt), 'Raw JWT leaked into log output!');
    assert.ok(logOutput.includes('[REDACTED_JWT]'), 'JWT was not properly redacted in log!');
    assert.ok(logOutput.includes('[PROTECTED_EMAIL]'), 'Email was not properly redacted in log!');
  });
});
