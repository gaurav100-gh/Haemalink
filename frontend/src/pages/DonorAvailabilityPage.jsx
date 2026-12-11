import { useEffect, useMemo, useState } from 'react';
import { apiService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  CalendarClock,
  CalendarCheck,
  Clock,
  PauseCircle,
  Lock,
  Info,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  Users,
  ArrowRight,
} from 'lucide-react';

const STATUS_OPTIONS = [
  {
    value: 'Available Now',
    label: 'Available Now',
    icon: CalendarCheck,
    color: '#047857',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    description: 'Ready for an immediate donation request. This is the only availability that can make an approved donor eligible.',
  },
  {
    value: 'Available this Weekend',
    label: 'Available this Weekend',
    icon: Clock,
    color: '#1d4ed8',
    bg: '#eff6ff',
    border: '#bfdbfe',
    description: 'On standby for weekend donation drives. Not shown as immediately eligible.',
  },
  {
    value: 'Temporarily Unavailable',
    label: 'Temporarily Unavailable',
    icon: PauseCircle,
    color: '#b45309',
    bg: '#fffbeb',
    border: '#fde68a',
    description: 'Paused for personal reasons. The donor stays in the registry but is not eligible.',
  },
];

export default function DonorAvailabilityPage({ onNavigate }) {
  const { currentUser, isDonor } = useAuth();
  const [donors, setDonors] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadRegistry = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = await apiService.getDonors();
        if (!response || !response.success || !Array.isArray(response.data)) {
          throw new Error(response?.message || 'Unexpected response from the donor directory service.');
        }
        if (!cancelled) {
          setDonors(response.data);
        }
      } catch (err) {
        if (!cancelled) {
          setDonors([]);
          setLoadError(err.status
            ? err.message
            : 'Unable to reach the donor directory. Please verify backend connectivity.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadRegistry();
    return () => { cancelled = true; };
  }, [reloadToken]);

  // Aggregate counts only — no donor identity or contact detail is displayed.
  const snapshot = useMemo(() => {
    const counts = {};
    STATUS_OPTIONS.forEach((option) => { counts[option.value] = 0; });
    let other = 0;

    donors.forEach((donor) => {
      const status = donor.availabilityStatus || '';
      if (Object.prototype.hasOwnProperty.call(counts, status)) {
        counts[status] += 1;
      } else {
        other += 1;
      }
    });

    return { counts, other, total: donors.length };
  }, [donors]);

  return (
    <div style={{ maxWidth: '1120px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Header */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 16px',
          borderRadius: '30px',
          background: 'rgba(197, 22, 54, 0.08)',
          color: 'var(--crimson-primary)',
          fontSize: '0.78rem',
          fontWeight: 800,
          textTransform: 'uppercase',
          marginBottom: '12px',
        }}>
          <CalendarClock size={14} />
          <span>Donor Availability Management</span>
        </div>
        <h1 style={{ fontSize: 'clamp(1.9rem, 3vw, 2.5rem)', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
          Control When You Can Donate
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '760px', fontSize: '0.95rem', margin: 0 }}>
          Availability tells HaemaLink whether you are ready for an immediate request, on weekend standby,
          or temporarily paused. It is separate from medical verification: changing availability never
          changes a medical decision.
        </p>
      </div>

      {/* Authenticated Donor Portal notice */}
      <div style={{
        background: '#eff6ff',
        border: '1px solid #bfdbfe',
        borderRadius: '18px',
        padding: '16px 20px',
        marginBottom: '24px',
        display: 'flex',
        gap: '12px',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
      }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flex: '1 1 320px' }}>
          <ShieldCheck size={20} color="#1d4ed8" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.84rem', color: '#1e3a8a', lineHeight: 1.6 }}>
            <strong>Self-service updates are live in the Donor Portal.</strong> Changing donation availability requires an authenticated donor account so only you can modify your own status.
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(currentUser && isDonor() ? 'donor-portal' : 'login')}
          className="btn-primary"
          style={{ padding: '10px 18px', fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <span>{currentUser && isDonor() ? 'Open Donor Portal' : 'Sign In to Update Availability'}</span>
          <ArrowRight size={15} />
        </button>
      </div>

      {/* Registry snapshot */}
      <div className="glass-panel" style={{
        padding: '24px',
        borderRadius: '24px',
        marginBottom: '28px',
        background: 'rgba(255, 255, 255, 0.95)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Users size={18} color="var(--crimson-primary)" />
            <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Registry Availability Snapshot
            </h2>
          </div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            Aggregate counts only · {snapshot.total} registered
          </span>
        </div>

        {isLoading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            <RefreshCw size={16} className="animate-spin" />
            <span>Loading availability counts…</span>
          </div>
        )}

        {!isLoading && loadError && (
          <div role="alert" style={{
            display: 'flex',
            gap: '10px',
            alignItems: 'flex-start',
            padding: '12px 14px',
            borderRadius: '12px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: '0.84rem',
          }}>
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{loadError}</span>
            <button
              onClick={() => setReloadToken(token => token + 1)}
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.76rem' }}
            >
              <RefreshCw size={13} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {!isLoading && !loadError && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '14px',
          }}>
            {STATUS_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <div key={option.value} style={{
                  padding: '16px',
                  borderRadius: '16px',
                  background: option.bg,
                  border: `1px solid ${option.border}`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: option.color, fontSize: '0.78rem', fontWeight: 800, marginBottom: '6px' }}>
                    <Icon size={14} />
                    <span>{option.label}</span>
                  </div>
                  <div style={{ fontSize: '1.7rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
                    {snapshot.counts[option.value]}
                  </div>
                </div>
              );
            })}
            {snapshot.other > 0 && (
              <div style={{
                padding: '16px',
                borderRadius: '16px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#475569', fontSize: '0.78rem', fontWeight: 800, marginBottom: '6px' }}>
                  <Info size={14} />
                  <span>Legacy status values</span>
                </div>
                <div style={{ fontSize: '1.7rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
                  {snapshot.other}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Status options explained */}
      <div style={{ marginBottom: '28px' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 14px' }}>
          Availability Options
        </h2>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '16px',
        }}>
          {STATUS_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <div key={option.value} className="glass-panel" style={{
                padding: '20px',
                borderRadius: '20px',
                background: 'rgba(255, 255, 255, 0.95)',
              }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  background: option.bg,
                  color: option.color,
                  border: `1px solid ${option.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '12px',
                }}>
                  <Icon size={19} />
                </div>
                <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.95rem', marginBottom: '6px' }}>
                  {option.label}
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {option.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Authenticated Portal Redirect Card */}
      <div className="glass-panel" style={{
        padding: '28px',
        borderRadius: '24px',
        background: 'rgba(255, 255, 255, 0.95)',
        marginBottom: '28px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '18px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 320px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'rgba(197, 22, 54, 0.08)',
            color: 'var(--crimson-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <Lock size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '1rem', marginBottom: '4px' }}>
              Manage Your Availability in the Authenticated Donor Portal
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Sign in with your <code>ROLE_DONOR</code> account to switch between Available Now, This Weekend, and Temporarily Unavailable with audit protection.
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate(currentUser && isDonor() ? 'donor-portal' : 'login')}
          className="btn-primary"
          style={{
            padding: '12px 22px',
            fontSize: '0.88rem',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>{currentUser && isDonor() ? 'Go to Donor Portal' : 'Sign In as Donor'}</span>
          <ArrowRight size={16} />
        </button>
      </div>

      {/* Medical vs availability */}
      <div style={{
        display: 'flex',
        gap: '12px',
        alignItems: 'flex-start',
        padding: '18px 20px',
        borderRadius: '18px',
        background: 'rgba(255, 241, 242, 0.85)',
        border: '1px solid rgba(225, 29, 72, 0.2)',
        fontSize: '0.84rem',
        color: '#7f1d1d',
        lineHeight: 1.6,
      }}>
        <ShieldCheck size={20} style={{ flexShrink: 0, marginTop: '1px' }} color="var(--crimson-primary)" />
        <div>
          <strong>Availability is not medical eligibility.</strong> A donor appears as eligible only when a
          verified doctor has approved them <em>and</em> their availability is &quot;Available Now&quot;.
          Setting availability yourself will never bypass a pending or rejected medical review. Review the
          current eligible and pending donors on the{' '}
          <button
            onClick={() => onNavigate('find-donors')}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'var(--crimson-primary)',
              fontWeight: 800,
              cursor: 'pointer',
              textDecoration: 'underline',
              font: 'inherit',
            }}
          >
            Find Donors
          </button>{' '}
          page.
        </div>
      </div>
    </div>
  );
}
