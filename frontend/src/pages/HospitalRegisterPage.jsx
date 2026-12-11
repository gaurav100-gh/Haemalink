import { useEffect, useState } from 'react';
import { apiService } from '../services/api';
import { Building2, CheckCircle2, ArrowRight, AlertCircle, Info, Mail, Phone, MapPin, User, FileText, ShieldCheck, RefreshCw, Lock, Clock, LogIn, Droplets } from 'lucide-react';

// Map a backend Hospital record to the fields this page renders.
const mapHospital = (hospital) => ({
  id: hospital.hospitalReferenceId || `HOSP-${hospital.id}`,
  name: hospital.hospitalName || '',
  regNumber: hospital.regNumber || '',
  city: hospital.city || '',
  address: hospital.address || '',
  type: hospital.hospitalType || '',
  bloodBankAvailable: hospital.bloodBankAvailable ?? true,
  contactPerson: hospital.contactPerson || '',
  phone: hospital.phone || '',
  email: hospital.email || '',
});

export default function HospitalRegisterPage({ onNavigate }) {
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    hospitalName: '',
    regNumber: '',
    email: '',
    phone: '',
    address: '',
    city: 'Mumbai',
    contactPerson: '',
    hospitalType: 'Multi-Specialty Private Tertiary',
    bloodBankAvailable: true,
  });

  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [submittedData, setSubmittedData] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const [hospitals, setHospitals] = useState([]);
  const [isLoadingHospitals, setIsLoadingHospitals] = useState(true);
  const [hospitalsError, setHospitalsError] = useState(null);
  const [hospitalsReloadToken, setHospitalsReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadHospitals = async () => {
      setIsLoadingHospitals(true);
      setHospitalsError(null);
      try {
        const response = await apiService.getHospitals();
        if (!response || !response.success || !Array.isArray(response.data)) {
          throw new Error(response?.message || 'Unexpected response from the hospital directory service.');
        }
        if (!cancelled) {
          setHospitals(response.data.map(mapHospital));
        }
      } catch (err) {
        if (!cancelled) {
          setHospitals([]);
          const message = err.status
            ? err.message
            : 'Unable to reach the hospital directory. Please verify backend connectivity.';
          setHospitalsError(message);
        }
      } finally {
        if (!cancelled) setIsLoadingHospitals(false);
      }
    };

    loadHospitals();
    return () => { cancelled = true; };
  }, [hospitalsReloadToken]);

  const validateField = (name, value, nextFormData = formData) => {
    switch (name) {
      case 'username': {
        const trimmed = (value || '').trim();
        if (!trimmed) return 'Portal username is required';
        if (trimmed.length < 3 || trimmed.length > 50) return 'Username must be between 3 and 50 characters';
        return '';
      }
      case 'password': {
        const raw = value || '';
        if (!raw) return 'Password is required';
        if (raw.length < 8 || raw.length > 100) return 'Password must be at least 8 characters';
        return '';
      }
      case 'confirmPassword': {
        const raw = value || '';
        if (!raw) return 'Please confirm your password';
        if (raw !== nextFormData.password) return 'Passwords do not match';
        return '';
      }
      case 'hospitalName':
        if (!(value || '').trim()) return 'Hospital or medical center legal name is required';
        if (value.trim().length < 3 || value.trim().length > 150) return 'Must be between 3 and 150 characters';
        return '';
      case 'regNumber':
        if (!(value || '').trim()) return 'Hospital clinical establishment registration / license no. is required';
        if (value.trim().length < 3 || value.trim().length > 80) return 'Registration number must be between 3 and 80 characters';
        return '';
      case 'email':
        if (!(value || '').trim()) return 'Official institutional email is required';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Please enter a valid email address';
        return '';
      case 'phone':
        if (!(value || '').trim()) return 'Emergency desk hotline number is required';
        if (!/^\+?[0-9\s-]{8,14}$/.test(value.replace(/\s+/g, ''))) return 'Enter a valid telephone number';
        return '';
      case 'address':
        if (!(value || '').trim()) return 'Full hospital campus address is required';
        return '';
      case 'city':
        if (!(value || '').trim()) return 'City is required';
        return '';
      case 'contactPerson':
        if (!(value || '').trim()) return 'Medical Director or Blood Bank In-charge name is required';
        return '';
      case 'hospitalType':
        if (!(value || '').trim()) return 'Facility type is required';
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
    const updated = { ...formData, [field]: value };
    setFormData(updated);
    if (touched[field]) {
      const err = validateField(field, value, updated);
      setErrors(prev => ({ ...prev, [field]: err }));
    }
    if (field === 'password' && touched.confirmPassword) {
      const confirmErr = validateField('confirmPassword', updated.confirmPassword, updated);
      setErrors(prev => ({ ...prev, confirmPassword: confirmErr }));
    }
  };

  const validateAll = () => {
    const fields = [
      'username',
      'password',
      'confirmPassword',
      'hospitalName',
      'regNumber',
      'email',
      'phone',
      'address',
      'city',
      'contactPerson',
      'hospitalType',
    ];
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
    setSubmitError(null);

    if (!validateAll()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await apiService.registerHospitalAccount(formData);
      if (!response || !response.success || !response.data) {
        throw new Error(response?.message || 'Registration failed to receive backend confirmation.');
      }

      const savedRecord = response.data;
      const referenceId = savedRecord.hospitalReferenceId;
      if (!referenceId) {
        throw new Error('Registration succeeded without a server-assigned hospital reference ID.');
      }

      // PENDING facilities are never pushed to the public Accredited Node Partners directory until Super Admin approval.
      setSubmittedData({
        refCode: referenceId,
        username: savedRecord.username || formData.username.trim(),
        hospitalName: savedRecord.hospitalName || formData.hospitalName.trim(),
        regNumber: savedRecord.regNumber || formData.regNumber.trim(),
        hospitalType: savedRecord.hospitalType || formData.hospitalType,
        address: savedRecord.address || formData.address.trim(),
        city: savedRecord.city || formData.city,
        contactPerson: savedRecord.contactPerson || formData.contactPerson.trim(),
        phone: savedRecord.phone || formData.phone.trim(),
        bloodBankAvailable: savedRecord.bloodBankAvailable !== undefined
          ? Boolean(savedRecord.bloodBankAvailable)
          : Boolean(formData.bloodBankAvailable),
        status: savedRecord.status || 'PENDING',
        registeredAt: savedRecord.registeredAt,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Hospital registration failed:', err);
      setSubmitError(err.status
        ? err.message
        : 'Unable to reach the hospital service. Please ensure the backend is running.');
      if (err.fieldErrors) {
        setErrors(prev => ({ ...prev, ...err.fieldErrors }));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '40px auto 100px', padding: '0 24px' }}>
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
          <Building2 size={15} />
          <span>Institutional Healthcare Portal</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Hospital & Blood Bank Registration
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '620px', margin: '0 auto', fontSize: '1rem' }}>
          Connect your emergency room, surgical department, and blood bank into HaemaLink's coordinated dispatch infrastructure.
        </p>
      </div>

      {/* Prominent Sample Data Notice */}
      <div style={{
        background: 'rgba(255, 241, 242, 0.85)',
        border: '1px solid rgba(225, 29, 72, 0.2)',
        borderRadius: '20px',
        padding: '16px 22px',
        marginBottom: '32px',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        boxShadow: '0 2px 10px rgba(225, 29, 72, 0.04)',
      }}>
        <div style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          backgroundColor: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--crimson-primary)',
          flexShrink: 0,
        }}>
          <Info size={20} />
        </div>
        <div style={{ fontSize: '0.85rem', color: '#7f1d1d', lineHeight: 1.5 }}>
          <strong>Live Accredited Hospital Registry:</strong> Only Super Admin-approved institutions appear in the public
          partner directory below. New registrations create an authenticated hospital portal account in <strong>PENDING</strong> status until Super Admin verification.
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        gap: '40px',
        alignItems: 'start',
      }}>
        {/* Left: Registration Form Card */}
        <div className="glass-panel" style={{
          padding: '36px',
          background: 'rgba(255, 255, 255, 0.95)',
          borderRadius: '28px',
        }}>
          {submittedData ? (
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <div style={{
                width: '72px',
                height: '72px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                margin: '0 auto 20px',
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
                <span>STATUS: {submittedData.status} • SUPER ADMIN APPROVAL REQUIRED</span>
              </div>

              <h3 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '10px', color: 'var(--text-primary)' }}>
                Hospital Account Created!
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '20px' }}>
                Thank you. <strong>{submittedData.hospitalName}</strong> has been registered under server-assigned reference{' '}
                <strong style={{ color: 'var(--crimson-primary)' }}>#{submittedData.refCode}</strong>.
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
                <strong>Accreditation Pending:</strong> Your facility remains <strong>PENDING</strong> until a HaemaLink{' '}
                <strong>Super Administrator</strong> verifies your institutional license and approves your account. Until approved,
                your hospital will not appear in the public partner directory and Blood Bank Inventory operations remain locked.
              </div>

              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '16px',
                padding: '20px',
                textAlign: 'left',
                marginBottom: '24px',
                fontSize: '0.88rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}>
                <div>• <strong>Portal Username:</strong> @{submittedData.username}</div>
                <div>• <strong>Reference ID:</strong> {submittedData.refCode}</div>
                <div>• <strong>Approval Status:</strong> {submittedData.status}</div>
                <div>• <strong>Facility:</strong> {submittedData.hospitalName}</div>
                <div>• <strong>License:</strong> {submittedData.regNumber}</div>
                <div>• <strong>Type:</strong> {submittedData.hospitalType}</div>
                <div>• <strong>On-Campus Blood Bank:</strong> {submittedData.bloodBankAvailable ? 'Available' : 'Not Available'}</div>
                <div>• <strong>Location:</strong> {submittedData.address}, {submittedData.city}</div>
                <div>• <strong>Director:</strong> {submittedData.contactPerson}</div>
                <div>• <strong>Hotline:</strong> {submittedData.phone}</div>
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
                    <span>Sign In to Hospital Portal</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSubmittedData(null);
                    setFormData({
                      username: '',
                      password: '',
                      confirmPassword: '',
                      hospitalName: '',
                      regNumber: '',
                      email: '',
                      phone: '',
                      address: '',
                      city: 'Mumbai',
                      contactPerson: '',
                      hospitalType: 'Multi-Specialty Private Tertiary',
                      bloodBankAvailable: true,
                    });
                    setTouched({});
                    setErrors({});
                  }}
                  className="btn-secondary"
                  style={{ padding: '12px 24px', width: '100%' }}
                >
                  Register Another Facility
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                  Facility Registration Form
                </h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  For multi-specialty hospitals, trauma centers, and certified standalone blood banks.
                </p>
              </div>

              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '16px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Hospital Portal Account Credentials
                </div>

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    <User size={14} color="var(--crimson-primary)" />
                    <span>Portal Username *</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. max.mumbai.hospital"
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

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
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

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  <Building2 size={14} color="var(--crimson-primary)" />
                  <span>Hospital / Institution Legal Name *</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Max Super Specialty Hospital"
                  value={formData.hospitalName}
                  onChange={(e) => handleChange('hospitalName', e.target.value)}
                  onBlur={() => handleBlur('hospitalName')}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${errors.hospitalName && touched.hospitalName ? '#ef4444' : 'var(--glass-border)'}`,
                    background: errors.hospitalName && touched.hospitalName ? '#fef2f2' : '#ffffff',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
                {errors.hospitalName && touched.hospitalName && (
                  <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={12} />
                    <span>{errors.hospitalName}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    <FileText size={14} color="var(--crimson-primary)" />
                    <span>Registration / License No. *</span>
                  </label>
                  <input
                    type="text"
                    placeholder="REG-MH-2026-9912"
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
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    Facility Type
                  </label>
                  <select
                    value={formData.hospitalType}
                    onChange={(e) => handleChange('hospitalType', e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--glass-border)',
                      fontSize: '0.92rem',
                      fontFamily: 'inherit',
                      background: '#ffffff',
                    }}
                  >
                    <option value="Multi-Specialty Private Tertiary">Multi-Specialty Tertiary</option>
                    <option value="Government Medical College & Hospital">Government Medical Hospital</option>
                    <option value="Trauma & Emergency Care Center">Trauma & Emergency Center</option>
                    <option value="Certified Standalone Blood Bank">Certified Blood Bank</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    <Mail size={14} color="var(--crimson-primary)" />
                    <span>Institutional Email *</span>
                  </label>
                  <input
                    type="email"
                    placeholder="transfusion@hospital.org"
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
                    <span>Emergency Desk Hotline *</span>
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 22 2780 XXXX"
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

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  <User size={14} color="var(--crimson-primary)" />
                  <span>Medical Director / Blood Bank In-Charge *</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Sudhir Kulkarni (MD Pathology)"
                  value={formData.contactPerson}
                  onChange={(e) => handleChange('contactPerson', e.target.value)}
                  onBlur={() => handleBlur('contactPerson')}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: `1px solid ${errors.contactPerson && touched.contactPerson ? '#ef4444' : 'var(--glass-border)'}`,
                    background: errors.contactPerson && touched.contactPerson ? '#fef2f2' : '#ffffff',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
                {errors.contactPerson && touched.contactPerson && (
                  <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={12} />
                    <span>{errors.contactPerson}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    City *
                  </label>
                  <select
                    value={formData.city}
                    onChange={(e) => handleChange('city', e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--glass-border)',
                      fontSize: '0.92rem',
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
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    <MapPin size={14} color="var(--crimson-primary)" />
                    <span>Full Campus Address *</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Plot 12, Sector 23, Health City"
                    value={formData.address}
                    onChange={(e) => handleChange('address', e.target.value)}
                    onBlur={() => handleBlur('address')}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${errors.address && touched.address ? '#ef4444' : 'var(--glass-border)'}`,
                      background: errors.address && touched.address ? '#fef2f2' : '#ffffff',
                      fontSize: '0.92rem',
                      fontFamily: 'inherit',
                    }}
                  />
                  {errors.address && touched.address && (
                    <div style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <AlertCircle size={12} />
                      <span>{errors.address}</span>
                    </div>
                  )}
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  cursor: 'pointer',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  <Droplets size={16} color="var(--crimson-primary)" />
                  <span>On-Campus Licensed Blood Bank Available</span>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(formData.bloodBankAvailable)}
                  onChange={(e) => handleChange('bloodBankAvailable', e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--crimson-primary)', cursor: 'pointer' }}
                />
              </label>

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
                disabled={isSubmitting}
                style={{
                  padding: '14px',
                  fontSize: '1rem',
                  marginTop: '10px',
                  opacity: isSubmitting ? 0.7 : 1,
                  cursor: isSubmitting ? 'wait' : 'pointer',
                }}
              >
                {isSubmitting ? <RefreshCw size={18} className="animate-spin" /> : <Building2 size={18} />}
                <span>{isSubmitting ? 'Submitting Registration…' : 'Submit Facility for Verification'}</span>
                {!isSubmitting && <ArrowRight size={18} />}
              </button>
            </form>
          )}
        </div>

        {/* Right: Accredited Institutions Directory */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Accredited Node Partners ({hospitals.length})
            </h3>
            <span style={{ fontSize: '0.8rem', color: '#10b981', fontWeight: 700 }}>● Network Active</span>
          </div>

          {isLoadingHospitals ? (
            <div className="glass-panel" style={{
              padding: '40px 24px',
              textAlign: 'center',
              borderRadius: '20px',
              background: 'rgba(255, 255, 255, 0.9)',
            }}>
              <RefreshCw size={26} className="animate-spin" color="var(--crimson-primary)" style={{ marginBottom: '12px' }} />
              <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Loading Accredited Partners
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                Fetching registered facilities from the HaemaLink database…
              </p>
            </div>
          ) : hospitalsError ? (
            <div className="glass-panel" style={{
              padding: '40px 24px',
              textAlign: 'center',
              borderRadius: '20px',
              background: 'rgba(255, 255, 255, 0.9)',
              border: '1px solid rgba(225, 29, 72, 0.25)',
            }}>
              <AlertCircle size={26} color="var(--crimson-primary)" style={{ marginBottom: '12px' }} />
              <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Unable to Load Hospital Directory
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '16px' }}>
                {hospitalsError}
              </p>
              <button
                onClick={() => setHospitalsReloadToken(token => token + 1)}
                className="btn-secondary"
                style={{ padding: '10px 18px' }}
              >
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
            </div>
          ) : hospitals.length === 0 ? (
            <div className="glass-panel" style={{
              padding: '40px 24px',
              textAlign: 'center',
              borderRadius: '20px',
              background: 'rgba(255, 255, 255, 0.9)',
            }}>
              <Building2 size={26} color="var(--crimson-primary)" style={{ marginBottom: '12px' }} />
              <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                No Hospitals Registered Yet
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                Registered facilities will appear here. Submit the form to enroll the first partner.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {hospitals.map((hosp) => (
              <div
                key={hosp.id}
                className="glass-panel"
                style={{
                  padding: '24px',
                  borderRadius: '20px',
                  background: 'rgba(255, 255, 255, 0.9)',
                  border: hosp.isNewlyRegistered ? '2px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--glass-border)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h4 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                        {hosp.name}
                      </h4>
                      {hosp.isNewlyRegistered && (
                        <span style={{
                          fontSize: '0.68rem',
                          padding: '2px 8px',
                          borderRadius: '8px',
                          backgroundColor: '#dcfce7',
                          color: '#15803d',
                          fontWeight: 800,
                        }}>
                          NEW
                        </span>
                      )}
                    </div>
                    <span style={{
                      fontSize: '0.75rem',
                      color: 'var(--crimson-primary)',
                      fontWeight: 700,
                      backgroundColor: 'rgba(197, 22, 54, 0.08)',
                      padding: '2px 8px',
                      borderRadius: '8px',
                      display: 'inline-block',
                      marginTop: '4px',
                    }}>
                      {hosp.regNumber}
                    </span>
                  </div>
                  <span style={{
                    fontSize: '0.75rem',
                    color: '#059669',
                    backgroundColor: '#ecfdf5',
                    padding: '4px 10px',
                    borderRadius: '12px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}>
                    <ShieldCheck size={14} />
                    <span>Blood Bank Verified</span>
                  </span>
                </div>

                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                  {hosp.address}, {hosp.city}
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '8px',
                  fontSize: '0.8rem',
                  padding: '10px 12px',
                  background: '#f8fafc',
                  borderRadius: '12px',
                  color: 'var(--text-secondary)',
                }}>
                  <div>Lead: <strong>{hosp.contactPerson ? hosp.contactPerson.split('(')[0] : 'Dr. In-Charge'}</strong></div>
                  <div>Phone: <strong>{hosp.phone}</strong></div>
                </div>
              </div>
            ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
