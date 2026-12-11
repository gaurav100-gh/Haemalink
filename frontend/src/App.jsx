import { useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import { formatHashForPage, normalizePageId, parsePageFromHash } from './utils/routing';

// Sample initial data
import { SAMPLE_DONORS, SAMPLE_REQUESTS, SAMPLE_HOSPITALS } from './data/sampleData';

// Pages
import HomePage from './pages/HomePage';
import FindDonorsPage from './pages/FindDonorsPage';
import DonorRegisterPage from './pages/DonorRegisterPage';
import BloodRequestPage from './pages/BloodRequestPage';
import HospitalRegisterPage from './pages/HospitalRegisterPage';
import DoctorRegisterPage from './pages/DoctorRegisterPage';
import CompatibilityPage from './pages/CompatibilityPage';
import DashboardPage from './pages/DashboardPage';
import AIAssistantPage from './pages/AIAssistantPage';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import LoginPage from './pages/LoginPage';
import DonorAvailabilityPage from './pages/DonorAvailabilityPage';
import DoctorConsolePage from './pages/DoctorConsolePage';
import HospitalPortalPage from './pages/HospitalPortalPage';
import DonorPortalPage from './pages/DonorPortalPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import { AuthProvider } from './context/AuthContext';

// Floating AI Quick-Access Icon
import { Bot, Sparkles } from 'lucide-react';

export default function App() {
  const [currentPage, setCurrentPage] = useState(() => (
    typeof window !== 'undefined' ? parsePageFromHash(window.location.hash) : 'home'
  ));
  const [donors, setDonors] = useState(SAMPLE_DONORS);
  const [requests, setRequests] = useState(SAMPLE_REQUESTS);
  const [hospitals, setHospitals] = useState(SAMPLE_HOSPITALS);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const syncFromHash = () => {
      setCurrentPage(parsePageFromHash(window.location.hash));
    };

    if (!window.location.hash) {
      window.history.replaceState(null, '', formatHashForPage(parsePageFromHash(window.location.hash)));
    }

    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  const navigateTo = (pageId) => {
    const safePage = normalizePageId(pageId);
    setCurrentPage(safePage);
    if (typeof window !== 'undefined') {
      const targetHash = formatHashForPage(safePage);
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddDonor = (newDonor) => {
    setDonors(prev => [newDonor, ...prev]);
  };

  const handleAddRequest = (newRequest) => {
    setRequests(prev => [newRequest, ...prev]);
  };

  const handleAddHospital = (newHospital) => {
    setHospitals(prev => [newHospital, ...prev]);
  };

  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'home':
        return <HomePage onNavigate={navigateTo} requests={requests} />;
      case 'find-donors':
        return <FindDonorsPage donors={donors} onNavigate={navigateTo} />;
      case 'become-donor':
        return <DonorRegisterPage onNavigate={navigateTo} onAddDonor={handleAddDonor} />;
      case 'request-blood':
        return <BloodRequestPage onNavigate={navigateTo} onAddRequest={handleAddRequest} />;
      case 'hospitals':
        return <HospitalRegisterPage onNavigate={navigateTo} hospitals={hospitals} onAddHospital={handleAddHospital} />;
      case 'doctor-register':
        return <DoctorRegisterPage onNavigate={navigateTo} />;
      case 'compatibility':
        return <CompatibilityPage onNavigate={navigateTo} />;
      case 'dashboard':
        return <DashboardPage onNavigate={navigateTo} requests={requests} donors={donors} hospitals={hospitals} />;
      case 'ai-assistant':
        return <AIAssistantPage onNavigate={navigateTo} />;
      case 'about':
        return <AboutPage onNavigate={navigateTo} />;
      case 'contact':
        return <ContactPage onNavigate={navigateTo} />;
      case 'login':
        return <LoginPage onNavigate={navigateTo} />;
      case 'donor-availability':
        return <DonorAvailabilityPage onNavigate={navigateTo} />;
      case 'doctor-console':
        return <DoctorConsolePage onNavigate={navigateTo} />;
      case 'hospital-portal':
        return <HospitalPortalPage onNavigate={navigateTo} />;
      case 'donor-portal':
        return <DonorPortalPage onNavigate={navigateTo} />;
      case 'admin-dashboard':
        return <AdminDashboardPage onNavigate={navigateTo} />;
      default:
        return <HomePage onNavigate={navigateTo} requests={requests} />;
    }
  };

  return (
    <AuthProvider>
      <div className="haemalink-app" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
        {/* Sticky Navigation Bar */}
        <Navbar activePage={currentPage} onNavigate={navigateTo} />

        {/* Main View Router */}
        <main style={{ flex: 1, width: '100%' }}>
          {renderCurrentPage()}
        </main>

        {/* Floating AI Assistant Quick Trigger (Shown on all pages except when already on AI page) */}
        {currentPage !== 'ai-assistant' && (
          <button
            onClick={() => navigateTo('ai-assistant')}
            className="btn-primary"
            style={{
              position: 'fixed',
              bottom: '24px',
              right: '24px',
              zIndex: 40,
              padding: '12px 20px',
              borderRadius: '30px',
              boxShadow: '0 10px 25px -4px rgba(197, 22, 54, 0.45)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.88rem',
              animation: 'softFloat 4s ease-in-out infinite',
            }}
            title="Open HaemaLink Clinical AI Assistant"
          >
            <Bot size={18} />
            <span>Ask HaemaLink AI</span>
            <Sparkles size={14} />
          </button>
        )}

        {/* Footer */}
        <Footer onNavigate={navigateTo} />
      </div>
    </AuthProvider>
  );
}
