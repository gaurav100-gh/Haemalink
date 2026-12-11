import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { BackendApiClient } from '../client/backendClient.js';
import { z } from 'zod';
import {
  BloodGroupSchema,
  ComponentTypeSchema,
  InventoryStatusSchema,
} from '../schemas/toolSchemas.js';

/**
 * Stages a Human-in-the-Loop (HITL) approval ticket via Spring Boot POST /api/hitl/tickets.
 * Enforces zero ambient authority, canonical parameter JSON serialization, and role validation.
 * Sensitive mutations are NEVER executed immediately; an approval ticket is created in PENDING status.
 */
async function stageHitlTicket(
  apiClient: BackendApiClient,
  toolName: string,
  targetType: string,
  targetId: string,
  parameters: Record<string, any>,
  idempotencyKey?: string
) {
  // Extract canonical parameter fields, excluding undefined and idempotencyKey
  const canonicalObj: Record<string, any> = {};
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && key !== 'idempotencyKey') {
      canonicalObj[key] = value;
    }
  }

  const payload = {
    toolName,
    targetType,
    targetId,
    canonicalParametersJson: JSON.stringify(canonicalObj),
    idempotencyKey: idempotencyKey || undefined,
  };

  const headers: Record<string, string> = {};
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const res = await apiClient.request({
    path: '/hitl/tickets',
    method: 'POST',
    body: payload,
    headers,
    requiresAuth: true,
  });

  if (res.error) {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: `Failed to stage approval ticket for ${toolName}: ${res.error}`,
        },
      ],
    };
  }

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(
          {
            status: 'PENDING_APPROVAL',
            message: 'Human approval required before execution. A pending ticket has been staged.',
            ticket: res.data,
          },
          null,
          2
        ),
      },
    ],
  };
}

export function registerSensitiveTools(server: McpServer, apiClient: BackendApiClient): void {
  // =========================================================================
  // Hospital Portal Sensitive Staging Tools (ROLE_HOSPITAL)
  // =========================================================================

  // 1. adjust_hospital_stock
  const adjustStockShape = {
    batchReferenceId: z.string().min(1).describe('The unique batch reference ID (e.g. "BATCH-1001")'),
    adjustmentUnits: z.number().int().refine((n) => n !== 0, 'adjustmentUnits must be a non-zero integer').describe('Delta units to adjust (+/-)'),
    reason: z.string().min(5).describe('Mandatory clinical reason for stock adjustment'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_adjust_hospital_stock',
    'Stage an approval ticket to adjust blood inventory stock units. Requires ROLE_HOSPITAL. Returns a PENDING approval ticket.',
    adjustStockShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'adjust_hospital_stock',
        'INVENTORY',
        args.batchReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // Alias for backward compatibility / flexibility
  server.tool(
    'request_adjust_inventory_stock',
    'Alias for request_adjust_hospital_stock. Stage an approval ticket to adjust stock units. Requires ROLE_HOSPITAL.',
    adjustStockShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'adjust_hospital_stock',
        'INVENTORY',
        args.batchReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 2. create_inventory_batch
  const createBatchShape = {
    bloodGroup: BloodGroupSchema.describe('Standard ABO/Rh blood group (e.g. "O+", "A-")'),
    componentType: ComponentTypeSchema.describe('Blood component type (WHOLE_BLOOD, PRBC, PLATELETS, PLASMA)'),
    availableUnits: z.number().int().positive().describe('Number of units collected'),
    collectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD').describe('Collection date (YYYY-MM-DD)'),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD').describe('Expiry date (YYYY-MM-DD)'),
    notes: z.string().optional().describe('Optional storage location or clinical notes'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_create_inventory_batch',
    'Stage an approval ticket to register a new blood inventory batch. Requires ROLE_HOSPITAL. Returns a PENDING approval ticket.',
    createBatchShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'create_inventory_batch',
        'INVENTORY',
        'NEW_BATCH',
        args,
        args.idempotencyKey
      );
    }
  );

  // 3. update_inventory_status
  const updateStatusShape = {
    batchReferenceId: z.string().min(1).describe('The unique batch reference ID (e.g. "BATCH-1001")'),
    status: InventoryStatusSchema.describe('Target inventory status (AVAILABLE, RESERVED, TRANSFUSED, DISCARDED)'),
    reason: z.string().min(5).describe('Mandatory clinical reason for status change'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_update_inventory_status',
    'Stage an approval ticket to transition blood inventory batch status. Requires ROLE_HOSPITAL. Returns a PENDING approval ticket.',
    updateStatusShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'update_inventory_status',
        'INVENTORY',
        args.batchReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 4. discard_inventory_batch
  const discardBatchShape = {
    batchReferenceId: z.string().min(1).describe('The unique batch reference ID to discard'),
    reason: z.string().min(5).describe('Mandatory biohazard disposal justification'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_discard_inventory_batch',
    'Stage an approval ticket to mark a batch for biohazard disposal. Requires ROLE_HOSPITAL. Returns a PENDING approval ticket.',
    discardBatchShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'discard_inventory_batch',
        'INVENTORY',
        args.batchReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 5. update_hospital_request_status
  const hospitalRequestShape = {
    ticketId: z.string().min(1).describe('The emergency blood request ticket ID (e.g. "REQ-1001")'),
    status: z.string().min(1).describe('Request status update (e.g. "Fulfilled", "Cancelled")'),
    notes: z.string().optional().describe('Clinical notes regarding fulfillment or dispatch'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_update_hospital_request_status',
    'Stage an approval ticket to update an emergency blood request status from hospital. Requires ROLE_HOSPITAL. Returns a PENDING approval ticket.',
    hospitalRequestShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'update_hospital_request_status',
        'BLOOD_REQUEST',
        args.ticketId,
        args,
        args.idempotencyKey
      );
    }
  );

  // Alias for backward compatibility
  server.tool(
    'request_update_hospital_request',
    'Alias for request_update_hospital_request_status. Requires ROLE_HOSPITAL.',
    hospitalRequestShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'update_hospital_request_status',
        'BLOOD_REQUEST',
        args.ticketId,
        args,
        args.idempotencyKey
      );
    }
  );

  // =========================================================================
  // Super Admin Sensitive Staging Tools (ROLE_ADMIN)
  // =========================================================================

  // 6. admin_update_request
  const adminRequestShape = {
    ticketId: z.string().min(1).describe('The blood request ticket ID (e.g. "REQ-1001")'),
    status: z.string().min(1).describe('Target status (e.g. "Active Matching", "Fulfilled", "Cancelled")'),
    priority: z.string().optional().describe('Priority level escalation (e.g. "CRITICAL", "HIGH", "NORMAL")'),
    notes: z.string().optional().describe('Administrative triage notes'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_update_request',
    'Stage an approval ticket to update blood request status and priority. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    adminRequestShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_update_request',
        'REQUEST',
        args.ticketId,
        args,
        args.idempotencyKey
      );
    }
  );

  // Alias for backward compatibility
  server.tool(
    'request_triage_blood_request',
    'Alias for request_admin_update_request. Stage an approval ticket to triage blood requests. Requires ROLE_ADMIN.',
    adminRequestShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_update_request',
        'REQUEST',
        args.ticketId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 7. admin_review_hospital
  const reviewHospitalShape = {
    hospitalReferenceId: z.string().min(1).describe('Hospital reference ID (e.g. "HOSP-1001")'),
    decision: z.enum(['APPROVED', 'REJECTED']).describe('Accreditation decision: APPROVED or REJECTED'),
    reviewerNotes: z.string().optional().describe('Accreditation verification notes'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_review_hospital',
    'Stage an approval ticket to approve or reject a hospital accreditation. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    reviewHospitalShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_review_hospital',
        'HOSPITAL',
        args.hospitalReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // Alias for backward compatibility
  server.tool(
    'request_review_hospital',
    'Alias for request_admin_review_hospital. Requires ROLE_ADMIN.',
    reviewHospitalShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_review_hospital',
        'HOSPITAL',
        args.hospitalReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 8. admin_suspend_hospital
  const suspendHospitalShape = {
    hospitalReferenceId: z.string().min(1).describe('Hospital reference ID to suspend'),
    reason: z.string().min(5).describe('Regulatory or clinical suspension reason'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_suspend_hospital',
    'Stage an approval ticket to suspend a hospital facility. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    suspendHospitalShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_suspend_hospital',
        'HOSPITAL',
        args.hospitalReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  server.tool(
    'request_suspend_hospital',
    'Alias for request_admin_suspend_hospital. Requires ROLE_ADMIN.',
    suspendHospitalShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_suspend_hospital',
        'HOSPITAL',
        args.hospitalReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 9. admin_reinstate_hospital
  const reinstateHospitalShape = {
    hospitalReferenceId: z.string().min(1).describe('Hospital reference ID to reinstate'),
    notes: z.string().optional().describe('Reinstatement notes and justification'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_reinstate_hospital',
    'Stage an approval ticket to reinstate a suspended hospital. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    reinstateHospitalShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_reinstate_hospital',
        'HOSPITAL',
        args.hospitalReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  server.tool(
    'request_reinstate_hospital',
    'Alias for request_admin_reinstate_hospital. Requires ROLE_ADMIN.',
    reinstateHospitalShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_reinstate_hospital',
        'HOSPITAL',
        args.hospitalReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 10. admin_verify_doctor
  const verifyDoctorShape = {
    doctorReferenceId: z.string().min(1).describe('Doctor reference ID (e.g. "DOC-1001")'),
    notes: z.string().optional().describe('Medical council license verification notes'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_verify_doctor',
    'Stage an approval ticket to verify and accredit a doctor credentials. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    verifyDoctorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_verify_doctor',
        'DOCTOR',
        args.doctorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  server.tool(
    'request_verify_doctor',
    'Alias for request_admin_verify_doctor. Requires ROLE_ADMIN.',
    verifyDoctorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_verify_doctor',
        'DOCTOR',
        args.doctorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 11. admin_suspend_doctor
  const suspendDoctorShape = {
    doctorReferenceId: z.string().min(1).describe('Doctor reference ID to suspend'),
    reason: z.string().min(5).describe('Administrative suspension reason'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_suspend_doctor',
    'Stage an approval ticket to suspend a doctor practicing status. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    suspendDoctorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_suspend_doctor',
        'DOCTOR',
        args.doctorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  server.tool(
    'request_suspend_doctor',
    'Alias for request_admin_suspend_doctor. Requires ROLE_ADMIN.',
    suspendDoctorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_suspend_doctor',
        'DOCTOR',
        args.doctorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 12. admin_reinstate_doctor
  const reinstateDoctorShape = {
    doctorReferenceId: z.string().min(1).describe('Doctor reference ID to reinstate'),
    notes: z.string().optional().describe('Reinstatement notes'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_reinstate_doctor',
    'Stage an approval ticket to reinstate a suspended doctor. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    reinstateDoctorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_reinstate_doctor',
        'DOCTOR',
        args.doctorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  server.tool(
    'request_reinstate_doctor',
    'Alias for request_admin_reinstate_doctor. Requires ROLE_ADMIN.',
    reinstateDoctorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_reinstate_doctor',
        'DOCTOR',
        args.doctorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 13. admin_reveal_donor_contact
  const revealDonorShape = {
    donorReferenceId: z.string().min(1).describe('Donor reference ID (e.g. "DONOR-1001")'),
    reason: z.string().min(5).describe('Mandatory clinical emergency justification for PII reveal'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_reveal_donor_contact',
    'Stage an approval ticket to reveal donor emergency contact details. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    revealDonorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_reveal_donor_contact',
        'DONOR_REVEAL',
        args.donorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  server.tool(
    'request_reveal_donor_contact',
    'Alias for request_admin_reveal_donor_contact. Requires ROLE_ADMIN.',
    revealDonorShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_reveal_donor_contact',
        'DONOR_REVEAL',
        args.donorReferenceId,
        args,
        args.idempotencyKey
      );
    }
  );

  // 14. admin_update_platform_setting
  const updateSettingShape = {
    settingKey: z.string().min(1).describe('Platform setting key (e.g. "BROADCAST_EMERGENCY_SMS")'),
    settingValue: z.string().min(1).describe('New operational setting value'),
    description: z.string().optional().describe('Optional setting description or reason'),
    idempotencyKey: z.string().optional().describe('Optional client idempotency key'),
  };

  server.tool(
    'request_admin_update_platform_setting',
    'Stage an approval ticket to update a platform operational setting. Requires ROLE_ADMIN. Returns a PENDING approval ticket.',
    updateSettingShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_update_platform_setting',
        'SETTING',
        args.settingKey,
        args,
        args.idempotencyKey
      );
    }
  );

  server.tool(
    'request_update_platform_setting',
    'Alias for request_admin_update_platform_setting. Requires ROLE_ADMIN.',
    updateSettingShape,
    async (args) => {
      return stageHitlTicket(
        apiClient,
        'admin_update_platform_setting',
        'SETTING',
        args.settingKey,
        args,
        args.idempotencyKey
      );
    }
  );
}
