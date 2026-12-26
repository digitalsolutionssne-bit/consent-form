// School Admin Settings — WhatsApp Cloud API Status, GAS/Drive Sync, Failover Monitor, Staff RBAC

import { apiRequest, getConsentConfig, isStaticGithubHost, isWorkerHost } from './api.js';
import { AppState } from './state.js';
import { customAlert, escapeHtml, openCustomModal, showToast } from './ui.js';

export async function renderSettingsView(container) {
  container.innerHTML = `<div class="p-10 text-center text-sm text-slate-400">Loading settings...</div>`;
  const res = await apiRequest('/api/admin/settings');
  if (!res.ok) {
    container.innerHTML = `<div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 text-sm">${escapeHtml(res.error || 'Could not load settings')}</div>`;
    return;
  }

  const { settings, outbox, users, webhookUrl, proxyHealth } = res;
  const cfg = getConsentConfig();
  const isAdmin = AppState.user?.role === 'admin';
  const hostMode = isStaticGithubHost()
    ? 'GitHub Pages (Failover Static Host)'
    : isWorkerHost()
      ? `Cloudflare Worker Reverse Proxy (active backend: ${proxyHealth?.mode || 'primary'})`
      : 'Google AI Studio (Primary Express + WebSocket)';

  container.innerHTML = `
    <div class="mb-5">
      <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight">Platform Settings &amp; Infrastructure</h1>
      <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Single school WhatsApp sender config, Google Sheets/Drive async mirror, failover health, and staff RBAC.</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <!-- Left Column -->
      <div class="lg:col-span-7 space-y-5">
        <!-- School & WhatsApp Templates -->
        <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-extrabold">School &amp; WhatsApp Cloud API Config</h2>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${settings.wa_configured ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'}">
              ${settings.wa_configured ? '● WhatsApp API Connected' : '○ WhatsApp Secrets Pending'}
            </span>
          </div>

          <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <div class="text-[11px] font-bold text-slate-400 uppercase">Meta Webhook Callback URL</div>
            <div class="mt-1 flex items-center justify-between gap-2">
              <code class="font-mono text-[11px] break-all">${escapeHtml(webhookUrl || '')}</code>
              <button id="btn-copy-webhook" type="button" class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold shrink-0">Copy</button>
            </div>
          </div>

          <form id="settings-form" class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="sm:col-span-2">
              <label class="block font-bold mb-1">School Name</label>
              <input name="school_name" type="text" value="${escapeHtml(settings.school_name)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label class="block font-bold mb-1">School Official WhatsApp Number (E.164)</label>
              <input name="wa_display_phone" type="tel" value="${escapeHtml(settings.wa_display_phone)}" placeholder="+6581234567" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label class="block font-bold mb-1">Default Country Code</label>
              <input name="default_country_code" type="text" value="${escapeHtml(settings.default_country_code)}" placeholder="65" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label class="block font-bold mb-1">Template: Invite (with Document)</label>
              <input name="wa_template_invite_doc" type="text" value="${escapeHtml(settings.wa_template_invite_doc)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label class="block font-bold mb-1">Template: Invite (Text Only)</label>
              <input name="wa_template_invite_text" type="text" value="${escapeHtml(settings.wa_template_invite_text)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label class="block font-bold mb-1">Template: Reminder</label>
              <input name="wa_template_reminder" type="text" value="${escapeHtml(settings.wa_template_reminder)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label class="block font-bold mb-1">Template Language Code</label>
              <input name="wa_template_lang" type="text" value="${escapeHtml(settings.wa_template_lang)}" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div class="sm:col-span-2">
              <label class="block font-bold mb-1">Google OAuth Client ID (Optional GIS Sign-In)</label>
              <input name="google_client_id" type="text" value="${escapeHtml(settings.google_client_id)}" placeholder="xxxx.apps.googleusercontent.com" ${isAdmin ? '' : 'disabled'}
                class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            ${isAdmin ? `
              <div class="sm:col-span-2 flex justify-end pt-1">
                <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Save Settings</button>
              </div>
            ` : ''}
          </form>

          ${isAdmin ? `
            <div class="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2 text-xs">
              <input id="test-wa-phone" type="tel" placeholder="Caregiver test phone (+65...)" class="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              <button id="btn-test-wa" type="button" class="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white font-bold shrink-0">Send WhatsApp Test</button>
            </div>
          ` : ''}
        </div>

        <!-- Staff RBAC Users (Admin Only) -->
        ${isAdmin ? `
          <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-extrabold">Teachers &amp; Admins (RBAC)</h2>
              <button id="btn-add-user" type="button" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">+ Add Staff</button>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              ${(users || []).map((u) => `
                <div class="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-bold">${escapeHtml(u.name)} <span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] uppercase">${escapeHtml(u.role)}</span></div>
                    <div class="text-slate-500">${escapeHtml(u.email)}${u.department ? ' • ' + escapeHtml(u.department) : ''}</div>
                  </div>
                  <span class="text-[11px] font-bold ${u.active ? 'text-emerald-600' : 'text-slate-400'}">${u.active ? 'Active' : 'Disabled'}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Right Column: GAS Sync & Failover Health -->
      <div class="lg:col-span-5 space-y-5">
        <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <h2 class="text-sm font-extrabold">Google Sheets &amp; Drive Async Mirror</h2>
          <p class="text-slate-500">Live WhatsApp traffic runs on Cloudflare D1; changes mirror asynchronously every ~60s to Google Sheets and immutable Drive JSONL logs.</p>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div class="text-[10px] font-bold uppercase text-slate-400">Pending</div>
              <div class="text-lg font-extrabold text-amber-600">${outbox.pending || 0}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div class="text-[10px] font-bold uppercase text-slate-400">Synced</div>
              <div class="text-lg font-extrabold text-emerald-600">${outbox.synced || 0}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div class="text-[10px] font-bold uppercase text-slate-400">Dead Letter</div>
              <div class="text-lg font-extrabold text-rose-600">${outbox.dead_letter || 0}</div>
            </div>
          </div>
          ${settings.gas_spreadsheet_url ? `
            <a href="${escapeHtml(settings.gas_spreadsheet_url)}" target="_blank" rel="noopener" class="block p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold text-center hover:underline">
              Open Master Google Sheet ↗
            </a>
          ` : ''}
          <div class="flex flex-wrap gap-2 pt-1">
            ${isAdmin ? `<button id="btn-init-gas" type="button" class="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold hover:bg-slate-50 dark:hover:bg-slate-800">Init Drive &amp; Sheet</button>` : ''}
            <button id="btn-sync-now" type="button" class="flex-1 px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700">Sync to Sheets Now</button>
          </div>
        </div>

        <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          <h2 class="text-sm font-extrabold">Hosting &amp; Transparent Failover</h2>
          <div class="space-y-1.5">
            <div><span class="text-slate-400">Environment:</span> <strong>${escapeHtml(cfg.APP_ENV || 'Dev')}</strong></div>
            <div><span class="text-slate-400">Active Host:</span> <strong>${escapeHtml(hostMode)}</strong></div>
            <div class="truncate"><span class="text-slate-400">Primary (AI Studio):</span> <code class="font-mono text-[11px]">${escapeHtml(cfg.PRIMARY_URL || '—')}</code></div>
            <div class="truncate"><span class="text-slate-400">Failover (GH Pages):</span> <code class="font-mono text-[11px]">${escapeHtml(cfg.SECONDARY_URL || '—')}</code></div>
            <div class="truncate"><span class="text-slate-400">Edge Worker:</span> <code class="font-mono text-[11px]">${escapeHtml(cfg.WORKER_URL || '—')}</code></div>
          </div>
          ${cfg.APP_ENV === 'Dev' ? `
            <a href="${escapeHtml(window.location.pathname)}?simulate_failover=1#/settings" class="inline-block mt-2 px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-bold">
              Test Dev Auto-Failover Simulation →
            </a>
          ` : ''}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-copy-webhook')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(webhookUrl); showToast('Webhook URL copied!', 'success'); }
    catch { await customAlert('Meta Webhook URL', webhookUrl); }
  });

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    const r = await apiRequest('/api/admin/settings', { method: 'POST', body });
    if (r.ok) { showToast('Settings saved.', 'success'); renderSettingsView(container); }
    else showToast(r.error || 'Save failed', 'error');
  });

  document.getElementById('btn-init-gas')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-init-gas');
    btn.disabled = true; btn.textContent = 'Initializing...';
    const r = await apiRequest('/api/admin/init-gas', { method: 'POST' });
    btn.disabled = false; btn.textContent = 'Init Drive & Sheet';
    if (r.ok) {
      showToast('Google Drive folders & Master Sheet ready!', 'success');
      renderSettingsView(container);
    } else {
      await customAlert('GAS Init Error', r.error || 'Check GAS_URL and WORKER_HMAC_SECRET', 'error');
    }
  });

  document.getElementById('btn-sync-now')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-sync-now');
    btn.disabled = true; btn.textContent = 'Syncing...';
    const r = await apiRequest('/api/admin/sync-now', { method: 'POST' });
    btn.disabled = false; btn.textContent = 'Sync to Sheets Now';
    if (r.ok && r.syncResult?.ok !== false) {
      showToast(`Synced ${r.syncResult?.flushed || 0} outbox records to Google Sheets.`, 'success');
      renderSettingsView(container);
    } else {
      await customAlert('Sync Error', r.syncResult?.error || r.error || 'Sync failed', 'error');
    }
  });

  document.getElementById('btn-test-wa')?.addEventListener('click', async () => {
    const phone = document.getElementById('test-wa-phone')?.value?.trim() || '';
    if (!phone) { showToast('Enter a test phone number first.', 'warning'); return; }
    const r = await apiRequest('/api/admin/test-whatsapp', { method: 'POST', body: { phone } });
    if (r.ok) showToast(`WhatsApp test sent! WAMID: ${r.wamid}`, 'success', 5000);
    else await customAlert('WhatsApp Test Failed', r.errorMessage || r.error || 'Check Meta Cloud API credentials', 'error');
  });

  document.getElementById('btn-add-user')?.addEventListener('click', () => {
    openCustomModal({
      title: 'Add Staff Account',
      bodyHtml: `
        <div class="space-y-3 text-xs">
          <div><label class="block font-bold mb-1">Full Name *</label><input id="u-name" type="text" placeholder="Ms. Tan" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" /></div>
          <div><label class="block font-bold mb-1">Email *</label><input id="u-email" type="email" placeholder="tan@school.edu" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" /></div>
          <div class="grid grid-cols-2 gap-2">
            <div><label class="block font-bold mb-1">Role</label><select id="u-role" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"><option value="teacher">Teacher</option><option value="admin">School Admin</option></select></div>
            <div><label class="block font-bold mb-1">Department / Class</label><input id="u-dept" type="text" placeholder="Class 4B" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" /></div>
          </div>
          <div><label class="block font-bold mb-1">Password (optional if using Google Sign-In)</label><input id="u-pass" type="password" placeholder="Temporary password" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" /></div>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Cancel</button>
        <button type="button" id="save-u-btn" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Save Staff</button>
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
          if (r.ok) { close(); showToast('Staff user saved.', 'success'); renderSettingsView(container); }
          else showToast(r.error || 'Save failed', 'error');
        });
      }
    });
  });
}
