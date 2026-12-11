import { useState } from 'react';
import { BLOOD_GROUPS } from '../data/sampleData';
import { HeartHandshake, CheckCircle2, Heart, ArrowRight, Shield, AlertCircle, User, Mail, Phone, Calendar, MapPin, Loader2, KeyRound, ShieldAlert, LogIn } from 'lucide-react';
import { apiService } from '../services/api';

const INITIAL_FORM_DATA = {
  username: '',
  password: '',
  confirmPassword: '',
  fullName: '',
  email: '',
  phone: '',
  age: '',
  gender: 'Male',
  bloodGroup: 'O+',
  city: 'Mumbai',
  location: '',
  lastDonated: '',
  consentAgreed: false,
};

export default function DonorRegisterPage({ onNavigate, onAddDonor }) {
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);

  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [submittedData, setSubmittedData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const validateField = (name, value, latestForm = formData) => {
    switch (name) {
      case 'username': {
        const trimmed = (value || '').trim();
        if (!trimmed) return 'Account username is required';
        if (trimmed.length < 3 || trimmed.length > 50) return 'Username must be between 3 and 50 characters';
        if (!/^[a-zA-Z0-9_.-]+$/.test(trimmed)) return 'Username may only use letters, numbers, underscores, dots, and hyphens';
        return '';
      }
      case 'password':
        if (!value) return 'Password is required';
        if (value.length < 8) return 'Password must be at least 8 characters long';
        if (value.length > 100) return 'Password must be at most 100 characters long';
        return '';
      case 'confirmPassword':
        if (!value) return 'Please confirm your password';
        if (value !== latestForm.password) return 'Passwords do not match';
        return '';
      case 'fullName':
        if (!value.trim()) return 'Full legal name is required';
        if (value.trim().length < 3) return 'Name must be at least 3 characters';
        return '';
      case 'email':
        if (!value.trim()) return 'Email address is required';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Please enter a valid email address';
        return '';
      case 'phone':
        if (!value.trim()) return 'Emergency phone number is required';
        if (!/^\+?[0-9\s-]{10,14}$/.test(value.replace(/\s+/g, ''))) return 'Enter a valid 10-digit telephone number';
        return '';
      case 'age': {
        const num = parseInt(value, 10);
        if (!value) return 'Age is required';
        if (isNaN(num) || num < 18 || num > 65) return 'Volunteer donors must be between 18 and 65 years old';
        return '';
      }
      case 'location':
        if (!value.trim()) return 'Locality / Area landmark is required';
        return '';
      case 'consentAgreed':
        if (!value) return 'You must confirm health eligibility and volunteer consent';
        return '';
      default:
        return '';
    }
  };

  const handleBlur = (field) => {
    setTouched(prev => ({ ...prev, [field]: true }));
    const err = validateField(field, formData[field], formData);
    setErrors(prev => ({ ...prev, [field]: err }));
  };

  const handleChange = (field, value) => {
    const nextForm = { ...formData, [field]: value };
    setFormData(nextForm);
    setErrors(prev => {
      const updated = { ...prev };
      if (touched[field]) {
        updated[field] = validateField(field, value, nextForm);
      }
      if (field === 'password' && touched.confirmPassword) {
        updated.confirmPassword = validateField('confirmPassword', nextForm.confirmPassword, nextForm);
      }
      return updated;
    });
  };

  const validateAll = () => {
    const fields = ['username', 'password', 'confirmPassword', 'fullName', 'email', 'phone', 'age', 'location', 'consentAgreed'];
    const newErrors = {};
    const newTouched = {};
    fields.forEach(f => {
      newTouched[f] = true;
      const err = validateField(f, formData[f], formData);
      if (err) newErrors[f] = err;
    });
    setTouched(newTouched);
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError(null);
    if (validateAll()) {
      setIsLoading(true);
      try {
        const response = await apiService.registerDonorAccount(formData);
        if (!response || !response.success || !response.data) {
          throw new Error(response?.message || 'Registration failed to receive backend confirmation.');
        }

        const savedRecord = response.data;
        if (!savedRecord.donorReferenceId) {
          throw new Error('Registration confirmation did not include a server-assigned donor reference ID.');
        }
        const confirmedId = savedRecord.donorReferenceId;
        const medicalStatus = savedRecord.medicalStatus || 'UNVERIFIED';

        const newDonor = {
          id: confirmedId,
          displayName: savedRecord.fullName
            ? (savedRecord.fullName.split(' ')[0] + ' ' + (savedRecord.fullName.split(' ')[1] ? savedRecord.fullName.split(' ')[1][0] + '.' : ''))
            : (formData.fullName.split(' ')[0] + ' ' + (formData.fullName.split(' ')[1] ? formData.fullName.split(' ')[1][0] + '.' : '')),
          bloodGroup: savedRecord.bloodGroup,
          city: savedRecord.city,
          location: savedRecord.location,
          age: savedRecord.age,
          gender: savedRecord.gender,
          lastDonated: savedRecord.lastDonated || 'First time donor',
          availability: savedRecord.availabilityStatus || 'Available Now',
          totalDonations: savedRecord.lastDonated ? 1 : 0,
          medicalVerified: medicalStatus === 'APPROVED',
          isEligible: false,
          distanceKm: 1.8,
          isNewlyRegistered: true,
        };

        if (onAddDonor) {
          onAddDonor(newDonor);
        }

        setSubmittedData({
          id: confirmedId,
          username: savedRecord.username || formData.username.trim(),
          fullName: savedRecord.fullName || formData.fullName.trim(),
          bloodGroup: savedRecord.bloodGroup || formData.bloodGroup,
          city: savedRecord.city || formData.city,
          location: savedRecord.location || formData.location.trim(),
          age: savedRecord.age ?? formData.age,
          gender: savedRecord.gender || formData.gender,
          lastDonated: savedRecord.lastDonated || formData.lastDonated || '',
          availabilityStatus: savedRecord.availabilityStatus || 'Available Now',
          medicalStatus,
          registeredAt: savedRecord.registeredAt,
        });
        setFormData(INITIAL_FORM_DATA);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        console.error('Donor registration failed:', err);
        setApiError(err.message || 'Failed to submit registration. Please verify backend connectivity.');
        if (err.fieldErrors) {
          setErrors(prev => ({ ...prev, ...err.fieldErrors }));
        }
      } finally {
        setIsLoading(false);
      }
    }
  };

  if (submittedData) {
    return (
      <div style={{ maxWidth: '720px', margin: '60px auto 100px', padding: '0 24px' }}>
        <div className="glass-panel" style={{
          padding: '48px 36px',
          textAlign: 'center',
          borderRadius: '32px',
          background: 'rgba(255, 255, 255, 0.96)',
          boxShadow: 'var(--shadow-lg)',
        }}>
          <div style={{
            width: '80px',
            height: '80px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #10b981, #059669)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            margin: '0 auto 24px',
            boxShadow: '0 10px 25px rgba(16, 185, 129, 0.3)',
          }}>
            <CheckCircle2 size={44} />
          </div>

          <div style={{
            display: 'inline-block',
            padding: '4px 14px',
            borderRadius: '20px',
            backgroundColor: '#fffbeb',
            color: '#b45309',
            border: '1px solid #fde68a',
            fontWeight: 800,
            fontSize: '0.8rem',
            marginBottom: '14px',
          }}>
            ACCOUNT CREATED • MEDICAL STATUS: {submittedData.medicalStatus}
          </div>

          <h2 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
            Donor Account Registered
          </h2>

          <p style={{ color: 'var(--text-secondary)', fontSize: '1.02rem', lineHeight: 1.6, marginBottom: '28px' }}>
            Thank you, <strong style={{ color: 'var(--crimson-primary)' }}>{submittedData.fullName}</strong>.
            Your donor account (<strong>@{submittedData.username}</strong>) and <strong style={{ color: 'var(--crimson-primary)' }}>{submittedData.bloodGroup}</strong> profile
            have been created with server reference ID <strong>#{submittedData.id}</strong>.
          </p>

          {/* Profile Card Summary */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '20px',
            padding: '24px',
            textAlign: 'left',
            marginBottom: '28px',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>{submittedData.fullName}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Server Donor Reference #{submittedData.id} • Account @{submittedData.username}</div>
              </div>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #e11d48, #c51636)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: '1.2rem',
              }}>
                {submittedData.bloodGroup}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <div>• <strong>City / Area:</strong> {submittedData.location}, {submittedData.city}</div>
              <div>• <strong>Age / Gender:</strong> {submittedData.age} yrs • {submittedData.gender}</div>
              <div>• <strong>Availability:</strong> <span style={{ color: '#047857', fontWeight: 700 }}>{submittedData.availabilityStatus}</span></div>
              <div>• <strong>Last Donated:</strong> {submittedData.lastDonated || 'None recorded'}</div>
              <div>• <strong>Contact:</strong> Protected (masked from public directory)</div>
              <div>• <strong>Medical Status:</strong> <span style={{ color: '#b45309', fontWeight: 700 }}>{submittedData.medicalStatus}</span></div>
            </div>
          </div>

          {/* Clinical Verification Callout */}
          <div style={{
            background: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '16px',
            padding: '14px 18px',
            marginBottom: '32px',
            fontSize: '0.84rem',
            color: '#92400e',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            textAlign: 'left',
          }}>
            <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
            <span>
              <strong>Pending Doctor Verification:</strong> Your medical eligibility status is currently <strong>UNVERIFIED</strong>.
              Only a verified doctor can review and approve medical eligibility before you appear in the medically eligible donor directory.
              You can sign in to the Donor Portal now to review your verification status and manage availability.
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', justifyContent: 'center' }}>
            <button
              onClick={() => onNavigate('login')}
              className="btn-primary"
              style={{ padding: '14px 28px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <LogIn size={16} />
              <span>Sign In to Donor Portal</span>
            </button>
            <button
              onClick={() => onNavigate('find-donors')}
              className="btn-secondary"
              style={{ padding: '14px 28px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <span>View Donor Directory</span>
              <ArrowRight size={16} />
            </button>
            <button
              onClick={() => {
                setSubmittedData(null);
                setFormData(INITIAL_FORM_DATA);
                setTouched({});
                setErrors({});
              }}
              className="btn-secondary"
              style={{ padding: '14px 28px' }}
            >
              <span>Register Another Donor</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '860px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '40px' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 16px',
          borderRadius: '30px',
          background: 'rgba(197, 22, 54, 0.08)',
          color: 'var(--crimson-primary)',
          fontSize: '0.8rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          marginBottom: '12px',
        }}>
          <HeartHandshake size={15} />
          <span>Volunteer Lifesaver Program</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Become a Registered Blood Donor
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '580px', margin: '0 auto', fontSize: '1rem' }}>
          Join the rapid transfusion standby grid. Receive SMS & app emergency alerts when a matching patient needs blood nearby.
        </p>
      </div>

      {/* Main Registration Form Card */}
      <div className="glass-panel" style={{
        padding: '40px 36px',
        background: 'rgba(255, 255, 255, 0.94)',
        borderRadius: '32px',
      }}>
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Backend API Error Banner */}
          {apiError && (
            <div style={{
              background: '#fef2f2',
              border: '1px solid #f87171',
              borderRadius: '16px',
              padding: '16px 20px',
              color: '#991b1b',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              fontSize: '0.9rem',
              lineHeight: 1.5,
              animation: 'fadeIn 0.3s ease',
            }}>
              <AlertCircle size={20} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ flex: 1 }}>
                <strong style={{ display: 'block', fontWeight: 700, marginBottom: '2px' }}>Registration Error</strong>
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={() => setApiError(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#991b1b',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                }}
              >
                Dismiss
              </button>
            </div>
          )}
          
          {/* Row 0: Account Credentials */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <User size={15} color="var(--crimson-primary)" />
                <span>Account Username *</span>
              </label>
              <input
                type="text"
                placeholder="e.g. priya.donor"
                value={formData.username}
                onChange={(e) => handleChange('username', e.target.value)}
                onBlur={() => handleBlur('username')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.username && touched.username ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.username && touched.username ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.username && touched.username && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.username}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <KeyRound size={15} color="var(--crimson-primary)" />
                <span>Password (min 8 chars) *</span>
              </label>
              <input
                type="password"
                placeholder="••••••••"
                value={formData.password}
                onChange={(e) => handleChange('password', e.target.value)}
                onBlur={() => handleBlur('password')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.password && touched.password ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.password && touched.password ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.password && touched.password && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.password}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <KeyRound size={15} color="var(--crimson-primary)" />
                <span>Confirm Password *</span>
              </label>
              <input
                type="password"
                placeholder="••••••••"
                value={formData.confirmPassword}
                onChange={(e) => handleChange('confirmPassword', e.target.value)}
                onBlur={() => handleBlur('confirmPassword')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.confirmPassword && touched.confirmPassword ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.confirmPassword && touched.confirmPassword ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.confirmPassword && touched.confirmPassword && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.confirmPassword}</span>
                </div>
              )}
            </div>
          </div>

          {/* Row 1: Legal Name & Email */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <User size={15} color="var(--crimson-primary)" />
                <span>Full Legal Name *</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Dr. Priya Sharma"
                value={formData.fullName}
                onChange={(e) => handleChange('fullName', e.target.value)}
                onBlur={() => handleBlur('fullName')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.fullName && touched.fullName ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.fullName && touched.fullName ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.fullName && touched.fullName && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.fullName}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <Mail size={15} color="var(--crimson-primary)" />
                <span>Email Address *</span>
              </label>
              <input
                type="email"
                placeholder="priya.sharma@domain.com"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                onBlur={() => handleBlur('email')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.email && touched.email ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.email && touched.email ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.email && touched.email && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.email}</span>
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Phone, Age, Gender */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px' }}>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <Phone size={15} color="var(--crimson-primary)" />
                <span>Emergency Phone *</span>
              </label>
              <input
                type="tel"
                placeholder="+91 98765 43210"
                value={formData.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                onBlur={() => handleBlur('phone')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.phone && touched.phone ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.phone && touched.phone ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.phone && touched.phone && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.phone}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Age (18-65) *
              </label>
              <input
                type="number"
                placeholder="e.g. 28"
                min="18"
                max="65"
                value={formData.age}
                onChange={(e) => handleChange('age', e.target.value)}
                onBlur={() => handleBlur('age')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.age && touched.age ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.age && touched.age ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.age && touched.age && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.age}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Gender
              </label>
              <select
                value={formData.gender}
                onChange={(e) => handleChange('gender', e.target.value)}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  background: '#ffffff',
                }}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-Binary">Non-Binary / Other</option>
              </select>
            </div>
          </div>

          {/* Row 3: Blood Group & Availability */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
                Select Blood Group *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                {BLOOD_GROUPS.map((bg) => (
                  <button
                    type="button"
                    key={bg}
                    onClick={() => handleChange('bloodGroup', bg)}
                    style={{
                      padding: '12px 6px',
                      borderRadius: '12px',
                      border: formData.bloodGroup === bg ? '2px solid var(--crimson-primary)' : '1px solid #e2e8f0',
                      background: formData.bloodGroup === bg ? 'rgba(197, 22, 54, 0.08)' : '#ffffff',
                      color: formData.bloodGroup === bg ? 'var(--crimson-primary)' : 'var(--text-primary)',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontSize: '1.05rem',
                      fontFamily: 'var(--font-display)',
                      transition: 'all 0.15s ease',
                      boxShadow: formData.bloodGroup === bg ? '0 2px 8px rgba(197, 22, 54, 0.2)' : 'none',
                    }}
                  >
                    {bg}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  <Calendar size={15} color="var(--crimson-primary)" />
                  <span>Last Blood Donation Date (If applicable)</span>
                </label>
                <input
                  type="date"
                  value={formData.lastDonated}
                  onChange={(e) => handleChange('lastDonated', e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    border: '1px solid var(--glass-border)',
                    fontSize: '0.95rem',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div style={{
                marginTop: '14px',
                padding: '12px 14px',
                borderRadius: '12px',
                background: '#fffbeb',
                border: '1px solid #fde68a',
                fontSize: '0.8rem',
                color: '#92400e',
                lineHeight: 1.45,
              }}>
                <strong>Medical Verification Required:</strong> New donor accounts start as <strong>UNVERIFIED</strong>. Only a verified doctor can approve medical eligibility. You can update availability anytime in your Donor Portal after signing in.
              </div>
            </div>
          </div>

          {/* Row 4: City & Location */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                City *
              </label>
              <select
                value={formData.city}
                onChange={(e) => handleChange('city', e.target.value)}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  background: '#ffffff',
                }}
              >
                <option value="Mumbai">Mumbai</option>
                <option value="Delhi">Delhi</option>
                <option value="Bengaluru">Bengaluru</option>
                <option value="Pune">Pune</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Chennai">Chennai</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <MapPin size={15} color="var(--crimson-primary)" />
                <span>Locality / Area Landmark *</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Andheri West, Near Station"
                value={formData.location}
                onChange={(e) => handleChange('location', e.target.value)}
                onBlur={() => handleBlur('location')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.location && touched.location ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.location && touched.location ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.location && touched.location && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.location}</span>
                </div>
              )}
            </div>
          </div>

          {/* Consent Checkbox */}
          <div style={{
            background: errors.consentAgreed && touched.consentAgreed ? '#fef2f2' : 'rgba(255, 241, 242, 0.5)',
            border: `1px solid ${errors.consentAgreed && touched.consentAgreed ? '#f87171' : 'rgba(197, 22, 54, 0.15)'}`,
            borderRadius: '16px',
            padding: '16px',
          }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={formData.consentAgreed}
                onChange={(e) => handleChange('consentAgreed', e.target.checked)}
                onBlur={() => handleBlur('consentAgreed')}
                style={{ marginTop: '4px', accentColor: 'var(--crimson-primary)', width: '18px', height: '18px' }}
              />
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                I confirm that I weigh over 50kg, have no active chronic communicable infections, and volunteer 
                to receive urgent emergency notifications from HaemaLink partner medical centers.
              </span>
            </label>
            {errors.consentAgreed && touched.consentAgreed && (
              <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '6px', marginLeft: '30px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <AlertCircle size={13} />
                <span>{errors.consentAgreed}</span>
              </div>
            )}
          </div>

          {/* Privacy Note */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            <Shield size={16} color="#059669" />
            <span>Privacy Guarantee: Personal contact info is masked from public queries. Only verified medical officers can request emergency dispatch.</span>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary"
            style={{
              padding: '16px 32px',
              fontSize: '1.05rem',
              width: '100%',
              marginTop: '6px',
              opacity: isLoading ? 0.75 : 1,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
            }}
          >
            {isLoading ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                <span>Registering Donor with HaemaLink...</span>
              </>
            ) : (
              <>
                <Heart size={18} fill="white" />
                <span>Complete Donor Registration</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
