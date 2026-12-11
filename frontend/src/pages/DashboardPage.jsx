import { useEffect, useState } from 'react';
import { SAMPLE_REQUESTS, BLOOD_GROUPS } from '../data/sampleData';
import { apiService } from '../services/api';
import { 
  Droplet, 
  AlertCircle, 
  MapPin, 
  Radio, 
  Users, 
  Building2, 
  Sparkles, 
  Send, 
  CheckCircle2, 
  Bot,
  ArrowRight,
  RefreshCw,
  Clock,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';

export default function DashboardPage({ onNavigate, requests = SAMPLE_REQUESTS }) {
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [pingedRequestId, setPingedRequestId] = useState(null);
  const [inspectBloodGroup, setInspectBloodGroup] = useState('O-');

  const [stats, setStats] = useState(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(null);
  const [statsReloadToken, setStatsReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadStats = async () => {
      setIsLoadingStats(true);
      setStatsError(null);
      try {
        const response = await apiService.getDashboardStats();
        if (!response || !response.success || !response.data) {
          throw new Error(response?.message || 'Unexpected response from the dashboard statistics service.');
        }
        if (!cancelled) {
          setStats(response.data);
        }
      } catch (err) {
        if (!cancelled) {
          setStats(null);
          setStatsError(err.status
            ? err.message
            : 'Unable to reach the dashboard statistics service. Please verify backend connectivity.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingStats(false);
        }
      }
    };

    loadStats();
    return () => { cancelled = true; };
  }, [statsReloadToken]);

  const statValue = (key) => (
    stats && stats[key] !== undefined && stats[key] !== null ? stats[key] : '—'
  );

  // Simulated blood reserve levels
  const reserveLevels = {
    'O-': { units: 18, status: 'Critical Reserve', color: '#ef4444', pct: 28 },
    'O+': { units: 142, status: 'Optimal', color: '#10b981', pct: 85 },
    'A-': { units: 29, status: 'Moderate', color: '#f59e0b', pct: 45 },
    'A+': { units: 115, status: 'Optimal', color: '#10b981', pct: 80 },
    'B-': { units: 22, status: 'Low', color: '#ef4444', pct: 35 },
    'B+': { units: 98, status: 'Optimal', color: '#10b981', pct: 74 },
    'AB-': { units: 14, status: 'Critical Reserve', color: '#ef4444', pct: 22 },
    'AB+': { units: 64, status: 'Optimal', color: '#10b981', pct: 60 },
  };

  const filteredRequests = requests.filter(req => {
    if (selectedFilter === 'CRITICAL') return req.priority.includes('CRITICAL');
    if (selectedFilter === 'ACTIVE') return req.status.includes('Active') || req.status.includes('Matching');
    if (selectedFilter === 'FULFILLED') return req.status.includes('Fulfilled');
    return true;
  });

  const handleSimulatePing = (id) => {
    setPingedRequestId(id);
    setTimeout(() => {
      setPingedRequestId(null);
    }, 4000);
  };

  return (
    <div style={{ maxWidth: '1360px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Top Command Center Bar */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '20px',
        marginBottom: '28px',
      }}>
        <div>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '4px 14px',
            borderRadius: '20px',
            backgroundColor: '#fee2e2',
            color: '#b91c1c',
            fontSize: '0.78rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            marginBottom: '8px',
          }}>
            <Radio size={14} className="animate-heartbeat" />
            <span>National Telemetry Command Center</span>
          </div>
          <h1 style={{ fontSize: '2.4rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Transfusion Logistics HUD
          </h1>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          <button
            onClick={() => onNavigate('ai-assistant')}
            className="btn-secondary"
            style={{ padding: '12px 20px', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <Bot size={16} color="var(--crimson-primary)" />
            <span>HaemaLink AI Assistant</span>
          </button>

          <button
            onClick={() => onNavigate('request-blood')}
            className="btn-primary"
            style={{ padding: '12px 24px', fontSize: '0.88rem', backgroundColor: '#dc2626' }}
          >
            <AlertCircle size={16} />
            <span>New Emergency Alert</span>
          </button>
        </div>
      </div>

      {/* Live Data Notice */}
      <div style={{
        background: 'rgba(255, 241, 242, 0.85)',
        border: '1px solid rgba(225, 29, 72, 0.2)',
        borderRadius: '18px',
        padding: '14px 20px',
        marginBottom: '24px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        fontSize: '0.82rem',
        color: '#7f1d1d',
      }}>
        <AlertCircle size={18} style={{ flexShrink: 0 }} color="var(--crimson-primary)" />
        <span>
          <strong>Live Registry Metrics:</strong> Donor, blood request, hospital, pending, fulfilled, and medical-verification counters are fetched directly from the HaemaLink MySQL database. 
          Blood reserve gauges, the emergency triage stream, and the proximity mesh remain simulated clinical projections.
        </span>
      </div>

      {/* Live statistics sync / error state */}
      {(isLoadingStats || statsError) && (
        <div
          role={statsError ? 'alert' : 'status'}
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '12px 18px',
            borderRadius: '14px',
            marginBottom: '24px',
            background: statsError ? '#fef2f2' : '#f8fafc',
            border: statsError ? '1px solid #fecaca' : '1px solid #e2e8f0',
            color: statsError ? '#b91c1c' : 'var(--text-secondary)',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          {statsError
            ? <AlertCircle size={18} style={{ flexShrink: 0 }} />
            : <RefreshCw size={18} className="animate-spin" style={{ flexShrink: 0 }} />}
          <span style={{ flex: 1, minWidth: '220px' }}>
            {statsError || 'Syncing live donor, request, and hospital counts from MySQL…'}
          </span>
          {statsError && (
            <button
              onClick={() => setStatsReloadToken(token => token + 1)}
              className="btn-secondary"
              style={{ padding: '8px 14px', fontSize: '0.8rem' }}
            >
              <RefreshCw size={14} />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* 4 Core Primary Metric Counters */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        marginBottom: '36px',
      }}>
        {/* Total Donors */}
        <div 
          onClick={() => onNavigate('find-donors')}
          className="glass-panel" 
          style={{ padding: '24px', borderRadius: '24px', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Total Registered Donors
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'rgba(197, 22, 54, 0.08)',
              color: 'var(--crimson-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Users size={20} />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {statValue('totalDonors')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Registered</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>● Live donor registry</span>
            <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
          </div>
        </div>

        {/* Total Blood Requests */}
        <div 
          onClick={() => onNavigate('request-blood')}
          className="glass-panel" 
          style={{ padding: '24px', borderRadius: '24px', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Total Blood Requests
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.1)',
              color: '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Droplet size={20} />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {statValue('totalBloodRequests')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Logged</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--crimson-primary)', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>Live request registry</span>
            <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
          </div>
        </div>

        {/* Total Partner Hospitals */}
        <div 
          onClick={() => onNavigate('hospitals')}
          className="glass-panel" 
          style={{ padding: '24px', borderRadius: '24px', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Partner Hospitals
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'rgba(2, 132, 199, 0.1)',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Building2 size={20} />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {statValue('totalHospitals')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Active</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#0284c7', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>Accredited Blood Banks</span>
            <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
          </div>
        </div>

        {/* Critical Emergency Requests */}
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '24px', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: '#b91c1c', fontWeight: 700, textTransform: 'uppercase' }}>
              STAT Critical Cases
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: '#fee2e2',
              color: '#b91c1c',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <AlertCircle size={20} className="animate-heartbeat" />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: '#b91c1c', lineHeight: 1.1 }}>
            {statValue('criticalBloodRequests')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#991b1b' }}>Urgent</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#dc2626', fontWeight: 700, marginTop: '8px' }}>
            Priority Transfusion Triage
          </div>
        </div>
      </div>

      {/* Request Fulfillment Pipeline */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        marginBottom: '36px',
      }}>
        {/* Pending Requests */}
        <div
          onClick={() => onNavigate('request-blood')}
          className="glass-panel"
          style={{ padding: '24px', borderRadius: '24px', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: '#92400e', fontWeight: 700, textTransform: 'uppercase' }}>
              Pending Blood Requests
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: '#fef3c7',
              color: '#b45309',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Clock size={20} />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {statValue('pendingBloodRequests')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Awaiting</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#b45309', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>Awaiting donor matching &amp; dispatch</span>
            <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
          </div>
        </div>

        {/* Fulfilled Requests */}
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '24px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: '#047857', fontWeight: 700, textTransform: 'uppercase' }}>
              Fulfilled Blood Requests
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: '#ecfdf5',
              color: '#047857',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <CheckCircle2 size={20} />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {statValue('fulfilledBloodRequests')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Completed</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#047857', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>Successfully fulfilled transfusions</span>
          </div>
        </div>
      </div>

      {/* Donor Medical Readiness */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        marginBottom: '36px',
      }}>
        {/* Eligible Donors */}
        <div
          onClick={() => onNavigate('find-donors')}
          className="glass-panel"
          style={{ padding: '24px', borderRadius: '24px', cursor: 'pointer', border: '1px solid rgba(16, 185, 129, 0.3)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: '#047857', fontWeight: 700, textTransform: 'uppercase' }}>
              Eligible Donors
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: '#ecfdf5',
              color: '#047857',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <ShieldCheck size={20} />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {statValue('eligibleDonors')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Contactable</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#047857', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>Doctor-approved &amp; Available Now</span>
            <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
          </div>
        </div>

        {/* Pending Verification */}
        <div
          onClick={() => onNavigate('doctor-console')}
          className="glass-panel"
          style={{ padding: '24px', borderRadius: '24px', cursor: 'pointer', border: '1px solid rgba(245, 158, 11, 0.3)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.82rem', color: '#b45309', fontWeight: 700, textTransform: 'uppercase' }}>
              Pending Medical Verification
            </span>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: '#fffbeb',
              color: '#b45309',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <ShieldAlert size={20} />
            </div>
          </div>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-primary)', lineHeight: 1.1 }}>
            {statValue('pendingVerificationDonors')} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Awaiting Review</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#b45309', fontWeight: 600, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>Not contactable until a doctor approves</span>
            <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
          </div>
        </div>
      </div>

      {/* Main Grid: Blood Reserves & Live Emergency Monitoring */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        gap: '30px',
        marginBottom: '40px',
      }}>
        {/* Blood Inventory Gauges with Click-to-Inspect */}
        <div className="glass-panel" style={{ padding: '28px', borderRadius: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Metropolitan Blood Bank Reserves
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
                Click any blood type to inspect clinical status
              </p>
            </div>
            <button
              onClick={() => onNavigate('compatibility')}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--crimson-primary)',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Sparkles size={14} />
              <span>Full Matrix ➔</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' }}>
            {BLOOD_GROUPS.map((bg) => {
              const info = reserveLevels[bg];
              const isSelected = inspectBloodGroup === bg;
              return (
                <div 
                  key={bg} 
                  onClick={() => setInspectBloodGroup(bg)}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '14px',
                    padding: '8px 12px',
                    borderRadius: '14px',
                    background: isSelected ? 'rgba(197, 22, 54, 0.05)' : 'transparent',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{
                    width: '42px',
                    height: '38px',
                    borderRadius: '10px',
                    background: isSelected ? 'var(--grad-primary)' : 'rgba(197, 22, 54, 0.08)',
                    color: isSelected ? '#ffffff' : 'var(--crimson-primary)',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 800,
                    fontSize: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    {bg}
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{info.units} Units Available</span>
                      <span style={{ color: info.color, fontWeight: 700 }}>{info.status}</span>
                    </div>
                    {/* Progress Track */}
                    <div style={{ height: '8px', borderRadius: '4px', background: '#f1f5f9', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        width: `${info.pct}%`,
                        backgroundColor: info.color,
                        borderRadius: '4px',
                        transition: 'width 0.8s ease',
                      }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Inspection Insight Box */}
          <div style={{
            background: '#f8fafc',
            borderRadius: '16px',
            padding: '14px 18px',
            border: '1px solid #e2e8f0',
            fontSize: '0.82rem',
            color: 'var(--text-secondary)',
          }}>
            <strong>Inspection for {inspectBloodGroup}:</strong> {reserveLevels[inspectBloodGroup].units} units available across metro banks. 
            Status is <strong>{reserveLevels[inspectBloodGroup].status}</strong>.
          </div>
        </div>

        {/* Live Emergency Monitoring Portal */}
        <div className="glass-panel" style={{ padding: '28px', borderRadius: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Emergency Request Monitoring
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
                Simulated sample triage stream (illustrative demo data)
              </p>
            </div>
            <div className="live-pulse-dot" />
          </div>

          {/* Filter Pills for Requests */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', overflowX: 'auto' }}>
            {[
              { id: 'ALL', label: 'All Requests' },
              { id: 'CRITICAL', label: 'STAT Critical' },
              { id: 'ACTIVE', label: 'Active Matching' },
              { id: 'FULFILLED', label: 'Fulfilled' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setSelectedFilter(tab.id)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '12px',
                  border: selectedFilter === tab.id ? '1px solid var(--crimson-primary)' : '1px solid #e2e8f0',
                  background: selectedFilter === tab.id ? 'rgba(197, 22, 54, 0.08)' : '#ffffff',
                  color: selectedFilter === tab.id ? 'var(--crimson-primary)' : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Request Stream */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '480px', overflowY: 'auto' }}>
            {filteredRequests.map((req) => {
              const isPinged = pingedRequestId === req.id;
              return (
                <div
                  key={req.id}
                  style={{
                    background: '#ffffff',
                    border: req.isNewlyCreated ? '2px solid rgba(220, 38, 38, 0.4)' : '1px solid #f1f5f9',
                    borderRadius: '18px',
                    padding: '16px',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '8px',
                        backgroundColor: req.priority.includes('CRITICAL') ? '#fee2e2' : '#fef3c7',
                        color: req.priority.includes('CRITICAL') ? '#991b1b' : '#92400e',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                      }}>
                        {req.bloodGroup} • {req.unitsRequired} Units
                      </span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {req.hospitalName}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{req.timestamp}</span>
                  </div>

                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                    {req.notes}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', paddingTop: '8px', borderTop: '1px solid #f8fafc' }}>
                    <span style={{ color: '#10b981', fontWeight: 700 }}>
                      Status: {req.status}
                    </span>
                    
                    {isPinged ? (
                      <span style={{ color: '#047857', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle2 size={13} />
                        <span>UI Preview Ping Triggered (Simulation Only)</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => handleSimulatePing(req.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--crimson-primary)',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.76rem',
                        }}
                      >
                        <Send size={12} />
                        <span>Preview Simulated Ping (Demo)</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Geolocation Map Placeholder Mesh */}
      <div className="glass-panel" style={{
        padding: '36px',
        borderRadius: '28px',
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(255, 245, 247, 0.9) 100%)',
        textAlign: 'center',
      }}>
        <div style={{
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          backgroundColor: 'rgba(197, 22, 54, 0.1)',
          color: 'var(--crimson-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px',
        }}>
          <MapPin size={28} />
        </div>
        <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
          Interactive National Donor Proximity Mesh
        </h3>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '580px', margin: '0 auto 24px', fontSize: '0.92rem' }}>
          Simulated geographic distribution across 8 metropolitan nodes for UI demonstration (GPS telemetry is not connected).
        </p>
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          justifyContent: 'center',
        }}>
          {['Mumbai (412 Donors)', 'Delhi (380 Donors)', 'Bengaluru (310 Donors)', 'Hyderabad (190 Donors)', 'Pune (160 Donors)', 'Chennai (140 Donors)'].map((cityNode) => (
            <span
              key={cityNode}
              style={{
                padding: '8px 16px',
                borderRadius: '20px',
                background: '#ffffff',
                border: '1px solid rgba(197, 22, 54, 0.15)',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              📍 {cityNode}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
