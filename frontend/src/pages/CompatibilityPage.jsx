import { useState } from 'react';
import { BLOOD_GROUPS, RBC_COMPATIBILITY } from '../data/sampleData';
import { Check, X, ShieldAlert, Sparkles, Activity, GitMerge, UserCheck, HeartPulse } from 'lucide-react';

export default function CompatibilityPage() {
  const [selectedGroup, setSelectedGroup] = useState('O-');
  const [mode, setMode] = useState('donor'); // 'donor' (who can I give to) vs 'recipient' (who can I receive from)
  const [comparisonTarget, setComparisonTarget] = useState('A+');

  const currentInfo = RBC_COMPATIBILITY[selectedGroup];
  const targetInfo = RBC_COMPATIBILITY[comparisonTarget];

  // Specific check: Can selectedGroup donate to comparisonTarget?
  const isDirectlyCompatible = currentInfo.canDonateTo.includes(comparisonTarget);

  // Biological antigen & antibody profiles
  const antigenProfiles = {
    'O-': { rbcAntigens: 'None (Zero ABO/Rh Antigens)', plasmaAntibodies: 'Anti-A, Anti-B', tag: 'Universal RBC Donor' },
    'O+': { rbcAntigens: 'Rh(D) Antigen only', plasmaAntibodies: 'Anti-A, Anti-B', tag: 'High-Demand Rh+ Donor' },
    'A-': { rbcAntigens: 'A Antigen only', plasmaAntibodies: 'Anti-B', tag: 'Rh- A Donor' },
    'A+': { rbcAntigens: 'A Antigen + Rh(D) Antigen', plasmaAntibodies: 'Anti-B', tag: 'Common Type' },
    'B-': { rbcAntigens: 'B Antigen only', plasmaAntibodies: 'Anti-A', tag: 'Rh- B Donor' },
    'B+': { rbcAntigens: 'B Antigen + Rh(D) Antigen', plasmaAntibodies: 'Anti-A', tag: 'Common Type' },
    'AB-': { rbcAntigens: 'A Antigen + B Antigen', plasmaAntibodies: 'None', tag: 'Rare Blood Type' },
    'AB+': { rbcAntigens: 'A Antigen + B Antigen + Rh(D)', plasmaAntibodies: 'None (Zero ABO Antibodies)', tag: 'Universal RBC Recipient' },
  };

  const currentProfile = antigenProfiles[selectedGroup];

  return (
    <div style={{ maxWidth: '1280px', margin: '40px auto 100px', padding: '0 24px' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '36px' }}>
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
          <Sparkles size={14} />
          <span>Biomedical Transfusion Architecture</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Interactive Red Blood Cell Compatibility
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '640px', margin: '0 auto', fontSize: '1rem' }}>
          Explore red blood cell (erythrocyte) compatibility across all 8 blood groups with visual connection mapping, 
          surface antigen breakdowns, and medically verified transfusion rules.
        </p>
      </div>

      {/* Mode Switcher Tabs */}
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        marginBottom: '32px',
      }}>
        <div style={{
          background: '#f1f5f9',
          padding: '6px',
          borderRadius: '20px',
          display: 'inline-flex',
          gap: '8px',
        }}>
          <button
            onClick={() => setMode('donor')}
            style={{
              padding: '10px 22px',
              borderRadius: '16px',
              border: 'none',
              background: mode === 'donor' ? 'var(--grad-primary)' : 'transparent',
              color: mode === 'donor' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: mode === 'donor' ? 'var(--shadow-crimson-glow)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <UserCheck size={16} />
            <span>Donor Mode: Who can I give to?</span>
          </button>

          <button
            onClick={() => setMode('recipient')}
            style={{
              padding: '10px 22px',
              borderRadius: '16px',
              border: 'none',
              background: mode === 'recipient' ? 'var(--grad-primary)' : 'transparent',
              color: mode === 'recipient' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: mode === 'recipient' ? 'var(--shadow-crimson-glow)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <HeartPulse size={16} />
            <span>Recipient Mode: Who can give to me?</span>
          </button>
        </div>
      </div>

      {/* Central Interactive Selector & Visual Connections */}
      <div className="glass-panel" style={{
        padding: '36px',
        borderRadius: '32px',
        background: 'rgba(255, 255, 255, 0.95)',
        boxShadow: 'var(--shadow-lg)',
        marginBottom: '40px',
      }}>
        {/* Active Selected Blood Group Selector Strip */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {mode === 'donor' ? 'Step 1: Select Your Donor Blood Group' : 'Step 1: Select Patient / Recipient Blood Group'}
          </div>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '12px',
          }}>
            {BLOOD_GROUPS.map((bg) => {
              const isSelected = selectedGroup === bg;
              return (
                <button
                  key={bg}
                  onClick={() => setSelectedGroup(bg)}
                  style={{
                    minWidth: '68px',
                    padding: '14px 18px',
                    borderRadius: '18px',
                    border: isSelected ? '2px solid var(--crimson-primary)' : '1px solid #e2e8f0',
                    background: isSelected ? 'var(--grad-primary)' : '#ffffff',
                    color: isSelected ? '#ffffff' : 'var(--text-primary)',
                    fontFamily: 'var(--font-display)',
                    fontSize: '1.3rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: isSelected ? 'var(--shadow-crimson-glow)' : 'var(--shadow-sm)',
                    transform: isSelected ? 'scale(1.06)' : 'scale(1)',
                    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  {bg}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Transfusion Connections Node Map */}
        <div style={{
          background: 'linear-gradient(135deg, #faf9f8 0%, #fff5f7 100%)',
          borderRadius: '24px',
          padding: '30px',
          border: '1px solid rgba(197, 22, 54, 0.12)',
          marginBottom: '32px',
          position: 'relative',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <GitMerge size={20} color="var(--crimson-primary)" />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Visual Compatibility Connections for {selectedGroup}
              </h3>
            </div>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--crimson-primary)', backgroundColor: 'rgba(197, 22, 54, 0.08)', padding: '4px 12px', borderRadius: '12px' }}>
              {mode === 'donor' 
                ? `${currentInfo.canDonateTo.length} Compatible Recipient Groups` 
                : `${currentInfo.canReceiveFrom.length} Compatible Donor Groups`}
            </span>
          </div>

          {/* Grid of all 8 nodes showing status relative to selectedGroup */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
            gap: '14px',
          }}>
            {BLOOD_GROUPS.map((targetBg) => {
              const isCompatible = mode === 'donor'
                ? currentInfo.canDonateTo.includes(targetBg)
                : currentInfo.canReceiveFrom.includes(targetBg);
              
              const isSelf = selectedGroup === targetBg;

              return (
                <button
                  type="button"
                  key={targetBg}
                  onClick={() => setComparisonTarget(targetBg)}
                  aria-pressed={comparisonTarget === targetBg}
                  style={{
                    width: '100%',
                    font: 'inherit',
                    padding: '16px 12px',
                    borderRadius: '16px',
                    textAlign: 'center',
                    background: isCompatible ? '#ffffff' : '#f8fafc',
                    border: isCompatible ? '2px solid #10b981' : '1px solid #e2e8f0',
                    boxShadow: isCompatible ? '0 4px 14px rgba(16, 185, 129, 0.15)' : 'none',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{
                    fontSize: '1.4rem',
                    fontWeight: 800,
                    fontFamily: 'var(--font-display)',
                    color: isCompatible ? '#047857' : '#94a3b8',
                    marginBottom: '4px',
                  }}>
                    {targetBg}
                  </div>

                  <div style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    color: isCompatible ? '#059669' : '#dc2626',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                  }}>
                    {isCompatible ? <Check size={14} /> : <X size={14} />}
                    <span>{isCompatible ? 'COMPATIBLE' : 'BLOCKED'}</span>
                  </div>

                  {isSelf && (
                    <div style={{
                      position: 'absolute',
                      top: '-8px',
                      right: '-6px',
                      fontSize: '0.62rem',
                      background: 'var(--crimson-primary)',
                      color: '#ffffff',
                      padding: '2px 6px',
                      borderRadius: '8px',
                      fontWeight: 800,
                    }}>
                      SELECTED
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Detailed 1-on-1 Transfusion Assessment */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '24px',
          alignItems: 'stretch',
        }}>
          {/* Surface Antigen & Antibody Profile */}
          <div style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '20px',
            padding: '24px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <Activity size={18} color="var(--crimson-primary)" />
              <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {selectedGroup} Immunological Profile
              </h4>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.88rem' }}>
              <div style={{ padding: '10px 14px', background: '#f8fafc', borderRadius: '12px' }}>
                <span style={{ fontSize: '0.74rem', color: '#64748b', display: 'block' }}>Red Cell Surface Antigens</span>
                <strong style={{ color: 'var(--text-primary)' }}>{currentProfile.rbcAntigens}</strong>
              </div>

              <div style={{ padding: '10px 14px', background: '#f8fafc', borderRadius: '12px' }}>
                <span style={{ fontSize: '0.74rem', color: '#64748b', display: 'block' }}>Natural Plasma Antibodies</span>
                <strong style={{ color: 'var(--crimson-primary)' }}>{currentProfile.plasmaAntibodies}</strong>
              </div>

              <div style={{ padding: '10px 14px', background: '#f8fafc', borderRadius: '12px' }}>
                <span style={{ fontSize: '0.74rem', color: '#64748b', display: 'block' }}>Clinical Designation</span>
                <strong style={{ color: '#047857' }}>{currentProfile.tag}</strong>
              </div>
            </div>
          </div>

          {/* Direct Transfusion Simulation Verdict */}
          <div style={{
            background: isDirectlyCompatible ? 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)' : 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
            border: `2px solid ${isDirectlyCompatible ? '#86efac' : '#fca5a5'}`,
            borderRadius: '20px',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', color: isDirectlyCompatible ? '#047857' : '#991b1b' }}>
                  Target Assessment
                </span>
                <select
                  value={comparisonTarget}
                  onChange={(e) => setComparisonTarget(e.target.value)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>Compare with {bg}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  backgroundColor: isDirectlyCompatible ? '#10b981' : '#ef4444',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  {isDirectlyCompatible ? <Check size={20} /> : <X size={20} />}
                </div>
                <div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: isDirectlyCompatible ? '#065f46' : '#991b1b' }}>
                    {isDirectlyCompatible ? 'SAFE TO TRANSFUSE' : 'HEMOLYTIC RISK'}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: isDirectlyCompatible ? '#047857' : '#b91c1c' }}>
                    Donor {selectedGroup} ➔ Recipient {comparisonTarget}
                  </div>
                </div>
              </div>

              <p style={{ fontSize: '0.85rem', lineHeight: 1.55, color: '#334155' }}>
                {isDirectlyCompatible
                  ? `Red blood cells from ${selectedGroup} lack foreign ABO and Rh antigens that would trigger recipient ${comparisonTarget}'s plasma antibodies (${targetInfo.canReceiveFrom.join(', ')} safe).`
                  : `Incompatible! Recipient ${comparisonTarget} plasma contains antibodies that will agglutinate and lyse donor ${selectedGroup} red blood cells, causing acute renal failure and shock.`}
              </p>
            </div>

            <div style={{
              marginTop: '16px',
              paddingTop: '12px',
              borderTop: '1px solid rgba(0,0,0,0.06)',
              fontSize: '0.78rem',
              color: '#64748b',
            }}>
              Click any blood group node above to change the target assessment.
            </div>
          </div>
        </div>
      </div>

      {/* Complete 8x8 Compatibility Reference Table */}
      <div className="glass-panel" style={{
        padding: '32px',
        borderRadius: '28px',
        background: 'rgba(255, 255, 255, 0.95)',
        marginBottom: '40px',
        overflowX: 'auto',
      }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
          Master 8x8 Red Blood Cell Transfusion Matrix
        </h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '20px' }}>
          Rows indicate Donor blood type; Columns indicate Patient/Recipient blood type.
        </p>

        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '0.88rem' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              <th style={{ padding: '12px', border: '1px solid #e2e8f0', textAlign: 'left', fontWeight: 800 }}>Donor \ Recipient</th>
              {BLOOD_GROUPS.map((rec) => (
                <th key={rec} style={{ padding: '12px', border: '1px solid #e2e8f0', fontWeight: 800, color: 'var(--crimson-primary)' }}>
                  {rec}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {BLOOD_GROUPS.map((dnr) => (
              <tr key={dnr} style={{ background: selectedGroup === dnr ? '#fff5f7' : 'transparent' }}>
                <td style={{ padding: '10px 14px', border: '1px solid #e2e8f0', fontWeight: 800, textAlign: 'left' }}>
                  {dnr} {dnr === 'O-' && <span style={{ fontSize: '0.68rem', color: 'var(--crimson-primary)' }}>(Universal)</span>}
                </td>
                {BLOOD_GROUPS.map((rec) => {
                  const match = RBC_COMPATIBILITY[dnr].canDonateTo.includes(rec);
                  return (
                    <td
                      key={rec}
                      style={{
                        padding: '10px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: match ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.04)',
                        color: match ? '#047857' : '#dc2626',
                        fontWeight: 800,
                      }}
                    >
                      {match ? '✓' : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mandatory Clinical Disclaimer */}
      <div style={{
        background: '#fff1f2',
        border: '1px solid rgba(225, 29, 72, 0.3)',
        borderRadius: '20px',
        padding: '24px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '16px',
      }}>
        <div style={{ color: 'var(--crimson-primary)', marginTop: '2px' }}>
          <ShieldAlert size={28} />
        </div>
        <div>
          <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#991b1b', marginBottom: '6px' }}>
            Important Clinical Pathological Notice
          </h4>
          <p style={{ fontSize: '0.85rem', lineHeight: 1.6, color: '#7f1d1d', margin: 0 }}>
            This compatibility matrix and visual connections are provided for clinical education and reference. 
            Real patient transfusions always mandate laboratory ABO forward & reverse grouping, Rh(D) confirmation, 
            indirect antiglobulin testing (IAT antibody screening), and major/minor crossmatches in accredited hospital laboratories.
          </p>
        </div>
      </div>
    </div>
  );
}
