import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import {
  filterApprovedHospitals,
  getDoctorRegistrationAvailability,
  validateDoctorRegistrationForm,
} from '../src/utils/doctorRegistration.js';

describe('Frontend: Doctor Registration API, Payload Normalization & UI Gate Tests', () => {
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

  it('1. registerDoctorAccount sends exact 8 allowlisted DTO keys, normalizes strings/email, parses hospitalId integer, and strips spoofed fields', async () => {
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
          message: 'Doctor account registered',
          data: {
            doctorReferenceId: 'DOC-4091',
            username: 'dr.ananya',
            status: 'PENDING',
            hospitalId: 12,
            isLinked: true,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const res = await apiService.registerDoctorAccount({
      username: '  dr.ananya  ',
      email: '  Ananya.Deshmukh@Hospital.ORG  ',
      password: '  ClinicalPass123!  ',
      confirmPassword: '  ClinicalPass123!  ',
      fullName: '  Dr. Ananya Deshmukh  ',
      phone: '  +91 98765 43210  ',
      regNumber: '  MCI-2026-44120  ',
      specialization: '  Transfusion Medicine  ',
      hospitalId: '12',
      // Malicious / forbidden client-supplied fields that MUST be stripped:
      id: 99999,
      doctorId: 88888,
      doctorReferenceId: 'DOC-SPOOF',
      userId: 1,
      status: 'VERIFIED',
      roles: ['ROLE_ADMIN'],
      verifiedAt: '2026-01-01T00:00:00Z',
    });

    assert.strictEqual(capturedMethod, 'POST');
    assert.ok(capturedUrl.endsWith('/doctors/register'));

    assert.deepStrictEqual(Object.keys(capturedBody).sort(), [
      'email',
      'fullName',
      'hospitalId',
      'password',
      'phone',
      'regNumber',
      'specialization',
      'username',
    ]);

    assert.strictEqual(capturedBody.username, 'dr.ananya');
    assert.strictEqual(capturedBody.email, 'ananya.deshmukh@hospital.org');
    assert.strictEqual(capturedBody.password, '  ClinicalPass123!  ');
    assert.strictEqual(capturedBody.fullName, 'Dr. Ananya Deshmukh');
    assert.strictEqual(capturedBody.phone, '+91 98765 43210');
    assert.strictEqual(capturedBody.regNumber, 'MCI-2026-44120');
    assert.strictEqual(capturedBody.specialization, 'Transfusion Medicine');
    assert.strictEqual(capturedBody.hospitalId, 12);

    assert.strictEqual(capturedBody.confirmPassword, undefined);
    assert.strictEqual(capturedBody.id, undefined);
    assert.strictEqual(capturedBody.doctorId, undefined);
    assert.strictEqual(capturedBody.doctorReferenceId, undefined);
    assert.strictEqual(capturedBody.userId, undefined);
    assert.strictEqual(capturedBody.status, undefined);
    assert.strictEqual(capturedBody.roles, undefined);
    assert.strictEqual(capturedBody.verifiedAt, undefined);

    assert.strictEqual(res.data.doctorReferenceId, 'DOC-4091');
    assert.strictEqual(res.data.status, 'PENDING');
  });

  it('2. registerDoctorAccount rejects malformed hospitalId into null rather than NaN or partial integer', async () => {
    const captured = [];

    mockFetchHandler = async (_url, options) => {
      captured.push(JSON.parse(options.body));
      return new Response(
        JSON.stringify({ success: false, message: 'Affiliated approved hospital is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    };

    for (const badId of ['', '12abc', '0', '-5', null, undefined]) {
      await assert.rejects(
        () => apiService.registerDoctorAccount({
          username: 'doc.badhosp',
          email: 'bad@hosp.org',
          password: 'Password123!',
          fullName: 'Dr. Test',
          phone: '+91 9876543210',
          regNumber: 'MCI-1',
          specialization: 'Hematology',
          hospitalId: badId,
        }),
        (err) => err.status === 400
      );
    }

    assert.strictEqual(captured.length, 6);
    for (const payload of captured) {
      assert.strictEqual(payload.hospitalId, null);
    }
  });

  it('3. hospital-doctor API methods call /api/hospital/doctors endpoints with Bearer JWT and propagate errors', async () => {
    const calls = [];
    setAccessToken('hospital-jwt-token');

    mockFetchHandler = async (url, options) => {
      calls.push({ url, method: options.method, headers: options.headers, body: options.body ? JSON.parse(options.body) : null });

      if (url.endsWith('/hospital/doctors')) {
        return new Response(
          JSON.stringify({ success: true, data: [{ doctorReferenceId: 'DOC-1001', status: 'PENDING' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/hospital/doctors/DOC-1001/verify')) {
        return new Response(
          JSON.stringify({ success: true, data: { doctorReferenceId: 'DOC-1001', status: 'VERIFIED' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ success: false, message: 'Access Denied: You can only suspend doctors affiliated with your hospital.' }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const listRes = await apiService.getHospitalDoctors();
    assert.strictEqual(listRes.data.length, 1);
    assert.strictEqual(calls[0].method, 'GET');
    assert.strictEqual(calls[0].headers.Authorization, 'Bearer hospital-jwt-token');

    const verifyRes = await apiService.verifyHospitalDoctor('DOC-1001', '  License verified  ');
    assert.strictEqual(verifyRes.data.status, 'VERIFIED');
    assert.strictEqual(calls[1].method, 'POST');
    assert.deepStrictEqual(calls[1].body, { notes: 'License verified' });

    await assert.rejects(
      () => apiService.suspendHospitalDoctor('DOC-OTHER', 'Audit hold'),
      (err) => err.status === 403 && err.message.includes('affiliated with your hospital')
    );

    setAccessToken(null);
  });

  it('4. registration UI helpers filter strictly to APPROVED hospitals and block submission when none exist', () => {
    const mixedHospitals = [
      { id: 1, hospitalName: 'Pending Clinic', status: 'PENDING' },
      { id: 2, hospitalName: 'Approved Apex Hospital', status: 'APPROVED' },
      { id: 3, hospitalName: 'Rejected Node', status: 'REJECTED' },
      { id: 4, hospitalName: 'Suspended Node', status: 'SUSPENDED' },
    ];

    const approvedOnly = filterApprovedHospitals(mixedHospitals);
    assert.strictEqual(approvedOnly.length, 1);
    assert.strictEqual(approvedOnly[0].id, 2);

    const noApprovedAvailability = getDoctorRegistrationAvailability({
      approvedHospitals: [],
      isLoadingHospitals: false,
      hospitalsError: null,
    });
    assert.strictEqual(noApprovedAvailability.hasApprovedHospitals, false);
    assert.strictEqual(noApprovedAvailability.canSubmit, false);
    assert.ok(noApprovedAvailability.emptyStateMessage.includes('No approved hospitals'));

    const withApprovedAvailability = getDoctorRegistrationAvailability({
      approvedHospitals: approvedOnly,
      isLoadingHospitals: false,
      hospitalsError: null,
    });
    assert.strictEqual(withApprovedAvailability.hasApprovedHospitals, true);
    assert.strictEqual(withApprovedAvailability.canSubmit, true);

    // Submitting against a hospital ID outside the approved list fails validation
    const invalidHospitalForm = validateDoctorRegistrationForm({
      username: 'dr.valid',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      fullName: 'Dr. Valid Name',
      email: 'dr@hospital.org',
      phone: '+91 9876543210',
      regNumber: 'MCI-9001',
      specialization: 'Hematology',
      hospitalId: '1', // PENDING hospital ID not in approvedOnly
    }, approvedOnly);
    assert.strictEqual(invalidHospitalForm.isValid, false);
    assert.ok(invalidHospitalForm.errors.hospitalId.includes('approved hospital'));
  });
});
