import { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Stethoscope,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  RotateCcw,
  AlertTriangle,
  Clock,
  Info,
  UserCheck,
  Lock,
  ArrowRight,
  Link as LinkIcon,
  FileCheck2,
} from 'lucide-react';

const DECISION_META = {
  APPROVED: {
    label: 'Approve',
    icon: CheckCircle2,
    color: '#047857',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    success: 'approved',
  },
  REJECTED: {
    label: 'Reject',
    icon: XCircle,
    color: '#b91c1c',
    bg: '#fef2f2',
    border: '#fecaca',
    success: 'rejected',
  },
  DEFERRED: {
    label: 'Request re-check',
    icon: RotateCcw,
    color: '#b45309',
    bg: '#fffbeb',
    border: '#fde68a',
    success: 'deferred for re-check',
  },
};

const STATUS_LABELS = {
  UNVERIFIED: { label: 'Not reviewed', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  DEFERRED: { label: 'Re-check requested', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  REJECTED: { label: 'Rejected', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  APPROVED: { label: 'Approved', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
};

function describeError(err) {
  if (err && err.status === 401) {
    return 'Your session has expired or authentication is invalid. Please sign in again.';
  }
  if (err && err.status === 403) {
    return err.message || 'Access denied: Clinician account must be verified by Super Admin to perform this action.';
  }
  if (err && err.status === 404) {
    return err.message || 'The requested resource was not found.';
  }
  if (err && err.message) {
    return err.message;
  }
  return 'Unable to reach the verification service. Please verify backend connectivity.';
}

function formatTimestamp(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleString();
}

function StatusPill({ status }) {
  const meta = STATUS_LABELS[status] || STATUS_LABELS.UNVERIFIED;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '3px 10px',
      borderRadius: '10px',
      backgroundColor: meta.bg,
      color: meta.color,
      border: `1px solid ${meta.border}`,
      fontSize: '0.72rem',
      fontWeight: 800,
    }}>
      {meta.label}
    </span>
  );
}

export default function DoctorConsolePage({ onNavigate }) {
  const { currentUser, isLoadingAuth, hasRole, logout } = useAuth();

  const [profile, setProfile] = useState(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState(null);

  // Link profile form state
  const [linkDoctorRef, setLinkDoctorRef] = useState('');
  const [linkRegNumber, setLinkRegNumber] = useState('');
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPhone, setLinkPhone] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  const [linkError, setLinkError] = useState(null);
  const [linkSuccess, setLinkSuccess] = useState(false);

  // Verification queue state
  const [queue, setQueue] = useState([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState(null);
  const [notesByDonor, setNotesByDonor] = useState({});
  const [pendingAction, setPendingAction] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);

  const fetchProfile = useCallback(async () => {
    setIsLoadingProfile(true);
    setProfileError(null);
    try {
      const res = await apiService.getDoctorProfile();
      if (res && res.success && res.data) {
        setProfile(res.data);
      } else {
        setProfile(null);
      }
    } catch (err) {
      setProfileError(describeError(err));
    } finally {
      setIsLoadingProfile(false);
    }
  }, []);

  const fetchQueue = useCallback(async () => {
    setIsLoadingQueue(true);
    setQueueError(null);
    try {
      const response = await apiService.getVerificationQueue();
      if (!response || !response.success || !Array.isArray(response.data)) {
        throw new Error(response?.message || 'Unexpected response from the verification queue service.');
      }
      setQueue(response.data);
    } catch (err) {
      setQueue([]);
      setQueueError(describeError(err));
    } finally {
      setIsLoadingQueue(false);
    }
  }, []);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (currentUser && hasRole('ROLE_DOCTOR')) {
      fetchProfile();
    } else {
      setIsLoadingProfile(false);
      setProfile(null);
    }
  }, [isLoadingAuth, currentUser, hasRole, fetchProfile]);

  useEffect(() => {
    if (profile?.isLinked && profile?.status === 'VERIFIED' && (!profile.hospitalId || profile.hospitalStatus === 'APPROVED')) {
      fetchQueue();
    }
  }, [profile, fetchQueue]);

  const handleLinkProfile = async (e) => {
    e.preventDefault();
    setLinkError(null);
    setIsLinking(true);

    try {
      const res = await apiService.linkDoctorAccount({
        doctorReferenceId: linkDoctorRef,
        regNumber: linkRegNumber,
        email: linkEmail,
        phone: linkPhone,
      });

      if (res && res.success) {
        setLinkSuccess(true);
        await fetchProfile();
      }
    } catch (err) {
      setLinkError(err?.message || 'Failed to link doctor profile. Please verify your official medical council registration credentials.');
    } finally {
      setIsLinking(false);
    }
  };

  const handleDecision = async (donor, decision) => {
    setPendingAction(`${donor.donorReferenceId}:${decision}`);
    setActionError(null);
    setActionMessage(null);

    try {
      const notes = notesByDonor[donor.donorReferenceId] || '';
      const response = await apiService.submitDonorVerification(
        donor.donorReferenceId,
        decision,
        notes
      );
      if (!response || !response.success) {
        throw new Error(response?.message || 'The verification decision was not recorded.');
      }

      const meta = DECISION_META[decision];
      setActionMessage(`Donor ${donor.donorReferenceId} was ${meta.success}. The clinical audit trail has been updated.`);
      setNotesByDonor((prev) => ({ ...prev, [donor.donorReferenceId]: '' }));
      await fetchQueue();
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setPendingAction(null);
    }
  };

  // 1. Loading authentication state
  if (isLoadingAuth) {
    return (
      <div style={{ maxWidth: '640px', margin: '80px auto', textAlign: 'center', padding: '0 24px' }}>
        <RefreshCw size={32} className="animate-spin" color="var(--crimson-primary)" />
        <p style={{ marginTop: '16px', color: 'var(--text-secondary)' }}>Validating clinician credentials...</p>
      </div>
    );
  }

  // 2. Unauthenticated state
  if (!currentUser) {
    return (
      <div style={{ maxWidth: '600px', margin: '80px auto', padding: '0 24px' }}>
        <div className="glass-panel" style={{
          padding: '42px 32px',
          borderRadius: '28px',
          textAlign: 'center',
          background: 'rgba(255, 255, 255, 0.95)',
        }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '20px',
            background: 'rgba(197, 22, 54, 0.08)',
            color: 'var(--crimson-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
          }}>
            <Lock size={28} />
          </div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Doctor Authentication Required
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '24px' }}>
            Access to the Clinical Review Console is strictly restricted to licensed medical practitioners with verified credentials. Please sign in to your clinician account to proceed.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center' }}>
            <button
              onClick={() => onNavigate('login')}
              className="btn-primary"
              style={{ padding: '12px 28px', fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <span>Sign In to Doctor Portal</span>
              <ArrowRight size={16} />
            </button>
            <button
              onClick={() => onNavigate('doctor-register')}
              className="btn-secondary"
              style={{ padding: '12px 24px', fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <Stethoscope size={16} />
              <span>Register as a Doctor</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Authenticated but lacks ROLE_DOCTOR
  if (!hasRole('ROLE_DOCTOR')) {
    return (
      <div style={{ maxWidth: '600px', margin: '80px auto', padding: '0 24px' }}>
        <div className="glass-panel" style={{
          padding: '42px 32px',
          borderRadius: '28px',
          textAlign: 'center',
          background: 'rgba(255, 255, 255, 0.95)',
        }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '20px',
            background: '#fef2f2',
            color: '#b91c1c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
          }}>
            <ShieldAlert size={28} />
          </div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Access Denied: Clinician Role Required
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '20px' }}>
            Your account (<strong>{currentUser.username}</strong>) has roles [{currentUser.roles?.join(', ')}] but lacks clinician privileges (<code>ROLE_DOCTOR</code>). Only licensed doctors can evaluate donor medical eligibility.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <button
              onClick={() => onNavigate('dashboard')}
              className="btn-secondary"
              style={{ padding: '10px 20px', fontSize: '0.88rem' }}
            >
              Return to Home
            </button>
            <button
              onClick={async () => { await logout(); onNavigate('login'); }}
              className="btn-primary"
              style={{ padding: '10px 20px', fontSize: '0.88rem' }}
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1120px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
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
          <Stethoscope size={14} />
          <span>Clinical Review Workspace</span>
        </div>
        <h1 style={{ fontSize: 'clamp(1.9rem, 3vw, 2.5rem)', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px' }}>
          Doctor Verification Console
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '760px', fontSize: '0.95rem', margin: 0 }}>
          Review donors awaiting medical eligibility evaluation. Decisions are cryptographically linked to your verified clinician credentials and recorded in the immutable audit trail.
        </p>
      </div>

      {/* Clinician Profile Badge, Error Retry, or Link Prompt */}
      {isLoadingProfile ? (
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '20px', marginBottom: '24px', textAlign: 'center' }}>
          <RefreshCw size={22} className="animate-spin" color="var(--crimson-primary)" />
          <span style={{ marginLeft: '10px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>Loading clinician profile...</span>
        </div>
      ) : profileError ? (
        <div role="alert" className="glass-panel" style={{
          padding: '24px 28px',
          borderRadius: '24px',
          marginBottom: '28px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', color: '#991b1b' }}>
            <AlertTriangle size={22} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong style={{ display: 'block', fontSize: '0.96rem', marginBottom: '4px' }}>
                Unable to load clinician profile
              </strong>
              <span style={{ fontSize: '0.86rem', color: '#7f1d1d' }}>{profileError}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={fetchProfile}
              className="btn-primary"
              style={{ padding: '9px 18px', fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <RefreshCw size={14} />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={logout}
              style={{
                padding: '9px 14px',
                borderRadius: '10px',
                border: '1px solid #fecaca',
                backgroundColor: '#ffffff',
                color: '#b91c1c',
                fontSize: '0.84rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : profile && profile.isLinked ? (
        <div className="glass-panel" style={{
          padding: '22px 28px',
          borderRadius: '24px',
          marginBottom: '28px',
          background: 'rgba(255, 255, 255, 0.95)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '16px',
              background: 'rgba(197, 22, 54, 0.08)',
              color: 'var(--crimson-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Stethoscope size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  {profile.clinicalFullName || profile.userFullName || currentUser.fullName}
                </h3>
                <span style={{
                  padding: '3px 10px',
                  borderRadius: '10px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  backgroundColor: profile.status === 'VERIFIED' ? '#ecfdf5' : profile.status === 'SUSPENDED' ? '#fef2f2' : '#fffbeb',
                  color: profile.status === 'VERIFIED' ? '#047857' : profile.status === 'SUSPENDED' ? '#b91c1c' : '#b45309',
                  border: `1px solid ${profile.status === 'VERIFIED' ? '#a7f3d0' : profile.status === 'SUSPENDED' ? '#fecaca' : '#fde68a'}`,
                }}>
                  {profile.status === 'VERIFIED' ? 'MEDICALLY ACCREDITED' : profile.status}
                </span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Ref: <strong>{profile.doctorReferenceId}</strong> · License: <strong>{profile.regNumber}</strong> · {profile.specialization || 'Transfusion Medicine'}
              </div>
              {profile.hospitalId && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>
                    Affiliated Hospital:{' '}
                    <strong>{profile.hospitalName || `Hospital #${profile.hospitalId}`}</strong>
                    {profile.hospitalReferenceId ? ` (${profile.hospitalReferenceId})` : ''}
                  </span>
                  {profile.hospitalStatus && (
                    <span style={{
                      padding: '2px 8px',
                      borderRadius: '8px',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      backgroundColor: profile.hospitalStatus === 'APPROVED' ? '#ecfdf5' : profile.hospitalStatus === 'PENDING' ? '#fffbeb' : '#fef2f2',
                      color: profile.hospitalStatus === 'APPROVED' ? '#047857' : profile.hospitalStatus === 'PENDING' ? '#b45309' : '#b91c1c',
                      border: `1px solid ${profile.hospitalStatus === 'APPROVED' ? '#a7f3d0' : profile.hospitalStatus === 'PENDING' ? '#fde68a' : '#fecaca'}`,
                    }}>
                      {profile.hospitalStatus}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                fetchProfile();
                if (profile.status === 'VERIFIED' && (!profile.hospitalId || profile.hospitalStatus === 'APPROVED')) {
                  fetchQueue();
                }
              }}
              disabled={isLoadingProfile || isLoadingQueue}
              className="btn-secondary"
              style={{ padding: '8px 16px', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <RefreshCw size={14} className={isLoadingProfile || isLoadingQueue ? 'animate-spin' : ''} />
              <span>{profile.status === 'VERIFIED' ? 'Refresh Queue' : 'Refresh'}</span>
            </button>
            <div style={{
              fontSize: '0.78rem',
              color: '#047857',
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              padding: '6px 12px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}>
              <ShieldCheck size={14} />
              <span>Session Authenticated</span>
            </div>
            <button
              type="button"
              onClick={logout}
              style={{
                padding: '8px 14px',
                borderRadius: '10px',
                border: '1px solid #fecaca',
                backgroundColor: '#ffffff',
                color: '#b91c1c',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : profile ? (
        /* Unlinked Clinician Account: Link Clinical Profile Card */
        <div className="glass-panel" style={{
          padding: '32px',
          borderRadius: '24px',
          marginBottom: '28px',
          background: 'rgba(255, 255, 255, 0.95)',
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '20px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '14px',
              background: '#fffbeb',
              color: '#b45309',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <LinkIcon size={22} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                Link Your Official Clinician Profile
              </h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                Your user account (@<strong>{currentUser.username}</strong>) is authenticated with <code>ROLE_DOCTOR</code>, but has not yet been linked to an official medical registration profile. For medical council compliance, enter your exact clinical credentials below.
              </p>
            </div>
          </div>

          {linkError && (
            <div role="alert" style={{
              padding: '12px 16px',
              borderRadius: '12px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '0.84rem',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <AlertTriangle size={16} />
              <span>{linkError}</span>
            </div>
          )}

          {linkSuccess && (
            <div role="status" style={{
              padding: '12px 16px',
              borderRadius: '12px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#047857',
              fontSize: '0.84rem',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <CheckCircle2 size={16} />
              <span>Clinical profile linked successfully! Loading clinical review workspace...</span>
            </div>
          )}

          <form onSubmit={handleLinkProfile} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Doctor Reference ID
              </label>
              <input
                type="text"
                required
                placeholder="e.g. DOC-1234"
                value={linkDoctorRef}
                onChange={(e) => setLinkDoctorRef(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.88rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Medical License / Reg Number
              </label>
              <input
                type="text"
                required
                placeholder="e.g. MCI-12345"
                value={linkRegNumber}
                onChange={(e) => setLinkRegNumber(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.88rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Official Registered Email
              </label>
              <input
                type="email"
                required
                placeholder="doctor@hospital.org"
                value={linkEmail}
                onChange={(e) => setLinkEmail(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.88rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Registered Phone Number
              </label>
              <input
                type="tel"
                required
                placeholder="+91 98765 43210"
                value={linkPhone}
                onChange={(e) => setLinkPhone(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.88rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ gridColumn: '1 / -1', marginTop: '6px' }}>
              <button
                type="submit"
                disabled={isLinking}
                className="btn-primary"
                style={{
                  padding: '11px 24px',
                  fontSize: '0.90rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: isLinking ? 'not-allowed' : 'pointer',
                }}
              >
                {isLinking ? <RefreshCw size={15} className="animate-spin" /> : <FileCheck2 size={15} />}
                <span>{isLinking ? 'Verifying Credentials...' : 'Verify & Link Clinician Profile'}</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Affiliated Hospital Accreditation Warning when hospital is not APPROVED */}
      {profile?.isLinked && profile?.hospitalId && profile?.hospitalStatus && profile.hospitalStatus !== 'APPROVED' && (
        <div role="alert" style={{
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '18px',
          padding: '18px 22px',
          marginBottom: '24px',
          display: 'flex',
          gap: '14px',
          alignItems: 'flex-start',
        }}>
          <AlertTriangle size={22} color="#b91c1c" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.86rem', color: '#7f1d1d', lineHeight: 1.6 }}>
            <strong>Affiliated Hospital Not Accredited ({profile.hospitalStatus}):</strong>{' '}
            Your affiliated establishment{' '}
            <strong>{profile.hospitalName || `Hospital #${profile.hospitalId}`}</strong>
            {profile.hospitalReferenceId ? ` (${profile.hospitalReferenceId})` : ''} currently holds{' '}
            <strong>{profile.hospitalStatus}</strong> status. Donor medical review privileges are suspended until the hospital is <strong>APPROVED</strong> by Super Admin.
          </div>
        </div>
      )}

      {/* Clinical Status Notice for PENDING or SUSPENDED doctors */}
      {profile?.isLinked && profile?.status !== 'VERIFIED' && (
        <div style={{
          background: profile?.status === 'SUSPENDED' ? '#fef2f2' : '#fffbeb',
          border: `1px solid ${profile?.status === 'SUSPENDED' ? '#fecaca' : '#fde68a'}`,
          borderRadius: '18px',
          padding: '18px 22px',
          marginBottom: '28px',
          display: 'flex',
          gap: '14px',
          alignItems: 'flex-start',
        }}>
          <ShieldAlert size={22} color={profile?.status === 'SUSPENDED' ? '#b91c1c' : '#b45309'} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.86rem', color: profile?.status === 'SUSPENDED' ? '#7f1d1d' : '#78350f', lineHeight: 1.6 }}>
            {profile?.status === 'PENDING' ? (
              <>
                <strong>Hospital Credential Verification Pending:</strong> Your medical council credentials (Registration: <strong>{profile.regNumber}</strong>) have been submitted and are currently awaiting verification by your affiliated approved hospital{profile.hospitalName ? ` (${profile.hospitalName}${profile.hospitalReferenceId ? ` · ${profile.hospitalReferenceId}` : ''})` : profile.hospitalId ? ` (Hospital #${profile.hospitalId})` : ''}. The donor verification queue and approval controls will become available as soon as your hospital verifies your account.
              </>
            ) : (
              <>
                <strong>Clinical Review Privileges Suspended:</strong> Your medical verification authorization has been suspended. Please contact your affiliated hospital or the HaemaLink administrative board to review your credential status.
              </>
            )}
          </div>
        </div>
      )}

      {/* Action feedback */}
      {actionError && (
        <div role="alert" style={{
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
          padding: '14px 18px',
          borderRadius: '14px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          color: '#b91c1c',
          fontSize: '0.86rem',
          marginBottom: '24px',
        }}>
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span>{actionError}</span>
        </div>
      )}
      {actionMessage && (
        <div role="status" style={{
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
          padding: '14px 18px',
          borderRadius: '14px',
          background: '#ecfdf5',
          border: '1px solid #a7f3d0',
          color: '#047857',
          fontSize: '0.86rem',
          fontWeight: 600,
          marginBottom: '24px',
        }}>
          <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* Verification Queue (Only for VERIFIED Clinicians with APPROVED or legacy hospital) */}
      {profile?.isLinked && profile?.status === 'VERIFIED' && (!profile.hospitalId || profile.hospitalStatus === 'APPROVED') && (
        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={20} color="var(--crimson-primary)" />
              <span>Donors Awaiting Medical Eligibility Decision</span>
            </h2>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              {queue.length} {queue.length === 1 ? 'donor' : 'donors'} in queue
            </span>
          </div>

          {isLoadingQueue && queue.length === 0 && (
            <div className="glass-panel" style={{ padding: '48px 24px', borderRadius: '24px', textAlign: 'center', background: 'rgba(255,255,255,0.9)' }}>
              <RefreshCw size={26} className="animate-spin" color="var(--crimson-primary)" />
              <p style={{ margin: '12px 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Loading the review queue…</p>
            </div>
          )}

          {!isLoadingQueue && queue.length === 0 && !queueError && (
            <div className="glass-panel" style={{ padding: '48px 24px', borderRadius: '24px', textAlign: 'center', background: 'rgba(255,255,255,0.9)' }}>
              <ShieldCheck size={30} color="#10b981" />
              <h3 style={{ margin: '12px 0 6px', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                No donors awaiting verification
              </h3>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                Every registered donor in your regional pool has already been clinically reviewed.
              </p>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {queue.map((donor) => {
              const isBusy = pendingAction !== null;
              return (
                <div key={donor.donorReferenceId} className="glass-panel" style={{
                  padding: '22px',
                  borderRadius: '22px',
                  background: 'rgba(255, 255, 255, 0.95)',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '14px',
                        background: 'var(--grad-primary)',
                        color: '#ffffff',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}>
                        {donor.bloodGroup}
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '1.05rem' }}>
                          {donor.displayName}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          #{donor.donorReferenceId} · {donor.city} · {donor.age} yrs
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <StatusPill status={donor.medicalStatus} />
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 10px',
                        borderRadius: '10px',
                        backgroundColor: donor.availabilityStatus === 'Available Now' ? '#ecfdf5' : '#f8fafc',
                        color: donor.availabilityStatus === 'Available Now' ? '#047857' : '#475569',
                        border: '1px solid #e2e8f0',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                      }}>
                        <Clock size={12} />
                        {donor.availabilityStatus}
                      </span>
                    </div>
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '10px',
                    background: '#f8fafc',
                    borderRadius: '14px',
                    padding: '12px 14px',
                    marginBottom: '14px',
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                  }}>
                    <div><strong>Registered:</strong> {formatTimestamp(donor.registeredAt)}</div>
                    <div><strong>Prior clinical note:</strong> {donor.medicalNotes || 'None recorded'}</div>
                  </div>

                  <label htmlFor={`notes-${donor.donorReferenceId}`} style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Clinical evaluation notes (optional, max 500 characters)
                  </label>
                  <textarea
                    id={`notes-${donor.donorReferenceId}`}
                    value={notesByDonor[donor.donorReferenceId] || ''}
                    onChange={(e) => setNotesByDonor((prev) => ({
                      ...prev,
                      [donor.donorReferenceId]: e.target.value.slice(0, 500),
                    }))}
                    rows={2}
                    placeholder="Reason for eligibility decision. Recorded in the immutable audit trail."
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: '1px solid var(--glass-border)',
                      background: '#ffffff',
                      fontFamily: 'inherit',
                      fontSize: '0.86rem',
                      color: 'var(--text-primary)',
                      resize: 'vertical',
                      marginBottom: '14px',
                    }}
                  />

                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {Object.entries(DECISION_META).map(([decision, meta]) => {
                      const Icon = meta.icon;
                      const isCurrent = pendingAction === `${donor.donorReferenceId}:${decision}`;
                      return (
                        <button
                          key={decision}
                          onClick={() => handleDecision(donor, decision)}
                          disabled={isBusy}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '10px 16px',
                            borderRadius: '12px',
                            border: `1px solid ${meta.border}`,
                            background: meta.bg,
                            color: meta.color,
                            fontSize: '0.84rem',
                            fontWeight: 800,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                            opacity: isBusy && !isCurrent ? 0.55 : 1,
                          }}
                        >
                          {isCurrent ? <RefreshCw size={15} className="animate-spin" /> : <Icon size={15} />}
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
