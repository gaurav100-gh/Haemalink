/**
 * Reusable API Service for HaemaLink React Frontend
 * Connects to Spring Boot Backend at http://localhost:8080
 */

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || 'http://localhost:8080/api';

/**
 * Helper to process fetch responses and extract structured backend errors
 */
async function handleResponse(response) {
  let data;
  const contentType = response.headers.get('content-type');

  if (contentType && contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    try {
      const text = await response.text();
      data = { message: text };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errorMessage = data?.message || `Request failed with HTTP status ${response.status}`;
    const error = new Error(errorMessage);
    error.status = response.status;
    error.fieldErrors = data?.errors || null;
    error.rawResponse = data;
    throw error;
  }

  return data;
}

/**
 * In-memory access token storage (kept exclusively in React / module memory,
 * NEVER written to localStorage, sessionStorage, or URLs).
 */
let inMemoryAccessToken = null;
let refreshPromise = null;
let authExpiredListener = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setOnAuthExpired(callback) {
  authExpiredListener = callback;
}

const originalFetch = (typeof window !== 'undefined' ? window.fetch.bind(window) : globalThis.fetch);

/**
 * Executes a single token refresh request using the HttpOnly cookie.
 * Clears in-memory access token and notifies listener on failure.
 */
async function executeTokenRefresh() {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  try {
    const response = await originalFetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers,
      credentials: 'include',
    });
    const res = await handleResponse(response);
    if (res?.data?.accessToken) {
      setAccessToken(res.data.accessToken);
      return res;
    }
    throw new Error('Refresh response missing access token');
  } catch (err) {
    setAccessToken(null);
    if (typeof authExpiredListener === 'function') {
      try {
        authExpiredListener();
      } catch {
        // Ignore listener error
      }
    }
    throw err;
  }
}

/**
 * Module-scoped fetch wrapper that transparently intercepts 401 Unauthorized responses,
 * deduplicates concurrent refresh calls into a single shared operation,
 * retries the original request at most once with the fresh token,
 * and clears authentication state if refresh fails.
 */
async function fetch(url, options = {}, isRetry = false) {
  const opts = { ...options };
  opts.headers = { ...(opts.headers || {}) };

  // Attach latest in-memory token if not explicitly provided
  if (inMemoryAccessToken && !opts.headers['Authorization']) {
    opts.headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  const response = await originalFetch(url, opts);

  // Check if this endpoint should bypass automatic 401 refresh
  const urlStr = typeof url === 'string' ? url : (url?.url || '');
  const isAuthEntrypoint = urlStr.includes('/auth/login') ||
    urlStr.includes('/auth/refresh') ||
    urlStr.includes('/auth/bootstrap-admin');

  if (response.status === 401 && !isRetry && !isAuthEntrypoint) {
    try {
      if (!refreshPromise) {
        refreshPromise = executeTokenRefresh().finally(() => {
          refreshPromise = null;
        });
      }
      await refreshPromise;

      // Update Authorization header with the refreshed access token
      const retryHeaders = { ...opts.headers };
      if (inMemoryAccessToken) {
        retryHeaders['Authorization'] = `Bearer ${inMemoryAccessToken}`;
      } else {
        delete retryHeaders['Authorization'];
      }

      // Retry the original request exactly once
      return fetch(url, { ...opts, headers: retryHeaders }, true);
    } catch {
      // Refresh failed; return original 401 response so handleResponse throws structured error
      return response;
    }
  }

  return response;
}

/**
 * Standard fetch options with application/json header
 */
function defaultHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  if (inMemoryAccessToken) {
    headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }
  return headers;
}

/**
 * Headers for administrative endpoints.
 * Strictly relies on the in-memory JWT access token (ROLE_ADMIN); shared X-Admin-Key
 * headers are permanently retired and never emitted by the frontend.
 */
function adminHeaders() {
  return defaultHeaders();
}

export const apiService = {
  /**
   * Health Check
   */
  async checkHealth() {
    const response = await fetch(`${API_BASE_URL}/health`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Register a new volunteer blood donor
   * @param {Object} donorData - { fullName, email, phone, age, gender, bloodGroup, city, location, lastDonated, availabilityStatus, consentAgreed }
   */
  async registerDonor(donorData) {
    const payload = {
      fullName: donorData.fullName?.trim() || '',
      email: donorData.email?.trim() || '',
      phone: donorData.phone?.trim() || '',
      age: parseInt(donorData.age, 10),
      gender: donorData.gender || 'Male',
      bloodGroup: donorData.bloodGroup || 'O+',
      city: donorData.city || 'Mumbai',
      location: donorData.location?.trim() || '',
      lastDonated: donorData.lastDonated || null,
      availabilityStatus: donorData.availabilityStatus || 'Available Now',
      consentAgreed: Boolean(donorData.consentAgreed),
    };

    const response = await fetch(`${API_BASE_URL}/donors`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Fetch all registered donors from backend
   */
  async getDonors() {
    const response = await fetch(`${API_BASE_URL}/donors`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Fetch only donors approved by a VERIFIED doctor (at an APPROVED hospital where
   * affiliated) AND currently Available Now. Supports backend filter query parameters.
   * Eligibility is decided strictly by the backend, never by this client.
   */
  async getEligibleDonors(filters = {}) {
    const params = new URLSearchParams();
    if (filters?.bloodGroup && filters.bloodGroup !== 'ALL') {
      params.set('bloodGroup', String(filters.bloodGroup).trim());
    }
    if (filters?.city && filters.city !== 'ALL') {
      params.set('city', String(filters.city).trim());
    }
    if (filters?.location && String(filters.location).trim() !== '') {
      params.set('location', String(filters.location).trim());
    }
    if (filters?.availability && filters.availability !== 'ALL') {
      params.set('availability', String(filters.availability).trim());
    }
    const qs = params.toString();
    const response = await fetch(`${API_BASE_URL}/donors/eligible${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Fetch single donor by DB ID
   */
  async getDonorById(id) {
    const response = await fetch(`${API_BASE_URL}/donors/${id}`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Register a new hospital / blood bank partner
   * @param {Object} hospitalData - { hospitalName, regNumber, email, phone, address, city, contactPerson, hospitalType }
   */
  async registerHospital(hospitalData) {
    const payload = {
      hospitalName: hospitalData.hospitalName?.trim() || '',
      regNumber: hospitalData.regNumber?.trim() || '',
      email: hospitalData.email?.trim() || '',
      phone: hospitalData.phone?.trim() || '',
      address: hospitalData.address?.trim() || '',
      city: hospitalData.city || 'Mumbai',
      contactPerson: hospitalData.contactPerson?.trim() || '',
      hospitalType: hospitalData.hospitalType || 'Multi-Specialty Private Tertiary',
    };

    const response = await fetch(`${API_BASE_URL}/hospitals`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Fetch all registered hospitals from backend
   */
  async getHospitals() {
    const response = await fetch(`${API_BASE_URL}/hospitals`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Fetch live aggregate counts for the dashboard command center
   */
  async getDashboardStats() {
    const response = await fetch(`${API_BASE_URL}/dashboard/stats`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Create an emergency blood request
   * @param {Object} requestData - { patientName, bloodGroup, unitsRequired, hospitalName, city, location, contactNumber, requiredDate, priority, notes }
   */
  async createBloodRequest(requestData) {
    const payload = {
      patientName: requestData.patientName?.trim() || '',
      bloodGroup: requestData.bloodGroup || 'O-',
      unitsRequired: parseInt(requestData.unitsRequired, 10),
      hospitalName: requestData.hospitalName?.trim() || '',
      city: requestData.city || 'Mumbai',
      location: requestData.location?.trim() || '',
      contactNumber: requestData.contactNumber?.trim() || '',
      requiredDate: requestData.requiredDate || new Date().toISOString().split('T')[0],
      priority: requestData.priority || 'CRITICAL - STAT (Immediate)',
      notes: requestData.notes?.trim() || '',
    };

    const response = await fetch(`${API_BASE_URL}/requests`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Fetch all blood requests from backend
   */
  async getBloodRequests() {
    const response = await fetch(`${API_BASE_URL}/requests`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Fetch single blood request by DB ID
   */
  async getBloodRequestById(id) {
    const response = await fetch(`${API_BASE_URL}/requests/${id}`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Phase 4.3: Doctor Portal & Clinical Verification Endpoints
   */

  /**
   * Fetch current authenticated doctor's profile and account linking status
   */
  async getDoctorProfile() {
    const response = await fetch(`${API_BASE_URL}/doctors/profile`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Securely link doctor user account to an existing clinician record using official credentials
   * @param {Object} linkData - { doctorReferenceId, regNumber, email, phone }
   */
  async linkDoctorAccount(linkData) {
    const response = await fetch(`${API_BASE_URL}/doctors/link-account`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify({
        doctorReferenceId: linkData.doctorReferenceId?.trim() || '',
        regNumber: linkData.regNumber?.trim() || '',
        email: linkData.email?.trim() || '',
        phone: linkData.phone?.trim() || '',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Register a new clinician account and clinical profile
   * @param {Object} regData - { username, email, password, fullName, phone, regNumber, specialization, hospitalId }
   */
  async registerDoctorAccount(regData) {
    const rawHospitalId = regData?.hospitalId;
    let parsedHospitalId = null;
    if (typeof rawHospitalId === 'number') {
      parsedHospitalId = Number.isInteger(rawHospitalId) && rawHospitalId > 0 ? rawHospitalId : null;
    } else if (typeof rawHospitalId === 'string' && /^[1-9][0-9]*$/.test(rawHospitalId.trim())) {
      parsedHospitalId = Number.parseInt(rawHospitalId.trim(), 10);
    }

    const payload = {
      username: typeof regData?.username === 'string' ? regData.username.trim() : '',
      email: typeof regData?.email === 'string' ? regData.email.trim().toLowerCase() : '',
      password: typeof regData?.password === 'string' ? regData.password : '',
      fullName: typeof regData?.fullName === 'string' ? regData.fullName.trim() : '',
      phone: typeof regData?.phone === 'string' ? regData.phone.trim() : '',
      regNumber: typeof regData?.regNumber === 'string' ? regData.regNumber.trim() : '',
      specialization: typeof regData?.specialization === 'string' ? regData.specialization.trim() : '',
      hospitalId: parsedHospitalId,
    };

    const response = await fetch(`${API_BASE_URL}/doctors/register`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Fetch pending donor verification queue for authenticated and verified doctor
   */
  async getVerificationQueue(adminKey) {
    const headers = adminKey ? adminHeaders(adminKey) : defaultHeaders();
    const response = await fetch(`${API_BASE_URL}/doctors/verification-queue`, {
      method: 'GET',
      headers,
    });
    return handleResponse(response);
  },

  /**
   * Record a medical verification decision.
   * Can be called with (donorReferenceId, decision, notes) using JWT authentication,
   * or legacy (adminKey, doctorReferenceId, donorReferenceId, decision, notes).
   * @param {string} decision - APPROVED | REJECTED | DEFERRED
   */
  async submitDonorVerification(arg1, arg2, arg3, arg4, arg5) {
    let url;
    let headers;
    let decision;
    let notes;

    if (arg5 !== undefined) {
      // Legacy 5-arg signature: (adminKey, doctorReferenceId, donorReferenceId, decision, notes)
      const adminKey = arg1;
      const doctorReferenceId = arg2;
      const donorReferenceId = arg3;
      decision = arg4;
      notes = arg5;
      headers = adminHeaders(adminKey);
      url = `${API_BASE_URL}/doctors/${encodeURIComponent(doctorReferenceId)}/donors/${encodeURIComponent(donorReferenceId)}/verification`;
    } else if (arg4 !== undefined) {
      // 4-arg signature: (doctorReferenceId, donorReferenceId, decision, notes)
      const doctorReferenceId = arg1;
      const donorReferenceId = arg2;
      decision = arg3;
      notes = arg4;
      headers = defaultHeaders();
      url = `${API_BASE_URL}/doctors/${encodeURIComponent(doctorReferenceId)}/donors/${encodeURIComponent(donorReferenceId)}/verification`;
    } else {
      // 3-arg signature: (donorReferenceId, decision, notes)
      const donorReferenceId = arg1;
      decision = arg2;
      notes = arg3;
      headers = defaultHeaders();
      url = `${API_BASE_URL}/doctors/donors/${encodeURIComponent(donorReferenceId)}/verification`;
    }

    const trimmedNotes = typeof notes === 'string' ? notes.trim() : '';
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        decision,
        notes: trimmedNotes === '' ? null : trimmedNotes,
      }),
    });
    return handleResponse(response);
  },

  /* =========================================================================
   * Phase 4.4: Hospital Portal & Institutional Management Endpoints
   * ========================================================================= */

  /**
   * Fetch current authenticated hospital's profile and accreditation status
   */
  async getHospitalProfile() {
    const response = await fetch(`${API_BASE_URL}/hospital/profile`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Update permitted hospital contact and operational information
   */
  async updateHospitalProfile(data) {
    const payload = {
      phone: typeof data?.phone === 'string' ? data.phone.trim() : '',
      address: typeof data?.address === 'string' ? data.address.trim() : '',
      contactPerson: typeof data?.contactPerson === 'string' ? data.contactPerson.trim() : '',
      ...(data?.bloodBankAvailable !== undefined
        ? { bloodBankAvailable: Boolean(data.bloodBankAvailable) }
        : {}),
    };

    const response = await fetch(`${API_BASE_URL}/hospital/profile`, {
      method: 'PUT',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Securely link hospital user account to an existing unlinked institutional record
   */
  async linkHospitalAccount(linkData) {
    const response = await fetch(`${API_BASE_URL}/hospital/link-account`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify({
        hospitalReferenceId: linkData.hospitalReferenceId?.trim() || '',
        regNumber: linkData.regNumber?.trim() || '',
        email: linkData.email?.trim() || '',
        phone: linkData.phone?.trim() || '',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Register a new institutional hospital account
   */
  async registerHospitalAccount(regData) {
    const payload = {
      username: typeof regData?.username === 'string' ? regData.username.trim() : '',
      email: typeof regData?.email === 'string' ? regData.email.trim().toLowerCase() : '',
      password: typeof regData?.password === 'string' ? regData.password : '',
      hospitalName: typeof regData?.hospitalName === 'string' ? regData.hospitalName.trim() : '',
      regNumber: typeof regData?.regNumber === 'string' ? regData.regNumber.trim() : '',
      phone: typeof regData?.phone === 'string' ? regData.phone.trim() : '',
      address: typeof regData?.address === 'string' ? regData.address.trim() : '',
      city: typeof regData?.city === 'string' ? regData.city.trim() : '',
      contactPerson: typeof regData?.contactPerson === 'string' ? regData.contactPerson.trim() : '',
      hospitalType: typeof regData?.hospitalType === 'string' ? regData.hospitalType.trim() : '',
      bloodBankAvailable: regData?.bloodBankAvailable !== undefined
        ? Boolean(regData.bloodBankAvailable)
        : true,
    };

    const response = await fetch(`${API_BASE_URL}/hospital/register`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Fetch inventory batches owned exclusively by this hospital
   */
  async getHospitalInventory(params = {}) {
    const query = new URLSearchParams();
    if (params.bloodGroup && params.bloodGroup !== 'ALL') query.append('bloodGroup', params.bloodGroup);
    if (params.componentType && params.componentType !== 'ALL') query.append('componentType', params.componentType);
    if (params.status && params.status !== 'ALL') query.append('status', params.status);

    const queryString = query.toString() ? `?${query.toString()}` : '';
    const response = await fetch(`${API_BASE_URL}/hospital/inventory${queryString}`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Fetch inventory summary metrics exclusively for this hospital
   */
  async getHospitalInventorySummary(lowStockThreshold = 5) {
    const response = await fetch(`${API_BASE_URL}/hospital/inventory/summary?lowStockThreshold=${lowStockThreshold}`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Create a new blood inventory batch for this hospital
   */
  async createHospitalInventory(batchData) {
    const response = await fetch(`${API_BASE_URL}/hospital/inventory`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(batchData),
    });
    return handleResponse(response);
  },

  /**
   * Update permitted details for a hospital-owned batch
   */
  async updateHospitalInventory(referenceId, batchData) {
    const response = await fetch(`${API_BASE_URL}/hospital/inventory/${encodeURIComponent(referenceId)}`, {
      method: 'PUT',
      headers: defaultHeaders(),
      body: JSON.stringify(batchData),
    });
    return handleResponse(response);
  },

  /**
   * Record audited stock adjustment on a hospital-owned batch
   */
  async adjustHospitalStock(referenceId, adjustmentData) {
    const response = await fetch(`${API_BASE_URL}/hospital/inventory/${encodeURIComponent(referenceId)}/adjust-stock`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(adjustmentData),
    });
    return handleResponse(response);
  },

  /**
   * Transition inventory status on a hospital-owned batch
   */
  async updateHospitalInventoryStatus(referenceId, statusData) {
    const response = await fetch(`${API_BASE_URL}/hospital/inventory/${encodeURIComponent(referenceId)}/status`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(statusData),
    });
    return handleResponse(response);
  },

  /**
   * Biohazard disposal / discard workflow for a hospital-owned batch
   */
  async discardHospitalInventory(referenceId, discardData) {
    const response = await fetch(`${API_BASE_URL}/hospital/inventory/${encodeURIComponent(referenceId)}/discard`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(discardData),
    });
    return handleResponse(response);
  },

  /**
   * Fetch blood requests relevant to this hospital
   */
  async getHospitalRequests() {
    const response = await fetch(`${API_BASE_URL}/hospital/requests`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Update status of a request owned by/assigned to this hospital
   */
  async updateHospitalRequestStatus(ticketId, statusData) {
    const response = await fetch(`${API_BASE_URL}/hospital/requests/${encodeURIComponent(ticketId)}/status`, {
      method: 'PATCH',
      headers: defaultHeaders(),
      body: JSON.stringify(statusData),
    });
    return handleResponse(response);
  },

  /**
   * Fetch activity and audit log for this hospital
   */
  async getHospitalActivity() {
    const response = await fetch(`${API_BASE_URL}/hospital/activity`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Fetch doctors affiliated with this authenticated hospital
   */
  async getHospitalDoctors() {
    const response = await fetch(`${API_BASE_URL}/hospital/doctors`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Verify a PENDING affiliated doctor (requires APPROVED hospital)
   */
  async verifyHospitalDoctor(doctorReferenceId, notes) {
    const trimmedNotes = typeof notes === 'string' ? notes.trim() : '';
    const response = await fetch(`${API_BASE_URL}/hospital/doctors/${encodeURIComponent(doctorReferenceId)}/verify`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify({
        notes: trimmedNotes === '' ? null : trimmedNotes,
      }),
    });
    return handleResponse(response);
  },

  /**
   * Suspend an affiliated doctor (requires APPROVED hospital)
   */
  async suspendHospitalDoctor(doctorReferenceId, reason) {
    const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
    const response = await fetch(`${API_BASE_URL}/hospital/doctors/${encodeURIComponent(doctorReferenceId)}/suspend`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify({
        reason: trimmedReason === '' ? null : trimmedReason,
      }),
    });
    return handleResponse(response);
  },

  /* =========================================================================
   * Phase 4.5: Donor Portal & Self-Service Availability Endpoints
   * ========================================================================= */

  /**
   * Fetch current authenticated donor's profile, availability, and medical status
   */
  async getDonorProfile() {
    const response = await fetch(`${API_BASE_URL}/donor/profile`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Update permitted donor personal contact information
   */
  async updateDonorProfile(data) {
    const trimmedLastDonated =
      typeof data?.lastDonated === 'string' ? data.lastDonated.trim() : '';
    const payload = {
      phone: typeof data?.phone === 'string' ? data.phone.trim() : '',
      city: typeof data?.city === 'string' ? data.city.trim() : '',
      location: typeof data?.location === 'string' ? data.location.trim() : '',
      lastDonated: trimmedLastDonated ? trimmedLastDonated : null,
    };
    const response = await fetch(`${API_BASE_URL}/donor/profile`, {
      method: 'PUT',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Request OTP to verify ownership of an existing unlinked donor record
   */
  async requestDonorLinkOtp(data) {
    const response = await fetch(`${API_BASE_URL}/donor/link-account/request-otp`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  /**
   * Submit OTP to complete account linking for unlinked donor record
   */
  async verifyDonorLinkOtp(data) {
    const response = await fetch(`${API_BASE_URL}/donor/link-account/verify-otp`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  /**
   * Update donor availability status (Available Now, Available this Weekend, Temporarily Unavailable)
   */
  async updateDonorAvailability(data) {
    const payload = {
      availabilityStatus: typeof data?.availabilityStatus === 'string' ? data.availabilityStatus.trim() : '',
    };
    const response = await fetch(`${API_BASE_URL}/donor/availability`, {
      method: 'PUT',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /**
   * Fetch emergency blood requests relevant to this donor (matching blood group)
   */
  async getDonorRequests() {
    const response = await fetch(`${API_BASE_URL}/donor/requests`, {
      method: 'GET',
      headers: defaultHeaders(),
    });
    return handleResponse(response);
  },

  /**
   * Register a new volunteer donor account (User ROLE_DONOR + UNVERIFIED Donor profile).
   * Explicitly allowlists DonorAccountRegistrationDto fields and strips client-supplied
   * IDs, roles, or medical verification statuses.
   */
  async registerDonorAccount(regData) {
    const parsedAge = Number.parseInt(regData?.age, 10);
    const trimmedLastDonated =
      typeof regData?.lastDonated === 'string' ? regData.lastDonated.trim() : '';

    const payload = {
      username: typeof regData?.username === 'string' ? regData.username.trim() : '',
      email: typeof regData?.email === 'string' ? regData.email.trim() : '',
      password: typeof regData?.password === 'string' ? regData.password : '',
      fullName: typeof regData?.fullName === 'string' ? regData.fullName.trim() : '',
      phone: typeof regData?.phone === 'string' ? regData.phone.trim() : '',
      age: Number.isNaN(parsedAge) ? null : parsedAge,
      gender: typeof regData?.gender === 'string' ? regData.gender : 'Male',
      bloodGroup: typeof regData?.bloodGroup === 'string' ? regData.bloodGroup.trim() : 'O+',
      city: typeof regData?.city === 'string' ? regData.city.trim() : 'Mumbai',
      location: typeof regData?.location === 'string' ? regData.location.trim() : '',
      lastDonated: trimmedLastDonated ? trimmedLastDonated : null,
      consentAgreed: Boolean(regData?.consentAgreed),
    };

    const response = await fetch(`${API_BASE_URL}/donor/register`, {
      method: 'POST',
      headers: defaultHeaders(),
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  /* =========================================================================
   * Phase 3: Super Admin Governance & Telemetry Endpoints
   * ========================================================================= */

  /**
   * Fetch aggregate platform statistics for Super Admin dashboard
   */
  async getAdminStats(adminKey) {
    const response = await fetch(`${API_BASE_URL}/admin/dashboard/stats`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Fetch hospitals for admin review (supports optional status filter)
   */
  async getAdminHospitals(adminKey, status) {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/hospitals${query}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Review hospital (APPROVED or REJECTED)
   */
  async reviewAdminHospital(adminKey, hospitalRefId, { decision, notes, operatorName }) {
    const response = await fetch(`${API_BASE_URL}/admin/hospitals/${encodeURIComponent(hospitalRefId)}/review`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        decision,
        notes: notes?.trim() || null,
        operatorName: operatorName?.trim() || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Suspend an approved hospital
   */
  async suspendAdminHospital(adminKey, hospitalRefId, { reason, operatorName }) {
    const response = await fetch(`${API_BASE_URL}/admin/hospitals/${encodeURIComponent(hospitalRefId)}/suspend`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        reason: reason?.trim() || 'Suspended by administrator',
        operatorName: operatorName?.trim() || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Reinstate a suspended hospital to approved status
   */
  async reinstateAdminHospital(adminKey, hospitalRefId, { notes, operatorName }) {
    const response = await fetch(`${API_BASE_URL}/admin/hospitals/${encodeURIComponent(hospitalRefId)}/reinstate`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        notes: notes?.trim() || 'Reinstated by administrator',
        operatorName: operatorName?.trim() || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Fetch doctors for admin governance (supports optional status filter)
   */
  async getAdminDoctors(adminKey, status) {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/doctors${query}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Verify a doctor
   */
  async verifyAdminDoctor(adminKey, doctorRefId, { notes, operatorName }) {
    const response = await fetch(`${API_BASE_URL}/admin/doctors/${encodeURIComponent(doctorRefId)}/verify`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        notes: notes?.trim() || 'Verified credentials and license',
        operatorName: operatorName?.trim() || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Suspend a verified doctor
   */
  async suspendAdminDoctor(adminKey, doctorRefId, { reason, operatorName }) {
    const response = await fetch(`${API_BASE_URL}/admin/doctors/${encodeURIComponent(doctorRefId)}/suspend`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        reason: reason?.trim() || 'Suspended by administrator',
        operatorName: operatorName?.trim() || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Reinstate a doctor to verified status
   */
  async reinstateAdminDoctor(adminKey, doctorRefId, { notes, operatorName }) {
    const response = await fetch(`${API_BASE_URL}/admin/doctors/${encodeURIComponent(doctorRefId)}/reinstate`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        notes: notes?.trim() || 'Reinstated by administrator',
        operatorName: operatorName?.trim() || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Fetch donors with masked contact information
   */
  async getAdminDonors(adminKey, medicalStatus) {
    const query = medicalStatus ? `?medicalStatus=${encodeURIComponent(medicalStatus)}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/donors${query}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Reveal donor contact details with required clinical/administrative justification
   */
  async revealAdminDonorContact(adminKey, donorRefId, { operatorName, reason }) {
    const response = await fetch(`${API_BASE_URL}/admin/donors/${encodeURIComponent(donorRefId)}/reveal-contact`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        operatorName: operatorName?.trim() || 'Super Admin',
        reason: reason?.trim() || '',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Fetch clinical verification history for a donor
   */
  async getAdminDonorAuditTrail(adminKey, donorRefId) {
    const response = await fetch(`${API_BASE_URL}/admin/donors/${encodeURIComponent(donorRefId)}/audit-trail`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Fetch blood requests for admin triage
   */
  async getAdminBloodRequests(adminKey, status) {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/requests${query}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Update blood request status or priority
   */
  async updateAdminBloodRequest(adminKey, ticketId, { status, priority, notes, adminNotes, operatorName }) {
    const response = await fetch(`${API_BASE_URL}/admin/requests/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        status: status || null,
        priority: priority || null,
        notes: (notes || adminNotes || '')?.trim() || null,
        operatorName: operatorName?.trim() || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  /**
   * Fetch immutable audit logs
   */
  async getAdminAuditLogs(adminKey) {
    const response = await fetch(`${API_BASE_URL}/admin/audit-logs`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Fetch platform settings
   */
  async getAdminSettings(adminKey) {
    const response = await fetch(`${API_BASE_URL}/admin/settings`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Update platform setting
   */
  async updateAdminSetting(adminKey, { settingKey, settingValue, description, operatorName, updatedBy }) {
    const response = await fetch(`${API_BASE_URL}/admin/settings`, {
      method: 'PUT',
      headers: adminHeaders(adminKey),
      body: JSON.stringify({
        settingKey,
        settingValue,
        description: description?.trim() || null,
        operatorName: (operatorName || updatedBy || 'Super Admin')?.trim(),
      }),
    });
    return handleResponse(response);
  },

  /**
   * Reports & Analytics APIs (Phase 3.3 Read-Only)
   */
  async getAdminAnalyticsSummary(adminKey, { startDate, endDate } = {}) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/analytics/summary${queryString}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async getAdminAnalyticsDonors(adminKey, { startDate, endDate } = {}) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/analytics/donors${queryString}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async getAdminAnalyticsRequests(adminKey, { startDate, endDate } = {}) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/analytics/requests${queryString}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async getAdminAnalyticsHospitals(adminKey, { startDate, endDate } = {}) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/analytics/hospitals${queryString}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async getAdminAnalyticsDoctors(adminKey, { startDate, endDate } = {}) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const response = await fetch(`${API_BASE_URL}/admin/analytics/doctors${queryString}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /**
   * Blood Bank Inventory APIs (Phase 3.3 Stage 4)
   */
  async getAdminInventory(adminKey, { hospitalRef, bloodGroup, componentType, status, expiringSoon, expiringWithinDays } = {}) {
    const params = new URLSearchParams();
    if (hospitalRef) params.append('hospitalRef', hospitalRef);
    if (bloodGroup && bloodGroup !== 'ALL') params.append('bloodGroup', bloodGroup);
    if (componentType && componentType !== 'ALL') params.append('componentType', componentType);
    if (status && status !== 'ALL') params.append('status', status);
    if (expiringSoon !== undefined && expiringSoon !== null && expiringSoon !== '') params.append('expiringSoon', expiringSoon);
    if (expiringWithinDays) params.append('expiringWithinDays', expiringWithinDays);
    const queryString = params.toString() ? `?${params.toString()}` : '';

    const response = await fetch(`${API_BASE_URL}/admin/inventory${queryString}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async getAdminInventoryItem(adminKey, referenceId) {
    const response = await fetch(`${API_BASE_URL}/admin/inventory/${encodeURIComponent(referenceId)}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async createAdminInventory(adminKey, inventoryData, operatorName) {
    const headers = {
      ...adminHeaders(adminKey),
      ...(operatorName ? { 'X-Admin-Operator': operatorName } : {}),
    };
    const response = await fetch(`${API_BASE_URL}/admin/inventory`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...inventoryData,
        operatorName: operatorName || inventoryData.operatorName || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  async updateAdminInventory(adminKey, referenceId, inventoryData, operatorName) {
    const headers = {
      ...adminHeaders(adminKey),
      ...(operatorName ? { 'X-Admin-Operator': operatorName } : {}),
    };
    const response = await fetch(`${API_BASE_URL}/admin/inventory/${encodeURIComponent(referenceId)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        ...inventoryData,
        operatorName: operatorName || inventoryData.operatorName || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  async adjustAdminInventoryStock(adminKey, referenceId, { newUnits, reason, operatorName }) {
    const headers = {
      ...adminHeaders(adminKey),
      ...(operatorName ? { 'X-Admin-Operator': operatorName } : {}),
    };
    const response = await fetch(`${API_BASE_URL}/admin/inventory/${encodeURIComponent(referenceId)}/stock`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        newUnits: Number(newUnits),
        reason: reason?.trim(),
        operatorName: operatorName || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  async updateAdminInventoryStatus(adminKey, referenceId, { status, reason, operatorName }) {
    const headers = {
      ...adminHeaders(adminKey),
      ...(operatorName ? { 'X-Admin-Operator': operatorName } : {}),
    };
    const response = await fetch(`${API_BASE_URL}/admin/inventory/${encodeURIComponent(referenceId)}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        status,
        reason: reason?.trim(),
        operatorName: operatorName || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  async discardAdminInventoryBatch(adminKey, referenceId, { reason, operatorName }) {
    const headers = {
      ...adminHeaders(adminKey),
      ...(operatorName ? { 'X-Admin-Operator': operatorName } : {}),
    };
    const response = await fetch(`${API_BASE_URL}/admin/inventory/${encodeURIComponent(referenceId)}/discard`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        reason: reason?.trim(),
        operatorName: operatorName || 'Super Admin',
      }),
    });
    return handleResponse(response);
  },

  async getAdminInventorySummary(adminKey, lowStockThreshold = 5) {
    const response = await fetch(`${API_BASE_URL}/admin/inventory/summary?lowStockThreshold=${encodeURIComponent(lowStockThreshold)}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async getAdminInventoryExpiryAlerts(adminKey, days = 7) {
    const response = await fetch(`${API_BASE_URL}/admin/inventory/alerts/expiry?days=${encodeURIComponent(days)}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  async getAdminInventoryLowStockAlerts(adminKey, threshold = 5) {
    const response = await fetch(`${API_BASE_URL}/admin/inventory/alerts/low-stock?threshold=${encodeURIComponent(threshold)}`, {
      method: 'GET',
      headers: adminHeaders(adminKey),
    });
    return handleResponse(response);
  },

  /* -------------------------------------------------------------------------
   * Authentication Endpoints (Phase 4.1 & Phase 4.2)
   * ------------------------------------------------------------------------- */

  /**
   * Login with username, email, or donor phone number and password
   */
  async login(usernameOrEmail, password) {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: defaultHeaders(),
      credentials: 'include',
      body: JSON.stringify({
        usernameOrEmail: usernameOrEmail?.trim() || '',
        password: password || '',
      }),
    });
    const res = await handleResponse(response);
    if (res?.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    return res;
  },

  /**
   * Restore session by exchanging HttpOnly refresh cookie for fresh accessToken.
   * Utilizes the shared executeTokenRefresh() operation so concurrent restorations
   * and requests deduplicate into a single network call.
   */
  async refreshSession() {
    if (!refreshPromise) {
      refreshPromise = executeTokenRefresh().finally(() => {
        refreshPromise = null;
      });
    }
    return refreshPromise;
  },

  /**
   * Logout session: clears backend refresh token and HttpOnly cookie.
   * Wipes in-memory accessToken.
   */
  async logout() {
    const headers = defaultHeaders();
    headers['X-Requested-With'] = 'XMLHttpRequest';

    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
    } finally {
      setAccessToken(null);
    }
  },

  /**
   * Get authenticated user profile
   */
  async getCurrentUser() {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      method: 'GET',
      headers: defaultHeaders(),
      credentials: 'include',
    });
    return handleResponse(response);
  },

  /**
   * Change password (required upon first login when passwordChangeRequired is true)
   */
  async changePassword(currentPassword, newPassword, confirmPassword) {
    const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
      method: 'POST',
      headers: defaultHeaders(),
      credentials: 'include',
      body: JSON.stringify({
        currentPassword,
        newPassword,
        confirmPassword,
      }),
    });
    const res = await handleResponse(response);
    if (res?.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    return res;
  },

  // =========================================================================
  // Human-in-the-Loop (HITL) Approval Lifecycle API
  // =========================================================================

  /**
   * Retrieves an approval ticket by reference ID
   */
  async getHitlTicket(ticketReferenceId) {
    const response = await fetch(`${API_BASE_URL}/hitl/tickets/${encodeURIComponent(ticketReferenceId)}`, {
      method: 'GET',
      headers: defaultHeaders(),
      credentials: 'include',
    });
    return handleResponse(response);
  },

  /**
   * Lists approval tickets created by the authenticated user
   */
  async getMyHitlTickets() {
    const response = await fetch(`${API_BASE_URL}/hitl/tickets/my`, {
      method: 'GET',
      headers: defaultHeaders(),
      credentials: 'include',
    });
    return handleResponse(response);
  },

  /**
   * Lists system-wide approval tickets for Super Admin triage (optional status filter)
   */
  async getAdminHitlTickets(status) {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const response = await fetch(`${API_BASE_URL}/hitl/tickets${query}`, {
      method: 'GET',
      headers: defaultHeaders(),
      credentials: 'include',
    });
    return handleResponse(response);
  },

  /**
   * Confirms and atomically executes a pending approval ticket.
   * Generates a unique client Idempotency-Key if not provided.
   */
  async confirmHitlTicket(ticketReferenceId, idempotencyKey = null) {
    const key = idempotencyKey || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'idemp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9));
    const headers = {
      ...defaultHeaders(),
      'Idempotency-Key': key,
    };
    const response = await fetch(`${API_BASE_URL}/hitl/tickets/${encodeURIComponent(ticketReferenceId)}/confirm`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ idempotencyKey: key }),
    });
    const result = await handleResponse(response);
    const isReplay = response.headers.get('X-Idempotent-Replay') === 'true';
    return {
      ...result,
      isReplay,
      idempotencyKey: key,
    };
  },

  /**
   * Cancels a pending ticket
   */
  async cancelHitlTicket(ticketReferenceId, reason) {
    const response = await fetch(`${API_BASE_URL}/hitl/tickets/${encodeURIComponent(ticketReferenceId)}/cancel`, {
      method: 'POST',
      headers: defaultHeaders(),
      credentials: 'include',
      body: JSON.stringify({ reason: reason || 'Cancelled by operator' }),
    });
    return handleResponse(response);
  },

  /**
   * Explicitly rejects a pending ticket
   */
  async rejectHitlTicket(ticketReferenceId, reason) {
    const response = await fetch(`${API_BASE_URL}/hitl/tickets/${encodeURIComponent(ticketReferenceId)}/reject`, {
      method: 'POST',
      headers: defaultHeaders(),
      credentials: 'include',
      body: JSON.stringify({ reason: reason || 'Rejected by operator' }),
    });
    return handleResponse(response);
  },
};

export { fetch as apiFetch };
export default apiService;
