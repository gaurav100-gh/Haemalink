import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, isLoopbackHost } from '../src/config.js';

describe('Network Binding & Configuration Security Tests', () => {
  it('1. identifies loopback vs external host addresses correctly', () => {
    assert.equal(isLoopbackHost('127.0.0.1'), true);
    assert.equal(isLoopbackHost('127.0.1.1'), true);
    assert.equal(isLoopbackHost('localhost'), true);
    assert.equal(isLoopbackHost('::1'), true);

    assert.equal(isLoopbackHost('0.0.0.0'), false);
    assert.equal(isLoopbackHost('::'), false);
    assert.equal(isLoopbackHost('192.168.1.100'), false);
    assert.equal(isLoopbackHost('10.0.0.5'), false);
    assert.equal(isLoopbackHost('example.com'), false);
  });

  it('2. defaults to 127.0.0.1 when no host is specified in environment', () => {
    const origHost = process.env.MCP_HOST;
    const origHostGeneric = process.env.HOST;
    const origAllow = process.env.MCP_ALLOW_EXTERNAL_BINDING;
    const origAllowGeneric = process.env.ALLOW_EXTERNAL_BINDING;

    try {
      delete process.env.MCP_HOST;
      delete process.env.HOST;
      delete process.env.MCP_ALLOW_EXTERNAL_BINDING;
      delete process.env.ALLOW_EXTERNAL_BINDING;

      const config = loadConfig();
      assert.equal(config.host, '127.0.0.1', 'Default bind address must strictly be 127.0.0.1');
      assert.equal(config.allowExternalBinding, false);
    } finally {
      if (origHost !== undefined) process.env.MCP_HOST = origHost;
      else delete process.env.MCP_HOST;
      if (origHostGeneric !== undefined) process.env.HOST = origHostGeneric;
      else delete process.env.HOST;
      if (origAllow !== undefined) process.env.MCP_ALLOW_EXTERNAL_BINDING = origAllow;
      else delete process.env.MCP_ALLOW_EXTERNAL_BINDING;
      if (origAllowGeneric !== undefined) process.env.ALLOW_EXTERNAL_BINDING = origAllowGeneric;
      else delete process.env.ALLOW_EXTERNAL_BINDING;
    }
  });

  it('3. strictly rejects external/wildcard binding (0.0.0.0) without explicit authorization', () => {
    const origHost = process.env.MCP_HOST;
    const origAllow = process.env.MCP_ALLOW_EXTERNAL_BINDING;
    const origAllowGeneric = process.env.ALLOW_EXTERNAL_BINDING;

    try {
      process.env.MCP_HOST = '0.0.0.0';
      delete process.env.MCP_ALLOW_EXTERNAL_BINDING;
      delete process.env.ALLOW_EXTERNAL_BINDING;

      assert.throws(
        () => loadConfig(),
        /FATAL CONFIGURATION ERROR: Binding MCP server to external\/wildcard interface \(0\.0\.0\.0\) is prohibited by default/
      );
    } finally {
      if (origHost !== undefined) process.env.MCP_HOST = origHost;
      else delete process.env.MCP_HOST;
      if (origAllow !== undefined) process.env.MCP_ALLOW_EXTERNAL_BINDING = origAllow;
      else delete process.env.MCP_ALLOW_EXTERNAL_BINDING;
      if (origAllowGeneric !== undefined) process.env.ALLOW_EXTERNAL_BINDING = origAllowGeneric;
      else delete process.env.ALLOW_EXTERNAL_BINDING;
    }
  });

  it('4. permits external/wildcard binding when MCP_ALLOW_EXTERNAL_BINDING=true is set', () => {
    const origHost = process.env.MCP_HOST;
    const origAllow = process.env.MCP_ALLOW_EXTERNAL_BINDING;

    try {
      process.env.MCP_HOST = '0.0.0.0';
      process.env.MCP_ALLOW_EXTERNAL_BINDING = 'true';

      const config = loadConfig();
      assert.equal(config.host, '0.0.0.0');
      assert.equal(config.allowExternalBinding, true);
    } finally {
      if (origHost !== undefined) process.env.MCP_HOST = origHost;
      else delete process.env.MCP_HOST;
      if (origAllow !== undefined) process.env.MCP_ALLOW_EXTERNAL_BINDING = origAllow;
      else delete process.env.MCP_ALLOW_EXTERNAL_BINDING;
    }
  });

  it('5. allows explicit loopback address binding without needing external binding flag', () => {
    const origHost = process.env.MCP_HOST;
    const origAllow = process.env.MCP_ALLOW_EXTERNAL_BINDING;

    try {
      process.env.MCP_HOST = '127.0.0.1';
      delete process.env.MCP_ALLOW_EXTERNAL_BINDING;

      const config = loadConfig();
      assert.equal(config.host, '127.0.0.1');
    } finally {
      if (origHost !== undefined) process.env.MCP_HOST = origHost;
      else delete process.env.MCP_HOST;
      if (origAllow !== undefined) process.env.MCP_ALLOW_EXTERNAL_BINDING = origAllow;
      else delete process.env.MCP_ALLOW_EXTERNAL_BINDING;
    }
  });

  it('6. includes local Agent Service origins (127.0.0.1:8082 and localhost:8082) in default allowedOrigins without wildcard', () => {
    const origOrigins = process.env.MCP_ALLOWED_ORIGINS;
    try {
      delete process.env.MCP_ALLOWED_ORIGINS;
      const config = loadConfig();
      assert.ok(config.allowedOrigins.includes('http://127.0.0.1:8082'));
      assert.ok(config.allowedOrigins.includes('http://localhost:8082'));
      assert.ok(!config.allowedOrigins.includes('*'));
    } finally {
      if (origOrigins !== undefined) process.env.MCP_ALLOWED_ORIGINS = origOrigins;
      else delete process.env.MCP_ALLOWED_ORIGINS;
    }
  });
});
