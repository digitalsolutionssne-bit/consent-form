// Styled Accessible UI Modals & Toasts — Zero Native window.alert/confirm/prompt

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'info', durationMs = 3600) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const palette = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    warning: 'bg-amber-500 text-slate-950 border-amber-400',
    info: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 border-slate-700 dark:border-slate-300'
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto animate-modal px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${palette[type] || palette.info}`;
  el.innerHTML = `<span class="flex-1">${escapeHtml(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, durationMs);
}

function mountModal(innerHtml, onMount) {
  const root = document.getElementById('modal-root');
  if (!root) return () => {};
  const overlay = document.createElement('div');
  overlay.className = 'fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
  overlay.innerHTML = `
    <div class="animate-modal w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden" role="dialog" aria-modal="true">
      ${innerHtml}
    </div>
  `;
  root.appendChild(overlay);
  const close = () => overlay.remove();
  if (typeof onMount === 'function') onMount(overlay, close);
  return close;
}

export function customAlert(title, message, tone = 'info') {
  return new Promise((resolve) => {
    const accent = tone === 'error'
      ? 'text-rose-600 dark:text-rose-400'
      : tone === 'success'
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-slate-900 dark:text-white';
    mountModal(
      `
        <div class="p-5">
          <h3 class="text-base font-bold ${accent}">${escapeHtml(title)}</h3>
          <p class="mt-2 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">${escapeHtml(message)}</p>
        </div>
        <div class="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 flex justify-end">
          <button type="button" data-ok class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors">OK</button>
        </div>
      `,
      (overlay, close) => {
        const done = () => { close(); resolve(); };
        overlay.querySelector('[data-ok]')?.addEventListener('click', done);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) done(); });
      }
    );
  });
}

export function customConfirm(title, message, confirmLabel = 'Confirm', danger = false) {
  return new Promise((resolve) => {
    const btnCls = danger
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : 'bg-emerald-600 hover:bg-emerald-700 text-white';
    mountModal(
      `
        <div class="p-5">
          <h3 class="text-base font-bold text-slate-900 dark:text-white">${escapeHtml(title)}</h3>
          <p class="mt-2 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">${escapeHtml(message)}</p>
        </div>
        <div class="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 flex justify-end gap-2">
          <button type="button" data-cancel class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold">Cancel</button>
          <button type="button" data-ok class="px-4 py-2 rounded-xl ${btnCls} text-xs font-bold transition-colors">${escapeHtml(confirmLabel)}</button>
        </div>
      `,
      (overlay, close) => {
        overlay.querySelector('[data-cancel]')?.addEventListener('click', () => { close(); resolve(false); });
        overlay.querySelector('[data-ok]')?.addEventListener('click', () => { close(); resolve(true); });
        overlay.addEventListener('click', (e) => { if (e.target === overlay) { close(); resolve(false); } });
      }
    );
  });
}

export function customPrompt(title, message, defaultValue = '', placeholder = '') {
  return new Promise((resolve) => {
    mountModal(
      `
        <div class="p-5">
          <h3 class="text-base font-bold text-slate-900 dark:text-white">${escapeHtml(title)}</h3>
          ${message ? `<p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400">${escapeHtml(message)}</p>` : ''}
          <input type="text" data-input value="${escapeHtml(defaultValue)}" placeholder="${escapeHtml(placeholder)}"
            class="mt-3 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
        <div class="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 flex justify-end gap-2">
          <button type="button" data-cancel class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold">Cancel</button>
          <button type="button" data-ok class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Submit</button>
        </div>
      `,
      (overlay, close) => {
        const inp = overlay.querySelector('[data-input]');
        setTimeout(() => inp?.focus(), 30);
        const submit = () => { const v = inp?.value ?? ''; close(); resolve(v); };
        overlay.querySelector('[data-cancel]')?.addEventListener('click', () => { close(); resolve(null); });
        overlay.querySelector('[data-ok]')?.addEventListener('click', submit);
        inp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
      }
    );
  });
}

export function openCustomModal({ id = '', title = '', bodyHtml = '', footerHtml = '', maxWidth = 'max-w-lg', onMount }) {
  const root = document.getElementById('modal-root');
  if (!root) return () => {};
  const overlay = document.createElement('div');
  if (id) overlay.id = id;
  overlay.className = 'fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto';
  overlay.innerHTML = `
    <div class="animate-modal w-full ${maxWidth} my-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden" role="dialog" aria-modal="true">
      <div class="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h3 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">${escapeHtml(title)}</h3>
        <button type="button" data-close-modal class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="p-5 max-h-[75vh] overflow-y-auto">${bodyHtml}</div>
      ${footerHtml ? `<div class="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">${footerHtml}</div>` : ''}
    </div>
  `;
  root.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('[data-close-modal]')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  if (typeof onMount === 'function') onMount(overlay, close);
  return close;
}

export function initThemeToggle() {
  const btn = document.getElementById('btn-theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const isDark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('cf_theme', isDark ? 'dark' : 'light');
    } catch {}
  });
}

export function formatDateTime(secOrIso) {
  if (!secOrIso) return '—';
  const d = typeof secOrIso === 'number' ? new Date(secOrIso * 1000) : new Date(secOrIso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short' });
}

export function statusBadge(status) {
  const map = {
    completed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
    consented: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
    active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
    declined: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300',
    failed: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300',
    in_progress: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
    awaiting_confirmation: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300',
    read: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300',
    delivered: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
    sent: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
    queued: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    superseded: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300'
  };
  const cls = map[status] || map.queued;
  const label = String(status || 'unknown').replace(/_/g, ' ');
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold capitalize ${cls}">${escapeHtml(label)}</span>`;
}
