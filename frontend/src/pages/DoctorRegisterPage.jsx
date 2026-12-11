import { useEffect, useState } from 'react';
import { apiService } from '../services/api';
import {
  filterApprovedHospitals,
  getDoctorRegistrationAvailability,
  validateDoctorField,
  validateDoctorRegistrationForm,
} from '../utils/doctorRegistration';
import {
  Stethoscope,
  Building2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  User,
  Lock,
  Mail,
  Phone,
  FileText,
  Clock,
  LogIn,
  RefreshCw,
  ShieldAlert,
  Info,
} from 'lucide-react';

const INITIAL_FORM = {
  username: '',
  password: '',
  confirmPassword: '',
  fullName: '',
  email: '',
  phone: '',
  regNumber: '',
  specialization: 'Transfusion Medicine',
  hospitalId: '',
};

export default function DoctorRegisterPage({ onNavigate }) {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submittedData, setSubmittedData] = useState(null);

  const [approvedHospitals, setApprovedHospitals] = useState([]);
  const [isLoadingHospitals, setIsLoadingHospitals] = useState(true);
  const [hospitalsError, setHospitalsError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadApprovedHospitals = async () => {
      setIsLoadingHospitals(true);
      setHospitalsError(null);
      try {
        const res = await apiService.getHospitals();
        if (!res || !res.success || !Array.isArray(res.data)) {
          throw new Error(res?.message || 'Unexpected response from the hospital directory.');
        }
        const filtered = filterApprovedHospitals(res.data);
        if (!cancelled) {
          setApprovedHospitals(filtered);
        }
      } catch (err) {
        if (!cancelled) {
          setApprovedHospitals([]);
          setHospitalsError(
            err?.status
              ? err.message
              : 'Unable to load approved hospitals. Please ensure the backend service is running.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingHospitals(false);
        }
      }
    };

    loadApprovedHospitals();
    return () => { cancelled = true; };
  }, [reloadToken]);

  const availability = getDoctorRegistrationAvailability({
    approvedHospitals,
    isLoadingHospitals,
    hospitalsError,
  });

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateDoctorField(field, formData[field], formData, approvedHospitals);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleChange = (field, value) => {
    const updated = { ...formData, [field]: value };
    setFormData(updated);
    if (touched[field]) {
      const err = validateDoctorField(field, value, updated, approvedHospitals);
      setErrors((prev) => ({ ...prev, [field]: err }));
    }
    if (field === 'password' && touched.confirmPassword) {
      const confirmErr = validateDoctorField('confirmPassword', updated.confirmPassword, updated, approvedHospitals);
      setErrors((prev) => ({ ...prev, confirmPassword: confirmErr }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);

    if (!availability.canSubmit) {
      setSubmitError(availability.emptyStateMessage || 'An approved hospital affiliation is required to register.');
      return;
    }

    const validation = validateDoctorRegistrationForm(formData, approvedHospitals);
    setTouched(validation.touched);
    setErrors(validation.errors);
    if (!validation.isValid) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiService.registerDoctorAccount(formData);
      if (!res || !res.success || !res.data) {
        throw new Error(res?.message || 'Registration failed without server confirmation.');
      }

      const saved = res.data;
      if (!saved.doctorReferenceId) {
        throw new Error('Registration succeeded without a server-assigned doctor reference ID.');
      }

      const selectedHospital = approvedHospitals.find(
        (h) => String(h.id) === String(saved.hospitalId ?? formData.hospitalId)
      );

      setSubmittedData({
        doctorReferenceId: saved.doctorReferenceId,
        username: saved.username || formData.username.trim(),
        fullName: saved.clinicalFullName || formData.fullName.trim(),
        regNumber: saved.regNumber || formData.regNumber.trim(),
        specialization: saved.specialization || formData.specialization.trim(),
        hospitalId: saved.hospitalId ?? Number(formData.hospitalId),
        hospitalName: selectedHospital?.hospitalName || `Hospital #${saved.hospitalId ?? formData.hospitalId}`,
        hospitalCity: selectedHospital?.city || '',
        status: saved.status || 'PENDING',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Doctor registration failed:', err);
      setSubmitError(
        err?.status
          ? err.message
          : 'Unable to reach the registration service. Please ensure the backend is running.'
      );
      if (err?.fieldErrors) {
        setErrors((prev) => ({ ...prev, ...err.fieldErrors }));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '780px', margin: '40px auto 100px', padding: '0 24px' }}>
      <div style={{ textAlign: 'center', marginBottom: '32px' }}>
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
          <span>Licensed Clinician Onboarding</span>
        </div>
        <h1 style={{ fontSize: 'clamp(1.9rem, 3.2vw, 2.5rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
          Doctor Registration &amp; Affiliation
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '620px', margin: '0 auto', fontSize: '0.96rem' }}>
          Register your medical credentials under an accredited HaemaLink partner hospital to participate in clinical donor eligibility review.
        </p>
      </div>

      {/* Verification Hierarchy Notice */}
      <div style={{
        background: 'rgba(255, 241, 242, 0.85)',
        border: '1px solid rgba(225, 29, 72, 0.2)',
        borderRadius: '20px',
        padding: '16px 20px',
        marginBottom: '26px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '12px',
      }}>
        <Info size={20} color="var(--crimson-primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div style={{ fontSize: '0.84rem', color: '#7f1d1d', lineHeight: 1.5 }}>
          <strong>Hospital Credential Verification Required:</strong> Newly registered clinician accounts start in{' '}
          <strong>PENDING</strong> status. Your selected <strong>APPROVED</strong> hospital must verify your medical council license before you can review donor eligibility.
        </div>
      </div>

      <div className="glass-panel" style={{
        padding: '36px',
        background: 'rgba(255, 255, 255, 0.96)',
        borderRadius: '28px',
      }}>
        {submittedData ? (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div style={{
              width: '72px',
              height: '72px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #10b981, #059669)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              margin: '0 auto 18px',
              boxShadow: '0 10px 25px rgba(16, 185, 129, 0.3)',
            }}>
              <CheckCircle2 size={38} />
            </div>

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 14px',
              borderRadius: '20px',
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#b45309',
              fontWeight: 800,
              fontSize: '0.8rem',
              marginBottom: '14px',
            }}>
              <Clock size={14} />
              <span>STATUS: {submittedData.status} • HOSPITAL VERIFICATION REQUIRED</span>
            </div>

            <h2 style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
              Doctor Account Created!
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.6, marginBottom: '20px' }}>
              <strong>{submittedData.fullName}</strong> has been registered under server-assigned reference{' '}
              <strong style={{ color: 'var(--crimson-primary)' }}>#{submittedData.doctorReferenceId}</strong>.
            </p>

            <div style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '14px',
              padding: '14px 16px',
              textAlign: 'left',
              marginBottom: '20px',
              fontSize: '0.85rem',
              color: '#92400e',
              lineHeight: 1.5,
            }}>
              <strong>Next Step — Affiliated Hospital Review:</strong> Your account remains <strong>PENDING</strong> until{' '}
              <strong>{submittedData.hospitalName}</strong> verifies your medical council credentials in the Hospital Portal. Donor verification tools unlock once verified.
            </div>

            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '18px 20px',
              textAlign: 'left',
              marginBottom: '24px',
              fontSize: '0.88rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}>
              <div>• <strong>Doctor Reference ID:</strong> {submittedData.doctorReferenceId}</div>
              <div>• <strong>Portal Username:</strong> @{submittedData.username}</div>
              <div>• <strong>Clinician Status:</strong> {submittedData.status}</div>
              <div>• <strong>Medical License:</strong> {submittedData.regNumber}</div>
              <div>• <strong>Specialization:</strong> {submittedData.specialization}</div>
              <div>• <strong>Affiliated Hospital:</strong> {submittedData.hospitalName}{submittedData.hospitalCity ? ` (${submittedData.hospitalCity})` : ''}</div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="btn-primary"
                  style={{ padding: '12px 24px', width: '100%' }}
                >
                  <LogIn size={17} />
                  <span>Sign In to Doctor Portal</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSubmittedData(null);
                  setFormData(INITIAL_FORM);
                  setTouched({});
                  setErrors({});
                }}
                className="btn-secondary"
                style={{ padding: '12px 24px', width: '100%' }}
              >
                Register Another Doctor
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* Hospital Affiliation Gate */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '16px',
            }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '8px' }}>
                <Building2 size={15} color="var(--crimson-primary)" />
                <span>Affiliated Approved Hospital *</span>
              </label>

              {isLoadingHospitals ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '8px 0' }}>
                  <RefreshCw size={15} className="spin" color="var(--crimson-primary)" />
                  <span>Loading Super Admin-approved hospitals...</span>
                </div>
              ) : hospitalsError ? (
                <div style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '0.84rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}>
                  <span>{hospitalsError}</span>
                  <button
                    type="button"
                    onClick={() => setReloadToken((t) => t + 1)}
                    className="btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                  >
                    <RefreshCw size={13} />
                    <span>Retry</span>
                  </button>
                </div>
              ) : !availability.hasApprovedHospitals ? (
                <div role="alert" style={{
                  padding: '14px 16px',
                  borderRadius: '12px',
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: '0.85rem',
                  lineHeight: 1.5,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                }}>
                  <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>Registration Unavailable:</strong> {availability.emptyStateMessage}
                  </div>
                </div>
              ) : (
                <>
                  <select
                    value={formData.hospitalId}
                    onChange={(e) => handleChange('hospitalId', e.target.value)}
                    onBlur={() => handleBlur('hospitalId')}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${errors.hospitalId && touched.hospitalId ? '#ef4444' : 'var(--glass-border)'}`,
                      background: '#ffffff',
                      fontSize: '0.92rem',
                      fontFamily: 'inherit',
                    }}
                  >
                    <option value="">-- Select an Approved Hospital --</option>
                    {approvedHospitals.map((hosp) => (
                      <option key={hosp.id} value={hosp.id}>
                        {hosp.hospitalName} ({hosp.city} · {hosp.hospitalReferenceId || hosp.regNumber})
                      </option>
                    ))}
                  </select>
                  {errors.hospitalId && touched.hospitalId && (
                    <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <AlertCircle size={12} />
                      <span>{errors.hospitalId}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Account Credentials */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Doctor Portal Account Credentials
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  <User size={14} color="var(--crimson-primary)" />
                  <span>Portal Username *</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. dr.ananya.deshmukh"
                  value={formData.username}
                  onChange={(e) => handleChange('username', e.target.value)}
                  onBlur={() => handleBlur('username')}
                  autoComplete="username"
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${errors.username && touched.username ? '#ef4444' : 'var(--glass-border)'}`,
                    background: errors.username && touched.username ? '#fef2f2' : '#ffffff',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
                {errors.username && touched.username && (
                  <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={12} />
                    <span>{errors.username}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    <Lock size={14} color="var(--crimson-primary)" />
                    <span>Password *</span>
                  </label>
                  <input
                    type="password"
                    placeholder="Minimum 8 characters"
                    value={formData.password}
                    onChange={(e) => handleChange('password', e.target.value)}
                    onBlur={() => handleBlur('password')}
                    autoComplete="new-password"
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${errors.password && touched.password ? '#ef4444' : 'var(--glass-border)'}`,
                      background: errors.password && touched.password ? '#fef2f2' : '#ffffff',
                      fontSize: '0.92rem',
                      fontFamily: 'inherit',
                    }}
                  />
                  {errors.password && touched.password && (
                    <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <AlertCircle size={12} />
                      <span>{errors.password}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    <Lock size={14} color="var(--crimson-primary)" />
                    <span>Confirm Password *</span>
                  </label>
                  <input
                    type="password"
                    placeholder="Re-enter password"
                    value={formData.confirmPassword}
                    onChange={(e) => handleChange('confirmPassword', e.target.value)}
                    onBlur={() => handleBlur('confirmPassword')}
                    autoComplete="new-password"
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${errors.confirmPassword && touched.confirmPassword ? '#ef4444' : 'var(--glass-border)'}`,
                      background: errors.confirmPassword && touched.confirmPassword ? '#fef2f2' : '#ffffff',
                      fontSize: '0.92rem',
                      fontFamily: 'inherit',
                    }}
                  />
                  {errors.confirmPassword && touched.confirmPassword && (
                    <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <AlertCircle size={12} />
                      <span>{errors.confirmPassword}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Clinical Profile Details */}
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                <Stethoscope size={14} color="var(--crimson-primary)" />
                <span>Doctor Full Name *</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Dr. Ananya Deshmukh"
                value={formData.fullName}
                onChange={(e) => handleChange('fullName', e.target.value)}
                onBlur={() => handleBlur('fullName')}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: `1px solid ${errors.fullName && touched.fullName ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.fullName && touched.fullName ? '#fef2f2' : '#ffffff',
                  fontSize: '0.92rem',
                  fontFamily: 'inherit',
                }}
              />
              {errors.fullName && touched.fullName && (
                <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={12} />
                  <span>{errors.fullName}</span>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  <Mail size={14} color="var(--crimson-primary)" />
                  <span>Clinical Email *</span>
                </label>
                <input
                  type="email"
                  placeholder="doctor@hospital.org"
                  value={formData.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  onBlur={() => handleBlur('email')}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${errors.email && touched.email ? '#ef4444' : 'var(--glass-border)'}`,
                    background: errors.email && touched.email ? '#fef2f2' : '#ffffff',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
                {errors.email && touched.email && (
                  <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={12} />
                    <span>{errors.email}</span>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  <Phone size={14} color="var(--crimson-primary)" />
                  <span>Contact Phone *</span>
                </label>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={formData.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  onBlur={() => handleBlur('phone')}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${errors.phone && touched.phone ? '#ef4444' : 'var(--glass-border)'}`,
                    background: errors.phone && touched.phone ? '#fef2f2' : '#ffffff',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
                {errors.phone && touched.phone && (
                  <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={12} />
                    <span>{errors.phone}</span>
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  <FileText size={14} color="var(--crimson-primary)" />
                  <span>Medical Council Reg. Number *</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. MCI-2026-44120"
                  value={formData.regNumber}
                  onChange={(e) => handleChange('regNumber', e.target.value)}
                  onBlur={() => handleBlur('regNumber')}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${errors.regNumber && touched.regNumber ? '#ef4444' : 'var(--glass-border)'}`,
                    background: errors.regNumber && touched.regNumber ? '#fef2f2' : '#ffffff',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
                {errors.regNumber && touched.regNumber && (
                  <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={12} />
                    <span>{errors.regNumber}</span>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  <Stethoscope size={14} color="var(--crimson-primary)" />
                  <span>Clinical Specialization *</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Hematology & Transfusion Medicine"
                  value={formData.specialization}
                  onChange={(e) => handleChange('specialization', e.target.value)}
                  onBlur={() => handleBlur('specialization')}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${errors.specialization && touched.specialization ? '#ef4444' : 'var(--glass-border)'}`,
                    background: errors.specialization && touched.specialization ? '#fef2f2' : '#ffffff',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
                {errors.specialization && touched.specialization && (
                  <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={12} />
                    <span>{errors.specialization}</span>
                  </div>
                )}
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '0.85rem',
                  lineHeight: 1.5,
                }}
              >
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting || !availability.canSubmit}
              style={{
                padding: '14px',
                fontSize: '1rem',
                marginTop: '6px',
                opacity: isSubmitting || !availability.canSubmit ? 0.6 : 1,
                cursor: isSubmitting ? 'wait' : !availability.canSubmit ? 'not-allowed' : 'pointer',
              }}
            >
              {isSubmitting ? <RefreshCw size={18} className="spin" /> : <Stethoscope size={18} />}
              <span>{isSubmitting ? 'Submitting Registration…' : 'Register Doctor Account'}</span>
              {!isSubmitting && <ArrowRight size={18} />}
            </button>

            {onNavigate && (
              <div style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Already have a verified clinician account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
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
                  Sign In to Doctor Portal
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
