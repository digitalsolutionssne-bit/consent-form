// Application Entrypoint & Bootstrap

import { apiRequest, getConsentConfig, setStoredToken } from './api.js';
import { AppState } from './state.js';
import { initThemeToggle, showToast } from './ui.js';
import { VersionSync } from './version-check.js';
import { LiveSync } from './live-sync.js';
import { routeNow } from './router.js';

function isUserTyping() {
  const a = document.activeElement;
  if (!a) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) || a.isContentEditable || Boolean(document.querySelector('#modal-root > div'));
}

async function bootstrap() {
  if (typeof window.__cfMarkBooted === 'function') window.__cfMarkBooted();
  initThemeToggle();
  VersionSync.init();

  const cfg = getConsentConfig();
  const envBadge = document.getElementById('nav-env-badge');
  if (envBadge && cfg.APP_ENV && cfg.APP_ENV !== 'Prod') {
    envBadge.textContent = cfg.APP_ENV;
    envBadge.classList.remove('hidden');
  }

  // Check active session
  const me = await apiRequest('/api/auth/me');
  if (me.ok && me.user) {
    AppState.user = me.user;
    AppState.settings = me.settings || {};
    const schoolNameEl = document.getElementById('nav-school-name');
    if (schoolNameEl && AppState.settings.school_name) {
      schoolNameEl.textContent = AppState.settings.school_name;
    }
  }

  // Wire global header buttons
  document.getElementById('btn-global-refresh')?.addEventListener('click', () => {
    routeNow();
    showToast('Refreshed.', 'info', 1500);
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setStoredToken('');
    AppState.user = null;
    showToast('Signed out.', 'info');
    routeNow();
  });

  // Live WebSocket delta & polling sync
  LiveSync.init((domain) => {
    if (isUserTyping()) return;
    if (!AppState.user) return;
    if (domain === 'poll') {
      if (AppState.activeView === 'dashboard' || AppState.activeView === 'form-detail') {
        routeNow();
      }
      return;
    }
    if (domain === 'forms' && (AppState.activeView === 'dashboard' || AppState.activeView === 'form-detail')) {
      routeNow();
    } else if (domain === 'directory' && AppState.activeView === 'directory') {
      routeNow();
    } else if (domain === 'settings' && AppState.activeView === 'settings') {
      routeNow();
    }
  });

  window.addEventListener('hashchange', () => routeNow());
  await routeNow();
}

bootstrap();
