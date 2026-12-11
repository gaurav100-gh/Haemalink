import { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Building2,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  PlusCircle,
  Package,
  Layers,
  Activity,
  Phone,
  MapPin,
  User,
  Clock,
  ArrowRight,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Flame,
  FileCheck2,
  Sliders,
  Send,
  Trash2,
  Calendar,
  Lock,
  Link as LinkIcon,
  Stethoscope
} from 'lucide-react';
import HitlTicketCard from '../components/HitlTicketCard';
import HitlApprovalModal from '../components/HitlApprovalModal';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const BLOOD_COMPONENTS = [
  { value: 'WHOLE_BLOOD', label: 'Whole Blood' },
  { value: 'PRBC', label: 'Packed Red Blood Cells (PRBC)' },
  { value: 'PLATELETS', label: 'Platelet Concentrate' },
  { value: 'PLASMA', label: 'Fresh Frozen Plasma (FFP)' },
];

const INVENTORY_STATUSES = [
  { value: 'AVAILABLE', label: 'Available', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
  { value: 'RESERVED', label: 'Reserved', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  { value: 'EXPIRED', label: 'Expired', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  { value: 'TRANSFUSED', label: 'Transfused', color: '#4338ca', bg: '#eef2ff', border: '#c7d2fe' },
  { value: 'DISCARDED', label: 'Discarded', color: '#64748b', bg: '#f8fafc', border: '#e2e8f0' },
];

function describeError(err) {
  if (err && err.status === 401) {
    return 'Your session has expired or authentication is invalid. Please sign in again.';
  }
  if (err && err.status === 403) {
    return err.message || 'Access denied: Hospital must be in APPROVED status to manage clinical inventory.';
  }
  if (err && err.message) {
    return err.message;
  }
  return 'Unable to reach the hospital service. Please verify your connection or backend status.';
}

export default function HospitalPortalPage({ onNavigate }) {
  const { currentUser, isLoadingAuth, hasRole, logout } = useAuth();

  // Primary State
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory', 'requests', 'profile', 'activity'
  const [profile, setProfile] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [summary, setSummary] = useState(null);
  const [requests, setRequests] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [activity, setActivity] = useState([]);

  // Affiliated Doctor Verification Modal State
  const [doctorActionModal, setDoctorActionModal] = useState(null); // { action: 'verify' | 'suspend', doctor }
  const [doctorActionNotes, setDoctorActionNotes] = useState('');
  const [doctorActionError, setDoctorActionError] = useState(null);
  const [isSubmittingDoctorAction, setIsSubmittingDoctorAction] = useState(false);

  // Loading & Error States
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [globalError, setGlobalError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Filters
  const [selectedGroup, setSelectedGroup] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Modals
  const [showAddBatchModal, setShowAddBatchModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [showRequestStatusModal, setShowRequestStatusModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [modalError, setModalError] = useState(null);
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);

  // HITL Approval Workflow State
  const [hitlTickets, setHitlTickets] = useState([]);
  const [selectedHitlTicket, setSelectedHitlTicket] = useState(null);
  const [hitlStatusFilter, setHitlStatusFilter] = useState('ALL');
  const [isLoadingHitl, setIsLoadingHitl] = useState(false);
  const [hitlError, setHitlError] = useState(null);

  // Form States
  const [newBatchForm, setNewBatchForm] = useState({
    bloodGroup: 'O+',
    componentType: 'WHOLE_BLOOD',
    units: 5,
    collectionDate: new Date().toISOString().split('T')[0],
    expiryDate: new Date(Date.now() + 35 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    storageLocation: 'Cold Storage Room 1, Rack A',
  });

  const [adjustForm, setAdjustForm] = useState({ newUnits: 0, reason: '' });
  const [statusForm, setStatusForm] = useState({ status: 'AVAILABLE', reason: '' });
  const [discardForm, setDiscardForm] = useState({ reason: '' });
  const [requestStatusForm, setRequestStatusForm] = useState({ status: 'Fulfilled', notes: '' });

  // Account Linking Form
  const [linkForm, setLinkForm] = useState({
    hospitalReferenceId: '',
    regNumber: '',
    email: '',
    phone: '',
  });
  const [isLinking, setIsLinking] = useState(false);
  const [linkError, setLinkError] = useState(null);

  // Profile Edit Form
  const [profileForm, setProfileForm] = useState({
    phone: '',
    address: '',
    contactPerson: '',
    bloodBankAvailable: true,
  });
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  // 1. Fetch Profile
  const fetchProfile = useCallback(async () => {
    setIsLoadingProfile(true);
    setGlobalError(null);
    try {
      const res = await apiService.getHospitalProfile();
      const p = res?.data;
      setProfile(p);
      if (p) {
        setProfileForm({
          phone: p.phone || '',
          address: p.address || '',
          contactPerson: p.contactPerson || '',
          bloodBankAvailable: p.bloodBankAvailable ?? true,
        });
        if (p.isLinked && p.status !== 'APPROVED') {
          setActiveTab((prev) => (!['profile', 'activity'].includes(prev) ? 'profile' : prev));
        }
      }
    } catch (err) {
      setGlobalError(describeError(err));
    } finally {
      setIsLoadingProfile(false);
    }
  }, []);

  // 2. Fetch Tab Data
  const fetchTabData = useCallback(async () => {
    if (!profile || !profile.isLinked) return;
    const isApproved = profile.status === 'APPROVED';
    const operationalTabs = ['inventory', 'requests', 'doctors', 'approvals'];
    if (!isApproved && operationalTabs.includes(activeTab)) return;

    setIsLoadingData(true);
    setGlobalError(null);
    try {
      if (activeTab === 'inventory' && isApproved) {
        const [invRes, sumRes] = await Promise.all([
          apiService.getHospitalInventory({ bloodGroup: selectedGroup, status: selectedStatus }),
          apiService.getHospitalInventorySummary(),
        ]);
        setInventory(invRes?.data || []);
        setSummary(sumRes?.data || null);
      } else if (activeTab === 'requests' && isApproved) {
        const reqRes = await apiService.getHospitalRequests();
        setRequests(reqRes?.data || []);
      } else if (activeTab === 'doctors' && isApproved) {
        const docRes = await apiService.getHospitalDoctors();
        setDoctors(docRes?.data || []);
      } else if (activeTab === 'activity') {
        const actRes = await apiService.getHospitalActivity();
        setActivity(actRes?.data || []);
      } else if (activeTab === 'approvals' && isApproved) {
        await fetchHitlTickets();
      }
    } catch (err) {
      setGlobalError(describeError(err));
    } finally {
      setIsLoadingData(false);
    }
  }, [profile, activeTab, selectedGroup, selectedStatus]);

  const fetchHitlTickets = useCallback(async () => {
    if (!profile || !profile.isLinked || profile.status !== 'APPROVED') return;
    setIsLoadingHitl(true);
    setHitlError(null);
    try {
      const res = await apiService.getMyHitlTickets();
      setHitlTickets(res?.data || []);
    } catch (err) {
      console.error('Failed to fetch hospital HITL tickets:', err);
      setHitlError(describeError(err));
    } finally {
      setIsLoadingHitl(false);
    }
  }, [profile]);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (currentUser && hasRole('ROLE_HOSPITAL')) {
      fetchProfile();
    } else {
      setIsLoadingProfile(false);
      setProfile(null);
    }
  }, [isLoadingAuth, currentUser, hasRole, fetchProfile]);

  useEffect(() => {
    fetchTabData();
  }, [fetchTabData]);

  useEffect(() => {
    if (profile?.isLinked && profile?.status === 'APPROVED') {
      fetchHitlTickets();
    }
  }, [profile, fetchHitlTickets]);

  // Account Linking Handler
  const handleLinkSubmit = async (e) => {
    e.preventDefault();
    setIsLinking(true);
    setLinkError(null);
    try {
      await apiService.linkHospitalAccount(linkForm);
      setActionSuccess('Clinical hospital profile linked successfully!');
      fetchProfile();
    } catch (err) {
      setLinkError(err.message || 'Failed to link hospital record. Please check credentials.');
    } finally {
      setIsLinking(false);
    }
  };

  // Add Batch Handler
  const handleAddBatchSubmit = async (e) => {
    e.preventDefault();
    setModalError(null);
    setActionSuccess(null);
    setIsSubmittingModal(true);
    try {
      await apiService.createHospitalInventory({
        ...newBatchForm,
        hospitalReferenceId: profile.hospitalReferenceId,
      });
      setShowAddBatchModal(false);
      setModalError(null);
      setActionSuccess('Blood inventory batch registered successfully.');
      fetchTabData();
    } catch (err) {
      setModalError(describeError(err));
    } finally {
      setIsSubmittingModal(false);
    }
  };

  // Adjust Stock Handler
  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    setModalError(null);
    setActionSuccess(null);
    setIsSubmittingModal(true);
    try {
      await apiService.adjustHospitalStock(selectedBatch.inventoryReferenceId, {
        newUnits: parseInt(adjustForm.newUnits, 10),
        reason: adjustForm.reason,
      });
      setShowAdjustModal(false);
      setModalError(null);
      setActionSuccess(`Stock adjusted for batch ${selectedBatch.inventoryReferenceId}`);
      fetchTabData();
    } catch (err) {
      setModalError(describeError(err));
    } finally {
      setIsSubmittingModal(false);
    }
  };

  // Update Status Handler
  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    setModalError(null);
    setActionSuccess(null);
    setIsSubmittingModal(true);
    try {
      await apiService.updateHospitalInventoryStatus(selectedBatch.inventoryReferenceId, {
        status: statusForm.status,
        reason: statusForm.reason || 'Status update via hospital console',
      });
      setShowStatusModal(false);
      setModalError(null);
      setActionSuccess(`Batch ${selectedBatch.inventoryReferenceId} status updated to ${statusForm.status}`);
      fetchTabData();
    } catch (err) {
      setModalError(describeError(err));
    } finally {
      setIsSubmittingModal(false);
    }
  };

  // Discard Handler
  const handleDiscardSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;
    setModalError(null);
    setActionSuccess(null);
    setIsSubmittingModal(true);
    try {
      await apiService.discardHospitalInventory(selectedBatch.inventoryReferenceId, {
        status: 'DISCARDED',
        reason: discardForm.reason,
      });
      setShowDiscardModal(false);
      setModalError(null);
      setActionSuccess(`Batch ${selectedBatch.inventoryReferenceId} discarded safely.`);
      fetchTabData();
    } catch (err) {
      setModalError(describeError(err));
    } finally {
      setIsSubmittingModal(false);
    }
  };

  // Request Status Handler
  const handleRequestStatusSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;
    setModalError(null);
    setActionSuccess(null);
    setIsSubmittingModal(true);
    try {
      await apiService.updateHospitalRequestStatus(selectedRequest.ticketId, {
        status: requestStatusForm.status,
        notes: requestStatusForm.notes,
      });
      setShowRequestStatusModal(false);
      setModalError(null);
      setActionSuccess(`Emergency request ${selectedRequest.ticketId} updated to ${requestStatusForm.status}`);
      fetchTabData();
    } catch (err) {
      setModalError(describeError(err));
    } finally {
      setIsSubmittingModal(false);
    }
  };

  // Affiliated Doctor Verify / Suspend Handler
  const handleDoctorActionSubmit = async (e) => {
    e.preventDefault();
    if (!doctorActionModal?.doctor) return;
    const { action, doctor } = doctorActionModal;
    setIsSubmittingDoctorAction(true);
    setDoctorActionError(null);
    setGlobalError(null);
    try {
      if (action === 'verify') {
        await apiService.verifyHospitalDoctor(doctor.doctorReferenceId, doctorActionNotes);
        setActionSuccess(`Doctor ${doctor.fullName} (${doctor.doctorReferenceId}) has been VERIFIED for clinical donor review.`);
      } else {
        await apiService.suspendHospitalDoctor(doctor.doctorReferenceId, doctorActionNotes);
        setActionSuccess(`Doctor ${doctor.fullName} (${doctor.doctorReferenceId}) has been SUSPENDED.`);
      }
      setDoctorActionModal(null);
      setDoctorActionNotes('');
      setDoctorActionError(null);
      await fetchTabData();
    } catch (err) {
      setDoctorActionError(describeError(err));
    } finally {
      setIsSubmittingDoctorAction(false);
    }
  };

  // Profile Update Handler
  const handleProfileUpdateSubmit = async (e) => {
    e.preventDefault();
    setIsUpdatingProfile(true);
    setGlobalError(null);
    setActionSuccess(null);
    try {
      await apiService.updateHospitalProfile(profileForm);
      setActionSuccess('Hospital facility details updated successfully.');
      fetchProfile();
    } catch (err) {
      setGlobalError(describeError(err));
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  // 1. Authenticated checks
  if (isLoadingAuth || isLoadingProfile) {
    return (
      <div style={{ maxWidth: '1200px', margin: '80px auto', textAlign: 'center', padding: '0 24px' }}>
        <RefreshCw size={36} className="animate-spin" style={{ color: 'var(--crimson-primary)', margin: '0 auto 16px' }} />
        <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Authenticating Hospital Node Session...</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Verifying institutional credentials and encryption keys.</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div style={{ maxWidth: '600px', margin: '80px auto', padding: '0 24px' }}>
        <div className="glass-panel" style={{ padding: '40px', borderRadius: '24px', textAlign: 'center' }}>
          <Building2 size={48} style={{ color: 'var(--crimson-primary)', margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '10px' }}>Hospital Authentication Required</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '24px' }}>
            Access to institutional blood banking, stock management, and emergency fulfillment requires a verified hospital login.
          </p>
          <button onClick={() => onNavigate('login')} className="btn-primary" style={{ padding: '12px 28px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span>Sign In to Hospital Portal</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    );
  }

  if (!hasRole('ROLE_HOSPITAL')) {
    return (
      <div style={{ maxWidth: '600px', margin: '80px auto', padding: '0 24px' }}>
        <div className="glass-panel" style={{ padding: '40px', borderRadius: '24px', textAlign: 'center' }}>
          <ShieldAlert size={48} style={{ color: '#b91c1c', margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#b91c1c', marginBottom: '10px' }}>403 – Access Restricted</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '20px' }}>
            Your account ({currentUser.username}) is authenticated, but does not hold hospital permissions (<code>ROLE_HOSPITAL</code>).
          </p>
          <button onClick={logout} style={{ padding: '10px 20px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}>
            Switch Account
          </button>
        </div>
      </div>
    );
  }

  const pendingHitlCount = hitlTickets.filter((t) => t.status === 'PENDING').length;

  const handleHitlActionComplete = (updatedTicket) => {
    setHitlTickets((prev) =>
      prev.map((t) => (t.ticketReferenceId === updatedTicket.ticketReferenceId ? updatedTicket : t))
    );
    fetchTabData();
  };

  return (
    <div style={{ maxWidth: '1240px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Header Banner */}
      <div className="glass-panel" style={{
        padding: '28px 32px',
        borderRadius: '24px',
        background: 'linear-gradient(135deg, rgba(255,255,255,0.98), rgba(248,250,252,0.95))',
        marginBottom: '24px',
        boxShadow: 'var(--shadow-md)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '20px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #e11d48, #c51636)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 16px rgba(197, 22, 54, 0.25)',
          }}>
            <Building2 size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>
                {profile?.isLinked ? profile.hospitalName : 'Hospital Node Management'}
              </h1>
              {profile?.isLinked && (
                <span style={{
                  padding: '4px 10px',
                  borderRadius: '12px',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  backgroundColor: profile.status === 'APPROVED' ? '#ecfdf5' : profile.status === 'PENDING' ? '#fffbeb' : '#fef2f2',
                  color: profile.status === 'APPROVED' ? '#047857' : profile.status === 'PENDING' ? '#b45309' : '#b91c1c',
                  border: `1px solid ${profile.status === 'APPROVED' ? '#a7f3d0' : profile.status === 'PENDING' ? '#fde68a' : '#fecaca'}`,
                }}>
                  {profile.status}
                </span>
              )}
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {profile?.isLinked
                ? `License: ${profile.regNumber} • Reference: ${profile.hospitalReferenceId} • City: ${profile.city}`
                : `Account: ${currentUser.username} (${currentUser.email || 'No email'}) • Clinical Profile Unlinked`}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={() => { fetchProfile(); fetchTabData(); }}
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#fff',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <RefreshCw size={14} className={isLoadingData ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            onClick={logout}
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              border: '1px solid #fecaca',
              backgroundColor: '#fff',
              color: '#b91c1c',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Global Alerts */}
      {actionSuccess && (
        <div style={{
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '12px',
          padding: '14px 18px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#047857',
          fontSize: '0.88rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={18} />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#047857', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {globalError && (
        <div style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '12px',
          padding: '14px 18px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#b91c1c',
          fontSize: '0.88rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={18} />
            <span>{globalError}</span>
          </div>
          <button onClick={() => setGlobalError(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#b91c1c', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* CASE 1: UNLINKED HOSPITAL ACCOUNT */}
      {profile && !profile.isLinked ? (
        <div className="glass-panel" style={{
          padding: '36px',
          borderRadius: '24px',
          maxWidth: '720px',
          margin: '0 auto',
        }}>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div style={{
              width: '50px',
              height: '50px',
              borderRadius: '14px',
              background: '#e0e7ff',
              color: '#4338ca',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px',
            }}>
              <LinkIcon size={24} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800 }}>Link Clinical Hospital Profile</h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Your user account ({currentUser.username}) is authenticated, but is not yet associated with a registered clinical hospital establishment.
            </p>
          </div>

          {linkError && (
            <div style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              padding: '12px',
              borderRadius: '10px',
              color: '#b91c1c',
              fontSize: '0.84rem',
              marginBottom: '18px',
            }}>
              {linkError}
            </div>
          )}

          <form onSubmit={handleLinkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                Hospital Reference ID (e.g. HSP-1001)
              </label>
              <input
                type="text"
                required
                placeholder="HSP-XXXX"
                value={linkForm.hospitalReferenceId}
                onChange={(e) => setLinkForm({ ...linkForm, hospitalReferenceId: e.target.value })}
                style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                Clinical Establishment License / Registration Number
              </label>
              <input
                type="text"
                required
                placeholder="REG-XXXXX"
                value={linkForm.regNumber}
                onChange={(e) => setLinkForm({ ...linkForm, regNumber: e.target.value })}
                style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Official Hospital Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="contact@hospital.org"
                  value={linkForm.email}
                  onChange={(e) => setLinkForm({ ...linkForm, email: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Authorized Phone Number
                </label>
                <input
                  type="text"
                  required
                  placeholder="+91-XXXXX-XXXXX"
                  value={linkForm.phone}
                  onChange={(e) => setLinkForm({ ...linkForm, phone: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
              * For institutional integrity, all four credentials must match the official registered establishment record exactly. No accounts are claimed automatically without matching credentials.
            </div>

            <button
              type="submit"
              disabled={isLinking}
              className="btn-primary"
              style={{
                padding: '12px',
                fontSize: '0.92rem',
                marginTop: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: isLinking ? 'not-allowed' : 'pointer',
              }}
            >
              {isLinking ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <FileCheck2 size={16} />
                  <span>Verify Credentials & Link Establishment</span>
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        /* CASE 2/3/4: LINKED HOSPITAL (PENDING / SUSPENDED / REJECTED / APPROVED) */
        <>
          {profile?.status === 'PENDING' && (
            <div className="glass-panel" style={{
              padding: '32px',
              borderRadius: '24px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              marginBottom: '24px',
              textAlign: 'center',
            }}>
              <Clock size={40} style={{ color: '#b45309', margin: '0 auto 12px' }} />
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#92400e', marginBottom: '8px' }}>
                Accreditation Review in Progress
              </h2>
              <p style={{ fontSize: '0.9rem', color: '#78350f', maxWidth: '680px', margin: '0 auto 16px' }}>
                Your clinical hospital node has been registered and is linked to license <strong>{profile.regNumber}</strong>.
                In compliance with health establishment standards, Blood Inventory, Emergency Requests, HITL Approvals, and Affiliated Doctors remain locked until a Super Administrator verifies your accreditation. You may still review your Facility Settings and Audit Trail below.
              </p>
              <div style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '12px 16px',
                background: 'rgba(255,255,255,0.7)',
                padding: '10px 18px',
                borderRadius: '12px',
                fontSize: '0.84rem',
                color: '#78350f',
                maxWidth: '100%',
              }}>
                <span><strong>Hospital:</strong> {profile.hospitalName}</span>
                <span><strong>Type:</strong> {profile.hospitalType}</span>
                <span><strong>City:</strong> {profile.city}</span>
              </div>
            </div>
          )}

          {(profile?.status === 'SUSPENDED' || profile?.status === 'REJECTED') && (
            <div className="glass-panel" style={{
              padding: '32px',
              borderRadius: '24px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              marginBottom: '24px',
              textAlign: 'center',
            }}>
              <AlertTriangle size={40} style={{ color: '#b91c1c', margin: '0 auto 12px' }} />
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#991b1b', marginBottom: '8px' }}>
                Hospital Node {profile.status}
              </h2>
              <p style={{ fontSize: '0.9rem', color: '#7f1d1d', maxWidth: '680px', margin: '0 auto' }}>
                Operational privileges (Inventory, Requests, HITL Approvals, Affiliated Doctors) for this facility have been {profile.status.toLowerCase()} by platform governance. Facility Settings and Audit Trail remain accessible for compliance inspection.
                {profile.reviewerNotes && <span> Reason: &quot;{profile.reviewerNotes}&quot;</span>}
              </p>
            </div>
          )}

          {/* Navigation Tabs */}
          <div
            role="tablist"
            aria-label="Hospital portal sections"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              marginBottom: '24px',
              borderBottom: '1px solid #e2e8f0',
              paddingBottom: '10px',
              overflowX: 'auto',
              maxWidth: '100%',
            }}
          >
            <button
              type="button"
              disabled={profile?.status !== 'APPROVED'}
              title={profile?.status !== 'APPROVED' ? `Locked while hospital status is ${profile?.status}` : undefined}
              onClick={() => profile?.status === 'APPROVED' && setActiveTab('inventory')}
              style={{
                padding: '10px 14px',
                borderRadius: '12px',
                border: 'none',
                background: activeTab === 'inventory' ? 'var(--crimson-primary)' : 'transparent',
                color: profile?.status !== 'APPROVED' ? '#94a3b8' : activeTab === 'inventory' ? '#fff' : 'var(--text-secondary)',
                opacity: profile?.status === 'APPROVED' ? 1 : 0.65,
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: profile?.status === 'APPROVED' ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {profile?.status !== 'APPROVED' ? <Lock size={14} /> : <Package size={16} />}
              <span>Blood Inventory</span>
            </button>

            <button
              type="button"
              disabled={profile?.status !== 'APPROVED'}
              title={profile?.status !== 'APPROVED' ? `Locked while hospital status is ${profile?.status}` : undefined}
              onClick={() => profile?.status === 'APPROVED' && setActiveTab('requests')}
              style={{
                padding: '10px 14px',
                borderRadius: '12px',
                border: 'none',
                background: activeTab === 'requests' ? 'var(--crimson-primary)' : 'transparent',
                color: profile?.status !== 'APPROVED' ? '#94a3b8' : activeTab === 'requests' ? '#fff' : 'var(--text-secondary)',
                opacity: profile?.status === 'APPROVED' ? 1 : 0.65,
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: profile?.status === 'APPROVED' ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {profile?.status !== 'APPROVED' ? <Lock size={14} /> : <Flame size={16} />}
              <span>Emergency Requests</span>
            </button>

            <button
              type="button"
              disabled={profile?.status !== 'APPROVED'}
              title={profile?.status !== 'APPROVED' ? `Locked while hospital status is ${profile?.status}` : undefined}
              onClick={() => profile?.status === 'APPROVED' && setActiveTab('approvals')}
              style={{
                padding: '10px 14px',
                borderRadius: '12px',
                border: 'none',
                background: activeTab === 'approvals' ? 'var(--crimson-primary)' : 'transparent',
                color: profile?.status !== 'APPROVED' ? '#94a3b8' : activeTab === 'approvals' ? '#fff' : 'var(--text-secondary)',
                opacity: profile?.status === 'APPROVED' ? 1 : 0.65,
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: profile?.status === 'APPROVED' ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {profile?.status !== 'APPROVED' ? <Lock size={14} /> : <ShieldCheck size={16} />}
              <span>HITL Approvals</span>
              {profile?.status === 'APPROVED' && pendingHitlCount > 0 && (
                <span
                  style={{
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: '0.7rem',
                    padding: '2px 7px',
                    borderRadius: '999px',
                    fontWeight: 800,
                  }}
                >
                  {pendingHitlCount}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={profile?.status !== 'APPROVED'}
              title={profile?.status !== 'APPROVED' ? `Locked while hospital status is ${profile?.status}` : undefined}
              onClick={() => profile?.status === 'APPROVED' && setActiveTab('doctors')}
              style={{
                padding: '10px 14px',
                borderRadius: '12px',
                border: 'none',
                background: activeTab === 'doctors' ? 'var(--crimson-primary)' : 'transparent',
                color: profile?.status !== 'APPROVED' ? '#94a3b8' : activeTab === 'doctors' ? '#fff' : 'var(--text-secondary)',
                opacity: profile?.status === 'APPROVED' ? 1 : 0.65,
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: profile?.status === 'APPROVED' ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {profile?.status !== 'APPROVED' ? <Lock size={14} /> : <Stethoscope size={16} />}
              <span>Affiliated Doctors</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              style={{
                padding: '10px 14px',
                borderRadius: '12px',
                border: 'none',
                background: activeTab === 'profile' ? 'var(--crimson-primary)' : 'transparent',
                color: activeTab === 'profile' ? '#fff' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <Building2 size={16} />
              <span>Facility Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              style={{
                padding: '10px 14px',
                borderRadius: '12px',
                border: 'none',
                background: activeTab === 'activity' ? 'var(--crimson-primary)' : 'transparent',
                color: activeTab === 'activity' ? '#fff' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <Activity size={16} />
              <span>Audit Trail</span>
            </button>
          </div>

          {/* TAB 1: INVENTORY */}
          {profile?.status === 'APPROVED' && activeTab === 'inventory' && (
            <div>
              {/* Inventory KPI Counters */}
              {summary && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '16px',
                  marginBottom: '24px',
                }}>
                  <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
                    <div style={{ fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                      TOTAL AVAILABLE UNITS
                    </div>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#047857' }}>
                      {summary.totalAvailableUnits ?? 0}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      Across {summary.totalBatches ?? 0} tracked batches
                    </div>
                  </div>

                  <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
                    <div style={{ fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                      LOW STOCK CATEGORIES
                    </div>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#b45309' }}>
                      {summary.lowStockBatches ?? 0}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      Stock at or below 5 units
                    </div>
                  </div>

                  <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
                    <div style={{ fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                      EXPIRING WITHIN 7 DAYS
                    </div>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#e11d48' }}>
                      {summary.expiringSoonBatches ?? 0}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      Requires priority transfusion
                    </div>
                  </div>

                  <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
                    <div style={{ fontSize: '0.80rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                      EXPIRED / QUARANTINED
                    </div>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#64748b' }}>
                      {summary.expiredBatches ?? 0}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      Awaiting biohazard discard
                    </div>
                  </div>
                </div>
              )}

              {/* Action Toolbar */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                marginBottom: '18px',
              }}>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <select
                    value={selectedGroup}
                    onChange={(e) => setSelectedGroup(e.target.value)}
                    style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
                  >
                    <option value="">All Blood Groups</option>
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>

                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
                  >
                    <option value="">All Statuses</option>
                    {INVENTORY_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>{st.label}</option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={() => {
                    setModalError(null);
                    setShowAddBatchModal(true);
                  }}
                  className="btn-primary"
                  style={{
                    padding: '10px 18px',
                    fontSize: '0.86rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <PlusCircle size={16} />
                  <span>Add Inventory Batch</span>
                </button>
              </div>

              {/* Inventory Table */}
              <div className="glass-panel" style={{ borderRadius: '16px', overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto', width: '100%' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '12px 16px' }}>Batch Ref</th>
                      <th style={{ padding: '12px 16px' }}>Blood Group</th>
                      <th style={{ padding: '12px 16px' }}>Component</th>
                      <th style={{ padding: '12px 16px' }}>Available Units</th>
                      <th style={{ padding: '12px 16px' }}>Expiry Date</th>
                      <th style={{ padding: '12px 16px' }}>Storage</th>
                      <th style={{ padding: '12px 16px' }}>Status</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventory.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No inventory batches found matching the selected filters.
                        </td>
                      </tr>
                    ) : (
                      inventory.map((item) => {
                        const statusMeta = INVENTORY_STATUSES.find((s) => s.value === item.status) || INVENTORY_STATUSES[0];
                        return (
                          <tr key={item.inventoryReferenceId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '12px 16px', fontWeight: 700, fontFamily: 'monospace' }}>
                              {item.inventoryReferenceId}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                background: '#fee2e2',
                                color: '#b91c1c',
                                fontWeight: 800,
                                fontSize: '0.80rem',
                              }}>
                                {item.bloodGroup}
                              </span>
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              {item.componentTypeDisplayName || item.componentType}
                            </td>
                            <td style={{ padding: '12px 16px', fontWeight: 800, fontSize: '0.94rem' }}>
                              {item.availableUnits}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              <span style={{ color: item.daysUntilExpiry <= 7 ? '#e11d48' : 'inherit', fontWeight: item.daysUntilExpiry <= 7 ? 700 : 400 }}>
                                {item.expiryDate} {item.daysUntilExpiry <= 7 && `(${item.daysUntilExpiry}d left)`}
                              </span>
                            </td>
                            <td style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontSize: '0.80rem' }}>
                              {item.storageLocation || 'Standard'}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              <span style={{
                                padding: '3px 10px',
                                borderRadius: '8px',
                                fontSize: '0.74rem',
                                fontWeight: 800,
                                background: statusMeta.bg,
                                color: statusMeta.color,
                                border: `1px solid ${statusMeta.border}`,
                              }}>
                                {statusMeta.label}
                              </span>
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: '6px' }}>
                                <button
                                  onClick={() => {
                                    setSelectedBatch(item);
                                    setAdjustForm({ newUnits: item.availableUnits, reason: '' });
                                    setModalError(null);
                                    setShowAdjustModal(true);
                                  }}
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#fff',
                                    fontSize: '0.74rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                  title="Adjust Stock"
                                >
                                  Stock
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedBatch(item);
                                    setStatusForm({ status: item.status, reason: '' });
                                    setModalError(null);
                                    setShowStatusModal(true);
                                  }}
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#fff',
                                    fontSize: '0.74rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                  title="Update Status"
                                >
                                  Status
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedBatch(item);
                                    setDiscardForm({ reason: '' });
                                    setModalError(null);
                                    setShowDiscardModal(true);
                                  }}
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #fecaca',
                                    background: '#fff',
                                    color: '#b91c1c',
                                    fontSize: '0.74rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                  title="Biohazard Discard"
                                >
                                  Discard
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EMERGENCY REQUESTS */}
          {profile?.status === 'APPROVED' && activeTab === 'requests' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
                  Hospital Emergency Blood Requests
                </h3>
                <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {requests.length} requests assigned or linked to {profile.hospitalName}
                </span>
              </div>

              <div className="glass-panel" style={{ borderRadius: '16px', overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto', width: '100%' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '12px 16px' }}>Ticket ID</th>
                      <th style={{ padding: '12px 16px' }}>Patient / Case</th>
                      <th style={{ padding: '12px 16px' }}>Blood Group</th>
                      <th style={{ padding: '12px 16px' }}>Units Required</th>
                      <th style={{ padding: '12px 16px' }}>Priority</th>
                      <th style={{ padding: '12px 16px' }}>Status</th>
                      <th style={{ padding: '12px 16px' }}>Date</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No emergency blood requests linked to this hospital node.
                        </td>
                      </tr>
                    ) : (
                      requests.map((req) => (
                        <tr key={req.ticketId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '12px 16px', fontWeight: 700, fontFamily: 'monospace' }}>
                            {req.ticketId}
                          </td>
                          <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                            {req.patientName}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <span style={{
                              padding: '3px 8px',
                              borderRadius: '6px',
                              background: '#fee2e2',
                              color: '#b91c1c',
                              fontWeight: 800,
                              fontSize: '0.80rem',
                            }}>
                              {req.bloodGroup}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', fontWeight: 700 }}>
                            {req.unitsRequired}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              background: req.priority?.toUpperCase().includes('CRITICAL') ? '#fef2f2' : '#f8fafc',
                              color: req.priority?.toUpperCase().includes('CRITICAL') ? '#b91c1c' : '#475569',
                            }}>
                              {req.priority}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <span style={{
                              padding: '3px 10px',
                              borderRadius: '8px',
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              background: req.status?.includes('Fulfilled') ? '#ecfdf5' : '#fffbeb',
                              color: req.status?.includes('Fulfilled') ? '#047857' : '#b45309',
                            }}>
                              {req.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontSize: '0.80rem' }}>
                            {req.createdAt ? new Date(req.createdAt).toLocaleDateString() : '—'}
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                            <button
                              onClick={() => {
                                setSelectedRequest(req);
                                setRequestStatusForm({ status: req.status || 'Fulfilled', notes: '' });
                                setModalError(null);
                                setShowRequestStatusModal(true);
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                background: '#fff',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Update Status
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FACILITY SETTINGS */}
          {activeTab === 'profile' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '24px' }}>
              {/* Profile Details Panel */}
              <div className="glass-panel" style={{ padding: '28px', borderRadius: '20px' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '18px' }}>
                  Accreditation Credentials
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.88rem' }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.78rem' }}>ESTABLISHMENT NAME</span>
                    <strong>{profile.hospitalName}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.78rem' }}>CLINICAL LICENSE (REG NUMBER)</span>
                    <strong style={{ fontFamily: 'monospace' }}>{profile.regNumber}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.78rem' }}>SYSTEM REFERENCE ID</span>
                    <strong style={{ fontFamily: 'monospace' }}>{profile.hospitalReferenceId}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.78rem' }}>FACILITY TYPE & CITY</span>
                    <span>{profile.hospitalType} • {profile.city}</span>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.78rem' }}>REGISTRATION DATE</span>
                    <span>{profile.registeredAt ? new Date(profile.registeredAt).toLocaleString() : '—'}</span>
                  </div>
                </div>
              </div>

              {/* Editable Contact Info */}
              <div className="glass-panel" style={{ padding: '28px', borderRadius: '20px' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '18px' }}>
                  Operational Contact Settings
                </h3>
                <form onSubmit={handleProfileUpdateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                      Contact Person / Transfusion Officer
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.contactPerson}
                      onChange={(e) => setProfileForm({ ...profileForm, contactPerson: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                      Emergency Dispatch Phone
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                      Physical Establishment Address
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={profileForm.address}
                      onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                    <input
                      type="checkbox"
                      id="bloodBankToggle"
                      checked={profileForm.bloodBankAvailable}
                      onChange={(e) => setProfileForm({ ...profileForm, bloodBankAvailable: e.target.checked })}
                      style={{ width: '18px', height: '18px' }}
                    />
                    <label htmlFor="bloodBankToggle" style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                      Licensed Blood Bank Facility Available On-Site
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isUpdatingProfile}
                    className="btn-primary"
                    style={{
                      padding: '12px',
                      fontSize: '0.88rem',
                      marginTop: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: isUpdatingProfile ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {isUpdatingProfile ? (
                      <>
                        <RefreshCw size={16} className="animate-spin" />
                        <span>Saving Changes...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} />
                        <span>Save Contact Settings</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 4: AUDIT TRAIL */}
          {activeTab === 'activity' && (
            <div className="glass-panel" style={{ padding: '24px', borderRadius: '20px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '16px' }}>
                Hospital Clinical Audit History
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '18px' }}>
                Immutable record of inventory adjustments, status updates, biohazard discards, and profile modifications.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {activity.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    No audit records logged yet for this hospital node.
                  </div>
                ) : (
                  activity.map((act) => (
                    <div
                      key={act.id}
                      style={{
                        padding: '14px 18px',
                        borderRadius: '12px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: '16px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            background: '#e0e7ff',
                            color: '#4338ca',
                          }}>
                            {act.actionType}
                          </span>
                          <strong style={{ fontSize: '0.88rem' }}>{act.targetType}: {act.targetId}</strong>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                          {act.details}
                        </p>
                      </div>

                      <div style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        <div>Operator: <strong>{act.operatorName}</strong></div>
                        <div>{act.createdAt ? new Date(act.createdAt).toLocaleString() : '—'}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 6: AFFILIATED DOCTORS */}
          {profile?.status === 'APPROVED' && activeTab === 'doctors' && (
            <div className="glass-panel" style={{ padding: '24px', borderRadius: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: '0 0 4px 0' }}>
                    Affiliated Clinicians ({doctors.length})
                  </h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                    Verify medical council credentials of doctors registered under <strong>{profile.hospitalName}</strong> before they evaluate donor eligibility.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchTabData}
                  disabled={isLoadingData}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    color: '#334155',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: isLoadingData ? 'not-allowed' : 'pointer',
                  }}
                >
                  <RefreshCw size={14} className={isLoadingData ? 'animate-spin' : ''} />
                  <span>Refresh Doctors</span>
                </button>
              </div>

              {isLoadingData ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                  <div>Loading affiliated clinicians...</div>
                </div>
              ) : doctors.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', background: '#f8fafc', borderRadius: '14px', border: '1px dashed #cbd5e1' }}>
                  <Stethoscope size={36} style={{ color: '#94a3b8', margin: '0 auto 10px' }} />
                  <h4 style={{ margin: '0 0 6px', color: '#334155', fontSize: '1rem', fontWeight: 700 }}>No Affiliated Doctors Registered Yet</h4>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.84rem' }}>
                    Licensed clinicians who select your approved hospital during doctor registration will appear here for credential review.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {doctors.map((doc) => {
                    const isVerified = doc.status === 'VERIFIED';
                    const isSuspended = doc.status === 'SUSPENDED';
                    return (
                      <div
                        key={doc.doctorReferenceId}
                        style={{
                          padding: '18px 20px',
                          borderRadius: '16px',
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '16px',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
                            <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>
                              {doc.fullName}
                            </span>
                            <span style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              padding: '3px 10px',
                              borderRadius: '999px',
                              background: isVerified ? '#ecfdf5' : isSuspended ? '#fef2f2' : '#fffbeb',
                              color: isVerified ? '#047857' : isSuspended ? '#b91c1c' : '#b45309',
                              border: `1px solid ${isVerified ? '#a7f3d0' : isSuspended ? '#fecaca' : '#fde68a'}`,
                            }}>
                              {doc.status}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                            <span>Ref: <strong>{doc.doctorReferenceId}</strong></span>
                            <span>License: <strong>{doc.regNumber}</strong></span>
                            <span>Specialization: <strong>{doc.specialization}</strong></span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                            {doc.email} · {doc.phone}
                            {doc.verifiedAt && ` · Verified ${new Date(doc.verifiedAt).toLocaleString()}`}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {doc.status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDoctorActionNotes('');
                                setDoctorActionError(null);
                                setDoctorActionModal({ action: 'verify', doctor: doc });
                              }}
                              className="btn-primary"
                              style={{ padding: '8px 14px', fontSize: '0.82rem' }}
                            >
                              <CheckCircle2 size={14} />
                              <span>Verify Credentials</span>
                            </button>
                          )}
                          {doc.status !== 'SUSPENDED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDoctorActionNotes('');
                                setDoctorActionError(null);
                                setDoctorActionModal({ action: 'suspend', doctor: doc });
                              }}
                              style={{
                                padding: '8px 14px',
                                fontSize: '0.82rem',
                                borderRadius: '10px',
                                border: '1px solid #fecaca',
                                background: '#fef2f2',
                                color: '#b91c1c',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <XCircle size={14} />
                              <span>Suspend</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: HITL APPROVALS */}
          {profile?.status === 'APPROVED' && activeTab === 'approvals' && (
            <div className="glass-panel" style={{ padding: '24px', borderRadius: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: '0 0 4px 0' }}>
                    Human-in-the-Loop (HITL) Staged Approvals
                  </h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                    Review, confirm, and execute clinical inventory operations staged under MySQL pessimistic row locks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchHitlTickets}
                  disabled={isLoadingHitl}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    color: '#334155',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: isLoadingHitl ? 'not-allowed' : 'pointer',
                  }}
                >
                  <RefreshCw size={14} className={isLoadingHitl ? 'animate-spin' : ''} />
                  <span>Refresh Queue</span>
                </button>
              </div>

              {/* Status Filters */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: `All (${hitlTickets.length})` },
                  { id: 'PENDING', label: `Pending Approval (${hitlTickets.filter((t) => t.status === 'PENDING').length})` },
                  { id: 'EXECUTED', label: `Executed (${hitlTickets.filter((t) => t.status === 'EXECUTED').length})` },
                  { id: 'OTHER', label: `Other (${hitlTickets.filter((t) => !['PENDING', 'EXECUTED'].includes(t.status)).length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHitlStatusFilter(f.id)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      background: hitlStatusFilter === f.id ? 'var(--crimson-primary)' : '#f1f5f9',
                      color: hitlStatusFilter === f.id ? '#fff' : '#475569',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Ticket Cards List */}
              {isLoadingHitl ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                  <div>Loading approval tickets...</div>
                </div>
              ) : hitlError ? (
                <div role="alert" style={{
                  padding: '20px',
                  borderRadius: '12px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <AlertCircle size={18} style={{ flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Unable to Load Approval Queue</div>
                      <div style={{ fontSize: '0.84rem' }}>{hitlError}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={fetchHitlTickets}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: '1px solid #fca5a5',
                      background: '#fff',
                      color: '#991b1b',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                    }}
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {(() => {
                    const filtered = hitlTickets.filter((t) => {
                      if (hitlStatusFilter === 'PENDING') return t.status === 'PENDING';
                      if (hitlStatusFilter === 'EXECUTED') return t.status === 'EXECUTED';
                      if (hitlStatusFilter === 'OTHER') return !['PENDING', 'EXECUTED'].includes(t.status);
                      return true;
                    });

                    if (filtered.length === 0) {
                      return (
                        <div style={{ textAlign: 'center', padding: '48px 20px', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                          <ShieldCheck size={36} style={{ color: '#94a3b8', margin: '0 auto 10px' }} />
                          <h4 style={{ margin: '0 0 6px', color: '#334155', fontSize: '1rem', fontWeight: 700 }}>No approval tickets in this queue</h4>
                          <p style={{ margin: 0, color: '#64748b', fontSize: '0.84rem' }}>
                            When inventory adjustments, batch creations, or status updates are staged by AI or operators, they will appear here for verification.
                          </p>
                        </div>
                      );
                    }

                    return filtered.map((t) => (
                      <HitlTicketCard
                        key={t.ticketReferenceId}
                        ticket={t}
                        onInspect={(ticketToInspect) => setSelectedHitlTicket(ticketToInspect)}
                      />
                    ));
                  })()}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL 1: ADD BATCH */}
      {showAddBatchModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div className="glass-panel" style={{
            background: '#fff',
            borderRadius: '24px',
            padding: '32px',
            maxWidth: '540px',
            width: '100%',
          }}>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, marginBottom: '16px' }}>
              Add Blood Inventory Batch
            </h3>
            {modalError && (
              <div role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', color: '#b91c1c', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{modalError}</span>
              </div>
            )}
            <form onSubmit={handleAddBatchSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>Blood Group</label>
                  <select
                    value={newBatchForm.bloodGroup}
                    onChange={(e) => setNewBatchForm({ ...newBatchForm, bloodGroup: e.target.value })}
                    style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>Available Units</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newBatchForm.units}
                    onChange={(e) => setNewBatchForm({ ...newBatchForm, units: parseInt(e.target.value, 10) })}
                    style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>Blood Component</label>
                <select
                  value={newBatchForm.componentType}
                  onChange={(e) => setNewBatchForm({ ...newBatchForm, componentType: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                >
                  {BLOOD_COMPONENTS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>Collection Date</label>
                  <input
                    type="date"
                    required
                    value={newBatchForm.collectionDate}
                    onChange={(e) => setNewBatchForm({ ...newBatchForm, collectionDate: e.target.value })}
                    style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={newBatchForm.expiryDate}
                    onChange={(e) => setNewBatchForm({ ...newBatchForm, expiryDate: e.target.value })}
                    style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>Storage Location</label>
                <input
                  type="text"
                  placeholder="e.g. Cold Room B, Rack 2"
                  value={newBatchForm.storageLocation}
                  onChange={(e) => setNewBatchForm({ ...newBatchForm, storageLocation: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={isSubmittingModal}
                  onClick={() => { setModalError(null); setShowAddBatchModal(false); }}
                  style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmittingModal} className="btn-primary" style={{ padding: '10px 20px', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}>
                  {isSubmittingModal ? 'Registering...' : 'Register Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADJUST STOCK */}
      {showAdjustModal && selectedBatch && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div className="glass-panel" style={{
            background: '#fff',
            borderRadius: '24px',
            padding: '32px',
            maxWidth: '480px',
            width: '100%',
          }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '8px' }}>
              Adjust Stock Units ({selectedBatch.inventoryReferenceId})
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Current: <strong>{selectedBatch.availableUnits} units</strong> ({selectedBatch.bloodGroup} {selectedBatch.componentType})
            </p>
            {modalError && (
              <div role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', color: '#b91c1c', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleAdjustSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                  New Available Units Count
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={adjustForm.newUnits}
                  onChange={(e) => setAdjustForm({ ...adjustForm, newUnits: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                  Mandatory Audit Justification
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Physical inventory count discrepancy resolved"
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={isSubmittingModal}
                  onClick={() => { setModalError(null); setShowAdjustModal(false); }}
                  style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmittingModal} className="btn-primary" style={{ padding: '10px 20px', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}>
                  {isSubmittingModal ? 'Committing...' : 'Commit Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: UPDATE STATUS */}
      {showStatusModal && selectedBatch && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div className="glass-panel" style={{
            background: '#fff',
            borderRadius: '24px',
            padding: '32px',
            maxWidth: '480px',
            width: '100%',
          }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '8px' }}>
              Update Batch Status ({selectedBatch.inventoryReferenceId})
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Current Status: <strong>{selectedBatch.status}</strong>
            </p>
            {modalError && (
              <div role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', color: '#b91c1c', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleStatusSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                  Target Clinical Status
                </label>
                <select
                  value={statusForm.status}
                  onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                >
                  {INVENTORY_STATUSES.map((st) => (
                    <option key={st.value} value={st.value}>{st.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                  Clinical Note / Reason
                </label>
                <input
                  type="text"
                  placeholder="e.g. Transfused to patient in ICU"
                  value={statusForm.reason}
                  onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={isSubmittingModal}
                  onClick={() => { setModalError(null); setShowStatusModal(false); }}
                  style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmittingModal} className="btn-primary" style={{ padding: '10px 20px', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}>
                  {isSubmittingModal ? 'Saving...' : 'Save Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: BIOHAZARD DISCARD */}
      {showDiscardModal && selectedBatch && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div className="glass-panel" style={{
            background: '#fff',
            borderRadius: '24px',
            padding: '32px',
            maxWidth: '480px',
            width: '100%',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#b91c1c', marginBottom: '10px' }}>
              <Trash2 size={24} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
                Biohazard Discard Protocol
              </h3>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Quarantine and discard batch <strong>{selectedBatch.inventoryReferenceId}</strong> ({selectedBatch.availableUnits} units of {selectedBatch.bloodGroup} {selectedBatch.componentType}). This action will mark units as DISCARDED and record an immutable audit log.
            </p>
            {modalError && (
              <div role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', color: '#b91c1c', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleDiscardSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                  Mandatory Discard Reason
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Expired shelf-life, Hemolyzed specimen, or Container leakage"
                  value={discardForm.reason}
                  onChange={(e) => setDiscardForm({ reason: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={isSubmittingModal}
                  onClick={() => { setModalError(null); setShowDiscardModal(false); }}
                  style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingModal}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#b91c1c',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: isSubmittingModal ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isSubmittingModal ? 'Discarding...' : 'Confirm Biohazard Discard'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: REQUEST STATUS */}
      {showRequestStatusModal && selectedRequest && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div className="glass-panel" style={{
            background: '#fff',
            borderRadius: '24px',
            padding: '32px',
            maxWidth: '480px',
            width: '100%',
          }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '8px' }}>
              Update Emergency Request ({selectedRequest.ticketId})
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Patient: <strong>{selectedRequest.patientName}</strong> • Needed: <strong>{selectedRequest.unitsRequired} units ({selectedRequest.bloodGroup})</strong>
            </p>
            {modalError && (
              <div role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', color: '#b91c1c', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleRequestStatusSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                  Target Fulfillment Status
                </label>
                <select
                  value={requestStatusForm.status}
                  onChange={(e) => setRequestStatusForm({ ...requestStatusForm, status: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                >
                  <option value="Fulfilled">Fulfilled</option>
                  <option value="In Transit">In Transit</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Active Matching">Active Matching</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '4px' }}>
                  Clinical Dispatch Notes
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Dispatched 2 units PRBC via emergency courier"
                  value={requestStatusForm.notes}
                  onChange={(e) => setRequestStatusForm({ ...requestStatusForm, notes: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={isSubmittingModal}
                  onClick={() => { setModalError(null); setShowRequestStatusModal(false); }}
                  style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmittingModal} className="btn-primary" style={{ padding: '10px 20px', cursor: isSubmittingModal ? 'not-allowed' : 'pointer' }}>
                  {isSubmittingModal ? 'Saving...' : 'Save Request Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedHitlTicket && (
        <HitlApprovalModal
          ticket={selectedHitlTicket}
          onClose={() => setSelectedHitlTicket(null)}
          onActionComplete={handleHitlActionComplete}
        />
      )}

      {/* MODAL: AFFILIATED DOCTOR VERIFICATION / SUSPENSION */}
      {doctorActionModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div className="glass-panel" style={{
            background: '#fff',
            borderRadius: '24px',
            padding: '28px',
            maxWidth: '480px',
            width: '100%',
          }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '8px' }}>
              {doctorActionModal.action === 'verify'
                ? 'Verify Affiliated Doctor Credentials'
                : 'Suspend Affiliated Doctor'}
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.5 }}>
              <strong>{doctorActionModal.doctor.fullName}</strong> ({doctorActionModal.doctor.doctorReferenceId}) · License{' '}
              <strong>{doctorActionModal.doctor.regNumber}</strong>
            </p>
            <form onSubmit={handleDoctorActionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.80rem', fontWeight: 700, marginBottom: '6px' }}>
                  {doctorActionModal.action === 'verify' ? 'Credential Verification Notes' : 'Suspension Reason'}
                </label>
                <textarea
                  rows={3}
                  required={doctorActionModal.action === 'suspend'}
                  placeholder={
                    doctorActionModal.action === 'verify'
                      ? 'e.g. Medical council registration and hospital privileges verified.'
                      : 'Enter reason for suspending practicing verification privileges...'
                  }
                  value={doctorActionNotes}
                  onChange={(e) => setDoctorActionNotes(e.target.value)}
                  style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontFamily: 'inherit' }}
                />
              </div>

              {doctorActionError && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#b91c1c',
                    fontSize: '0.84rem',
                    lineHeight: 1.5,
                  }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{doctorActionError}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setDoctorActionModal(null);
                    setDoctorActionNotes('');
                    setDoctorActionError(null);
                  }}
                  style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDoctorAction}
                  className="btn-primary"
                  style={{
                    padding: '10px 18px',
                    cursor: isSubmittingDoctorAction ? 'wait' : 'pointer',
                    background: doctorActionModal.action === 'suspend' ? '#b91c1c' : undefined,
                  }}
                >
                  {isSubmittingDoctorAction
                    ? 'Saving...'
                    : doctorActionModal.action === 'verify'
                      ? 'Confirm Verification'
                      : 'Confirm Suspension'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
