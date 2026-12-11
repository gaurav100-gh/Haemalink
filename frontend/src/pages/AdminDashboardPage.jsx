import { useState, useEffect } from 'react';
import { apiService, getAccessToken } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Lock,
  Unlock,
  RefreshCw,
  Building2,
  Stethoscope,
  Users,
  Droplet,
  FileText,
  Sliders,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ArrowRight,
  Eye,
  EyeOff,
  Activity,
  Layers,
  Sparkles,
  Search,
  Filter,
  Ban,
  RotateCcw,
  Info,
  Calendar,
  MapPin,
  Mail,
  Phone,
  User,
  FileCheck2,
  Award,
  History,
  Copy,
  Check,
  Flame,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Download,
  CalendarRange,
  Boxes,
  Trash2,
  Plus,
  AlertCircle,
  Edit3,
} from 'lucide-react';
import HitlTicketCard from '../components/HitlTicketCard';
import HitlApprovalModal from '../components/HitlApprovalModal';

function describeError(err) {
  if (err && err.status === 401) {
    return 'Your Super Admin session has expired or is invalid. Please sign in again.';
  }
  if (err && err.status === 403) {
    return err.message || 'Access denied. Super Administrator (ROLE_ADMIN) privileges are required.';
  }
  if (err && err.message) {
    return err.message;
  }
  return 'Unable to reach the backend services. Please verify that the Spring Boot server is running.';
}

function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function renderDistributionBars(items, total, barColor = 'var(--crimson-primary)', emptyMessage = 'No distribution records available.') {
  if (!items || items.length === 0) {
    return (
      <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.80rem' }}>
        {emptyMessage}
      </div>
    );
  }
  const safeTotal = total > 0 ? total : items.reduce((sum, i) => sum + (Number(i.count) || 0), 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {items.map((item, idx) => {
        const count = Number(item.count) || 0;
        const percentage = safeTotal > 0 ? Math.round((count / safeTotal) * 100) : 0;
        return (
          <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.80rem' }}>
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{item.label || 'Unspecified'}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: 800, color: '#0f172a' }}>{count.toLocaleString()}</span>
                <span style={{ fontSize: '0.72rem', color: '#64748b', minWidth: '32px', textAlign: 'right' }}>{percentage}%</span>
              </div>
            </div>
            <div style={{ height: '7px', backgroundColor: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(percentage, 100)}%`,
                  backgroundColor: barColor,
                  borderRadius: '4px',
                  transition: 'width 0.4s ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const HOSPITAL_STATUS_META = {
  PENDING: { label: 'Pending Review', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  APPROVED: { label: 'Approved', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
  REJECTED: { label: 'Rejected', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  SUSPENDED: { label: 'Suspended', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
};

function HospitalStatusBadge({ status }) {
  const meta = HOSPITAL_STATUS_META[status] || HOSPITAL_STATUS_META.PENDING;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '3px 10px',
      borderRadius: '8px',
      backgroundColor: meta.bg,
      color: meta.color,
      border: `1px solid ${meta.border}`,
      fontSize: '0.74rem',
      fontWeight: 700,
    }}>
      {meta.label}
    </span>
  );
}

const DOCTOR_STATUS_META = {
  PENDING: { label: 'Pending Verification', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  VERIFIED: { label: 'Verified Clinician', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
  SUSPENDED: { label: 'Suspended', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
};

function DoctorStatusBadge({ status }) {
  const meta = DOCTOR_STATUS_META[status] || DOCTOR_STATUS_META.PENDING;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '3px 10px',
      borderRadius: '8px',
      backgroundColor: meta.bg,
      color: meta.color,
      border: `1px solid ${meta.border}`,
      fontSize: '0.74rem',
      fontWeight: 700,
    }}>
      {meta.label}
    </span>
  );
}

const DONOR_MEDICAL_STATUS_META = {
  UNVERIFIED: { label: 'Unverified', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
  APPROVED: { label: 'Approved (Eligible)', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
  DEFERRED: { label: 'Deferred for Re-check', color: '#6d28d9', bg: '#f5f3ff', border: '#ddd6fe' },
  REJECTED: { label: 'Rejected', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
};

function DonorMedicalStatusBadge({ status }) {
  const meta = DONOR_MEDICAL_STATUS_META[status] || DONOR_MEDICAL_STATUS_META.UNVERIFIED;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '3px 10px',
      borderRadius: '8px',
      backgroundColor: meta.bg,
      color: meta.color,
      border: `1px solid ${meta.border}`,
      fontSize: '0.74rem',
      fontWeight: 700,
    }}>
      {meta.label}
    </span>
  );
}

function DonorAvailabilityBadge({ status }) {
  let bg = '#f8fafc';
  let color = '#475569';
  let border = '#e2e8f0';
  if (status === 'Available Now') {
    bg = '#ecfdf5';
    color = '#047857';
    border = '#a7f3d0';
  } else if (status === 'Available this Weekend') {
    bg = '#eff6ff';
    color = '#1d4ed8';
    border = '#bfdbfe';
  } else if (status === 'Temporarily Unavailable') {
    bg = '#fffbeb';
    color = '#b45309';
    border = '#fde68a';
  }
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '2px 8px',
      borderRadius: '6px',
      backgroundColor: bg,
      color: color,
      border: `1px solid ${border}`,
      fontSize: '0.72rem',
      fontWeight: 600,
    }}>
      {status || 'Unknown'}
    </span>
  );
}

function BloodRequestStatusBadge({ status }) {
  let bg = '#fffbeb';
  let color = '#b45309';
  let border = '#fde68a';
  if (status === 'Fulfilled') {
    bg = '#ecfdf5';
    color = '#047857';
    border = '#a7f3d0';
  } else if (status === 'Cancelled') {
    bg = '#f1f5f9';
    color = '#475569';
    border = '#cbd5e1';
  }
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '3px 10px',
      borderRadius: '8px',
      backgroundColor: bg,
      color: color,
      border: `1px solid ${border}`,
      fontSize: '0.74rem',
      fontWeight: 700,
    }}>
      {status || 'Active Matching'}
    </span>
  );
}

function BloodRequestPriorityBadge({ priority }) {
  const isCritical = priority && priority.toUpperCase().includes('CRITICAL');
  const isUrgent = priority && priority.toUpperCase().includes('URGENT');

  let bg = '#f8fafc';
  let color = '#475569';
  let border = '#e2e8f0';

  if (isCritical) {
    bg = '#fee2e2';
    color = '#b91c1c';
    border = '#fca5a5';
  } else if (isUrgent) {
    bg = '#fff7ed';
    color = '#c2410c';
    border = '#fdba74';
  }

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '2px 8px',
      borderRadius: '6px',
      backgroundColor: bg,
      color: color,
      border: `1px solid ${border}`,
      fontSize: '0.72rem',
      fontWeight: 800,
    }}>
      {isCritical && <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#b91c1c', display: 'inline-block' }} />}
      {priority || 'Standard'}
    </span>
  );
}

function AuditActionBadge({ action }) {
  if (!action) return null;
  const act = action.toUpperCase();

  let bg = '#f8fafc';
  let color = '#475569';
  let border = '#e2e8f0';

  if (act.includes('APPROVE') || act.includes('VERIFY') || act.includes('REINSTATE')) {
    bg = '#ecfdf5';
    color = '#047857';
    border = '#a7f3d0';
  } else if (act.includes('SUSPEND')) {
    bg = '#fffbeb';
    color = '#b45309';
    border = '#fde68a';
  } else if (act.includes('REJECT') || act.includes('CANCEL')) {
    bg = '#fef2f2';
    color = '#b91c1c';
    border = '#fecaca';
  } else if (act.includes('REVEAL')) {
    bg = '#faf5ff';
    color = '#7e22ce';
    border = '#e9d5ff';
  } else if (act.includes('REQUEST') || act.includes('UPDATE')) {
    bg = '#eff6ff';
    color = '#1d4ed8';
    border = '#bfdbfe';
  } else if (act.includes('SETTING')) {
    bg = '#f1f5f9';
    color = '#334155';
    border = '#cbd5e1';
  }

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '3px 9px',
      borderRadius: '8px',
      backgroundColor: bg,
      color: color,
      border: `1px solid ${border}`,
      fontSize: '0.72rem',
      fontWeight: 700,
      letterSpacing: '0.02em',
      whiteSpace: 'nowrap',
    }}>
      {action}
    </span>
  );
}

function AuditTargetBadge({ targetType }) {
  let bg = '#f8fafc';
  let color = '#64748b';
  let border = '#e2e8f0';
  const t = (targetType || '').toUpperCase();

  if (t === 'HOSPITAL') {
    bg = '#f0fdf4';
    color = '#15803d';
    border = '#bbf7d0';
  } else if (t === 'DOCTOR') {
    bg = '#eff6ff';
    color = '#1d4ed8';
    border = '#bfdbfe';
  } else if (t === 'DONOR') {
    bg = '#fdf2f8';
    color = '#be185d';
    border = '#fbcfe8';
  } else if (t === 'BLOOD_REQUEST') {
    bg = '#fff1f2';
    color = '#be123c';
    border = '#fecdd3';
  } else if (t === 'PLATFORM_SETTING') {
    bg = '#f8fafc';
    color = '#475569';
    border = '#cbd5e1';
  } else if (t === 'INVENTORY') {
    bg = '#fff1f2';
    color = '#e11d48';
    border = '#fecdd3';
  }

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '2px 8px',
      borderRadius: '6px',
      backgroundColor: bg,
      color: color,
      border: `1px solid ${border}`,
      fontSize: '0.70rem',
      fontWeight: 700,
      letterSpacing: '0.03em',
      whiteSpace: 'nowrap',
    }}>
      {targetType || 'SYSTEM'}
    </span>
  );
}

const INVENTORY_STATUS_META = {
  AVAILABLE: { label: 'Available for Transfusion', shortLabel: 'Available', color: '#15803d', bg: '#f0fdf4', border: '#bbf7d0' },
  RESERVED: { label: 'Reserved for Cross-Match', shortLabel: 'Reserved', color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
  EXPIRED: { label: 'Expired', shortLabel: 'Expired', color: '#b91c1c', bg: '#fef2f2', border: '#fecaca' },
  TRANSFUSED: { label: 'Transfused / Issued', shortLabel: 'Transfused', color: '#7e22ce', bg: '#faf5ff', border: '#e9d5ff' },
  DISCARDED: { label: 'Discarded (Biohazard)', shortLabel: 'Discarded', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
};

function InventoryStatusBadge({ status, isExpired }) {
  const effectiveKey = (isExpired && status === 'AVAILABLE') ? 'EXPIRED' : (status || 'AVAILABLE');
  const meta = INVENTORY_STATUS_META[effectiveKey] || INVENTORY_STATUS_META.AVAILABLE;
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '3px 10px',
      borderRadius: '8px',
      backgroundColor: meta.bg,
      color: meta.color,
      border: `1px solid ${meta.border}`,
      fontSize: '0.74rem',
      fontWeight: 700,
    }}>
      {meta.shortLabel}
    </span>
  );
}

const COMPONENT_DISPLAY_NAMES = {
  WHOLE_BLOOD: 'Whole Blood',
  PRBC: 'Packed Red Blood Cells (PRBC)',
  PLATELETS: 'Platelets',
  PLASMA: 'Fresh Frozen Plasma (FFP)',
};

const SETTINGS_METADATA = {
  emergency_broadcast_mode: {
    title: 'Emergency Alert Scope & Broadcast Mode',
    icon: Flame,
    category: 'EMERGENCY DISPATCH',
    type: 'CHOICE',
    impactText: 'Determines the geographical dispatch perimeter when hospitals trigger critical or STAT emergency blood requests.',
    options: [
      {
        value: 'REGIONAL',
        label: 'Regional Alert Dispatch',
        badgeLabel: 'REGIONAL',
        description: 'Directs urgent shortage notifications exclusively to registered donors and clinical centers within the requesting hospital\'s municipal radius.',
        badgeBg: '#eff6ff',
        badgeColor: '#1d4ed8',
        badgeBorder: '#bfdbfe',
      },
      {
        value: 'NATIONAL',
        label: 'National Crisis Broadcast',
        badgeLabel: 'NATIONAL CRISIS',
        description: 'Elevates emergency broadcasts nationwide across all verified donors and healthcare networks regardless of district. Intended for mass casualties, civil emergencies, or rare phenotype shortages.',
        badgeBg: '#fee2e2',
        badgeColor: '#b91c1c',
        badgeBorder: '#fca5a5',
      },
    ],
  },
  donor_registration_open: {
    title: 'Volunteer Donor Registration Gate',
    icon: Users,
    category: 'REGISTRATION GATEWAYS',
    type: 'BOOLEAN',
    impactText: 'Controls whether public volunteers can submit new donor profiles via the public donor registration portal.',
    trueLabel: 'OPEN & ACCEPTING DONORS',
    falseLabel: 'PAUSED / REGISTRATION RESTRICTED',
    trueDesc: 'Public donor registration is active. Community volunteers can sign up and will enter the medical verification queue.',
    falseDesc: 'The public donor registration form displays a temporary intake pause notice. Existing donors remain unaffected.',
  },
  doctor_registration_open: {
    title: 'Doctor & Clinician Credential Intake Gate',
    icon: Stethoscope,
    category: 'REGISTRATION GATEWAYS',
    type: 'BOOLEAN',
    impactText: 'Controls whether licensed medical doctors can apply and submit medical council registration credentials.',
    trueLabel: 'OPEN FOR ONBOARDING',
    falseLabel: 'CLOSED / CREDENTIAL INTAKE SUSPENDED',
    trueDesc: 'Licensed medical officers can submit credentials for administrative verification.',
    falseDesc: 'New physician onboarding is suspended. Existing verified doctors retain full verification queue access.',
  },
  hospital_registration_open: {
    title: 'Hospital & Healthcare Partner Intake Gate',
    icon: Building2,
    category: 'REGISTRATION GATEWAYS',
    type: 'BOOLEAN',
    impactText: 'Controls whether new hospitals and trauma facilities can submit clinical establishment licenses for review.',
    trueLabel: 'OPEN FOR FACILITY ACCREDITATION',
    falseLabel: 'CLOSED / ONBOARDING PAUSED',
    trueDesc: 'Hospitals can register license details and await Super Admin accreditation review.',
    falseDesc: 'New healthcare facility onboarding is halted. Approved hospitals continue normal blood dispatch.',
  },
  maintenance_mode: {
    title: 'System-Wide Operational Maintenance Mode',
    icon: ShieldAlert,
    category: 'SYSTEM INTEGRITY',
    type: 'BOOLEAN',
    impactText: 'Emergency maintenance lockdown switch. Signals operational pause across public interfaces.',
    trueLabel: 'MAINTENANCE LOCKDOWN ACTIVE',
    falseLabel: 'NORMAL OPERATIONS (Online)',
    trueDesc: 'Public portals display scheduled maintenance status. Non-emergency forms are restricted; administrative console remains operational.',
    falseDesc: 'Standard production runtime. All public APIs, registrations, matching pipelines, and hospital consoles operate freely.',
  },
};

export default function AdminDashboardPage({ onNavigate }) {
  const { currentUser, isLoadingAuth, logout, isSuperAdmin } = useAuth();

  // In-memory session management
  const [operatorName, setOperatorName] = useState(currentUser?.fullName || currentUser?.username || 'Super Admin');
  const [isUnlocked, setIsUnlocked] = useState(false);

  // Sync operatorName and isUnlocked when authenticated as ROLE_ADMIN via JWT
  useEffect(() => {
    if (currentUser && isSuperAdmin() && !currentUser.passwordChangeRequired) {
      setIsUnlocked(true);
      const name = currentUser.fullName || currentUser.username || 'Super Admin';
      setOperatorName(name);
    } else {
      setIsUnlocked(false);
    }
  }, [currentUser, isSuperAdmin]);

  // Navigation tabs
  const [activeTab, setActiveTab] = useState('overview');

  // Overview stats state
  const [stats, setStats] = useState(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState(null);
  const [authError, setAuthError] = useState(null);

  /* -------------------------------------------------------------------------
   * Hospital Management State (Stage 2)
   * ------------------------------------------------------------------------- */
  const [hospitals, setHospitals] = useState([]);
  const [isLoadingHospitals, setIsLoadingHospitals] = useState(false);
  const [hospitalError, setHospitalError] = useState(null);
  const [hospitalSuccess, setHospitalSuccess] = useState(null);
  const [hospitalFilter, setHospitalFilter] = useState('ALL');
  const [hospitalSearch, setHospitalSearch] = useState('');

  const [reviewHospital, setReviewHospital] = useState(null);
  const [reviewDecision, setReviewDecision] = useState('APPROVED');
  const [reviewNotes, setReviewNotes] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState(null);

  const [actionDialog, setActionDialog] = useState(null);
  const [actionReason, setActionReason] = useState('');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [actionError, setActionError] = useState(null);

  const [detailsHospital, setDetailsHospital] = useState(null);

  /* -------------------------------------------------------------------------
   * Doctor Management State (Stage 3)
   * ------------------------------------------------------------------------- */
  const [doctors, setDoctors] = useState([]);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false);
  const [doctorError, setDoctorError] = useState(null);
  const [doctorSuccess, setDoctorSuccess] = useState(null);
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [doctorSearch, setDoctorSearch] = useState('');

  const [verifyDoctorModal, setVerifyDoctorModal] = useState(null);
  const [verifyDoctorNotes, setVerifyDoctorNotes] = useState('');
  const [isSubmittingDoctorVerify, setIsSubmittingDoctorVerify] = useState(false);
  const [verifyDoctorError, setVerifyDoctorError] = useState(null);

  const [doctorActionDialog, setDoctorActionDialog] = useState(null);
  const [doctorActionReason, setDoctorActionReason] = useState('');
  const [isSubmittingDoctorAction, setIsSubmittingDoctorAction] = useState(false);
  const [doctorActionError, setDoctorActionError] = useState(null);

  const [detailsDoctor, setDetailsDoctor] = useState(null);

  /* -------------------------------------------------------------------------
   * Donor Management State (Stage 4)
   * ------------------------------------------------------------------------- */
  const [donors, setDonors] = useState([]);
  const [isLoadingDonors, setIsLoadingDonors] = useState(false);
  const [donorError, setDonorError] = useState(null);
  const [donorSuccess, setDonorSuccess] = useState(null);
  const [donorFilter, setDonorFilter] = useState('ALL');
  const [donorSearch, setDonorSearch] = useState('');

  const [revealedContacts, setRevealedContacts] = useState({});
  const [revealModalDonor, setRevealModalDonor] = useState(null);
  const [revealReason, setRevealReason] = useState('');
  const [isSubmittingReveal, setIsSubmittingReveal] = useState(false);
  const [revealError, setRevealError] = useState(null);
  const [justRevealedDonor, setJustRevealedDonor] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  const [historyModalDonor, setHistoryModalDonor] = useState(null);
  const [historyEvents, setHistoryEvents] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState(null);

  const [detailsDonor, setDetailsDonor] = useState(null);

  /* -------------------------------------------------------------------------
   * Blood Request Management State (Stage 5)
   * ------------------------------------------------------------------------- */
  const [bloodRequests, setBloodRequests] = useState([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [requestError, setRequestError] = useState(null);
  const [requestSuccess, setRequestSuccess] = useState(null);
  const [requestFilter, setRequestFilter] = useState('ALL');
  const [requestSearch, setRequestSearch] = useState('');

  const [triageModalRequest, setTriageModalRequest] = useState(null);
  const [targetStatus, setTargetStatus] = useState('Active Matching');
  const [targetPriority, setTargetPriority] = useState('CRITICAL - STAT (Immediate)');
  const [triageNotes, setTriageNotes] = useState('');
  const [confirmSensitiveAction, setConfirmSensitiveAction] = useState(false);
  const [isSubmittingTriage, setIsSubmittingTriage] = useState(false);
  const [triageError, setTriageError] = useState(null);

  const [detailsRequest, setDetailsRequest] = useState(null);

  /* -------------------------------------------------------------------------
   * Audit Logs State (Stage 6)
   * ------------------------------------------------------------------------- */
  const [auditLogs, setAuditLogs] = useState([]);
  const [isLoadingAuditLogs, setIsLoadingAuditLogs] = useState(false);
  const [auditLogError, setAuditLogError] = useState(null);
  const [auditTargetFilter, setAuditTargetFilter] = useState('ALL');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [auditOperatorFilter, setAuditOperatorFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [viewLogModal, setViewLogModal] = useState(null);
  const [copiedLogDetails, setCopiedLogDetails] = useState(false);
  const auditPageSize = 15;

  const fetchAuditLogs = async () => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingAuditLogs(true);
    setAuditLogError(null);
    try {
      const res = await apiService.getAdminAuditLogs(null);
      if (res && res.data) {
        setAuditLogs(Array.isArray(res.data) ? res.data : []);
      } else {
        setAuditLogs([]);
      }
    } catch (err) {
      setAuditLogError(describeError(err));
    } finally {
      setIsLoadingAuditLogs(false);
    }
  };

  /* -------------------------------------------------------------------------
   * Platform Settings State (Stage 7)
   * ------------------------------------------------------------------------- */
  const [settings, setSettings] = useState([]);
  const [isLoadingSettings, setIsLoadingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState(null);
  const [settingsSuccess, setSettingsSuccess] = useState(null);

  // Settings Action Modal
  const [settingActionDialog, setSettingActionDialog] = useState(null);
  const [settingNote, setSettingNote] = useState('');
  const [confirmSettingChange, setConfirmSettingChange] = useState(false);
  const [isSubmittingSetting, setIsSubmittingSetting] = useState(false);
  const [settingMutationError, setSettingMutationError] = useState(null);

  const fetchSettings = async () => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingSettings(true);
    setSettingsError(null);
    try {
      const res = await apiService.getAdminSettings(null);
      if (res && res.data) {
        setSettings(Array.isArray(res.data) ? res.data : []);
      } else {
        setSettings([]);
      }
    } catch (err) {
      setSettingsError(describeError(err));
    } finally {
      setIsLoadingSettings(false);
    }
  };

  /* -------------------------------------------------------------------------
   * Reports & Analytics State (Phase 3.3 Stage 2)
   * ------------------------------------------------------------------------- */
  const [analyticsSummary, setAnalyticsSummary] = useState(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState(null);
  const [analyticsStartDate, setAnalyticsStartDate] = useState('');
  const [analyticsEndDate, setAnalyticsEndDate] = useState('');
  const [analyticsDomainFilter, setAnalyticsDomainFilter] = useState('ALL');
  const [exportNotice, setExportNotice] = useState(null);

  const fetchAnalytics = async (datesOverride) => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingAnalytics(true);
    setAnalyticsError(null);
    try {
      const dates = datesOverride !== undefined ? datesOverride : {
        startDate: analyticsStartDate || undefined,
        endDate: analyticsEndDate || undefined,
      };
      const res = await apiService.getAdminAnalyticsSummary(null, dates);
      if (res && res.data) {
        setAnalyticsSummary(res.data);
      } else {
        setAnalyticsSummary(null);
      }
    } catch (err) {
      setAnalyticsError(describeError(err));
    } finally {
      setIsLoadingAnalytics(false);
    }
  };

  const handleApplyDateFilter = (e) => {
    if (e) e.preventDefault();
    fetchAnalytics({
      startDate: analyticsStartDate || undefined,
      endDate: analyticsEndDate || undefined,
    });
  };

  const handleResetDateFilter = () => {
    setAnalyticsStartDate('');
    setAnalyticsEndDate('');
    fetchAnalytics({ startDate: undefined, endDate: undefined });
  };

  const handleExportJSON = () => {
    if (!analyticsSummary) return;
    const exportData = {
      title: 'HaemaLink Administrative Analytics Report',
      exportedAt: new Date().toISOString(),
      dateRange: {
        startDate: analyticsStartDate || 'All-Time',
        endDate: analyticsEndDate || 'All-Time',
      },
      privacyNote: 'Aggregated clinical & operational telemetry only. Zero personal identifiable information (PII).',
      data: analyticsSummary,
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `haemalink-analytics-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportNotice('Aggregated analytics exported successfully as JSON. Zero PII included.');
    setTimeout(() => setExportNotice(null), 5000);
  };

  const handleExportCSV = () => {
    if (!analyticsSummary) return;
    const { donorAnalytics, requestAnalytics, hospitalAnalytics, doctorAnalytics } = analyticsSummary;
    const rows = [
      ['# HAEMALINK ADMINISTRATIVE ANALYTICS EXPORT'],
      [`# Exported At: ${new Date().toISOString()}`],
      [`# Filter Range: ${analyticsStartDate || 'All-Time'} to ${analyticsEndDate || 'All-Time'}`],
      ['# Privacy Safeguard: Aggregate telemetry only. Strictly zero PII.'],
      [],
      ['SECTION', 'METRIC', 'COUNT_OR_VALUE'],
      ['Donors', 'Total Registered Donors', donorAnalytics?.totalDonors || 0],
      ['Donors', 'Approved (Medically Verified)', donorAnalytics?.approvedDonors || 0],
      ['Donors', 'Unverified (Awaiting Review)', donorAnalytics?.unverifiedDonors || 0],
      ['Donors', 'Deferred (Re-check Requested)', donorAnalytics?.deferredDonors || 0],
      ['Donors', 'Rejected (Ineligible)', donorAnalytics?.rejectedDonors || 0],
      ['Requests', 'Total Blood Requests', requestAnalytics?.totalRequests || 0],
      ['Requests', 'Fulfilled Requests', requestAnalytics?.fulfilledRequests || 0],
      ['Requests', 'Pending / Active Matching', requestAnalytics?.pendingRequests || 0],
      ['Requests', 'STAT Critical Urgency', requestAnalytics?.criticalRequests || 0],
      ['Requests', 'Cancelled Requests', requestAnalytics?.cancelledRequests || 0],
      ['Requests', 'Total Units Required', requestAnalytics?.totalUnitsRequired || 0],
      ['Hospitals', 'Total Partner Facilities', hospitalAnalytics?.totalHospitals || 0],
      ['Hospitals', 'Approved / Accredited', hospitalAnalytics?.approvedHospitals || 0],
      ['Hospitals', 'Pending License Review', hospitalAnalytics?.pendingHospitals || 0],
      ['Hospitals', 'Suspended Facilities', hospitalAnalytics?.suspendedHospitals || 0],
      ['Hospitals', 'Rejected Applications', hospitalAnalytics?.rejectedHospitals || 0],
      ['Doctors', 'Total Medical Clinicians', doctorAnalytics?.totalDoctors || 0],
      ['Doctors', 'Verified Credentials', doctorAnalytics?.verifiedDoctors || 0],
      ['Doctors', 'Pending Credential Review', doctorAnalytics?.pendingDoctors || 0],
      ['Doctors', 'Suspended Credentials', doctorAnalytics?.suspendedDoctors || 0],
      [],
      ['GROUP_TYPE', 'CATEGORY', 'LABEL', 'COUNT'],
    ];

    (donorAnalytics?.donorsByBloodGroup || []).forEach(g => {
      rows.push(['Donors', 'Blood Group', g.label, g.count]);
    });
    (donorAnalytics?.donorsByCity || []).forEach(g => {
      rows.push(['Donors', 'City', g.label, g.count]);
    });
    (donorAnalytics?.donorsByAvailability || []).forEach(g => {
      rows.push(['Donors', 'Availability Status', g.label, g.count]);
    });
    (requestAnalytics?.requestsByStatus || []).forEach(g => {
      rows.push(['Requests', 'Status', g.label, g.count]);
    });
    (requestAnalytics?.requestsByBloodGroup || []).forEach(g => {
      rows.push(['Requests', 'Blood Group Demand', g.label, g.count]);
    });
    (hospitalAnalytics?.hospitalsByType || []).forEach(g => {
      rows.push(['Hospitals', 'Facility Type', g.label, g.count]);
    });
    (doctorAnalytics?.doctorsBySpecialization || []).forEach(g => {
      rows.push(['Doctors', 'Specialization', g.label, g.count]);
    });

    const csvContent = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `haemalink-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportNotice('Aggregated analytics exported successfully as CSV. Zero PII included.');
    setTimeout(() => setExportNotice(null), 5000);
  };

  /* -------------------------------------------------------------------------
   * Blood Bank Inventory State (Phase 3.3 Stage 4)
   * ------------------------------------------------------------------------- */
  const [inventoryList, setInventoryList] = useState([]);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);
  const [inventoryError, setInventoryError] = useState(null);
  const [inventorySuccess, setInventorySuccess] = useState(null);

  const [inventorySummary, setInventorySummary] = useState(null);
  const [isLoadingInventorySummary, setIsLoadingInventorySummary] = useState(false);
  const [expiryAlerts, setExpiryAlerts] = useState([]);
  const [lowStockAlerts, setLowStockAlerts] = useState([]);

  // Inventory Filters
  const [inventoryHospitalFilter, setInventoryHospitalFilter] = useState('ALL');
  const [inventoryBloodGroupFilter, setInventoryBloodGroupFilter] = useState('ALL');
  const [inventoryComponentFilter, setInventoryComponentFilter] = useState('ALL');
  const [inventoryStatusFilter, setInventoryStatusFilter] = useState('ALL');
  const [inventoryExpiryFilter, setInventoryExpiryFilter] = useState('ALL');
  const [inventorySearchQuery, setInventorySearchQuery] = useState('');

  // Modals
  const [showCreateInventoryModal, setShowCreateInventoryModal] = useState(false);
  const [stockAdjustmentModal, setStockAdjustmentModal] = useState(null);
  const [statusChangeModal, setStatusChangeModal] = useState(null);
  const [discardModal, setDiscardModal] = useState(null);
  const [selectedInventory, setSelectedInventory] = useState(null);

  // Create Form State
  const [createInvHospitalRef, setCreateInvHospitalRef] = useState('');
  const [createInvBloodGroup, setCreateInvBloodGroup] = useState('O+');
  const [createInvComponentType, setCreateInvComponentType] = useState('WHOLE_BLOOD');
  const [createInvUnits, setCreateInvUnits] = useState(10);
  const [createInvCollectionDate, setCreateInvCollectionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [createInvExpiryDate, setCreateInvExpiryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 35);
    return d.toISOString().slice(0, 10);
  });
  const [createInvStorageLocation, setCreateInvStorageLocation] = useState('');
  const [isSubmittingInventory, setIsSubmittingInventory] = useState(false);
  const [createInventoryError, setCreateInventoryError] = useState(null);

  // Stock Adjustment Form State
  const [adjustUnits, setAdjustUnits] = useState(0);
  const [adjustReason, setAdjustReason] = useState('');
  const [isSubmittingAdjustment, setIsSubmittingAdjustment] = useState(false);
  const [adjustmentError, setAdjustmentError] = useState(null);

  // Status Change Form State
  const [targetInventoryStatus, setTargetInventoryStatus] = useState('AVAILABLE');
  const [statusReason, setStatusReason] = useState('');
  const [isSubmittingStatusChange, setIsSubmittingStatusChange] = useState(false);
  const [statusChangeError, setStatusChangeError] = useState(null);

  // Discard Form State
  const [discardReason, setDiscardReason] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isSubmittingDiscard, setIsSubmittingDiscard] = useState(false);
  const [discardError, setDiscardError] = useState(null);

  /* -------------------------------------------------------------------------
   * Human-in-the-Loop (HITL) Approvals State (Phase 5.3 Stage 5)
   * ------------------------------------------------------------------------- */
  const [hitlTickets, setHitlTickets] = useState([]);
  const [isLoadingHitl, setIsLoadingHitl] = useState(false);
  const [hitlError, setHitlError] = useState(null);
  const [hitlSuccess, setHitlSuccess] = useState(null);
  const [hitlStatusFilter, setHitlStatusFilter] = useState('ALL');
  const [selectedHitlTicket, setSelectedHitlTicket] = useState(null);

  const fetchHitlTickets = async (statusOverride) => {
    setIsLoadingHitl(true);
    setHitlError(null);
    try {
      const filter = statusOverride !== undefined ? statusOverride : hitlStatusFilter;
      const statusParam = filter === 'ALL' ? undefined : filter;
      const res = await apiService.getAdminHitlTickets(statusParam);
      setHitlTickets(res?.data || []);
    } catch (err) {
      setHitlError(describeError(err));
    } finally {
      setIsLoadingHitl(false);
    }
  };

  const handleHitlActionComplete = (updatedTicket) => {
    setHitlTickets((prev) =>
      prev.map((t) => (t.ticketReferenceId === updatedTicket.ticketReferenceId ? updatedTicket : t))
    );
    setHitlSuccess(`Ticket ${updatedTicket.ticketReferenceId} status updated to ${updatedTicket.status}.`);
    setTimeout(() => setHitlSuccess(null), 5000);
    fetchStats();
  };

  const fetchInventory = async (filterOverrides) => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingInventory(true);
    setInventoryError(null);
    try {
      const hosp = filterOverrides?.hospitalRef !== undefined ? filterOverrides.hospitalRef : inventoryHospitalFilter;
      const bg = filterOverrides?.bloodGroup !== undefined ? filterOverrides.bloodGroup : inventoryBloodGroupFilter;
      const comp = filterOverrides?.componentType !== undefined ? filterOverrides.componentType : inventoryComponentFilter;
      const stat = filterOverrides?.status !== undefined ? filterOverrides.status : inventoryStatusFilter;
      const exp = filterOverrides?.expiryFilter !== undefined ? filterOverrides.expiryFilter : inventoryExpiryFilter;

      const params = {
        hospitalRef: hosp !== 'ALL' ? hosp : undefined,
        bloodGroup: bg !== 'ALL' ? bg : undefined,
        componentType: comp !== 'ALL' ? comp : undefined,
        status: stat !== 'ALL' ? stat : undefined,
        expiringSoon: exp === 'EXPIRING_SOON' ? true : undefined,
      };

      const res = await apiService.getAdminInventory(null, params);
      if (res && res.data) {
        setInventoryList(Array.isArray(res.data) ? res.data : []);
      } else {
        setInventoryList([]);
      }
    } catch (err) {
      setInventoryError(describeError(err));
    } finally {
      setIsLoadingInventory(false);
    }
  };

  const fetchInventorySummary = async () => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingInventorySummary(true);
    try {
      const res = await apiService.getAdminInventorySummary(null, 5);
      if (res && res.data) {
        setInventorySummary(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch inventory summary:', err);
    } finally {
      setIsLoadingInventorySummary(false);
    }
  };

  const fetchInventoryAlerts = async () => {
    if (!currentUser && !getAccessToken()) return;
    try {
      const [expRes, lowRes] = await Promise.all([
        apiService.getAdminInventoryExpiryAlerts(null, 7),
        apiService.getAdminInventoryLowStockAlerts(null, 5),
      ]);
      if (expRes && expRes.data) setExpiryAlerts(Array.isArray(expRes.data) ? expRes.data : []);
      if (lowRes && lowRes.data) setLowStockAlerts(Array.isArray(lowRes.data) ? lowRes.data : []);
    } catch (err) {
      console.error('Failed to fetch inventory alerts:', err);
    }
  };

  // Fetch admin telemetry stats
  const fetchStats = async () => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingStats(true);
    setStatsError(null);
    try {
      const res = await apiService.getAdminStats(null);
      if (res && res.data) {
        setStats(res.data);
      }
    } catch (err) {
      setStatsError(describeError(err));
    } finally {
      setIsLoadingStats(false);
    }
  };

  // Fetch hospitals list
  const fetchHospitals = async (filterOverride) => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingHospitals(true);
    setHospitalError(null);
    try {
      const currentFilter = filterOverride !== undefined ? filterOverride : hospitalFilter;
      const statusParam = currentFilter === 'ALL' ? null : currentFilter;
      const res = await apiService.getAdminHospitals(null, statusParam);
      if (res && res.data) {
        setHospitals(res.data);
      }
    } catch (err) {
      setHospitalError(describeError(err));
    } finally {
      setIsLoadingHospitals(false);
    }
  };

  // Fetch doctors list
  const fetchDoctors = async (filterOverride) => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingDoctors(true);
    setDoctorError(null);
    try {
      const currentFilter = filterOverride !== undefined ? filterOverride : doctorFilter;
      const statusParam = currentFilter === 'ALL' ? null : currentFilter;
      const res = await apiService.getAdminDoctors(null, statusParam);
      if (res && res.data) {
        setDoctors(res.data);
      }
    } catch (err) {
      setDoctorError(describeError(err));
    } finally {
      setIsLoadingDoctors(false);
    }
  };

  // Fetch donors list (contact masked by default by backend)
  const fetchDonors = async (filterOverride) => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingDonors(true);
    setDonorError(null);
    try {
      const currentFilter = filterOverride !== undefined ? filterOverride : donorFilter;
      const statusParam = currentFilter === 'ALL' ? null : currentFilter;
      const res = await apiService.getAdminDonors(null, statusParam);
      if (res && res.data) {
        setDonors(res.data);
      }
    } catch (err) {
      setDonorError(describeError(err));
    } finally {
      setIsLoadingDonors(false);
    }
  };

  // Fetch blood requests list
  const fetchBloodRequests = async (filterOverride) => {
    if (!currentUser && !getAccessToken()) return;
    setIsLoadingRequests(true);
    setRequestError(null);
    try {
      const currentFilter = filterOverride !== undefined ? filterOverride : requestFilter;
      const statusParam = (currentFilter === 'ALL' || currentFilter === 'CRITICAL') ? null : currentFilter;
      const res = await apiService.getAdminBloodRequests(null, statusParam);
      if (res && res.data) {
        setBloodRequests(res.data);
      }
    } catch (err) {
      setRequestError(describeError(err));
    } finally {
      setIsLoadingRequests(false);
    }
  };

  // Lock session and wipe in-memory credentials & ephemeral state
  const handleLockSession = async () => {
    try {
      if (logout) {
        await logout();
      }
    } catch (err) {
      console.warn('Logout error during lock session:', err);
    }
    setIsUnlocked(false);
    setStats(null);
    setHospitals([]);
    setDoctors([]);
    setDonors([]);
    setBloodRequests([]);
    setAuditLogs([]);
    setViewLogModal(null);
    setSettings([]);
    setSettingActionDialog(null);
    setSettingsSuccess(null);
    setSettingsError(null);
    setAnalyticsSummary(null);
    setAnalyticsError(null);
    setAnalyticsStartDate('');
    setAnalyticsEndDate('');
    setExportNotice(null);
    setInventoryList([]);
    setInventorySummary(null);
    setExpiryAlerts([]);
    setLowStockAlerts([]);
    setInventorySuccess(null);
    setInventoryError(null);
    setSelectedInventory(null);
    setStockAdjustmentModal(null);
    setStatusChangeModal(null);
    setDiscardModal(null);
    setShowCreateInventoryModal(false);
    setRevealedContacts({});
  };

  // Auto-fetch data on tab switch
  useEffect(() => {
    if (isUnlocked) {
      if (activeTab === 'overview') {
        fetchStats();
        fetchHitlTickets('PENDING');
      } else if (activeTab === 'hospitals') {
        fetchHospitals();
      } else if (activeTab === 'doctors') {
        fetchDoctors();
        if (hospitals.length === 0) fetchHospitals();
      } else if (activeTab === 'donors') {
        fetchDonors();
      } else if (activeTab === 'requests') {
        fetchBloodRequests();
      } else if (activeTab === 'audit-logs') {
        fetchAuditLogs();
      } else if (activeTab === 'settings') {
        fetchSettings();
      } else if (activeTab === 'analytics') {
        fetchAnalytics();
      } else if (activeTab === 'inventory') {
        fetchInventory();
        fetchInventorySummary();
        fetchInventoryAlerts();
        if (hospitals.length === 0) fetchHospitals();
      } else if (activeTab === 'approvals') {
        fetchHitlTickets();
      }
    }
  }, [isUnlocked, activeTab]);

  // Clear unmasked contacts when navigating away from the donors view
  useEffect(() => {
    if (activeTab !== 'donors') {
      setRevealedContacts({});
    }
  }, [activeTab]);

  const pendingHitlCount = hitlTickets.filter((t) => t.status === 'PENDING').length;

  // Tab definitions
  const tabs = [
    { id: 'overview', label: 'Platform Overview', icon: Activity },
    { id: 'approvals', label: 'Pending Approvals', icon: ShieldCheck, badge: pendingHitlCount ? `${pendingHitlCount} Pending` : undefined, isCritical: Boolean(pendingHitlCount) },
    { id: 'hospitals', label: 'Hospitals', icon: Building2, badge: stats?.pendingHospitals },
    { id: 'doctors', label: 'Doctors', icon: Stethoscope, badge: stats?.pendingDoctors },
    { id: 'donors', label: 'Donors', icon: Users, badge: stats?.pendingVerificationDonors },
    { id: 'requests', label: 'Blood Requests', icon: Droplet, badge: stats?.criticalBloodRequests, isCritical: true },
    { id: 'inventory', label: 'Blood Inventory', icon: Boxes, badge: inventorySummary?.lowStockBatches ? `${inventorySummary.lowStockBatches} Low` : undefined, isCritical: Boolean(inventorySummary?.lowStockBatches) },
    { id: 'audit-logs', label: 'Audit Logs', icon: FileText },
    { id: 'settings', label: 'Platform Settings', icon: Sliders },
    { id: 'analytics', label: 'Reports & Analytics', icon: BarChart3 },
  ];

  /* -------------------------------------------------------------------------
   * Hospital Review Submission
   * ------------------------------------------------------------------------- */
  const handleOpenReview = (hospital) => {
    setReviewHospital(hospital);
    setReviewDecision(hospital.status === 'REJECTED' ? 'APPROVED' : 'APPROVED');
    setReviewNotes('');
    setReviewError(null);
  };

  const handleCloseReview = () => {
    setReviewHospital(null);
    setReviewNotes('');
    setReviewError(null);
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewHospital) return;
    setReviewError(null);
    setIsSubmittingReview(true);
    try {
      await apiService.reviewAdminHospital(null, reviewHospital.hospitalReferenceId, {
        decision: reviewDecision,
        notes: reviewNotes,
        operatorName,
      });
      setHospitalSuccess(`Hospital "${reviewHospital.hospitalName}" (${reviewHospital.hospitalReferenceId}) successfully marked as ${reviewDecision}. Audit trail logged.`);
      handleCloseReview();
      await fetchHospitals();
      await fetchStats();
    } catch (err) {
      setReviewError(describeError(err));
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleOpenAction = (type, hospital) => {
    setActionDialog({ type, hospital });
    setActionReason('');
    setActionError(null);
  };

  const handleCloseAction = () => {
    setActionDialog(null);
    setActionReason('');
    setActionError(null);
  };

  const handleSubmitAction = async (e) => {
    e.preventDefault();
    if (!actionDialog || !actionDialog.hospital) return;
    setActionError(null);
    setIsSubmittingAction(true);
    const { type, hospital } = actionDialog;
    try {
      if (type === 'SUSPEND') {
        await apiService.suspendAdminHospital(null, hospital.hospitalReferenceId, {
          reason: actionReason,
          operatorName,
        });
        setHospitalSuccess(`Hospital "${hospital.hospitalName}" has been SUSPENDED. Action logged to audit trail.`);
      } else if (type === 'REINSTATE') {
        await apiService.reinstateAdminHospital(null, hospital.hospitalReferenceId, {
          notes: actionReason,
          operatorName,
        });
        setHospitalSuccess(`Hospital "${hospital.hospitalName}" has been REINSTATED to Approved status. Action logged to audit trail.`);
      }
      handleCloseAction();
      await fetchHospitals();
      await fetchStats();
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const filteredHospitals = hospitals.filter((h) => {
    if (hospitalFilter !== 'ALL' && h.status !== hospitalFilter) {
      return false;
    }
    if (!hospitalSearch.trim()) return true;
    const q = hospitalSearch.toLowerCase().trim();
    return (
      (h.hospitalName && h.hospitalName.toLowerCase().includes(q)) ||
      (h.regNumber && h.regNumber.toLowerCase().includes(q)) ||
      (h.hospitalReferenceId && h.hospitalReferenceId.toLowerCase().includes(q)) ||
      (h.city && h.city.toLowerCase().includes(q)) ||
      (h.contactPerson && h.contactPerson.toLowerCase().includes(q)) ||
      (h.hospitalType && h.hospitalType.toLowerCase().includes(q))
    );
  });

  /* -------------------------------------------------------------------------
   * Doctor Management Handlers (Stage 3)
   * ------------------------------------------------------------------------- */
  const handleOpenDoctorVerify = (doctor) => {
    if (doctor?.hospitalId != null) {
      setDoctorError('Hospital-affiliated doctors must be verified by their affiliated APPROVED hospital.');
      return;
    }
    setVerifyDoctorModal(doctor);
    setVerifyDoctorNotes('');
    setVerifyDoctorError(null);
  };

  const handleCloseDoctorVerify = () => {
    setVerifyDoctorModal(null);
    setVerifyDoctorNotes('');
    setVerifyDoctorError(null);
  };

  const handleSubmitDoctorVerify = async (e) => {
    e.preventDefault();
    if (!verifyDoctorModal) return;
    setVerifyDoctorError(null);
    setIsSubmittingDoctorVerify(true);
    try {
      await apiService.verifyAdminDoctor(null, verifyDoctorModal.doctorReferenceId, {
        notes: verifyDoctorNotes,
        operatorName,
      });
      setDoctorSuccess(`Dr. ${verifyDoctorModal.fullName} (${verifyDoctorModal.doctorReferenceId}) has been successfully VERIFIED. Audit trail logged.`);
      handleCloseDoctorVerify();
      await fetchDoctors();
      await fetchStats();
    } catch (err) {
      setVerifyDoctorError(describeError(err));
    } finally {
      setIsSubmittingDoctorVerify(false);
    }
  };

  const handleOpenDoctorAction = (type, doctor) => {
    if (type === 'REINSTATE' && doctor?.hospitalId != null) {
      setDoctorError('Hospital-affiliated doctors cannot be reinstated directly by Super Admin. They must be managed through their affiliated APPROVED hospital.');
      return;
    }
    setDoctorActionDialog({ type, doctor });
    setDoctorActionReason('');
    setDoctorActionError(null);
  };

  const handleCloseDoctorAction = () => {
    setDoctorActionDialog(null);
    setDoctorActionReason('');
    setDoctorActionError(null);
  };

  const handleSubmitDoctorAction = async (e) => {
    e.preventDefault();
    if (!doctorActionDialog || !doctorActionDialog.doctor) return;
    setDoctorActionError(null);
    setIsSubmittingDoctorAction(true);
    const { type, doctor } = doctorActionDialog;
    try {
      if (type === 'SUSPEND') {
        await apiService.suspendAdminDoctor(null, doctor.doctorReferenceId, {
          reason: doctorActionReason,
          operatorName,
        });
        setDoctorSuccess(`Dr. ${doctor.fullName} (${doctor.doctorReferenceId}) has been SUSPENDED. Donor verification privileges revoked.`);
      } else if (type === 'REINSTATE') {
        await apiService.reinstateAdminDoctor(null, doctor.doctorReferenceId, {
          notes: doctorActionReason,
          operatorName,
        });
        setDoctorSuccess(`Dr. ${doctor.fullName} (${doctor.doctorReferenceId}) has been REINSTATED to verified status.`);
      }
      handleCloseDoctorAction();
      await fetchDoctors();
      await fetchStats();
    } catch (err) {
      setDoctorActionError(describeError(err));
    } finally {
      setIsSubmittingDoctorAction(false);
    }
  };

  const filteredDoctors = doctors.filter((d) => {
    if (doctorFilter !== 'ALL' && d.status !== doctorFilter) {
      return false;
    }
    if (!doctorSearch.trim()) return true;
    const q = doctorSearch.toLowerCase().trim();
    return (
      (d.fullName && d.fullName.toLowerCase().includes(q)) ||
      (d.regNumber && d.regNumber.toLowerCase().includes(q)) ||
      (d.doctorReferenceId && d.doctorReferenceId.toLowerCase().includes(q)) ||
      (d.specialization && d.specialization.toLowerCase().includes(q)) ||
      (d.email && d.email.toLowerCase().includes(q))
    );
  });

  const getAffiliatedHospitalName = (hospitalId) => {
    if (!hospitalId) return 'Independent Clinician';
    const match = hospitals.find((h) => h.id === hospitalId);
    return match ? match.hospitalName : `Affiliated Hospital #${hospitalId}`;
  };

  /* -------------------------------------------------------------------------
   * Donor Management Handlers (Stage 4)
   * ------------------------------------------------------------------------- */
  const handleOpenReveal = (donor) => {
    setRevealModalDonor(donor);
    setRevealReason('');
    setRevealError(null);
    setJustRevealedDonor(null);
    setCopiedField(null);
  };

  const handleCloseReveal = () => {
    setRevealModalDonor(null);
    setRevealReason('');
    setRevealError(null);
    setJustRevealedDonor(null);
    setCopiedField(null);
  };

  const handleSubmitReveal = async (e) => {
    e.preventDefault();
    if (!revealModalDonor) return;
    if (!revealReason.trim()) {
      setRevealError('A clinical or operational justification reason is strictly required.');
      return;
    }
    setRevealError(null);
    setIsSubmittingReveal(true);
    try {
      const res = await apiService.revealAdminDonorContact(null, revealModalDonor.donorReferenceId, {
        operatorName,
        reason: revealReason.trim(),
      });
      if (res && res.data) {
        const revealed = res.data;
        setRevealedContacts((prev) => ({
          ...prev,
          [revealed.donorReferenceId]: {
            phone: revealed.phone,
            email: revealed.email,
            unmaskedAt: new Date().toLocaleTimeString(),
          },
        }));
        setJustRevealedDonor(revealed);
        setDonorSuccess(`Contact details for donor ${revealed.donorReferenceId} unmasked. Access audit record created.`);
        await fetchStats();
      }
    } catch (err) {
      setRevealError(describeError(err));
    } finally {
      setIsSubmittingReveal(false);
    }
  };

  const handleOpenHistory = async (donor) => {
    setHistoryModalDonor(donor);
    setHistoryEvents([]);
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const res = await apiService.getAdminDonorAuditTrail(null, donor.donorReferenceId);
      if (res && res.data) {
        setHistoryEvents(res.data);
      }
    } catch (err) {
      setHistoryError(describeError(err));
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleCloseHistory = () => {
    setHistoryModalDonor(null);
    setHistoryEvents([]);
    setHistoryError(null);
  };

  const copyToClipboard = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const filteredDonors = donors.filter((d) => {
    if (donorFilter !== 'ALL' && d.medicalStatus !== donorFilter) {
      return false;
    }
    if (!donorSearch.trim()) return true;
    const q = donorSearch.toLowerCase().trim();
    return (
      (d.donorReferenceId && d.donorReferenceId.toLowerCase().includes(q)) ||
      (d.fullName && d.fullName.toLowerCase().includes(q)) ||
      (d.displayName && d.displayName.toLowerCase().includes(q)) ||
      (d.bloodGroup && d.bloodGroup.toLowerCase().includes(q)) ||
      (d.city && d.city.toLowerCase().includes(q)) ||
      (d.location && d.location.toLowerCase().includes(q)) ||
      (d.availabilityStatus && d.availabilityStatus.toLowerCase().includes(q))
    );
  });

  /* -------------------------------------------------------------------------
   * Blood Request Management Handlers (Stage 5)
   * ------------------------------------------------------------------------- */
  const handleOpenTriage = (req) => {
    setTriageModalRequest(req);
    setTargetStatus(req.status || 'Active Matching');
    setTargetPriority(req.priority || 'CRITICAL - STAT (Immediate)');
    setTriageNotes(req.notes || '');
    setConfirmSensitiveAction(false);
    setTriageError(null);
  };

  const handleCloseTriage = () => {
    setTriageModalRequest(null);
    setTriageNotes('');
    setConfirmSensitiveAction(false);
    setTriageError(null);
  };

  const handleSubmitTriage = async (e) => {
    e.preventDefault();
    if (!triageModalRequest) return;

    const isSensitive = targetStatus === 'Fulfilled' || targetStatus === 'Cancelled';
    const isStatusChanging = targetStatus !== triageModalRequest.status;

    if (isSensitive && isStatusChanging && !confirmSensitiveAction) {
      setTriageError(`Please check the confirmation box to confirm marking this request as ${targetStatus.toUpperCase()}.`);
      return;
    }

    setTriageError(null);
    setIsSubmittingTriage(true);
    try {
      await apiService.updateAdminBloodRequest(null, triageModalRequest.ticketId, {
        status: targetStatus,
        priority: targetPriority,
        notes: triageNotes,
        operatorName,
      });
      setRequestSuccess(`Blood Request "${triageModalRequest.ticketId}" updated to ${targetStatus} (${targetPriority}). Audit record created.`);
      handleCloseTriage();
      await fetchBloodRequests();
      await fetchStats();
    } catch (err) {
      setTriageError(describeError(err));
    } finally {
      setIsSubmittingTriage(false);
    }
  };

  // Filter and search blood requests
  const filteredBloodRequests = bloodRequests.filter((req) => {
    if (requestFilter === 'CRITICAL') {
      if (!req.priority || !req.priority.toUpperCase().includes('CRITICAL')) return false;
    } else if (requestFilter !== 'ALL') {
      if (req.status !== requestFilter) return false;
    }
    if (!requestSearch.trim()) return true;
    const q = requestSearch.toLowerCase().trim();
    return (
      (req.ticketId && req.ticketId.toLowerCase().includes(q)) ||
      (req.patientName && req.patientName.toLowerCase().includes(q)) ||
      (req.bloodGroup && req.bloodGroup.toLowerCase().includes(q)) ||
      (req.hospitalName && req.hospitalName.toLowerCase().includes(q)) ||
      (req.city && req.city.toLowerCase().includes(q)) ||
      (req.priority && req.priority.toLowerCase().includes(q)) ||
      (req.status && req.status.toLowerCase().includes(q))
    );
  });

  // Filter and paginate audit logs (Stage 6)
  const uniqueAuditOperators = Array.from(new Set(auditLogs.map((l) => l.operatorName).filter(Boolean)));
  const uniqueAuditActions = Array.from(new Set(auditLogs.map((l) => l.action).filter(Boolean)));

  const filteredAuditLogs = auditLogs.filter((log) => {
    if (auditTargetFilter !== 'ALL') {
      if (auditTargetFilter === 'HITL_TICKET') {
        const isHitlLog =
          log.targetType === 'HITL_TICKET' ||
          (typeof log.action === 'string' && log.action.startsWith('HITL_'));
        if (!isHitlLog) return false;
      } else if (log.targetType !== auditTargetFilter) {
        return false;
      }
    }
    if (auditActionFilter !== 'ALL' && log.action !== auditActionFilter) {
      return false;
    }
    if (auditOperatorFilter !== 'ALL' && log.operatorName !== auditOperatorFilter) {
      return false;
    }
    if (!auditSearch.trim()) return true;
    const q = auditSearch.toLowerCase().trim();
    return (
      (log.targetId && log.targetId.toLowerCase().includes(q)) ||
      (log.operatorName && log.operatorName.toLowerCase().includes(q)) ||
      (log.action && log.action.toLowerCase().includes(q)) ||
      (log.targetType && log.targetType.toLowerCase().includes(q)) ||
      (log.details && log.details.toLowerCase().includes(q))
    );
  });

  const totalAuditPages = Math.max(1, Math.ceil(filteredAuditLogs.length / auditPageSize));
  const paginatedAuditLogs = filteredAuditLogs.slice(
    (auditPage - 1) * auditPageSize,
    auditPage * auditPageSize
  );

  /* -------------------------------------------------------------------------
   * Platform Settings Handlers (Stage 7)
   * ------------------------------------------------------------------------- */
  const handleOpenSettingDialog = (setting, targetValue) => {
    const isSensitive = setting.settingKey === 'maintenance_mode' ||
                        (setting.settingKey === 'emergency_broadcast_mode' && targetValue === 'NATIONAL') ||
                        targetValue === 'FALSE';
    setSettingActionDialog({
      setting,
      targetValue,
      isSensitive,
    });
    setSettingNote('');
    setConfirmSettingChange(false);
    setSettingMutationError(null);
  };

  const handleCloseSettingDialog = () => {
    setSettingActionDialog(null);
    setSettingNote('');
    setConfirmSettingChange(false);
    setSettingMutationError(null);
  };

  const handleSubmitSettingChange = async (e) => {
    e.preventDefault();
    if (!settingActionDialog) return;
    const { setting, targetValue, isSensitive } = settingActionDialog;

    if (isSensitive && !confirmSettingChange) {
      setSettingMutationError('Please confirm that you understand the operational impact of this change.');
      return;
    }

    setSettingMutationError(null);
    setIsSubmittingSetting(true);
    try {
      await apiService.updateAdminSetting(null, {
        settingKey: setting.settingKey,
        settingValue: targetValue,
        description: settingNote.trim() || `Operational update: ${setting.settingKey} set to ${targetValue}`,
        operatorName,
      });

      setSettingsSuccess(`Setting "${setting.settingKey}" successfully updated to "${targetValue}". Operational audit entry created.`);
      handleCloseSettingDialog();
      await fetchSettings();
      await fetchStats();
    } catch (err) {
      setSettingMutationError(describeError(err));
    } finally {
      setIsSubmittingSetting(false);
    }
  };

  /* -------------------------------------------------------------------------
   * Unauthenticated / Unauthorized Gate
   * ------------------------------------------------------------------------- */
  if (isLoadingAuth) {
    return (
      <div style={{
        minHeight: '80vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '16px',
        backgroundColor: '#faf9f8',
      }}>
        <RefreshCw size={36} className="animate-spin" style={{ color: 'var(--crimson-primary)' }} />
        <p style={{ color: '#64748b', fontSize: '0.95rem', fontWeight: 600 }}>Verifying Super Admin session...</p>
      </div>
    );
  }

  if (currentUser && !isSuperAdmin()) {
    return (
      <div style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
        backgroundColor: '#faf9f8',
      }}>
        <div style={{
          maxWidth: '460px',
          width: '100%',
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '36px',
          boxShadow: '0 20px 40px -15px rgba(197, 22, 54, 0.12)',
          border: '1px solid #fecaca',
          textAlign: 'center',
        }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '16px',
            backgroundColor: '#fee2e2',
            color: '#b91c1c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}>
            <ShieldAlert size={32} />
          </div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            Access Restricted
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: '0 0 20px', lineHeight: 1.5 }}>
            You are currently signed in as <strong>{currentUser.username}</strong> ({currentUser.roles?.join(', ')}). Only authenticated <strong>Super Administrators</strong> (ROLE_ADMIN) may access this governance console.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              onClick={async () => {
                await logout();
                onNavigate('login');
              }}
              className="btn-primary"
              style={{ width: '100%', padding: '12px', borderRadius: '12px', fontSize: '0.92rem', fontWeight: 700, cursor: 'pointer' }}
            >
              Sign In with Super Admin Account
            </button>
            <button
              onClick={() => onNavigate('home')}
              style={{
                width: '100%',
                padding: '10px',
                borderRadius: '10px',
                backgroundColor: 'transparent',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                fontWeight: 600,
                color: '#64748b',
                cursor: 'pointer',
              }}
            >
              Return to Public Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentUser && currentUser.passwordChangeRequired) {
    return (
      <div style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
        backgroundColor: '#faf9f8',
      }}>
        <div style={{
          maxWidth: '460px',
          width: '100%',
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '36px',
          boxShadow: '0 20px 40px -15px rgba(245, 158, 11, 0.15)',
          border: '1px solid #fde68a',
          textAlign: 'center',
        }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '16px',
            backgroundColor: '#fef3c7',
            color: '#b45309',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}>
            <KeyRound size={32} />
          </div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            Password Reset Required
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: '0 0 20px', lineHeight: 1.5 }}>
            Security policy requires an immediate initial password reset for your Super Admin account before you can access the governance console.
          </p>
          <button
            onClick={() => onNavigate('login')}
            className="btn-primary"
            style={{ width: '100%', padding: '12px', borderRadius: '12px', fontSize: '0.92rem', fontWeight: 700, cursor: 'pointer' }}
          >
            Reset Password Now
          </button>
        </div>
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
        backgroundColor: '#faf9f8',
      }}>
        <div style={{
          maxWidth: '460px',
          width: '100%',
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '36px',
          boxShadow: '0 20px 40px -15px rgba(197, 22, 54, 0.12), 0 0 1px 1px rgba(0, 0, 0, 0.05)',
          border: '1px solid rgba(197, 22, 54, 0.15)',
        }}>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div style={{
              width: '60px',
              height: '60px',
              borderRadius: '16px',
              backgroundColor: '#ffe4e6',
              color: 'var(--crimson-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <ShieldCheck size={32} />
            </div>
            <h1 style={{
              fontSize: '1.45rem',
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: '0 0 8px',
            }}>
              Super Admin Console
            </h1>
            <p style={{
              fontSize: '0.85rem',
              color: 'var(--text-muted)',
              margin: 0,
              lineHeight: 1.5,
            }}>
              Privileged governance workspace for hospital accreditation, clinical verification, donor privacy, inventory oversight, and platform operations.
            </p>
          </div>

          <div style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '20px',
            textAlign: 'center',
          }}>
            <p style={{ fontSize: '0.88rem', color: '#475569', margin: '0 0 16px', lineHeight: 1.5 }}>
              Authentication is required to access the Super Admin Console. Please sign in with your individual administrator credentials.
            </p>
            <button
              onClick={() => onNavigate('login')}
              className="btn-primary"
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                fontSize: '0.92rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer',
              }}
            >
              <Lock size={16} />
              <span>Sign In as Super Admin</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------
   * Blood Bank Inventory Actions & Handlers (Stage 4)
   * ------------------------------------------------------------------------- */
  const handleOpenCreateInventory = () => {
    const approvedHosps = hospitals.filter((h) => h.status === 'APPROVED');
    setCreateInvHospitalRef(approvedHosps.length > 0 ? approvedHosps[0].hospitalReferenceId : '');
    setCreateInvBloodGroup('O+');
    setCreateInvComponentType('WHOLE_BLOOD');
    setCreateInvUnits(10);
    const todayStr = new Date().toISOString().slice(0, 10);
    setCreateInvCollectionDate(todayStr);
    const expDate = new Date();
    expDate.setDate(expDate.getDate() + 35);
    setCreateInvExpiryDate(expDate.toISOString().slice(0, 10));
    setCreateInvStorageLocation('');
    setCreateInventoryError(null);
    setShowCreateInventoryModal(true);
  };

  const handleComponentTypeChangeInCreate = (comp) => {
    setCreateInvComponentType(comp);
    try {
      const baseDate = createInvCollectionDate ? new Date(createInvCollectionDate) : new Date();
      if (!Number.isNaN(baseDate.getTime())) {
        let days = 35;
        if (comp === 'PRBC') days = 42;
        else if (comp === 'PLATELETS') days = 5;
        else if (comp === 'PLASMA') days = 365;
        baseDate.setDate(baseDate.getDate() + days);
        setCreateInvExpiryDate(baseDate.toISOString().slice(0, 10));
      }
    } catch {
      // fallback
    }
  };

  const handleSubmitCreateInventory = async (e) => {
    e.preventDefault();
    setCreateInventoryError(null);

    if (!createInvHospitalRef) {
      setCreateInventoryError('Please select an accredited partner hospital.');
      return;
    }
    if (createInvUnits === '' || Number(createInvUnits) < 0) {
      setCreateInventoryError('Available units must be 0 or greater.');
      return;
    }
    if (!createInvExpiryDate) {
      setCreateInventoryError('Expiry date is required.');
      return;
    }
    if (createInvCollectionDate && createInvExpiryDate < createInvCollectionDate) {
      setCreateInventoryError('Expiry date cannot be earlier than collection date.');
      return;
    }

    setIsSubmittingInventory(true);
    try {
      await apiService.createAdminInventory(
        null,
        {
          hospitalReferenceId: createInvHospitalRef,
          bloodGroup: createInvBloodGroup,
          componentType: createInvComponentType,
          units: Number(createInvUnits),
          collectionDate: createInvCollectionDate || undefined,
          expiryDate: createInvExpiryDate,
          storageLocation: createInvStorageLocation?.trim() || undefined,
          operatorName,
        },
        operatorName
      );
      setInventorySuccess(`Batch registered successfully for hospital ${createInvHospitalRef} (${createInvUnits} units of ${createInvBloodGroup} ${COMPONENT_DISPLAY_NAMES[createInvComponentType] || createInvComponentType}). Logged to audit trail.`);
      setShowCreateInventoryModal(false);
      await fetchInventory();
      await fetchInventorySummary();
      await fetchInventoryAlerts();
    } catch (err) {
      setCreateInventoryError(describeError(err));
    } finally {
      setIsSubmittingInventory(false);
    }
  };

  const handleOpenStockAdjustment = (batch) => {
    setStockAdjustmentModal(batch);
    setAdjustUnits(batch.availableUnits != null ? batch.availableUnits : 0);
    setAdjustReason('');
    setAdjustmentError(null);
  };

  const handleSubmitStockAdjustment = async (e) => {
    e.preventDefault();
    if (!stockAdjustmentModal) return;
    setAdjustmentError(null);

    if (adjustUnits === '' || Number(adjustUnits) < 0) {
      setAdjustmentError('New unit count cannot be negative.');
      return;
    }
    if (!adjustReason || adjustReason.trim().length < 5) {
      setAdjustmentError('Please provide a meaningful clinical / operational reason (min 5 characters).');
      return;
    }

    setIsSubmittingAdjustment(true);
    try {
      await apiService.adjustAdminInventoryStock(
        null,
        stockAdjustmentModal.inventoryReferenceId,
        {
          newUnits: Number(adjustUnits),
          reason: adjustReason.trim(),
          operatorName,
        }
      );
      setInventorySuccess(`Stock adjusted for batch ${stockAdjustmentModal.inventoryReferenceId} to ${adjustUnits} units. Action logged to audit trail.`);
      setStockAdjustmentModal(null);
      await fetchInventory();
      await fetchInventorySummary();
      await fetchInventoryAlerts();
    } catch (err) {
      setAdjustmentError(describeError(err));
    } finally {
      setIsSubmittingAdjustment(false);
    }
  };

  const handleOpenStatusChange = (batch) => {
    setStatusChangeModal(batch);
    setTargetInventoryStatus(batch.status || 'AVAILABLE');
    setStatusReason('');
    setStatusChangeError(null);
  };

  const handleSubmitStatusChange = async (e) => {
    e.preventDefault();
    if (!statusChangeModal) return;
    setStatusChangeError(null);

    if (!statusReason || statusReason.trim().length < 5) {
      setStatusChangeError('Please provide a justification for this status change (min 5 characters).');
      return;
    }

    setIsSubmittingStatusChange(true);
    try {
      await apiService.updateAdminInventoryStatus(
        null,
        statusChangeModal.inventoryReferenceId,
        {
          status: targetInventoryStatus,
          reason: statusReason.trim(),
          operatorName,
        }
      );
      setInventorySuccess(`Status for batch ${statusChangeModal.inventoryReferenceId} updated to ${targetInventoryStatus}. Action logged to audit trail.`);
      setStatusChangeModal(null);
      await fetchInventory();
      await fetchInventorySummary();
      await fetchInventoryAlerts();
    } catch (err) {
      setStatusChangeError(describeError(err));
    } finally {
      setIsSubmittingStatusChange(false);
    }
  };

  const handleOpenDiscard = (batch) => {
    setDiscardModal(batch);
    setDiscardReason('');
    setConfirmDiscard(false);
    setDiscardError(null);
  };

  const handleSubmitDiscard = async (e) => {
    e.preventDefault();
    if (!discardModal) return;
    setDiscardError(null);

    if (!discardReason || discardReason.trim().length < 5) {
      setDiscardError('Please specify the clinical biohazard / disposal reason (min 5 characters).');
      return;
    }
    if (!confirmDiscard) {
      setDiscardError('You must confirm the biohazard disposal checkbox.');
      return;
    }

    setIsSubmittingDiscard(true);
    try {
      await apiService.discardAdminInventoryBatch(
        null,
        discardModal.inventoryReferenceId,
        {
          reason: discardReason.trim(),
          operatorName,
        }
      );
      setInventorySuccess(`Batch ${discardModal.inventoryReferenceId} has been DISCARDED and stock reduced to 0. Biohazard action logged to audit trail.`);
      setDiscardModal(null);
      await fetchInventory();
      await fetchInventorySummary();
      await fetchInventoryAlerts();
    } catch (err) {
      setDiscardError(describeError(err));
    } finally {
      setIsSubmittingDiscard(false);
    }
  };

  /* -------------------------------------------------------------------------
   * Authenticated Console View
   * ------------------------------------------------------------------------- */
  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#f8fafc',
      paddingBottom: '60px',
    }}>
      {/* Top Admin Telemetry Header */}
      <div style={{
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        padding: '18px 24px',
        boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
      }}>
        <div style={{
          maxWidth: '1400px',
          margin: '0 auto',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #e11d48 0%, #c51636 100%)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(197, 22, 54, 0.25)',
            }}>
              <ShieldCheck size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h1 style={{
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  margin: 0,
                }}>
                  HaemaLink Super Admin
                </h1>
                <span style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '6px',
                  backgroundColor: '#fee2e2',
                  color: 'var(--crimson-primary)',
                }}>
                  PHASE 4.2
                </span>
              </div>
              <p style={{
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                margin: '2px 0 0',
              }}>
                Active Operator: <strong>{operatorName}</strong> • Authenticated ({currentUser?.username || 'Super Admin'})
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={() => {
                fetchStats();
                if (activeTab === 'overview') fetchHitlTickets('PENDING');
                if (activeTab === 'hospitals') fetchHospitals();
                if (activeTab === 'doctors') fetchDoctors();
                if (activeTab === 'donors') fetchDonors();
                if (activeTab === 'requests') fetchBloodRequests();
                if (activeTab === 'audit-logs') fetchAuditLogs();
                if (activeTab === 'settings') fetchSettings();
                if (activeTab === 'analytics') fetchAnalytics();
                if (activeTab === 'inventory') {
                  fetchInventory();
                  fetchInventorySummary();
                  fetchInventoryAlerts();
                }
                if (activeTab === 'approvals') fetchHitlTickets();
              }}
              disabled={isLoadingStats || isLoadingHospitals || isLoadingDoctors || isLoadingDonors || isLoadingRequests || isLoadingAuditLogs || isLoadingSettings || isLoadingAnalytics || isLoadingInventory || isLoadingInventorySummary || isLoadingHitl}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '10px',
                backgroundColor: '#f1f5f9',
                border: '1px solid #cbd5e1',
                fontSize: '0.82rem',
                fontWeight: 600,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} className={(isLoadingStats || isLoadingHospitals || isLoadingDoctors || isLoadingDonors || isLoadingRequests || isLoadingAuditLogs || isLoadingSettings || isLoadingAnalytics || isLoadingInventory || isLoadingInventorySummary || isLoadingHitl) ? 'animate-spin' : ''} />
              <span>Refresh Data</span>
            </button>

            <button
              onClick={handleLockSession}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '10px',
                backgroundColor: '#fee2e2',
                border: '1px solid #fecaca',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#b91c1c',
                cursor: 'pointer',
              }}
            >
              <Lock size={14} />
              <span>{currentUser ? 'Sign Out / Lock' : 'Lock Console'}</span>
            </button>
          </div>
        </div>

        {/* Tab Sub-Navigation */}
        <div style={{
          maxWidth: '1400px',
          margin: '16px auto 0',
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '2px',
        }}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  fontSize: '0.85rem',
                  fontWeight: isActive ? 700 : 500,
                  backgroundColor: isActive ? 'var(--crimson-primary)' : 'transparent',
                  color: isActive ? '#ffffff' : '#475569',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
              >
                <Icon size={16} color={isActive ? '#ffffff' : '#64748b'} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (typeof tab.badge === 'number' ? tab.badge > 0 : Boolean(tab.badge)) && (
                  <span style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: '999px',
                    backgroundColor: isActive ? 'rgba(255, 255, 255, 0.25)' : (tab.isCritical ? '#fee2e2' : '#fef3c7'),
                    color: isActive ? '#ffffff' : (tab.isCritical ? '#b91c1c' : '#92400e'),
                  }}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Container */}
      <div style={{
        maxWidth: '1400px',
        margin: '28px auto 0',
        padding: '0 24px',
      }}>
        {statsError && (
          <div style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '14px',
            padding: '14px 18px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#b91c1c', fontSize: '0.88rem' }}>
              <AlertTriangle size={18} />
              <span>{statsError}</span>
            </div>
            <button
              onClick={() => fetchStats()}
              className="btn-primary"
              style={{ padding: '6px 12px', fontSize: '0.78rem' }}
            >
              Retry
            </button>
          </div>
        )}

        {/* -----------------------------------------------------------------
         * Tab 1: Platform Overview
         * ----------------------------------------------------------------- */}
        {activeTab === 'overview' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            {/* Live Metric Cards Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '20px',
            }}>
              {/* Hospital Card */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Building2 size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    border: '1px solid #e2e8f0',
                  }}>
                    {stats?.approvedHospitals || 0} Approved
                  </span>
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                  {stats?.totalHospitals ?? '—'}
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', marginBottom: '12px' }}>
                  Hospitals Enrolled
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                  <span>Pending Review: <strong style={{ color: '#d97706' }}>{stats?.pendingHospitals || 0}</strong></span>
                  <span>Suspended: <strong style={{ color: '#dc2626' }}>{stats?.suspendedHospitals || 0}</strong></span>
                </div>
              </div>

              {/* Doctor Card */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#fef3c7',
                    color: '#b45309',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Stethoscope size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    border: '1px solid #e2e8f0',
                  }}>
                    {stats?.verifiedDoctors || 0} Verified
                  </span>
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                  {stats?.totalDoctors ?? '—'}
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', marginBottom: '12px' }}>
                  Medical Officers
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                  <span>Pending Verification: <strong style={{ color: '#d97706' }}>{stats?.pendingDoctors || 0}</strong></span>
                  <span>Suspended: <strong style={{ color: '#dc2626' }}>{stats?.suspendedDoctors || 0}</strong></span>
                </div>
              </div>

              {/* Donor Card */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#dcfce7',
                    color: '#15803d',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Users size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    border: '1px solid #e2e8f0',
                  }}>
                    {stats?.approvedDonors || 0} Approved
                  </span>
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                  {stats?.totalDonors ?? '—'}
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', marginBottom: '12px' }}>
                  Registered Donors
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                  <span>Awaiting Doctor: <strong style={{ color: '#d97706' }}>{stats?.pendingVerificationDonors || 0}</strong></span>
                  <span>Deferred: <strong style={{ color: '#9333ea' }}>{stats?.deferredDonors || 0}</strong></span>
                </div>
              </div>

              {/* Blood Requests Card */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#ffe4e6',
                    color: 'var(--crimson-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Droplet size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: stats?.criticalBloodRequests > 0 ? '#fee2e2' : '#f8fafc',
                    color: stats?.criticalBloodRequests > 0 ? '#b91c1c' : '#475569',
                    border: '1px solid #e2e8f0',
                  }}>
                    {stats?.criticalBloodRequests || 0} STAT Critical
                  </span>
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                  {stats?.totalBloodRequests ?? '—'}
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', marginBottom: '12px' }}>
                  Emergency Requests
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                  <span>Pending/Active: <strong style={{ color: '#d97706' }}>{stats?.pendingBloodRequests || 0}</strong></span>
                  <span>Fulfilled: <strong style={{ color: '#16a34a' }}>{stats?.fulfilledBloodRequests || 0}</strong></span>
                </div>
              </div>
            </div>

            {/* Middle Section: Quick Operations & Governance Overview */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              gap: '24px',
            }}>
              {/* Operational Triage Quick Actions */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '18px',
                padding: '24px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <h2 style={{
                  fontSize: '1rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  margin: '0 0 6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  <Layers size={18} color="var(--crimson-primary)" />
                  <span>Administrative Workspaces</span>
                </h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>
                  Direct jump links to prioritized management queues.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button
                    onClick={() => setActiveTab('hospitals')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Building2 size={18} color="#0284c7" />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Hospital Accreditation Queue
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {stats?.pendingHospitals || 0} partner applications awaiting license check
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={16} color="#94a3b8" />
                  </button>

                  <button
                    onClick={() => setActiveTab('doctors')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Stethoscope size={18} color="#b45309" />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Doctor Verification Desk
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {stats?.pendingDoctors || 0} clinician credentials pending license audit
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={16} color="#94a3b8" />
                  </button>

                  <button
                    onClick={() => setActiveTab('donors')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Users size={18} color="#15803d" />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Donor Registry Governance
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          Privacy-compliant donor management with audited unmasking
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={16} color="#94a3b8" />
                  </button>

                  <button
                    onClick={() => setActiveTab('requests')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Droplet size={18} color="var(--crimson-primary)" />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Emergency Blood Requests
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {stats?.criticalBloodRequests || 0} STAT critical requests needing immediate triage
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={16} color="#94a3b8" />
                  </button>

                  <button
                    onClick={() => setActiveTab('audit-logs')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <FileText size={18} color="#475569" />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Immutable Audit Trail
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {stats?.totalAuditLogs || 0} append-only operational records
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={16} color="#94a3b8" />
                  </button>

                  <button
                    onClick={() => setActiveTab('analytics')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <BarChart3 size={18} color="#7c3aed" />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Reports & Analytics
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          Aggregated clinical demographics, emergency blood demand & accreditation
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={16} color="#94a3b8" />
                  </button>

                  <button
                    onClick={() => setActiveTab('inventory')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Boxes size={18} color="var(--crimson-primary)" />
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Blood Bank Inventory
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          Real-time component stock, audited stock adjustments & expiry warnings
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={16} color="#94a3b8" />
                  </button>
                </div>
              </div>

              {/* Platform Governance & Security Policy */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '18px',
                padding: '24px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <h2 style={{
                  fontSize: '1rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  margin: '0 0 6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  <ShieldCheck size={18} color="#047857" />
                  <span>Compliance & Security Controls</span>
                </h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>
                  Mandatory safeguards enforced across administrative workflows.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    fontSize: '0.78rem',
                    color: '#065f46',
                  }}>
                    <strong>Zero Auto-Approval Policy:</strong> All hospitals, doctors, and donors require human verification before being marked active or eligible.
                  </div>

                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.78rem',
                    color: '#334155',
                  }}>
                    <strong>Donor Privacy First:</strong> Contact numbers and emails are masked across all views. Authorized reveals require a clinical justification and write an audit event.
                  </div>

                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.78rem',
                    color: '#334155',
                  }}>
                    <strong>Immutable Audit Trail:</strong> Every state change, rejection, suspension, or contact reveal creates an append-only entry that cannot be updated or deleted.
                  </div>

                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    fontSize: '0.78rem',
                    color: '#92400e',
                  }}>
                    <strong>JWT &amp; RBAC Security:</strong> Protected by Spring Security <code>ROLE_ADMIN</code> short-lived HMAC-SHA256 JWT access tokens and HttpOnly refresh cookies.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
         * Tab 2: Hospital Management (Stage 2)
         * ----------------------------------------------------------------- */}
        {activeTab === 'hospitals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {hospitalSuccess && (
              <div style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#047857',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={18} />
                  <span>{hospitalSuccess}</span>
                </div>
                <button
                  onClick={() => setHospitalSuccess(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#047857', fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
            )}

            {hospitalError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#b91c1c',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <AlertTriangle size={18} />
                  <span>{hospitalError}</span>
                </div>
                <button
                  onClick={() => fetchHospitals()}
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Retry
                </button>
              </div>
            )}

            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '18px 20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>
                  Filter Status:
                </span>
                {['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].map((st) => {
                  const isSelected = hospitalFilter === st;
                  return (
                    <button
                      key={st}
                      onClick={() => {
                        setHospitalFilter(st);
                        fetchHospitals(st);
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: isSelected ? '1px solid var(--crimson-primary)' : '1px solid #e2e8f0',
                        backgroundColor: isSelected ? 'rgba(197, 22, 54, 0.08)' : '#ffffff',
                        color: isSelected ? 'var(--crimson-primary)' : '#475569',
                        fontSize: '0.78rem',
                        fontWeight: isSelected ? 800 : 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {st === 'ALL' ? 'All Records' : st.charAt(0) + st.slice(1).toLowerCase()}
                    </button>
                  );
                })}
              </div>

              <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 280px', maxWidth: '420px' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  value={hospitalSearch}
                  onChange={(e) => setHospitalSearch(e.target.value)}
                  placeholder="Search hospital, license #, city, contact..."
                  style={{
                    width: '100%',
                    padding: '8px 14px 8px 36px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              overflow: 'hidden',
            }}>
              {isLoadingHospitals ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--crimson-primary)' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading hospital registry records...</div>
                </div>
              ) : filteredHospitals.length === 0 ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <Building2 size={36} style={{ margin: '0 auto 12px', display: 'block', color: '#cbd5e1' }} />
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    No hospitals match your filter
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#94a3b8', margin: 0 }}>
                    {hospitalSearch ? `No records found matching "${hospitalSearch}"` : `No hospitals with status "${hospitalFilter}" are currently registered.`}
                  </p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Hospital & Reference</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>License / Reg Number</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Facility Type & City</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Contact Details</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Registered</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Status</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHospitals.map((h, idx) => (
                        <tr
                          key={h.id || h.hospitalReferenceId || idx}
                          style={{
                            borderBottom: '1px solid #f1f5f9',
                            transition: 'background-color 0.1s ease',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fdf2f4')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                        >
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                              {h.hospitalName}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: '#64748b' }}>
                                {h.hospitalReferenceId}
                              </span>
                              {h.bloodBankAvailable && (
                                <span style={{
                                  fontSize: '0.65rem',
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  backgroundColor: '#ffe4e6',
                                  color: 'var(--crimson-primary)',
                                  fontWeight: 700,
                                }}>
                                  Blood Bank
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <span style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              backgroundColor: '#f1f5f9',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              color: '#0f172a',
                              border: '1px solid #e2e8f0',
                            }}>
                              {h.regNumber}
                            </span>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 600, color: '#334155' }}>{h.city}</div>
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{h.hospitalType}</div>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{h.contactPerson}</div>
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                              {h.phone} • {h.email}
                            </div>
                          </td>
                          <td style={{ padding: '14px 18px', fontSize: '0.76rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                            {formatDateTime(h.registeredAt)}
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <HospitalStatusBadge status={h.status} />
                          </td>
                          <td style={{ padding: '14px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                onClick={() => setDetailsHospital(h)}
                                title="View Complete Hospital Profile"
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#ffffff',
                                  color: '#475569',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                View
                              </button>
                              {(h.status === 'PENDING' || h.status === 'REJECTED') && (
                                <button
                                  onClick={() => handleOpenReview(h)}
                                  className="btn-primary"
                                  style={{
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Review & Decide
                                </button>
                              )}
                              {h.status === 'APPROVED' && (
                                <button
                                  onClick={() => handleOpenAction('SUSPEND', h)}
                                  style={{
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    border: '1px solid #fecaca',
                                    backgroundColor: '#fef2f2',
                                    color: '#b91c1c',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Suspend
                                </button>
                              )}
                              {h.status === 'SUSPENDED' && (
                                <button
                                  onClick={() => handleOpenAction('REINSTATE', h)}
                                  style={{
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    border: '1px solid #a7f3d0',
                                    backgroundColor: '#ecfdf5',
                                    color: '#047857',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Reinstate
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
         * Tab 3: Doctor Management (Stage 3)
         * ----------------------------------------------------------------- */}
        {activeTab === 'doctors' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {doctorSuccess && (
              <div style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#047857',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={18} />
                  <span>{doctorSuccess}</span>
                </div>
                <button
                  onClick={() => setDoctorSuccess(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#047857', fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
            )}

            {doctorError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#b91c1c',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <AlertTriangle size={18} />
                  <span>{doctorError}</span>
                </div>
                <button
                  onClick={() => fetchDoctors()}
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Retry
                </button>
              </div>
            )}

            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '18px 20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>
                  Filter Status:
                </span>
                {['ALL', 'PENDING', 'VERIFIED', 'SUSPENDED'].map((st) => {
                  const isSelected = doctorFilter === st;
                  return (
                    <button
                      key={st}
                      onClick={() => {
                        setDoctorFilter(st);
                        fetchDoctors(st);
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: isSelected ? '1px solid var(--crimson-primary)' : '1px solid #e2e8f0',
                        backgroundColor: isSelected ? 'rgba(197, 22, 54, 0.08)' : '#ffffff',
                        color: isSelected ? 'var(--crimson-primary)' : '#475569',
                        fontSize: '0.78rem',
                        fontWeight: isSelected ? 800 : 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {st === 'ALL' ? 'All Clinicians' : st.charAt(0) + st.slice(1).toLowerCase()}
                    </button>
                  );
                })}
              </div>

              <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 280px', maxWidth: '420px' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search doctor name, council license #, specialization..."
                  style={{
                    width: '100%',
                    padding: '8px 14px 8px 36px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              overflow: 'hidden',
            }}>
              {isLoadingDoctors ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--crimson-primary)' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading clinician credentials...</div>
                </div>
              ) : filteredDoctors.length === 0 ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <Stethoscope size={36} style={{ margin: '0 auto 12px', display: 'block', color: '#cbd5e1' }} />
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    No doctors match your filter
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#94a3b8', margin: 0 }}>
                    {doctorSearch ? `No records found matching "${doctorSearch}"` : `No clinicians with status "${doctorFilter}" are registered.`}
                  </p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Clinician & Reference</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Medical Council License #</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Specialization & Affiliation</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Enrolled Date</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Status</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDoctors.map((doc, idx) => (
                        <tr
                          key={doc.id || doc.doctorReferenceId || idx}
                          style={{
                            borderBottom: '1px solid #f1f5f9',
                            transition: 'background-color 0.1s ease',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fdf2f4')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                        >
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                              Dr. {doc.fullName}
                            </div>
                            <span style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: '#64748b' }}>
                              {doc.doctorReferenceId}
                            </span>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <span style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              backgroundColor: '#f1f5f9',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              color: '#0f172a',
                              border: '1px solid #e2e8f0',
                            }}>
                              {doc.regNumber}
                            </span>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 600, color: '#334155' }}>{doc.specialization}</div>
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                              {getAffiliatedHospitalName(doc.hospitalId)}
                            </div>
                          </td>
                          <td style={{ padding: '14px 18px', fontSize: '0.76rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                            <div>{formatDateTime(doc.registeredAt)}</div>
                            {doc.verifiedAt && (
                              <div style={{ fontSize: '0.7rem', color: '#047857' }}>
                                Verified: {formatDateTime(doc.verifiedAt)}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <DoctorStatusBadge status={doc.status} />
                          </td>
                          <td style={{ padding: '14px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                onClick={() => setDetailsDoctor(doc)}
                                title="View Complete Clinician Profile"
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#ffffff',
                                  color: '#475569',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                View
                              </button>
                              {doc.status === 'PENDING' && doc.hospitalId == null && (
                                <button
                                  onClick={() => handleOpenDoctorVerify(doc)}
                                  className="btn-primary"
                                  style={{
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Verify Credentials
                                </button>
                              )}
                              {doc.status === 'PENDING' && doc.hospitalId != null && (
                                <span style={{
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  backgroundColor: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                  color: '#64748b',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                }}>
                                  Hospital Verification Only
                                </span>
                              )}
                              {doc.status === 'VERIFIED' && (
                                <button
                                  onClick={() => handleOpenDoctorAction('SUSPEND', doc)}
                                  style={{
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    border: '1px solid #fecaca',
                                    backgroundColor: '#fef2f2',
                                    color: '#b91c1c',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Suspend
                                </button>
                              )}
                              {doc.status === 'SUSPENDED' && doc.hospitalId == null && (
                                <button
                                  onClick={() => handleOpenDoctorAction('REINSTATE', doc)}
                                  style={{
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    border: '1px solid #a7f3d0',
                                    backgroundColor: '#ecfdf5',
                                    color: '#047857',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Reinstate
                                </button>
                              )}
                              {doc.status === 'SUSPENDED' && doc.hospitalId != null && (
                                <span style={{
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  backgroundColor: '#fef2f2',
                                  border: '1px solid #fecaca',
                                  color: '#b91c1c',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                }}>
                                  Suspended (Hospital-Affiliated)
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
         * Tab 4: Donor Management (Stage 4)
         * ----------------------------------------------------------------- */}
        {activeTab === 'donors' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '14px',
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              fontSize: '0.84rem',
              color: '#1e40af',
              lineHeight: 1.5,
            }}>
              <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>Healthcare Privacy Standards:</strong> Donor telephone numbers and email addresses remain strictly masked by default.
                Authorized unmasking requires an operator attribution and clinical justification, and permanently creates an append-only audit record.
                Medical verification decisions are reserved for verified doctors in the Doctor Console.
              </div>
            </div>

            {donorSuccess && (
              <div style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#047857',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={18} />
                  <span>{donorSuccess}</span>
                </div>
                <button
                  onClick={() => setDonorSuccess(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#047857', fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
            )}

            {donorError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#b91c1c',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <AlertTriangle size={18} />
                  <span>{donorError}</span>
                </div>
                <button
                  onClick={() => fetchDonors()}
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Retry
                </button>
              </div>
            )}

            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '18px 20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>
                  Medical Status:
                </span>
                {['ALL', 'UNVERIFIED', 'APPROVED', 'DEFERRED', 'REJECTED'].map((st) => {
                  const isSelected = donorFilter === st;
                  return (
                    <button
                      key={st}
                      onClick={() => {
                        setDonorFilter(st);
                        fetchDonors(st);
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: isSelected ? '1px solid var(--crimson-primary)' : '1px solid #e2e8f0',
                        backgroundColor: isSelected ? 'rgba(197, 22, 54, 0.08)' : '#ffffff',
                        color: isSelected ? 'var(--crimson-primary)' : '#475569',
                        fontSize: '0.78rem',
                        fontWeight: isSelected ? 800 : 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {st === 'ALL' ? 'All Donors' : st.charAt(0) + st.slice(1).toLowerCase()}
                    </button>
                  );
                })}
              </div>

              <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 280px', maxWidth: '420px' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  value={donorSearch}
                  onChange={(e) => setDonorSearch(e.target.value)}
                  placeholder="Search donor reference, name, blood group, city..."
                  style={{
                    width: '100%',
                    padding: '8px 14px 8px 36px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              overflow: 'hidden',
            }}>
              {isLoadingDonors ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--crimson-primary)' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading donor registry records...</div>
                </div>
              ) : filteredDonors.length === 0 ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <Users size={36} style={{ margin: '0 auto 12px', display: 'block', color: '#cbd5e1' }} />
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    No donors match your criteria
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#94a3b8', margin: 0 }}>
                    {donorSearch ? `No records found matching "${donorSearch}"` : `No donors with medical status "${donorFilter}" were found.`}
                  </p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Donor & Reference</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Blood Group & Age</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Location & City</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Availability</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Medical Verification</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Protected Contact</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDonors.map((d, idx) => {
                        const isRevealed = Boolean(revealedContacts[d.donorReferenceId]);
                        const activeContact = isRevealed ? revealedContacts[d.donorReferenceId] : { phone: d.phone, email: d.email };
                        return (
                          <tr
                            key={d.donorReferenceId || idx}
                            style={{
                              borderBottom: '1px solid #f1f5f9',
                              transition: 'background-color 0.1s ease',
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fdf2f4')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                          >
                            <td style={{ padding: '14px 18px' }}>
                              <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                                {d.fullName}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: '#64748b' }}>
                                  {d.donorReferenceId}
                                </span>
                                {d.gender && (
                                  <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                                    • {d.gender}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td style={{ padding: '14px 18px' }}>
                              <span style={{
                                fontWeight: 800,
                                fontSize: '0.85rem',
                                color: 'var(--crimson-primary)',
                                backgroundColor: '#fee2e2',
                                padding: '2px 8px',
                                borderRadius: '6px',
                                marginRight: '6px',
                              }}>
                                {d.bloodGroup}
                              </span>
                              <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                                {d.age ? `${d.age} yrs` : '—'}
                              </span>
                            </td>

                            <td style={{ padding: '14px 18px' }}>
                              <div style={{ fontWeight: 600, color: '#334155' }}>{d.city}</div>
                              <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{d.location || '—'}</div>
                            </td>

                            <td style={{ padding: '14px 18px' }}>
                              <DonorAvailabilityBadge status={d.availabilityStatus} />
                            </td>

                            <td style={{ padding: '14px 18px' }}>
                              <DonorMedicalStatusBadge status={d.medicalStatus} />
                            </td>

                            <td style={{ padding: '14px 18px' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <div style={{ fontFamily: 'monospace', fontSize: '0.76rem', color: isRevealed ? '#047857' : '#64748b' }}>
                                  {activeContact.phone}
                                </div>
                                <div style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: isRevealed ? '#047857' : '#94a3b8' }}>
                                  {activeContact.email}
                                </div>
                                {isRevealed && (
                                  <span style={{
                                    fontSize: '0.62rem',
                                    fontWeight: 800,
                                    color: '#047857',
                                    backgroundColor: '#ecfdf5',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    display: 'inline-block',
                                    marginTop: '2px',
                                  }}>
                                    UNMASKED ({activeContact.unmaskedAt})
                                  </span>
                                )}
                              </div>
                            </td>

                            <td style={{ padding: '14px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  onClick={() => setDetailsDonor(d)}
                                  title="Inspect Full Donor Profile"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                    color: '#475569',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Inspect
                                </button>

                                <button
                                  onClick={() => handleOpenReveal(d)}
                                  title="Unmask donor contact details (audited)"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: isRevealed ? '1px solid #a7f3d0' : '1px solid #fde68a',
                                    backgroundColor: isRevealed ? '#ecfdf5' : '#fffbeb',
                                    color: isRevealed ? '#047857' : '#92400e',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                  <span>{isRevealed ? 'Revealed' : 'Reveal Contact'}</span>
                                </button>

                                <button
                                  onClick={() => handleOpenHistory(d)}
                                  title="View Clinical Verification Audit Trail"
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#f8fafc',
                                    color: '#334155',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <History size={13} />
                                  <span>History</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
         * Tab 5: Blood Request Management (Stage 5)
         * ----------------------------------------------------------------- */}
        {activeTab === 'requests' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Success Alert Banner */}
            {requestSuccess && (
              <div style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#047857',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={18} />
                  <span>{requestSuccess}</span>
                </div>
                <button
                  onClick={() => setRequestSuccess(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#047857', fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
            )}

            {/* Error Alert Banner */}
            {requestError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#b91c1c',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <AlertTriangle size={18} />
                  <span>{requestError}</span>
                </div>
                <button
                  onClick={() => fetchBloodRequests()}
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Retry
                </button>
              </div>
            )}

            {/* Controls Bar: Filters & Search */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '18px 20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}>
              {/* Status & Priority Filters */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>
                  Triage Filter:
                </span>
                {[
                  { id: 'ALL', label: 'All Requests' },
                  { id: 'Active Matching', label: 'Active Matching' },
                  { id: 'Fulfilled', label: 'Fulfilled' },
                  { id: 'Cancelled', label: 'Cancelled' },
                  { id: 'CRITICAL', label: 'STAT Critical' },
                ].map((st) => {
                  const isSelected = requestFilter === st.id;
                  const isCritPill = st.id === 'CRITICAL';
                  return (
                    <button
                      key={st.id}
                      onClick={() => {
                        setRequestFilter(st.id);
                        fetchBloodRequests(st.id);
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: isSelected
                          ? (isCritPill ? '1px solid #b91c1c' : '1px solid var(--crimson-primary)')
                          : '1px solid #e2e8f0',
                        backgroundColor: isSelected
                          ? (isCritPill ? '#fee2e2' : 'rgba(197, 22, 54, 0.08)')
                          : '#ffffff',
                        color: isSelected
                          ? (isCritPill ? '#b91c1c' : 'var(--crimson-primary)')
                          : '#475569',
                        fontSize: '0.78rem',
                        fontWeight: isSelected ? 800 : 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              {/* Search Bar */}
              <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 280px', maxWidth: '420px' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  value={requestSearch}
                  onChange={(e) => setRequestSearch(e.target.value)}
                  placeholder="Search ticket #, patient, hospital, group, city..."
                  style={{
                    width: '100%',
                    padding: '8px 14px 8px 36px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* Live Blood Requests Table */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              overflow: 'hidden',
            }}>
              {isLoadingRequests ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--crimson-primary)' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading emergency request stream...</div>
                </div>
              ) : filteredBloodRequests.length === 0 ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <Droplet size={36} style={{ margin: '0 auto 12px', display: 'block', color: '#cbd5e1' }} />
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    No blood requests match your filter
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#94a3b8', margin: 0 }}>
                    {requestSearch ? `No records found matching "${requestSearch}"` : `No requests found with status "${requestFilter}".`}
                  </p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Ticket & Patient</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Blood Group & Units</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Hospital & City</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Required Date</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Priority</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Status</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBloodRequests.map((req, idx) => (
                        <tr
                          key={req.ticketId || req.id || idx}
                          style={{
                            borderBottom: '1px solid #f1f5f9',
                            transition: 'background-color 0.1s ease',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fdf2f4')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                        >
                          {/* Ticket & Patient */}
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                              {req.patientName}
                            </div>
                            <span style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: '#64748b' }}>
                              {req.ticketId}
                            </span>
                          </td>

                          {/* Blood Group & Units */}
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{
                                fontWeight: 800,
                                fontSize: '0.85rem',
                                color: 'var(--crimson-primary)',
                                backgroundColor: '#fee2e2',
                                padding: '2px 8px',
                                borderRadius: '6px',
                              }}>
                                {req.bloodGroup}
                              </span>
                              <strong style={{ fontSize: '0.85rem', color: '#0f172a' }}>
                                {req.unitsRequired} {req.unitsRequired === 1 ? 'unit' : 'units'}
                              </strong>
                            </div>
                          </td>

                          {/* Hospital & Location */}
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 600, color: '#334155' }}>{req.hospitalName}</div>
                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{req.city}</div>
                          </td>

                          {/* Required Date */}
                          <td style={{ padding: '14px 18px', fontSize: '0.78rem', color: '#475569', whiteSpace: 'nowrap' }}>
                            {req.requiredDate}
                          </td>

                          {/* Priority */}
                          <td style={{ padding: '14px 18px' }}>
                            <BloodRequestPriorityBadge priority={req.priority} />
                          </td>

                          {/* Status */}
                          <td style={{ padding: '14px 18px' }}>
                            <BloodRequestStatusBadge status={req.status} />
                          </td>

                          {/* Actions */}
                          <td style={{ padding: '14px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                onClick={() => setDetailsRequest(req)}
                                title="View Full Ticket Details"
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#ffffff',
                                  color: '#475569',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                View
                              </button>

                              <button
                                onClick={() => handleOpenTriage(req)}
                                className="btn-primary"
                                style={{
                                  padding: '6px 12px',
                                  borderRadius: '8px',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Triage
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
         * Tab 6: Audit Logs Module (Stage 6)
         * ----------------------------------------------------------------- */}
        {activeTab === 'audit-logs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Header Banner & Immutability Notice */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              padding: '24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '18px',
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Administrative Audit Trail
                  </h2>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#ecfdf5',
                    color: '#047857',
                    border: '1px solid #a7f3d0',
                  }}>
                    <ShieldCheck size={12} />
                    IMMUTABLE • APPEND-ONLY
                  </span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0, maxWidth: '780px' }}>
                  Chronological, non-repudiable audit trail of every privileged mutation across hospital accreditation,
                  medical verification, donor contact reveals, request triage, and platform toggles.
                </p>
              </div>

              {/* Quick Telemetry Chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {auditLogs.length}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>
                    Total Events
                  </div>
                </div>

                <div style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#15803d' }}>
                    {auditLogs.filter((l) => l.targetType === 'HOSPITAL').length}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#15803d', fontWeight: 600 }}>
                    Hospital Actions
                  </div>
                </div>

                <div style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1d4ed8' }}>
                    {auditLogs.filter((l) => l.targetType === 'DOCTOR').length}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#1d4ed8', fontWeight: 600 }}>
                    Doctor Actions
                  </div>
                </div>

                <div style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#faf5ff',
                  border: '1px solid #e9d5ff',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#7e22ce' }}>
                    {auditLogs.filter((l) => l.targetType === 'DONOR').length}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#7e22ce', fontWeight: 600 }}>
                    Donor Reveals
                  </div>
                </div>

                <div style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#fff1f2',
                  border: '1px solid #fecdd3',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#be123c' }}>
                    {auditLogs.filter((l) => l.targetType === 'BLOOD_REQUEST').length}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#be123c', fontWeight: 600 }}>
                    Request Triage
                  </div>
                </div>
              </div>
            </div>

            {/* Error Alert Banner */}
            {auditLogError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#b91c1c',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <AlertTriangle size={18} />
                  <span>{auditLogError}</span>
                </div>
                <button
                  onClick={() => fetchAuditLogs()}
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Retry
                </button>
              </div>
            )}

            {/* Controls Bar: Target Type Filter, Action Filter, Operator Filter, Search */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '18px 20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}>
              {/* Row 1: Target Type Filter Pills */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>
                  Target Domain:
                </span>
                {[
                  { id: 'ALL', label: 'All Targets' },
                  { id: 'HOSPITAL', label: 'Hospitals' },
                  { id: 'DOCTOR', label: 'Doctors' },
                  { id: 'DONOR', label: 'Donors' },
                  { id: 'BLOOD_REQUEST', label: 'Blood Requests' },
                  { id: 'INVENTORY', label: 'Inventory' },
                  { id: 'HITL_TICKET', label: 'HITL Approvals' },
                  { id: 'PLATFORM_SETTING', label: 'Settings' },
                ].map((tgt) => {
                  const isSelected = auditTargetFilter === tgt.id;
                  return (
                    <button
                      key={tgt.id}
                      onClick={() => {
                        setAuditTargetFilter(tgt.id);
                        setAuditPage(1);
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: isSelected ? '1px solid var(--crimson-primary)' : '1px solid #e2e8f0',
                        backgroundColor: isSelected ? 'rgba(197, 22, 54, 0.08)' : '#ffffff',
                        color: isSelected ? 'var(--crimson-primary)' : '#475569',
                        fontSize: '0.78rem',
                        fontWeight: isSelected ? 800 : 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {tgt.label}
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Dropdowns & Search */}
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                  {/* Action Filter Dropdown */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>
                      Action:
                    </label>
                    <select
                      value={auditActionFilter}
                      onChange={(e) => {
                        setAuditActionFilter(e.target.value);
                        setAuditPage(1);
                      }}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.80rem',
                        color: '#334155',
                        backgroundColor: '#ffffff',
                        outline: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <option value="ALL">All Actions ({auditLogs.length})</option>
                      {uniqueAuditActions.map((act) => (
                        <option key={act} value={act}>
                          {act}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Operator Filter Dropdown */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b' }}>
                      Operator:
                    </label>
                    <select
                      value={auditOperatorFilter}
                      onChange={(e) => {
                        setAuditOperatorFilter(e.target.value);
                        setAuditPage(1);
                      }}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.80rem',
                        color: '#334155',
                        backgroundColor: '#ffffff',
                        outline: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <option value="ALL">All Operators</option>
                      {uniqueAuditOperators.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Clear Filters Button if any active */}
                  {(auditTargetFilter !== 'ALL' || auditActionFilter !== 'ALL' || auditOperatorFilter !== 'ALL' || auditSearch.trim()) && (
                    <button
                      onClick={() => {
                        setAuditTargetFilter('ALL');
                        setAuditActionFilter('ALL');
                        setAuditOperatorFilter('ALL');
                        setAuditSearch('');
                        setAuditPage(1);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#f8fafc',
                        fontSize: '0.76rem',
                        color: '#64748b',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <RotateCcw size={12} />
                      Reset Filters
                    </button>
                  )}
                </div>

                {/* Search Bar */}
                <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 280px', maxWidth: '380px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => {
                      setAuditSearch(e.target.value);
                      setAuditPage(1);
                    }}
                    placeholder="Search target ID, details, operator, action..."
                    style={{
                      width: '100%',
                      padding: '7px 12px 7px 34px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Audit Log Table Container */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              overflow: 'hidden',
            }}>
              {isLoadingAuditLogs ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--crimson-primary)' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Querying immutable audit records...</div>
                </div>
              ) : filteredAuditLogs.length === 0 ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                  <FileText size={40} style={{ margin: '0 auto 12px', display: 'block', opacity: 0.3 }} />
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    No Audit Records Found
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', maxWidth: '380px', margin: '0 auto' }}>
                    {auditLogs.length === 0
                      ? 'No administrative mutations have been recorded in the platform audit log yet.'
                      : 'No audit records matched your active target, action, operator, or search filters.'}
                  </div>
                  {(auditTargetFilter !== 'ALL' || auditActionFilter !== 'ALL' || auditOperatorFilter !== 'ALL' || auditSearch.trim()) && (
                    <button
                      onClick={() => {
                        setAuditTargetFilter('ALL');
                        setAuditActionFilter('ALL');
                        setAuditOperatorFilter('ALL');
                        setAuditSearch('');
                        setAuditPage(1);
                      }}
                      className="btn-primary"
                      style={{ marginTop: '16px', padding: '6px 14px', fontSize: '0.78rem' }}
                    >
                      Clear Active Filters
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        <th style={{ padding: '12px 18px', fontWeight: 700, width: '180px' }}>Timestamp (Newest First)</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Action</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Target Domain & ID</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Operator</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700 }}>Details Preview</th>
                        <th style={{ padding: '12px 18px', fontWeight: 700, textAlign: 'right', width: '90px' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody style={{ divideY: '1px solid #f1f5f9' }}>
                      {paginatedAuditLogs.map((log) => (
                        <tr
                          key={log.id}
                          style={{
                            borderBottom: '1px solid #f1f5f9',
                            transition: 'background-color 0.1s ease',
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f8fafc'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                        >
                          {/* Timestamp */}
                          <td style={{ padding: '12px 18px', color: '#334155', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                              <Clock size={13} color="#94a3b8" />
                              <span>{formatDateTime(log.createdAt)}</span>
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '2px', fontFamily: 'monospace' }}>
                              Entry #{log.id}
                            </div>
                          </td>

                          {/* Action Badge */}
                          <td style={{ padding: '12px 18px', verticalAlign: 'middle' }}>
                            <AuditActionBadge action={log.action} />
                          </td>

                          {/* Target Domain & ID */}
                          <td style={{ padding: '12px 18px', verticalAlign: 'middle' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <AuditTargetBadge targetType={log.targetType} />
                              <span style={{
                                fontFamily: 'monospace',
                                fontWeight: 700,
                                color: '#1e293b',
                                fontSize: '0.80rem',
                                backgroundColor: '#f1f5f9',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                border: '1px solid #e2e8f0',
                              }}>
                                {log.targetId || 'N/A'}
                              </span>
                            </div>
                          </td>

                          {/* Operator Attribution */}
                          <td style={{ padding: '12px 18px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#f1f5f9',
                              border: '1px solid #e2e8f0',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: '#334155',
                            }}>
                              <User size={12} color="#64748b" />
                              <span>{log.operatorName || 'Super Admin'}</span>
                            </span>
                          </td>

                          {/* Details Preview */}
                          <td style={{ padding: '12px 18px', verticalAlign: 'middle', maxWidth: '360px' }}>
                            <div style={{
                              fontSize: '0.78rem',
                              color: '#475569',
                              fontFamily: 'monospace',
                              backgroundColor: '#fafaf9',
                              border: '1px solid #f0eeeb',
                              padding: '5px 9px',
                              borderRadius: '6px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}>
                              {log.details || '—'}
                            </div>
                          </td>

                          {/* Action Button: View Details */}
                          <td style={{ padding: '12px 18px', verticalAlign: 'middle', textAlign: 'right' }}>
                            <button
                              onClick={() => {
                                setViewLogModal(log);
                                setCopiedLogDetails(false);
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '5px 10px',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#334155',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--crimson-primary)'; e.currentTarget.style.color = 'var(--crimson-primary)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#cbd5e1'; e.currentTarget.style.color = '#334155'; }}
                            >
                              <Eye size={12} />
                              <span>Inspect</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Table Footer: Pagination & Record Count */}
              {!isLoadingAuditLogs && filteredAuditLogs.length > 0 && (
                <div style={{
                  padding: '12px 20px',
                  backgroundColor: '#f8fafc',
                  borderTop: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  fontSize: '0.78rem',
                  color: '#64748b',
                }}>
                  <div>
                    Showing <strong>{((auditPage - 1) * auditPageSize) + 1}</strong> to{' '}
                    <strong>{Math.min(auditPage * auditPageSize, filteredAuditLogs.length)}</strong> of{' '}
                    <strong>{filteredAuditLogs.length}</strong> audit records
                    {filteredAuditLogs.length < auditLogs.length && (
                      <span> (filtered from {auditLogs.length} total)</span>
                    )}
                  </div>

                  {totalAuditPages > 1 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                        disabled={auditPage === 1}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: auditPage === 1 ? '#f1f5f9' : '#ffffff',
                          color: auditPage === 1 ? '#94a3b8' : '#334155',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: auditPage === 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <ChevronLeft size={13} />
                        <span>Previous</span>
                      </button>

                      <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}>
                        Page {auditPage} of {totalAuditPages}
                      </span>

                      <button
                        onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
                        disabled={auditPage === totalAuditPages}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: auditPage === totalAuditPages ? '#f1f5f9' : '#ffffff',
                          color: auditPage === totalAuditPages ? '#94a3b8' : '#334155',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: auditPage === totalAuditPages ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <span>Next</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
         * Tab 7: Platform Settings Module (Stage 7)
         * ----------------------------------------------------------------- */}
        {activeTab === 'settings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Header Banner */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              padding: '24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '18px',
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Platform Governance & Operational Controls
                  </h2>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                  }}>
                    <Sliders size={12} />
                    LIVE CONTROLS
                  </span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0, maxWidth: '780px' }}>
                  Manage system-wide emergency broadcast dispatch radiuses, public registration intake gates, and operational maintenance states.
                  Every update generates an immutable audit record in the platform log.
                </p>
              </div>

              {/* Status Indicator Badges */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(() => {
                  const mm = settings.find((s) => s.settingKey === 'maintenance_mode');
                  const isMaintenance = mm && mm.settingValue === 'TRUE';
                  return (
                    <div style={{
                      padding: '8px 14px',
                      borderRadius: '10px',
                      backgroundColor: isMaintenance ? '#fef2f2' : '#f0fdf4',
                      border: isMaintenance ? '1px solid #fecaca' : '1px solid #bbf7d0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}>
                      <div style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: isMaintenance ? '#dc2626' : '#16a34a',
                      }} />
                      <div>
                        <div style={{ fontSize: '0.70rem', color: isMaintenance ? '#991b1b' : '#166534', fontWeight: 700, textTransform: 'uppercase' }}>
                          Platform Status
                        </div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: isMaintenance ? '#b91c1c' : '#15803d' }}>
                          {isMaintenance ? 'Maintenance Active' : 'Normal Operations'}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const ebm = settings.find((s) => s.settingKey === 'emergency_broadcast_mode');
                  const mode = ebm?.settingValue || 'REGIONAL';
                  const isNational = mode === 'NATIONAL';
                  return (
                    <div style={{
                      padding: '8px 14px',
                      borderRadius: '10px',
                      backgroundColor: isNational ? '#fff1f2' : '#eff6ff',
                      border: isNational ? '1px solid #fecdd3' : '1px solid #bfdbfe',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}>
                      <Flame size={18} color={isNational ? '#be123c' : '#1d4ed8'} />
                      <div>
                        <div style={{ fontSize: '0.70rem', color: isNational ? '#9f1239' : '#1e40af', fontWeight: 700, textTransform: 'uppercase' }}>
                          Broadcast Scope
                        </div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: isNational ? '#be123c' : '#1d4ed8' }}>
                          {mode} Dispatch
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Success Alert Banner */}
            {settingsSuccess && (
              <div style={{
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#15803d',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={18} />
                  <span>{settingsSuccess}</span>
                </div>
                <button
                  onClick={() => setSettingsSuccess(null)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#15803d',
                    cursor: 'pointer',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                  }}
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Error Alert Banner */}
            {settingsError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#b91c1c',
                fontSize: '0.86rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <AlertTriangle size={18} />
                  <span>{settingsError}</span>
                </div>
                <button
                  onClick={() => fetchSettings()}
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Retry
                </button>
              </div>
            )}

            {/* Loading State */}
            {isLoadingSettings ? (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '18px',
                padding: '60px 20px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
                color: '#64748b',
              }}>
                <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block', color: 'var(--crimson-primary)' }} />
                <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading platform configuration settings...</div>
              </div>
            ) : settings.length === 0 ? (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '18px',
                padding: '60px 20px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
                color: '#64748b',
              }}>
                <Sliders size={40} style={{ margin: '0 auto 12px', display: 'block', opacity: 0.3 }} />
                <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                  No Platform Settings Found
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', maxWidth: '380px', margin: '0 auto 16px' }}>
                  The backend did not return any records from the platform_settings table.
                </div>
                <button
                  onClick={() => fetchSettings()}
                  className="btn-primary"
                  style={{ padding: '8px 16px', fontSize: '0.82rem' }}
                >
                  Retry Fetch
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                {/* -------------------------------------------------------------
                 * Setting 1: Emergency Broadcast Scope (Special Elevated Card)
                 * ------------------------------------------------------------- */}
                {(() => {
                  const setting = settings.find((s) => s.settingKey === 'emergency_broadcast_mode');
                  if (!setting) return null;
                  const meta = SETTINGS_METADATA.emergency_broadcast_mode;
                  const currentValue = setting.settingValue || 'REGIONAL';
                  const isNational = currentValue === 'NATIONAL';

                  return (
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '18px',
                      padding: '24px',
                      border: isNational ? '1px solid #fecdd3' : '1px solid #e2e8f0',
                      boxShadow: isNational ? '0 4px 16px rgba(225, 29, 72, 0.06)' : '0 4px 12px rgba(0,0,0,0.02)',
                    }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '12px',
                            backgroundColor: isNational ? '#ffe4e6' : '#eff6ff',
                            color: isNational ? '#e11d48' : '#1d4ed8',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <Flame size={24} />
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                                {meta.title}
                              </h3>
                              <span style={{
                                fontFamily: 'monospace',
                                fontSize: '0.70rem',
                                color: '#64748b',
                                backgroundColor: '#f1f5f9',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                border: '1px solid #e2e8f0',
                              }}>
                                {setting.settingKey}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                              Last updated: {formatDateTime(setting.updatedAt)}
                            </div>
                          </div>
                        </div>

                        {/* Current Value Badge */}
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 12px',
                          borderRadius: '8px',
                          backgroundColor: isNational ? '#fee2e2' : '#eff6ff',
                          color: isNational ? '#b91c1c' : '#1d4ed8',
                          border: isNational ? '1px solid #fca5a5' : '1px solid #bfdbfe',
                          fontSize: '0.80rem',
                          fontWeight: 800,
                          letterSpacing: '0.03em',
                        }}>
                          {isNational && <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#b91c1c', display: 'inline-block' }} />}
                          CURRENT: {currentValue} BROADCAST
                        </span>
                      </div>

                      <p style={{ fontSize: '0.84rem', color: '#475569', lineHeight: 1.5, margin: '0 0 16px' }}>
                        {meta.impactText}
                      </p>

                      {/* Options Grid */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                        gap: '14px',
                        marginBottom: '18px',
                      }}>
                        {meta.options.map((opt) => {
                          const isSelected = currentValue === opt.value;
                          return (
                            <div
                              key={opt.value}
                              style={{
                                border: isSelected ? `2px solid ${opt.value === 'NATIONAL' ? '#e11d48' : 'var(--crimson-primary)'}` : '1px solid #e2e8f0',
                                backgroundColor: isSelected ? (opt.value === 'NATIONAL' ? '#fff1f2' : '#fafafa') : '#ffffff',
                                borderRadius: '12px',
                                padding: '16px',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                gap: '10px',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                  <span style={{ fontSize: '0.90rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                                    {opt.label}
                                  </span>
                                  {isSelected && (
                                    <span style={{
                                      fontSize: '0.68rem',
                                      fontWeight: 800,
                                      padding: '2px 8px',
                                      borderRadius: '999px',
                                      backgroundColor: opt.badgeBg,
                                      color: opt.badgeColor,
                                      border: `1px solid ${opt.badgeBorder}`,
                                    }}>
                                      ACTIVE MODE
                                    </span>
                                  )}
                                </div>
                                <p style={{ fontSize: '0.80rem', color: '#64748b', lineHeight: 1.45, margin: 0 }}>
                                  {opt.description}
                                </p>
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                                {isSelected ? (
                                  <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    color: opt.badgeColor,
                                  }}>
                                    <CheckCircle2 size={14} /> Currently Enforced
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleOpenSettingDialog(setting, opt.value)}
                                    style={{
                                      padding: '6px 14px',
                                      borderRadius: '8px',
                                      border: '1px solid #cbd5e1',
                                      backgroundColor: '#ffffff',
                                      color: '#334155',
                                      fontSize: '0.78rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      transition: 'all 0.15s ease',
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--crimson-primary)'; e.currentTarget.style.color = 'var(--crimson-primary)'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#cbd5e1'; e.currentTarget.style.color = '#334155'; }}
                                  >
                                    Switch to {opt.value}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* -------------------------------------------------------------
                 * Section 2: Registration Gateways (3 Cards Grid)
                 * ------------------------------------------------------------- */}
                <div>
                  <div style={{ marginBottom: '14px' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                      Public Registration Intake Gateways
                    </h3>
                    <p style={{ fontSize: '0.80rem', color: 'var(--text-muted)', margin: 0 }}>
                      Control whether new volunteers, medical clinicians, and partner hospitals can register on the public portal.
                    </p>
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                    gap: '16px',
                  }}>
                    {['donor_registration_open', 'doctor_registration_open', 'hospital_registration_open'].map((key) => {
                      const setting = settings.find((s) => s.settingKey === key);
                      if (!setting) return null;
                      const meta = SETTINGS_METADATA[key];
                      const Icon = meta.icon;
                      const isOpen = setting.settingValue === 'TRUE';

                      return (
                        <div
                          key={key}
                          style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '16px',
                            padding: '20px',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '14px',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                              <div style={{
                                width: '38px',
                                height: '38px',
                                borderRadius: '10px',
                                backgroundColor: isOpen ? '#f0fdf4' : '#fef2f2',
                                color: isOpen ? '#15803d' : '#b91c1c',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}>
                                <Icon size={20} />
                              </div>

                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                backgroundColor: isOpen ? '#ecfdf5' : '#fef2f2',
                                color: isOpen ? '#047857' : '#b91c1c',
                                border: isOpen ? '1px solid #a7f3d0' : '1px solid #fecaca',
                                fontSize: '0.72rem',
                                fontWeight: 800,
                              }}>
                                {isOpen ? <CheckCircle2 size={12} /> : <Ban size={12} />}
                                {isOpen ? 'GATE OPEN' : 'GATE CLOSED'}
                              </span>
                            </div>

                            <h4 style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
                              {meta.title}
                            </h4>
                            <div style={{ fontSize: '0.70rem', color: '#64748b', fontFamily: 'monospace', marginBottom: '10px' }}>
                              {setting.settingKey}
                            </div>

                            <p style={{ fontSize: '0.80rem', color: '#475569', lineHeight: 1.45, margin: '0 0 12px' }}>
                              {isOpen ? meta.trueDesc : meta.falseDesc}
                            </p>
                          </div>

                          <div style={{
                            borderTop: '1px solid #f1f5f9',
                            paddingTop: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}>
                            <span style={{ fontSize: '0.70rem', color: '#94a3b8' }}>
                              Updated {formatDateTime(setting.updatedAt)}
                            </span>

                            <button
                              onClick={() => handleOpenSettingDialog(setting, isOpen ? 'FALSE' : 'TRUE')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '6px 12px',
                                borderRadius: '8px',
                                border: isOpen ? '1px solid #fecaca' : '1px solid #bbf7d0',
                                backgroundColor: isOpen ? '#fef2f2' : '#f0fdf4',
                                color: isOpen ? '#b91c1c' : '#15803d',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              {isOpen ? <Ban size={13} /> : <CheckCircle2 size={13} />}
                              <span>{isOpen ? 'Pause Intake' : 'Open Intake'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* -------------------------------------------------------------
                 * Section 3: Maintenance Mode (System Lockdown Card)
                 * ------------------------------------------------------------- */}
                {(() => {
                  const setting = settings.find((s) => s.settingKey === 'maintenance_mode');
                  if (!setting) return null;
                  const meta = SETTINGS_METADATA.maintenance_mode;
                  const isMaintenance = setting.settingValue === 'TRUE';

                  return (
                    <div style={{
                      backgroundColor: isMaintenance ? '#fff1f2' : '#ffffff',
                      borderRadius: '18px',
                      padding: '24px',
                      border: isMaintenance ? '2px solid #f43f5e' : '1px solid #e2e8f0',
                      boxShadow: isMaintenance ? '0 6px 20px rgba(244, 63, 94, 0.12)' : '0 4px 12px rgba(0,0,0,0.02)',
                    }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', marginBottom: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '12px',
                            backgroundColor: isMaintenance ? '#ffe4e6' : '#f8fafc',
                            color: isMaintenance ? '#e11d48' : '#475569',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <ShieldAlert size={24} />
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: isMaintenance ? '#9f1239' : 'var(--text-primary)', margin: 0 }}>
                                {meta.title}
                              </h3>
                              <span style={{
                                fontFamily: 'monospace',
                                fontSize: '0.70rem',
                                color: '#64748b',
                                backgroundColor: '#f1f5f9',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                border: '1px solid #e2e8f0',
                              }}>
                                {setting.settingKey}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                              Last updated: {formatDateTime(setting.updatedAt)}
                            </div>
                          </div>
                        </div>

                        {/* Current Status Pill */}
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 12px',
                          borderRadius: '8px',
                          backgroundColor: isMaintenance ? '#fee2e2' : '#f0fdf4',
                          color: isMaintenance ? '#b91c1c' : '#15803d',
                          border: isMaintenance ? '1px solid #fca5a5' : '1px solid #bbf7d0',
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          letterSpacing: '0.03em',
                        }}>
                          {isMaintenance && <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#b91c1c', display: 'inline-block' }} />}
                          {isMaintenance ? 'MAINTENANCE LOCKDOWN ACTIVE' : 'ONLINE • NORMAL OPERATIONS'}
                        </span>
                      </div>

                      <p style={{
                        fontSize: '0.84rem',
                        color: isMaintenance ? '#881337' : '#475569',
                        lineHeight: 1.5,
                        margin: '0 0 16px',
                      }}>
                        {isMaintenance ? meta.trueDesc : meta.falseDesc}
                      </p>

                      <div style={{
                        backgroundColor: isMaintenance ? '#ffe4e6' : '#f8fafc',
                        border: isMaintenance ? '1px solid #fecdd3' : '1px solid #e2e8f0',
                        borderRadius: '12px',
                        padding: '14px 16px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}>
                        <div style={{ fontSize: '0.78rem', color: isMaintenance ? '#9f1239' : '#64748b', maxWidth: '640px' }}>
                          <strong>Operational Impact:</strong> When Maintenance Mode is active, public forms and matching APIs present a maintenance advisory to safeguard data integrity. Super Admin and governance operations remain accessible.
                        </div>

                        <button
                          onClick={() => handleOpenSettingDialog(setting, isMaintenance ? 'FALSE' : 'TRUE')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 16px',
                            borderRadius: '10px',
                            border: isMaintenance ? '1px solid #16a34a' : '1px solid #dc2626',
                            backgroundColor: isMaintenance ? '#16a34a' : '#dc2626',
                            color: '#ffffff',
                            fontSize: '0.80rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                          }}
                        >
                          <ShieldAlert size={15} />
                          <span>{isMaintenance ? 'Restore Normal Operations' : 'Activate Maintenance Mode'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* -------------------------------------------------------------
                 * Section 4: Any Additional Unmapped Platform Settings
                 * ------------------------------------------------------------- */}
                {(() => {
                  const knownKeys = ['emergency_broadcast_mode', 'donor_registration_open', 'doctor_registration_open', 'hospital_registration_open', 'maintenance_mode'];
                  const extraSettings = settings.filter((s) => !knownKeys.includes(s.settingKey));
                  if (extraSettings.length === 0) return null;

                  return (
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '18px',
                      padding: '24px',
                      border: '1px solid #e2e8f0',
                    }}>
                      <h4 style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 12px' }}>
                        Additional Operational Settings
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {extraSettings.map((s) => (
                          <div
                            key={s.settingKey}
                            style={{
                              padding: '12px 16px',
                              borderRadius: '10px',
                              backgroundColor: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '10px',
                            }}
                          >
                            <div>
                              <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.82rem', color: '#1e293b' }}>
                                {s.settingKey}
                              </div>
                              <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                                {s.description || 'Custom configuration flag'}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.82rem', color: '#0f172a', backgroundColor: '#ffffff', padding: '3px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                                {s.settingValue}
                              </span>
                              <button
                                onClick={() => handleOpenSettingDialog(s, s.settingValue)}
                                style={{
                                  padding: '5px 12px',
                                  borderRadius: '6px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#ffffff',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Edit
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* -----------------------------------------------------------------
         * TAB 8: Reports & Analytics Module (Phase 3.3 Stage 2)
         * ----------------------------------------------------------------- */}
        {activeTab === 'analytics' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Header Banner */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              padding: '24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '18px',
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Executive Clinical & Operational Intelligence
                  </h2>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#f5f3ff',
                    color: '#7c3aed',
                    border: '1px solid #ddd6fe',
                  }}>
                    <BarChart3 size={12} />
                    LIVE TELEMETRY
                  </span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0, maxWidth: '820px' }}>
                  Aggregated, database-computed reporting on donor demographics, medical verification coverage, emergency blood demand, partner hospital accreditations, and clinician credentials.
                </p>
              </div>

              {/* Export Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  onClick={handleExportJSON}
                  disabled={!analyticsSummary || isLoadingAnalytics}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                    color: '#334155',
                    cursor: !analyticsSummary || isLoadingAnalytics ? 'not-allowed' : 'pointer',
                    opacity: !analyticsSummary || isLoadingAnalytics ? 0.6 : 1,
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => { if (analyticsSummary) e.currentTarget.style.borderColor = 'var(--crimson-primary)'; }}
                  onMouseLeave={(e) => { if (analyticsSummary) e.currentTarget.style.borderColor = '#cbd5e1'; }}
                >
                  <Download size={14} />
                  <span>Export JSON</span>
                </button>

                <button
                  onClick={handleExportCSV}
                  disabled={!analyticsSummary || isLoadingAnalytics}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                    color: '#334155',
                    cursor: !analyticsSummary || isLoadingAnalytics ? 'not-allowed' : 'pointer',
                    opacity: !analyticsSummary || isLoadingAnalytics ? 0.6 : 1,
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => { if (analyticsSummary) e.currentTarget.style.borderColor = 'var(--crimson-primary)'; }}
                  onMouseLeave={(e) => { if (analyticsSummary) e.currentTarget.style.borderColor = '#cbd5e1'; }}
                >
                  <Download size={14} />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Export Success Notification */}
            {exportNotice && (
              <div style={{
                backgroundColor: '#f0fdf4',
                borderRadius: '14px',
                padding: '12px 18px',
                border: '1px solid #bbf7d0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.82rem',
                color: '#166534',
                fontWeight: 600,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={16} color="#16a34a" />
                  <span>{exportNotice}</span>
                </div>
                <button
                  onClick={() => setExportNotice(null)}
                  style={{ background: 'none', border: 'none', color: '#166534', cursor: 'pointer', fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
            )}

            {/* Date Range & Domain Focus Bar */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '20px 24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}>
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
              }}>
                {/* Date Inputs */}
                <form
                  onSubmit={handleApplyDateFilter}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>
                      From:
                    </label>
                    <input
                      type="date"
                      value={analyticsStartDate}
                      onChange={(e) => setAnalyticsStartDate(e.target.value)}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.80rem',
                        color: 'var(--text-primary)',
                        backgroundColor: '#f8fafc',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>
                      To:
                    </label>
                    <input
                      type="date"
                      value={analyticsEndDate}
                      onChange={(e) => setAnalyticsEndDate(e.target.value)}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.80rem',
                        color: 'var(--text-primary)',
                        backgroundColor: '#f8fafc',
                        outline: 'none',
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoadingAnalytics}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--crimson-primary)',
                      border: 'none',
                      color: '#ffffff',
                      fontSize: '0.80rem',
                      fontWeight: 700,
                      cursor: isLoadingAnalytics ? 'not-allowed' : 'pointer',
                      opacity: isLoadingAnalytics ? 0.7 : 1,
                    }}
                  >
                    <CalendarRange size={14} />
                    <span>Apply Range</span>
                  </button>

                  {(analyticsStartDate || analyticsEndDate) && (
                    <button
                      type="button"
                      onClick={handleResetDateFilter}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 12px',
                        borderRadius: '8px',
                        backgroundColor: '#f1f5f9',
                        border: '1px solid #cbd5e1',
                        color: '#475569',
                        fontSize: '0.80rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <RotateCcw size={13} />
                      <span>All-Time (Reset)</span>
                    </button>
                  )}
                </form>

                {/* Domain Focus Pills */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>
                    View:
                  </span>
                  {[
                    { id: 'ALL', label: '360° All Domains' },
                    { id: 'DONORS', label: 'Donors' },
                    { id: 'REQUESTS', label: 'Requests' },
                    { id: 'HOSPITALS', label: 'Hospitals' },
                    { id: 'DOCTORS', label: 'Doctors' },
                  ].map((dom) => {
                    const isSelected = analyticsDomainFilter === dom.id;
                    return (
                      <button
                        key={dom.id}
                        type="button"
                        onClick={() => setAnalyticsDomainFilter(dom.id)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '8px',
                          fontSize: '0.74rem',
                          fontWeight: isSelected ? 800 : 600,
                          backgroundColor: isSelected ? '#0f172a' : '#f8fafc',
                          color: isSelected ? '#ffffff' : '#475569',
                          border: isSelected ? '1px solid #0f172a' : '1px solid #e2e8f0',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {dom.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Filter & Privacy Notice Strip */}
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                borderTop: '1px solid #f1f5f9',
                paddingTop: '12px',
                fontSize: '0.76rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#475569' }}>
                  <Calendar size={13} color="#64748b" />
                  <span>
                    Scope:{' '}
                    <strong>
                      {analyticsStartDate && analyticsEndDate
                        ? `${analyticsStartDate} to ${analyticsEndDate}`
                        : analyticsStartDate
                        ? `From ${analyticsStartDate} onwards`
                        : analyticsEndDate
                        ? `Up to ${analyticsEndDate}`
                        : 'All-Time Historical Registry'}
                    </strong>
                  </span>
                  {analyticsSummary?.generatedAt && (
                    <span style={{ color: '#94a3b8' }}>
                      • Generated {formatDateTime(analyticsSummary.generatedAt)}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#047857' }}>
                  <ShieldCheck size={14} color="#059669" />
                  <span style={{ fontWeight: 600 }}>
                    Healthcare Privacy: Strictly aggregate telemetry (COUNT, SUM, GROUP BY). Zero PII retrieved.
                  </span>
                </div>
              </div>
            </div>

            {/* Loading State */}
            {isLoadingAnalytics && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '48px 24px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
              }}>
                <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--crimson-primary)', marginBottom: '12px' }} />
                <h4 style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                  Generating Real-Time Analytics Intelligence...
                </h4>
                <p style={{ fontSize: '0.80rem', color: '#64748b', margin: 0 }}>
                  Executing database-level aggregation across donors, emergency blood requests, healthcare facilities, and clinician registries.
                </p>
              </div>
            )}

            {/* Error State */}
            {!isLoadingAnalytics && analyticsError && (
              <div style={{
                backgroundColor: '#fef2f2',
                borderRadius: '16px',
                padding: '24px',
                border: '1px solid #fecaca',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '16px',
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <AlertTriangle size={20} color="#b91c1c" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <h4 style={{ fontSize: '0.94rem', fontWeight: 800, color: '#991b1b', margin: '0 0 4px' }}>
                      Failed to Retrieve Analytics Telemetry
                    </h4>
                    <p style={{ fontSize: '0.80rem', color: '#b91c1c', margin: 0 }}>
                      {analyticsError}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => fetchAnalytics()}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #fca5a5',
                    color: '#991b1b',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Retry Query
                </button>
              </div>
            )}

            {/* Main Content when loaded */}
            {!isLoadingAnalytics && !analyticsError && analyticsSummary && (() => {
              const { donorAnalytics, requestAnalytics, hospitalAnalytics, doctorAnalytics } = analyticsSummary;

              const totalDonors = donorAnalytics?.totalDonors || 0;
              const approvedDonors = donorAnalytics?.approvedDonors || 0;
              const unverifiedDonors = donorAnalytics?.unverifiedDonors || 0;
              const deferredDonors = donorAnalytics?.deferredDonors || 0;
              const rejectedDonors = donorAnalytics?.rejectedDonors || 0;
              const approvedDonorPct = totalDonors > 0 ? Math.round((approvedDonors / totalDonors) * 100) : 0;

              const totalRequests = requestAnalytics?.totalRequests || 0;
              const fulfilledRequests = requestAnalytics?.fulfilledRequests || 0;
              const pendingRequests = requestAnalytics?.pendingRequests || 0;
              const criticalRequests = requestAnalytics?.criticalRequests || 0;
              const cancelledRequests = requestAnalytics?.cancelledRequests || 0;
              const totalUnits = requestAnalytics?.totalUnitsRequired || 0;
              const fulfilledReqPct = totalRequests > 0 ? Math.round((fulfilledRequests / totalRequests) * 100) : 0;

              const totalHospitals = hospitalAnalytics?.totalHospitals || 0;
              const approvedHospitals = hospitalAnalytics?.approvedHospitals || 0;
              const pendingHospitals = hospitalAnalytics?.pendingHospitals || 0;
              const suspendedHospitals = hospitalAnalytics?.suspendedHospitals || 0;
              const rejectedHospitals = hospitalAnalytics?.rejectedHospitals || 0;
              const approvedHospPct = totalHospitals > 0 ? Math.round((approvedHospitals / totalHospitals) * 100) : 0;

              const totalDoctors = doctorAnalytics?.totalDoctors || 0;
              const verifiedDoctors = doctorAnalytics?.verifiedDoctors || 0;
              const pendingDoctors = doctorAnalytics?.pendingDoctors || 0;
              const suspendedDoctors = doctorAnalytics?.suspendedDoctors || 0;
              const verifiedDocPct = totalDoctors > 0 ? Math.round((verifiedDoctors / totalDoctors) * 100) : 0;

              const isZeroOverall = totalDonors === 0 && totalRequests === 0 && totalHospitals === 0 && totalDoctors === 0;

              if (isZeroOverall) {
                return (
                  <div style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '16px',
                    padding: '48px 24px',
                    textAlign: 'center',
                    border: '1px solid #e2e8f0',
                  }}>
                    <BarChart3 size={32} style={{ color: '#94a3b8', marginBottom: '12px' }} />
                    <h4 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                      No Analytics Telemetry Found for Selected Window
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 16px', maxWidth: '480px', marginInline: 'auto' }}>
                      No donor registrations, emergency requests, or healthcare credentials matched the specified date boundaries.
                    </p>
                    <button
                      onClick={handleResetDateFilter}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--crimson-primary)',
                        color: '#ffffff',
                        border: 'none',
                        fontSize: '0.80rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Switch to All-Time Registry
                    </button>
                  </div>
                );
              }

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                  {/* Executive Metric Cards Grid (4 Top KPIs) */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '16px',
                  }}>
                    {/* Donors KPI Card */}
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      padding: '20px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <div style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '10px',
                            backgroundColor: '#fef2f2',
                            color: 'var(--crimson-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <Users size={20} />
                          </div>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            backgroundColor: '#ecfdf5',
                            color: '#047857',
                            border: '1px solid #a7f3d0',
                          }}>
                            {approvedDonorPct}% Verified
                          </span>
                        </div>
                        <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 2px' }}>
                          {totalDonors.toLocaleString()}
                        </div>
                        <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                          Total Registered Donors
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                        <span>Approved: <strong style={{ color: '#15803d' }}>{approvedDonors}</strong></span>
                        <span>Pending: <strong style={{ color: '#d97706' }}>{unverifiedDonors}</strong></span>
                        <span>Deferred: <strong style={{ color: '#2563eb' }}>{deferredDonors}</strong></span>
                      </div>
                    </div>

                    {/* Requests KPI Card */}
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      padding: '20px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <div style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '10px',
                            backgroundColor: '#fff1f2',
                            color: '#e11d48',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <Droplet size={20} />
                          </div>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            backgroundColor: '#f0fdf4',
                            color: '#166534',
                            border: '1px solid #bbf7d0',
                          }}>
                            {fulfilledReqPct}% Fulfilled
                          </span>
                        </div>
                        <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 2px' }}>
                          {totalRequests.toLocaleString()}
                        </div>
                        <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                          Emergency Blood Requests
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                        <span>Pending: <strong style={{ color: '#d97706' }}>{pendingRequests}</strong></span>
                        <span>STAT Critical: <strong style={{ color: '#b91c1c' }}>{criticalRequests}</strong></span>
                        <span>Volume: <strong style={{ color: '#0f172a' }}>{totalUnits} U</strong></span>
                      </div>
                    </div>

                    {/* Hospitals KPI Card */}
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      padding: '20px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <div style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '10px',
                            backgroundColor: '#e0f2fe',
                            color: '#0284c7',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <Building2 size={20} />
                          </div>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #bfdbfe',
                          }}>
                            {approvedHospPct}% Accredited
                          </span>
                        </div>
                        <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 2px' }}>
                          {totalHospitals.toLocaleString()}
                        </div>
                        <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                          Partner Healthcare Facilities
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                        <span>Approved: <strong style={{ color: '#15803d' }}>{approvedHospitals}</strong></span>
                        <span>Pending: <strong style={{ color: '#d97706' }}>{pendingHospitals}</strong></span>
                        <span>Suspended: <strong style={{ color: '#dc2626' }}>{suspendedHospitals}</strong></span>
                      </div>
                    </div>

                    {/* Doctors KPI Card */}
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      padding: '20px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <div style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '10px',
                            backgroundColor: '#f5f3ff',
                            color: '#7c3aed',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <Stethoscope size={20} />
                          </div>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            backgroundColor: '#ecfdf5',
                            color: '#047857',
                            border: '1px solid #a7f3d0',
                          }}>
                            {verifiedDocPct}% Verified
                          </span>
                        </div>
                        <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 2px' }}>
                          {totalDoctors.toLocaleString()}
                        </div>
                        <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                          Registered Medical Clinicians
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                        <span>Verified: <strong style={{ color: '#15803d' }}>{verifiedDoctors}</strong></span>
                        <span>Pending: <strong style={{ color: '#d97706' }}>{pendingDoctors}</strong></span>
                        <span>Suspended: <strong style={{ color: '#dc2626' }}>{suspendedDoctors}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* =========================================================
                   * SECTION 1: Donor Demographics & Medical Verification
                   * ========================================================= */}
                  {(analyticsDomainFilter === 'ALL' || analyticsDomainFilter === 'DONORS') && (
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '18px',
                      padding: '24px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '20px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Users size={18} color="var(--crimson-primary)" />
                            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Donor Demographics & Clinical Verification Coverage
                            </h3>
                          </div>
                          <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '2px 0 0' }}>
                            Distribution of registered blood donors by medical status, ABO/Rh blood groups, location, and self-service availability.
                          </p>
                        </div>

                        <span style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '3px 10px',
                          borderRadius: '6px',
                          backgroundColor: '#f8fafc',
                          color: '#475569',
                          border: '1px solid #e2e8f0',
                        }}>
                          {totalDonors} Total Donors In Scope
                        </span>
                      </div>

                      {/* Verification Status Cards Grid */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                        gap: '12px',
                      }}>
                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                            Approved (Medically Verified)
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#15803d', margin: '4px 0 2px' }}>
                            {approvedDonors}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#166534' }}>
                            {approvedDonorPct}% of donor pool
                          </div>
                        </div>

                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase' }}>
                            Unverified (Awaiting Doctor)
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b45309', margin: '4px 0 2px' }}>
                            {unverifiedDonors}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#92400e' }}>
                            Pending clinical assessment
                          </div>
                        </div>

                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#1e40af', textTransform: 'uppercase' }}>
                            Deferred (Re-Check Requested)
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#1d4ed8', margin: '4px 0 2px' }}>
                            {deferredDonors}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#1e40af' }}>
                            Temporary clinical holds
                          </div>
                        </div>

                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase' }}>
                            Rejected (Ineligible)
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b91c1c', margin: '4px 0 2px' }}>
                            {rejectedDonors}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#991b1b' }}>
                            Permanently deferred
                          </div>
                        </div>
                      </div>

                      {/* Visual Distributions: Blood Groups, Cities & Availability */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                        gap: '20px',
                      }}>
                        {/* Blood Group Breakdown */}
                        <div style={{
                          backgroundColor: '#f8fafc',
                          borderRadius: '14px',
                          padding: '18px',
                          border: '1px solid #e2e8f0',
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Blood Group Distribution
                            </h4>
                            <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>ABO/Rh Typology</span>
                          </div>
                          {renderDistributionBars(donorAnalytics?.donorsByBloodGroup, totalDonors, 'var(--crimson-primary)', 'No blood group records in this date scope.')}
                        </div>

                        {/* City / Geographic Distribution */}
                        <div style={{
                          backgroundColor: '#f8fafc',
                          borderRadius: '14px',
                          padding: '18px',
                          border: '1px solid #e2e8f0',
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Geographic Hubs (Top Cities)
                            </h4>
                            <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>Registered Location</span>
                          </div>
                          {renderDistributionBars(donorAnalytics?.donorsByCity, totalDonors, '#4f46e5', 'No city distribution records.')}
                        </div>

                        {/* Availability Status */}
                        <div style={{
                          backgroundColor: '#f8fafc',
                          borderRadius: '14px',
                          padding: '18px',
                          border: '1px solid #e2e8f0',
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Availability Readiness
                            </h4>
                            <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>Current Status</span>
                          </div>
                          {renderDistributionBars(donorAnalytics?.donorsByAvailability, totalDonors, '#10b981', 'No availability status records.')}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* =========================================================
                   * SECTION 2: Emergency Blood Request Demand & Lifecycle
                   * ========================================================= */}
                  {(analyticsDomainFilter === 'ALL' || analyticsDomainFilter === 'REQUESTS') && (
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '18px',
                      padding: '24px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '20px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Droplet size={18} color="#e11d48" />
                            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Emergency Blood Requests & Critical Demand Lifecycle
                            </h3>
                          </div>
                          <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '2px 0 0' }}>
                            Aggregated metrics on emergency dispatch tickets, fulfillment velocity, units requested, and ABO urgency.
                          </p>
                        </div>

                        <span style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '3px 10px',
                          borderRadius: '6px',
                          backgroundColor: '#fff1f2',
                          color: '#be123c',
                          border: '1px solid #fecdd3',
                        }}>
                          {totalUnits} Units Blood Demanded
                        </span>
                      </div>

                      {/* Request Lifecycle Counters Grid */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                        gap: '12px',
                      }}>
                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                            Fulfilled Requests
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#15803d', margin: '4px 0 2px' }}>
                            {fulfilledRequests}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#166534' }}>
                            {fulfilledReqPct}% fulfillment rate
                          </div>
                        </div>

                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase' }}>
                            Pending / Active Matching
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b45309', margin: '4px 0 2px' }}>
                            {pendingRequests}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#92400e' }}>
                            Under active dispatch
                          </div>
                        </div>

                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase' }}>
                            STAT Critical Urgency
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b91c1c', margin: '4px 0 2px' }}>
                            {criticalRequests}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#991b1b' }}>
                            High-priority life support
                          </div>
                        </div>

                        <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: '0.70rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                            Cancelled / Closed
                          </div>
                          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#334155', margin: '4px 0 2px' }}>
                            {cancelledRequests}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            Tickets withdrawn or expired
                          </div>
                        </div>
                      </div>

                      {/* Visual Distributions: Blood Group Demand & Request Status */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                        gap: '20px',
                      }}>
                        {/* Blood Group Demand */}
                        <div style={{
                          backgroundColor: '#f8fafc',
                          borderRadius: '14px',
                          padding: '18px',
                          border: '1px solid #e2e8f0',
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Requested Blood Group Demand
                            </h4>
                            <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>Emergency Influx</span>
                          </div>
                          {renderDistributionBars(requestAnalytics?.requestsByBloodGroup, totalRequests, '#e11d48', 'No blood request records in this date scope.')}
                        </div>

                        {/* Request Status Pipeline */}
                        <div style={{
                          backgroundColor: '#f8fafc',
                          borderRadius: '14px',
                          padding: '18px',
                          border: '1px solid #e2e8f0',
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Request Status Breakdown
                            </h4>
                            <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>Lifecycle Stages</span>
                          </div>
                          {renderDistributionBars(requestAnalytics?.requestsByStatus, totalRequests, '#f59e0b', 'No request status records.')}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* =========================================================
                   * SECTION 3 & 4: Healthcare Facilities & Clinician Credentials
                   * ========================================================= */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                    gap: '24px',
                  }}>
                    {/* Healthcare Facility Accreditation */}
                    {(analyticsDomainFilter === 'ALL' || analyticsDomainFilter === 'HOSPITALS') && (
                      <div style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '18px',
                        padding: '24px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '18px',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Building2 size={18} color="#0284c7" />
                            <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Hospital Accreditation Status
                            </h3>
                          </div>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>
                            {totalHospitals} Total
                          </span>
                        </div>

                        {/* Mini Status Breakdown */}
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(4, 1fr)',
                          gap: '10px',
                        }}>
                          <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#166534' }}>APPROVED</div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#15803d' }}>{approvedHospitals}</div>
                          </div>
                          <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#92400e' }}>PENDING</div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#b45309' }}>{pendingHospitals}</div>
                          </div>
                          <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#991b1b' }}>SUSPENDED</div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#b91c1c' }}>{suspendedHospitals}</div>
                          </div>
                          <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569' }}>REJECTED</div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#334155' }}>{rejectedHospitals}</div>
                          </div>
                        </div>

                        {/* Facility Types */}
                        <div style={{
                          backgroundColor: '#f8fafc',
                          borderRadius: '14px',
                          padding: '16px',
                          border: '1px solid #e2e8f0',
                        }}>
                          <h4 style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 12px' }}>
                            Facility Type Distribution
                          </h4>
                          {renderDistributionBars(hospitalAnalytics?.hospitalsByType, totalHospitals, '#0284c7', 'No hospital facility records.')}
                        </div>
                      </div>
                    )}

                    {/* Clinician Credential & Specialization */}
                    {(analyticsDomainFilter === 'ALL' || analyticsDomainFilter === 'DOCTORS') && (
                      <div style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '18px',
                        padding: '24px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '18px',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Stethoscope size={18} color="#7c3aed" />
                            <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                              Clinician Credential Telemetry
                            </h3>
                          </div>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>
                            {totalDoctors} Total
                          </span>
                        </div>

                        {/* Mini Status Breakdown */}
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, 1fr)',
                          gap: '10px',
                        }}>
                          <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#166534' }}>VERIFIED</div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#15803d' }}>{verifiedDoctors}</div>
                          </div>
                          <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#92400e' }}>PENDING</div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#b45309' }}>{pendingDoctors}</div>
                          </div>
                          <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', textAlign: 'center' }}>
                            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#991b1b' }}>SUSPENDED</div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#b91c1c' }}>{suspendedDoctors}</div>
                          </div>
                        </div>

                        {/* Specializations */}
                        <div style={{
                          backgroundColor: '#f8fafc',
                          borderRadius: '14px',
                          padding: '16px',
                          border: '1px solid #e2e8f0',
                        }}>
                          <h4 style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 12px' }}>
                            Clinical Specialization Distribution
                          </h4>
                          {renderDistributionBars(doctorAnalytics?.doctorsBySpecialization, totalDoctors, '#7c3aed', 'No clinician specialization records.')}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* -----------------------------------------------------------------
         * TAB 9: Blood Bank Inventory Module (Phase 3.3 Stage 4)
         * ----------------------------------------------------------------- */}
        {activeTab === 'inventory' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Header Banner */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              padding: '24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '18px',
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Blood Bank Component Inventory & Clinical Stocks
                  </h2>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#fff1f2',
                    color: '#e11d48',
                    border: '1px solid #fecdd3',
                  }}>
                    <Boxes size={12} />
                    REAL-TIME STOCK
                  </span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0, maxWidth: '820px' }}>
                  Manage component inventories across accredited partner hospitals. Track Whole Blood, PRBC, Platelets, and Plasma with audited stock adjustments, shelf-life expiry tracking, and biohazard discard workflows.
                </p>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  onClick={handleOpenCreateInventory}
                  className="btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 16px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={16} />
                  <span>Register Inventory Batch</span>
                </button>
              </div>
            </div>

            {/* Success Alert Banner */}
            {inventorySuccess && (
              <div style={{
                backgroundColor: '#f0fdf4',
                borderRadius: '14px',
                padding: '14px 18px',
                border: '1px solid #bbf7d0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.84rem',
                color: '#166534',
                fontWeight: 600,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={18} color="#16a34a" />
                  <span>{inventorySuccess}</span>
                </div>
                <button
                  onClick={() => setInventorySuccess(null)}
                  style={{ background: 'none', border: 'none', color: '#166534', cursor: 'pointer', fontWeight: 800 }}
                >
                  ✕
                </button>
              </div>
            )}

            {/* Executive Stock Overview KPI Strip (4 Cards) */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '16px',
            }}>
              {/* Card 1: Available Units */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#f0fdf4',
                    color: '#16a34a',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Droplet size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#f0fdf4',
                    color: '#166534',
                    border: '1px solid #bbf7d0',
                  }}>
                    TRANSFUSION READY
                  </span>
                </div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 2px' }}>
                  {inventorySummary?.totalAvailableUnits ?? '—'}
                </div>
                <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                  Total Clinically Available Units
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px', marginTop: '12px' }}>
                  <span>Total Batches: <strong>{inventorySummary?.totalBatches || 0}</strong></span>
                  <span>Filtered in View: <strong>{inventoryList.length}</strong></span>
                </div>
              </div>

              {/* Card 2: Expiry Warnings */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: (inventorySummary?.expiringSoonBatches > 0 || inventorySummary?.expiredBatches > 0) ? '1px solid #fde68a' : '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#fffbeb',
                    color: '#b45309',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Clock size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: inventorySummary?.expiringSoonBatches > 0 ? '#fef3c7' : '#f8fafc',
                    color: inventorySummary?.expiringSoonBatches > 0 ? '#b45309' : '#64748b',
                    border: '1px solid #fde68a',
                  }}>
                    {inventorySummary?.expiringSoonBatches || 0} &le; 7 DAYS
                  </span>
                </div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, color: inventorySummary?.expiringSoonBatches > 0 ? '#b45309' : 'var(--text-primary)', margin: '0 0 2px' }}>
                  {inventorySummary?.expiringSoonBatches ?? 0}
                </div>
                <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                  Batches Expiring Soon
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px', marginTop: '12px' }}>
                  <span>Expired Batches: <strong style={{ color: '#b91c1c' }}>{inventorySummary?.expiredBatches || 0}</strong></span>
                  <span style={{ color: '#059669' }}>Shelf-Life Monitored</span>
                </div>
              </div>

              {/* Card 3: Low-Stock Alerts */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: (inventorySummary?.lowStockBatches > 0) ? '1px solid #fecaca' : '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#fef2f2',
                    color: '#b91c1c',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <AlertTriangle size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: inventorySummary?.lowStockBatches > 0 ? '#fee2e2' : '#f8fafc',
                    color: inventorySummary?.lowStockBatches > 0 ? '#b91c1c' : '#64748b',
                    border: '1px solid #fecaca',
                  }}>
                    {inventorySummary?.lowStockBatches > 0 ? 'SHORTAGE ALERT' : 'STOCK ADEQUATE'}
                  </span>
                </div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, color: inventorySummary?.lowStockBatches > 0 ? '#b91c1c' : 'var(--text-primary)', margin: '0 0 2px' }}>
                  {inventorySummary?.lowStockBatches ?? 0}
                </div>
                <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                  Low-Stock Batches (&le; 5 Units)
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px', marginTop: '12px' }}>
                  <span>Depleted (0 Units): <strong style={{ color: '#b91c1c' }}>{lowStockAlerts.filter(a => a.availableUnits === 0).length}</strong></span>
                  <span>Threshold: <strong>5 units</strong></span>
                </div>
              </div>

              {/* Card 4: Accredited Facilities */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Building2 size={20} />
                  </div>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                  }}>
                    ACCREDITED
                  </span>
                </div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 2px' }}>
                  {inventorySummary?.unitsByHospital?.length ?? 0}
                </div>
                <div style={{ fontSize: '0.80rem', fontWeight: 600, color: '#64748b' }}>
                  Hospitals Holding Stock
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: '10px', marginTop: '12px' }}>
                  <span>Approved Total: <strong>{hospitals.filter(h => h.status === 'APPROVED').length}</strong></span>
                  <span style={{ color: '#059669' }}>Bio-Bank Compliant</span>
                </div>
              </div>
            </div>

            {/* Distribution Breakdown (Blood Groups & Component Types) */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              gap: '20px',
            }}>
              {/* Blood Group Distribution */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '0.90rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Available Units by Blood Group
                  </h4>
                  <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>ABO/Rh Typology</span>
                </div>
                {renderDistributionBars(
                  inventorySummary?.unitsByBloodGroup,
                  inventorySummary?.totalAvailableUnits,
                  'var(--crimson-primary)',
                  'No blood bank inventory batches currently recorded.'
                )}
              </div>

              {/* Component Type Distribution */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '0.90rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Component Type Breakdown
                  </h4>
                  <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>Clinical Fractions</span>
                </div>
                {renderDistributionBars(
                  (inventorySummary?.unitsByComponentType || []).map(item => ({
                    label: COMPONENT_DISPLAY_NAMES[item.label] || item.label,
                    count: item.count,
                  })),
                  inventorySummary?.totalAvailableUnits,
                  '#4f46e5',
                  'No component batches currently recorded.'
                )}
              </div>

              {/* Hospital Distribution */}
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '0.90rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Hospital Allocation Breakdown
                  </h4>
                  <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 600 }}>Facility Holdings</span>
                </div>
                {renderDistributionBars(
                  inventorySummary?.unitsByHospital,
                  inventorySummary?.totalAvailableUnits,
                  '#0284c7',
                  'No hospital stock allocations recorded.'
                )}
              </div>
            </div>

            {/* Expiry & Low-Stock Alerts Stream (if alerts exist) */}
            {(expiryAlerts.length > 0 || lowStockAlerts.length > 0) && (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                gap: '20px',
              }}>
                {/* Expiry Alerts Card */}
                {expiryAlerts.length > 0 && (
                  <div style={{
                    backgroundColor: '#fffbeb',
                    borderRadius: '16px',
                    padding: '20px',
                    border: '1px solid #fde68a',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Clock size={18} color="#b45309" />
                        <h4 style={{ fontSize: '0.92rem', fontWeight: 800, color: '#92400e', margin: 0 }}>
                          Expiry Warning Alerts ({expiryAlerts.length})
                        </h4>
                      </div>
                      <span style={{ fontSize: '0.70rem', fontWeight: 700, color: '#b45309' }}>
                        Action Required
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                      {expiryAlerts.slice(0, 5).map((alert, idx) => (
                        <div key={idx} style={{
                          backgroundColor: '#ffffff',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid #fef3c7',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '0.78rem',
                        }}>
                          <div>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              {alert.inventoryReferenceId} • {alert.bloodGroup} {alert.componentDisplayName || alert.componentType} ({alert.availableUnits} U)
                            </div>
                            <div style={{ fontSize: '0.70rem', color: '#64748b' }}>
                              {alert.hospitalName} ({alert.hospitalReferenceId})
                            </div>
                          </div>
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            backgroundColor: alert.alertLevel === 'EXPIRED' ? '#fef2f2' : (alert.alertLevel === 'URGENT' ? '#fff1f2' : '#fef3c7'),
                            color: alert.alertLevel === 'EXPIRED' ? '#b91c1c' : (alert.alertLevel === 'URGENT' ? '#be123c' : '#b45309'),
                            fontWeight: 800,
                            fontSize: '0.70rem',
                          }}>
                            {alert.daysUntilExpiry < 0 ? 'EXPIRED' : `${alert.daysUntilExpiry}d remaining`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Low-Stock Alerts Card */}
                {lowStockAlerts.length > 0 && (
                  <div style={{
                    backgroundColor: '#fef2f2',
                    borderRadius: '16px',
                    padding: '20px',
                    border: '1px solid #fecaca',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertTriangle size={18} color="#b91c1c" />
                        <h4 style={{ fontSize: '0.92rem', fontWeight: 800, color: '#991b1b', margin: 0 }}>
                          Low Stock & Depletion Warnings ({lowStockAlerts.length})
                        </h4>
                      </div>
                      <span style={{ fontSize: '0.70rem', fontWeight: 700, color: '#b91c1c' }}>
                        Stock &le; 5 Units
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                      {lowStockAlerts.slice(0, 5).map((alert, idx) => (
                        <div key={idx} style={{
                          backgroundColor: '#ffffff',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid #fee2e2',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '0.78rem',
                        }}>
                          <div>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              {alert.bloodGroup} {alert.componentDisplayName || alert.componentType}
                            </div>
                            <div style={{ fontSize: '0.70rem', color: '#64748b' }}>
                              {alert.hospitalName} • {alert.hospitalCity}
                            </div>
                          </div>
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            backgroundColor: alert.availableUnits === 0 ? '#fef2f2' : '#fffbeb',
                            color: alert.availableUnits === 0 ? '#b91c1c' : '#b45309',
                            fontWeight: 800,
                            fontSize: '0.70rem',
                          }}>
                            {alert.availableUnits} Units ({alert.alertLevel})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Filter and Search Bar */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '18px 20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}>
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}>
                {/* Search Bar */}
                <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '380px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    value={inventorySearchQuery}
                    onChange={(e) => setInventorySearchQuery(e.target.value)}
                    placeholder="Search by batch ID, hospital, location..."
                    style={{
                      width: '100%',
                      padding: '8px 12px 8px 34px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.80rem',
                      outline: 'none',
                      backgroundColor: '#f8fafc',
                    }}
                  />
                  {inventorySearchQuery && (
                    <button
                      onClick={() => setInventorySearchQuery('')}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.8rem' }}
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Filter Dropdowns */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {/* Hospital Filter */}
                  <select
                    value={inventoryHospitalFilter}
                    onChange={(e) => {
                      setInventoryHospitalFilter(e.target.value);
                      fetchInventory({ hospitalRef: e.target.value });
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      color: 'var(--text-primary)',
                      outline: 'none',
                    }}
                  >
                    <option value="ALL">All Hospitals</option>
                    {hospitals.filter(h => h.status === 'APPROVED').map(h => (
                      <option key={h.hospitalReferenceId} value={h.hospitalReferenceId}>
                        {h.hospitalName} ({h.hospitalReferenceId})
                      </option>
                    ))}
                  </select>

                  {/* Blood Group Filter */}
                  <select
                    value={inventoryBloodGroupFilter}
                    onChange={(e) => {
                      setInventoryBloodGroupFilter(e.target.value);
                      fetchInventory({ bloodGroup: e.target.value });
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      color: 'var(--text-primary)',
                      outline: 'none',
                    }}
                  >
                    <option value="ALL">All Blood Groups</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>

                  {/* Component Filter */}
                  <select
                    value={inventoryComponentFilter}
                    onChange={(e) => {
                      setInventoryComponentFilter(e.target.value);
                      fetchInventory({ componentType: e.target.value });
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      color: 'var(--text-primary)',
                      outline: 'none',
                    }}
                  >
                    <option value="ALL">All Components</option>
                    <option value="WHOLE_BLOOD">Whole Blood</option>
                    <option value="PRBC">Packed Red Blood Cells (PRBC)</option>
                    <option value="PLATELETS">Platelets</option>
                    <option value="PLASMA">Fresh Frozen Plasma</option>
                  </select>

                  {/* Status Filter */}
                  <select
                    value={inventoryStatusFilter}
                    onChange={(e) => {
                      setInventoryStatusFilter(e.target.value);
                      fetchInventory({ status: e.target.value });
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      color: 'var(--text-primary)',
                      outline: 'none',
                    }}
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="AVAILABLE">Available</option>
                    <option value="RESERVED">Reserved</option>
                    <option value="EXPIRED">Expired</option>
                    <option value="TRANSFUSED">Transfused</option>
                    <option value="DISCARDED">Discarded</option>
                  </select>

                  {/* Expiry Filter */}
                  <select
                    value={inventoryExpiryFilter}
                    onChange={(e) => {
                      setInventoryExpiryFilter(e.target.value);
                      fetchInventory({ expiryFilter: e.target.value });
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      color: 'var(--text-primary)',
                      outline: 'none',
                    }}
                  >
                    <option value="ALL">All Expiries</option>
                    <option value="EXPIRING_SOON">Expiring in &le; 7 Days</option>
                  </select>

                  {/* Reset Filter Button */}
                  {(inventoryHospitalFilter !== 'ALL' || inventoryBloodGroupFilter !== 'ALL' || inventoryComponentFilter !== 'ALL' || inventoryStatusFilter !== 'ALL' || inventoryExpiryFilter !== 'ALL' || inventorySearchQuery) && (
                    <button
                      onClick={() => {
                        setInventoryHospitalFilter('ALL');
                        setInventoryBloodGroupFilter('ALL');
                        setInventoryComponentFilter('ALL');
                        setInventoryStatusFilter('ALL');
                        setInventoryExpiryFilter('ALL');
                        setInventorySearchQuery('');
                        fetchInventory({ hospitalRef: 'ALL', bloodGroup: 'ALL', componentType: 'ALL', status: 'ALL', expiryFilter: 'ALL' });
                      }}
                      style={{
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f1f5f9',
                        color: '#475569',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <RotateCcw size={12} />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Loading State */}
            {isLoadingInventory && (
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '48px 24px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
              }}>
                <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--crimson-primary)', marginBottom: '12px' }} />
                <h4 style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                  Loading Blood Bank Inventory...
                </h4>
                <p style={{ fontSize: '0.80rem', color: '#64748b', margin: 0 }}>
                  Retrieving real-time stock batches and checking expiration windows.
                </p>
              </div>
            )}

            {/* Error State */}
            {!isLoadingInventory && inventoryError && (
              <div style={{
                backgroundColor: '#fef2f2',
                borderRadius: '16px',
                padding: '24px',
                border: '1px solid #fecaca',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '16px',
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <AlertTriangle size={20} color="#b91c1c" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <h4 style={{ fontSize: '0.94rem', fontWeight: 800, color: '#991b1b', margin: '0 0 4px' }}>
                      Failed to Load Blood Bank Inventory
                    </h4>
                    <p style={{ fontSize: '0.80rem', color: '#b91c1c', margin: 0 }}>
                      {inventoryError}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => fetchInventory()}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #fca5a5',
                    color: '#991b1b',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Retry Query
                </button>
              </div>
            )}

            {/* Inventory Table */}
            {!isLoadingInventory && !inventoryError && (() => {
              const query = inventorySearchQuery.trim().toLowerCase();
              const filteredList = inventoryList.filter((b) => {
                if (!query) return true;
                const matchRef = (b.inventoryReferenceId || '').toLowerCase().includes(query);
                const matchHosp = (b.hospitalName || '').toLowerCase().includes(query) || (b.hospitalReferenceId || '').toLowerCase().includes(query);
                const matchCity = (b.hospitalCity || '').toLowerCase().includes(query);
                const matchLoc = (b.storageLocation || '').toLowerCase().includes(query);
                const matchGroup = (b.bloodGroup || '').toLowerCase().includes(query);
                return matchRef || matchHosp || matchCity || matchLoc || matchGroup;
              });

              if (filteredList.length === 0) {
                return (
                  <div style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '16px',
                    padding: '48px 24px',
                    textAlign: 'center',
                    border: '1px solid #e2e8f0',
                  }}>
                    <Boxes size={32} style={{ color: '#94a3b8', marginBottom: '12px' }} />
                    <h4 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                      No Blood Bank Inventory Batches Found
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 16px', maxWidth: '480px', marginInline: 'auto' }}>
                      {inventorySearchQuery || inventoryHospitalFilter !== 'ALL' || inventoryBloodGroupFilter !== 'ALL'
                        ? 'No inventory batches matched the specified search and filter criteria.'
                        : 'No component batches have been registered yet for accredited partner hospitals.'}
                    </p>
                    <button
                      onClick={handleOpenCreateInventory}
                      className="btn-primary"
                      style={{
                        padding: '8px 16px',
                        borderRadius: '8px',
                        fontSize: '0.80rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Register First Batch
                    </button>
                  </div>
                );
              }

              return (
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                  overflow: 'hidden',
                }}>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          <th style={{ padding: '14px 18px', fontWeight: 800 }}>Batch Reference</th>
                          <th style={{ padding: '14px 18px', fontWeight: 800 }}>Hospital Facility</th>
                          <th style={{ padding: '14px 18px', fontWeight: 800 }}>Group</th>
                          <th style={{ padding: '14px 18px', fontWeight: 800 }}>Component</th>
                          <th style={{ padding: '14px 18px', fontWeight: 800 }}>Units</th>
                          <th style={{ padding: '14px 18px', fontWeight: 800 }}>Status</th>
                          <th style={{ padding: '14px 18px', fontWeight: 800 }}>Expiry & Shelf-Life</th>
                          <th style={{ padding: '14px 18px', fontWeight: 800, textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody style={{ divideY: '1px solid #f1f5f9' }}>
                        {filteredList.map((batch) => {
                          const isZero = batch.availableUnits === 0;
                          const isLow = batch.availableUnits > 0 && batch.availableUnits <= 5;
                          const isExpired = batch.isExpired || batch.status === 'EXPIRED';

                          return (
                            <tr
                              key={batch.inventoryReferenceId}
                              style={{
                                borderBottom: '1px solid #f1f5f9',
                                transition: 'background-color 0.15s ease',
                              }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
                            >
                              {/* Batch Reference */}
                              <td style={{ padding: '14px 18px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontFamily: 'monospace', fontWeight: 800, color: 'var(--crimson-primary)' }}>
                                    {batch.inventoryReferenceId}
                                  </span>
                                </div>
                                {batch.storageLocation && (
                                  <div style={{ fontSize: '0.70rem', color: '#64748b', marginTop: '2px' }}>
                                    {batch.storageLocation}
                                  </div>
                                )}
                              </td>

                              {/* Hospital */}
                              <td style={{ padding: '14px 18px' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                  {batch.hospitalName || '—'}
                                </div>
                                <div style={{ fontSize: '0.70rem', color: '#64748b' }}>
                                  {batch.hospitalReferenceId} • {batch.hospitalCity || 'Hospital'}
                                </div>
                              </td>

                              {/* Blood Group */}
                              <td style={{ padding: '14px 18px' }}>
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  backgroundColor: '#fee2e2',
                                  color: 'var(--crimson-primary)',
                                  fontWeight: 800,
                                  fontSize: '0.76rem',
                                  border: '1px solid #fecaca',
                                }}>
                                  {batch.bloodGroup}
                                </span>
                              </td>

                              {/* Component Type */}
                              <td style={{ padding: '14px 18px', fontWeight: 600, color: '#334155' }}>
                                {batch.componentDisplayName || COMPONENT_DISPLAY_NAMES[batch.componentType] || batch.componentType}
                              </td>

                              {/* Units Available */}
                              <td style={{ padding: '14px 18px' }}>
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '3px 9px',
                                  borderRadius: '8px',
                                  backgroundColor: isZero ? '#fef2f2' : (isLow ? '#fffbeb' : '#f0fdf4'),
                                  color: isZero ? '#b91c1c' : (isLow ? '#b45309' : '#15803d'),
                                  fontWeight: 800,
                                  fontSize: '0.80rem',
                                  border: `1px solid ${isZero ? '#fecaca' : (isLow ? '#fde68a' : '#bbf7d0')}`,
                                }}>
                                  {batch.availableUnits} Units
                                </span>
                              </td>

                              {/* Status Badge */}
                              <td style={{ padding: '14px 18px' }}>
                                <InventoryStatusBadge status={batch.status} isExpired={batch.isExpired} />
                              </td>

                              {/* Expiry Date & Warning */}
                              <td style={{ padding: '14px 18px' }}>
                                <div style={{ fontWeight: 700, color: isExpired ? '#b91c1c' : '#334155' }}>
                                  {batch.expiryDate || '—'}
                                </div>
                                <div style={{ fontSize: '0.70rem', marginTop: '2px' }}>
                                  {isExpired ? (
                                    <span style={{ color: '#b91c1c', fontWeight: 700 }}>Past shelf-life</span>
                                  ) : batch.daysUntilExpiry <= 7 ? (
                                    <span style={{ color: '#b45309', fontWeight: 700 }}>{batch.daysUntilExpiry} days left</span>
                                  ) : (
                                    <span style={{ color: '#64748b' }}>{batch.daysUntilExpiry} days left</span>
                                  )}
                                </div>
                              </td>

                              {/* Actions */}
                              <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                  <button
                                    onClick={() => handleOpenStockAdjustment(batch)}
                                    title="Audited Stock Adjustment"
                                    style={{
                                      padding: '5px 10px',
                                      borderRadius: '6px',
                                      backgroundColor: '#f1f5f9',
                                      border: '1px solid #cbd5e1',
                                      color: '#334155',
                                      fontSize: '0.74rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                    }}
                                  >
                                    <Edit3 size={13} />
                                    <span>Stock</span>
                                  </button>

                                  <button
                                    onClick={() => handleOpenStatusChange(batch)}
                                    title="Transition Status"
                                    style={{
                                      padding: '5px 10px',
                                      borderRadius: '6px',
                                      backgroundColor: '#ffffff',
                                      border: '1px solid #cbd5e1',
                                      color: '#334155',
                                      fontSize: '0.74rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Status
                                  </button>

                                  <button
                                    onClick={() => handleOpenDiscard(batch)}
                                    title="Discard Batch"
                                    style={{
                                      padding: '5px 8px',
                                      borderRadius: '6px',
                                      backgroundColor: '#fef2f2',
                                      border: '1px solid #fecaca',
                                      color: '#b91c1c',
                                      fontSize: '0.74rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                    }}
                                  >
                                    <Trash2 size={13} />
                                  </button>

                                  <button
                                    onClick={() => setSelectedInventory(batch)}
                                    title="Inspect Details"
                                    style={{
                                      padding: '5px 8px',
                                      borderRadius: '6px',
                                      backgroundColor: '#f8fafc',
                                      border: '1px solid #e2e8f0',
                                      color: '#64748b',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                    }}
                                  >
                                    <Eye size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* =================================================================
         * TAB 10: Human-in-the-Loop (HITL) Approvals Queue (Phase 5.3 Stage 5)
         * ================================================================= */}
        {activeTab === 'approvals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Header Banner */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              padding: '24px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '18px',
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Human-in-the-Loop (HITL) Sensitive Operation Approvals
                  </h2>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '3px 9px',
                    borderRadius: '20px',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                  }}>
                    Role: ROLE_ADMIN
                  </span>
                </div>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0 }}>
                  Review, inspect, and confirm or reject staged sensitive administrative operations initiated by AI agents and operators.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => fetchHitlTickets()}
                  disabled={isLoadingHitl}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 16px',
                    borderRadius: '10px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: '#334155',
                    cursor: isLoadingHitl ? 'not-allowed' : 'pointer',
                  }}
                >
                  <RefreshCw size={14} className={isLoadingHitl ? 'animate-spin' : ''} />
                  <span>Refresh Queue</span>
                </button>
              </div>
            </div>

            {/* Success Alert Banner */}
            {hitlSuccess && (
              <div style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                color: '#065f46',
                fontSize: '0.86rem',
                fontWeight: 600,
              }}>
                <CheckCircle2 size={18} color="#059669" />
                <span>{hitlSuccess}</span>
              </div>
            )}

            {/* Error Alert Banner */}
            {hitlError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '14px',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                color: '#991b1b',
                fontSize: '0.86rem',
                fontWeight: 600,
              }}>
                <AlertCircle size={18} color="#dc2626" />
                <span>{hitlError}</span>
              </div>
            )}

            {/* Security Notice */}
            <div style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '14px',
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
              fontSize: '0.82rem',
              color: '#92400e',
              lineHeight: 1.5,
            }}>
              <ShieldAlert size={18} color="#d97706" style={{ marginTop: '2px', flexShrink: 0 }} />
              <div>
                <strong>Super Admin Governance Notice:</strong> Confirmed tickets immediately trigger live database mutations within an atomic transaction. Ticket row locking, canonical parameter hashing, and database-time expiration are enforced server-side. Sensitive donor contact reveals log an indelible audit record.
              </div>
            </div>

            {/* Filter Pills */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              backgroundColor: '#ffffff',
              padding: '14px 18px',
              borderRadius: '14px',
              border: '1px solid #e2e8f0',
            }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: 'All Tickets' },
                  { id: 'PENDING', label: 'Pending Review' },
                  { id: 'EXECUTED', label: 'Executed' },
                  { id: 'OTHER', label: 'Terminal / Rejected / Expired' },
                ].map((f) => {
                  const isActive = hitlStatusFilter === f.id;
                  let count = 0;
                  if (f.id === 'ALL') count = hitlTickets.length;
                  else if (f.id === 'PENDING') count = hitlTickets.filter((t) => t.status === 'PENDING').length;
                  else if (f.id === 'EXECUTED') count = hitlTickets.filter((t) => t.status === 'EXECUTED').length;
                  else count = hitlTickets.filter((t) => ['REJECTED', 'EXPIRED', 'FAILED', 'CANCELLED'].includes(t.status)).length;

                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setHitlStatusFilter(f.id);
                        if (f.id === 'PENDING' || f.id === 'EXECUTED') {
                          fetchHitlTickets(f.id);
                        } else {
                          fetchHitlTickets('ALL');
                        }
                      }}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '20px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        border: isActive ? '1px solid #3b82f6' : '1px solid #cbd5e1',
                        backgroundColor: isActive ? '#eff6ff' : '#ffffff',
                        color: isActive ? '#1d4ed8' : '#64748b',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <span>{f.label}</span>
                      <span style={{
                        padding: '2px 6px',
                        borderRadius: '10px',
                        fontSize: '0.68rem',
                        backgroundColor: isActive ? '#dbeafe' : '#f1f5f9',
                        color: isActive ? '#1e40af' : '#64748b',
                      }}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div style={{ fontSize: '0.80rem', color: '#64748b' }}>
                Showing <strong>{(() => {
                  if (hitlStatusFilter === 'ALL') return hitlTickets.length;
                  if (hitlStatusFilter === 'PENDING') return hitlTickets.filter(t => t.status === 'PENDING').length;
                  if (hitlStatusFilter === 'EXECUTED') return hitlTickets.filter(t => t.status === 'EXECUTED').length;
                  return hitlTickets.filter(t => ['REJECTED', 'EXPIRED', 'FAILED', 'CANCELLED'].includes(t.status)).length;
                })()}</strong> tickets
              </div>
            </div>

            {/* Tickets Grid / List */}
            {isLoadingHitl && hitlTickets.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '60px 20px',
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
              }}>
                <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--color-primary)', marginBottom: '12px' }} />
                <p style={{ fontSize: '0.88rem', color: '#64748b' }}>Loading administrative approval tickets...</p>
              </div>
            ) : (() => {
              const filtered = hitlTickets.filter((t) => {
                if (hitlStatusFilter === 'ALL') return true;
                if (hitlStatusFilter === 'PENDING') return t.status === 'PENDING';
                if (hitlStatusFilter === 'EXECUTED') return t.status === 'EXECUTED';
                return ['REJECTED', 'EXPIRED', 'FAILED', 'CANCELLED'].includes(t.status);
              });

              if (filtered.length === 0) {
                return (
                  <div style={{
                    textAlign: 'center',
                    padding: '60px 20px',
                    backgroundColor: '#ffffff',
                    borderRadius: '16px',
                    border: '1px dashed #cbd5e1',
                  }}>
                    <ShieldCheck size={36} color="#94a3b8" style={{ marginBottom: '12px' }} />
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                      No Approval Tickets Found
                    </h3>
                    <p style={{ fontSize: '0.84rem', color: '#64748b', maxWidth: '420px', margin: '0 auto' }}>
                      {hitlStatusFilter === 'PENDING'
                        ? 'There are currently no sensitive operations awaiting Super Admin authorization.'
                        : 'No staged tickets match the current filter selection.'}
                    </p>
                  </div>
                );
              }

              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '16px' }}>
                  {filtered.map((ticket) => (
                    <HitlTicketCard
                      key={ticket.ticketReferenceId}
                      ticket={ticket}
                      onInspect={(t) => setSelectedHitlTicket(t)}
                    />
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* =====================================================================
       * Modal 10: Register New Inventory Batch Modal (Stage 4)
       * ===================================================================== */}
      {showCreateInventoryModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '580px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#fee2e2',
                  color: 'var(--crimson-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Boxes size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Register Blood Inventory Batch
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Accredited partner hospital component intake
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowCreateInventoryModal(false)}
                disabled={isSubmittingInventory}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            {/* Error Message */}
            {createInventoryError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '12px',
                padding: '12px 14px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                color: '#b91c1c',
                fontSize: '0.82rem',
              }}>
                <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                <span>{createInventoryError}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmitCreateInventory} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Hospital Selection */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Accredited Hospital Holding Stock *
                </label>
                {(() => {
                  const approvedHosps = hospitals.filter(h => h.status === 'APPROVED');
                  if (approvedHosps.length === 0) {
                    return (
                      <div style={{
                        padding: '12px',
                        borderRadius: '10px',
                        backgroundColor: '#fffbeb',
                        border: '1px solid #fde68a',
                        fontSize: '0.78rem',
                        color: '#92400e',
                      }}>
                        <AlertTriangle size={14} style={{ display: 'inline', marginRight: '6px' }} />
                        No APPROVED hospitals found. Only accredited hospitals can hold inventory. Please verify partner facilities in the Hospitals tab.
                      </div>
                    );
                  }
                  return (
                    <select
                      value={createInvHospitalRef}
                      onChange={(e) => setCreateInvHospitalRef(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        backgroundColor: '#ffffff',
                      }}
                    >
                      {approvedHosps.map(h => (
                        <option key={h.hospitalReferenceId} value={h.hospitalReferenceId}>
                          {h.hospitalName} ({h.hospitalReferenceId}) • {h.city}
                        </option>
                      ))}
                    </select>
                  );
                })()}
              </div>

              {/* Blood Group and Component Type Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Blood Group (ABO/Rh) *
                  </label>
                  <select
                    value={createInvBloodGroup}
                    onChange={(e) => setCreateInvBloodGroup(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                      backgroundColor: '#ffffff',
                      fontWeight: 700,
                    }}
                  >
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Component Type *
                  </label>
                  <select
                    value={createInvComponentType}
                    onChange={(e) => handleComponentTypeChangeInCreate(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <option value="WHOLE_BLOOD">Whole Blood (~35d)</option>
                    <option value="PRBC">Packed Red Blood Cells (PRBC ~42d)</option>
                    <option value="PLATELETS">Platelets (~5d)</option>
                    <option value="PLASMA">Fresh Frozen Plasma (~365d)</option>
                  </select>
                </div>
              </div>

              {/* Units & Storage Location Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Available Units *
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={createInvUnits}
                    onChange={(e) => setCreateInvUnits(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Storage Unit / Location
                  </label>
                  <input
                    type="text"
                    value={createInvStorageLocation}
                    onChange={(e) => setCreateInvStorageLocation(e.target.value)}
                    placeholder="e.g. Cold Room 2, Rack 4, Shelf A"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>
              </div>

              {/* Dates Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Collection Date
                  </label>
                  <input
                    type="date"
                    value={createInvCollectionDate}
                    onChange={(e) => setCreateInvCollectionDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Expiry Date *
                  </label>
                  <input
                    type="date"
                    value={createInvExpiryDate}
                    onChange={(e) => setCreateInvExpiryDate(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>
              </div>

              {/* Audit attribution footer */}
              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '10px 14px',
                fontSize: '0.74rem',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <ShieldCheck size={16} color="#059669" />
                <span>
                  Audit Attribution: Action will be permanently recorded in the immutable platform log under operator <strong>{operatorName}</strong>.
                </span>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateInventoryModal(false)}
                  disabled={isSubmittingInventory}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingInventory || hospitals.filter(h => h.status === 'APPROVED').length === 0}
                  className="btn-primary"
                  style={{
                    padding: '9px 20px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: (isSubmittingInventory || hospitals.filter(h => h.status === 'APPROVED').length === 0) ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSubmittingInventory ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Registering Batch...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Register Component Batch</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 11: Audited Stock Adjustment Modal (Stage 4)
       * ===================================================================== */}
      {stockAdjustmentModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '520px',
            width: '100%',
            padding: '26px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Edit3 size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Audited Stock Adjustment
                  </h3>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    Batch: {stockAdjustmentModal.inventoryReferenceId}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setStockAdjustmentModal(null)}
                disabled={isSubmittingAdjustment}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            {/* Target Batch Info Strip */}
            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '12px 14px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.80rem',
            }}>
              <div>
                <div style={{ fontWeight: 800, color: '#0f172a' }}>
                  {stockAdjustmentModal.bloodGroup} • {stockAdjustmentModal.componentDisplayName || stockAdjustmentModal.componentType}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  {stockAdjustmentModal.hospitalName} ({stockAdjustmentModal.hospitalReferenceId})
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.70rem', color: '#64748b' }}>Current Stock</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {stockAdjustmentModal.availableUnits} Units
                </div>
              </div>
            </div>

            {/* Error banner */}
            {adjustmentError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 12px',
                marginBottom: '14px',
                color: '#b91c1c',
                fontSize: '0.80rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                <span>{adjustmentError}</span>
              </div>
            )}

            {/* Adjustment Form */}
            <form onSubmit={handleSubmitStockAdjustment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  New Units Count *
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <input
                    type="number"
                    min="0"
                    value={adjustUnits}
                    onChange={(e) => setAdjustUnits(e.target.value)}
                    required
                    style={{
                      width: '120px',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.90rem',
                      fontWeight: 800,
                    }}
                  />
                  {/* Live Delta Display */}
                  <div style={{ fontSize: '0.80rem', fontWeight: 700 }}>
                    {(() => {
                      const prev = stockAdjustmentModal.availableUnits || 0;
                      const next = Number(adjustUnits) || 0;
                      const delta = next - prev;
                      const color = delta > 0 ? '#15803d' : (delta < 0 ? '#b91c1c' : '#64748b');
                      return (
                        <span style={{ color }}>
                          Change: {delta > 0 ? `+${delta}` : delta} units
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Clinical / Operational Justification *
                </label>
                <textarea
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Explain the reason for this stock adjustment (e.g. inventory recount, cold chain replenishment, drive batch intake)..."
                  rows={3}
                  required
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.80rem',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setStockAdjustmentModal(null)}
                  disabled={isSubmittingAdjustment}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    fontSize: '0.80rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdjustment}
                  className="btn-primary"
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                    cursor: isSubmittingAdjustment ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSubmittingAdjustment ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Adjusting...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Commit Adjustment</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 12: Inventory Status Transition Modal (Stage 4)
       * ===================================================================== */}
      {statusChangeModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '500px',
            width: '100%',
            padding: '26px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Activity size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Update Batch Status
                  </h3>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    {statusChangeModal.inventoryReferenceId} • Current: <strong>{statusChangeModal.status}</strong>
                  </span>
                </div>
              </div>
              <button
                onClick={() => setStatusChangeModal(null)}
                disabled={isSubmittingStatusChange}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            {statusChangeError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 12px',
                marginBottom: '14px',
                color: '#b91c1c',
                fontSize: '0.80rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                <span>{statusChangeError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitStatusChange} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Target Inventory Status *
                </label>
                <select
                  value={targetInventoryStatus}
                  onChange={(e) => setTargetInventoryStatus(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                  }}
                >
                  <option value="AVAILABLE">AVAILABLE (Available for Transfusion)</option>
                  <option value="RESERVED">RESERVED (Reserved for Cross-Match)</option>
                  <option value="EXPIRED">EXPIRED (Expired / Past Shelf-Life)</option>
                  <option value="TRANSFUSED">TRANSFUSED (Transfused to Patient)</option>
                  <option value="DISCARDED">DISCARDED (Biohazard Destroyed)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Reason for Transition *
                </label>
                <textarea
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Clinical reason (e.g. cross-match reservation for surgery, routine expiration inspection)..."
                  rows={3}
                  required
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.80rem',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setStatusChangeModal(null)}
                  disabled={isSubmittingStatusChange}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    fontSize: '0.80rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingStatusChange}
                  className="btn-primary"
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                    cursor: isSubmittingStatusChange ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSubmittingStatusChange ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Apply Transition</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 13: Discard Biohazard Batch Modal (Stage 4)
       * ===================================================================== */}
      {discardModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '500px',
            width: '100%',
            padding: '26px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #fecaca',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  backgroundColor: '#fee2e2',
                  color: '#b91c1c',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Trash2 size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#b91c1c' }}>
                    Biohazard Discard & Destruction
                  </h3>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    Batch: {discardModal.inventoryReferenceId}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setDiscardModal(null)}
                disabled={isSubmittingDiscard}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            {/* Warning Alert */}
            <div style={{
              backgroundColor: '#fff1f2',
              border: '1px solid #fecdd3',
              borderRadius: '12px',
              padding: '12px 14px',
              marginBottom: '16px',
              fontSize: '0.80rem',
              color: '#9f1239',
              lineHeight: 1.45,
            }}>
              <strong>Biohazard Action Warning:</strong> Discarding batch <strong>{discardModal.inventoryReferenceId}</strong> will permanently reduce its available units to <strong>0</strong> and mark its status as <strong>DISCARDED</strong>. This action is irreversible and recorded in the append-only audit trail.
            </div>

            {discardError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 12px',
                marginBottom: '14px',
                color: '#b91c1c',
                fontSize: '0.80rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                <span>{discardError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitDiscard} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Medical / Disposal Justification *
                </label>
                <textarea
                  value={discardReason}
                  onChange={(e) => setDiscardReason(e.target.value)}
                  placeholder="Specify why this batch is being destroyed (e.g. past safe transfusion shelf-life, bag leak, clotted platelets, hemolysis)..."
                  rows={3}
                  required
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.80rem',
                    resize: 'vertical',
                  }}
                />
              </div>

              {/* Confirmation checkbox */}
              <label style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                fontSize: '0.78rem',
                color: '#475569',
                cursor: 'pointer',
              }}>
                <input
                  type="checkbox"
                  checked={confirmDiscard}
                  onChange={(e) => setConfirmDiscard(e.target.checked)}
                  style={{ marginTop: '2px' }}
                />
                <span>
                  I confirm that {discardModal.availableUnits} units of {discardModal.bloodGroup} {discardModal.componentDisplayName || discardModal.componentType} have been discarded in accordance with clinical waste disposal protocols.
                </span>
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setDiscardModal(null)}
                  disabled={isSubmittingDiscard}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    fontSize: '0.80rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDiscard || !confirmDiscard}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                    backgroundColor: '#dc2626',
                    border: 'none',
                    color: '#ffffff',
                    cursor: (isSubmittingDiscard || !confirmDiscard) ? 'not-allowed' : 'pointer',
                    opacity: (isSubmittingDiscard || !confirmDiscard) ? 0.6 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSubmittingDiscard ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Discarding...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 size={14} />
                      <span>Confirm Biohazard Discard</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 14: Batch Details Inspection Modal (Stage 4)
       * ===================================================================== */}
      {selectedInventory && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '560px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#fee2e2',
                  color: 'var(--crimson-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Boxes size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Inventory Batch Specifications
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Reference: {selectedInventory.inventoryReferenceId}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedInventory(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.82rem' }}>
              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '14px',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '12px',
              }}>
                <div>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>BLOOD GROUP</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--crimson-primary)' }}>
                    {selectedInventory.bloodGroup}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>AVAILABLE UNITS</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                    {selectedInventory.availableUnits} Units
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>COMPONENT</div>
                  <div style={{ fontWeight: 700, color: '#334155' }}>
                    {selectedInventory.componentDisplayName || selectedInventory.componentType}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>STATUS</div>
                  <div style={{ marginTop: '2px' }}>
                    <InventoryStatusBadge status={selectedInventory.status} isExpired={selectedInventory.isExpired} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>HOSPITAL FACILITY</div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedInventory.hospitalName}</div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{selectedInventory.hospitalReferenceId} • {selectedInventory.hospitalCity}</div>
                </div>

                <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>STORAGE LOCATION</div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedInventory.storageLocation || 'Default Bio-Storage'}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>COLLECTION DATE</div>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{selectedInventory.collectionDate || '—'}</div>
                </div>

                <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: 700 }}>EXPIRATION DATE</div>
                  <div style={{ fontWeight: 700, color: selectedInventory.isExpired ? '#b91c1c' : '#334155' }}>
                    {selectedInventory.expiryDate || '—'}
                  </div>
                  <div style={{ fontSize: '0.70rem', color: '#64748b' }}>
                    {selectedInventory.isExpired ? 'Past shelf-life' : `${selectedInventory.daysUntilExpiry} days remaining`}
                  </div>
                </div>
              </div>

              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '0.72rem',
                color: '#64748b',
                display: 'flex',
                justifyContent: 'space-between',
              }}>
                <span>Registered: {formatDateTime(selectedInventory.createdAt)}</span>
                <span>Last Updated: {formatDateTime(selectedInventory.updatedAt)}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  onClick={() => setSelectedInventory(null)}
                  className="btn-primary"
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontSize: '0.80rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {reviewHospital && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '580px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#fee2e2',
                  color: 'var(--crimson-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <FileCheck2 size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Accreditation & License Review
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {reviewHospital.hospitalReferenceId} • {reviewHospital.hospitalName}
                  </span>
                </div>
              </div>
              <button
                onClick={handleCloseReview}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '20px',
              fontSize: '0.82rem',
              color: '#92400e',
              lineHeight: 1.5,
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <strong>Mandatory License Verification:</strong>
              </div>
              <div>
                Approval strictly requires manual verification of the registered clinical establishment license number:
              </div>
              <div style={{
                marginTop: '8px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                border: '1px solid #fde68a',
                fontFamily: 'monospace',
                fontSize: '0.9rem',
                fontWeight: 800,
                color: '#0f172a',
                display: 'inline-block',
              }}>
                Registration / License #: {reviewHospital.regNumber}
              </div>
            </div>

            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '20px',
              fontSize: '0.82rem',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
            }}>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Facility Type:</span>
                <strong>{reviewHospital.hospitalType}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>City / Address:</span>
                <strong>{reviewHospital.city} ({reviewHospital.address})</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Contact Person:</span>
                <strong>{reviewHospital.contactPerson}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Contact Channels:</span>
                <strong>{reviewHospital.phone} • {reviewHospital.email}</strong>
              </div>
            </div>

            {reviewError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 14px',
                marginBottom: '16px',
                color: '#b91c1c',
                fontSize: '0.82rem',
              }}>
                {reviewError}
              </div>
            )}

            <form onSubmit={handleSubmitReview}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  Verification Decision
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setReviewDecision('APPROVED')}
                    style={{
                      padding: '10px',
                      borderRadius: '10px',
                      border: reviewDecision === 'APPROVED' ? '2px solid #047857' : '1px solid #cbd5e1',
                      backgroundColor: reviewDecision === 'APPROVED' ? '#ecfdf5' : '#ffffff',
                      color: reviewDecision === 'APPROVED' ? '#047857' : '#475569',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                    }}
                  >
                    <CheckCircle2 size={16} />
                    <span>Approve Hospital</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReviewDecision('REJECTED')}
                    style={{
                      padding: '10px',
                      borderRadius: '10px',
                      border: reviewDecision === 'REJECTED' ? '2px solid #b91c1c' : '1px solid #cbd5e1',
                      backgroundColor: reviewDecision === 'REJECTED' ? '#fef2f2' : '#ffffff',
                      color: reviewDecision === 'REJECTED' ? '#b91c1c' : '#475569',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                    }}
                  >
                    <XCircle size={16} />
                    <span>Reject Application</span>
                  </button>
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Reviewer Notes & Verification Justification (Optional, max 500 chars)
                </label>
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="e.g. Verified license against state Directorate of Health Services registry. Registration valid through 2028."
                  maxLength={500}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
                  <span>Recorded in immutable audit logs under operator: {operatorName}</span>
                  <span>{reviewNotes.length} / 500</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleCloseReview}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="btn-primary"
                  style={{
                    padding: '9px 20px',
                    borderRadius: '10px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: isSubmittingReview ? 'not-allowed' : 'pointer',
                    backgroundColor: reviewDecision === 'APPROVED' ? '#047857' : '#b91c1c',
                    borderColor: reviewDecision === 'APPROVED' ? '#047857' : '#b91c1c',
                  }}
                >
                  {isSubmittingReview ? 'Recording Decision...' : `Confirm ${reviewDecision === 'APPROVED' ? 'Approval' : 'Rejection'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 2: Suspend / Reinstate Confirmation Dialog (Hospital)
       * ===================================================================== */}
      {actionDialog && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '500px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                backgroundColor: actionDialog.type === 'SUSPEND' ? '#fee2e2' : '#ecfdf5',
                color: actionDialog.type === 'SUSPEND' ? '#b91c1c' : '#047857',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                {actionDialog.type === 'SUSPEND' ? <Ban size={22} /> : <RotateCcw size={22} />}
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  {actionDialog.type === 'SUSPEND' ? 'Suspend Hospital Partner' : 'Reinstate Hospital to Approved'}
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {actionDialog.hospital.hospitalName} ({actionDialog.hospital.hospitalReferenceId})
                </span>
              </div>
            </div>

            <p style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5, margin: '0 0 16px' }}>
              {actionDialog.type === 'SUSPEND'
                ? 'Suspending this hospital immediately revokes its public approved status and pauses emergency dispatch connections. An immutable audit record will be logged.'
                : 'Reinstating this hospital will restore its active approved status on the platform and resume public visibility. An immutable audit record will be logged.'}
            </p>

            {actionError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 14px',
                marginBottom: '16px',
                color: '#b91c1c',
                fontSize: '0.82rem',
              }}>
                {actionError}
              </div>
            )}

            <form onSubmit={handleSubmitAction}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  {actionDialog.type === 'SUSPEND' ? 'Reason for Suspension *' : 'Reinstatement Notes *'}
                </label>
                <textarea
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder={actionDialog.type === 'SUSPEND' ? 'e.g. Periodic state compliance inspection pending' : 'e.g. Validated updated state accreditation certificate'}
                  required
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleCloseAction}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAction}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: isSubmittingAction ? 'not-allowed' : 'pointer',
                    backgroundColor: actionDialog.type === 'SUSPEND' ? '#b91c1c' : '#047857',
                    color: '#ffffff',
                  }}
                >
                  {isSubmittingAction ? 'Processing...' : `Confirm ${actionDialog.type === 'SUSPEND' ? 'Suspension' : 'Reinstatement'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 3: Hospital Full Profile Drawer / Modal
       * ===================================================================== */}
      {detailsHospital && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '560px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  {detailsHospital.hospitalName}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: '#64748b' }}>
                    {detailsHospital.hospitalReferenceId}
                  </span>
                  <HospitalStatusBadge status={detailsHospital.status} />
                </div>
              </div>
              <button
                onClick={() => setDetailsHospital(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.84rem' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '12px 14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, marginBottom: '2px' }}>
                  CLINICAL ESTABLISHMENT REGISTRATION #
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
                  {detailsHospital.regNumber}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Facility Category:</span>
                  <strong>{detailsHospital.hospitalType}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Blood Bank Facility:</span>
                  <strong>{detailsHospital.bloodBankAvailable ? 'Verified Available' : 'No On-Site Bank'}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>City:</span>
                  <strong>{detailsHospital.city}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Address:</span>
                  <strong>{detailsHospital.address}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Primary Liaison:</span>
                  <strong>{detailsHospital.contactPerson}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Phone & Email:</span>
                  <strong>{detailsHospital.phone} • {detailsHospital.email}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Enrolled Timestamp:</span>
                  <span>{formatDateTime(detailsHospital.registeredAt)}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Last Reviewed Timestamp:</span>
                  <span>{formatDateTime(detailsHospital.reviewedAt)}</span>
                </div>
              </div>

              {detailsHospital.reviewerNotes && (
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '0.72rem', color: '#92400e', fontWeight: 700, marginBottom: '2px' }}>
                    REVIEWER / AUDITOR NOTES
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#78350f' }}>
                    {detailsHospital.reviewerNotes}
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setDetailsHospital(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 4: Doctor Credential Review Modal (Stage 3)
       * ===================================================================== */}
      {verifyDoctorModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '580px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#fef3c7',
                  color: '#b45309',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Award size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Medical Credential Review
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {verifyDoctorModal.doctorReferenceId} • Dr. {verifyDoctorModal.fullName}
                  </span>
                </div>
              </div>
              <button
                onClick={handleCloseDoctorVerify}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '20px',
              fontSize: '0.82rem',
              color: '#92400e',
              lineHeight: 1.5,
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <strong>Mandatory Medical Council Registration Check:</strong>
              </div>
              <div>
                Promoting a clinician to <strong>VERIFIED</strong> grants the power to approve and reject blood donors.
                You must manually verify the practitioner's registration number against the National Medical Commission / State Medical Council register before proceeding.
              </div>
              <div style={{
                marginTop: '10px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                border: '1px solid #fde68a',
                fontFamily: 'monospace',
                fontSize: '0.9rem',
                fontWeight: 800,
                color: '#0f172a',
                display: 'inline-block',
              }}>
                Medical Council Reg #: {verifyDoctorModal.regNumber}
              </div>
            </div>

            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '20px',
              fontSize: '0.82rem',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
            }}>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Specialization:</span>
                <strong>{verifyDoctorModal.specialization}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Hospital Affiliation:</span>
                <strong>{getAffiliatedHospitalName(verifyDoctorModal.hospitalId)}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Enrolled Timestamp:</span>
                <span>{formatDateTime(verifyDoctorModal.registeredAt)}</span>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Active Status:</span>
                <DoctorStatusBadge status={verifyDoctorModal.status} />
              </div>
            </div>

            {verifyDoctorError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 14px',
                marginBottom: '16px',
                color: '#b91c1c',
                fontSize: '0.82rem',
              }}>
                {verifyDoctorError}
              </div>
            )}

            <form onSubmit={handleSubmitDoctorVerify}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Verification Audit Notes & Council Authentication Justification
                </label>
                <textarea
                  value={verifyDoctorNotes}
                  onChange={(e) => setVerifyDoctorNotes(e.target.value)}
                  placeholder="e.g. Verified license against State Medical Council register. Specialist in transfusion medicine, active valid license in good standing."
                  maxLength={500}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
                  <span>Logged to immutable audit trail under operator: {operatorName}</span>
                  <span>{verifyDoctorNotes.length} / 500</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleCloseDoctorVerify}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDoctorVerify}
                  className="btn-primary"
                  style={{
                    padding: '9px 20px',
                    borderRadius: '10px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    backgroundColor: '#047857',
                    borderColor: '#047857',
                    cursor: isSubmittingDoctorVerify ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isSubmittingDoctorVerify ? 'Verifying Clinician...' : 'Approve & Verify Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 5: Doctor Suspend / Reinstate Confirmation Dialog (Stage 3)
       * ===================================================================== */}
      {doctorActionDialog && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '500px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                backgroundColor: doctorActionDialog.type === 'SUSPEND' ? '#fee2e2' : '#ecfdf5',
                color: doctorActionDialog.type === 'SUSPEND' ? '#b91c1c' : '#047857',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                {doctorActionDialog.type === 'SUSPEND' ? <Ban size={22} /> : <RotateCcw size={22} />}
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  {doctorActionDialog.type === 'SUSPEND' ? 'Suspend Clinician Verification Rights' : 'Reinstate Doctor to Verified'}
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Dr. {doctorActionDialog.doctor.fullName} ({doctorActionDialog.doctor.doctorReferenceId})
                </span>
              </div>
            </div>

            <p style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5, margin: '0 0 16px' }}>
              {doctorActionDialog.type === 'SUSPEND'
                ? 'Suspending this clinician immediately revokes their medical review authority in Doctor Console. They will no longer be permitted to approve or reject donors. An immutable audit record will be logged.'
                : 'Reinstating this clinician restores their verified status and allows them to resume medical verification of pending donors. An immutable audit record will be logged.'}
            </p>

            {doctorActionError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 14px',
                marginBottom: '16px',
                color: '#b91c1c',
                fontSize: '0.82rem',
              }}>
                {doctorActionError}
              </div>
            )}

            <form onSubmit={handleSubmitDoctorAction}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  {doctorActionDialog.type === 'SUSPEND' ? 'Reason for Suspension *' : 'Reinstatement Notes *'}
                </label>
                <textarea
                  value={doctorActionReason}
                  onChange={(e) => setDoctorActionReason(e.target.value)}
                  placeholder={doctorActionDialog.type === 'SUSPEND' ? 'e.g. Periodic medical council license re-verification required' : 'e.g. License renewal validated with state council registry'}
                  required
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleCloseDoctorAction}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDoctorAction}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: isSubmittingDoctorAction ? 'not-allowed' : 'pointer',
                    backgroundColor: doctorActionDialog.type === 'SUSPEND' ? '#b91c1c' : '#047857',
                    color: '#ffffff',
                  }}
                >
                  {isSubmittingDoctorAction ? 'Processing...' : `Confirm ${doctorActionDialog.type === 'SUSPEND' ? 'Suspension' : 'Reinstatement'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 6: Doctor Full Profile Modal (Stage 3)
       * ===================================================================== */}
      {detailsDoctor && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '540px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  Dr. {detailsDoctor.fullName}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: '#64748b' }}>
                    {detailsDoctor.doctorReferenceId}
                  </span>
                  <DoctorStatusBadge status={detailsDoctor.status} />
                </div>
              </div>
              <button
                onClick={() => setDetailsDoctor(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.84rem' }}>
              <div style={{ backgroundColor: '#f8fafc', padding: '12px 14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, marginBottom: '2px' }}>
                  MEDICAL COUNCIL REGISTRATION NUMBER
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
                  {detailsDoctor.regNumber}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Specialization:</span>
                  <strong>{detailsDoctor.specialization}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Hospital Affiliation:</span>
                  <strong>{getAffiliatedHospitalName(detailsDoctor.hospitalId)}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Professional Email:</span>
                  <span>{detailsDoctor.email || '—'}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Direct Phone:</span>
                  <span>{detailsDoctor.phone || '—'}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Enrolled Timestamp:</span>
                  <span>{formatDateTime(detailsDoctor.registeredAt)}</span>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Verified Timestamp:</span>
                  <span>{formatDateTime(detailsDoctor.verifiedAt)}</span>
                </div>
              </div>

              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '10px 14px',
                fontSize: '0.76rem',
                color: '#64748b',
              }}>
                <ShieldAlert size={14} style={{ display: 'inline', marginRight: '6px', verticalAlign: '-2px', color: '#92400e' }} />
                Doctor contact information is restricted to administrative coordination and clinical audit oversight.
              </div>
            </div>

            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setDetailsDoctor(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 7: Donor Contact Reveal Modal (Stage 4)
       * ===================================================================== */}
      {revealModalDonor && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '560px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#fffbeb',
                  color: '#b45309',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <ShieldAlert size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Authorized Donor Contact Reveal
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {revealModalDonor.donorReferenceId} • {revealModalDonor.fullName}
                  </span>
                </div>
              </div>
              <button
                onClick={handleCloseReveal}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '20px',
              fontSize: '0.82rem',
              color: '#92400e',
              lineHeight: 1.5,
            }}>
              <strong>Mandatory Healthcare Privacy Safeguard:</strong> Unmasking personal donor telephone and email
              addresses requires clinical or administrative justification. An immutable, append-only audit record will
              be generated attributing this access to operator <strong>{operatorName}</strong>.
            </div>

            {justRevealedDonor ? (
              <div style={{
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '14px',
                padding: '20px',
                marginBottom: '20px',
              }}>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#065f46', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={16} />
                  <span>Contact Details Unmasked Successfully</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{
                    backgroundColor: '#ffffff',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #a7f3d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}>
                    <div>
                      <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>PHONE NUMBER</span>
                      <strong style={{ fontFamily: 'monospace', fontSize: '0.95rem', color: '#0f172a' }}>
                        {justRevealedDonor.phone}
                      </strong>
                    </div>
                    <button
                      onClick={() => copyToClipboard(justRevealedDonor.phone, 'phone')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc',
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                        color: '#334155',
                      }}
                    >
                      {copiedField === 'phone' ? <Check size={12} color="#047857" /> : <Copy size={12} />}
                      <span>{copiedField === 'phone' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div style={{
                    backgroundColor: '#ffffff',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #a7f3d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}>
                    <div>
                      <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>EMAIL ADDRESS</span>
                      <strong style={{ fontFamily: 'monospace', fontSize: '0.92rem', color: '#0f172a' }}>
                        {justRevealedDonor.email}
                      </strong>
                    </div>
                    <button
                      onClick={() => copyToClipboard(justRevealedDonor.email, 'email')}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc',
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                        color: '#334155',
                      }}
                    >
                      {copiedField === 'email' ? <Check size={12} color="#047857" /> : <Copy size={12} />}
                      <span>{copiedField === 'email' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div style={{ marginTop: '12px', fontSize: '0.72rem', color: '#047857' }}>
                  Ephemeral session view: Details will remain unmasked in table memory for this session and will automatically wipe on console lock or tab switch.
                </div>

                <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    onClick={handleCloseReveal}
                    className="btn-primary"
                    style={{ padding: '8px 20px', fontSize: '0.84rem' }}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitReveal}>
                {revealError && (
                  <div style={{
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    marginBottom: '16px',
                    color: '#b91c1c',
                    fontSize: '0.82rem',
                  }}>
                    {revealError}
                  </div>
                )}

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    Accessing Operator
                  </label>
                  <input
                    type="text"
                    disabled
                    value={operatorName}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      fontSize: '0.84rem',
                      color: '#475569',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Clinical or Operational Justification *
                  </label>
                  <textarea
                    value={revealReason}
                    onChange={(e) => setRevealReason(e.target.value)}
                    placeholder="e.g. Urgent coordination for STAT emergency blood request REQ-10492"
                    required
                    maxLength={500}
                    rows={3}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.84rem',
                      outline: 'none',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                    }}
                  />
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px', display: 'block' }}>
                    Reason is recorded permanently in the immutable audit trail.
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={handleCloseReveal}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#475569',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReveal}
                    style={{
                      padding: '9px 20px',
                      borderRadius: '10px',
                      border: 'none',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      cursor: isSubmittingReveal ? 'not-allowed' : 'pointer',
                      backgroundColor: '#b45309',
                      color: '#ffffff',
                    }}
                  >
                    {isSubmittingReveal ? 'Auditing & Unmasking...' : 'Authorize Contact Unmask'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 8: Clinical Verification Audit Trail Modal (Stage 4)
       * ===================================================================== */}
      {historyModalDonor && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '580px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: '#f1f5f9',
                color: '#334155',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <History size={22} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  Clinical Verification Audit Trail
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {historyModalDonor.donorReferenceId} • {historyModalDonor.fullName}
                </span>
              </div>
              <button
                onClick={handleCloseHistory}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            {isLoadingHistory ? (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b' }}>
                <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 8px', display: 'block', color: 'var(--crimson-primary)' }} />
                <span>Loading clinical history records...</span>
              </div>
            ) : historyError ? (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '12px 14px',
                color: '#b91c1c',
                fontSize: '0.84rem',
              }}>
                {historyError}
              </div>
            ) : historyEvents.length === 0 ? (
              <div style={{
                padding: '36px 20px',
                textAlign: 'center',
                backgroundColor: '#f8fafc',
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
              }}>
                <Stethoscope size={32} style={{ margin: '0 auto 10px', display: 'block', color: '#cbd5e1' }} />
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                  No Clinical Verification Decisions Recorded
                </div>
                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>
                  This donor is currently in UNVERIFIED standing. A verified medical officer must review health history and eligibility before this status changes.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {historyEvents.map((evt, idx) => (
                  <div
                    key={evt.id || idx}
                    style={{
                      backgroundColor: '#f8fafc',
                      borderRadius: '12px',
                      padding: '14px',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        backgroundColor: evt.decision === 'APPROVED' ? '#ecfdf5' : (evt.decision === 'REJECTED' ? '#fef2f2' : '#f5f3ff'),
                        color: evt.decision === 'APPROVED' ? '#047857' : (evt.decision === 'REJECTED' ? '#b91c1c' : '#6d28d9'),
                        border: `1px solid ${evt.decision === 'APPROVED' ? '#a7f3d0' : (evt.decision === 'REJECTED' ? '#fecaca' : '#ddd6fe')}`,
                      }}>
                        {evt.decision}
                      </span>
                      <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                        {formatDateTime(evt.createdAt)}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.78rem', color: '#475569', marginBottom: '6px' }}>
                      Reviewing Doctor ID: <strong>#{evt.doctorId}</strong>
                    </div>

                    {evt.notes && (
                      <div style={{
                        fontSize: '0.8rem',
                        color: '#334155',
                        backgroundColor: '#ffffff',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: '1px solid #e2e8f0',
                        lineHeight: 1.4,
                      }}>
                        "{evt.notes}"
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={handleCloseHistory}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 9: Donor Full Profile Modal (Stage 4)
       * ===================================================================== */}
      {detailsDonor && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '560px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  {detailsDonor.fullName}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: '#64748b' }}>
                    {detailsDonor.donorReferenceId}
                  </span>
                  <DonorMedicalStatusBadge status={detailsDonor.medicalStatus} />
                </div>
              </div>
              <button
                onClick={() => setDetailsDonor(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '0.84rem' }}>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Blood Group:</span>
                <strong style={{ color: 'var(--crimson-primary)', fontSize: '0.95rem' }}>{detailsDonor.bloodGroup}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Availability Status:</span>
                <DonorAvailabilityBadge status={detailsDonor.availabilityStatus} />
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>City / Location:</span>
                <strong>{detailsDonor.city} ({detailsDonor.location || '—'})</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Age & Gender:</span>
                <strong>{detailsDonor.age ? `${detailsDonor.age} yrs` : '—'} • {detailsDonor.gender || '—'}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Last Donated Date:</span>
                <span>{detailsDonor.lastDonated || 'Never donated previously'}</span>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Enrolled Timestamp:</span>
                <span>{formatDateTime(detailsDonor.registeredAt)}</span>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Medical Reviewed Date:</span>
                <span>{formatDateTime(detailsDonor.medicalReviewedAt)}</span>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Reviewing Doctor ID:</span>
                <span>{detailsDonor.medicalReviewedBy ? `#${detailsDonor.medicalReviewedBy}` : 'Awaiting clinical review'}</span>
              </div>
            </div>

            {detailsDonor.medicalNotes && (
              <div style={{ marginTop: '16px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '12px 14px' }}>
                <div style={{ fontSize: '0.72rem', color: '#92400e', fontWeight: 700, marginBottom: '2px' }}>
                  DOCTOR MEDICAL NOTES
                </div>
                <div style={{ fontSize: '0.82rem', color: '#78350f' }}>
                  {detailsDonor.medicalNotes}
                </div>
              </div>
            )}

            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setDetailsDonor(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 10: Blood Request Administrative Triage Modal (Stage 5)
       * ===================================================================== */}
      {triageModalRequest && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '580px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  backgroundColor: '#ffe4e6',
                  color: 'var(--crimson-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Droplet size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Emergency Request Triage
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {triageModalRequest.ticketId} • Patient: {triageModalRequest.patientName}
                  </span>
                </div>
              </div>
              <button
                onClick={handleCloseTriage}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            {/* Request Summary Card */}
            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px',
              marginBottom: '20px',
              fontSize: '0.82rem',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
            }}>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Required Blood Group:</span>
                <strong style={{ color: 'var(--crimson-primary)', fontSize: '0.95rem' }}>
                  {triageModalRequest.bloodGroup} ({triageModalRequest.unitsRequired} units)
                </strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Hospital Facility:</span>
                <strong>{triageModalRequest.hospitalName} ({triageModalRequest.city})</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Current Priority:</span>
                <BloodRequestPriorityBadge priority={triageModalRequest.priority} />
              </div>
              <div>
                <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>Current Status:</span>
                <BloodRequestStatusBadge status={triageModalRequest.status} />
              </div>
            </div>

            {triageError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 14px',
                marginBottom: '16px',
                color: '#b91c1c',
                fontSize: '0.82rem',
              }}>
                {triageError}
              </div>
            )}

            <form onSubmit={handleSubmitTriage}>
              {/* Target Status Selection */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Operational Status
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  {['Active Matching', 'Fulfilled', 'Cancelled'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTargetStatus(st)}
                      style={{
                        padding: '9px 8px',
                        borderRadius: '8px',
                        border: targetStatus === st ? '2px solid var(--crimson-primary)' : '1px solid #cbd5e1',
                        backgroundColor: targetStatus === st ? 'rgba(197, 22, 54, 0.08)' : '#ffffff',
                        color: targetStatus === st ? 'var(--crimson-primary)' : '#475569',
                        fontSize: '0.8rem',
                        fontWeight: targetStatus === st ? 800 : 600,
                        cursor: 'pointer',
                        textAlign: 'center',
                      }}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Priority Selection */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Dispatch Priority Escalation
                </label>
                <select
                  value={targetPriority}
                  onChange={(e) => setTargetPriority(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <option value="CRITICAL - STAT (Immediate)">CRITICAL - STAT (Immediate)</option>
                  <option value="Urgent (Within 6 Hours)">Urgent (Within 6 Hours)</option>
                  <option value="Urgent (Within 12 Hours)">Urgent (Within 12 Hours)</option>
                  <option value="Standard (Within 24 Hours)">Standard (Within 24 Hours)</option>
                  <option value="Standard">Standard</option>
                </select>
              </div>

              {/* Sensitive Confirmation Checkbox */}
              {(targetStatus === 'Fulfilled' || targetStatus === 'Cancelled') && targetStatus !== triageModalRequest.status && (
                <div style={{
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  marginBottom: '16px',
                  fontSize: '0.8rem',
                  color: '#92400e',
                }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={confirmSensitiveAction}
                      onChange={(e) => setConfirmSensitiveAction(e.target.checked)}
                      style={{ marginTop: '2px' }}
                    />
                    <span>
                      I confirm moving this emergency request to <strong>{targetStatus.toUpperCase()}</strong>.
                      This will close active emergency donor matching pipelines and log an immutable audit record.
                    </span>
                  </label>
                </div>
              )}

              {/* Triage / Auditor Notes */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Administrative Triage Notes (Max 500 characters)
                </label>
                <textarea
                  value={triageNotes}
                  onChange={(e) => setTriageNotes(e.target.value)}
                  placeholder="e.g. Transfusion fulfilled at partner blood bank; units transferred successfully."
                  maxLength={500}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
                  <span>Logged in immutable audit trail under operator: {operatorName}</span>
                  <span>{triageNotes.length} / 500</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleCloseTriage}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTriage}
                  className="btn-primary"
                  style={{
                    padding: '9px 20px',
                    borderRadius: '10px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: isSubmittingTriage ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isSubmittingTriage ? 'Updating Triage...' : 'Confirm Triage Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 11: Blood Request Full Profile Modal (Stage 5)
       * ===================================================================== */}
      {detailsRequest && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '560px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  Request {detailsRequest.ticketId}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    Patient: <strong>{detailsRequest.patientName}</strong>
                  </span>
                  <BloodRequestStatusBadge status={detailsRequest.status} />
                </div>
              </div>
              <button
                onClick={() => setDetailsRequest(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '0.84rem' }}>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Blood Group & Units:</span>
                <strong style={{ color: 'var(--crimson-primary)', fontSize: '0.95rem' }}>
                  {detailsRequest.bloodGroup} ({detailsRequest.unitsRequired} units)
                </strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Current Priority:</span>
                <BloodRequestPriorityBadge priority={detailsRequest.priority} />
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Hospital Name:</span>
                <strong>{detailsRequest.hospitalName}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>City & Location:</span>
                <strong>{detailsRequest.city} ({detailsRequest.location || '—'})</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Required Date:</span>
                <strong>{detailsRequest.requiredDate}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.74rem', display: 'block' }}>Created Timestamp:</span>
                <span>{formatDateTime(detailsRequest.createdAt)}</span>
              </div>
            </div>

            {detailsRequest.contactNumber && (
              <div style={{ marginTop: '14px', backgroundColor: '#f8fafc', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                <span style={{ color: '#64748b', fontSize: '0.72rem', display: 'block' }}>EMERGENCY CONTACT PHONE:</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>
                  {detailsRequest.contactNumber}
                </span>
              </div>
            )}

            {detailsRequest.notes && (
              <div style={{ marginTop: '14px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '12px 14px' }}>
                <div style={{ fontSize: '0.72rem', color: '#92400e', fontWeight: 700, marginBottom: '2px' }}>
                  TRIAGE / CLINICAL NOTES
                </div>
                <div style={{ fontSize: '0.82rem', color: '#78350f' }}>
                  {detailsRequest.notes}
                </div>
              </div>
            )}

            <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setDetailsRequest(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 13: Audit Record Full Detail Modal (Stage 6)
       * ===================================================================== */}
      {viewLogModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '640px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: '#fef2f2',
                  color: 'var(--crimson-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <FileText size={22} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                      Audit Event #{viewLogModal.id}
                    </h3>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: '#ecfdf5',
                      color: '#047857',
                      border: '1px solid #a7f3d0',
                    }}>
                      <ShieldCheck size={11} />
                      IMMUTABLE RECORD
                    </span>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '2px 0 0' }}>
                    Non-repudiable audit ledger entry permanently stored on the backend database.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setViewLogModal(null)}
                style={{
                  border: 'none',
                  backgroundColor: '#f1f5f9',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#64748b',
                }}
              >
                ✕
              </button>
            </div>

            {/* Badges Strip */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '20px' }}>
              <AuditActionBadge action={viewLogModal.action} />
              <AuditTargetBadge targetType={viewLogModal.targetType} />
              <span style={{
                fontSize: '0.74rem',
                color: '#64748b',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 8px',
                borderRadius: '6px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
              }}>
                <Clock size={12} />
                {formatDateTime(viewLogModal.createdAt)}
              </span>
            </div>

            {/* Detail Key-Value Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '12px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '16px',
              marginBottom: '18px',
              fontSize: '0.82rem',
            }}>
              <div>
                <span style={{ fontSize: '0.70rem', color: '#64748b', display: 'block', fontWeight: 700, textTransform: 'uppercase' }}>
                  Target Domain
                </span>
                <span style={{ fontWeight: 700, color: '#1e293b' }}>
                  {viewLogModal.targetType || 'SYSTEM'}
                </span>
              </div>

              <div>
                <span style={{ fontSize: '0.70rem', color: '#64748b', display: 'block', fontWeight: 700, textTransform: 'uppercase' }}>
                  Target Reference ID
                </span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0f172a' }}>
                  {viewLogModal.targetId || 'N/A'}
                </span>
              </div>

              <div>
                <span style={{ fontSize: '0.70rem', color: '#64748b', display: 'block', fontWeight: 700, textTransform: 'uppercase' }}>
                  Operator Attribution
                </span>
                <span style={{ fontWeight: 700, color: '#1e293b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <User size={13} color="#64748b" />
                  {viewLogModal.operatorName || 'Super Admin'}
                </span>
              </div>

              <div>
                <span style={{ fontSize: '0.70rem', color: '#64748b', display: 'block', fontWeight: 700, textTransform: 'uppercase' }}>
                  Action Code
                </span>
                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1e293b' }}>
                  {viewLogModal.action}
                </span>
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <span style={{ fontSize: '0.70rem', color: '#64748b', display: 'block', fontWeight: 700, textTransform: 'uppercase' }}>
                  Exact ISO 8601 Timestamp
                </span>
                <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: '#475569' }}>
                  {viewLogModal.createdAt || 'N/A'}
                </span>
              </div>
            </div>

            {/* Complete Payload Details Box */}
            <div style={{ marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Full Audit Event Details Payload
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(viewLogModal.details || '');
                    setCopiedLogDetails(true);
                    setTimeout(() => setCopiedLogDetails(false), 2000);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    fontSize: '0.72rem',
                    color: copiedLogDetails ? '#047857' : '#475569',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {copiedLogDetails ? <Check size={11} color="#047857" /> : <Copy size={11} />}
                  <span>{copiedLogDetails ? 'Copied' : 'Copy Payload'}</span>
                </button>
              </div>

              <div style={{
                backgroundColor: '#0f172a',
                color: '#f8fafc',
                padding: '14px 16px',
                borderRadius: '10px',
                fontFamily: 'monospace',
                fontSize: '0.80rem',
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: '220px',
                overflowY: 'auto',
                border: '1px solid #334155',
              }}>
                {viewLogModal.details || 'No detailed payload recorded for this event.'}
              </div>
            </div>

            {/* Immutability & Clinical Regulatory Assurance */}
            <div style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '10px',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '0.77rem',
              color: '#92400e',
              lineHeight: 1.45,
              marginBottom: '20px',
            }}>
              <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: '2px', color: '#b45309' }} />
              <div>
                <strong>Immutable Integrity:</strong> In accordance with clinical regulatory governance, this log entry is permanently preserved in the append-only <code>admin_audit_logs</code> database table. It cannot be updated, erased, or expunged by any platform administrator or external system.
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setViewLogModal(null)}
                style={{
                  padding: '9px 20px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f1f5f9',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * Modal 14: Platform Setting Mutation Dialog (Stage 7)
       * ===================================================================== */}
      {settingActionDialog && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px',
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            maxWidth: '560px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: settingActionDialog.isSensitive ? '#ffe4e6' : '#eff6ff',
                  color: settingActionDialog.isSensitive ? '#e11d48' : '#1d4ed8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  {settingActionDialog.isSensitive ? <ShieldAlert size={22} /> : <Sliders size={22} />}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    {settingActionDialog.isSensitive ? 'Confirm Platform Operational Change' : 'Update Platform Configuration'}
                  </h3>
                  <div style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                    {settingActionDialog.setting.settingKey}
                  </div>
                </div>
              </div>

              <button
                onClick={handleCloseSettingDialog}
                disabled={isSubmittingSetting}
                style={{
                  border: 'none',
                  backgroundColor: '#f1f5f9',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isSubmittingSetting ? 'not-allowed' : 'pointer',
                  color: '#64748b',
                }}
              >
                ✕
              </button>
            </div>

            {/* Error Banner */}
            {settingMutationError && (
              <div style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '12px 14px',
                marginBottom: '16px',
                color: '#b91c1c',
                fontSize: '0.80rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <AlertTriangle size={15} />
                <span>{settingMutationError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitSettingChange}>
              {/* Transition Breakdown */}
              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '16px',
                marginBottom: '18px',
              }}>
                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', marginBottom: '8px' }}>
                  Configuration Transition
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#475569',
                    fontFamily: 'monospace',
                  }}>
                    {settingActionDialog.setting.settingValue}
                  </div>

                  <ArrowRight size={16} color="#94a3b8" />

                  <div style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    backgroundColor: settingActionDialog.targetValue === 'TRUE' || settingActionDialog.targetValue === 'NATIONAL'
                      ? (settingActionDialog.targetValue === 'NATIONAL' ? '#ffe4e6' : '#ecfdf5')
                      : '#fee2e2',
                    border: settingActionDialog.targetValue === 'TRUE' || settingActionDialog.targetValue === 'NATIONAL'
                      ? (settingActionDialog.targetValue === 'NATIONAL' ? '1px solid #fca5a5' : '1px solid #a7f3d0')
                      : '1px solid #fecaca',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    color: settingActionDialog.targetValue === 'TRUE' || settingActionDialog.targetValue === 'NATIONAL'
                      ? (settingActionDialog.targetValue === 'NATIONAL' ? '#b91c1c' : '#047857')
                      : '#b91c1c',
                    fontFamily: 'monospace',
                  }}>
                    {settingActionDialog.targetValue}
                  </div>
                </div>

                <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '10px', lineHeight: 1.45 }}>
                  {(() => {
                    const k = settingActionDialog.setting.settingKey;
                    const v = settingActionDialog.targetValue;
                    if (k === 'emergency_broadcast_mode') {
                      return v === 'NATIONAL'
                        ? 'Broadcasting critical alerts nationwide triggers cross-regional notifications to all registered donors and emergency response facilities across the platform.'
                        : 'Alerts will be strictly confined to verified donors within the municipal district of the requesting healthcare facility.';
                    }
                    if (k === 'maintenance_mode') {
                      return v === 'TRUE'
                        ? 'Activating maintenance mode displays a clinical maintenance advisory across public registration portals and matching pipelines. Privileged governance tools remain active.'
                        : 'Normal production operations will resume immediately across all portals and hospital dispatch interfaces.';
                    }
                    if (v === 'FALSE') {
                      return 'Public onboarding will be paused immediately. Visitors attempting to submit new profiles will be notified that intake is temporarily closed.';
                    }
                    return 'Public onboarding will be restored immediately, allowing new profiles to be submitted and queued for clinical verification.';
                  })()}
                </div>
              </div>

              {/* Operational Note / Justification Input */}
              <div style={{ marginBottom: '18px' }}>
                <label style={{
                  display: 'block',
                  fontSize: '0.80rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  marginBottom: '6px',
                }}>
                  Operational Description / Clinical Justification
                </label>
                <textarea
                  value={settingNote}
                  onChange={(e) => setSettingNote(e.target.value)}
                  placeholder="e.g. Mass casualty preparedness exercise, system index maintenance, quarterly registration freeze..."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                  }}
                />
                <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block', marginTop: '4px' }}>
                  Recorded permanently in the append-only audit trail under operator <strong>{operatorName}</strong>.
                </span>
              </div>

              {/* Sensitive Confirmation Checkbox */}
              {settingActionDialog.isSensitive && (
                <div style={{
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  marginBottom: '20px',
                }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={confirmSettingChange}
                      onChange={(e) => setConfirmSettingChange(e.target.checked)}
                      style={{ marginTop: '3px', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '0.78rem', color: '#92400e', lineHeight: 1.45 }}>
                      <strong>Mandatory Confirmation:</strong> I confirm that I understand the clinical and operational ramifications of setting <code>{settingActionDialog.setting.settingKey}</code> to <code>{settingActionDialog.targetValue}</code>.
                    </span>
                  </label>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleCloseSettingDialog}
                  disabled={isSubmittingSetting}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: isSubmittingSetting ? 'not-allowed' : 'pointer',
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingSetting || (settingActionDialog.isSensitive && !confirmSettingChange)}
                  className="btn-primary"
                  style={{
                    padding: '9px 20px',
                    fontSize: '0.82rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    opacity: (settingActionDialog.isSensitive && !confirmSettingChange) || isSubmittingSetting ? 0.6 : 1,
                    cursor: (settingActionDialog.isSensitive && !confirmSettingChange) || isSubmittingSetting ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isSubmittingSetting ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Applying Update...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Commit Platform Setting</span>
                    </>
                  )}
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
    </div>
  );
}
