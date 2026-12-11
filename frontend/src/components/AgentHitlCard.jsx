import { useState, useEffect } from 'react';
import { ShieldAlert, ShieldCheck, Clock, CheckCircle2, XCircle, AlertTriangle, ArrowRight, Loader2 } from 'lucide-react';
import { apiService } from '../services/api';
import { formatToolName } from './HitlTicketCard';

export default function AgentHitlCard({ ticket, onExecuted }) {
  const [status, setStatus] = useState(ticket?.status || 'PENDING');
  const [timeLeftStr, setTimeLeftStr] = useState('');
  const [isLapsed, setIsLapsed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [executionResult, setExecutionResult] = useState(null);

  useEffect(() => {
    if (!ticket?.expiresAt || status !== 'PENDING') return;

    const updateCountdown = () => {
      const expTime = new Date(ticket.expiresAt).getTime();
      const diffMs = expTime - Date.now();

      if (diffMs <= 0) {
        setTimeLeftStr('Expired');
        setIsLapsed(true);
        setStatus('EXPIRED');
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
  }, [ticket?.expiresAt, status]);

  // Confirm execution handler: STRICTLY invokes existing Spring Boot HITL API
  const handleConfirm = async () => {
    if (submitting || status !== 'PENDING' || isLapsed) return;
    setSubmitting(true);
    setActionError(null);

    try {
      const res = await apiService.confirmHitlTicket(ticket.ticketReferenceId);
      setStatus('EXECUTED');
      setExecutionResult(res);
      onExecuted?.(ticket.ticketReferenceId, 'EXECUTED', res);
    } catch (err) {
      if (err.status === 410) {
        setStatus('EXPIRED');
        setActionError('Ticket has expired and can no longer be confirmed. (HTTP 410)');
      } else if (err.status === 403) {
        setActionError(err.message || 'Access Denied: You do not possess the required role to confirm this action. (HTTP 403)');
      } else if (err.status === 409) {
        setActionError('Conflict: This ticket has already been processed or locked by another operator. (HTTP 409)');
      } else {
        setActionError(err.message || 'Failed to execute operation. Please verify network and credentials.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Cancel execution handler: STRICTLY invokes existing Spring Boot HITL API
  const handleCancel = async () => {
    if (submitting || status !== 'PENDING') return;
    setSubmitting(true);
    setActionError(null);

    try {
      await apiService.cancelHitlTicket(ticket.ticketReferenceId, 'Cancelled in chat by operator');
      setStatus('CANCELLED');
      onExecuted?.(ticket.ticketReferenceId, 'CANCELLED');
    } catch (err) {
      setActionError(err.message || 'Failed to cancel ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const isActionable = status === 'PENDING' && !isLapsed;

  return (
    <div 
      className="agent-hitl-card"
      style={{
        marginTop: '12px',
        marginBottom: '12px',
        borderRadius: '12px',
        border: status === 'EXECUTED' 
          ? '1px solid rgba(16, 185, 129, 0.4)'
          : status === 'CANCELLED' || status === 'EXPIRED'
          ? '1px solid rgba(148, 163, 184, 0.3)'
          : '1px solid rgba(245, 158, 11, 0.5)',
        background: status === 'EXECUTED'
          ? 'rgba(16, 185, 129, 0.04)'
          : status === 'CANCELLED' || status === 'EXPIRED'
          ? 'rgba(241, 245, 249, 0.5)'
          : 'rgba(254, 243, 199, 0.45)',
        padding: '16px',
        boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05)',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {status === 'EXECUTED' ? (
            <ShieldCheck size={18} color="#10b981" />
          ) : status === 'CANCELLED' || status === 'EXPIRED' ? (
            <XCircle size={18} color="#94a3b8" />
          ) : (
            <ShieldAlert size={18} color="#d97706" />
          )}
          <span style={{ 
            fontSize: '0.86rem', 
            fontWeight: 700, 
            color: status === 'EXECUTED' ? '#065f46' : status === 'CANCELLED' || status === 'EXPIRED' ? '#64748b' : '#92400e',
            textTransform: 'uppercase',
            letterSpacing: '0.04em'
          }}>
            {status === 'EXECUTED' 
              ? 'Operation Confirmed & Executed' 
              : status === 'CANCELLED'
              ? 'Operation Cancelled'
              : status === 'EXPIRED'
              ? 'Approval Request Expired'
              : 'Human Approval Required'}
          </span>
        </div>

        {/* Status Badge */}
        {status === 'PENDING' && (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '20px',
            fontSize: '0.74rem',
            fontWeight: 600,
            background: isLapsed ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.15)',
            color: isLapsed ? '#dc2626' : '#d97706',
          }}>
            <Clock size={12} />
            {isLapsed ? 'Expired' : `Expires in ${timeLeftStr}`}
          </span>
        )}
        {status === 'EXECUTED' && (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '20px',
            fontSize: '0.74rem',
            fontWeight: 600,
            background: 'rgba(16, 185, 129, 0.12)',
            color: '#059669',
          }}>
            <CheckCircle2 size={12} /> Executed
          </span>
        )}
        {(status === 'CANCELLED' || status === 'EXPIRED') && (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '20px',
            fontSize: '0.74rem',
            fontWeight: 600,
            background: 'rgba(148, 163, 184, 0.15)',
            color: '#64748b',
          }}>
            <XCircle size={12} /> {status}
          </span>
        )}
      </div>

      {/* Ticket Details Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '8px',
        padding: '10px 12px',
        borderRadius: '8px',
        background: 'rgba(255, 255, 255, 0.85)',
        border: '1px solid rgba(0, 0, 0, 0.05)',
        fontSize: '0.82rem',
        marginBottom: '12px'
      }}>
        <div>
          <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Action</span>
          <strong style={{ color: '#1e293b' }}>{formatToolName(ticket.toolName)}</strong>
        </div>
        <div>
          <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Target Entity</span>
          <span style={{ color: '#1e293b', fontWeight: 600 }}>
            {ticket.targetType || 'Resource'}
            {ticket.targetId && <code style={{ marginLeft: '4px', fontSize: '0.74rem', background: '#f1f5f9', padding: '1px 4px', borderRadius: '3px' }}>{ticket.targetId}</code>}
          </span>
        </div>
        <div>
          <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Ticket Reference</span>
          <code style={{ color: '#0f172a', fontWeight: 600, fontSize: '0.76rem', background: '#f8fafc', padding: '2px 6px', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
            {ticket.ticketReferenceId}
          </code>
        </div>
        <div>
          <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Authorization Gate</span>
          <span style={{ color: '#475569', fontWeight: 600 }}>{ticket.requiresRole || 'Clinical Operator'}</span>
        </div>
      </div>

      {/* Clinical Message / Reason */}
      {ticket.message && (
        <div style={{ fontSize: '0.82rem', color: '#4b5563', marginBottom: '12px', lineHeight: 1.45 }}>
          {ticket.message}
        </div>
      )}

      {/* Action Error Banner */}
      {actionError && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '6px',
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.25)',
          color: '#b91c1c',
          fontSize: '0.78rem',
          marginBottom: '10px'
        }}>
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span>{actionError}</span>
        </div>
      )}

      {/* Success Notification */}
      {status === 'EXECUTED' && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '6px',
          background: 'rgba(16, 185, 129, 0.08)',
          border: '1px solid rgba(16, 185, 129, 0.25)',
          color: '#065f46',
          fontSize: '0.78rem'
        }}>
          <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
          <span>
            Mutation confirmed by authorized operator and atomically recorded in audit trail.
            {executionResult?.isReplay && ' (Idempotent replay)'}
          </span>
        </div>
      )}

      {/* Action Buttons (Strictly human-confirmed via Spring Boot HITL API) */}
      {isActionable && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            aria-label="Approve and execute operation"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: '6px',
              background: '#059669',
              color: '#ffffff',
              border: 'none',
              fontWeight: 600,
              fontSize: '0.82rem',
              cursor: submitting ? 'not-allowed' : 'pointer',
              opacity: submitting ? 0.7 : 1,
              transition: 'background 0.2s',
            }}
            onMouseOver={(e) => { if (!submitting) e.currentTarget.style.background = '#047857'; }}
            onMouseOut={(e) => { if (!submitting) e.currentTarget.style.background = '#059669'; }}
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Executing...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                <span>Review & Approve</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCancel}
            disabled={submitting}
            aria-label="Cancel staged operation"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '6px',
              background: '#f1f5f9',
              color: '#475569',
              border: '1px solid #cbd5e1',
              fontWeight: 600,
              fontSize: '0.82rem',
              cursor: submitting ? 'not-allowed' : 'pointer',
              opacity: submitting ? 0.7 : 1,
            }}
            onMouseOver={(e) => { if (!submitting) e.currentTarget.style.background = '#e2e8f0'; }}
            onMouseOut={(e) => { if (!submitting) e.currentTarget.style.background = '#f1f5f9'; }}
          >
            <XCircle size={14} />
            <span>Cancel</span>
          </button>
        </div>
      )}
    </div>
  );
}
