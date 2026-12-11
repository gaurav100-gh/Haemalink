import { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  FileText, 
  Database,
  ArrowRight
} from 'lucide-react';

export const TOOL_DISPLAY_NAMES = {
  adjust_hospital_stock: 'Stock Adjustment',
  create_inventory_batch: 'New Inventory Batch',
  update_inventory_status: 'Inventory Status Update',
  discard_inventory_batch: 'Biohazard Batch Disposal',
  update_hospital_request_status: 'Emergency Request Update',
  admin_update_request: 'Blood Request Triage',
  admin_review_hospital: 'Hospital Accreditation Review',
  admin_suspend_hospital: 'Hospital Facility Suspension',
  admin_reinstate_hospital: 'Hospital Facility Reinstatement',
  admin_verify_doctor: 'Doctor Credential Verification',
  admin_suspend_doctor: 'Doctor Practicing Suspension',
  admin_reinstate_doctor: 'Doctor Reinstatement',
  admin_reveal_donor_contact: 'Donor Emergency Contact Reveal',
  admin_update_platform_setting: 'Platform Operational Setting',
};

export function formatToolName(toolName) {
  return TOOL_DISPLAY_NAMES[toolName] || toolName?.replace(/_/g, ' ') || 'Sensitive Operation';
}

export default function HitlTicketCard({ ticket, onInspect }) {
  const [timeLeftStr, setTimeLeftStr] = useState('');
  const [isLapsed, setIsLapsed] = useState(false);

  useEffect(() => {
    if (!ticket?.expiresAt || ticket.status !== 'PENDING') {
      return;
    }

    const updateCountdown = () => {
      const expTime = new Date(ticket.expiresAt).getTime();
      const diffMs = expTime - Date.now();

      if (diffMs <= 0) {
        setTimeLeftStr('Expired');
        setIsLapsed(true);
        return;
      }

      setIsLapsed(false);
      const totalSeconds = Math.floor(diffMs / 1000);
      const mins = Math.floor(totalSeconds / 60);
      const secs = totalSeconds % 60;
      setTimeLeftStr(`${mins}m ${secs < 10 ? '0' : ''}${secs}s`);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [ticket?.expiresAt, ticket?.status]);

  let parsedParams = {};
  try {
    if (ticket.canonicalParametersJson) {
      parsedParams = typeof ticket.canonicalParametersJson === 'string'
        ? JSON.parse(ticket.canonicalParametersJson)
        : ticket.canonicalParametersJson;
    }
  } catch {
    parsedParams = {};
  }

  const getStatusBadge = () => {
    const s = ticket.status;
    if (ticket.status === 'PENDING' && isLapsed) {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '4px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.75rem', fontWeight: '600' }}>
          <Clock size={12} /> Expired
        </span>
      );
    }
    if (s === 'PENDING') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '4px', background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', fontSize: '0.75rem', fontWeight: '600' }}>
          <Clock size={12} /> Pending Approval
        </span>
      );
    }
    if (s === 'EXECUTED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '4px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontSize: '0.75rem', fontWeight: '600' }}>
          <CheckCircle2 size={12} /> Executed
        </span>
      );
    }
    if (s === 'EXPIRED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '4px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.75rem', fontWeight: '600' }}>
          <Clock size={12} /> Expired
        </span>
      );
    }
    if (s === 'FAILED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '4px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.75rem', fontWeight: '600' }}>
          <XCircle size={12} /> Failed
        </span>
      );
    }
    if (s === 'CANCELLED' || s === 'REJECTED') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '4px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', fontSize: '0.75rem', fontWeight: '600' }}>
          <XCircle size={12} /> {s}
        </span>
      );
    }
    return <span style={{ fontSize: '0.75rem' }}>{s}</span>;
  };

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
        transition: 'border-color 0.2s',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: '#0f172a' }}>
              {formatToolName(ticket.toolName)}
            </h4>
            {getStatusBadge()}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '4px' }}>
            Ref: <code style={{ color: '#c51636', background: '#fff1f2', padding: '1px 5px', borderRadius: '4px' }}>{ticket.ticketReferenceId}</code>
          </div>
        </div>

        {ticket.status === 'PENDING' && !isLapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: '#b45309', background: '#fffbeb', padding: '4px 8px', borderRadius: '6px', border: '1px solid #fde68a' }}>
            <Clock size={13} />
            <span>Expires in: <strong>{timeLeftStr}</strong></span>
          </div>
        )}
      </div>

      {/* Target & Scope Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px', fontSize: '0.8rem', background: '#f8fafc', border: '1px solid #e2e8f0', padding: '10px', borderRadius: '8px' }}>
        <div>
          <span style={{ color: '#64748b' }}>Target Type: </span>
          <strong style={{ color: '#0f172a' }}>{ticket.targetType}</strong>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>Target ID: </span>
          <strong style={{ color: '#0f172a' }}>{ticket.targetId}</strong>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>Required Role: </span>
          <code style={{ color: '#1d4ed8', fontWeight: '600' }}>{ticket.requiredRole}</code>
        </div>
        <div>
          <span style={{ color: '#64748b' }}>Staged By: </span>
          <span style={{ color: '#0f172a', fontWeight: '600' }}>{ticket.actorUsername || 'User'}</span>
        </div>
      </div>

      {/* Parameter Highlights (Strictly PII-safe) */}
      <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: '1.4' }}>
        {parsedParams.reason && (
          <div><strong style={{ color: '#0f172a' }}>Clinical Rationale: </strong>{parsedParams.reason}</div>
        )}
        {parsedParams.notes && (
          <div><strong style={{ color: '#0f172a' }}>Notes: </strong>{parsedParams.notes}</div>
        )}
        {parsedParams.reviewerNotes && (
          <div><strong style={{ color: '#0f172a' }}>Reviewer Notes: </strong>{parsedParams.reviewerNotes}</div>
        )}
        {parsedParams.adjustmentUnits !== undefined && (
          <div><strong style={{ color: '#0f172a' }}>Adjustment Units: </strong>{parsedParams.adjustmentUnits > 0 ? `+${parsedParams.adjustmentUnits}` : parsedParams.adjustmentUnits}</div>
        )}
        {parsedParams.bloodGroup && (
          <div><strong style={{ color: '#0f172a' }}>Blood Group & Component: </strong>{parsedParams.bloodGroup} ({parsedParams.componentType || 'WHOLE_BLOOD'})</div>
        )}
        {parsedParams.settingKey && (
          <div><strong style={{ color: '#0f172a' }}>Setting Key: </strong><code>{parsedParams.settingKey}</code> = <code>{parsedParams.settingValue}</code></div>
        )}
      </div>

      {/* Terminal Rejection/Failure Details */}
      {ticket.rejectionReason && (
        <div style={{ fontSize: '0.78rem', color: '#b91c1c', background: '#fef2f2', padding: '6px 10px', borderRadius: '6px', borderLeft: '3px solid #ef4444' }}>
          <strong>Reason: </strong>{ticket.rejectionReason}
        </div>
      )}
      {ticket.failureReason && (
        <div style={{ fontSize: '0.78rem', color: '#b91c1c', background: '#fef2f2', padding: '6px 10px', borderRadius: '6px', borderLeft: '3px solid #ef4444' }}>
          <strong>Execution Failure: </strong>{ticket.failureReason}
        </div>
      )}

      {/* Card Footer Actions */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: '4px', gap: '8px' }}>
        <button
          type="button"
          onClick={() => onInspect(ticket)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '7px 14px',
            borderRadius: '8px',
            border: ticket.status === 'PENDING' && !isLapsed ? 'none' : '1px solid #cbd5e1',
            background: ticket.status === 'PENDING' && !isLapsed ? 'var(--crimson-primary, #c51636)' : '#f8fafc',
            color: ticket.status === 'PENDING' && !isLapsed ? '#ffffff' : '#334155',
            fontSize: '0.85rem',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'background 0.2s',
          }}
        >
          {ticket.status === 'PENDING' && !isLapsed ? (
            <>
              <ShieldCheck size={15} />
              <span>Review & Confirm</span>
            </>
          ) : (
            <>
              <FileText size={14} />
              <span>Inspect Details</span>
            </>
          )}
          <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
