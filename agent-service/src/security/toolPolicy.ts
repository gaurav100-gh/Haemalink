import { McpToolDefinition } from '../mcp/mcpClient.js';
import { AgentErrorCode, AgentError } from '../agent/errors.js';
import { Sanitizer } from './sanitizer.js';

export interface ToolPolicyCheckResult {
  allowed: boolean;
  errorCode?: AgentErrorCode;
  reason?: string;
}

export class ToolPolicy {
  // Exact 8 public tools from mcp-server/src/tools/registry.ts (accessible to GUEST and all authenticated roles)
  private static readonly PUBLIC_TOOLS = new Set([
    'get_system_health',
    'get_public_dashboard_stats',
    'get_approved_hospitals',
    'get_public_requests',
    'get_public_inventory_summary',
    'get_hospital_public_inventory',
    'check_blood_compatibility',
    'get_eligible_donors',
  ]);

  // Authenticated common profile introspection tool (requires a valid authenticated role, NEVER GUEST)
  private static readonly AUTHENTICATED_COMMON_TOOLS = new Set([
    'get_current_user_profile',
  ]);

  // Exact Donor-specific read tools (ROLE_DONOR)
  private static readonly DONOR_TOOLS = new Set([
    'get_donor_profile',
    'get_donor_matching_requests',
  ]);

  // Exact Doctor-specific read tools (ROLE_DOCTOR)
  // Note: Doctor medical eligibility approval is strictly prohibited for AI; no verification write/staging tool exists here.
  private static readonly DOCTOR_TOOLS = new Set([
    'get_doctor_profile',
    'get_doctor_verification_queue',
  ]);

  // Exact Hospital-specific read + HITL staging tools (ROLE_HOSPITAL)
  private static readonly HOSPITAL_TOOLS = new Set([
    'get_hospital_profile',
    'get_hospital_inventory',
    'get_hospital_inventory_summary',
    'get_hospital_requests',
    'get_hospital_activity',
    'request_adjust_hospital_stock',
    'request_adjust_inventory_stock',
    'request_create_inventory_batch',
    'request_update_inventory_status',
    'request_discard_inventory_batch',
    'request_update_hospital_request_status',
    'request_update_hospital_request',
  ]);

  // Exact Super Admin read + HITL staging tools (ROLE_ADMIN)
  private static readonly ADMIN_TOOLS = new Set([
    'get_admin_dashboard_stats',
    'get_admin_analytics_summary',
    'get_admin_analytics_donors',
    'get_admin_analytics_requests',
    'get_admin_analytics_hospitals',
    'get_admin_analytics_doctors',
    'get_admin_inventory_alerts',
    'get_admin_audit_logs',
    'request_admin_update_request',
    'request_triage_blood_request',
    'request_admin_review_hospital',
    'request_review_hospital',
    'request_admin_suspend_hospital',
    'request_suspend_hospital',
    'request_admin_reinstate_hospital',
    'request_reinstate_hospital',
    'request_admin_verify_doctor',
    'request_verify_doctor',
    'request_admin_suspend_doctor',
    'request_suspend_doctor',
    'request_admin_reinstate_doctor',
    'request_reinstate_doctor',
    'request_admin_reveal_donor_contact',
    'request_reveal_donor_contact',
    'request_admin_update_platform_setting',
    'request_update_platform_setting',
  ]);

  private static readonly AUTHENTICATED_ROLES = [
    'ROLE_DONOR',
    'ROLE_DOCTOR',
    'ROLE_HOSPITAL',
    'ROLE_ADMIN',
  ];

  /**
   * Validates whether a tool is known and allowed for the caller's role context.
   * Least-privilege enforcement: ROLE_ADMIN is scoped strictly to ADMIN_TOOLS and does
   * not grant implicit access to donor, doctor, or hospital portal tools.
   */
  static evaluateToolPermission(
    toolName: string,
    roles: string[],
    knownTools: Map<string, McpToolDefinition>
  ): ToolPolicyCheckResult {
    // 1. Tool must exist in the discovered MCP server registry (if discovery was populated)
    if (knownTools.size > 0 && !knownTools.has(toolName)) {
      return {
        allowed: false,
        errorCode: AgentErrorCode.TOOL_NOT_ALLOWED,
        reason: `Tool "${toolName}" is not registered in the MCP tool catalog.`,
      };
    }

    // 2. Public tools are allowed for GUEST and all authenticated callers
    if (this.PUBLIC_TOOLS.has(toolName)) {
      return { allowed: true };
    }

    // 3. Common authenticated profile tool requires at least one valid authenticated role
    if (
      this.AUTHENTICATED_COMMON_TOOLS.has(toolName) &&
      roles.some((r) => this.AUTHENTICATED_ROLES.includes(r))
    ) {
      return { allowed: true };
    }

    // 4. Strict role-scoped evaluations (least privilege; no admin wildcard)
    if (roles.includes('ROLE_ADMIN') && this.ADMIN_TOOLS.has(toolName)) {
      return { allowed: true };
    }

    if (roles.includes('ROLE_DONOR') && this.DONOR_TOOLS.has(toolName)) {
      return { allowed: true };
    }

    if (roles.includes('ROLE_DOCTOR') && this.DOCTOR_TOOLS.has(toolName)) {
      return { allowed: true };
    }

    if (roles.includes('ROLE_HOSPITAL') && this.HOSPITAL_TOOLS.has(toolName)) {
      return { allowed: true };
    }

    return {
      allowed: false,
      errorCode: AgentErrorCode.TOOL_NOT_ALLOWED,
      reason: `Tool "${toolName}" is not permitted for the active role context [${roles.join(', ') || 'GUEST'}].`,
    };
  }

  /**
   * Validates arguments against the tool's inputSchema.
   */
  static validateArguments(
    toolName: string,
    args: Record<string, unknown>,
    definition: McpToolDefinition
  ): void {
    const schema = definition.inputSchema;
    if (!schema) return;

    // Check required fields
    if (Array.isArray(schema.required)) {
      for (const reqField of schema.required) {
        if (args[reqField] === undefined || args[reqField] === null || args[reqField] === '') {
          throw new AgentError(
            AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED,
            `Missing required parameter "${reqField}" for tool "${toolName}".`
          );
        }
      }
    }

    // Check property types if properties object is provided
    if (schema.properties && typeof schema.properties === 'object') {
      for (const [key, propSchema] of Object.entries<any>(schema.properties)) {
        const val = args[key];
        if (val === undefined || val === null) continue;

        const expectedType = propSchema.type;
        if (expectedType === 'string' && typeof val !== 'string') {
          throw new AgentError(
            AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED,
            `Parameter "${key}" must be a string, got ${typeof val}.`
          );
        }
        if (expectedType === 'number' && typeof val !== 'number') {
          throw new AgentError(
            AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED,
            `Parameter "${key}" must be a number, got ${typeof val}.`
          );
        }
        if (expectedType === 'boolean' && typeof val !== 'boolean') {
          throw new AgentError(
            AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED,
            `Parameter "${key}" must be a boolean, got ${typeof val}.`
          );
        }
        if (expectedType === 'array' && !Array.isArray(val)) {
          throw new AgentError(
            AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED,
            `Parameter "${key}" must be an array.`
          );
        }
        if (Array.isArray(propSchema.enum) && !propSchema.enum.includes(val)) {
          throw new AgentError(
            AgentErrorCode.TOOL_ARGUMENT_VALIDATION_FAILED,
            `Parameter "${key}" has invalid value "${val}". Allowed: ${propSchema.enum.join(', ')}.`
          );
        }
      }
    }
  }

  private static readonly SENSITIVE_PII_KEYS = new Set([
    'email',
    'useremail',
    'user_email',
    'phone',
    'phone_number',
    'phonenumber',
    'contactnumber',
    'contact_number',
    'contactphone',
    'contact_phone',
    'mobile',
    'patientname',
    'patient_name',
    'fullname',
    'full_name',
    'userfullname',
    'user_full_name',
    'contactperson',
    'contact_person',
    'username',
    'address',
    'streetaddress',
    'street_address',
    'medicalnotes',
    'medical_notes',
    'medicalreviewedby',
    'medical_reviewed_by',
    'reviewernotes',
    'reviewer_notes',
    'clinicalnotes',
    'clinical_notes',
    'notes',
    'password',
    'passwordhash',
    'password_hash',
    'rawpassword',
    'raw_password',
    'otp',
    'regnumber',
    'reg_number',
    'licensenumber',
    'license_number',
    'actoruserid',
    'actor_user_id',
    'operatorname',
    'operator_name',
    'userid',
    'user_id',
    'token',
    'accesstoken',
    'access_token',
    'refreshtoken',
    'refresh_token',
    'secret',
    'apikey',
    'api_key',
  ]);

  private static sanitizeJsonValue(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.sanitizeJsonValue(item));
    }
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (this.SENSITIVE_PII_KEYS.has(k.toLowerCase())) {
          continue;
        }
        out[k] = this.sanitizeJsonValue(v);
      }
      return out;
    }
    return value;
  }

  private static applyToolAllowlist(toolName: string, parsed: any): any {
    if (!parsed || typeof parsed !== 'object') return parsed;

    switch (toolName) {
      case 'get_donor_profile':
        return {
          donorReferenceId: parsed.donorReferenceId ?? null,
          bloodGroup: parsed.bloodGroup ?? null,
          medicalStatus: parsed.medicalStatus ?? null,
          availabilityStatus: parsed.availabilityStatus ?? null,
          availabilityUpdatedAt: parsed.availabilityUpdatedAt ?? null,
          lastDonated: parsed.lastDonated ?? null,
          isLinked: Boolean(parsed.isLinked),
        };
      case 'get_doctor_profile':
        return {
          doctorReferenceId: parsed.doctorReferenceId ?? null,
          specialization: parsed.specialization ?? null,
          status: parsed.status ?? null,
          hospitalReferenceId: parsed.hospitalReferenceId ?? null,
          hospitalName: parsed.hospitalName ?? null,
          hospitalStatus: parsed.hospitalStatus ?? null,
          isLinked: Boolean(parsed.isLinked),
        };
      case 'get_hospital_profile':
        return {
          hospitalReferenceId: parsed.hospitalReferenceId ?? null,
          hospitalName: parsed.hospitalName ?? null,
          hospitalType: parsed.hospitalType ?? null,
          city: parsed.city ?? null,
          bloodBankAvailable: Boolean(parsed.bloodBankAvailable),
          status: parsed.status ?? null,
          isLinked: Boolean(parsed.isLinked),
        };
      case 'get_eligible_donors': {
        const rawList = Array.isArray(parsed) ? parsed : parsed.eligibleDonors;
        return {
          total: parsed.total ?? (Array.isArray(rawList) ? rawList.length : 0),
          filters: parsed.filters ?? {},
          eligibleDonors: Array.isArray(rawList)
            ? rawList.map((d: any) => ({
                donorReferenceId: d.donorReferenceId,
                bloodGroup: d.bloodGroup,
                city: d.city,
                location: d.location,
                availabilityStatus: d.availabilityStatus,
                medicalVerified: Boolean(d.medicalVerified),
              }))
            : [],
          privacyNotice: parsed.privacyNotice,
          message: parsed.message,
        };
      }
      case 'get_doctor_verification_queue': {
        const rawQueue = Array.isArray(parsed) ? parsed : parsed.queue;
        return {
          total: parsed.total ?? (Array.isArray(rawQueue) ? rawQueue.length : 0),
          queue: Array.isArray(rawQueue)
            ? rawQueue.map((d: any) => ({
                donorReferenceId: d.donorReferenceId,
                bloodGroup: d.bloodGroup,
                availabilityStatus: d.availabilityStatus,
                medicalStatus: d.medicalStatus,
                registeredAt: d.registeredAt,
              }))
            : [],
          message: parsed.message,
        };
      }
      case 'get_hospital_requests':
      case 'get_donor_matching_requests':
      case 'get_public_requests': {
        const list = parsed.hospitalRequests || parsed.matchingRequests || parsed.requests || (Array.isArray(parsed) ? parsed : []);
        const sanitizedList = Array.isArray(list)
          ? list.map((r: any) => ({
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
            }))
          : [];
        return Array.isArray(parsed)
          ? sanitizedList
          : {
              total: parsed.total ?? sanitizedList.length,
              filters: parsed.filters,
              requests: sanitizedList,
              message: parsed.message,
            };
      }
      case 'get_admin_audit_logs':
        return {
          total: parsed.total ?? 0,
          auditLogs: Array.isArray(parsed.auditLogs)
            ? parsed.auditLogs.map((l: any) => ({
                action: l.action,
                targetType: l.targetType,
                targetId: l.targetId,
                createdAt: l.createdAt || l.timestamp,
              }))
            : [],
          message: parsed.message,
        };
      case 'get_hospital_activity': {
        const list = Array.isArray(parsed)
          ? parsed
          : parsed.activity || parsed.auditLogs || parsed.logs || [];
        const sanitizedList = Array.isArray(list)
          ? list.map((l: any) => ({
              action: l.action ?? null,
              targetType: l.targetType ?? null,
              targetId: l.targetId ?? null,
              createdAt: l.createdAt || l.timestamp || null,
            }))
          : [];
        return Array.isArray(parsed)
          ? sanitizedList
          : {
              total: parsed.total ?? sanitizedList.length,
              activity: sanitizedList,
              message: parsed.message,
            };
      }
      default:
        return parsed;
    }
  }

  /**
   * Sanitizes, enforces field allowlists / PII key removal, and bounds tool result size
   * before passing back into the LLM context or conversation memory.
   */
  static sanitizeToolResult(content: string, maxLength: number, toolName?: string): string {
    let processed = content;
    try {
      const parsed = JSON.parse(content);
      const allowlisted = toolName ? this.applyToolAllowlist(toolName, parsed) : parsed;
      const scrubbed = this.sanitizeJsonValue(allowlisted);
      processed = JSON.stringify(scrubbed, null, 2);
    } catch {
      // Plain text observation; fall through to regex/string redaction
    }

    const redacted = Sanitizer.redactSensitive(processed);
    if (redacted.length <= maxLength) {
      return redacted;
    }
    return (
      redacted.slice(0, maxLength) +
      `\n... [TRUNCATED: Result exceeded maximum length of ${maxLength} characters]`
    );
  }
}
