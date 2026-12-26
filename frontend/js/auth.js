// Minimal Sign-In View (Google Identity Services OAuth + Staff Email)

import { apiRequest, getConsentConfig, setStoredToken } from './api.js';
import { AppState } from './state.js';
import { escapeHtml, icon, showToast } from './ui.js';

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
  const schoolName = authCfg.schoolName || 'ConsentHub';
  const googleClientId = authCfg.googleClientId || '';

  container.innerHTML = `
    <div class="max-w-sm mx-auto pt-10 sm:pt-16">
      <div class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div class="px-6 py-5 bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">${icon('shield', 'w-5 h-5')}</div>
            <h1 class="text-lg font-extrabold tracking-tight truncate">${escapeHtml(schoolName)}</h1>
          </div>
          <span class="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/15 shrink-0">${escapeHtml(cfg.APP_ENV || 'Dev')}</span>
        </div>

        <div class="p-6 space-y-4">
          ${googleClientId ? `
            <div class="space-y-2">
              <div id="gis-button-container" class="flex justify-center"></div>
              <div class="relative flex items-center py-1">
                <div class="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
                <span class="mx-2 text-[10px] font-bold text-slate-400 uppercase">or</span>
                <div class="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
              </div>
            </div>
          ` : ''}

          <form id="login-form" class="space-y-3">
            <input id="login-email" type="email" required autocomplete="email" placeholder="Staff email"
              aria-label="Staff email"
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <input id="login-password" type="password" required autocomplete="current-password" placeholder="Password"
              aria-label="Password"
              class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <div id="login-error" class="hidden text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2"></div>
            <button id="login-submit" type="submit"
              class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition-colors">
              Sign In
            </button>
          </form>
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
      if (btnWrap) window.google.accounts.id.renderButton(btnWrap, { theme: 'outline', size: 'large', width: 300 });
    }
  }

  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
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
      if (errEl) { errEl.textContent = res.error || 'Invalid credentials'; errEl.classList.remove('hidden'); }
      if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
    }
  });
}
