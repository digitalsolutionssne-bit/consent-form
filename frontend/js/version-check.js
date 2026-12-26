// Auto-Update Checker & Direct AI Studio -> GitHub Pages Failover Monitor
// Adapted from Homebody_Bakery's proven version-check & failover pattern.

import { getConsentConfig, isStaticGithubHost, isWorkerHost } from './api.js';

let _currentVersion = null;
let _pollTimer = null;
let _healthTimer = null;
let _failCount = 0;
let _redirecting = false;
let _updateBannerShown = false;

const VERSION_POLL_MS = 60 * 1000;
const HEALTH_POLL_MS = 30 * 1000;
const HEALTH_TIMEOUT_MS = 6500;
const FAILOVER_THRESHOLD = 2;

function shouldRunDirectClientFailover() {
  // On GitHub Pages we are already on failover; on Worker reverse-proxy the Worker handles failover transparently at the edge!
  return !isStaticGithubHost() && !isWorkerHost();
}

function getSecondaryUrlWithRoute() {
  const cfg = getConsentConfig();
  const base = cfg.SECONDARY_URL || '';
  if (!base) return '';
  try {
    const u = new URL(base);
    u.hash = window.location.hash || '#/dashboard';
    return u.toString();
  } catch {
    return base;
  }
}

export function redirectToSecondary() {
  if (_redirecting || !shouldRunDirectClientFailover()) return;
  const target = getSecondaryUrlWithRoute();
  if (!target) return;

  try {
    const lastTs = Number(sessionStorage.getItem('cf_failover_ts') || '0');
    if (Date.now() - lastTs < 30000) return;
    sessionStorage.setItem('cf_failover_ts', String(Date.now()));
  } catch {}

  _redirecting = true;
  if (typeof window.__cfMarkBooted === 'function') window.__cfMarkBooted();
  window.location.replace(target);
}

function isUserActivelyEditing() {
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (active.isContentEditable) return true;
  return Boolean(document.querySelector('#modal-root > div'));
}

function applyLatestUpdate() {
  try {
    const u = new URL(window.location.href);
    u.searchParams.set('_v', String(Date.now()));
    window.location.replace(u.toString());
  } catch {
    window.location.reload();
  }
}

function showUpdateBanner() {
  if (_updateBannerShown) return;
  _updateBannerShown = true;
  const banner = document.createElement('div');
  banner.id = 'appUpdateBanner';
  banner.className = 'fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white dark:bg-emerald-100 dark:text-slate-950 px-4 py-2.5 rounded-full shadow-xl border border-slate-700 dark:border-emerald-300 flex items-center gap-3 text-xs font-bold';
  banner.innerHTML = `
    <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> A newer version is live</span>
    <button type="button" id="cfReloadNowBtn" class="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors">Update Now</button>
  `;
  document.body.appendChild(banner);
  banner.querySelector('#cfReloadNowBtn')?.addEventListener('click', applyLatestUpdate);
}

async function checkForNewVersion() {
  if (_redirecting) return;
  try {
    const res = await fetch(`./version.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const remoteVersion = String(data?.version || '').trim();
    if (!remoteVersion) return;
    if (!_currentVersion) {
      _currentVersion = remoteVersion;
      return;
    }
    if (remoteVersion !== _currentVersion) {
      if (!isUserActivelyEditing()) applyLatestUpdate();
      else showUpdateBanner();
    }
  } catch {}
}

async function checkPrimaryHealth(simulateFailure = false) {
  if (_redirecting || !shouldRunDirectClientFailover()) return;
  if (simulateFailure) {
    _failCount += 1;
    if (_failCount >= FAILOVER_THRESHOLD) redirectToSecondary();
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  try {
    const res = await fetch(`/api/health?_t=${Date.now()}`, { cache: 'no-store', signal: controller.signal });
    if (!res.ok && res.status >= 500) _failCount += 1;
    else _failCount = 0;
  } catch {
    _failCount += 1;
  } finally {
    clearTimeout(timer);
  }

  if (_failCount >= FAILOVER_THRESHOLD) redirectToSecondary();
}

function maybeRunDevFailoverSimulation() {
  if (!shouldRunDirectClientFailover()) return;
  const cfg = getConsentConfig();
  if (cfg.APP_ENV !== 'Dev') return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('simulate_failover') !== '1') return;
    setTimeout(() => {
      checkPrimaryHealth(true);
      setTimeout(() => checkPrimaryHealth(true), 700);
    }, 2200);
  } catch {}
}

export const VersionSync = {
  init() {
    checkForNewVersion();
    if (_pollTimer) clearInterval(_pollTimer);
    _pollTimer = setInterval(checkForNewVersion, VERSION_POLL_MS);

    if (shouldRunDirectClientFailover()) {
      maybeRunDevFailoverSimulation();
      if (_healthTimer) clearInterval(_healthTimer);
      _healthTimer = setInterval(() => checkPrimaryHealth(false), HEALTH_POLL_MS);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForNewVersion();
        if (shouldRunDirectClientFailover()) checkPrimaryHealth(false);
      }
    });
    window.addEventListener('focus', () => checkForNewVersion());
  },
  getCurrentVersion: () => _currentVersion
};
