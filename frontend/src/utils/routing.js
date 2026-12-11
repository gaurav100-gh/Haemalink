/**
 * Validated URL hash routing helpers for HaemaLink SPA views.
 * Never persists tokens or credentials in URLs or browser storage.
 */

export const VALID_ROUTES = new Set([
  'home',
  'find-donors',
  'become-donor',
  'request-blood',
  'hospitals',
  'doctor-register',
  'compatibility',
  'dashboard',
  'ai-assistant',
  'about',
  'contact',
  'login',
  'donor-availability',
  'doctor-console',
  'hospital-portal',
  'donor-portal',
  'admin-dashboard',
]);

export function normalizePageId(pageId) {
  if (typeof pageId !== 'string') return 'home';
  const cleaned = pageId
    .trim()
    .replace(/^#\/?/, '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .toLowerCase();
  return VALID_ROUTES.has(cleaned) ? cleaned : 'home';
}

export function parsePageFromHash(hash) {
  if (typeof hash !== 'string' || !hash.trim()) return 'home';
  return normalizePageId(hash);
}

export function formatHashForPage(pageId) {
  const safePage = normalizePageId(pageId);
  return `#/${safePage}`;
}
