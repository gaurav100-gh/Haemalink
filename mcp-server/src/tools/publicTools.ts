import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { BackendApiClient } from '../client/backendClient.js';
import {
  GetPublicRequestsSchema,
  GetHospitalPublicInventorySchema,
  CheckBloodCompatibilitySchema,
  GetEligibleDonorsSchema,
} from '../schemas/toolSchemas.js';
import { evaluateCompatibility, BloodGroup } from './bloodCompatibility.js';

export function registerPublicTools(server: McpServer, apiClient: BackendApiClient): void {
  // 1. System Health
  server.tool(
    'get_system_health',
    'Check the operational health and database connectivity of the HaemaLink service.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/health', requiresAuth: false });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Health check failed: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  // 2. Public Dashboard Stats
  server.tool(
    'get_public_dashboard_stats',
    'Retrieve live aggregate platform metrics: total donors, total requests, total hospitals, and eligible counts.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/dashboard/stats', requiresAuth: false });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch stats: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  // 3. Approved Hospitals Directory
  server.tool(
    'get_approved_hospitals',
    'Retrieve the public directory of accredited, medically approved partner hospitals. Strictly excludes individual personnel contact details, phone numbers, emails, license credentials, user IDs, and administrative review notes.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/hospitals', requiresAuth: false });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch hospitals: ${res.error}` }] };
      }

      // Privacy protection: Sanitize hospital records to exclude personal contacts (contactPerson, phone, email),
      // internal database IDs, registration license numbers (regNumber), user account IDs, and review notes.
      const hospitals = Array.isArray(res.data)
        ? res.data.map((h: any) => ({
            hospitalReferenceId: h.hospitalReferenceId,
            hospitalName: h.hospitalName,
            address: h.address,
            city: h.city,
            hospitalType: h.hospitalType,
            bloodBankAvailable: h.bloodBankAvailable ?? true,
            status: h.status,
          }))
        : [];

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: hospitals.length,
                hospitals,
                message: hospitals.length === 0 ? 'No accredited hospitals found in the registry.' : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 4. Public Blood Requests Feed
  server.tool(
    'get_public_requests',
    'Retrieve the public emergency triage feed of blood requests. Strictly excludes patient names, contact numbers, email addresses, medical notes, and internal actor/database IDs. Exposes only clinical triage parameters.',
    GetPublicRequestsSchema.shape,
    async ({ status, bloodGroup, city }) => {
      const res = await apiClient.request({
        path: '/requests',
        requiresAuth: false,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch requests: ${res.error}` }] };
      }

      let rawRequests = Array.isArray(res.data) ? res.data : [];
      if (status) {
        const qStatus = status.toLowerCase();
        rawRequests = rawRequests.filter((r: any) => r.status && r.status.toLowerCase().includes(qStatus));
      }
      if (bloodGroup) {
        rawRequests = rawRequests.filter((r: any) => r.bloodGroup === bloodGroup);
      }
      if (city) {
        const qCity = city.toLowerCase();
        rawRequests = rawRequests.filter((r: any) => r.city && r.city.toLowerCase() === qCity);
      }

      // Privacy protection: Explicit whitelist projection. Strictly omit patientName, contactNumber,
      // personal email, medical notes, database primary keys (id), and actor IDs (actorUserId, hospitalId).
      const sanitizedRequests = rawRequests.map((r: any) => ({
        ticketId: r.ticketId,
        bloodGroup: r.bloodGroup,
        unitsRequired: r.unitsRequired,
        hospitalName: r.hospitalName,
        city: r.city,
        location: r.location,
        requiredDate: r.requiredDate,
        priority: r.priority,
        status: r.status,
        createdAt: r.createdAt,
      }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: sanitizedRequests.length,
                filters: { status: status ?? null, bloodGroup: bloodGroup ?? null, city: city ?? null },
                requests: sanitizedRequests,
                message: sanitizedRequests.length === 0 ? 'No emergency blood requests matched the specified filters.' : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 5. Public Inventory Summary
  server.tool(
    'get_public_inventory_summary',
    'Retrieve the live aggregate inventory summary showing available blood units across all approved hospitals grouped by blood type and component.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/inventory/public-summary', requiresAuth: false });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch inventory summary: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data ?? { totalUnits: 0, stockByGroup: {} }, null, 2) }] };
    }
  );

  // 6. Hospital Public Inventory
  server.tool(
    'get_hospital_public_inventory',
    'Retrieve anonymized public clinical blood availability for a specific accredited hospital by its reference ID.',
    GetHospitalPublicInventorySchema.shape,
    async ({ hospitalReferenceId }) => {
      const res = await apiClient.request({
        path: `/inventory/hospitals/${encodeURIComponent(hospitalReferenceId)}`,
        requiresAuth: false,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch hospital inventory: ${res.error}` }] };
      }
      const rawBatches = Array.isArray(res.data) ? res.data : [];
      // Privacy protection: Sanitize inventory batches to expose only public clinical availability attributes.
      // Exclude physical storage locations, operator attributions, and internal database keys.
      const sanitizedBatches = rawBatches.map((b: any) => ({
        inventoryReferenceId: b.inventoryReferenceId,
        hospitalReferenceId: b.hospitalReferenceId,
        hospitalName: b.hospitalName,
        hospitalCity: b.hospitalCity,
        bloodGroup: b.bloodGroup,
        componentType: b.componentType,
        componentDisplayName: b.componentDisplayName,
        availableUnits: b.availableUnits,
        collectionDate: b.collectionDate,
        expiryDate: b.expiryDate,
        status: b.status,
        statusDescription: b.statusDescription,
        isExpired: b.isExpired,
        isExpiringSoon: b.isExpiringSoon,
        daysUntilExpiry: b.daysUntilExpiry,
      }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                hospitalReferenceId,
                totalBatches: sanitizedBatches.length,
                availableBatches: sanitizedBatches,
                message:
                  sanitizedBatches.length === 0
                    ? `No unexpired clinical blood inventory is currently available for hospital ${hospitalReferenceId}.`
                    : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 7. Clinical Blood Compatibility Engine
  server.tool(
    'check_blood_compatibility',
    'Evaluate clinical blood compatibility rules for Red Blood Cells (RBC) or Plasma transfusions based on ABO/Rh antigens. Provides decision-support reference only; does NOT replace laboratory cross-matching or physician orders.',
    CheckBloodCompatibilitySchema.shape,
    async ({ bloodGroup, component }) => {
      const report = evaluateCompatibility(bloodGroup as BloodGroup, component as 'RBC' | 'PLASMA');
      return { content: [{ type: 'text', text: JSON.stringify(report, null, 2) }] };
    }
  );

  // 8. Eligible Blood Donors Search (Read-only, strictly privacy-masked DonorPublicDto)
  server.tool(
    'get_eligible_donors',
    'Search medically eligible blood donors via backend GET /api/donors/eligible. Returns ONLY contact-free masked DonorPublicDto summaries for donors approved by a VERIFIED doctor (under an APPROVED hospital where affiliated) and currently Available Now. Never exposes donor email, phone, medical notes, or pending donors.',
    GetEligibleDonorsSchema.shape,
    async ({ bloodGroup, city, location }) => {
      const params = new URLSearchParams();
      if (bloodGroup) params.set('bloodGroup', bloodGroup.trim());
      if (city && city.trim()) params.set('city', city.trim());
      if (location && location.trim()) params.set('location', location.trim());
      const qs = params.toString();

      const res = await apiClient.request({
        path: `/donors/eligible${qs ? `?${qs}` : ''}`,
        requiresAuth: false,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch eligible donors: ${res.error}` }] };
      }

      const rawDonors = Array.isArray(res.data) ? res.data : [];
      // Privacy protection: explicit allowlist projection matching DonorPublicDto
      const eligibleDonors = rawDonors.map((d: any) => ({
        donorReferenceId: d.donorReferenceId,
        displayName: d.displayName,
        bloodGroup: d.bloodGroup,
        city: d.city,
        location: d.location,
        availabilityStatus: d.availabilityStatus,
        age: d.age,
        gender: d.gender,
        lastDonated: d.lastDonated ?? null,
        medicalVerified: Boolean(d.medicalVerified),
      }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: eligibleDonors.length,
                filters: {
                  bloodGroup: bloodGroup ?? null,
                  city: city?.trim() || null,
                  location: location?.trim() || null,
                },
                eligibleDonors,
                privacyNotice:
                  'Personal contact details (email, phone) and clinical notes remain masked; submit an official emergency blood request for hospital-coordinated matching.',
                message:
                  eligibleDonors.length === 0
                    ? 'No medically eligible and available donors matched your criteria.'
                    : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );
}
