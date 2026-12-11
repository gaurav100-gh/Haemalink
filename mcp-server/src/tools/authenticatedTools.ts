import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BackendApiClient } from '../client/backendClient.js';
import {
  GetHospitalInventorySchema,
  GetHospitalInventorySummarySchema,
  DateRangeFilterSchema,
  GetAdminInventoryAlertsSchema,
  GetAdminAuditLogsSchema,
} from '../schemas/toolSchemas.js';

export function registerAuthenticatedTools(server: McpServer, apiClient: BackendApiClient): void {
  // -------------------------------------------------------------
  // Common Authenticated Identity & Profile Tool (Any authenticated role)
  // -------------------------------------------------------------

  server.tool(
    'get_current_user_profile',
    'Retrieve the currently authenticated user profile and assigned roles from GET /api/auth/me. Requires a valid Bearer JWT.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/auth/me', requiresAuth: true });
      if (res.error || !res.data || typeof res.data !== 'object') {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to fetch current user profile: ${res.error || 'Authentication failed'}` }],
        };
      }

      const raw = res.data as Record<string, unknown>;
      const safeProfile = {
        id: raw.id,
        username: raw.username,
        email: raw.email,
        fullName: raw.fullName,
        roles: Array.isArray(raw.roles) ? raw.roles : [],
        passwordChangeRequired: Boolean(raw.passwordChangeRequired),
      };

      return { content: [{ type: 'text', text: JSON.stringify(safeProfile, null, 2) }] };
    }
  );

  // -------------------------------------------------------------
  // Donor Portal Tools (ROLE_DONOR)
  // -------------------------------------------------------------

  server.tool(
    'get_donor_profile',
    'Retrieve the authenticated donor profile from GET /api/donor/profile. Requires ROLE_DONOR.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/donor/profile', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch donor profile: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_donor_matching_requests',
    'Retrieve emergency blood requests matching this authenticated donor from GET /api/donor/requests. Requires ROLE_DONOR.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/donor/requests', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch matching requests: ${res.error}` }] };
      }
      const requests = Array.isArray(res.data) ? res.data : [];
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: requests.length,
                matchingRequests: requests,
                message: requests.length === 0 ? 'No emergency requests currently match your blood group.' : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // -------------------------------------------------------------
  // Hospital Portal Tools (ROLE_HOSPITAL)
  // -------------------------------------------------------------

  server.tool(
    'get_hospital_profile',
    'Retrieve the authenticated hospital accreditation status and details from GET /api/hospital/profile. Requires ROLE_HOSPITAL.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/hospital/profile', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch hospital profile: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_hospital_inventory',
    'Retrieve blood inventory batches belonging to this authenticated hospital from GET /api/hospital/inventory. Requires ROLE_HOSPITAL.',
    GetHospitalInventorySchema.shape,
    async ({ bloodGroup, status, componentType }) => {
      const res = await apiClient.request({
        path: '/hospital/inventory',
        params: { bloodGroup, status, componentType },
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch hospital inventory: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_hospital_inventory_summary',
    'Retrieve unit counts by blood group and component for this authenticated hospital from GET /api/hospital/inventory/summary. Requires ROLE_HOSPITAL.',
    GetHospitalInventorySummarySchema.shape,
    async ({ lowStockThreshold }) => {
      const res = await apiClient.request({
        path: '/hospital/inventory/summary',
        params: { lowStockThreshold },
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch inventory summary: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_hospital_requests',
    'Retrieve emergency blood requests assigned to this hospital from GET /api/hospital/requests. Requires ROLE_HOSPITAL.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/hospital/requests', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch hospital requests: ${res.error}` }] };
      }
      const requests = Array.isArray(res.data) ? res.data : [];
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: requests.length,
                hospitalRequests: requests,
                message: requests.length === 0 ? 'No emergency requests currently assigned to this hospital.' : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    'get_hospital_activity',
    'Retrieve the immutable chronological activity log for operations performed by this hospital from GET /api/hospital/activity. Requires ROLE_HOSPITAL.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/hospital/activity', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch hospital activity: ${res.error}` }] };
      }
      const activity = Array.isArray(res.data) ? res.data : [];
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: activity.length,
                activityLogs: activity,
                message: activity.length === 0 ? 'No activity logs found for this hospital.' : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // -------------------------------------------------------------
  // Doctor Portal Tools (ROLE_DOCTOR)
  // -------------------------------------------------------------

  server.tool(
    'get_doctor_profile',
    'Retrieve authenticated clinician accreditation status from GET /api/doctors/profile. Requires ROLE_DOCTOR.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/doctors/profile', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch doctor profile: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_doctor_verification_queue',
    'Retrieve the pending donor verification queue from GET /api/doctors/verification-queue. Requires an accredited (VERIFIED) doctor with ROLE_DOCTOR.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/doctors/verification-queue', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch verification queue: ${res.error}` }] };
      }
      const queue = Array.isArray(res.data) ? res.data : [];
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: queue.length,
                queue,
                message:
                  queue.length === 0
                    ? 'Donor verification queue is currently empty. No pending verifications.'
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

  // -------------------------------------------------------------
  // Super Admin Portal Tools (ROLE_ADMIN)
  // -------------------------------------------------------------

  server.tool(
    'get_admin_dashboard_stats',
    'Retrieve administrative platform metrics and KPIs from GET /api/admin/dashboard/stats. Requires ROLE_ADMIN.',
    {},
    async () => {
      const res = await apiClient.request({ path: '/admin/dashboard/stats', requiresAuth: true });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch admin stats: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_admin_analytics_summary',
    'Retrieve platform summary analytics from GET /api/admin/analytics/summary. Requires ROLE_ADMIN.',
    DateRangeFilterSchema.shape,
    async ({ startDate, endDate }) => {
      const res = await apiClient.request({
        path: '/admin/analytics/summary',
        params: { startDate, endDate },
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch analytics summary: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_admin_analytics_donors',
    'Retrieve donor demographic analytics from GET /api/admin/analytics/donors. Requires ROLE_ADMIN.',
    DateRangeFilterSchema.shape,
    async ({ startDate, endDate }) => {
      const res = await apiClient.request({
        path: '/admin/analytics/donors',
        params: { startDate, endDate },
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch donor analytics: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_admin_analytics_requests',
    'Retrieve emergency blood request analytics from GET /api/admin/analytics/requests. Requires ROLE_ADMIN.',
    DateRangeFilterSchema.shape,
    async ({ startDate, endDate }) => {
      const res = await apiClient.request({
        path: '/admin/analytics/requests',
        params: { startDate, endDate },
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch request analytics: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_admin_analytics_hospitals',
    'Retrieve partner hospital analytics from GET /api/admin/analytics/hospitals. Requires ROLE_ADMIN.',
    DateRangeFilterSchema.shape,
    async ({ startDate, endDate }) => {
      const res = await apiClient.request({
        path: '/admin/analytics/hospitals',
        params: { startDate, endDate },
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch hospital analytics: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_admin_analytics_doctors',
    'Retrieve clinician analytics from GET /api/admin/analytics/doctors. Requires ROLE_ADMIN.',
    DateRangeFilterSchema.shape,
    async ({ startDate, endDate }) => {
      const res = await apiClient.request({
        path: '/admin/analytics/doctors',
        params: { startDate, endDate },
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch doctor analytics: ${res.error}` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(res.data, null, 2) }] };
    }
  );

  server.tool(
    'get_admin_inventory_alerts',
    'Retrieve low-stock and expiry warning alerts from GET /api/admin/inventory/alerts/low-stock and GET /api/admin/inventory/alerts/expiry. Requires ROLE_ADMIN.',
    GetAdminInventoryAlertsSchema.shape,
    async ({ type, lowStockThreshold, expiryDaysThreshold }) => {
      let lowStockData = null;
      let expiryData = null;

      if (type === 'all' || type === 'low-stock') {
        const res = await apiClient.request({
          path: '/admin/inventory/alerts/low-stock',
          params: { threshold: lowStockThreshold },
          requiresAuth: true,
        });
        if (res.error) {
          return { isError: true, content: [{ type: 'text', text: `Failed to fetch low-stock alerts: ${res.error}` }] };
        }
        lowStockData = res.data;
      }

      if (type === 'all' || type === 'expiry') {
        const res = await apiClient.request({
          path: '/admin/inventory/alerts/expiry',
          params: { days: expiryDaysThreshold },
          requiresAuth: true,
        });
        if (res.error) {
          return { isError: true, content: [{ type: 'text', text: `Failed to fetch expiry alerts: ${res.error}` }] };
        }
        expiryData = res.data;
      }

      const result = {
        lowStockAlerts: lowStockData,
        expiryAlerts: expiryData,
      };
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.tool(
    'get_admin_audit_logs',
    'Retrieve system audit logs from GET /api/admin/audit-logs or GET /api/admin/audit-logs/target. Requires ROLE_ADMIN.',
    GetAdminAuditLogsSchema.shape,
    async ({ targetType, targetId }) => {
      const isTargetQuery = targetType && targetId;
      const path = isTargetQuery ? '/admin/audit-logs/target' : '/admin/audit-logs';
      const params = isTargetQuery ? { targetType, targetId } : undefined;

      const res = await apiClient.request({
        path,
        params,
        requiresAuth: true,
      });
      if (res.error) {
        return { isError: true, content: [{ type: 'text', text: `Failed to fetch audit logs: ${res.error}` }] };
      }
      const logs = Array.isArray(res.data) ? res.data : [];
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                total: logs.length,
                logs,
                message: logs.length === 0 ? 'No audit log records match the query.' : undefined,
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
