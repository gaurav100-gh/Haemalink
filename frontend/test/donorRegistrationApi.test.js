import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';

describe('Frontend: Donor Registration API Payload Normalization & Security Tests', () => {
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

  it('1. registerDonorAccount sends allowlisted DonorAccountRegistrationDto fields to POST /donor/register and normalizes types', async () => {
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
          message: 'Donor account registered successfully',
          data: {
            donorReferenceId: 'DNR-5123',
            username: 'priya.donor',
            medicalStatus: 'UNVERIFIED',
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const response = await apiService.registerDonorAccount({
      username: '  priya.donor  ',
      email: '  priya@haemalink.org ',
      password: 'SecurePassword123!',
      confirmPassword: 'SecurePassword123!',
      fullName: '  Priya Sharma  ',
      phone: ' +91 98765 43210 ',
      age: '29',
      gender: 'Female',
      bloodGroup: ' O+ ',
      city: ' Mumbai ',
      location: ' Andheri West ',
      lastDonated: '   ',
      consentAgreed: 1,
      // Malicious / forbidden client-supplied fields that MUST be stripped:
      id: 99999,
      donorId: 88888,
      donorReferenceId: 'DNR-SPOOF',
      userId: 1,
      roles: ['ROLE_ADMIN'],
      medicalStatus: 'APPROVED',
      isVerified: true,
      availabilityStatus: 'Available Now',
    });

    assert.strictEqual(capturedMethod, 'POST');
    assert.ok(capturedUrl.endsWith('/donor/register'));

    // Exact 12 allowlisted DTO fields
    assert.deepStrictEqual(Object.keys(capturedBody).sort(), [
      'age',
      'bloodGroup',
      'city',
      'consentAgreed',
      'email',
      'fullName',
      'gender',
      'lastDonated',
      'location',
      'password',
      'phone',
      'username',
    ]);

    assert.strictEqual(capturedBody.username, 'priya.donor');
    assert.strictEqual(capturedBody.email, 'priya@haemalink.org');
    assert.strictEqual(capturedBody.password, 'SecurePassword123!');
    assert.strictEqual(capturedBody.fullName, 'Priya Sharma');
    assert.strictEqual(capturedBody.phone, '+91 98765 43210');
    assert.strictEqual(capturedBody.age, 29);
    assert.strictEqual(typeof capturedBody.age, 'number');
    assert.strictEqual(capturedBody.bloodGroup, 'O+');
    assert.strictEqual(capturedBody.city, 'Mumbai');
    assert.strictEqual(capturedBody.location, 'Andheri West');
    assert.strictEqual(capturedBody.lastDonated, null);
    assert.strictEqual(capturedBody.consentAgreed, true);
    assert.strictEqual(typeof capturedBody.consentAgreed, 'boolean');

    // Forbidden client fields must never be forwarded
    assert.strictEqual(capturedBody.id, undefined);
    assert.strictEqual(capturedBody.donorId, undefined);
    assert.strictEqual(capturedBody.donorReferenceId, undefined);
    assert.strictEqual(capturedBody.userId, undefined);
    assert.strictEqual(capturedBody.roles, undefined);
    assert.strictEqual(capturedBody.medicalStatus, undefined);
    assert.strictEqual(capturedBody.isVerified, undefined);
    assert.strictEqual(capturedBody.confirmPassword, undefined);
    assert.strictEqual(capturedBody.availabilityStatus, undefined);

    assert.strictEqual(response.data.donorReferenceId, 'DNR-5123');
    assert.strictEqual(response.data.medicalStatus, 'UNVERIFIED');
  });

  it('2. registerDonorAccount preserves valid lastDonated date and handles unparseable age cleanly', async () => {
    let capturedBody = null;

    mockFetchHandler = async (_url, options) => {
      capturedBody = JSON.parse(options.body);
      return new Response(
        JSON.stringify({ success: true, data: { donorReferenceId: 'DNR-5124', medicalStatus: 'UNVERIFIED' } }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    };

    await apiService.registerDonorAccount({
      username: 'donor_date',
      email: 'date@haemalink.org',
      password: 'Password123!',
      fullName: 'Test Donor',
      phone: '+91 99999 00000',
      age: '',
      gender: 'Male',
      bloodGroup: 'A+',
      city: 'Delhi',
      location: 'Central',
      lastDonated: ' 2026-06-15 ',
      consentAgreed: false,
    });

    assert.strictEqual(capturedBody.lastDonated, '2026-06-15');
    assert.strictEqual(capturedBody.age, null);
    assert.strictEqual(capturedBody.consentAgreed, false);
  });

  it('3. login sends usernameOrEmail matching backend LoginRequestDto', async () => {
    let capturedUrl = null;
    let capturedBody = null;

    mockFetchHandler = async (url, options) => {
      capturedUrl = url;
      capturedBody = JSON.parse(options.body);
      return new Response(
        JSON.stringify({ success: true, data: { accessToken: 'jwt-abc', user: { username: 'admin', roles: ['ROLE_ADMIN'] } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    await apiService.login('  admin  ', 'Pass123!');

    assert.ok(capturedUrl.endsWith('/auth/login'));
    assert.strictEqual(capturedBody.usernameOrEmail, 'admin');
    assert.strictEqual(capturedBody.username, undefined);
    assert.strictEqual(capturedBody.password, 'Pass123!');
  });

  it('4. updateDonorProfile and updateDonorAvailability allowlist only permitted DTO fields and strip medicalStatus', async () => {
    const calls = [];
    setAccessToken('donor-jwt');

    mockFetchHandler = async (url, options) => {
      calls.push({ url, method: options.method, body: JSON.parse(options.body) });
      return new Response(
        JSON.stringify({ success: true, data: { donorReferenceId: 'DNR-5123' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    await apiService.updateDonorProfile({
      phone: '  +91 98765 00000  ',
      city: '  Pune  ',
      location: '  Kothrud  ',
      lastDonated: '',
      medicalStatus: 'APPROVED',
      bloodGroup: 'O-',
    });

    await apiService.updateDonorAvailability({
      availabilityStatus: '  Available Now  ',
      medicalStatus: 'APPROVED',
    });

    assert.strictEqual(calls[0].method, 'PUT');
    assert.ok(calls[0].url.endsWith('/donor/profile'));
    assert.deepStrictEqual(Object.keys(calls[0].body).sort(), ['city', 'lastDonated', 'location', 'phone']);
    assert.strictEqual(calls[0].body.lastDonated, null);
    assert.strictEqual(calls[0].body.medicalStatus, undefined);
    assert.strictEqual(calls[0].body.bloodGroup, undefined);

    assert.strictEqual(calls[1].method, 'PUT');
    assert.ok(calls[1].url.endsWith('/donor/availability'));
    assert.deepStrictEqual(Object.keys(calls[1].body), ['availabilityStatus']);
    assert.strictEqual(calls[1].body.availabilityStatus, 'Available Now');
    assert.strictEqual(calls[1].body.medicalStatus, undefined);
  });

  it('5. login preserves donor phone, email, and username identifiers in usernameOrEmail and LoginPage guides all three identifiers', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');

    const sentIdentifiers = [];
    mockFetchHandler = async (_url, options) => {
      sentIdentifiers.push(JSON.parse(options.body).usernameOrEmail);
      return new Response(
        JSON.stringify({ success: true, data: { accessToken: 'jwt-donor', user: { username: 'donor1', roles: ['ROLE_DONOR'] } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    await apiService.login('  +91 98765 43210  ', 'Pass123!');
    await apiService.login('  Donor@Example.COM  ', 'Pass123!');
    await apiService.login('  donor_user  ', 'Pass123!');

    assert.deepStrictEqual(sentIdentifiers, [
      '+91 98765 43210',
      'Donor@Example.COM',
      'donor_user',
    ]);

    const loginPagePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/pages/LoginPage.jsx');
    const loginSrc = fs.readFileSync(loginPagePath, 'utf8');
    assert.ok(loginSrc.includes('Donor Email, Phone Number, or Username'), 'LoginPage donor label must advertise email, phone number, and username');
    assert.ok(loginSrc.includes('+91 98765 43210'), 'LoginPage donor placeholder must illustrate formatted phone login');
  });
});
