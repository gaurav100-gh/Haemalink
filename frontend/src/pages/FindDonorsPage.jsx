import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BLOOD_GROUPS } from '../data/sampleData';
import { apiService } from '../services/api';
import {
  Search,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  PhoneCall,
  Heart,
  Info,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';

const DEFAULT_FILTERS = {
  bloodGroup: 'ALL',
  city: 'ALL',
  location: '',
  availability: 'ALL',
};

// Map a backend DonorPublicDto record to the fields this page renders.
// Only masked public fields are used — never email, phone, or internal medical notes.
const mapEligibleDonor = (donor) => ({
  key: donor.donorReferenceId || `${donor.displayName || 'donor'}-${donor.bloodGroup || ''}-${donor.city || ''}`,
  id: donor.donorReferenceId || 'DNR-UNKNOWN',
  displayName: donor.displayName || donor.fullName || 'Anonymous Donor',
  bloodGroup: donor.bloodGroup || '—',
  city: donor.city || '',
  location: donor.location || '',
  availability: donor.availabilityStatus || 'Available Now',
  age: donor.age,
  gender: donor.gender,
  lastDonated: donor.lastDonated || '',
  medicalVerified: Boolean(donor.medicalVerified),
  isEligible: true,
});

const TONES = {
  success: { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  info: { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  warning: { bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
};

function SectionHeader({ icon: Icon, tone, title, subtitle, count }) {
  const palette = TONES[tone];
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
          padding: '6px 14px',
          borderRadius: '20px',
          background: palette.bg,
          color: palette.color,
          border: `1px solid ${palette.border}`,
          fontSize: '0.78rem',
          fontWeight: 800,
          textTransform: 'uppercase',
          letterSpacing: '0.02em',
        }}>
          <Icon size={14} />
          <span>{title}</span>
        </span>
        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
          {count} {count === 1 ? 'donor' : 'donors'}
        </span>
      </div>
      <p style={{ margin: '8px 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: '760px' }}>
        {subtitle}
      </p>
    </div>
  );
}

function MedicalBadge({ donor }) {
  if (donor.medicalVerified) {
    return (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '3px 10px',
        borderRadius: '10px',
        backgroundColor: '#ecfdf5',
        color: '#047857',
        border: '1px solid #a7f3d0',
        fontSize: '0.72rem',
        fontWeight: 800,
      }}>
        <ShieldCheck size={13} />
        <span>Medically verified</span>
      </span>
    );
  }
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      padding: '3px 10px',
      borderRadius: '10px',
      backgroundColor: '#fffbeb',
      color: '#b45309',
      border: '1px solid #fde68a',
      fontSize: '0.72rem',
      fontWeight: 800,
    }}>
      <ShieldAlert size={13} />
      <span>Pending verification</span>
    </span>
  );
}

function DonorCard({ donor, onNavigate }) {
  const isAvailable = donor.availability === 'Available Now';
  const canContact = donor.isEligible && isAvailable;

  let actionLabel = 'Submit Emergency Request to Match';
  if (!donor.medicalVerified) {
    actionLabel = 'Awaiting Medical Verification';
  } else if (!isAvailable) {
    actionLabel = 'Currently Unavailable';
  }

  const helperText = !donor.medicalVerified
    ? 'This donor is not eligible for emergency contact until a doctor completes the medical review.'
    : !isAvailable
      ? 'Medically verified, but not available for donation right now.'
      : 'Direct public donor dispatch is unavailable to protect donor PII; submit an official emergency request for hospital-coordinated matching.';

  return (
    <div
      className="glass-panel"
      style={{
        padding: '24px',
        borderRadius: '24px',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        border: donor.isEligible
          ? '1px solid rgba(16, 185, 129, 0.35)'
          : '1px solid var(--glass-border)',
      }}
    >
      <div>
        {/* Top Badge Row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '8px' }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #e11d48, #c51636)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            fontFamily: 'var(--font-display)',
            fontSize: '1.45rem',
            fontWeight: 800,
            boxShadow: '0 4px 14px rgba(197, 22, 54, 0.35)',
            flexShrink: 0,
          }}>
            {donor.bloodGroup}
          </div>

          <div style={{
            padding: '4px 12px',
            borderRadius: '20px',
            fontSize: '0.75rem',
            fontWeight: 700,
            backgroundColor: isAvailable ? '#ecfdf5' : '#fffbeb',
            color: isAvailable ? '#047857' : '#b45309',
            border: `1px solid ${isAvailable ? '#a7f3d0' : '#fde68a'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}>
            <span style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: isAvailable ? '#10b981' : '#f59e0b',
            }} />
            <span>{donor.availability}</span>
          </div>
        </div>

        {/* Donor Details */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: '1.18rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {donor.displayName}
          </h3>
          <span style={{ fontSize: '0.75rem', color: '#64748b', background: '#f1f5f9', padding: '1px 6px', borderRadius: '6px' }}>
            #{donor.id}
          </span>
        </div>

        <div style={{ marginBottom: '14px' }}>
          <MedicalBadge donor={donor} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '16px' }}>
          <MapPin size={14} color="var(--crimson-primary)" />
          <span>
            {donor.location}{donor.city ? `, ${donor.city}` : ''}
          </span>
        </div>

        {/* Stats row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '8px',
          background: '#f8fafc',
          borderRadius: '12px',
          padding: '10px 12px',
          marginBottom: '18px',
          textAlign: 'center',
        }}>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Age / Sex</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {donor.age ?? '—'} • {donor.gender ? donor.gender[0] : 'U'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Medical</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: donor.medicalVerified ? '#047857' : '#b45309' }}>
              {donor.medicalVerified ? 'Verified' : 'Pending'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Last Given</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {donor.lastDonated
                ? (donor.lastDonated.includes('-') ? donor.lastDonated.slice(5) : donor.lastDonated)
                : 'Not recorded'}
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            onClick={() => onNavigate('request-blood')}
            className="btn-primary"
            disabled={!canContact}
            style={{
              width: '100%',
              padding: '12px',
              fontSize: '0.88rem',
              opacity: canContact ? 1 : 0.6,
              cursor: canContact ? 'pointer' : 'not-allowed',
            }}
          >
            <PhoneCall size={15} />
            <span>{actionLabel}</span>
          </button>

          {helperText && (
            <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
              {helperText}
            </p>
          )}

            <button
              type="button"
              onClick={() => onNavigate('compatibility')}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--crimson-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
              }}
            >
              <Sparkles size={13} />
              <span>Check {donor.bloodGroup} RBC Compatibility</span>
            </button>
        </div>
      </div>
    </div>
  );
}

export default function FindDonorsPage({ onNavigate }) {
  const [eligibleDonors, setEligibleDonors] = useState([]);
  const [eligibleCities, setEligibleCities] = useState([]);
  const [pendingVerificationCount, setPendingVerificationCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [selectedBlood, setSelectedBlood] = useState(DEFAULT_FILTERS.bloodGroup);
  const [selectedCity, setSelectedCity] = useState(DEFAULT_FILTERS.city);
  const [searchLocation, setSearchLocation] = useState(DEFAULT_FILTERS.location);
  const [availabilityFilter, setAvailabilityFilter] = useState(DEFAULT_FILTERS.availability);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);

  const requestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const executeSearch = useCallback(async (filtersToApply, options = {}) => {
    const seq = ++requestSeqRef.current;
    const normalizedFilters = {
      bloodGroup: filtersToApply?.bloodGroup || 'ALL',
      city: filtersToApply?.city || 'ALL',
      location: typeof filtersToApply?.location === 'string' ? filtersToApply.location.trim() : '',
      availability: filtersToApply?.availability || 'ALL',
    };

    setIsLoading(true);
    setLoadError(null);
    setAppliedFilters(normalizedFilters);

    try {
      const eligiblePromise = apiService.getEligibleDonors(normalizedFilters);
      const statsPromise = options.includeStats
        ? apiService.getDashboardStats().catch(() => null)
        : Promise.resolve(null);

      const [eligibleResponse, statsResponse] = await Promise.all([eligiblePromise, statsPromise]);
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;

      if (!eligibleResponse || !eligibleResponse.success || !Array.isArray(eligibleResponse.data)) {
        throw new Error(eligibleResponse?.message || 'Unexpected response from the eligible donor service.');
      }

      // Deduplicate by donorReferenceId cleanly so duplicate cards never appear
      const seenKeys = new Set();
      const mapped = [];
      for (const rawDonor of eligibleResponse.data) {
        const mappedDonor = mapEligibleDonor(rawDonor);
        if (!seenKeys.has(mappedDonor.key)) {
          seenKeys.add(mappedDonor.key);
          mapped.push(mappedDonor);
        }
      }

      setEligibleDonors(mapped);

      const isDefaultSearch =
        normalizedFilters.bloodGroup === 'ALL' &&
        normalizedFilters.city === 'ALL' &&
        normalizedFilters.location === '' &&
        normalizedFilters.availability === 'ALL';

      if (isDefaultSearch) {
        const distinctCities = [...new Set(mapped.map((d) => d.city).filter(Boolean))];
        distinctCities.sort((a, b) => a.localeCompare(b));
        setEligibleCities(distinctCities);
      } else {
        setEligibleCities((prev) => {
          const merged = new Set(prev);
          mapped.forEach((d) => {
            if (d.city) merged.add(d.city);
          });
          return [...merged].sort((a, b) => a.localeCompare(b));
        });
      }

      if (statsResponse?.success && statsResponse?.data && typeof statsResponse.data.pendingVerificationDonors === 'number') {
        setPendingVerificationCount(statsResponse.data.pendingVerificationDonors);
      }
    } catch (err) {
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;
      setEligibleDonors([]);
      const message = err?.status
        ? err.message
        : 'Unable to reach the donor directory. Please verify backend connectivity.';
      setLoadError(message);
    } finally {
      if (isMountedRef.current && seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        executeSearch(DEFAULT_FILTERS, { includeStats: true });
      }
    });
    return () => {
      active = false;
    };
  }, [executeSearch]);

  const cities = useMemo(() => ['ALL', ...eligibleCities], [eligibleCities]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    executeSearch({
      bloodGroup: selectedBlood,
      city: selectedCity,
      location: searchLocation,
      availability: availabilityFilter,
    });
  };

  const clearFilters = () => {
    setSelectedBlood(DEFAULT_FILTERS.bloodGroup);
    setSelectedCity(DEFAULT_FILTERS.city);
    setSearchLocation(DEFAULT_FILTERS.location);
    setAvailabilityFilter(DEFAULT_FILTERS.availability);
    executeSearch(DEFAULT_FILTERS, { includeStats: true });
  };

  const activeCriteriaBadges = useMemo(() => {
    const criteria = [];
    if (appliedFilters.bloodGroup !== 'ALL') criteria.push(`Blood Group: ${appliedFilters.bloodGroup}`);
    if (appliedFilters.city !== 'ALL') criteria.push(`City: ${appliedFilters.city}`);
    if (appliedFilters.location) criteria.push(`Area / Landmark: "${appliedFilters.location}"`);
    if (appliedFilters.availability !== 'ALL') criteria.push(`Status: ${appliedFilters.availability}`);
    return criteria;
  }, [appliedFilters]);

  const hasActiveFilters = activeCriteriaBadges.length > 0;

  const renderGrid = (list) => (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
      gap: '24px',
    }}>
      {list.map((donor) => (
        <DonorCard
          key={donor.key}
          donor={donor}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  );

  return (
    <div style={{ maxWidth: '1280px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '40px' }}>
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
          marginBottom: '12px',
        }}>
          <Search size={14} />
          <span>Real-time Donor Discovery Grid</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Find Medically Verified Blood Donors
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '680px', margin: '0 auto', fontSize: '1rem' }}>
          Only donors who have been medically approved by a verified doctor and are currently available
          are shown as eligible. Personal contact details remain privacy-masked in compliance with
          healthcare data regulations.
        </p>
      </div>

      {/* Live Registry Notice Banner */}
      <div style={{
        background: 'rgba(255, 241, 242, 0.85)',
        border: '1px solid rgba(225, 29, 72, 0.2)',
        borderRadius: '20px',
        padding: '16px 22px',
        marginBottom: '32px',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        boxShadow: '0 2px 10px rgba(225, 29, 72, 0.04)',
      }}>
        <div style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          backgroundColor: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--crimson-primary)',
          flexShrink: 0,
        }}>
          <Info size={20} />
        </div>
        <div style={{ fontSize: '0.85rem', color: '#7f1d1d', lineHeight: 1.5 }}>
          <strong>Medical verification gate:</strong> donors are recorded in the registry at registration,
          but they become eligible for emergency contact only after a doctor records an approval.
          Eligibility is evaluated by the backend — this page never decides it. Contact details are not
          exposed by the donor API.
        </div>
      </div>

      {/* Filter Glass Control Bar */}
      <form
        onSubmit={handleSearchSubmit}
        aria-label="Search eligible blood donors"
        className="glass-panel"
        style={{
          padding: '28px',
          marginBottom: '40px',
          background: 'rgba(255, 255, 255, 0.94)',
          borderRadius: '24px',
        }}
      >
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
          gap: '16px',
          marginBottom: '20px',
        }}>
          {/* Blood Group Filter */}
          <div>
            <label htmlFor="find-donors-blood-group" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Blood Group
            </label>
            <select
              id="find-donors-blood-group"
              value={selectedBlood}
              onChange={(e) => setSelectedBlood(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1px solid var(--glass-border)',
                background: '#ffffff',
                fontFamily: 'inherit',
                fontSize: '0.92rem',
                color: 'var(--text-primary)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <option value="ALL">All Blood Types (8 Types)</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>{bg}</option>
              ))}
            </select>
          </div>

          {/* City Filter */}
          <div>
            <label htmlFor="find-donors-city" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              City
            </label>
            <select
              id="find-donors-city"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1px solid var(--glass-border)',
                background: '#ffffff',
                fontFamily: 'inherit',
                fontSize: '0.92rem',
                color: 'var(--text-primary)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {cities.map((city) => (
                <option key={city} value={city}>{city === 'ALL' ? 'All Cities' : city}</option>
              ))}
            </select>
          </div>

          {/* Location Area Text Search */}
          <div>
            <label htmlFor="find-donors-location" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Specific Area / Landmark
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="find-donors-location"
                type="text"
                placeholder="e.g. Andheri, Indiranagar..."
                value={searchLocation}
                onChange={(e) => setSearchLocation(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px 12px 38px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: '#ffffff',
                  fontFamily: 'inherit',
                  fontSize: '0.92rem',
                  color: 'var(--text-primary)',
                  boxSizing: 'border-box',
                }}
              />
              <MapPin size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '15px' }} />
            </div>
          </div>

          {/* Availability Filter */}
          <div>
            <label htmlFor="find-donors-availability" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Donation Status
            </label>
            <select
              id="find-donors-availability"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1px solid var(--glass-border)',
                background: '#ffffff',
                fontFamily: 'inherit',
                fontSize: '0.92rem',
                color: 'var(--text-primary)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <option value="ALL">Any Eligible Status</option>
              <option value="Available Now">Available Now (Immediate Dispatch)</option>
              <option value="Available this Weekend">Weekend Standby</option>
              <option value="Temporarily Unavailable">Temporarily Unavailable</option>
            </select>
          </div>
        </div>

        {/* Active Search Criteria Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '16px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Search Criteria:
          </span>
          {activeCriteriaBadges.length === 0 ? (
            <span style={{
              fontSize: '0.76rem',
              fontWeight: 700,
              color: '#047857',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              padding: '3px 10px',
              borderRadius: '999px',
            }}>
              All Eligible Donors
            </span>
          ) : (
            activeCriteriaBadges.map((criterion) => (
              <span
                key={criterion}
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  color: '#1e293b',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  padding: '3px 10px',
                  borderRadius: '999px',
                }}
              >
                {criterion}
              </span>
            ))
          )}
        </div>

        {/* Action Controls Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            {isLoading ? (
              'Searching verified donor registry…'
            ) : loadError ? (
              'Donor directory unavailable'
            ) : (
              <>
                <strong style={{ color: '#047857' }}>{eligibleDonors.length}</strong> eligible{' '}
                {eligibleDonors.length === 1 ? 'donor' : 'donors'} found ·{' '}
                <strong style={{ color: '#b45309' }}>{pendingVerificationCount}</strong> awaiting medical verification
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="submit"
              disabled={isLoading}
              className="btn-primary"
              style={{
                padding: '10px 20px',
                fontSize: '0.86rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                cursor: isLoading ? 'not-allowed' : 'pointer',
              }}
            >
              {isLoading ? <RefreshCw size={15} className="animate-spin" /> : <Search size={15} />}
              <span>Search Donors</span>
            </button>
            <button
              type="button"
              onClick={clearFilters}
              disabled={isLoading}
              style={{
                padding: '10px 18px',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                background: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: isLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: 'var(--text-secondary)',
              }}
            >
              <RefreshCw size={14} />
              <span>Reset Filters</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('become-donor')}
              style={{
                padding: '10px 18px',
                borderRadius: '12px',
                border: '1px solid rgba(197, 22, 54, 0.25)',
                background: 'rgba(197, 22, 54, 0.06)',
                color: 'var(--crimson-primary)',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Heart size={15} />
              <span>Register as Donor</span>
            </button>
          </div>
        </div>
      </form>

      {/* Loading State */}
      {isLoading && (
        <div className="glass-panel" style={{
          padding: '60px 24px',
          textAlign: 'center',
          borderRadius: '24px',
          background: 'rgba(255, 255, 255, 0.9)',
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(197, 22, 54, 0.08)',
            color: 'var(--crimson-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}>
            <RefreshCw size={28} className="animate-spin" />
          </div>
          <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Searching Eligible Donors
          </h3>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '440px', margin: '0 auto', fontSize: '0.92rem' }}>
            Querying backend-verified, doctor-approved donor availability…
          </p>
        </div>
      )}

      {/* Error State */}
      {!isLoading && loadError && (
        <div role="alert" className="glass-panel" style={{
          padding: '60px 24px',
          textAlign: 'center',
          borderRadius: '24px',
          background: 'rgba(255, 255, 255, 0.9)',
          border: '1px solid rgba(225, 29, 72, 0.25)',
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(225, 29, 72, 0.08)',
            color: 'var(--crimson-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}>
            <AlertTriangle size={30} />
          </div>
          <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Unable to Load Eligible Donors
          </h3>
          <p style={{ color: 'var(--text-secondary)', maxWidth: '480px', margin: '0 auto 20px', fontSize: '0.92rem' }}>
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => executeSearch(appliedFilters, { includeStats: true })}
            className="btn-primary"
            style={{ padding: '12px 24px' }}
          >
            <RefreshCw size={15} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Search Results & Privacy-Protected Pending Summary */}
      {!isLoading && !loadError && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '36px' }}>
          {/* Eligible Donor Results */}
          <section>
            <SectionHeader
              icon={ShieldCheck}
              tone="success"
              title="Eligible Verified Donors"
              count={eligibleDonors.length}
              subtitle="Medically approved by a currently verified doctor (under an approved hospital where affiliated) and currently Available Now. Only eligible donors appear in public search results."
            />

            {eligibleDonors.length === 0 ? (
              <div className="glass-panel" style={{
                padding: '44px 24px',
                textAlign: 'center',
                borderRadius: '24px',
                background: 'rgba(255, 255, 255, 0.9)',
              }}>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(197, 22, 54, 0.08)',
                  color: 'var(--crimson-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px',
                }}>
                  <Search size={26} />
                </div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  No Eligible Donors Match Your Search
                </h3>
                <p style={{ color: 'var(--text-secondary)', maxWidth: '500px', margin: '0 auto 18px', fontSize: '0.9rem' }}>
                  {hasActiveFilters
                    ? 'Try broadening your blood group, city, landmark, or availability filters, or submit an official Emergency Blood Request for hospital-coordinated matching.'
                    : 'No volunteer donors currently meet all medical approval and availability requirements.'}
                </p>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="btn-secondary"
                      style={{ padding: '10px 20px' }}
                    >
                      Reset Filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('request-blood')}
                    className="btn-primary"
                    style={{ padding: '10px 20px' }}
                  >
                    Submit Emergency Request
                  </button>
                </div>
              </div>
            ) : (
              renderGrid(eligibleDonors)
            )}
          </section>

          {/* Privacy-Preserving Aggregate Pending Verification Notice */}
          <section aria-label="Pending medical verification aggregate summary">
            <div className="glass-panel" style={{
              padding: '24px',
              borderRadius: '20px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px',
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: '1 1 300px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: '#ffffff',
                  border: '1px solid #fde68a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#b45309',
                  flexShrink: 0,
                }}>
                  <ShieldAlert size={20} />
                </div>
                <div>
                  <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: 800, color: '#92400e' }}>
                    Pending Medical Verification (Privacy-Protected Aggregate)
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: '#78350f', lineHeight: 1.5 }}>
                    Individual pending donor profiles, reference IDs, and personal attributes are hidden from public search until a verified physician completes clinical review.
                  </p>
                </div>
              </div>
              <div style={{
                padding: '10px 18px',
                borderRadius: '14px',
                background: '#ffffff',
                border: '1px solid #fde68a',
                textAlign: 'center',
                flexShrink: 0,
              }}>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#b45309', lineHeight: 1.1 }}>
                  {pendingVerificationCount}
                </div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#92400e' }}>
                  Awaiting Review
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
