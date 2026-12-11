import Hero3D from '../components/Hero3D';
import QuickStatsBanner from '../components/QuickStatsBanner';
import FeaturesPreview from '../components/FeaturesPreview';
import { BLOOD_GROUPS, SAMPLE_REQUESTS } from '../data/sampleData';
import { AlertCircle, ArrowRight, Droplet, Heart, Shield } from 'lucide-react';

export default function HomePage({ onNavigate, requests = SAMPLE_REQUESTS }) {
  return (
    <div style={{ width: '100%' }}>
      {/* 3D Cinematic Hero Section */}
      <Hero3D 
        onFindBlood={() => onNavigate('find-donors')}
        onBecomeDonor={() => onNavigate('become-donor')}
      />

      {/* Real-time stats banner */}
      <QuickStatsBanner />

      {/* Live Emergency Transfusion Ticker */}
      <section style={{
        maxWidth: '1280px',
        margin: '0 auto 60px',
        padding: '0 24px',
      }}>
        <div className="glass-panel" style={{
          padding: '24px 30px',
          background: 'linear-gradient(135deg, rgba(255, 241, 242, 0.9) 0%, rgba(255, 255, 255, 0.95) 100%)',
          border: '1px solid rgba(225, 29, 72, 0.2)',
          borderRadius: '24px',
        }}>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '20px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#fee2e2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#b91c1c',
              }}>
                <AlertCircle size={20} className="animate-heartbeat" />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#991b1b', margin: 0 }}>
                  Sample Emergency Blood Broadcasts (Demo Preview)
                </h3>
                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>
                  Illustrative sample requests for preview — not live database broadcasts
                </p>
              </div>
            </div>

            <button
              onClick={() => onNavigate('request-blood')}
              className="btn-primary"
              style={{
                padding: '10px 20px',
                fontSize: '0.85rem',
                backgroundColor: '#dc2626',
              }}
            >
              <Droplet size={15} />
              <span>Broadcast Emergency Request</span>
            </button>
          </div>

          {/* Cards for active requests */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '16px',
          }}>
            {requests.slice(0, 3).map((req) => (
              <div 
                key={req.id}
                style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  padding: '18px',
                  border: req.isNewlyCreated ? '2px solid rgba(220, 38, 38, 0.4)' : '1px solid rgba(225, 29, 72, 0.12)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{
                        fontSize: '1.15rem',
                        fontWeight: 800,
                        color: 'var(--crimson-primary)',
                        fontFamily: 'var(--font-display)',
                      }}>
                        {req.bloodGroup} Needed
                      </span>
                      {req.isNewlyCreated && (
                        <span style={{
                          fontSize: '0.65rem',
                          padding: '1px 6px',
                          borderRadius: '6px',
                          backgroundColor: '#fee2e2',
                          color: '#b91c1c',
                          fontWeight: 800,
                        }}>
                          NEW
                        </span>
                      )}
                    </div>
                    <span style={{
                      fontSize: '0.7rem',
                      padding: '2px 8px',
                      borderRadius: '10px',
                      backgroundColor: req.priority.includes('CRITICAL') ? '#fee2e2' : '#fef3c7',
                      color: req.priority.includes('CRITICAL') ? '#991b1b' : '#92400e',
                      fontWeight: 700,
                    }}>
                      {req.priority.split(' - ')[0]}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    {req.hospitalName}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                    {req.city} • {req.location} • {req.unitsRequired} Units Required
                  </div>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: '10px',
                  borderTop: '1px solid #f1f5f9',
                  fontSize: '0.75rem',
                  color: '#64748b',
                }}>
                  <span>{req.timestamp}</span>
                  <button
                    onClick={() => onNavigate('find-donors')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--crimson-primary)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.78rem',
                    }}
                  >
                    Match Donors <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Platform Pillars */}
      <FeaturesPreview onNavigate={onNavigate} />

      {/* Interactive Blood Groups Quick Strip */}
      <section style={{
        maxWidth: '1280px',
        margin: '0 auto 80px',
        padding: '0 24px',
        textAlign: 'center',
      }}>
        <div className="glass-panel" style={{
          padding: '40px 32px',
          background: 'rgba(255, 255, 255, 0.8)',
        }}>
          <h3 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
            Instant Blood Compatibility Check
          </h3>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '560px', margin: '0 auto 28px', fontSize: '0.95rem' }}>
            Select any blood type to launch our interactive 3D laboratory compatibility simulator.
          </p>

          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '12px',
          }}>
            {BLOOD_GROUPS.map((group) => (
              <button
                key={group}
                onClick={() => onNavigate('compatibility')}
                style={{
                  minWidth: '70px',
                  padding: '14px 20px',
                  borderRadius: '16px',
                  border: '1px solid rgba(197, 22, 54, 0.2)',
                  background: '#ffffff',
                  fontSize: '1.15rem',
                  fontWeight: 800,
                  fontFamily: 'var(--font-display)',
                  color: 'var(--crimson-primary)',
                  cursor: 'pointer',
                  transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
                  boxShadow: 'var(--shadow-sm)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--grad-primary)';
                  e.currentTarget.style.color = '#ffffff';
                  e.currentTarget.style.transform = 'translateY(-4px) scale(1.05)';
                  e.currentTarget.style.boxShadow = 'var(--shadow-crimson-glow)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#ffffff';
                  e.currentTarget.style.color = 'var(--crimson-primary)';
                  e.currentTarget.style.transform = 'translateY(0) scale(1)';
                  e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
                }}
              >
                {group}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Emergency Call-To-Action Banner */}
      <section style={{
        maxWidth: '1280px',
        margin: '0 auto 80px',
        padding: '0 24px',
      }}>
        <div style={{
          background: 'linear-gradient(135deg, #1e1b2e 0%, #2a0b16 50%, #0f172a 100%)',
          borderRadius: '32px',
          padding: '50px 40px',
          color: '#ffffff',
          position: 'relative',
          overflow: 'hidden',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '32px',
          alignItems: 'center',
          boxShadow: '0 25px 50px -15px rgba(0,0,0,0.25)',
        }}>
          {/* Subtle glowing orb */}
          <div style={{
            position: 'absolute',
            top: '-50px',
            right: '-50px',
            width: '300px',
            height: '300px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(225, 29, 72, 0.4) 0%, transparent 70%)',
            pointerEvents: 'none',
          }} />

          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              borderRadius: '20px',
              background: 'rgba(255, 255, 255, 0.1)',
              fontSize: '0.78rem',
              fontWeight: 700,
              color: '#fb7185',
              marginBottom: '16px',
            }}>
              <Shield size={14} />
              <span>National Volunteer Initiative</span>
            </div>
            <h2 style={{ fontSize: 'clamp(1.8rem, 3vw, 2.4rem)', fontWeight: 800, color: '#ffffff', marginBottom: '14px' }}>
              Your One Donation Can Save Up to 3 Lives
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '1rem', lineHeight: 1.6, maxWidth: '480px' }}>
              Join thousands of standby donors receiving real-time emergency notifications when someone in your city requires your blood type.
            </p>
          </div>

          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            alignItems: 'flex-start',
            justifyContent: 'center',
          }}>
            <button
              onClick={() => onNavigate('become-donor')}
              className="btn-primary"
              style={{
                padding: '16px 36px',
                fontSize: '1.05rem',
                width: '100%',
                maxWidth: '340px',
              }}
            >
              <Heart size={20} fill="white" />
              <span>Register as a Donor Today</span>
            </button>
            <button
              onClick={() => onNavigate('hospitals')}
              className="btn-secondary"
              style={{
                padding: '14px 32px',
                fontSize: '0.95rem',
                width: '100%',
                maxWidth: '340px',
                background: 'rgba(255, 255, 255, 0.1)',
                color: '#ffffff',
                borderColor: 'rgba(255, 255, 255, 0.2)',
              }}
            >
              <span>Register as a Hospital / Blood Bank</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
