import { useState, useEffect } from 'react';
import { 
  X, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Lock, 
  RotateCcw, 
  AlertCircle,
  FileText,
  UserCheck
} from 'lucide-react';
import apiService from '../services/api';
import { formatToolName } from './HitlTicketCard';

export default function HitlApprovalModal({ ticket, onClose, onActionComplete }) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [successResult, setSuccessResult] = useState(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [cancelMode, setCancelMode] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [timeLeftStr, setTimeLeftStr] = useState('');
  const [isLapsed, setIsLapsed] = useState(false);

  // Expiration countdown effect
  useEffect(() => {
    if (!ticket?.expiresAt || ticket.status !== 'PENDING') return;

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

  if (!ticket) return null;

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

  // Confirm execution handler
  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessResult(null);

    try {
      const res = await apiService.confirmHitlTicket(ticket.ticketReferenceId);
      setSuccessResult({
        isReplay: res.isReplay,
        message: res.isReplay 
          ? 'Idempotent Replay Verified — This ticket was previously executed. Original safe result replayed.'
          : (res.message || 'Operation executed and committed atomically in MySQL.'),
        data: res.data,
      });
      if (onActionComplete) {
        onActionComplete({ ...ticket, status: 'EXECUTED' });
      }
    } catch (err) {
      if (err.status === 410) {
        setErrorMsg('Ticket has expired and can no longer be confirmed. (HTTP 410 Gone)');
        setIsLapsed(true);
      } else if (err.status === 409) {
        setErrorMsg(err.message || 'Idempotency key reuse conflict detected. (HTTP 409 Conflict)');
      } else if (err.status === 403) {
        setErrorMsg(err.message || 'Access Denied: You do not possess the required role to confirm this action. (HTTP 403 Forbidden)');
      } else if (err.status === 401) {
        setErrorMsg('Session expired or unauthenticated. Please sign in again. (HTTP 401 Unauthorized)');
      } else {
        setErrorMsg(err.message || 'Execution failed. The transaction rolled back cleanly.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Reject ticket handler
  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      setErrorMsg('Mandatory clinical/governance rejection reason is required.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await apiService.rejectHitlTicket(ticket.ticketReferenceId, rejectionReason.trim());
      setSuccessResult({
        message: res.message || 'Approval ticket rejected successfully.',
      });
      if (onActionComplete) {
        onActionComplete({ ...ticket, status: 'REJECTED', rejectionReason: rejectionReason.trim() });
      }
    } catch (err) {
      if (err.status === 410) {
        setErrorMsg('Approval ticket has already expired.');
        setIsLapsed(true);
      } else {
        setErrorMsg(err.message || 'Failed to reject approval ticket.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Cancel ticket handler
  const handleCancel = async () => {
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await apiService.cancelHitlTicket(ticket.ticketReferenceId, cancelReason.trim() || 'Cancelled by operator');
      setSuccessResult({
        message: res.message || 'Approval ticket cancelled successfully.',
      });
      if (onActionComplete) {
        onActionComplete({ ...ticket, status: 'CANCELLED' });
      }
    } catch (err) {
      if (err.status === 410) {
        setErrorMsg('Approval ticket has already expired.');
        setIsLapsed(true);
      } else {
        setErrorMsg(err.message || 'Failed to cancel approval ticket.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isPending = ticket.status === 'PENDING' && !isLapsed && !successResult;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '680px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={20} style={{ color: 'var(--crimson-primary, #c51636)' }} />
              <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '700', color: '#0f172a' }}>
                {formatToolName(ticket.toolName)}
              </h3>
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px' }}>
              Ticket Reference: <code style={{ color: '#c51636', background: '#fff1f2', padding: '1px 6px', borderRadius: '4px' }}>{ticket.ticketReferenceId}</code>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close approval modal"
            onClick={onClose}
            disabled={submitting}
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              color: '#475569',
              cursor: submitting ? 'not-allowed' : 'pointer',
              padding: '6px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Expiration Countdown Banner */}
          {ticket.status === 'PENDING' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                borderRadius: '8px',
                background: isLapsed ? '#fef2f2' : '#fffbeb',
                border: isLapsed ? '1px solid #fecaca' : '1px solid #fde68a',
                color: isLapsed ? '#b91c1c' : '#b45309',
                fontSize: '0.9rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} />
                <span>
                  {isLapsed ? 'This approval ticket has expired (5-minute TTL lapsed).' : 'Human-in-the-Loop review window active:'}
                </span>
              </div>
              <strong style={{ fontSize: '1rem' }}>
                {isLapsed ? 'EXPIRED' : timeLeftStr}
              </strong>
            </div>
          )}

          {/* Success Banner */}
          {successResult && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                padding: '14px 16px',
                borderRadius: '8px',
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#065f46',
                fontSize: '0.9rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '600' }}>
                <CheckCircle2 size={18} />
                <span>{successResult.isReplay ? 'Replay Success' : 'Execution Successful'}</span>
              </div>
              <div>{successResult.message}</div>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '12px 16px',
                borderRadius: '8px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.88rem',
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <div>{errorMsg}</div>
            </div>
          )}

          {/* Staging & Audit Metadata */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '14px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '12px',
              fontSize: '0.85rem',
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: '600' }}>TARGET ENTITY</div>
              <strong style={{ color: '#0f172a' }}>{ticket.targetType} / {ticket.targetId}</strong>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: '600' }}>REQUIRED ROLE</div>
              <code style={{ color: '#1d4ed8', fontWeight: '600' }}>{ticket.requiredRole}</code>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: '600' }}>STAGED BY</div>
              <span style={{ color: '#0f172a', fontWeight: '600' }}>{ticket.actorUsername || 'User'}</span>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: '600' }}>CURRENT STATUS</div>
              <span style={{ fontWeight: '700', color: ticket.status === 'EXECUTED' ? '#047857' : (ticket.status === 'PENDING' ? '#b45309' : '#b91c1c') }}>
                {ticket.status}
              </span>
            </div>
          </div>

          {/* Canonical Stored Parameters */}
          <div>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.9rem', color: '#0f172a', fontWeight: '700' }}>
              Canonical Parameters Under Cryptographic Row Lock
            </h4>
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '14px',
                fontSize: '0.85rem',
                lineHeight: '1.6',
              }}
            >
              {Object.keys(parsedParams).length === 0 ? (
                <span style={{ color: '#64748b' }}>No parameters attached.</span>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <tbody>
                    {Object.entries(parsedParams).map(([k, v]) => (
                      <tr key={k} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '6px 8px', color: '#475569', width: '35%', fontWeight: '600' }}>
                          {k}
                        </td>
                        <td style={{ padding: '6px 8px', color: '#0f172a', fontFamily: typeof v === 'number' || k.toLowerCase().includes('id') || k.toLowerCase().includes('key') ? 'monospace' : 'inherit' }}>
                          {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {ticket.toolName === 'admin_reveal_donor_contact' && (
              <div style={{ fontSize: '0.75rem', color: '#047857', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Lock size={12} />
                <span>Strict PII Defense: Contact details remain unmasked only in authorized clinical view; never written to audit trails or cache.</span>
              </div>
            )}
          </div>

          {/* Reject Reason Form */}
          {rejectMode && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '14px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.85rem', color: '#991b1b', fontWeight: '600' }}>
                Mandatory Rejection Justification:
              </label>
              <textarea
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Enter clinical or regulatory reason for rejecting this operation..."
                rows={3}
                style={{
                  width: '100%',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  color: '#0f172a',
                  padding: '8px',
                  fontSize: '0.85rem',
                }}
              />
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setRejectMode(false)}
                  disabled={submitting}
                  style={{ padding: '6px 12px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#334155', borderRadius: '6px', fontWeight: '600', cursor: submitting ? 'not-allowed' : 'pointer' }}
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={submitting || !rejectionReason.trim()}
                  style={{ padding: '6px 14px', background: (submitting || !rejectionReason.trim()) ? '#fca5a5' : '#dc2626', border: 'none', color: '#ffffff', borderRadius: '6px', fontWeight: '600', cursor: (submitting || !rejectionReason.trim()) ? 'not-allowed' : 'pointer' }}
                >
                  {submitting ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </div>
          )}

          {/* Cancel Reason Form */}
          {cancelMode && (
            <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: '14px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.85rem', color: '#0f172a', fontWeight: '600' }}>
                Cancellation Reason (Optional):
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancelling ticket..."
                style={{
                  width: '100%',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  color: '#0f172a',
                  padding: '8px',
                  fontSize: '0.85rem',
                }}
              />
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setCancelMode(false)}
                  disabled={submitting}
                  style={{ padding: '6px 12px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#334155', borderRadius: '6px', fontWeight: '600', cursor: submitting ? 'not-allowed' : 'pointer' }}
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={submitting}
                  style={{ padding: '6px 14px', background: submitting ? '#94a3b8' : '#475569', border: 'none', color: '#ffffff', borderRadius: '6px', fontWeight: '600', cursor: submitting ? 'not-allowed' : 'pointer' }}
                >
                  {submitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Lock size={13} />
            <span>Pessimistic MySQL row lock enforces atomic business execution</span>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '8px 16px',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                color: '#334155',
                fontWeight: '600',
                cursor: submitting ? 'not-allowed' : 'pointer',
                fontSize: '0.85rem',
              }}
            >
              Close
            </button>

            {isPending && !rejectMode && !cancelMode && (
              <>
                <button
                  type="button"
                  onClick={() => setCancelMode(true)}
                  disabled={submitting}
                  style={{
                    padding: '8px 14px',
                    background: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    color: '#475569',
                    fontWeight: '600',
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    fontSize: '0.85rem',
                  }}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => setRejectMode(true)}
                  disabled={submitting}
                  style={{
                    padding: '8px 14px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: '8px',
                    color: '#b91c1c',
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                  }}
                >
                  Reject
                </button>

                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={submitting || isLapsed}
                  style={{
                    padding: '8px 20px',
                    background: (submitting || isLapsed) ? '#94a3b8' : 'var(--crimson-primary, #c51636)',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#ffffff',
                    cursor: submitting || isLapsed ? 'not-allowed' : 'pointer',
                    fontSize: '0.85rem',
                    fontWeight: '700',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: (submitting || isLapsed) ? 'none' : '0 4px 12px rgba(197, 22, 54, 0.25)',
                  }}
                >
                  <ShieldCheck size={16} />
                  <span>{submitting ? 'Executing Mutex...' : 'Confirm & Execute'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
