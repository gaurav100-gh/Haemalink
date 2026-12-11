import { ArrowRight, Search, HeartHandshake, ShieldCheck, Zap, Droplet } from 'lucide-react';
import HeartCanvas from './HeartCanvas';

export default function Hero3D({ onFindBlood, onBecomeDonor }) {
  return (
    <section style={{
      position: 'relative',
      minHeight: 'calc(100vh - 75px)',
      display: 'flex',
      alignItems: 'center',
      padding: '40px 24px 60px',
      overflow: 'hidden',
    }}>
      {/* Background Ambience & Medical Grid */}
      <div className="medical-grid-bg" />
      <div style={{
        position: 'absolute',
        top: '15%',
        right: '10%',
        width: '550px',
        height: '550px',
        background: 'radial-gradient(circle, rgba(225, 29, 72, 0.08) 0%, rgba(244, 63, 94, 0) 70%)',
        filter: 'blur(50px)',
        pointerEvents: 'none',
      }} />

      <div style={{
        maxWidth: '1280px',
        margin: '0 auto',
        width: '100%',
        position: 'relative',
        zIndex: 1,
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr',
          gap: '40px',
          alignItems: 'center',
        }} className="hero-grid">
          
          {/* Left Hero Content */}
          <div style={{ textAlign: 'left' }}>
            
            {/* Mission Pill Badge */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 16px',
              background: 'rgba(255, 241, 242, 0.85)',
              border: '1px solid rgba(225, 29, 72, 0.2)',
              borderRadius: '30px',
              marginBottom: '24px',
              boxShadow: '0 2px 10px rgba(225, 29, 72, 0.06)',
            }}>
              <span style={{
                display: 'inline-block',
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: 'var(--crimson-primary)',
              }} className="animate-heartbeat" />
              <span style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--crimson-primary)',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}>
                HaemaLink Healthcare Grid
              </span>
              <span style={{
                fontSize: '0.75rem',
                background: '#ffffff',
                padding: '2px 8px',
                borderRadius: '10px',
                color: '#64748b',
                fontWeight: 600,
              }}>
                v2.0 3D
              </span>
            </div>

            {/* Master Headline */}
            <h1 style={{
              fontSize: 'clamp(2.4rem, 5vw, 4.2rem)',
              lineHeight: 1.08,
              fontWeight: 800,
              color: 'var(--text-primary)',
              marginBottom: '22px',
              letterSpacing: '-0.03em',
            }}>
              Every Drop <br />
              <span style={{
                background: 'linear-gradient(135deg, #e11d48 0%, #c51636 60%, #881337 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                position: 'relative',
                display: 'inline-block',
              }}>
                Creates a Future.
              </span>
            </h1>

            {/* Subtitle */}
            <p style={{
              fontSize: 'clamp(1.05rem, 1.8vw, 1.22rem)',
              lineHeight: 1.6,
              color: 'var(--text-secondary)',
              maxWidth: '560px',
              marginBottom: '36px',
            }}>
              HaemaLink is a next-generation blood donor coordination and emergency transfusion grid. 
              We bridge volunteer donors, intensive care units, and registered blood centers through real-time 
              biological compatibility and rapid emergency logistics.
            </p>

            {/* Two Primary Interactive Action Buttons */}
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '16px',
              marginBottom: '40px',
            }}>
              <button 
                onClick={onFindBlood}
                className="btn-primary"
                style={{
                  padding: '16px 32px',
                  fontSize: '1.02rem',
                }}
              >
                <Search size={18} />
                <span>Find Blood</span>
                <ArrowRight size={16} />
              </button>

              <button 
                onClick={onBecomeDonor}
                className="btn-secondary"
                style={{
                  padding: '16px 32px',
                  fontSize: '1.02rem',
                }}
              >
                <HeartHandshake size={18} color="var(--crimson-primary)" />
                <span>Become a Donor</span>
              </button>
            </div>

            {/* Interactive Feature Pills */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '14px',
              maxWidth: '540px',
            }}>
              <div className="glass-panel" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'rgba(225, 29, 72, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--crimson-primary)',
                }}>
                  <Zap size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>&lt; 3 Min Match</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Emergency Dispatch</div>
                </div>
              </div>

              <div className="glass-panel" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#10b981',
                }}>
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>100% Verified</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Privacy-Safe Profiles</div>
                </div>
              </div>
            </div>

          </div>

          {/* Right Hero: Cinematic 3D Heart Visual Centrepiece */}
          <div style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
          }}>
            {/* Glowing Backdrop Ring */}
            <div style={{
              position: 'absolute',
              width: '380px',
              height: '380px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(225, 29, 72, 0.15) 0%, rgba(225, 29, 72, 0.02) 65%, transparent 75%)',
              filter: 'blur(30px)',
              pointerEvents: 'none',
            }} />

            {/* 3D Heart Canvas Component */}
            <div style={{
              width: '100%',
              maxWidth: '560px',
              background: 'radial-gradient(circle at center, rgba(255, 255, 255, 0.7) 0%, rgba(255, 245, 247, 0.3) 100%)',
              borderRadius: '32px',
              border: '1px solid rgba(225, 29, 72, 0.12)',
              boxShadow: '0 25px 60px -15px rgba(197, 22, 54, 0.15), 0 0 1px 1px rgba(255, 255, 255, 0.8) inset',
              overflow: 'hidden',
              position: 'relative',
            }}>
              <HeartCanvas />
            </div>

            {/* Floating Live Telemetry Chip: Top Right */}
            <div className="glass-panel" style={{
              position: 'absolute',
              top: '10px',
              right: '-10px',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              borderRadius: '16px',
              boxShadow: 'var(--shadow-md)',
              animation: 'softFloat 5s ease-in-out infinite',
              zIndex: 12,
            }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #e11d48, #c51636)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
              }}>
                <Droplet size={18} fill="currentColor" />
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>Active Reserves</div>
                <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>O- Universal Ready</div>
              </div>
            </div>

            {/* Floating Live Telemetry Chip: Bottom Left */}
            <div className="glass-panel" style={{
              position: 'absolute',
              bottom: '15px',
              left: '-10px',
              padding: '12px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              borderRadius: '16px',
              boxShadow: 'var(--shadow-md)',
              animation: 'softFloat 6s ease-in-out infinite reverse',
              zIndex: 12,
            }}>
              <div style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                backgroundColor: '#10b981',
                boxShadow: '0 0 10px #10b981',
              }} />
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>Donor Network</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>1,480+ Standby Volunteers</div>
              </div>
            </div>

          </div>

        </div>
      </div>

      <style>{`
        @media (min-width: 960px) {
          .hero-grid {
            grid-template-columns: 1.15fr 0.95fr !important;
          }
        }
      `}</style>
    </section>
  );
}
