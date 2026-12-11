import { Users, Clock, Building2, Droplet } from 'lucide-react';

export default function QuickStatsBanner() {
  const stats = [
    {
      icon: Users,
      value: '14,800+',
      label: 'Verified Donors',
      detail: '8 Metros Active',
      color: '#c51636',
    },
    {
      icon: Clock,
      value: '< 180s',
      label: 'Avg Match Time',
      detail: 'STAT Emergency Dispatch',
      color: '#e11d48',
    },
    {
      icon: Building2,
      value: '260+',
      label: 'Partner Hospitals',
      detail: 'Accredited Blood Banks',
      color: '#881337',
    },
    {
      icon: Droplet,
      value: '100%',
      label: 'Antigen Cross-Matched',
      detail: '8 Blood Types Covered',
      color: '#e11d48',
    },
  ];

  return (
    <section style={{
      maxWidth: '1280px',
      margin: '-20px auto 60px',
      padding: '0 24px',
      position: 'relative',
      zIndex: 10,
    }}>
      <div className="glass-panel" style={{
        padding: '24px 32px',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '24px',
        background: 'rgba(255, 255, 255, 0.85)',
        boxShadow: 'var(--shadow-lg)',
      }}>
        {stats.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div key={idx} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              padding: '8px 12px',
            }}>
              <div style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                background: 'rgba(197, 22, 54, 0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: item.color,
                flexShrink: 0,
              }}>
                <Icon size={24} />
              </div>
              <div>
                <div style={{
                  fontSize: '1.65rem',
                  fontWeight: 800,
                  fontFamily: 'var(--font-display)',
                  color: 'var(--text-primary)',
                  lineHeight: 1.1,
                }}>
                  {item.value}
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {item.label}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {item.detail} (Demo Benchmark)
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
