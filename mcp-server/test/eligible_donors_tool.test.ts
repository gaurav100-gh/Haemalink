import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BackendApiClient } from '../src/client/backendClient.js';
import { registerAllTools } from '../src/tools/registry.js';

describe('MCP Public Tool: get_eligible_donors', { concurrency: 1 }, () => {
  let mockServer: http.Server;
  let mockBaseUrl: string;
  let lastRequestUrl = '';
  let responseStatus = 200;
  let responseBody: any = { success: true, message: 'OK', data: [] };

  beforeEach(() => {
    lastRequestUrl = '';
    responseStatus = 200;
    responseBody = { success: true, message: 'OK', data: [] };
  });

  before(async () => {
    mockServer = http.createServer((req, res) => {
      res.setHeader('Connection', 'close');
      lastRequestUrl = req.url || '';
      res.writeHead(responseStatus, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(responseBody));
    });

    await new Promise<void>((resolve) => {
      mockServer.listen(0, '127.0.0.1', () => {
        const addr = mockServer.address() as AddressInfo;
        mockBaseUrl = `http://127.0.0.1:${addr.port}/api`;
        resolve();
      });
    });
  });

  after(() => {
    mockServer.close();
  });

  it('1. forwards bloodGroup, city, and location query params to GET /api/donors/eligible and strips sensitive fields', async () => {
    responseBody = {
      success: true,
      message: 'OK',
      data: [
        {
          id: 99,
          donorReferenceId: 'DNR-ELIG-1',
          displayName: 'Priya S.',
          bloodGroup: 'O+',
          city: 'Mumbai',
          location: 'Andheri West',
          availabilityStatus: 'Available Now',
          age: 29,
          gender: 'Female',
          lastDonated: '2026-01-10',
          medicalVerified: true,
          // Injected sensitive fields that MUST be stripped by MCP projection:
          email: 'priya@secret.org',
          phone: '+91 98765 43210',
          medicalNotes: 'Confidential notes',
          medicalReviewedBy: 42,
        },
      ],
    };

    const apiClient = new BackendApiClient(mockBaseUrl, 2500, 1024 * 1024);
    const server = new McpServer({ name: 'test-mcp', version: '1.0.0' });
    registerAllTools(server, apiClient);

    const tool = (server as any)._registeredTools['get_eligible_donors'];
    assert.ok(tool, 'get_eligible_donors must be registered');

    const res = await tool.handler({
      bloodGroup: 'O+',
      city: 'Mumbai',
      location: 'Andheri',
    });

    assert.equal(res.isError, undefined);
    const parsedUrl = new URL(lastRequestUrl, 'http://localhost');
    assert.equal(parsedUrl.pathname, '/api/donors/eligible');
    assert.equal(parsedUrl.searchParams.get('bloodGroup'), 'O+');
    assert.equal(parsedUrl.searchParams.get('city'), 'Mumbai');
    assert.equal(parsedUrl.searchParams.get('location'), 'Andheri');

    const payload = JSON.parse(res.content[0].text);
    assert.equal(payload.total, 1);
    assert.equal(payload.eligibleDonors[0].donorReferenceId, 'DNR-ELIG-1');
    assert.equal(payload.eligibleDonors[0].medicalVerified, true);
    assert.equal(payload.eligibleDonors[0].email, undefined);
    assert.equal(payload.eligibleDonors[0].phone, undefined);
    assert.equal(payload.eligibleDonors[0].medicalNotes, undefined);
    assert.equal(payload.eligibleDonors[0].medicalReviewedBy, undefined);
    assert.equal(payload.eligibleDonors[0].id, undefined);
  });

  it('2. propagates backend failures cleanly as isError=true without fabricating data', async () => {
    responseStatus = 503;
    responseBody = { success: false, message: 'Backend temporarily unavailable' };

    const apiClient = new BackendApiClient(mockBaseUrl, 2500, 1024 * 1024);
    const server = new McpServer({ name: 'test-mcp', version: '1.0.0' });
    registerAllTools(server, apiClient);

    const tool = (server as any)._registeredTools['get_eligible_donors'];
    const res = await tool.handler({});
    assert.equal(res.isError, true);
    assert.ok(res.content[0].text.includes('Failed to fetch eligible donors'));
  });
});
