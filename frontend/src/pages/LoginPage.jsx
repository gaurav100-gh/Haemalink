import { useState } from 'react';
import { LogIn, Building2, UserCheck, ShieldCheck, Stethoscope, ArrowRight, ShieldAlert, KeyRound, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage({ onNavigate }) {
  const { currentUser, login, logout, changePassword, isSuperAdmin, isDoctor, isHospital, isDonor } = useAuth();

  const [role, setRole] = useState('admin'); // 'admin', 'doctor', 'hospital', 'donor'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Password change workflow state when passwordChangeRequired is true
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changePasswordSuccess, setChangePasswordSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (role === 'admin') {
      setIsSubmitting(true);
      try {
        const res = await login(username, password);
        const user = res?.data?.user;
        if (user?.passwordChangeRequired) {
          setMustChangePassword(true);
          setCurrentPassword(password);
        } else if (user?.roles?.includes('ROLE_ADMIN')) {
          onNavigate('admin-dashboard');
        } else {
          setError('Access restricted. Your account is not authorized for the Super Admin Portal.');
        }
      } catch (err) {
        setError(err?.message || 'Authentication failed. Please check your credentials.');
      } finally {
        setIsSubmitting(false);
      }
    } else if (role === 'doctor') {
      setIsSubmitting(true);
      try {
        const res = await login(username, password);
        const user = res?.data?.user;
        if (user?.passwordChangeRequired) {
          setMustChangePassword(true);
          setCurrentPassword(password);
        } else if (user?.roles?.includes('ROLE_DOCTOR')) {
          onNavigate('doctor-console');
        } else {
          setError('Access restricted. Your account is not authorized with doctor privileges (ROLE_DOCTOR).');
        }
      } catch (err) {
        setError(err?.message || 'Authentication failed. Please check your credentials.');
      } finally {
        setIsSubmitting(false);
      }
    } else if (role === 'hospital') {
      setIsSubmitting(true);
      try {
        const res = await login(username, password);
        const user = res?.data?.user;
        if (user?.passwordChangeRequired) {
          setMustChangePassword(true);
          setCurrentPassword(password);
        } else if (user?.roles?.includes('ROLE_HOSPITAL')) {
          onNavigate('hospital-portal');
        } else {
          setError('Access restricted. Your account is not authorized with hospital privileges (ROLE_HOSPITAL).');
        }
      } catch (err) {
        setError(err?.message || 'Authentication failed. Please check your credentials.');
      } finally {
        setIsSubmitting(false);
      }
    } else if (role === 'donor') {
      setIsSubmitting(true);
      try {
        const res = await login(username, password);
        const user = res?.data?.user;
        if (user?.passwordChangeRequired) {
          setMustChangePassword(true);
          setCurrentPassword(password);
        } else if (user?.roles?.includes('ROLE_DONOR')) {
          onNavigate('donor-portal');
        } else {
          setError('Access restricted. Your account is not authorized with donor privileges (ROLE_DONOR).');
        }
      } catch (err) {
        setError(err?.message || 'Authentication failed. Please check your credentials.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation password do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await changePassword(currentPassword, newPassword, confirmPassword);
      setChangePasswordSuccess(true);
      setMustChangePassword(false);
      const updatedUser = res?.data?.user || currentUser;
      setTimeout(() => {
        if (updatedUser?.roles?.includes('ROLE_DOCTOR') && !updatedUser?.roles?.includes('ROLE_ADMIN')) {
          onNavigate('doctor-console');
        } else if (updatedUser?.roles?.includes('ROLE_HOSPITAL') && !updatedUser?.roles?.includes('ROLE_ADMIN')) {
          onNavigate('hospital-portal');
        } else if (updatedUser?.roles?.includes('ROLE_DONOR') && !updatedUser?.roles?.includes('ROLE_ADMIN')) {
          onNavigate('donor-portal');
        } else {
          onNavigate('admin-dashboard');
        }
      }, 1200);
    } catch (err) {
      setError(err?.message || 'Password update failed. Please verify your current password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '560px', margin: '60px auto 100px', padding: '0 24px' }}>
      <div className="glass-panel" style={{
        padding: '42px 36px',
        borderRadius: '32px',
        background: 'rgba(255, 255, 255, 0.95)',
        boxShadow: 'var(--shadow-lg)',
      }}>
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #e11d48, #c51636)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            boxShadow: '0 8px 20px rgba(197, 22, 54, 0.3)',
          }}>
            <LogIn size={26} />
          </div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
            Portal Authentication
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Individual role-based authentication with cryptographic JWT session management.
          </p>
        </div>

        {/* Role Toggle */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '4px',
          background: '#f1f5f9',
          padding: '4px',
          borderRadius: '16px',
          marginBottom: '24px',
        }}>
          <button
            type="button"
            onClick={() => { setRole('admin'); setError(null); }}
            style={{
              padding: '10px 4px',
              borderRadius: '12px',
              border: 'none',
              background: role === 'admin' ? '#ffffff' : 'transparent',
              color: role === 'admin' ? 'var(--crimson-primary)' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              boxShadow: role === 'admin' ? 'var(--shadow-sm)' : 'none',
            }}
          >
            <ShieldCheck size={14} />
            <span>Admin</span>
          </button>

          <button
            type="button"
            onClick={() => { setRole('doctor'); setError(null); }}
            style={{
              padding: '10px 4px',
              borderRadius: '12px',
              border: 'none',
              background: role === 'doctor' ? '#ffffff' : 'transparent',
              color: role === 'doctor' ? 'var(--crimson-primary)' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              boxShadow: role === 'doctor' ? 'var(--shadow-sm)' : 'none',
            }}
          >
            <Stethoscope size={14} />
            <span>Doctor</span>
          </button>

          <button
            type="button"
            onClick={() => { setRole('hospital'); setError(null); }}
            style={{
              padding: '10px 4px',
              borderRadius: '12px',
              border: 'none',
              background: role === 'hospital' ? '#ffffff' : 'transparent',
              color: role === 'hospital' ? 'var(--crimson-primary)' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              boxShadow: role === 'hospital' ? 'var(--shadow-sm)' : 'none',
            }}
          >
            <Building2 size={14} />
            <span>Hospital</span>
          </button>

          <button
            type="button"
            onClick={() => { setRole('donor'); setError(null); }}
            style={{
              padding: '10px 4px',
              borderRadius: '12px',
              border: 'none',
              background: role === 'donor' ? '#ffffff' : 'transparent',
              color: role === 'donor' ? 'var(--crimson-primary)' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              boxShadow: role === 'donor' ? 'var(--shadow-sm)' : 'none',
            }}
          >
            <UserCheck size={14} />
            <span>Donor</span>
          </button>
        </div>

        {error && (
          <div style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '20px',
            fontSize: '0.84rem',
            color: '#b91c1c',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
          }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>{error}</div>
          </div>
        )}

        {changePasswordSuccess && (
          <div style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '20px',
            fontSize: '0.84rem',
            color: '#047857',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}>
            <ShieldCheck size={16} />
            <span>Password updated successfully! Redirecting to your dashboard...</span>
          </div>
        )}

        {mustChangePassword ? (
          <form onSubmit={handleChangePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '12px',
              padding: '12px 14px',
              fontSize: '0.80rem',
              color: '#92400e',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
            }}>
              <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>Initial Password Change Required:</strong> As a security measure, you must establish a personal secure password before accessing clinical or administrative consoles.
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                Current Temporary Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.90rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                New Secure Password
              </label>
              <input
                type="password"
                required
                placeholder="At least 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.90rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                Confirm New Password
              </label>
              <input
                type="password"
                required
                placeholder="Confirm matching password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.90rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary"
              style={{
                padding: '12px',
                fontSize: '0.92rem',
                marginTop: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
              }}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={16} className="spin" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <>
                  <KeyRound size={16} />
                  <span>Set New Password & Enter Dashboard</span>
                </>
              )}
            </button>
          </form>
        ) : currentUser && (isSuperAdmin() || isDoctor() || isHospital() || isDonor()) && !currentUser.passwordChangeRequired ? (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div style={{ color: '#047857', fontSize: '1.05rem', fontWeight: 700, marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              <ShieldCheck size={20} />
              <span>Signed In as {currentUser.fullName || currentUser.username}</span>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Your individual session is active with verified credentials ({currentUser.roles?.join(', ')}).
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {isSuperAdmin() && (
                <button
                  onClick={() => onNavigate('admin-dashboard')}
                  className="btn-primary"
                  style={{ width: '100%', padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <ShieldCheck size={16} />
                  <span>Enter Super Admin Command Center</span>
                  <ArrowRight size={16} />
                </button>
              )}
              {isDoctor() && (
                <button
                  onClick={() => onNavigate('doctor-console')}
                  className="btn-primary"
                  style={{ width: '100%', padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <Stethoscope size={16} />
                  <span>Enter Doctor Verification Console</span>
                  <ArrowRight size={16} />
                </button>
              )}
              {isHospital() && (
                <button
                  onClick={() => onNavigate('hospital-portal')}
                  className="btn-primary"
                  style={{ width: '100%', padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <Building2 size={16} />
                  <span>Enter Hospital Management Portal</span>
                  <ArrowRight size={16} />
                </button>
              )}
              {isDonor() && (
                <button
                  onClick={() => onNavigate('donor-portal')}
                  className="btn-primary"
                  style={{ width: '100%', padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <UserCheck size={16} />
                  <span>Enter Donor Volunteer Portal</span>
                  <ArrowRight size={16} />
                </button>
              )}
              <button
                onClick={logout}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#64748b',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Sign Out / End Session
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div>
              <label htmlFor="login-identifier" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                {role === 'admin' ? 'Super Admin Username or Email' : role === 'doctor' ? 'Doctor Username or Email' : role === 'hospital' ? 'Hospital Account Username or Email' : 'Donor Email, Phone Number, or Username'}
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                placeholder={role === 'admin' ? 'admin or admin@haemalink.org' : role === 'doctor' ? 'doctor_user or dr.name@hospital.org' : role === 'hospital' ? 'hospital_user or transfusion@hospital.org' : 'donor@domain.com, +91 98765 43210, or donor_user'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.92rem',
                  fontFamily: 'inherit',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                Secure Access Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.92rem',
                  fontFamily: 'inherit',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary"
              style={{
                padding: '14px',
                fontSize: '0.98rem',
                marginTop: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
              }}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={18} className="spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  {role === 'admin' && <ShieldCheck size={18} />}
                  {role === 'doctor' && <Stethoscope size={18} />}
                  {role === 'hospital' && <Building2 size={18} />}
                  {role === 'donor' && <LogIn size={18} />}
                  <span>Sign In as {role === 'admin' ? 'Super Administrator' : role === 'doctor' ? 'Medical Clinician' : role === 'hospital' ? 'Hospital Node' : 'Donor'}</span>
                </>
              )}
            </button>

            <div style={{ textAlign: 'center', fontSize: '0.80rem', color: 'var(--text-muted)', marginTop: '8px' }}>
              Secured by Spring Security HMAC-SHA256 JWT & BCrypt 12
            </div>

            {role === 'doctor' && onNavigate && (
              <div style={{ textAlign: 'center', fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                New licensed clinician?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('doctor-register')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--crimson-primary)',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: 0,
                    textDecoration: 'underline',
                  }}
                >
                  Register under an Approved Hospital
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
