import { Heart, ShieldAlert } from 'lucide-react';

export default function Footer({ onNavigate }) {
  return (
    <footer style={{
      backgroundColor: '#0f172a',
      color: '#cbd5e1',
      padding: '70px 24px 30px',
      marginTop: 'auto',
      borderTop: '1px solid rgba(225, 29, 72, 0.2)',
      position: 'relative',
    }}>
      <div style={{
        maxWidth: '1280px',
        margin: '0 auto',
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '40px',
          marginBottom: '50px',
        }}>
          {/* Brand Info */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #e11d48, #c51636)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
              }}>
                <Heart size={20} fill="white" />
              </div>
              <span style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.4rem',
                fontWeight: 800,
                color: '#ffffff',
                letterSpacing: '-0.02em',
              }}>
                Haema<span style={{ color: '#fb7185' }}>Link</span>
              </span>
            </div>
            <p style={{ fontSize: '0.9rem', lineHeight: 1.6, color: '#94a3b8', marginBottom: '20px' }}>
              Next-generation blood donor network connecting volunteer donors, trauma centers, and hospitals 
              with real-time 3D medical intelligence.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10b981', fontSize: '0.8rem', fontWeight: 600 }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} />
              <span>National Blood Grid Online • Standby Active</span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 style={{ color: '#ffffff', fontSize: '1rem', fontWeight: 700, marginBottom: '16px' }}>Platform Navigation</h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.88rem' }}>
              {['home', 'find-donors', 'become-donor', 'request-blood', 'hospitals'].map((id) => (
                <li key={id}>
                  <button
                    onClick={() => onNavigate && onNavigate(id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: 0,
                      fontSize: '0.88rem',
                      textTransform: 'capitalize',
                      transition: 'color 0.2s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = '#fb7185')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
                  >
                    {id.replace('-', ' ')}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Medical Modules */}
          <div>
            <h4 style={{ color: '#ffffff', fontSize: '1rem', fontWeight: 700, marginBottom: '16px' }}>Medical Suite</h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.88rem' }}>
              <li>
                <button
                  onClick={() => onNavigate && onNavigate('compatibility')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '0.88rem',
                    transition: 'color 0.2s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#fb7185')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
                >
                  3D Compatibility Matrix
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate && onNavigate('dashboard')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '0.88rem',
                    transition: 'color 0.2s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#fb7185')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
                >
                  Command Center Dashboard
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate && onNavigate('about')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '0.88rem',
                    transition: 'color 0.2s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#fb7185')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
                >
                  About HaemaLink
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate && onNavigate('contact')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '0.88rem',
                    transition: 'color 0.2s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#fb7185')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
                >
                  24/7 Helpline & Contact
                </button>
              </li>
            </ul>
          </div>

          {/* Medical Trust / Disclaimer Pill */}
          <div>
            <h4 style={{ color: '#ffffff', fontSize: '1rem', fontWeight: 700, marginBottom: '16px' }}>Clinical Disclaimer</h4>
            <div style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '14px',
              padding: '16px',
            }}>
              <div style={{ display: 'flex', gap: '8px', color: '#fb7185', marginBottom: '8px' }}>
                <ShieldAlert size={18} flexShrink={0} />
                <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>Medical Notice</span>
              </div>
              <p style={{ fontSize: '0.75rem', lineHeight: 1.5, color: '#94a3b8' }}>
                HaemaLink operates as an emergency logistics platform. Actual transfusion decisions, antibody screening, 
                and major/minor crossmatches require verified pathological assessment in licensed blood laboratories.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div style={{
          borderTop: '1px solid rgba(255, 255, 255, 0.1)',
          paddingTop: '24px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.82rem',
          color: '#64748b',
        }}>
          <div>
            © 2026 HaemaLink Healthcare Systems. Every Drop Creates a Future. All rights reserved.
          </div>
          <div style={{ display: 'flex', gap: '20px', marginTop: '8px' }}>
            <span>Privacy Protection Compliant</span>
            <span>Zero Unencrypted Data</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
