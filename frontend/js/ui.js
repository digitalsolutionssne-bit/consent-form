// Styled Accessible UI Modals, Icons & Toasts — Zero Native window.alert/confirm/prompt

export function icon(name, cls = 'w-4 h-4') {
  const paths = {
    send: '<path stroke-linecap="round" stroke-linejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"/>',
    bell: '<path stroke-linecap="round" stroke-linejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"/>',
    download: '<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"/>',
    upload: '<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"/>',
    pdf: '<path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>',
    clip: '<path stroke-linecap="round" stroke-linejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13"/>',
    link: '<path stroke-linecap="round" stroke-linejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244"/>',
    copy: '<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75"/>',
    eye: '<path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>',
    chart: '<path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"/>',
    plus: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15"/>',
    trash: '<path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"/>',
    back: '<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"/>',
    check: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>',
    alert: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>',
    users: '<path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"/>',
    userPlus: '<path stroke-linecap="round" stroke-linejoin="round" d="M19 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zM4 19.235v-.11a6.375 6.375 0 0112.75 0v.109A12.318 12.318 0 0110.374 21c-2.331 0-4.512-.645-6.374-1.766z"/>',
    folderPlus: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 10.5v6m3-3H9m4.06-7.19l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z"/>',
    sync: '<path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"/>',
    branch: '<path stroke-linecap="round" stroke-linejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"/>',
    save: '<path stroke-linecap="round" stroke-linejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z"/>',
    clock: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/>',
    shield: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"/>',
    ext: '<path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"/>',
    bolt: '<path stroke-linecap="round" stroke-linejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"/>',
    chevLeft: '<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5"/>',
    chevRight: '<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"/>',
    edit: '<path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"/>',
    search: '<path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"/>',
    x: '<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>',
    sliders: '<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75"/>',
    pie: '<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6a7.5 7.5 0 107.5 7.5h-7.5V6z"/><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 10.5H21A7.5 7.5 0 0013.5 3v7.5z"/>',
    sort: '<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 15L12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9"/>',
    sortAsc: '<path stroke-linecap="round" stroke-linejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5"/>',
    sortDesc: '<path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>',
    lock: '<path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"/>',
    unlock: '<path stroke-linecap="round" stroke-linejoin="round" d="M13.5 10.5V6.75a4.5 4.5 0 119 0v3.75M3.75 21.75h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H3.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"/>',
    grip: '<circle cx="9" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
    sheet: '<path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>',
    sparkles: '<path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z"/>',
    chevDown: '<path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>',
    chevUp: '<path stroke-linecap="round" stroke-linejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5"/>',
    calendar: '<path stroke-linecap="round" stroke-linejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"/>',
    archive: '<path stroke-linecap="round" stroke-linejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"/>',
    restore: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3"/>',
    key: '<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"/>'
  };
  return `<svg class="${cls} shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">${paths[name] || ''}</svg>`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'info', durationMs = 3400) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const palette = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    warning: 'bg-amber-500 text-slate-950 border-amber-400',
    info: 'bg-slate-900 text-white dark:bg-neutral-100 dark:text-black border-slate-700 dark:border-neutral-300'
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto animate-modal px-3.5 py-2 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${palette[type] || palette.info}`;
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
  overlay.className = 'fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4';
  overlay.innerHTML = `
    <div class="animate-modal w-full max-w-md rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 shadow-2xl overflow-hidden" role="dialog" aria-modal="true">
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
          <p class="mt-2 text-xs sm:text-sm text-slate-600 dark:text-neutral-300 whitespace-pre-line break-words">${escapeHtml(message)}</p>
        </div>
        <div class="px-5 py-3 bg-slate-50 dark:bg-neutral-900/80 flex justify-end">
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
          <p class="mt-2 text-xs sm:text-sm text-slate-600 dark:text-neutral-300 whitespace-pre-line">${escapeHtml(message)}</p>
        </div>
        <div class="px-5 py-3 bg-slate-50 dark:bg-neutral-900/80 flex justify-end gap-2">
          <button type="button" data-cancel class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-semibold">Cancel</button>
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
          ${message ? `<p class="mt-1.5 text-xs text-slate-500 dark:text-neutral-400">${escapeHtml(message)}</p>` : ''}
          <input type="text" data-input value="${escapeHtml(defaultValue)}" placeholder="${escapeHtml(placeholder)}"
            class="mt-3 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-white dark:bg-black text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
        <div class="px-5 py-3 bg-slate-50 dark:bg-neutral-900/80 flex justify-end gap-2">
          <button type="button" data-cancel class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 text-slate-700 dark:text-neutral-200 text-xs font-semibold">Cancel</button>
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
  overlay.className = 'fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto';
  overlay.innerHTML = `
    <div class="animate-modal w-full ${maxWidth} my-auto rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 shadow-2xl overflow-hidden" role="dialog" aria-modal="true">
      <div class="px-5 py-3.5 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between">
        <h3 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">${escapeHtml(title)}</h3>
        <button type="button" data-close-modal aria-label="Close" class="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="p-5 max-h-[75vh] overflow-y-auto">${bodyHtml}</div>
      ${footerHtml ? `<div class="px-5 py-3 bg-slate-50 dark:bg-neutral-900/80 border-t border-slate-200 dark:border-neutral-800 flex justify-end gap-2">${footerHtml}</div>` : ''}
    </div>
  `;
  root.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelectorAll('[data-close-modal]').forEach((el) => el.addEventListener('click', close));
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

export const DEFAULT_SHARE_MESSAGE_TEMPLATE =
  'Dear Parents,\n\n' +
  'Please receive the consent form for {{title}}. Please complete the consent form "{{title}}" by {{deadline}} via WhatsApp by tapping this link and sending the pre-filled message:\n' +
  '{{link}}\n\n' +
  '(Or message: START {{code}})';

export function formatDateTime(secOrIso) {
  if (!secOrIso) return '—';
  const d = typeof secOrIso === 'number' ? new Date(secOrIso * 1000) : new Date(secOrIso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-SG', { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' });
}

export function formatDateTimeDdMmmYyyy(secOrIso) {
  if (!secOrIso) return '';
  const d = typeof secOrIso === 'number' ? new Date(secOrIso * 1000) : new Date(secOrIso);
  if (isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Singapore',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const dayPeriod = map.dayPeriod ? ` ${String(map.dayPeriod).toLowerCase()}` : '';
  return `${map.day} ${map.month} ${map.year}, ${map.hour}:${map.minute}${dayPeriod}`;
}

export function renderDefaultShareMessage({ template, title, link, code, owner = '', deadlineAt = null }) {
  const tpl = String(template || '').trim() || DEFAULT_SHARE_MESSAGE_TEMPLATE;
  const formattedDeadline = deadlineAt ? formatDateTimeDdMmmYyyy(Number(deadlineAt)) : '';
  const deadlineLine = formattedDeadline
    ? `\nPlease respond by ${formattedDeadline} (this form closes automatically after that time).\n`
    : '\n';

  let out = tpl
    .replace(/\{\{\s*title\s*\}\}/gi, String(title || 'Consent Form'))
    .replace(/\{\{\s*link\s*\}\}/gi, String(link || ''))
    .replace(/\{\{\s*code\s*\}\}/gi, String(code || ''))
    .replace(/\{\{\s*owner\s*\}\}/gi, String(owner || ''))
    .replace(/\{\{\s*deadline_line\s*\}\}/gi, deadlineLine)
    .replace(/\{\{\s*deadline\s*\}\}/gi, formattedDeadline || 'the deadline');

  // If custom template omitted {{deadline_line}} and {{deadline}} but the form DOES have an auto-close time, append it automatically
  if (formattedDeadline && !/\{\{\s*deadline(_line)?\s*\}\}/i.test(tpl)) {
    out = `${out.trim()}\n\nPlease respond by ${formattedDeadline} (closes automatically after this time).`;
  }

  return out.replace(/\n{3,}/g, '\n\n').trim();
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
    queued: 'bg-slate-100 text-slate-700 dark:bg-neutral-900 dark:text-neutral-300',
    draft: 'bg-slate-100 text-slate-700 dark:bg-neutral-900 dark:text-neutral-300',
    closed: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
    archived: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
    superseded: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300'
  };
  const cls = map[status] || map.queued;
  const label = String(status || 'unknown').replace(/_/g, ' ');
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${cls}">${escapeHtml(label)}</span>`;
}
