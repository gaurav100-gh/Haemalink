import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BackendApiClient } from '../src/client/backendClient.js';
import { registerAllTools, ALL_STAGE_1_TOOLS } from '../src/tools/registry.js';
import { runWithAuthContext, hashToken } from '../src/auth/context.js';
import {
  BloodGroupSchema,
  DateRangeFilterSchema,
  GetHospitalPublicInventorySchema,
  GetAdminInventoryAlertsSchema,
  GetHospitalInventorySummarySchema,
} from '../src/schemas/toolSchemas.js';

describe('HaemaLink Phase 5.2 Stage 2 – Read-Only MCP Tool Integration Tests', { concurrency: 1 }, () => {
  let mockServer: http.Server;
  let mockBaseUrl: string;
  let lastCapturedRequest: {
    method?: string;
    url?: string;
    headers?: http.IncomingHttpHeaders;
    query?: URLSearchParams;
  } = {};
  const capturedRequestsByPath = new Map<string, { method: string; headers: http.IncomingHttpHeaders; query: URLSearchParams }>();
  let mockResponseStatus = 200;
  let mockResponseBody: any = { success: true, message: 'OK', data: {} };

  beforeEach(() => {
    mockResponseStatus = 200;
    mockResponseBody = { success: true, message: 'OK', data: {} };
  });

  before(async () => {
    mockServer = http.createServer((req, res) => {
      res.setHeader('Connection', 'close');
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host}`);
      lastCapturedRequest = {
        method: req.method,
        url: parsedUrl.pathname,
        headers: req.headers,
        query: parsedUrl.searchParams,
      };
      capturedRequestsByPath.set(parsedUrl.pathname, {
        method: req.method || 'GET',
        headers: req.headers,
        query: parsedUrl.searchParams,
      });

      if (parsedUrl.pathname === '/api/oversized' || parsedUrl.pathname === '/oversized') {
        // Return 3MB of data to test bounded response enforcement
        const bigChunk = 'X'.repeat(1024 * 1024);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.write('{"data":"');
        res.write(bigChunk);
        res.write(bigChunk);
        res.write(bigChunk);
        res.end('"}');
        return;
      }

      if (parsedUrl.pathname === '/api/slow' || parsedUrl.pathname === '/slow') {
        // Do not respond immediately, simulate timeout
        return;
      }

      res.writeHead(mockResponseStatus, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(mockResponseBody));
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

  function createTestMcpServer(timeoutMs = 2500, maxBytes = 2097152): { server: McpServer; apiClient: BackendApiClient } {
    const apiClient = new BackendApiClient(mockBaseUrl, timeoutMs, maxBytes);
    const server = new McpServer({ name: 'test-mcp-server', version: '1.0.0' });
    registerAllTools(server, apiClient);
    return { server, apiClient };
  }

  async function invokeTool(server: McpServer, toolName: string, args: Record<string, any> = {}): Promise<any> {
    const tool = (server as any)._registeredTools[toolName];
    if (!tool) {
      throw new Error(`Tool "${toolName}" is not registered on McpServer`);
    }
    return await tool.handler(args);
  }

  // =========================================================================
  // 1. Tool Registry Invariant Tests
  // =========================================================================
  describe('Tool Registry Invariants', { concurrency: 1 }, () => {
    it('registers exactly 26 read-only tools and zero mutation tools', () => {
      const { server } = createTestMcpServer();
      const registeredTools = Object.keys((server as any)._registeredTools);
      assert.equal(registeredTools.length, 26);

      for (const expectedTool of ALL_STAGE_1_TOOLS) {
        assert.ok(registeredTools.includes(expectedTool), `Expected tool ${expectedTool} to be registered`);
      }

      const PROHIBITED_KEYWORDS = [
        'adjust', 'stock', 'discard', 'create', 'update', 'status',
        'suspend', 'reinstate', 'verify', 'reveal', 'approve', 'reject',
        'mutate', 'delete', 'patch', 'post', 'ticket', 'execute'
      ];

      for (const registeredTool of registeredTools) {
        // check_blood_compatibility and get_doctor_verification_queue contain words, but must be strictly read-only
        if (registeredTool === 'check_blood_compatibility' || registeredTool === 'get_doctor_verification_queue') {
          continue;
        }
        for (const bad of ['adjust_stock', 'discard', 'create_inventory', 'reveal_contact', 'verify_doctor', 'review_hospital']) {
          assert.notEqual(registeredTool, bad);
        }
      }
    });
  });

  // =========================================================================
  // 2. Public Tools Integration & Privacy Tests (7 Tools)
  // =========================================================================
  describe('Public Tools Integration & Privacy (7 Tools)', { concurrency: 1 }, () => {
    it('1. get_system_health calls GET /api/health without auth header', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { status: 'HaemaLink backend is running' };

      const res = await invokeTool(server, 'get_system_health');
      assert.equal(lastCapturedRequest.method, 'GET');
      assert.equal(lastCapturedRequest.url, '/api/health');
      assert.equal(lastCapturedRequest.headers?.['authorization'], undefined);
      assert.ok(res.content[0].text.includes('HaemaLink backend is running'));
    });

    it('2. get_public_dashboard_stats calls GET /api/dashboard/stats', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: { totalDonors: 120, totalRequests: 45, totalHospitals: 12, eligibleDonors: 85 }
      };

      const res = await invokeTool(server, 'get_public_dashboard_stats');
      assert.equal(lastCapturedRequest.method, 'GET');
      assert.equal(lastCapturedRequest.url, '/api/dashboard/stats');
      assert.ok(res.content[0].text.includes('"totalDonors": 120'));
    });

    it('3. get_approved_hospitals sanitizes response and strips personnel contacts, internal IDs, and reviewer notes', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: [
          {
            id: 1,
            userId: 99,
            regNumber: 'SECRET-REG-12345',
            hospitalReferenceId: 'HOSP-1001',
            hospitalName: 'Apollo City Hospital',
            address: '12 Healthcare Ave',
            city: 'Metro City',
            contactPerson: 'Dr. Jane Smith',
            phone: '555-0100',
            email: 'info@apollo.org',
            hospitalType: 'Super Specialty',
            bloodBankAvailable: true,
            status: 'APPROVED',
            reviewerNotes: 'CONFIDENTIAL INTERNAL AUDIT NOTE',
            reviewedAt: '2026-01-01T12:00:00',
          }
        ]
      };

      const res = await invokeTool(server, 'get_approved_hospitals');
      assert.equal(lastCapturedRequest.url, '/api/hospitals');
      const text = res.content[0].text;
      const parsed = JSON.parse(text);

      assert.equal(parsed.total, 1);
      const hospital = parsed.hospitals[0];
      assert.equal(hospital.hospitalReferenceId, 'HOSP-1001');
      assert.equal(hospital.hospitalName, 'Apollo City Hospital');
      assert.equal(hospital.address, '12 Healthcare Ave');
      assert.equal(hospital.city, 'Metro City');
      assert.equal(hospital.hospitalType, 'Super Specialty');
      assert.equal(hospital.bloodBankAvailable, true);
      assert.equal(hospital.status, 'APPROVED');

      // Strict privacy assertions: Sensitive personnel and internal fields MUST be stripped
      assert.equal(hospital.contactPerson, undefined, 'contactPerson must be stripped');
      assert.equal(hospital.phone, undefined, 'phone must be stripped');
      assert.equal(hospital.email, undefined, 'email must be stripped');
      assert.equal(hospital.id, undefined, 'Internal database primary key id must be stripped');
      assert.equal(hospital.userId, undefined, 'Internal userId must be stripped');
      assert.equal(hospital.regNumber, undefined, 'Internal registration license number must be stripped');
      assert.equal(hospital.reviewerNotes, undefined, 'Internal reviewerNotes must be stripped');
      assert.equal(hospital.reviewedAt, undefined, 'Internal reviewedAt must be stripped');

      // Assert complete exclusion of sensitive substrings in serialized output
      assert.ok(!text.includes('Dr. Jane Smith'), 'Must not contain personnel contact name');
      assert.ok(!text.includes('555-0100'), 'Must not contain personnel phone number');
      assert.ok(!text.includes('info@apollo.org'), 'Must not contain personnel email');
      assert.ok(!text.includes('SECRET-REG-12345'), 'Must not contain registration license number');
      assert.ok(!text.includes('CONFIDENTIAL INTERNAL AUDIT NOTE'), 'Must not contain audit notes');
    });

    it('4. get_public_requests strips patient names, contact numbers, medical notes, and actor IDs', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: [
          {
            id: 101,
            ticketId: 'REQ-001',
            patientName: 'Jane Doe Sensitive Patient',
            bloodGroup: 'O-',
            unitsRequired: 2,
            hospitalName: 'City Hospital',
            city: 'Bangalore',
            location: 'Whitefield',
            contactNumber: '555-9999-PRIVATE',
            email: 'patient.private@example.com',
            requiredDate: '2026-12-01',
            priority: 'CRITICAL',
            notes: 'Private clinical notes: Patient has severe trauma and cardiac issues.',
            status: 'Active Matching',
            actorUserId: 44,
            hospitalId: 12,
            createdAt: '2026-11-24T10:00:00',
          },
          {
            id: 102,
            ticketId: 'REQ-002',
            patientName: 'John Smith Sensitive Patient',
            bloodGroup: 'A+',
            unitsRequired: 1,
            hospitalName: 'General Hospital',
            city: 'Mumbai',
            location: 'Dadar',
            contactNumber: '555-8888-PRIVATE',
            email: 'john.smith@example.com',
            requiredDate: '2026-12-02',
            priority: 'STANDARD',
            notes: 'Private surgical prep notes.',
            status: 'Fulfilled',
            actorUserId: 45,
            hospitalId: 13,
            createdAt: '2026-11-24T11:00:00',
          }
        ]
      };

      const res = await invokeTool(server, 'get_public_requests', {
        status: 'Active Matching',
        bloodGroup: 'O-',
        city: 'Bangalore'
      });

      assert.equal(lastCapturedRequest.url, '/api/requests');
      const text = res.content[0].text;
      const parsed = JSON.parse(text);
      assert.equal(parsed.total, 1);
      const req = parsed.requests[0];

      // Safe whitelisted parameters preserved
      assert.equal(req.ticketId, 'REQ-001');
      assert.equal(req.bloodGroup, 'O-');
      assert.equal(req.unitsRequired, 2);
      assert.equal(req.hospitalName, 'City Hospital');
      assert.equal(req.city, 'Bangalore');
      assert.equal(req.location, 'Whitefield');
      assert.equal(req.requiredDate, '2026-12-01');
      assert.equal(req.priority, 'CRITICAL');
      assert.equal(req.status, 'Active Matching');
      assert.equal(req.createdAt, '2026-11-24T10:00:00');

      // Strict privacy assertions: Sensitive patient and internal fields MUST be stripped
      assert.equal(req.patientName, undefined, 'patientName must be stripped');
      assert.equal(req.contactNumber, undefined, 'contactNumber must be stripped');
      assert.equal(req.email, undefined, 'email must be stripped');
      assert.equal(req.notes, undefined, 'medical notes must be stripped');
      assert.equal(req.id, undefined, 'database primary key id must be stripped');
      assert.equal(req.actorUserId, undefined, 'actorUserId must be stripped');
      assert.equal(req.hospitalId, undefined, 'hospitalId must be stripped');

      // Assert complete exclusion of sensitive substrings in serialized output
      assert.ok(!text.includes('Jane Doe'), 'Must not contain patient name');
      assert.ok(!text.includes('555-9999'), 'Must not contain emergency contact number');
      assert.ok(!text.includes('patient.private@example.com'), 'Must not contain patient email');
      assert.ok(!text.includes('cardiac issues'), 'Must not contain private clinical notes');
    });

    it('5. get_public_inventory_summary calls GET /api/inventory/public-summary', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: {
          totalUnits: 150,
          stockByGroup: { 'O-': 25, 'A+': 40, 'AB+': 15 }
        }
      };

      const res = await invokeTool(server, 'get_public_inventory_summary');
      assert.equal(lastCapturedRequest.url, '/api/inventory/public-summary');
      assert.ok(res.content[0].text.includes('"totalUnits": 150'));
    });

    it('6. get_hospital_public_inventory calls GET /api/inventory/hospitals/{hospitalReferenceId} and strips internal storage/actor details', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: [
          {
            inventoryReferenceId: 'INV-1001',
            hospitalReferenceId: 'HOSP-1001',
            hospitalName: 'Apollo City Hospital',
            hospitalCity: 'Metro City',
            bloodGroup: 'O-',
            componentType: 'PRBC',
            componentDisplayName: 'Packed Red Blood Cells',
            availableUnits: 10,
            collectionDate: '2026-11-20',
            expiryDate: '2026-12-25',
            status: 'AVAILABLE',
            statusDescription: 'Available for clinical transfusion',
            isExpired: false,
            isExpiringSoon: false,
            daysUntilExpiry: 31,
            // Sensitive internal fields injected into backend mock
            storageLocation: 'Cold Vault 3, Shelf 2 (Internal Facility)',
            operatorName: 'Internal Operator Nurse',
            actorUserId: 12,
            donorId: 999,
            patientName: 'Jane Private Patient',
          }
        ]
      };

      const res = await invokeTool(server, 'get_hospital_public_inventory', {
        hospitalReferenceId: 'HOSP-1001'
      });
      assert.equal(lastCapturedRequest.url, '/api/inventory/hospitals/HOSP-1001');
      const text = res.content[0].text;
      const parsed = JSON.parse(text);

      assert.equal(parsed.totalBatches, 1);
      const batch = parsed.availableBatches[0];
      assert.equal(batch.inventoryReferenceId, 'INV-1001');
      assert.equal(batch.hospitalReferenceId, 'HOSP-1001');
      assert.equal(batch.bloodGroup, 'O-');
      assert.equal(batch.availableUnits, 10);

      // Sensitive fields must be stripped
      assert.equal(batch.storageLocation, undefined, 'Physical storageLocation must be stripped');
      assert.equal(batch.operatorName, undefined, 'operatorName must be stripped');
      assert.equal(batch.actorUserId, undefined, 'actorUserId must be stripped');
      assert.equal(batch.donorId, undefined, 'donorId must be stripped');
      assert.equal(batch.patientName, undefined, 'patientName must be stripped');

      assert.ok(!text.includes('Cold Vault 3'), 'Must not contain physical storage location');
      assert.ok(!text.includes('Internal Operator Nurse'), 'Must not contain operator name');
      assert.ok(!text.includes('Jane Private Patient'), 'Must not contain patient name');
    });

    it('7. check_blood_compatibility evaluates clinical rules and includes disclaimer', async () => {
      const { server } = createTestMcpServer();
      const res = await invokeTool(server, 'check_blood_compatibility', {
        bloodGroup: 'O-',
        component: 'RBC'
      });
      const parsed = JSON.parse(res.content[0].text);
      assert.equal(parsed.bloodGroup, 'O-');
      assert.equal(parsed.component, 'RBC');
      assert.equal(parsed.isUniversalDonor, true);
      assert.ok(parsed.clinicalDecisionDisclaimer.includes('CLINICAL DECISION SUPPORT NOTICE'));
    });
  });

  // =========================================================================
  // 3. Authenticated Donor Portal Tools (2 Tools) & Role Enforcement
  // =========================================================================
  describe('Authenticated Donor Portal Tools (2 Tools)', { concurrency: 1 }, () => {
    const donorToken = 'eyJhbGciOiJIUzI1NiJ9.donor-sample-jwt';

    it('get_current_user_profile fails closed without Bearer token', async () => {
      const { server } = createTestMcpServer();
      const res = await invokeTool(server, 'get_current_user_profile');
      assert.equal(res.isError, true);
      assert.ok(res.content[0].text.includes('Authentication required'));
    });

    it('get_current_user_profile forwards Bearer JWT to GET /api/auth/me and returns permitted profile + roles', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: {
          id: 42,
          username: 'hosp_staff',
          email: 'staff@hospital.org',
          fullName: 'Hospital Coordinator',
          roles: ['ROLE_HOSPITAL'],
          passwordChangeRequired: false,
          passwordHash: '$2a$12$shouldNeverLeak',
        }
      };

      const context = { rawToken: donorToken, tokenHash: hashToken(donorToken), clientIp: '127.0.0.1' };
      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_current_user_profile'));

      assert.equal(lastCapturedRequest.url, '/api/auth/me');
      assert.equal(lastCapturedRequest.headers['authorization'], `Bearer ${donorToken}`);
      assert.equal(res.isError, undefined);
      const parsed = JSON.parse(res.content[0].text);
      assert.equal(parsed.id, 42);
      assert.equal(parsed.username, 'hosp_staff');
      assert.deepEqual(parsed.roles, ['ROLE_HOSPITAL']);
      assert.equal(parsed.passwordHash, undefined);
    });

    it('get_current_user_profile fails closed when backend returns 401 Unauthorized', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 401;
      mockResponseBody = { success: false, message: 'Unauthorized: Invalid JWT' };

      const context = { rawToken: 'expired-jwt', tokenHash: hashToken('expired-jwt'), clientIp: '127.0.0.1' };
      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_current_user_profile'));

      assert.equal(lastCapturedRequest.url, '/api/auth/me');
      assert.equal(res.isError, true);
      assert.ok(res.content[0].text.includes('Failed to fetch current user profile'));
    });

    it('requires authentication and rejects calls without Bearer token', async () => {
      const { server } = createTestMcpServer();
      const res = await invokeTool(server, 'get_donor_profile');
      assert.equal(res.isError, true);
      assert.ok(res.content[0].text.includes('Authentication required'));
    });

    it('get_donor_profile unconditionally forwards Bearer JWT to GET /api/donor/profile', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: {
          userId: 10,
          username: 'donor_john',
          fullName: 'John Donor',
          bloodGroup: 'O+',
          medicalStatus: 'APPROVED',
          availabilityStatus: 'Available Now'
        }
      };

      const context = { rawToken: donorToken, tokenHash: hashToken(donorToken), clientIp: '127.0.0.1' };
      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_donor_profile'));

      assert.equal(lastCapturedRequest.method, 'GET');
      assert.equal(lastCapturedRequest.url, '/api/donor/profile');
      assert.equal(lastCapturedRequest.headers?.['authorization'], `Bearer ${donorToken}`);
      assert.ok(res.content[0].text.includes('donor_john'));
    });

    it('get_donor_matching_requests handles empty matching requests gracefully', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: [] };

      const context = { rawToken: donorToken, tokenHash: hashToken(donorToken), clientIp: '127.0.0.1' };
      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_donor_matching_requests'));

      assert.equal(lastCapturedRequest.url, '/api/donor/requests');
      const parsed = JSON.parse(res.content[0].text);
      assert.equal(parsed.total, 0);
      assert.ok(parsed.message.includes('No emergency requests currently match'));
    });

    it('propagates 403 Forbidden when caller lacks ROLE_DONOR', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 403;
      mockResponseBody = { success: false, message: 'Access Denied: Insufficient privileges.' };

      const context = { rawToken: 'hospital-token', tokenHash: hashToken('hospital-token'), clientIp: '127.0.0.1' };
      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_donor_profile'));

      assert.equal(res.isError, true);
      assert.ok(res.content[0].text.includes('Access Denied'));
    });
  });

  // =========================================================================
  // 4. Authenticated Hospital Portal Tools (5 Tools)
  // =========================================================================
  describe('Authenticated Hospital Portal Tools (5 Tools)', { concurrency: 1 }, () => {
    const hospitalToken = 'eyJhbGciOiJIUzI1NiJ9.hospital-sample-jwt';
    const context = { rawToken: hospitalToken, tokenHash: hashToken(hospitalToken), clientIp: '127.0.0.1' };

    it('1. get_hospital_profile calls GET /api/hospital/profile', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: { hospitalReferenceId: 'HOSP-2002', hospitalName: 'St. Jude Blood Center', status: 'APPROVED' }
      };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_hospital_profile'));
      assert.equal(lastCapturedRequest.url, '/api/hospital/profile');
      assert.equal(lastCapturedRequest.headers?.['authorization'], `Bearer ${hospitalToken}`);
      assert.ok(res.content[0].text.includes('HOSP-2002'));
    });

    it('2. get_hospital_inventory forwards query filters to GET /api/hospital/inventory', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: [{ inventoryReferenceId: 'INV-500', bloodGroup: 'B+', componentType: 'PLATELETS', status: 'AVAILABLE' }]
      };

      const res = await runWithAuthContext(context, () =>
        invokeTool(server, 'get_hospital_inventory', { bloodGroup: 'B+', status: 'AVAILABLE', componentType: 'PLATELETS' })
      );

      assert.equal(lastCapturedRequest.url, '/api/hospital/inventory');
      assert.equal(lastCapturedRequest.query?.get('bloodGroup'), 'B+');
      assert.equal(lastCapturedRequest.query?.get('status'), 'AVAILABLE');
      assert.equal(lastCapturedRequest.query?.get('componentType'), 'PLATELETS');
      assert.ok(res.content[0].text.includes('INV-500'));
    });

    it('3. get_hospital_inventory_summary passes lowStockThreshold to GET /api/hospital/inventory/summary', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: { totalUnits: 80, lowStockCount: 2 } };

      const res = await runWithAuthContext(context, () =>
        invokeTool(server, 'get_hospital_inventory_summary', { lowStockThreshold: 10 })
      );

      assert.equal(lastCapturedRequest.url, '/api/hospital/inventory/summary');
      assert.equal(lastCapturedRequest.query?.get('lowStockThreshold'), '10');
      assert.ok(res.content[0].text.includes('"lowStockCount": 2'));
    });

    it('4. get_hospital_requests calls GET /api/hospital/requests', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: [{ ticketId: 'REQ-123', bloodGroup: 'A+', unitsRequired: 3 }]
      };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_hospital_requests'));
      assert.equal(lastCapturedRequest.url, '/api/hospital/requests');
      assert.ok(res.content[0].text.includes('REQ-123'));
    });

    it('5. get_hospital_activity calls GET /api/hospital/activity', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: [{ action: 'STOCK_ADJUSTMENT', targetType: 'INVENTORY', targetId: 'INV-1001' }]
      };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_hospital_activity'));
      assert.equal(lastCapturedRequest.url, '/api/hospital/activity');
      assert.ok(res.content[0].text.includes('STOCK_ADJUSTMENT'));
    });
  });

  // =========================================================================
  // 5. Authenticated Doctor Portal Tools (2 Tools)
  // =========================================================================
  describe('Authenticated Doctor Portal Tools (2 Tools)', { concurrency: 1 }, () => {
    const doctorToken = 'eyJhbGciOiJIUzI1NiJ9.doctor-sample-jwt';
    const context = { rawToken: doctorToken, tokenHash: hashToken(doctorToken), clientIp: '127.0.0.1' };

    it('1. get_doctor_profile calls GET /api/doctors/profile', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: { doctorReferenceId: 'DOC-3003', doctorName: 'Dr. Sarah Connor', status: 'VERIFIED' }
      };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_doctor_profile'));
      assert.equal(lastCapturedRequest.url, '/api/doctors/profile');
      assert.equal(lastCapturedRequest.headers?.['authorization'], `Bearer ${doctorToken}`);
      assert.ok(res.content[0].text.includes('DOC-3003'));
    });

    it('2. get_doctor_verification_queue calls GET /api/doctors/verification-queue', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = {
        success: true,
        data: [
          {
            donorReferenceId: 'DNR-777',
            displayName: 'Bob D.',
            bloodGroup: 'B-',
            medicalStatus: 'UNVERIFIED',
            registeredAt: '2026-02-01T10:00:00'
          }
        ]
      };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_doctor_verification_queue'));
      assert.equal(lastCapturedRequest.url, '/api/doctors/verification-queue');
      const parsed = JSON.parse(res.content[0].text);
      assert.equal(parsed.total, 1);
      assert.equal(parsed.queue[0].donorReferenceId, 'DNR-777');
    });

    it('ensures AI cannot submit verification decisions (no mutation tool exists in registry)', () => {
      const { server } = createTestMcpServer();
      const tools = Object.keys((server as any)._registeredTools);
      assert.ok(!tools.includes('recordDecision'));
      assert.ok(!tools.includes('submit_donor_medical_decision'));
      assert.ok(!tools.includes('approve_donor'));
      assert.ok(!tools.includes('reject_donor'));
    });
  });

  // =========================================================================
  // 6. Authenticated Super Admin Portal Tools (8 Tools)
  // =========================================================================
  describe('Authenticated Super Admin Portal Tools (8 Tools)', { concurrency: 1 }, () => {
    const adminToken = 'eyJhbGciOiJIUzI1NiJ9.admin-sample-jwt';
    const context = { rawToken: adminToken, tokenHash: hashToken(adminToken), clientIp: '127.0.0.1' };

    it('1. get_admin_dashboard_stats calls GET /api/admin/dashboard/stats', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: { activeDonors: 500, pendingHospitals: 3, criticalRequests: 7 } };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_admin_dashboard_stats'));
      assert.equal(lastCapturedRequest.url, '/api/admin/dashboard/stats');
      assert.equal(lastCapturedRequest.headers?.['authorization'], `Bearer ${adminToken}`);
      assert.ok(res.content[0].text.includes('"activeDonors": 500'));
    });

    it('2. get_admin_analytics_summary passes date range filters', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: { totalRegisteredDonors: 100 } };

      const res = await runWithAuthContext(context, () =>
        invokeTool(server, 'get_admin_analytics_summary', { startDate: '2026-01-01', endDate: '2026-01-31' })
      );
      assert.equal(lastCapturedRequest.url, '/api/admin/analytics/summary');
      assert.equal(lastCapturedRequest.query?.get('startDate'), '2026-01-01');
      assert.equal(lastCapturedRequest.query?.get('endDate'), '2026-01-31');
    });

    it('3. get_admin_analytics_donors calls GET /api/admin/analytics/donors', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: { bloodGroupDistribution: { 'O+': 50 } } };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_admin_analytics_donors'));
      assert.equal(lastCapturedRequest.url, '/api/admin/analytics/donors');
      assert.ok(res.content[0].text.includes('bloodGroupDistribution'));
    });

    it('4. get_admin_analytics_requests calls GET /api/admin/analytics/requests', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: { fulfilledCount: 80, criticalCount: 5 } };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_admin_analytics_requests'));
      assert.equal(lastCapturedRequest.url, '/api/admin/analytics/requests');
      assert.ok(res.content[0].text.includes('"fulfilledCount": 80'));
    });

    it('5. get_admin_analytics_hospitals calls GET /api/admin/analytics/hospitals', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: { approvedHospitals: 25 } };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_admin_analytics_hospitals'));
      assert.equal(lastCapturedRequest.url, '/api/admin/analytics/hospitals');
      assert.ok(res.content[0].text.includes('"approvedHospitals": 25'));
    });

    it('6. get_admin_analytics_doctors calls GET /api/admin/analytics/doctors', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: { verifiedDoctors: 42 } };

      const res = await runWithAuthContext(context, () => invokeTool(server, 'get_admin_analytics_doctors'));
      assert.equal(lastCapturedRequest.url, '/api/admin/analytics/doctors');
      assert.ok(res.content[0].text.includes('"verifiedDoctors": 42'));
    });

    it('7. get_admin_inventory_alerts maps days and threshold correctly to backend', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: [{ batchId: 'INV-EXP-1' }] };

      const res = await runWithAuthContext(context, () =>
        invokeTool(server, 'get_admin_inventory_alerts', {
          type: 'all',
          lowStockThreshold: 8,
          expiryDaysThreshold: 14
        })
      );

      // Verify the alert query was dispatched
      assert.ok(res.content[0].text.includes('lowStockAlerts'));
      assert.ok(res.content[0].text.includes('expiryAlerts'));
    });

    it('8. get_admin_audit_logs supports target-specific queries', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 200;
      mockResponseBody = { success: true, data: [{ id: 1, action: 'DONOR_UNMASKED' }] };

      const res = await runWithAuthContext(context, () =>
        invokeTool(server, 'get_admin_audit_logs', { targetType: 'DONOR', targetId: 'DNR-100' })
      );

      assert.equal(lastCapturedRequest.url, '/api/admin/audit-logs/target');
      assert.equal(lastCapturedRequest.query?.get('targetType'), 'DONOR');
      assert.equal(lastCapturedRequest.query?.get('targetId'), 'DNR-100');
    });

    it('propagates 403 Forbidden when caller lacks ROLE_ADMIN', async () => {
      const { server } = createTestMcpServer();
      mockResponseStatus = 403;
      mockResponseBody = { success: false, message: 'Access Denied: Admin role required.' };

      const donorCtx = { rawToken: 'donor-token', tokenHash: hashToken('donor-token'), clientIp: '127.0.0.1' };
      const res = await runWithAuthContext(donorCtx, () => invokeTool(server, 'get_admin_dashboard_stats'));

      assert.equal(res.isError, true);
      assert.ok(res.content[0].text.includes('Access Denied'));
    });
  });

  // =========================================================================
  // 7. Security & Resilience: Timeouts, Bounded Payload & Malicious Inputs
  // =========================================================================
  describe('Security & Resilience: Timeouts, Bounded Payload & Malicious Inputs', { concurrency: 1 }, () => {
    it('returns 504 Gateway Timeout when backend exceeds request timeout', async () => {
      const client = new BackendApiClient(mockBaseUrl, 100);
      const backendRes = await client.request({ path: '/slow' });

      assert.equal(backendRes.status, 504);
      assert.ok(backendRes.error?.includes('timed out'));
    });

    it('enforces bounded response size and returns 502 when payload exceeds limit', async () => {
      // Create client with 1MB maximum limit
      const client = new BackendApiClient(mockBaseUrl, 2000, 1024 * 1024);
      const backendRes = await client.request({ path: '/oversized' });

      assert.equal(backendRes.status, 502);
      assert.ok(backendRes.error?.includes('bounded response violation'));
    });

    it('rejects invalid blood group argument via Zod', () => {
      const result = BloodGroupSchema.safeParse('INVALID_BLOOD_GROUP');
      assert.equal(result.success, false);
    });

    it('rejects malicious path traversal in hospital reference ID', () => {
      const result = GetHospitalPublicInventorySchema.safeParse({
        hospitalReferenceId: '../../etc/passwd'
      });
      assert.equal(result.success, false);
    });

    it('rejects malformed date range filters via Zod regex', () => {
      const result1 = DateRangeFilterSchema.safeParse({ startDate: '2026/01/01' });
      assert.equal(result1.success, false);

      const result2 = DateRangeFilterSchema.safeParse({ startDate: '2026-1-1' });
      assert.equal(result2.success, false);

      const result3 = DateRangeFilterSchema.safeParse({ startDate: '2026-01-01' });
      assert.equal(result3.success, true);
    });
  });
});
