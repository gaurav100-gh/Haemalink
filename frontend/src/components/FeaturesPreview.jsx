import { Sparkles, ArrowRight } from 'lucide-react';

export default function FeaturesPreview({ onNavigate }) {
  const features = [
    {
      title: '3D Compatibility Matrix',
      description: 'Instant visualization of red blood cell compatibility with medically verified ABO and Rh antigen rules.',
      action: 'Check Compatibility',
      page: 'compatibility',
      tag: 'Interactive Tool',
    },
    {
      title: 'Real-Time Donor Discovery',
      description: 'Privacy-first search filter by blood group, geolocation proximity, and active donation eligibility.',
      action: 'Search Donors',
      page: 'find-donors',
      tag: 'Geolocation Grid',
    },
    {
      title: 'STAT Emergency Dispatch',
      description: 'Urgent hospital alert workflow prioritizing critical surgical, ICU, and trauma transfusion needs.',
      action: 'Request Blood',
      page: 'request-blood',
      tag: 'Critical Care',
    },
    {
      title: 'Hospital & Bank Portal',
      description: 'Streamlined registration for certified medical institutions, blood banks, and diagnostic centers.',
      action: 'Hospital Access',
      page: 'hospitals',
      tag: 'Institutional',
    },
  ];

  return (
    <section style={{
      maxWidth: '1280px',
      margin: '0 auto 80px',
      padding: '0 24px',
    }}>
      <div style={{ textAlign: 'center', marginBottom: '48px' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 14px',
          borderRadius: '20px',
          background: 'rgba(197, 22, 54, 0.08)',
          color: 'var(--crimson-primary)',
          fontSize: '0.8rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          marginBottom: '12px',
        }}>
          <Sparkles size={14} />
          <span>Advanced Healthcare Architecture</span>
        </div>
        <h2 style={{
          fontSize: 'clamp(1.8rem, 3.2vw, 2.6rem)',
          fontWeight: 800,
          color: 'var(--text-primary)',
          marginBottom: '14px',
        }}>
          Engineered for Urgent Medical Response
        </h2>
        <p style={{
          fontSize: '1.05rem',
          color: 'var(--text-secondary)',
          maxWidth: '620px',
          margin: '0 auto',
        }}>
          Every second counts during severe hemorrhages and surgeries. HaemaLink replaces manual phone trees 
          with automated, encrypted healthcare routing.
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '24px',
      }}>
        {features.map((feat, idx) => (
          <div
            key={idx}
            className="glass-panel"
            style={{
              padding: '32px 28px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              position: 'relative',
              overflow: 'hidden',
              borderRadius: '24px',
            }}
          >
            <div>
              <div style={{
                display: 'inline-block',
                padding: '4px 12px',
                borderRadius: '12px',
                background: 'rgba(0, 0, 0, 0.04)',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: 'var(--text-muted)',
                marginBottom: '20px',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}>
                {feat.tag}
              </div>

              <h3 style={{
                fontSize: '1.35rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginBottom: '12px',
              }}>
                {feat.title}
              </h3>

              <p style={{
                fontSize: '0.92rem',
                lineHeight: 1.6,
                color: 'var(--text-secondary)',
                marginBottom: '24px',
              }}>
                {feat.description}
              </p>
            </div>

            <button
              onClick={() => onNavigate && onNavigate(feat.page)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '14px',
                border: '1px solid rgba(197, 22, 54, 0.2)',
                background: 'rgba(255, 255, 255, 0.8)',
                color: 'var(--crimson-primary)',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                width: 'fit-content',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--crimson-primary)';
                e.currentTarget.style.color = '#ffffff';
                e.currentTarget.style.borderColor = 'var(--crimson-primary)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.8)';
                e.currentTarget.style.color = 'var(--crimson-primary)';
                e.currentTarget.style.borderColor = 'rgba(197, 22, 54, 0.2)';
              }}
            >
              <span>{feat.action}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
