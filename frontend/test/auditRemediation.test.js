import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

function readSrc(relPath) {
  return fs.readFileSync(path.join(FRONTEND_SRC, relPath), 'utf8');
}

describe('Frontend: Full Application Audit Remediation Regression Tests', () => {
  it('1. HospitalPortalPage uses backend DTO phone & hospitalType, guards mount fetch, adds inline modal error, and uses overflowX tables', () => {
    const src = readSrc('pages/HospitalPortalPage.jsx');
    assert.strictEqual(src.includes('contactPhone'), false, 'contactPhone DTO mismatch must be removed');
    assert.strictEqual(src.includes('facilityType'), false, 'facilityType DTO mismatch must be removed');
    assert.ok(src.includes('profile.hospitalType'), 'Must render profile.hospitalType');
    assert.ok(src.includes('profileForm.phone'), 'Must bind profileForm.phone');
    assert.ok(src.includes("hasRole('ROLE_HOSPITAL')"), 'Mount fetch must check ROLE_HOSPITAL');
    assert.ok(src.includes('modalError'), 'Modals 1-5 must display inline modalError');
    assert.ok(src.includes("overflowX: 'auto'"), 'Tables must be horizontally scrollable on narrow viewports');
  });

  it('2. DonorPortalPage explicitly handles REJECTED medical status, guards mount fetch, and clears stale errors', () => {
    const src = readSrc('pages/DonorPortalPage.jsx');
    assert.ok(src.includes('REJECTED:'), 'Must define explicit REJECTED pill metadata');
    assert.ok(src.includes("profile?.medicalStatus === 'REJECTED'"), 'Must render explicit REJECTED clinical banner');
    assert.ok(src.includes("hasRole('ROLE_DONOR')"), 'Mount fetch must guard on ROLE_DONOR');
    assert.ok(src.includes('setRequestsError('), 'Matching request errors must not be silently swallowed');
  });

  it('3. AdminDashboardPage renders string & numeric badges cleanly and includes INVENTORY & HITL audit domain filters', () => {
    const src = readSrc('pages/AdminDashboardPage.jsx');
    assert.strictEqual(src.includes('tab.badge > 0 &&'), false, 'Must not compare string badges directly > 0');
    assert.ok(src.includes("typeof tab.badge === 'number' ? tab.badge > 0 : Boolean(tab.badge)"));
    assert.ok(src.includes("id: 'INVENTORY'"));
    assert.ok(src.includes("id: 'HITL_TICKET'"));
    assert.ok(src.includes("log.action.startsWith('HITL_')"));
  });

  it('4. HitlTicketCard and HitlApprovalModal use high-contrast light surface colors instead of #1e222d dark-on-dark tokens', () => {
    const card = readSrc('components/HitlTicketCard.jsx');
    const modal = readSrc('components/HitlApprovalModal.jsx');
    assert.strictEqual(card.includes('#1e222d'), false);
    assert.strictEqual(card.includes("var(--text-primary, #fff)"), false);
    assert.strictEqual(modal.includes('#1e222d'), false);
    assert.strictEqual(modal.includes("var(--text-primary, #fff)"), false);
  });

  it('5. Public pages, Navbar, CompatibilityPage, and error messages avoid fake dispatches, obsolete claims, a11y divs, and localhost:8080', () => {
    const availability = readSrc('pages/DonorAvailabilityPage.jsx');
    const findDonors = readSrc('pages/FindDonorsPage.jsx');
    const contact = readSrc('pages/ContactPage.jsx');
    const navbar = readSrc('components/Navbar.jsx');
    const compat = readSrc('pages/CompatibilityPage.jsx');
    const home = readSrc('pages/HomePage.jsx');
    const dash = readSrc('pages/DashboardPage.jsx');
    const quick = readSrc('components/QuickStatsBanner.jsx');

    assert.strictEqual(availability.includes('No availability endpoint is exposed by the API today'), false);
    assert.ok(availability.includes('donor-portal'), 'Must direct authenticated donors to Donor Portal');

    assert.strictEqual(findDonors.includes('Emergency dispatch ping sent'), false);
    assert.strictEqual(findDonors.includes('contactedDonorId'), false);

    assert.strictEqual(contact.includes('Message Received'), false);
    assert.ok(contact.includes('handleReset'), 'Must provide clean form reset');
    assert.ok(contact.includes('Submission Unavailable'), 'Must disclose unavailable contact backend');

    assert.strictEqual(navbar.includes('Admin key'), false);
    assert.ok(compat.includes('aria-pressed={comparisonTarget === targetBg}'));
    assert.ok(home.includes('Sample Emergency Blood Broadcasts'));
    assert.ok(dash.includes('Simulation Only'));
    assert.ok(quick.includes('Demo Benchmark'));

    for (const rel of [
      'pages/BloodRequestPage.jsx',
      'pages/DashboardPage.jsx',
      'pages/DoctorConsolePage.jsx',
      'pages/DonorAvailabilityPage.jsx',
      'pages/FindDonorsPage.jsx',
      'pages/HospitalRegisterPage.jsx',
      'pages/DonorRegisterPage.jsx',
    ]) {
      assert.strictEqual(
        readSrc(rel).includes('localhost:8080'),
        false,
        `${rel} must not contain hardcoded localhost:8080 error strings`
      );
    }
  });
});
