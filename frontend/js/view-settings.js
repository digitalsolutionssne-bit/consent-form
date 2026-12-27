// Streamlined Settings — WhatsApp Config, Sheets/Drive Sync, Failover & Staff

import { apiRequest, getConsentConfig, isStaticGithubHost, isWorkerHost } from './api.js';
import { AppState } from './state.js';
import { customAlert, escapeHtml, icon, openCustomModal, showToast } from './ui.js';

export async function renderSettingsView(container) {
  container.innerHTML = `<div class="p-10 text-center text-xs text-slate-400">Loading...</div>`;
  const res = await apiRequest('/api/admin/settings');
  if (!res.ok) {
    container.innerHTML = `<div class="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 text-xs">${escapeHtml(res.error || 'Could not load settings')}</div>`;
    return;
  }

  const { settings, outbox, users, webhookUrl, proxyHealth } = res;
  const cfg = getConsentConfig();
  const isAdmin = AppState.user?.role === 'admin';
  const hostLabel = isStaticGithubHost()
    ? 'GitHub Pages'
    : isWorkerHost()
      ? `Edge Proxy → ${proxyHealth?.mode === 'failover' ? 'GitHub Pages' : 'AI Studio'}`
      : 'AI Studio';

  container.innerHTML = `
    <div class="mb-4 flex items-center justify-between">
      <h1 class="text-lg sm:text-xl font-extrabold tracking-tight">Settings</h1>
      <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${settings.wa_configured ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}">
        ${settings.wa_configured ? '● WhatsApp Ready' : '○ WhatsApp Pending'}
      </span>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- Left: School + WhatsApp + Staff -->
      <div class="lg:col-span-7 space-y-4">
        <div class="p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 space-y-3 text-xs">
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-black border border-slate-200/80 dark:border-neutral-800">
            <div class="min-w-0">
              <div class="text-[10px] font-bold uppercase text-slate-400">Webhook URL</div>
              <code class="font-mono text-[11px] break-all">${escapeHtml(webhookUrl || '')}</code>
            </div>
            <button id="btn-copy-webhook" type="button" title="Copy webhook URL" aria-label="Copy webhook URL"
              class="p-2 rounded-lg bg-slate-200/80 dark:bg-neutral-900 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 shrink-0">
              ${icon('copy', 'w-4 h-4')}
            </button>
          </div>

          <form id="settings-form" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div class="sm:col-span-2">
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">School Name</label>
              <input name="school_name" type="text" value="${escapeHtml(settings.school_name)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">School WhatsApp</label>
              <input name="wa_display_phone" type="tel" value="${escapeHtml(settings.wa_display_phone)}" placeholder="+6581234567" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Country Code</label>
              <input name="default_country_code" type="text" value="${escapeHtml(settings.default_country_code)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Doc Template</label>
              <input name="wa_template_invite_doc" type="text" value="${escapeHtml(settings.wa_template_invite_doc)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Text Template</label>
              <input name="wa_template_invite_text" type="text" value="${escapeHtml(settings.wa_template_invite_text)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Reminder Template</label>
              <input name="wa_template_reminder" type="text" value="${escapeHtml(settings.wa_template_reminder)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Language</label>
              <input name="wa_template_lang" type="text" value="${escapeHtml(settings.wa_template_lang)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Google OAuth Client ID</label>
              <input name="google_client_id" type="text" value="${escapeHtml(settings.google_client_id)}" placeholder="Optional GIS Client ID" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
            </div>
            ${isAdmin ? `
              <div class="sm:col-span-2 flex justify-end pt-1">
                <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5">
                  ${icon('save', 'w-3.5 h-3.5')} Save
                </button>
              </div>
            ` : ''}
          </form>

          ${isAdmin ? `
            <div class="pt-2.5 border-t border-slate-100 dark:border-neutral-800 flex gap-2">
              <input id="test-wa-phone" type="tel" placeholder="Test caregiver phone (+65...)" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono" />
              <button id="btn-test-wa" type="button" title="Send WhatsApp test" class="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 shrink-0">
                ${icon('send', 'w-3.5 h-3.5')} Test
              </button>
            </div>
          ` : ''}
        </div>

        ${isAdmin ? `
          <div class="p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 space-y-2.5 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Staff</span>
              <button id="btn-add-user" type="button" title="Add Staff" class="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold inline-flex items-center gap-1">
                ${icon('userPlus', 'w-3.5 h-3.5')} Add
              </button>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-neutral-800">
              ${(users || []).map((u) => `
                <div class="py-2 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-bold truncate">${escapeHtml(u.name)} <span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-900 text-[10px] uppercase">${escapeHtml(u.role)}</span></div>
                    <div class="text-[11px] text-slate-400 truncate">${escapeHtml(u.email)}</div>
                  </div>
                  <span class="w-2 h-2 rounded-full ${u.active ? 'bg-emerald-500' : 'bg-slate-400'} shrink-0" title="${u.active ? 'Active' : 'Disabled'}"></span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Right: Sheets/Drive Sync + Hosting -->
      <div class="lg:col-span-5 space-y-4">
        <div class="p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Sheets &amp; Drive Sync</span>
            ${settings.gas_spreadsheet_url ? `
              <a href="${escapeHtml(settings.gas_spreadsheet_url)}" target="_blank" rel="noopener" title="Open Master Google Sheet"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold hover:underline">
                Sheet ${icon('ext', 'w-3 h-3')}
              </a>
            ` : ''}
          </div>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-900/80">
              <div class="text-lg font-extrabold text-amber-600">${outbox.pending || 0}</div>
              <div class="text-[10px] font-bold uppercase text-slate-400">Pending</div>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-900/80">
              <div class="text-lg font-extrabold text-emerald-600">${outbox.synced || 0}</div>
              <div class="text-[10px] font-bold uppercase text-slate-400">Synced</div>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-900/80">
              <div class="text-lg font-extrabold text-rose-600">${outbox.dead_letter || 0}</div>
              <div class="text-[10px] font-bold uppercase text-slate-400">Failed</div>
            </div>
          </div>
          <div class="flex gap-2">
            ${isAdmin ? `<button id="btn-init-gas" type="button" class="flex-1 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 font-bold hover:bg-slate-50 dark:hover:bg-neutral-800">Init Drive</button>` : ''}
            <button id="btn-sync-now" type="button" class="flex-1 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 inline-flex items-center justify-center gap-1.5">
              ${icon('sync', 'w-3.5 h-3.5')} Sync Now
            </button>
          </div>
        </div>

        <div class="p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 space-y-2 text-xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Hosting</span>
            <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-900 font-bold text-[10px]">${escapeHtml(hostLabel)}</span>
          </div>
          <div class="space-y-1 text-[11px] font-mono text-slate-500">
            <div class="truncate" title="${escapeHtml(cfg.PRIMARY_URL || '')}">1° ${escapeHtml(cfg.PRIMARY_URL || '—')}</div>
            <div class="truncate" title="${escapeHtml(cfg.SECONDARY_URL || '')}">2° ${escapeHtml(cfg.SECONDARY_URL || '—')}</div>
          </div>
          ${cfg.APP_ENV === 'Dev' ? `
            <a href="${escapeHtml(window.location.pathname)}?simulate_failover=1#/settings"
              class="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-bold">
              ${icon('bolt', 'w-3.5 h-3.5')} Test Failover
            </a>
          ` : ''}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-copy-webhook')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(webhookUrl); showToast('Webhook copied.', 'success'); }
    catch { await customAlert('Webhook URL', webhookUrl); }
  });

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await apiRequest('/api/admin/settings', { method: 'POST', body: Object.fromEntries(new FormData(e.target).entries()) });
    if (r.ok) { showToast('Saved.', 'success'); renderSettingsView(container); }
    else showToast(r.error || 'Save failed', 'error');
  });

  document.getElementById('btn-init-gas')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-init-gas');
    btn.disabled = true; btn.textContent = 'Init...';
    const r = await apiRequest('/api/admin/init-gas', { method: 'POST' });
    btn.disabled = false; btn.textContent = 'Init Drive';
    if (r.ok) { showToast('Drive & Sheet ready.', 'success'); renderSettingsView(container); }
    else await customAlert('Init Error', r.error || 'Failed', 'error');
  });

  document.getElementById('btn-sync-now')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-sync-now');
    btn.disabled = true;
    const r = await apiRequest('/api/admin/sync-now', { method: 'POST' });
    btn.disabled = false;
    if (r.ok && r.syncResult?.ok !== false) { showToast(`Synced ${r.syncResult?.flushed || 0} row(s).`, 'success'); renderSettingsView(container); }
    else await customAlert('Sync Error', r.syncResult?.error || r.error || 'Failed', 'error');
  });

  document.getElementById('btn-test-wa')?.addEventListener('click', async () => {
    const phone = document.getElementById('test-wa-phone')?.value?.trim() || '';
    if (!phone) { showToast('Enter a phone number.', 'warning'); return; }
    const r = await apiRequest('/api/admin/test-whatsapp', { method: 'POST', body: { phone } });
    if (r.ok) showToast(`Sent! (${r.wamid})`, 'success', 4500);
    else await customAlert('WhatsApp Test Failed', r.errorMessage || r.error || 'Check Meta credentials', 'error');
  });

  document.getElementById('btn-add-user')?.addEventListener('click', () => {
    openCustomModal({
      title: 'Add Staff',
      bodyHtml: `
        <div class="space-y-2.5 text-xs">
          <input id="u-name" type="text" placeholder="Full name *" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
          <input id="u-email" type="email" placeholder="School email *" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
          <div class="grid grid-cols-2 gap-2">
            <select id="u-role" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black"><option value="teacher">Teacher</option><option value="admin">Admin</option></select>
            <input id="u-dept" type="text" placeholder="Class / Dept" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
          </div>
          <input id="u-pass" type="password" placeholder="Password (optional for GIS)" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 text-xs font-semibold">Cancel</button>
        <button type="button" id="save-u-btn" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Save</button>
      `,
      onMount: (overlay, close) => {
        overlay.querySelector('#save-u-btn')?.addEventListener('click', async () => {
          const r = await apiRequest('/api/admin/users', {
            method: 'POST',
            body: {
              name: overlay.querySelector('#u-name').value.trim(),
              email: overlay.querySelector('#u-email').value.trim(),
              role: overlay.querySelector('#u-role').value,
              department: overlay.querySelector('#u-dept').value.trim(),
              password: overlay.querySelector('#u-pass').value
            }
          });
          if (r.ok) { close(); showToast('Staff saved.', 'success'); renderSettingsView(container); }
          else showToast(r.error || 'Save failed', 'error');
        });
      }
    });
  });
}
