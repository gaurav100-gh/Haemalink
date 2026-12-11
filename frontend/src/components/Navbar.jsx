import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Heart, 
  Search, 
  UserPlus, 
  Droplet, 
  Building2, 
  Info, 
  PhoneCall, 
  LogIn, 
  Menu, 
  X,
  LayoutDashboard,
  GitMerge,
  Bot,
  CalendarClock,
  Stethoscope,
  ShieldCheck,
  UserCheck
} from 'lucide-react';

export default function Navbar({ activePage = 'home', onNavigate }) {
  const { currentUser, logout, isSuperAdmin, isDoctor, isHospital, isDonor } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems = [
    { id: 'home', label: 'Home', icon: Heart },
    { id: 'find-donors', label: 'Find Donors', icon: Search },
    { id: 'become-donor', label: 'Become a Donor', icon: UserPlus },
    { id: 'request-blood', label: 'Request Blood', icon: Droplet, urgent: true },
    { id: 'compatibility', label: 'Compatibility', icon: GitMerge },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'donor-availability', label: 'Availability', icon: CalendarClock },
    { id: 'donor-portal', label: 'Donor Portal', icon: UserCheck, isAdmin: true },
    { id: 'doctor-console', label: 'Doctor Console', icon: Stethoscope, isAdmin: true },
    { id: 'hospital-portal', label: 'Hospital Portal', icon: Building2, isAdmin: true },
    { id: 'admin-dashboard', label: 'Super Admin', icon: ShieldCheck, isAdmin: true },
    { id: 'ai-assistant', label: 'HaemaLink AI', icon: Bot, isAi: true },
    { id: 'hospitals', label: 'Hospitals', icon: Building2 },
    { id: 'doctor-register', label: 'Doctor Signup', icon: Stethoscope },
    { id: 'about', label: 'About Us', icon: Info },
    { id: 'contact', label: 'Contact', icon: PhoneCall },
  ];

  const handleLinkClick = (pageId) => {
    if (onNavigate) {
      onNavigate(pageId);
    }
    setMobileMenuOpen(false);
  };

  return (
    <header 
      style={{
        position: 'sticky',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        backgroundColor: isScrolled ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.72)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: isScrolled ? '1px solid rgba(197, 22, 54, 0.12)' : '1px solid rgba(0, 0, 0, 0.05)',
        boxShadow: isScrolled ? '0 10px 30px -10px rgba(197, 22, 54, 0.08)' : 'none',
      }}
    >
      <div style={{
        maxWidth: '1440px',
        margin: '0 auto',
        padding: '12px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
      }}>
        {/* Logo */}
        <button 
          onClick={() => handleLinkClick('home')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
            textAlign: 'left',
            flexShrink: 0,
          }}
        >
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #e11d48 0%, #c51636 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 4px 14px rgba(197, 22, 54, 0.35)',
            position: 'relative',
          }}>
            <Heart size={20} fill="white" className="animate-heartbeat" />
            <span style={{
              position: 'absolute',
              top: '-3px',
              right: '-3px',
              width: '10px',
              height: '10px',
              backgroundColor: '#10b981',
              borderRadius: '50%',
              border: '2px solid white',
            }} />
          </div>
          <div>
            <div style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.28rem',
              fontWeight: 800,
              letterSpacing: '-0.03em',
              color: 'var(--text-primary)',
              lineHeight: 1,
            }}>
              Haema<span style={{ color: 'var(--crimson-primary)' }}>Link</span>
            </div>
            <div style={{
              fontSize: '0.64rem',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              fontWeight: 600,
            }}>
              Emergency Grid
            </div>
          </div>
        </button>

        {/* Desktop Navigation Links */}
        <nav style={{
          display: 'none',
          alignItems: 'center',
          gap: '4px',
          flexWrap: 'wrap',
          justifyContent: 'center',
        }} className="desktop-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleLinkClick(item.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 11px',
                  borderRadius: '18px',
                  border: 'none',
                  fontSize: '0.84rem',
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  backgroundColor: isActive 
                    ? 'rgba(197, 22, 54, 0.08)' 
                    : item.isAi
                    ? 'rgba(225, 29, 72, 0.04)'
                    : item.urgent 
                    ? 'rgba(239, 68, 68, 0.06)' 
                    : 'transparent',
                  color: isActive 
                    ? 'var(--crimson-primary)' 
                    : item.urgent 
                    ? '#dc2626' 
                    : 'var(--text-secondary)',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = 'rgba(197, 22, 54, 0.05)';
                    e.currentTarget.style.color = 'var(--crimson-primary)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = item.urgent ? 'rgba(239, 68, 68, 0.06)' : 'transparent';
                    e.currentTarget.style.color = item.urgent ? '#dc2626' : 'var(--text-secondary)';
                  }
                }}
              >
                <Icon size={14} />
                <span>{item.label}</span>
                {item.urgent && (
                  <span style={{
                    fontSize: '0.62rem',
                    padding: '1px 5px',
                    borderRadius: '6px',
                    backgroundColor: '#fee2e2',
                    color: '#b91c1c',
                    fontWeight: 800,
                  }}>
                    SOS
                  </span>
                )}
                {item.isAi && (
                  <span style={{
                    fontSize: '0.62rem',
                    padding: '1px 5px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(197, 22, 54, 0.1)',
                    color: 'var(--crimson-primary)',
                    fontWeight: 800,
                  }}>
                    AI
                  </span>
                )}
                {item.isAdmin && (
                  <span style={{
                    fontSize: '0.62rem',
                    padding: '1px 5px',
                    borderRadius: '6px',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    fontWeight: 800,
                  }}>
                    Gated
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Action Button & Mobile Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          {currentUser ? (
            <div style={{ display: 'none', alignItems: 'center', gap: '8px' }} id="nav-auth-btn">
              <button
                onClick={() => handleLinkClick(isSuperAdmin() ? 'admin-dashboard' : isDoctor() ? 'doctor-console' : isHospital() ? 'hospital-portal' : isDonor() ? 'donor-portal' : 'dashboard')}
                className="btn-primary"
                style={{
                  padding: '7px 12px',
                  fontSize: '0.82rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <ShieldCheck size={14} />
                <span>{currentUser.username}</span>
              </button>
              <button
                onClick={logout}
                title="Sign Out"
                style={{
                  padding: '7px 10px',
                  borderRadius: '10px',
                  backgroundColor: '#fee2e2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              onClick={() => handleLinkClick('login')}
              className="btn-primary"
              style={{
                padding: '9px 16px',
                fontSize: '0.84rem',
                display: 'none',
              }}
              id="nav-auth-btn"
            >
              <LogIn size={15} />
              <span>Portal</span>
            </button>
          )}

          {/* Mobile Menu Hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Navigation Menu"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.8)',
              border: '1px solid var(--glass-border)',
              cursor: 'pointer',
              color: 'var(--text-primary)',
            }}
            className="mobile-toggle"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div style={{
          backgroundColor: 'rgba(255, 255, 255, 0.98)',
          backdropFilter: 'blur(20px)',
          borderBottom: '1px solid var(--glass-border)',
          padding: '16px 20px 24px',
          boxShadow: '0 20px 30px rgba(0,0,0,0.08)',
          animation: 'fadeIn 0.25s ease-out',
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleLinkClick(item.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '11px 14px',
                    borderRadius: '12px',
                    border: 'none',
                    textAlign: 'left',
                    fontSize: '0.92rem',
                    fontWeight: isActive ? 700 : 500,
                    backgroundColor: isActive ? 'rgba(197, 22, 54, 0.08)' : 'transparent',
                    color: isActive ? 'var(--crimson-primary)' : 'var(--text-primary)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Icon size={17} color={isActive ? 'var(--crimson-primary)' : 'var(--text-secondary)'} />
                    <span>{item.label}</span>
                  </div>
                  {item.urgent && (
                    <span style={{
                      fontSize: '0.68rem',
                      padding: '2px 7px',
                      borderRadius: '8px',
                      backgroundColor: '#fee2e2',
                      color: '#b91c1c',
                      fontWeight: 800,
                    }}>
                      Urgent SOS
                    </span>
                  )}
                  {item.isAi && (
                    <span style={{
                      fontSize: '0.68rem',
                      padding: '2px 7px',
                      borderRadius: '8px',
                      backgroundColor: 'rgba(197, 22, 54, 0.1)',
                      color: 'var(--crimson-primary)',
                      fontWeight: 800,
                    }}>
                      AI Assistant
                    </span>
                  )}
                  {item.isAdmin && (
                    <span style={{
                      fontSize: '0.68rem',
                      padding: '2px 7px',
                      borderRadius: '8px',
                      backgroundColor: '#f1f5f9',
                      color: '#475569',
                      fontWeight: 800,
                    }}>
                      Gated
                    </span>
                  )}
                </button>
              );
            })}
            
            <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #f1f5f9' }}>
              {currentUser ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    onClick={() => handleLinkClick(isSuperAdmin() ? 'admin-dashboard' : isDoctor() ? 'doctor-console' : isHospital() ? 'hospital-portal' : isDonor() ? 'donor-portal' : 'dashboard')}
                    className="btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <ShieldCheck size={16} />
                    <span>{currentUser.username} ({currentUser.roles?.[0] || 'User'})</span>
                  </button>
                  <button
                    onClick={async () => {
                      await logout();
                      setMobileMenuOpen(false);
                    }}
                    style={{
                      width: '100%',
                      padding: '10px',
                      borderRadius: '10px',
                      backgroundColor: '#fee2e2',
                      border: '1px solid #fecaca',
                      color: '#b91c1c',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => handleLinkClick('login')}
                  className="btn-primary"
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  <LogIn size={16} />
                  <span>Sign In / Super Admin Login</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Responsive media query styles */}
      <style>{`
        @media (min-width: 1040px) {
          .desktop-nav {
            display: flex !important;
          }
          #nav-auth-btn {
            display: inline-flex !important;
          }
          .mobile-toggle {
            display: none !important;
          }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </header>
  );
}
