import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';

describe('Frontend: Hospital Registration API Payload Normalization & Security Tests', () => {
  let apiService;
  let setAccessToken;
  let mockFetchHandler = null;
  const origFetch = globalThis.fetch;

  before(async () => {
    globalThis.fetch = async (...args) => {
      if (mockFetchHandler) {
        return mockFetchHandler(...args);
      }
      return origFetch(...args);
    };

    const apiModule = await import('../src/services/api.js');
    apiService = apiModule.apiService;
    setAccessToken = apiModule.setAccessToken;
  });

  after(() => {
    setAccessToken(null);
    globalThis.fetch = origFetch;
  });

  it('1. registerHospitalAccount sends allowlisted HospitalAccountRegistrationDto fields to POST /hospital/register and normalizes values', async () => {
    let capturedUrl = null;
    let capturedMethod = null;
    let capturedBody = null;

    setAccessToken(null);

    mockFetchHandler = async (url, options) => {
      capturedUrl = url;
      capturedMethod = options.method;
      capturedBody = JSON.parse(options.body);

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Hospital account registered successfully',
          data: {
            hospitalReferenceId: 'HSP-9021',
            username: 'max.mumbai.hospital',
            status: 'PENDING',
            isLinked: true,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const response = await apiService.registerHospitalAccount({
      username: '  max.mumbai.hospital  ',
      email: '  Transfusion@Hospital.ORG ',
      password: '  HospitalPass123!  ',
      confirmPassword: '  HospitalPass123!  ',
      hospitalName: '  Max Super Specialty Hospital  ',
      regNumber: '  REG-MH-2026-9912  ',
      phone: '  +91 22 2780 1122  ',
      address: '  Plot 12, Sector 23, Health City  ',
      city: '  Mumbai  ',
      contactPerson: '  Dr. Sudhir Kulkarni  ',
      hospitalType: '  Multi-Specialty Private Tertiary  ',
      bloodBankAvailable: 1,
      // Malicious / forbidden client-supplied fields that MUST be stripped:
      id: 99999,
      hospitalId: 88888,
      hospitalReferenceId: 'HSP-SPOOF',
      userId: 1,
      status: 'APPROVED',
      roles: ['ROLE_ADMIN'],
      reviewedAt: '2026-01-01T00:00:00Z',
      reviewerNotes: 'Self approved',
    });

    assert.strictEqual(capturedMethod, 'POST');
    assert.ok(capturedUrl.endsWith('/hospital/register'));

    // Exact 11 allowlisted DTO fields
    assert.deepStrictEqual(Object.keys(capturedBody).sort(), [
      'address',
      'bloodBankAvailable',
      'city',
      'contactPerson',
      'email',
      'hospitalName',
      'hospitalType',
      'password',
      'phone',
      'regNumber',
      'username',
    ]);

    assert.strictEqual(capturedBody.username, 'max.mumbai.hospital');
    assert.strictEqual(capturedBody.email, 'transfusion@hospital.org');
    assert.strictEqual(capturedBody.password, '  HospitalPass123!  ');
    assert.strictEqual(capturedBody.hospitalName, 'Max Super Specialty Hospital');
    assert.strictEqual(capturedBody.regNumber, 'REG-MH-2026-9912');
    assert.strictEqual(capturedBody.phone, '+91 22 2780 1122');
    assert.strictEqual(capturedBody.address, 'Plot 12, Sector 23, Health City');
    assert.strictEqual(capturedBody.city, 'Mumbai');
    assert.strictEqual(capturedBody.contactPerson, 'Dr. Sudhir Kulkarni');
    assert.strictEqual(capturedBody.hospitalType, 'Multi-Specialty Private Tertiary');
    assert.strictEqual(capturedBody.bloodBankAvailable, true);

    assert.strictEqual(capturedBody.confirmPassword, undefined);
    assert.strictEqual(capturedBody.id, undefined);
    assert.strictEqual(capturedBody.hospitalId, undefined);
    assert.strictEqual(capturedBody.hospitalReferenceId, undefined);
    assert.strictEqual(capturedBody.userId, undefined);
    assert.strictEqual(capturedBody.status, undefined);
    assert.strictEqual(capturedBody.roles, undefined);
    assert.strictEqual(capturedBody.reviewedAt, undefined);
    assert.strictEqual(capturedBody.reviewerNotes, undefined);

    assert.strictEqual(response.data.hospitalReferenceId, 'HSP-9021');
    assert.strictEqual(response.data.status, 'PENDING');
  });

  it('2. registerHospitalAccount preserves explicit bloodBankAvailable=false and defaults undefined to true', async () => {
    const capturedPayloads = [];

    mockFetchHandler = async (_url, options) => {
      capturedPayloads.push(JSON.parse(options.body));
      return new Response(
        JSON.stringify({
          success: true,
          data: { hospitalReferenceId: 'HSP-9022', status: 'PENDING' },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    };

    await apiService.registerHospitalAccount({
      username: 'clinic.nobank',
      email: 'clinic@haemalink.org',
      password: 'Password123!',
      hospitalName: 'City Emergency Clinic',
      regNumber: 'REG-001',
      phone: '+91 9876543210',
      address: '10 Main Road',
      city: 'Pune',
      contactPerson: 'Dr. A. Mehta',
      hospitalType: 'Trauma & Emergency Care Center',
      bloodBankAvailable: false,
    });

    await apiService.registerHospitalAccount({
      username: 'clinic.defaultbank',
      email: 'clinic2@haemalink.org',
      password: 'Password123!',
      hospitalName: 'Central Trauma Wing',
      regNumber: 'REG-002',
      phone: '+91 9876543211',
      address: '20 Main Road',
      city: 'Pune',
      contactPerson: 'Dr. B. Mehta',
      hospitalType: 'Trauma & Emergency Care Center',
    });

    assert.strictEqual(capturedPayloads[0].bloodBankAvailable, false);
    assert.strictEqual(capturedPayloads[1].bloodBankAvailable, true);
  });

  it('3. registerHospitalAccount propagates backend 400 duplicate/validation errors cleanly', async () => {
    mockFetchHandler = async () => new Response(
      JSON.stringify({
        success: false,
        message: "Username 'existing.hosp' is already taken.",
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );

    await assert.rejects(
      () => apiService.registerHospitalAccount({
        username: 'existing.hosp',
        email: 'dup@hospital.org',
        password: 'Password123!',
        hospitalName: 'Duplicate Hospital',
        regNumber: 'REG-DUP-1',
        phone: '+91 9876543210',
        address: '1 Street',
        city: 'Mumbai',
        contactPerson: 'Dr. Test',
        hospitalType: 'Multi-Specialty Private Tertiary',
      }),
      (err) => err.status === 400 && err.message.includes('already taken')
    );
  });

  it('4. updateHospitalProfile sends allowlisted HospitalUpdateRequestDto fields (phone, address, contactPerson, bloodBankAvailable)', async () => {
    let capturedUrl = null;
    let capturedMethod = null;
    let capturedBody = null;
    let capturedHeaders = null;

    setAccessToken('hosp-jwt-token');

    mockFetchHandler = async (url, options) => {
      capturedUrl = url;
      capturedMethod = options.method;
      capturedHeaders = options.headers;
      capturedBody = JSON.parse(options.body);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            hospitalReferenceId: 'HSP-9021',
            phone: '+91 22 4555 8899',
            hospitalType: 'Multi-Specialty Private Tertiary',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const res = await apiService.updateHospitalProfile({
      phone: '  +91 22 4555 8899  ',
      contactPhone: '+91 00 0000 0000',
      address: '  Wing C, 4th Floor  ',
      contactPerson: '  Dr. A. Deshmukh  ',
      bloodBankAvailable: 0,
      status: 'APPROVED',
      hospitalType: 'Spoofed Type',
    });

    assert.strictEqual(capturedMethod, 'PUT');
    assert.ok(capturedUrl.endsWith('/hospital/profile'));
    assert.strictEqual(capturedHeaders.Authorization, 'Bearer hosp-jwt-token');
    assert.deepStrictEqual(Object.keys(capturedBody).sort(), [
      'address',
      'bloodBankAvailable',
      'contactPerson',
      'phone',
    ]);
    assert.strictEqual(capturedBody.phone, '+91 22 4555 8899');
    assert.strictEqual(capturedBody.contactPhone, undefined);
    assert.strictEqual(capturedBody.address, 'Wing C, 4th Floor');
    assert.strictEqual(capturedBody.contactPerson, 'Dr. A. Deshmukh');
    assert.strictEqual(capturedBody.bloodBankAvailable, false);
    assert.strictEqual(res.data.hospitalType, 'Multi-Specialty Private Tertiary');
  });
});
