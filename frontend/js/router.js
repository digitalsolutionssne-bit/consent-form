// Hash SPA Router (#/dashboard, #/forms/new, #/forms/:id, #/directory, #/settings, #/respond/:token)

import { AppState } from './state.js';
import { renderLoginView } from './auth.js';
import { renderArchiveView, renderDashboardList, renderFormAnalytics } from './view-dashboard.js';
import { renderFormBuilder } from './view-form-builder.js';
import { renderDirectoryView } from './view-directory.js';
import { renderSettingsView } from './view-settings.js';
import { renderFallbackFormView } from './view-fallback-form.js';
import { LiveSync } from './live-sync.js';
import { checkAndShowChangelogOnUpdate } from './changelog.js';

function updateNavChrome(routeKey, isPublic = false) {
  const desktopNav = document.getElementById('desktop-nav');
  const mobileNav = document.getElementById('mobile-nav');
  const userArea = document.getElementById('nav-user-area');
  const userBadge = document.getElementById('nav-user-badge');
  const livePill = document.getElementById('live-presence-pill');
  const whatsNewBtn = document.getElementById('btn-whats-new');

  const loggedIn = Boolean(AppState.user) && !isPublic;
  if (whatsNewBtn) {
    whatsNewBtn.classList.toggle('hidden', !loggedIn);
    whatsNewBtn.classList.toggle('inline-flex', loggedIn);
  }
  if (desktopNav) {
    desktopNav.classList.add('hidden');
    desktopNav.classList.toggle('md:flex', loggedIn);
    desktopNav.classList.toggle('md:hidden', !loggedIn);
  }
  if (mobileNav) {
    mobileNav.classList.toggle('hidden', !loggedIn);
  }
  if (userArea) {
    userArea.classList.toggle('hidden', !loggedIn);
    userArea.classList.toggle('flex', loggedIn);
  }
  if (livePill && !loggedIn) {
    livePill.classList.add('hidden');
    livePill.classList.remove('inline-flex');
  }
  if (userBadge && AppState.user) {
    userBadge.textContent = `${AppState.user.name} (${AppState.user.role})`;
  }

  document.querySelectorAll('[data-nav]').forEach((el) => {
    const active = el.getAttribute('data-nav') === routeKey;
    if (el.classList.contains('nav-link')) {
      el.className = active
        ? 'nav-link inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
        : 'nav-link inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800';
    } else {
      el.className = active
        ? 'mobile-nav-link flex flex-col items-center py-1 rounded-xl text-emerald-600 dark:text-emerald-400'
        : 'mobile-nav-link flex flex-col items-center py-1 rounded-xl text-slate-500 dark:text-neutral-400';
    }
  });
}

export async function routeNow() {
  const container = document.getElementById('app-container');
  if (!container) return;
  AppState.silentRefresh = null;

  const rawHash = (window.location.hash || '#/dashboard').replace(/^#/, '');
  const path = rawHash.split('?')[0] || '/dashboard';

  // Public tokenized caregiver fallback form (no teacher login required)
  const respondMatch = path.match(/^\/respond\/([^/]+)$/);
  if (respondMatch) {
    updateNavChrome('', true);
    AppState.activeView = 'respond';
    await renderFallbackFormView(container, decodeURIComponent(respondMatch[1]));
    return;
  }

  if (!AppState.user) {
    updateNavChrome('', true);
    AppState.activeView = 'login';
    await renderLoginView(container, async () => {
      await routeNow();
      checkAndShowChangelogOnUpdate();
    });
    return;
  }

  if (path === '/forms/new') {
    updateNavChrome('forms-new');
    AppState.activeView = 'forms-new';
    LiveSync.setView('forms-new');
    await renderFormBuilder(container);
    return;
  }

  const formEditMatch = path.match(/^\/forms\/([^/]+)\/edit$/);
  if (formEditMatch) {
    updateNavChrome('dashboard');
    AppState.activeView = 'form-edit';
    AppState.activeFormId = decodeURIComponent(formEditMatch[1]);
    LiveSync.setView(`form-edit:${AppState.activeFormId}`);
    await renderFormBuilder(container, AppState.activeFormId);
    return;
  }

  const formDetailMatch = path.match(/^\/forms\/([^/]+)$/);
  if (formDetailMatch) {
    updateNavChrome('dashboard');
    AppState.activeView = 'form-detail';
    AppState.activeFormId = decodeURIComponent(formDetailMatch[1]);
    LiveSync.setView(`form:${AppState.activeFormId}`);
    await renderFormAnalytics(container, AppState.activeFormId);
    return;
  }

  if (path === '/directory') {
    updateNavChrome('directory');
    AppState.activeView = 'directory';
    LiveSync.setView('directory');
    await renderDirectoryView(container);
    return;
  }

  if (path === '/archive') {
    updateNavChrome('archive');
    AppState.activeView = 'archive';
    LiveSync.setView('archive');
    await renderArchiveView(container);
    return;
  }

  if (path === '/settings') {
    updateNavChrome('settings');
    AppState.activeView = 'settings';
    LiveSync.setView('settings');
    await renderSettingsView(container);
    return;
  }

  updateNavChrome('dashboard');
  AppState.activeView = 'dashboard';
  LiveSync.setView('dashboard');
  await renderDashboardList(container);
}
