import { useState } from 'react';
import { BLOOD_GROUPS } from '../data/sampleData';
import { AlertTriangle, Droplet, ArrowRight, AlertCircle, Building2, User, Phone, Calendar, MapPin, ShieldAlert, Loader2, CheckCircle2 } from 'lucide-react';
import { apiService } from '../services/api';

export default function BloodRequestPage({ onNavigate, onAddRequest }) {
  const [formData, setFormData] = useState({
    patientName: '',
    bloodGroup: 'O-',
    unitsRequired: 2,
    hospitalName: '',
    city: 'Mumbai',
    location: '',
    contactNumber: '',
    requiredDate: new Date().toISOString().split('T')[0],
    priority: 'CRITICAL - STAT (Immediate)',
    notes: '',
  });

  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const validateField = (name, value) => {
    switch (name) {
      case 'patientName':
        if (!value.trim()) return 'Patient identifier or case code is required';
        if (value.trim().length < 2) return 'Must be at least 2 characters';
        return '';
      case 'hospitalName':
        if (!value.trim()) return 'Hospital or medical center name is required';
        return '';
      case 'location':
        if (!value.trim()) return 'Hospital branch, ward, or locality is required';
        return '';
      case 'contactNumber':
        if (!value.trim()) return 'Attending doctor or coordinator contact number is required';
        if (!/^\+?[0-9\s-]{10,14}$/.test(value.replace(/\s+/g, ''))) return 'Enter a valid 10-digit telephone number';
        return '';
      case 'requiredDate':
        if (!value) return 'Required by date is mandatory for triage scheduling';
        return '';
      case 'unitsRequired': {
        const n = parseInt(value, 10);
        if (!value || isNaN(n) || n < 1 || n > 20) return 'Units must be between 1 and 20';
        return '';
      }
      default:
        return '';
    }
  };

  const handleBlur = (field) => {
    setTouched(prev => ({ ...prev, [field]: true }));
    const err = validateField(field, formData[field]);
    setErrors(prev => ({ ...prev, [field]: err }));
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (touched[field]) {
      const err = validateField(field, value);
      setErrors(prev => ({ ...prev, [field]: err }));
    }
  };

  const validateAll = () => {
    const fields = ['patientName', 'hospitalName', 'location', 'contactNumber', 'requiredDate', 'unitsRequired'];
    const newErrors = {};
    const newTouched = {};
    fields.forEach(f => {
      newTouched[f] = true;
      const err = validateField(f, formData[f]);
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
        const response = await apiService.createBloodRequest(formData);
        if (!response || !response.success || !response.data) {
          throw new Error(response?.message || 'Request failed to receive backend confirmation.');
        }

        const savedRecord = response.data;
        const confirmedTicketId = savedRecord.ticketId || `REQ-${savedRecord.id}`;

        const newRequestItem = {
          id: confirmedTicketId,
          dbId: savedRecord.id,
          patientCode: savedRecord.patientName.startsWith('Patient') ? savedRecord.patientName : `Patient (${savedRecord.patientName})`,
          bloodGroup: savedRecord.bloodGroup,
          unitsRequired: savedRecord.unitsRequired,
          hospitalName: savedRecord.hospitalName,
          city: savedRecord.city,
          location: savedRecord.location,
          contactNumber: savedRecord.contactNumber.slice(0, 6) + 'XXXX',
          requiredDate: savedRecord.requiredDate,
          priority: savedRecord.priority,
          notes: savedRecord.notes || 'Emergency transfusion request logged via hospital triage.',
          status: savedRecord.status || 'Active Matching',
          timestamp: 'Just now',
          isNewlyCreated: true,
        };

        if (onAddRequest) {
          onAddRequest(newRequestItem);
        }

        setSubmittedTicket({ ...formData, id: confirmedTicketId });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        console.error('Blood request submission failed:', err);
        setApiError(err.message || 'Failed to submit the request. Please verify backend connectivity and try again.');
        if (err.fieldErrors) {
          setErrors(prev => ({ ...prev, ...err.fieldErrors }));
        }
      } finally {
        setIsLoading(false);
      }
    }
  };

  const isCritical = formData.priority.includes('CRITICAL');

  if (submittedTicket) {
    return (
      <div style={{ maxWidth: '720px', margin: '60px auto 100px', padding: '0 24px' }}>
        <div className="glass-panel" style={{
          padding: '48px 36px',
          textAlign: 'center',
          borderRadius: '32px',
          background: 'rgba(255, 255, 255, 0.96)',
          boxShadow: 'var(--shadow-lg)',
          border: '2px solid rgba(239, 68, 68, 0.3)',
        }}>
          <div style={{
            width: '80px',
            height: '80px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #ef4444, #b91c1c)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            margin: '0 auto 24px',
            boxShadow: '0 10px 25px rgba(239, 68, 68, 0.4)',
          }}>
            <Droplet size={44} fill="currentColor" className="animate-heartbeat" />
          </div>

          <div style={{
            display: 'inline-block',
            padding: '4px 14px',
            borderRadius: '20px',
            backgroundColor: '#fee2e2',
            color: '#991b1b',
            fontWeight: 800,
            fontSize: '0.8rem',
            marginBottom: '14px',
          }}>
            DATABASE CONFIRMED: REQUEST SAVED & GRID BROADCAST ACTIVE
          </div>

          <h2 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Emergency Request Broadcasted!
          </h2>

          <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.6, marginBottom: '24px' }}>
            Dispatch Reference Ticket: <strong style={{ color: 'var(--crimson-primary)' }}>#{submittedTicket.id}</strong>. 
            Simulated emergency broadcast dispatched to standby <strong style={{ color: 'var(--crimson-primary)' }}>{submittedTicket.bloodGroup}</strong> donors 
            and accredited blood banks in <strong>{submittedTicket.city}</strong>.
          </p>

          {/* Detailed Request Summary Box */}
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
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>{submittedTicket.hospitalName}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Ticket #{submittedTicket.id} • {submittedTicket.city}</div>
              </div>
              <span style={{
                padding: '4px 12px',
                borderRadius: '12px',
                backgroundColor: isCritical ? '#fee2e2' : '#fef3c7',
                color: isCritical ? '#991b1b' : '#92400e',
                fontWeight: 800,
                fontSize: '0.75rem',
              }}>
                {submittedTicket.priority.split(' ')[0]}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <div>• <strong>Patient:</strong> {submittedTicket.patientName}</div>
              <div>• <strong>Required Blood:</strong> <span style={{ color: 'var(--crimson-primary)', fontWeight: 800 }}>{submittedTicket.bloodGroup}</span> ({submittedTicket.unitsRequired} Units)</div>
              <div>• <strong>Location:</strong> {submittedTicket.location}</div>
              <div>• <strong>Needed By:</strong> {submittedTicket.requiredDate}</div>
              <div>• <strong>Attendant Contact:</strong> {submittedTicket.contactNumber}</div>
              <div>• <strong>Grid Status:</strong> <span style={{ color: '#047857', fontWeight: 700 }}>Active Donor Matching</span></div>
            </div>

            {submittedTicket.notes && (
              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #f1f5f9', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                <strong>Clinical Notes:</strong> {submittedTicket.notes}
              </div>
            )}
          </div>

          <div style={{
            background: 'rgba(16, 185, 129, 0.06)',
            border: '1px solid rgba(16, 185, 129, 0.2)',
            borderRadius: '16px',
            padding: '14px 18px',
            marginBottom: '32px',
            fontSize: '0.82rem',
            color: '#065f46',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            textAlign: 'left',
          }}>
            <CheckCircle2 size={18} flexShrink={0} color="#059669" />
            <span>
              <strong>Verified Live Record:</strong> This request has been persisted in the <code>haemalink</code> database and broadcast to the donor matching grid.
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', justifyContent: 'center' }}>
            <button
              onClick={() => onNavigate('home')}
              className="btn-primary"
              style={{ padding: '14px 28px' }}
            >
              <span>View on Homepage Live Ticker</span>
            </button>
            <button
              onClick={() => onNavigate('find-donors')}
              className="btn-secondary"
              style={{ padding: '14px 28px' }}
            >
              <span>Search Matched Donors</span>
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
          background: 'rgba(239, 68, 68, 0.1)',
          color: '#dc2626',
          fontSize: '0.8rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          marginBottom: '12px',
        }}>
          <AlertTriangle size={15} />
          <span>STAT Clinical Request Portal</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Request Emergency Blood
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '580px', margin: '0 auto', fontSize: '1rem' }}>
          Broadcast an urgent transfusion request to licensed blood banks and volunteer donors within proximity.
        </p>
      </div>

      <div className="glass-panel" style={{
        padding: '40px 36px',
        background: 'rgba(255, 255, 255, 0.94)',
        borderRadius: '32px',
        border: isCritical ? '2px solid rgba(239, 68, 68, 0.4)' : '1px solid var(--glass-border)',
        boxShadow: isCritical ? '0 10px 30px rgba(239, 68, 68, 0.12)' : 'var(--shadow-md)',
      }}>
        {/* API Error Banner */}
        {apiError && (
          <div style={{
            background: '#fef2f2',
            border: '1px solid #f87171',
            borderRadius: '16px',
            padding: '16px 20px',
            marginBottom: '20px',
            color: '#991b1b',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
            fontSize: '0.9rem',
            lineHeight: 1.5,
          }}>
            <AlertCircle size={20} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <strong style={{ display: 'block', fontWeight: 700, marginBottom: '2px' }}>Request Submission Error</strong>
              <span>{apiError}</span>
            </div>
            <button
              type="button"
              onClick={() => setApiError(null)}
              style={{ background: 'transparent', border: 'none', color: '#991b1b', cursor: 'pointer', fontWeight: 700, fontSize: '0.85rem' }}
            >
              Dismiss
            </button>
          </div>
        )}
        {/* Dynamic Priority Selector Banner */}
        <div style={{
          background: isCritical ? 'linear-gradient(135deg, #fee2e2 0%, #fef2f2 100%)' : '#f8fafc',
          padding: '18px 20px',
          borderRadius: '20px',
          border: `1px solid ${isCritical ? '#fca5a5' : '#e2e8f0'}`,
          marginBottom: '26px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              backgroundColor: isCritical ? '#dc2626' : '#f59e0b',
            }} className="animate-heartbeat" />
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 800, color: isCritical ? '#991b1b' : 'var(--text-primary)' }}>
                Triage Emergency Level
              </div>
              <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                {isCritical 
                  ? 'STAT priority triggers urgent immediate notification to nearby matching donors' 
                  : 'Scheduled elective surgical or sub-acute hospital requisition'}
              </div>
            </div>
          </div>

          <select
            value={formData.priority}
            onChange={(e) => handleChange('priority', e.target.value)}
            style={{
              padding: '10px 16px',
              borderRadius: '12px',
              border: `1px solid ${isCritical ? '#dc2626' : '#cbd5e1'}`,
              background: '#ffffff',
              color: isCritical ? '#991b1b' : 'var(--text-primary)',
              fontWeight: 800,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            <option value="CRITICAL - STAT (Immediate)">CRITICAL - STAT (Within 2 Hours)</option>
            <option value="HIGH - Urgent (Within 12h)">HIGH - Urgent (Within 12 Hours)</option>
            <option value="MEDIUM - Scheduled Surgery">MEDIUM - Scheduled Surgery</option>
          </select>
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          
          {/* Row 1: Patient Name & Units */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <User size={15} color="var(--crimson-primary)" />
                <span>Patient / Case Identifier *</span>
              </label>
              <input
                type="text"
                placeholder="e.g. S. Mehta or Case #ICU-9"
                value={formData.patientName}
                onChange={(e) => handleChange('patientName', e.target.value)}
                onBlur={() => handleBlur('patientName')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.patientName && touched.patientName ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.patientName && touched.patientName ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
              />
              {errors.patientName && touched.patientName && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.patientName}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <Droplet size={15} color="var(--crimson-primary)" />
                <span>Units Required (Pints / PRBC) *</span>
              </label>
              <input
                type="number"
                min="1"
                max="20"
                value={formData.unitsRequired}
                onChange={(e) => handleChange('unitsRequired', e.target.value)}
                onBlur={() => handleBlur('unitsRequired')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.unitsRequired && touched.unitsRequired ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.unitsRequired && touched.unitsRequired ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                }}
              />
              {errors.unitsRequired && touched.unitsRequired && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.unitsRequired}</span>
                </div>
              )}
            </div>
          </div>

          {/* Blood Group Select Pills */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Required Blood Group *
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
              {BLOOD_GROUPS.map((bg) => (
                <button
                  type="button"
                  key={bg}
                  onClick={() => handleChange('bloodGroup', bg)}
                  style={{
                    padding: '12px 8px',
                    borderRadius: '12px',
                    border: formData.bloodGroup === bg ? '2px solid #dc2626' : '1px solid #e2e8f0',
                    background: formData.bloodGroup === bg ? 'rgba(239, 68, 68, 0.1)' : '#ffffff',
                    color: formData.bloodGroup === bg ? '#dc2626' : 'var(--text-primary)',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontSize: '1.1rem',
                    fontFamily: 'var(--font-display)',
                    transition: 'all 0.15s ease',
                    boxShadow: formData.bloodGroup === bg ? '0 2px 8px rgba(220, 38, 38, 0.25)' : 'none',
                  }}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: Hospital Name & Location */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <Building2 size={15} color="var(--crimson-primary)" />
                <span>Hospital / Medical Center Name *</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Apollo Super Specialty Hospital"
                value={formData.hospitalName}
                onChange={(e) => handleChange('hospitalName', e.target.value)}
                onBlur={() => handleBlur('hospitalName')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.hospitalName && touched.hospitalName ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.hospitalName && touched.hospitalName ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                }}
              />
              {errors.hospitalName && touched.hospitalName && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.hospitalName}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <MapPin size={15} color="var(--crimson-primary)" />
                <span>Hospital Ward / Area Landmark *</span>
              </label>
              <input
                type="text"
                placeholder="e.g. 4th Floor ICU, Navi Mumbai"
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

          {/* Row 3: City, Contact, Date */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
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
                <Phone size={15} color="var(--crimson-primary)" />
                <span>Doctor / Attendant Phone *</span>
              </label>
              <input
                type="tel"
                placeholder="+91 98200 XXXXX"
                value={formData.contactNumber}
                onChange={(e) => handleChange('contactNumber', e.target.value)}
                onBlur={() => handleBlur('contactNumber')}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.contactNumber && touched.contactNumber ? '#ef4444' : 'var(--glass-border)'}`,
                  background: errors.contactNumber && touched.contactNumber ? '#fef2f2' : '#ffffff',
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                }}
              />
              {errors.contactNumber && touched.contactNumber && (
                <div style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertCircle size={13} />
                  <span>{errors.contactNumber}</span>
                </div>
              )}
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                <Calendar size={15} color="var(--crimson-primary)" />
                <span>Required By Date *</span>
              </label>
              <input
                type="date"
                value={formData.requiredDate}
                onChange={(e) => handleChange('requiredDate', e.target.value)}
                onBlur={() => handleBlur('requiredDate')}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  border: `1px solid ${errors.requiredDate && touched.requiredDate ? '#ef4444' : 'var(--glass-border)'}`,
                  fontSize: '0.95rem',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
              Clinical Notes & Transfusion Urgency
            </label>
            <textarea
              rows="3"
              placeholder="e.g. Polytrauma emergency surgery scheduled at 4 PM. Urgent need for uncrossed compatible units."
              value={formData.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: '12px',
                border: '1px solid var(--glass-border)',
                fontSize: '0.95rem',
                fontFamily: 'inherit',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Medical Notice */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#dc2626' }}>
            <ShieldAlert size={16} flexShrink={0} />
            <span>Clinical verification: Transfusion requisitions are audited against standard hospital hematology crossmatch protocols.</span>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary"
            style={{
              padding: '16px 32px',
              fontSize: '1.05rem',
              width: '100%',
              backgroundColor: '#dc2626',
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
                <span>Submitting to HaemaLink Grid...</span>
              </>
            ) : (
              <>
                <Droplet size={18} fill="currentColor" />
                <span>Broadcast Emergency Request to Grid</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
