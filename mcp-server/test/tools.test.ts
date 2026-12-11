import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_STAGE_1_TOOLS, VERIFIED_PUBLIC_TOOLS, VERIFIED_AUTHENTICATED_TOOLS } from '../src/tools/registry.js';
import { evaluateCompatibility } from '../src/tools/bloodCompatibility.js';
import {
  BloodGroupSchema,
  ComponentTypeSchema,
  DateRangeFilterSchema,
  GetPublicRequestsSchema,
  GetHospitalPublicInventorySchema,
} from '../src/schemas/toolSchemas.js';

describe('MCP Initial Read-Only Tool Registry Tests', () => {
  it('should register exactly the verified public and authenticated read-only tools', () => {
    assert.equal(VERIFIED_PUBLIC_TOOLS.length, 8);
    assert.equal(VERIFIED_AUTHENTICATED_TOOLS.length, 18);
    assert.equal(ALL_STAGE_1_TOOLS.length, 26);

    // Verify all 8 public tools
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('get_system_health'));
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('get_public_dashboard_stats'));
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('get_approved_hospitals'));
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('get_public_requests'));
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('get_public_inventory_summary'));
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('get_hospital_public_inventory'));
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('check_blood_compatibility'));
    assert.ok(VERIFIED_PUBLIC_TOOLS.includes('get_eligible_donors'));

    // Verify authenticated tools
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_current_user_profile'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_donor_profile'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_donor_matching_requests'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_hospital_profile'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_hospital_inventory'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_hospital_inventory_summary'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_hospital_requests'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_hospital_activity'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_doctor_profile'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_doctor_verification_queue'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_dashboard_stats'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_analytics_summary'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_analytics_donors'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_analytics_requests'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_analytics_hospitals'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_analytics_doctors'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_inventory_alerts'));
    assert.ok(VERIFIED_AUTHENTICATED_TOOLS.includes('get_admin_audit_logs'));
  });

  it('must strictly prohibit any mutation, status change, unmasking, or HITL execution tools', () => {
    const PROHIBITED_TOOLS = [
      'adjust_stock',
      'adjust_inventory_stock',
      'discard_batch',
      'discard_inventory_batch',
      'update_inventory_batch_status',
      'create_inventory_batch',
      'update_donor_profile',
      'update_donor_availability',
      'reveal_donor_contact',
      'reveal_donor_contact_pii',
      'review_hospital',
      'review_hospital_accreditation',
      'suspend_hospital',
      'reinstate_hospital',
      'verify_doctor',
      'verify_doctor_credential',
      'suspend_doctor',
      'reinstate_doctor',
      'update_platform_settings',
      'submit_donor_medical_decision',
      'record_decision',
      'confirm_action',
      'execute_action',
    ];

    for (const prohibited of PROHIBITED_TOOLS) {
      assert.equal(
        ALL_STAGE_1_TOOLS.includes(prohibited as any),
        false,
        `Security violation: Prohibited mutating/HITL tool '${prohibited}' found in Stage 1 tool registry!`
      );
    }
  });

  describe('Blood Compatibility Clinical Engine', () => {
    it('evaluates O- as universal RBC donor and AB+ as universal RBC recipient', () => {
      const oNeg = evaluateCompatibility('O-', 'RBC');
      assert.equal(oNeg.isUniversalDonor, true);
      assert.equal(oNeg.canDonateTo.length, 8);
      assert.deepEqual(oNeg.canReceiveFrom, ['O-']);

      const abPos = evaluateCompatibility('AB+', 'RBC');
      assert.equal(abPos.isUniversalRecipient, true);
      assert.equal(abPos.canReceiveFrom.length, 8);
      assert.deepEqual(abPos.canDonateTo, ['AB+']);
    });

    it('evaluates inverted plasma transfusion rules properly', () => {
      const abPos = evaluateCompatibility('AB+', 'PLASMA');
      assert.equal(abPos.isUniversalDonor, true); // Universal plasma donor
      assert.deepEqual(abPos.canDonateTo, ['AB+', 'AB-']);

      const oNeg = evaluateCompatibility('O-', 'PLASMA');
      assert.equal(oNeg.isUniversalRecipient, true); // Universal plasma recipient
      assert.equal(oNeg.canReceiveFrom.length, 8);
    });
  });

  describe('Zod Input Schemas Validation', () => {
    it('accepts valid blood groups and rejects invalid strings', () => {
      assert.equal(BloodGroupSchema.parse('O-'), 'O-');
      assert.equal(BloodGroupSchema.parse('AB+'), 'AB+');
      assert.throws(() => BloodGroupSchema.parse('XYZ'));
      assert.throws(() => BloodGroupSchema.parse('O_POS'));
    });

    it('validates date range format strictly as YYYY-MM-DD', () => {
      const valid = DateRangeFilterSchema.parse({ startDate: '2026-01-01', endDate: '2026-12-31' });
      assert.equal(valid.startDate, '2026-01-01');

      assert.throws(() => DateRangeFilterSchema.parse({ startDate: '01/01/2026' }));
      assert.throws(() => DateRangeFilterSchema.parse({ startDate: '2026-1-1' }));
    });

    it('validates hospital public inventory reference ID requirement', () => {
      const valid = GetHospitalPublicInventorySchema.parse({ hospitalReferenceId: 'HSP-101' });
      assert.equal(valid.hospitalReferenceId, 'HSP-101');

      assert.throws(() => GetHospitalPublicInventorySchema.parse({ hospitalReferenceId: '' }));
      assert.throws(() => GetHospitalPublicInventorySchema.parse({}));
    });
  });
});
