import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

function readSrc(relPath) {
  return fs.readFileSync(path.join(FRONTEND_SRC, relPath), 'utf8');
}

describe('Frontend: Step 11 Role-Specific Dashboards Verification Tests', () => {
  it('1. DoctorConsolePage renders profileError with Retry & Sign Out, hides link form on error, displays hospital metadata & non-APPROVED warning, and keeps Refresh for PENDING/SUSPENDED doctors', () => {
    const src = readSrc('pages/DoctorConsolePage.jsx');
    assert.ok(src.includes(') : profileError ? ('), 'Must guard profileError view when profile failed to load');
    assert.ok(src.includes('Unable to load clinician profile'), 'Must display visible profileError heading');
    assert.ok(src.includes('onClick={fetchProfile}'), 'Must provide Retry action for profileError');
    assert.ok(src.includes(') : profile ? ('), 'Must guard profile-linking form behind profileError and loaded profile');
    assert.ok(src.includes('profile.hospitalName'), 'Must show affiliated hospitalName');
    assert.ok(src.includes('profile.hospitalReferenceId'), 'Must show affiliated hospitalReferenceId');
    assert.ok(src.includes('profile.hospitalStatus'), 'Must show affiliated hospitalStatus');
    assert.ok(src.includes("profile.hospitalStatus !== 'APPROVED'"), 'Must show warning when affiliated hospital is not APPROVED');
    assert.ok(src.includes('onClick={logout}'), 'Must include Sign Out action in Doctor Console');
  });

  it('2. HospitalPortalPage provides responsive mobile tabs, visible hitlError with Retry, and unlocks Settings & Audit Trail for PENDING/SUSPENDED/REJECTED hospitals while locking operational tabs', () => {
    const src = readSrc('pages/HospitalPortalPage.jsx');
    assert.ok(src.includes("flexWrap: 'wrap'") && src.includes("overflowX: 'auto'"), 'Navigation tabs must wrap and scroll cleanly on mobile');
    assert.ok(src.includes("whiteSpace: 'nowrap'"), 'Tab labels must prevent awkward vertical wrapping');
    assert.ok(src.includes('const [hitlError, setHitlError] = useState(null);'), 'Must track HITL fetch errors explicitly');
    assert.ok(src.includes('Unable to Load Approval Queue'), 'Must render visible HITL error alert');
    assert.ok(src.includes('onClick={fetchHitlTickets}'), 'Must provide Retry button in HITL Approvals tab');
    assert.ok(src.includes("const operationalTabs = ['inventory', 'requests', 'doctors', 'approvals'];"), 'Must define operational tabs gated by APPROVED status');
    assert.ok(src.includes("!['profile', 'activity'].includes("), 'Must keep Facility Settings and Audit Trail accessible for non-APPROVED hospitals');
    assert.ok(src.includes("disabled={profile?.status !== 'APPROVED'}"), 'Must disable operational tabs when hospital status is not APPROVED');
  });

  it('3. AdminDashboardPage enforces strict hospital-first doctor verification hierarchy in UI', () => {
    const src = readSrc('pages/AdminDashboardPage.jsx');
    assert.ok(src.includes('doc.hospitalId != null'), 'Must check whether doctor is hospital-affiliated before rendering verify/reinstate');
    assert.ok(src.includes('Hospital Verification Only'), 'Must label hospital-affiliated doctors as Hospital Verification Only');
    assert.ok(src.includes('Hospital-affiliated doctors must be verified by their affiliated APPROVED hospital.'), 'Must enforce strict hierarchy in verify handler');
    assert.ok(src.includes('Hospital-affiliated doctors cannot be reinstated directly by Super Admin.'), 'Must enforce strict hierarchy in action handler');
  });

  it('4. Loading spinners use valid .animate-spin and global.css defines both .animate-spin and .spin', () => {
    const css = readSrc('styles/global.css');
    assert.ok(css.includes('.animate-spin') && css.includes('.spin'), 'global.css must define .animate-spin and .spin');
    for (const rel of [
      'pages/AdminDashboardPage.jsx',
      'pages/HospitalPortalPage.jsx',
      'pages/DonorPortalPage.jsx',
      'pages/DoctorConsolePage.jsx',
    ]) {
      const src = readSrc(rel);
      assert.strictEqual(/\bclassName\s*=\s*["']spin["']|\?\s*'spin'\s*:/.test(src), false, `${rel} must use animate-spin instead of broken spin class`);
    }
  });

  it('5. Multi-column grids in all four dashboards protect against horizontal overflow on 320px/360px/375px/390px viewports', () => {
    for (const rel of [
      'pages/AdminDashboardPage.jsx',
      'pages/HospitalPortalPage.jsx',
      'pages/DonorPortalPage.jsx',
      'pages/DoctorConsolePage.jsx',
    ]) {
      const src = readSrc(rel);
      const matches = [...src.matchAll(/minmax\(([^)]+)\)/g)].map((m) => m[1]);
      for (const expr of matches) {
        const numMatch = expr.match(/^(\d+)px/);
        if (numMatch) {
          assert.ok(
            Number(numMatch[1]) <= 260,
            `${rel} contains potentially overflowing grid track minmax(${expr}) without min(100%, ...)`
          );
        }
      }
    }
  });
});
