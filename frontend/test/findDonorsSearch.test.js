import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

describe('Frontend: Find Donors Search, Privacy & Responsive Layout Tests', () => {
  let apiService;
  let mockFetchHandler = null;
  const origFetch = globalThis.fetch;

  before(async () => {
    globalThis.fetch = async (...args) => {
      if (mockFetchHandler) {
        return mockFetchHandler(...args);
      }
      return origFetch(...args);
    };

    const apiModule = await import('../src/services/api.js');
    apiService = apiModule.apiService;
  });

  after(() => {
    globalThis.fetch = origFetch;
  });

  it('1. apiService.getEligibleDonors supports unfiltered defaults and query-parameter search for bloodGroup, city, location, and availability', async () => {
    const calledUrls = [];

    mockFetchHandler = async (url, options) => {
      calledUrls.push({ url, method: options.method });
      return new Response(
        JSON.stringify({ success: true, data: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    await apiService.getEligibleDonors();
    await apiService.getEligibleDonors({
      bloodGroup: 'O+',
      city: 'Mumbai',
      location: '  Andheri West  ',
      availability: 'Available Now',
    });
    await apiService.getEligibleDonors({
      bloodGroup: 'ALL',
      city: 'ALL',
      location: '   ',
      availability: 'ALL',
    });

    assert.strictEqual(calledUrls[0].method, 'GET');
    assert.ok(calledUrls[0].url.endsWith('/donors/eligible'));

    const filteredUrl = new URL(calledUrls[1].url, 'http://localhost');
    assert.strictEqual(filteredUrl.searchParams.get('bloodGroup'), 'O+');
    assert.strictEqual(filteredUrl.searchParams.get('city'), 'Mumbai');
    assert.strictEqual(filteredUrl.searchParams.get('location'), 'Andheri West');
    assert.strictEqual(filteredUrl.searchParams.get('availability'), 'Available Now');

    assert.ok(calledUrls[2].url.endsWith('/donors/eligible'), 'ALL/blank filters must restore default unfiltered query');
  });

  it('2. FindDonorsPage provides Search Donors submit form, Reset Filters, Register as Donor, active criteria pills, and mobile-safe grids', () => {
    const src = fs.readFileSync(path.join(FRONTEND_SRC, 'pages/FindDonorsPage.jsx'), 'utf8');

    assert.ok(src.includes('<form'), 'Search controls must use a semantic <form> so Enter triggers search');
    assert.ok(src.includes('onSubmit={handleSearchSubmit}'), 'Form submit must trigger backend search handler');
    assert.ok(src.includes('type="submit"'), 'Search Donors must be a submit button');
    assert.ok(src.includes('<span>Search Donors</span>'), 'Search Donors button label must be clearly rendered');
    assert.ok(src.includes('onClick={clearFilters}'), 'Reset Filters button must clear filters and re-run default search');
    assert.ok(src.includes("onNavigate('become-donor')"), 'Register as Donor navigation must remain separate');
    assert.ok(src.includes("onNavigate('compatibility')"), 'RBC compatibility link must remain functional');
    assert.ok(src.includes('Search Criteria:'), 'Active search criteria must be presented clearly');
    assert.ok(src.includes('No Eligible Donors Match Your Search'), 'Empty eligible donor state must be rendered');
    assert.ok(src.includes('minmax(min(100%, 300px), 1fr)'), 'Donor cards grid must wrap without overflowing 320px viewports');
    assert.ok(src.includes('minmax(min(100%, 200px), 1fr)'), 'Filter controls grid must remain mobile-responsive');
  });

  it('3. FindDonorsPage protects pending donor privacy by fetching only eligible donors + aggregate stats and hiding pending donor cards/reference IDs', () => {
    const src = fs.readFileSync(path.join(FRONTEND_SRC, 'pages/FindDonorsPage.jsx'), 'utf8');

    assert.strictEqual(src.includes('apiService.getDonors('), false, 'FindDonorsPage must not fetch unfiltered /api/donors registry');
    assert.ok(src.includes('apiService.getEligibleDonors('), 'Must fetch authoritative eligible donors from backend');
    assert.ok(src.includes('apiService.getDashboardStats('), 'Must fetch only aggregate pending count from /api/dashboard/stats');
    assert.ok(src.includes('Pending Medical Verification (Privacy-Protected Aggregate)'), 'Must show aggregate pending summary section instead of individual pending cards');
    assert.strictEqual(src.includes('groups.pending'), false, 'Must never render individual pending donor list');
    assert.strictEqual(src.includes('groups.verifiedUnavailable'), false, 'Must never expose non-eligible donors as public profiles');
    assert.ok(src.includes('new Set()'), 'Must deduplicate donor cards by key');
  });
});
