import { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  UserCheck,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Phone,
  MapPin,
  Calendar,
  Clock,
  ArrowRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Flame,
  Droplet,
  Send,
  Lock,
  Link as LinkIcon,
  RotateCcw,
  HeartHandshake
} from 'lucide-react';

const AVAILABILITY_OPTIONS = [
  { value: 'Available Now', label: 'Available Now', desc: 'Ready for emergency direct dispatch', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
  { value: 'Available this Weekend', label: 'This Weekend', desc: 'Available for scheduled weekend drives', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
  { value: 'Temporarily Unavailable', label: 'Temporarily Unavailable', desc: 'Busy, traveling, or resting', color: '#64748b', bg: '#f8fafc', border: '#e2e8f0' },
];

const MEDICAL_STATUS_BADGES = {
  APPROVED: { label: 'Medically Verified', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  DEFERRED: { label: 'Clinical Re-check', bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
  REJECTED: { label: 'Medically Rejected', bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
  UNVERIFIED: { label: 'Medical Review Pending', bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
};

function describeError(err) {
  if (err && err.status === 401) {
    return 'Your session has expired or authentication is invalid. Please sign in again.';
  }
  if (err && err.status === 403) {
    return err.message || 'Access denied: You do not have permission to perform this action.';
  }
  if (err && err.message) {
    return err.message;
  }
  return 'Unable to reach the donor portal service. Please verify backend connectivity.';
}

export default function DonorPortalPage({ onNavigate }) {
  const { currentUser, isLoadingAuth, hasRole, logout } = useAuth();

  // Primary State
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [requestsError, setRequestsError] = useState(null);
  const [globalError, setGlobalError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Link Account Flow (2-step OTP)
  const [linkStep, setLinkStep] = useState(1); // 1 = enter credentials, 2 = enter OTP
  const [linkForm, setLinkForm] = useState({
    donorReferenceId: '',
    email: '',
    phone: '',
  });
  const [otpCode, setOtpCode] = useState('');
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [linkError, setLinkError] = useState(null);
  const [otpSentMessage, setOtpSentMessage] = useState(null);

  // Profile Edit Form
  const [profileForm, setProfileForm] = useState({
    phone: '',
    city: '',
    location: '',
    lastDonated: '',
  });
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false);

  // 1. Fetch Profile
  const fetchProfile = useCallback(async () => {
    setIsLoadingProfile(true);
    setGlobalError(null);
    try {
      const res = await apiService.getDonorProfile();
      const p = res?.data;
      setProfile(p);
      if (p) {
        setProfileForm({
          phone: p.phone || '',
          city: p.city || '',
          location: p.location || '',
          lastDonated: p.lastDonated || '',
        });
      }
    } catch (err) {
      setGlobalError(describeError(err));
    } finally {
      setIsLoadingProfile(false);
    }
  }, []);

  // 2. Fetch Relevant Blood Requests
  const fetchRequests = useCallback(async () => {
    if (!profile || !profile.isLinked) return;
    setIsLoadingRequests(true);
    setRequestsError(null);
    try {
      const res = await apiService.getDonorRequests();
      setRequests(res?.data || []);
    } catch (err) {
      setRequestsError(describeError(err));
    } finally {
      setIsLoadingRequests(false);
    }
  }, [profile]);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (currentUser && hasRole('ROLE_DONOR')) {
      fetchProfile();
    } else {
      setIsLoadingProfile(false);
      setProfile(null);
    }
  }, [isLoadingAuth, currentUser, hasRole, fetchProfile]);

  useEffect(() => {
    if (profile?.isLinked) {
      fetchRequests();
    }
  }, [profile, fetchRequests]);

  // Step 1: Request OTP
  const handleRequestOtpSubmit = async (e) => {
    e.preventDefault();
    setIsRequestingOtp(true);
    setLinkError(null);
    try {
      const res = await apiService.requestDonorLinkOtp(linkForm);
      setOtpSentMessage(res?.message || 'Verification code dispatched to your registered contact.');
      setLinkStep(2);
    } catch (err) {
      setLinkError(err.message || 'Failed to request verification code. Please check credentials.');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  // Step 2: Confirm OTP
  const handleVerifyOtpSubmit = async (e) => {
    e.preventDefault();
    setIsVerifyingOtp(true);
    setLinkError(null);
    try {
      await apiService.verifyDonorLinkOtp({
        donorReferenceId: linkForm.donorReferenceId,
        otpCode: otpCode.trim(),
      });
      setActionSuccess('Donor profile successfully verified and linked to your account!');
      setLinkStep(1);
      fetchProfile();
    } catch (err) {
      setLinkError(err.message || 'OTP verification failed. Please try again.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Update Availability
  const handleAvailabilityChange = async (newStatus) => {
    if (!profile || isUpdatingAvailability) return;
    setIsUpdatingAvailability(true);
    setGlobalError(null);
    setActionSuccess(null);
    try {
      const res = await apiService.updateDonorAvailability({ availabilityStatus: newStatus });
      setProfile(res?.data || { ...profile, availabilityStatus: newStatus });
      setActionSuccess(`Availability updated to "${newStatus}"`);
    } catch (err) {
      setGlobalError(describeError(err));
    } finally {
      setIsUpdatingAvailability(false);
    }
  };

  // Update Profile
  const handleProfileUpdateSubmit = async (e) => {
    e.preventDefault();
    setIsUpdatingProfile(true);
    setGlobalError(null);
    setActionSuccess(null);
    try {
      const res = await apiService.updateDonorProfile(profileForm);
      setProfile(res?.data || profile);
      setActionSuccess('Contact information updated successfully.');
    } catch (err) {
      setGlobalError(describeError(err));
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  // Loading Screen
  if (isLoadingAuth || isLoadingProfile) {
    return (
      <div style={{ maxWidth: '1000px', margin: '80px auto', textAlign: 'center', padding: '0 24px' }}>
        <RefreshCw size={36} className="animate-spin" style={{ color: 'var(--crimson-primary)', margin: '0 auto 16px' }} />
        <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Loading Volunteer Donor Portal...</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Verifying donor credentials and security session.</p>
      </div>
    );
  }

  // Not Authenticated
  if (!currentUser) {
    return (
      <div style={{ maxWidth: '560px', margin: '80px auto', padding: '0 24px' }}>
        <div className="glass-panel" style={{ padding: '40px', borderRadius: '24px', textAlign: 'center' }}>
          <UserCheck size={48} style={{ color: 'var(--crimson-primary)', margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '10px' }}>Donor Sign In Required</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '24px' }}>
            Sign in with your donor account to view your medical accreditation status, manage availability, and access matching requests.
          </p>
          <button onClick={() => onNavigate('login')} className="btn-primary" style={{ padding: '12px 28px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span>Sign In to Donor Portal</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  // Non-Donor Role Check
  if (!hasRole('ROLE_DONOR')) {
    return (
      <div style={{ maxWidth: '560px', margin: '80px auto', padding: '0 24px' }}>
        <div className="glass-panel" style={{ padding: '40px', borderRadius: '24px', textAlign: 'center' }}>
          <ShieldAlert size={48} style={{ color: '#b91c1c', margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#b91c1c', marginBottom: '10px' }}>403 – Access Restricted</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '20px' }}>
            Your account ({currentUser.username}) is authenticated, but does not have donor permissions (<code>ROLE_DONOR</code>).
          </p>
          <button onClick={logout} style={{ padding: '10px 20px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}>
            Switch Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1100px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Top Banner */}
      <div className="glass-panel" style={{
        padding: '28px 32px',
        borderRadius: '24px',
        background: 'linear-gradient(135deg, rgba(255,255,255,0.98), rgba(248,250,252,0.95))',
        marginBottom: '24px',
        boxShadow: 'var(--shadow-md)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '20px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #e11d48, #c51636)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 16px rgba(197, 22, 54, 0.25)',
          }}>
            <UserCheck size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
                {profile?.isLinked ? profile.fullName : currentUser.fullName || currentUser.username}
              </h1>
              {profile?.isLinked && (
                <span style={{
                  padding: '4px 10px',
                  borderRadius: '12px',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  backgroundColor: '#fee2e2',
                  color: '#b91c1c',
                }}>
                  {profile.bloodGroup}
                </span>
              )}
              {profile?.isLinked && (() => {
                const badge = MEDICAL_STATUS_BADGES[profile.medicalStatus] || MEDICAL_STATUS_BADGES.UNVERIFIED;
                return (
                  <span style={{
                    padding: '4px 10px',
                    borderRadius: '12px',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    backgroundColor: badge.bg,
                    color: badge.color,
                    border: `1px solid ${badge.border}`,
                  }}>
                    {badge.label}
                  </span>
                );
              })()}
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {profile?.isLinked
                ? `Donor ID: ${profile.donorReferenceId} • City: ${profile.city} • Registered: ${new Date(profile.registeredAt).toLocaleDateString()}`
                : `Account: ${currentUser.username} (${currentUser.email}) • Unlinked Profile`}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={() => { fetchProfile(); fetchRequests(); }}
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <RefreshCw size={14} className={isLoadingProfile || isLoadingRequests ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            onClick={logout}
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              border: '1px solid #fecaca',
              backgroundColor: '#fff',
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

      {/* Global Alerts */}
      {actionSuccess && (
        <div style={{
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '12px',
          padding: '14px 18px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#047857',
          fontSize: '0.88rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={18} />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#047857', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {globalError && (
        <div style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '12px',
          padding: '14px 18px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#b91c1c',
          fontSize: '0.88rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={18} />
            <span>{globalError}</span>
          </div>
          <button onClick={() => setGlobalError(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#b91c1c', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* CASE 1: UNLINKED DONOR ACCOUNT WITH 2-STEP OTP */}
      {profile && !profile.isLinked ? (
        <div className="glass-panel" style={{
          padding: '36px',
          borderRadius: '24px',
          maxWidth: '680px',
          margin: '0 auto',
        }}>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div style={{
              width: '50px',
              height: '50px',
              borderRadius: '14px',
              background: '#e0e7ff',
              color: '#4338ca',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px',
            }}>
              <LinkIcon size={24} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800 }}>Link Registered Volunteer Donor Record</h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Your user account ({currentUser.username}) is authenticated. To access your volunteer record, confirm your identity with a secure verification code.
            </p>
          </div>

          {linkError && (
            <div style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              padding: '12px',
              borderRadius: '10px',
              color: '#b91c1c',
              fontSize: '0.84rem',
              marginBottom: '18px',
            }}>
              {linkError}
            </div>
          )}

          {otpSentMessage && linkStep === 2 && (
            <div style={{
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              padding: '12px',
              borderRadius: '10px',
              color: '#047857',
              fontSize: '0.84rem',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <CheckCircle2 size={16} />
              <span>{otpSentMessage}</span>
            </div>
          )}

          {linkStep === 1 ? (
            <form onSubmit={handleRequestOtpSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Donor Reference ID (e.g. DNR-1234)
                </label>
                <input
                  type="text"
                  required
                  placeholder="DNR-XXXX"
                  value={linkForm.donorReferenceId}
                  onChange={(e) => setLinkForm({ ...linkForm, donorReferenceId: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  placeholder="donor@domain.com"
                  value={linkForm.email}
                  onChange={(e) => setLinkForm({ ...linkForm, email: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Registered Phone Number
                </label>
                <input
                  type="text"
                  required
                  placeholder="+91-XXXXX-XXXXX"
                  value={linkForm.phone}
                  onChange={(e) => setLinkForm({ ...linkForm, phone: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                * For security, credentials must match your official registered record. An encrypted one-time verification code will be generated.
              </div>

              <button
                type="submit"
                disabled={isRequestingOtp}
                className="btn-primary"
                style={{
                  padding: '12px',
                  fontSize: '0.92rem',
                  marginTop: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: isRequestingOtp ? 'not-allowed' : 'pointer',
                }}
              >
                {isRequestingOtp ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    <span>Verifying Credentials & Dispatching OTP...</span>
                  </>
                ) : (
                  <>
                    <Send size={16} />
                    <span>Send Verification Code (OTP)</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Enter 6-Digit Verification Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '1.2rem',
                    letterSpacing: '0.3em',
                    textAlign: 'center',
                    fontWeight: 700,
                  }}
                />
              </div>

              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Code is valid for 10 minutes. Maximum 3 attempts permitted before automatic invalidation.
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setLinkStep(1)}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    cursor: 'pointer',
                    fontSize: '0.88rem',
                  }}
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingOtp || otpCode.length !== 6}
                  className="btn-primary"
                  style={{
                    flex: 1,
                    padding: '12px',
                    fontSize: '0.92rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: isVerifyingOtp || otpCode.length !== 6 ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isVerifyingOtp ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      <span>Verifying Code...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      <span>Confirm Code & Link Account</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        /* CASE 2: LINKED DONOR PORTAL */
        <>
          {/* Medical Verification State Banner */}
          {profile?.medicalStatus === 'UNVERIFIED' && (
            <div className="glass-panel" style={{
              padding: '20px 24px',
              borderRadius: '16px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              marginBottom: '24px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '14px',
            }}>
              <Clock size={24} style={{ color: '#b45309', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong style={{ fontSize: '0.95rem', color: '#92400e', display: 'block', marginBottom: '4px' }}>
                  Clinical Medical Review Pending
                </strong>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#78350f', lineHeight: '1.4' }}>
                  In accordance with national blood transfusion safety guidelines, your medical eligibility is currently being evaluated by a licensed clinician.
                  You can set your availability status anytime, but only medically approved donors appear in the emergency matching grid.
                </p>
              </div>
            </div>
          )}

          {profile?.medicalStatus === 'APPROVED' && (
            <div className="glass-panel" style={{
              padding: '20px 24px',
              borderRadius: '16px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              marginBottom: '24px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}>
              <CheckCircle2 size={24} style={{ color: '#047857', flexShrink: 0 }} />
              <div>
                <strong style={{ fontSize: '0.95rem', color: '#065f46', display: 'block' }}>
                  Medically Accredited Volunteer Donor
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: '#047857' }}>
                  Your clinical eligibility was reviewed and approved on {profile.medicalReviewedAt ? new Date(profile.medicalReviewedAt).toLocaleDateString() : 'recent check'}. You are eligible for emergency matching when your status is set to &quot;Available Now&quot;.
                </p>
              </div>
            </div>
          )}

          {profile?.medicalStatus === 'DEFERRED' && (
            <div className="glass-panel" style={{
              padding: '20px 24px',
              borderRadius: '16px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              marginBottom: '24px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}>
              <RotateCcw size={24} style={{ color: '#b45309', flexShrink: 0 }} />
              <div>
                <strong style={{ fontSize: '0.95rem', color: '#92400e', display: 'block' }}>
                  Clinical Re-check Requested
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: '#78350f' }}>
                  A medical reviewer has requested an update or re-check before full approval. Please update your details or consult your local blood bank partner.
                </p>
              </div>
            </div>
          )}

          {profile?.medicalStatus === 'REJECTED' && (
            <div className="glass-panel" style={{
              padding: '20px 24px',
              borderRadius: '16px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              marginBottom: '24px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '14px',
            }}>
              <XCircle size={24} style={{ color: '#b91c1c', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong style={{ fontSize: '0.95rem', color: '#991b1b', display: 'block' }}>
                  Medical Eligibility Not Approved (Rejected)
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: '#7f1d1d', lineHeight: '1.45' }}>
                  Following clinical screening, your profile is not currently eligible for emergency blood matching. This medical determination is controlled strictly by verified clinicians and cannot be modified from the donor portal. Please consult an accredited medical officer for further clinical guidance.
                </p>
              </div>
            </div>
          )}

          {/* Self-Service Availability Management Strip */}
          <div className="glass-panel" style={{
            padding: '24px',
            borderRadius: '20px',
            marginBottom: '24px',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>
                  Donation Readiness & Availability
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Set your real-time willingness to respond to emergency blood requests.
                </p>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Last updated: {profile?.availabilityUpdatedAt ? new Date(profile.availabilityUpdatedAt).toLocaleString() : 'Not updated yet'}
              </span>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
              gap: '12px',
            }}>
              {AVAILABILITY_OPTIONS.map((opt) => {
                const isSelected = profile?.availabilityStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isUpdatingAvailability}
                    onClick={() => handleAvailabilityChange(opt.value)}
                    style={{
                      padding: '16px',
                      borderRadius: '16px',
                      border: `2px solid ${isSelected ? opt.color : '#e2e8f0'}`,
                      background: isSelected ? opt.bg : '#fff',
                      textAlign: 'left',
                      cursor: isUpdatingAvailability ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s ease',
                      boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <strong style={{ fontSize: '0.94rem', color: isSelected ? opt.color : 'var(--text-primary)' }}>
                        {opt.label}
                      </strong>
                      {isSelected && <CheckCircle2 size={16} style={{ color: opt.color }} />}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.80rem', color: 'var(--text-secondary)' }}>
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '24px' }}>
            {/* Left Column: Personal Contact Information Settings */}
            <div className="glass-panel" style={{ padding: '28px', borderRadius: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '6px' }}>
                Contact & Logistics Settings
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '18px' }}>
                Keep your dispatch location and phone updated so partner hospitals can reach you in emergencies.
              </p>

              <form onSubmit={handleProfileUpdateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                    Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                      City
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.city}
                      onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                      Last Donated Date
                    </label>
                    <input
                      type="date"
                      value={profileForm.lastDonated || ''}
                      onChange={(e) => setProfileForm({ ...profileForm, lastDonated: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                    Address / Neighborhood Location
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.location}
                    onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                  />
                </div>

                {/* Read-Only Clinical Fields */}
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  marginTop: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  fontSize: '0.82rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Blood Group (ABO/Rh):</span>
                    <strong style={{ color: '#b91c1c' }}>{profile.bloodGroup} (Clinical Lock)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Medical Accreditation:</span>
                    <strong>{profile.medicalStatus} (Doctor Controlled)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Donor System Reference:</span>
                    <span style={{ fontFamily: 'monospace' }}>{profile.donorReferenceId}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isUpdatingProfile}
                  className="btn-primary"
                  style={{
                    padding: '12px',
                    fontSize: '0.88rem',
                    marginTop: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: isUpdatingProfile ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isUpdatingProfile ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      <span>Save Contact Details</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Right Column: Relevant Blood Requests matching Donor Blood Group */}
            <div className="glass-panel" style={{ padding: '28px', borderRadius: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Flame size={20} style={{ color: '#e11d48' }} />
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
                    Matching Blood Requests
                  </h3>
                </div>
                <span style={{
                  padding: '2px 8px',
                  borderRadius: '10px',
                  backgroundColor: '#fee2e2',
                  color: '#b91c1c',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                }}>
                  {profile.bloodGroup} Matches
                </span>
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                Emergency blood requests in your region requiring your blood group.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '440px', overflowY: 'auto' }}>
                {requestsError ? (
                  <div style={{ padding: '16px', borderRadius: '12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.84rem' }}>
                    {requestsError}
                  </div>
                ) : isLoadingRequests ? (
                  <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                    Loading matching blood requests...
                  </div>
                ) : requests.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <HeartHandshake size={36} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
                    <p style={{ margin: 0, fontSize: '0.88rem' }}>No emergency blood requests currently matching your blood group ({profile.bloodGroup}).</p>
                  </div>
                ) : (
                  requests.map((req) => (
                    <div
                      key={req.ticketId}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: '0.84rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 800, fontFamily: 'monospace' }}>{req.ticketId}</span>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: '6px',
                          fontSize: '0.70rem',
                          fontWeight: 700,
                          background: req.priority?.toUpperCase().includes('CRITICAL') ? '#fef2f2' : '#f1f5f9',
                          color: req.priority?.toUpperCase().includes('CRITICAL') ? '#b91c1c' : '#475569',
                        }}>
                          {req.priority}
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {req.hospitalName} ({req.city})
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.78rem', marginTop: '4px' }}>
                        <span>Needed: <strong>{req.unitsRequired} units</strong></span>
                        <span>Status: <strong>{req.status}</strong></span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
