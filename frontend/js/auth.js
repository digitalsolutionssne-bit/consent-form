// Authentication View — Google Identity Services (GIS) OAuth + PBKDF2 Email/Password

import { apiRequest, getConsentConfig, setStoredToken } from './api.js';
import { AppState } from './state.js';
import { escapeHtml, showToast } from './ui.js';

function loadGoogleGsiScript() {
  return new Promise((resolve) => {
    if (window.google && window.google.accounts) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

export async function renderLoginView(container, onSuccess) {
  const cfg = getConsentConfig();
  const authCfg = await apiRequest('/api/auth/config');
  const schoolName = authCfg.schoolName || 'School Consent Hub';
  const googleClientId = authCfg.googleClientId || '';

  container.innerHTML = `
    <div class="max-w-md mx-auto pt-8 sm:pt-14">
      <div class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div class="p-6 sm:p-8 bg-gradient-to-br from-emerald-600 to-teal-700 text-white">
          <div class="flex items-center justify-between">
            <span class="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/15 px-2.5 py-1 rounded-full">
              WhatsApp Consent Portal
            </span>
            <span class="text-xs font-mono opacity-85">${escapeHtml(cfg.APP_ENV || 'Dev')}</span>
          </div>
          <h1 class="mt-4 text-2xl font-extrabold tracking-tight">${escapeHtml(schoolName)}</h1>
          <p class="mt-1 text-sm text-emerald-100">Create consent forms, dispatch to caregivers in one click, and track responses live.</p>
        </div>

        <div class="p-6 sm:p-8 space-y-5">
          ${googleClientId ? `
            <div class="space-y-2">
              <div id="gis-button-container" class="flex justify-center"></div>
              <div class="relative flex items-center py-2">
                <div class="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
                <span class="mx-3 text-[11px] font-semibold text-slate-400 uppercase">or staff email sign in</span>
                <div class="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
              </div>
            </div>
          ` : ''}

          <form id="login-form" class="space-y-4">
            <div>
              <label for="login-email" class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">School Email</label>
              <input id="login-email" type="email" required autocomplete="email"
                placeholder="teacher@school.edu"
                class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label for="login-password" class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
              <input id="login-password" type="password" required autocomplete="current-password"
                placeholder="Enter your password"
                class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div id="login-error" class="hidden text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2"></div>
            <button id="login-submit" type="submit"
              class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition-colors">
              Sign In to Portal
            </button>
          </form>

          <p class="text-[11px] text-center text-slate-400 dark:text-slate-500">
            Protected with Worker-signed JWT sessions &amp; RBAC.
          </p>
        </div>
      </div>
    </div>
  `;

  if (googleClientId) {
    const loaded = await loadGoogleGsiScript();
    if (loaded && window.google?.accounts?.id) {
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (resp) => {
          const res = await apiRequest('/api/auth/google', { method: 'POST', body: { credential: resp.credential } });
          if (res.ok && res.user) {
            if (res.token) setStoredToken(res.token);
            AppState.user = res.user;
            showToast(`Signed in as ${res.user.name}`, 'success');
            onSuccess();
          } else {
            const errEl = document.getElementById('login-error');
            if (errEl) { errEl.textContent = res.error || 'Google sign-in failed'; errEl.classList.remove('hidden'); }
          }
        }
      });
      const btnWrap = document.getElementById('gis-button-container');
      if (btnWrap) {
        window.google.accounts.id.renderButton(btnWrap, { theme: 'outline', size: 'large', width: 320 });
      }
    }
  }

  const form = document.getElementById('login-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email')?.value?.trim() || '';
    const password = document.getElementById('login-password')?.value || '';
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('login-submit');
    if (errEl) errEl.classList.add('hidden');
    if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }

    const res = await apiRequest('/api/auth/login', { method: 'POST', body: { email, password } });
    if (res.ok && res.user) {
      if (res.token) setStoredToken(res.token);
      AppState.user = res.user;
      showToast(`Welcome, ${res.user.name}`, 'success');
      onSuccess();
    } else {
      if (errEl) {
        errEl.textContent = res.error || 'Invalid credentials';
        errEl.classList.remove('hidden');
      }
      if (btn) { btn.disabled = false; btn.textContent = 'Sign In to Portal'; }
    }
  });
}
