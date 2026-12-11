import { Heart, Target, Eye } from 'lucide-react';

export default function AboutPage() {
  return (
    <div style={{ maxWidth: '1280px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Hero Header */}
      <div style={{ textAlign: 'center', marginBottom: '60px' }}>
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
          marginBottom: '14px',
        }}>
          <Heart size={14} fill="currentColor" />
          <span>Our Healthcare Mission</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2.2rem, 4vw, 3.2rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '16px' }}>
          About HaemaLink
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '680px', margin: '0 auto', fontSize: '1.1rem', lineHeight: 1.6 }}>
          We are building the future of emergency blood coordination, uniting volunteer donors, hospitals, 
          and surgical teams with zero-latency communication and 3D medical intelligence.
        </p>
      </div>

      {/* Mission & Vision Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '28px',
        marginBottom: '60px',
      }}>
        <div className="glass-panel" style={{ padding: '36px', borderRadius: '28px' }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #e11d48, #c51636)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '20px',
          }}>
            <Target size={26} />
          </div>
          <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
            Our Mission
          </h3>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6, fontSize: '0.98rem' }}>
            To eradicate preventable fatalities caused by acute blood shortages, maternal hemorrhages, and trauma delays. 
            By replacing antiquated phone chains with digital geolocation and instant antigen matching, we guarantee blood reaches patients in under 60 minutes.
          </p>
        </div>

        <div className="glass-panel" style={{ padding: '36px', borderRadius: '28px' }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '20px',
          }}>
            <Eye size={26} />
          </div>
          <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
            Our Vision
          </h3>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6, fontSize: '0.98rem' }}>
            A transparent, globally interconnected healthcare network where every volunteer donor understands their biological impact, 
            and every emergency ward possesses live predictive visibility into available compatible blood inventories.
          </p>
        </div>
      </div>

      {/* Why Blood Donation Matters */}
      <div className="glass-panel" style={{
        padding: '48px 40px',
        borderRadius: '32px',
        marginBottom: '60px',
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(255, 241, 242, 0.7) 100%)',
      }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '24px', textAlign: 'center' }}>
          Why Immediate Blood Access Matters
        </h2>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '24px',
        }}>
          <div>
            <div style={{ fontSize: '2.4rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--crimson-primary)', marginBottom: '8px' }}>
              Every 2 Sec
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
              A patient requires an urgent blood transfusion due to obstetric complications, cancer therapies, or road trauma.
            </p>
          </div>

          <div>
            <div style={{ fontSize: '2.4rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--crimson-primary)', marginBottom: '8px' }}>
              3 Lives
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
              Can be saved by a single whole blood pint separated into Packed Red Blood Cells (PRBCs), Platelets, and Fresh Frozen Plasma.
            </p>
          </div>

          <div>
            <div style={{ fontSize: '2.4rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--crimson-primary)', marginBottom: '8px' }}>
              &lt; 7%
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
              Of eligible adults donate blood regularly, creating unpredictable local deficits during sudden emergencies.
            </p>
          </div>
        </div>
      </div>

      {/* How It Works Steps */}
      <div style={{ textAlign: 'center', marginBottom: '60px' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '32px' }}>
          How the HaemaLink Architecture Works
        </h2>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '24px',
          textAlign: 'left',
        }}>
          {[
            { step: '01', title: 'Hospital Alert', desc: 'An ICU or surgical ward broadcasts an emergency blood request with units and antigen profile.' },
            { step: '02', title: 'Geospatial Match', desc: 'Our algorithm locates verified compatible donors within an 8km perimeter.' },
            { step: '03', title: 'Encrypted Ping', desc: 'Standby volunteers receive priority emergency dispatch notifications on their mobile devices.' },
            { step: '04', title: 'Transfusion', desc: 'Donor reports to accredited facility blood bank for crossmatching and rapid extraction.' },
          ].map((item) => (
            <div key={item.step} className="glass-panel" style={{ padding: '24px', borderRadius: '20px' }}>
              <div style={{
                fontSize: '1.8rem',
                fontWeight: 800,
                color: 'var(--crimson-primary)',
                fontFamily: 'var(--font-display)',
                marginBottom: '10px',
              }}>
                {item.step}
              </div>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
                {item.title}
              </h4>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
