import { z } from 'zod';

export const BloodGroupSchema = z.enum([
  'O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'
]);

export const ComponentTypeSchema = z.enum([
  'WHOLE_BLOOD', 'PRBC', 'PLATELETS', 'PLASMA'
]);

export const InventoryStatusSchema = z.enum([
  'AVAILABLE', 'RESERVED', 'EXPIRED', 'TRANSFUSED', 'DISCARDED'
]);

// 1. Public Tools Schemas
export const GetPublicRequestsSchema = z.object({
  status: z.string().optional().describe('Filter by blood request status (e.g. "Active Matching", "Fulfilled")'),
  bloodGroup: BloodGroupSchema.optional().describe('Filter by required blood group'),
  city: z.string().optional().describe('Filter by patient or hospital city'),
});

export const GetHospitalPublicInventorySchema = z.object({
  hospitalReferenceId: z
    .string()
    .min(1)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid hospital reference ID format (alphanumeric, hyphen, underscore only)')
    .describe('The unique reference ID of the hospital (e.g. "HOSP-1001")'),
});

export const CheckBloodCompatibilitySchema = z.object({
  bloodGroup: BloodGroupSchema.describe('Blood group to analyze (e.g. "O-", "AB+")'),
  component: z.enum(['RBC', 'PLASMA']).default('RBC').describe('Blood component to evaluate ("RBC" for packed red blood cells, "PLASMA" for fresh frozen plasma)'),
});

export const GetEligibleDonorsSchema = z.object({
  bloodGroup: BloodGroupSchema.optional().describe('Filter eligible donors by blood group (e.g. "O-", "A+")'),
  city: z.string().optional().describe('Filter eligible donors by city name (e.g. "Mumbai", "Bengaluru")'),
  location: z.string().optional().describe('Filter eligible donors by area or landmark substring'),
});

// 2. Authenticated Hospital Tools Schemas
export const GetHospitalInventorySchema = z.object({
  bloodGroup: BloodGroupSchema.optional().describe('Filter inventory by blood group'),
  status: InventoryStatusSchema.optional().describe('Filter inventory by status'),
  componentType: ComponentTypeSchema.optional().describe('Filter inventory by component type'),
});

export const GetHospitalInventorySummarySchema = z.object({
  lowStockThreshold: z
    .number()
    .int()
    .positive()
    .default(5)
    .optional()
    .describe('Units threshold for low-stock flagging (default 5)'),
});

// 3. Authenticated Super Admin Tools Schemas
export const DateRangeFilterSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD').optional().describe('Start date filter (YYYY-MM-DD)'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD').optional().describe('End date filter (YYYY-MM-DD)'),
});

export const GetAdminInventoryAlertsSchema = z.object({
  type: z.enum(['all', 'low-stock', 'expiry']).default('all').describe('Alert category to retrieve'),
  lowStockThreshold: z.number().int().positive().default(5).optional().describe('Units threshold for low-stock alert (default 5)'),
  expiryDaysThreshold: z.number().int().positive().default(7).optional().describe('Days threshold for expiry warning alert (default 7)'),
});

export const GetAdminAuditLogsSchema = z.object({
  targetType: z.string().optional().describe('Filter audit logs by target entity type (e.g. "INVENTORY", "HOSPITAL", "DOCTOR", "DONOR")'),
  targetId: z.string().optional().describe('Filter audit logs by specific target identifier'),
});
