import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BackendApiClient } from '../client/backendClient.js';
import { registerPublicTools } from './publicTools.js';
import { registerAuthenticatedTools } from './authenticatedTools.js';
import { registerSensitiveTools } from './sensitiveTools.js';

export const VERIFIED_PUBLIC_TOOLS = [
  'get_system_health',
  'get_public_dashboard_stats',
  'get_approved_hospitals',
  'get_public_requests',
  'get_public_inventory_summary',
  'get_hospital_public_inventory',
  'check_blood_compatibility',
  'get_eligible_donors',
] as const;

export const VERIFIED_AUTHENTICATED_TOOLS = [
  'get_current_user_profile',
  'get_donor_profile',
  'get_donor_matching_requests',
  'get_hospital_profile',
  'get_hospital_inventory',
  'get_hospital_inventory_summary',
  'get_hospital_requests',
  'get_hospital_activity',
  'get_doctor_profile',
  'get_doctor_verification_queue',
  'get_admin_dashboard_stats',
  'get_admin_analytics_summary',
  'get_admin_analytics_donors',
  'get_admin_analytics_requests',
  'get_admin_analytics_hospitals',
  'get_admin_analytics_doctors',
  'get_admin_inventory_alerts',
  'get_admin_audit_logs',
] as const;

export const VERIFIED_SENSITIVE_TOOLS = [
  'request_adjust_hospital_stock',
  'request_create_inventory_batch',
  'request_update_inventory_status',
  'request_discard_inventory_batch',
  'request_update_hospital_request_status',
  'request_admin_update_request',
  'request_admin_review_hospital',
  'request_admin_suspend_hospital',
  'request_admin_reinstate_hospital',
  'request_admin_verify_doctor',
  'request_admin_suspend_doctor',
  'request_admin_reinstate_doctor',
  'request_admin_reveal_donor_contact',
  'request_admin_update_platform_setting',
] as const;

export const SENSITIVE_TOOL_ALIASES = [
  'request_adjust_inventory_stock',
  'request_update_hospital_request',
  'request_triage_blood_request',
  'request_review_hospital',
  'request_suspend_hospital',
  'request_reinstate_hospital',
  'request_verify_doctor',
  'request_suspend_doctor',
  'request_reinstate_doctor',
  'request_reveal_donor_contact',
  'request_update_platform_setting',
] as const;

export const ALL_STAGE_1_TOOLS = [
  ...VERIFIED_PUBLIC_TOOLS,
  ...VERIFIED_AUTHENTICATED_TOOLS,
] as const;

export const ALL_AVAILABLE_TOOLS = [
  ...VERIFIED_PUBLIC_TOOLS,
  ...VERIFIED_AUTHENTICATED_TOOLS,
  ...VERIFIED_SENSITIVE_TOOLS,
] as const;

export function registerAllTools(
  server: McpServer,
  apiClient: BackendApiClient,
  options?: { includeSensitive?: boolean }
): void {
  registerPublicTools(server, apiClient);
  registerAuthenticatedTools(server, apiClient);
  if (options?.includeSensitive) {
    registerSensitiveTools(server, apiClient);
  }
}
