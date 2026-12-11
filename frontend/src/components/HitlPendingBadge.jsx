import { ShieldAlert } from 'lucide-react';

export default function HitlPendingBadge({ count, onClick, label = 'Pending Approvals' }) {
  if (!count || count <= 0) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 10px',
        background: 'rgba(239, 68, 68, 0.12)',
        color: '#ef4444',
        border: '1px solid rgba(239, 68, 68, 0.3)',
        borderRadius: '9999px',
        fontSize: '0.8rem',
        fontWeight: '600',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.2s ease',
      }}
      title={`${count} pending HITL tickets requiring human review`}
    >
      <ShieldAlert size={14} style={{ color: '#ef4444' }} />
      <span>{count} {label}</span>
    </button>
  );
}
