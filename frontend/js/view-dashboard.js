// Teacher & Admin Consent Dashboard + Form Response Analytics

import { apiRequest, getExportCsvUrl, getStoredToken } from './api.js';
import { AppState } from './state.js';
import { customAlert, customConfirm, escapeHtml, formatDateTime, openCustomModal, showToast, statusBadge } from './ui.js';
import { LiveSync } from './live-sync.js';

export async function renderDashboardList(container) {
  container.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight">Consent Forms Dashboard</h1>
        <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Real-time caregiver response tracking across all WhatsApp consent campaigns.</p>
      </div>
      <div class="flex items-center gap-2">
        <a href="#/directory" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors">
          Manage Directory
        </a>
        <a href="#/forms/new" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors inline-flex items-center gap-1.5">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15"/></svg>
          Create Consent Form
        </a>
      </div>
    </div>

    <div id="dash-kpis" class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6"></div>
    <div id="dash-forms-list" class="space-y-3">
      <div class="p-8 text-center text-sm text-slate-400">Loading consent forms...</div>
    </div>
  `;

  const res = await apiRequest('/api/forms');
  if (!res.ok) {
    document.getElementById('dash-forms-list').innerHTML =
      `<div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-medium">${escapeHtml(res.error || 'Could not load forms')}</div>`;
    return;
  }

  AppState.forms = res.forms || [];
  const totals = AppState.forms.reduce((acc, f) => {
    const s = f.stats || {};
    acc.forms += 1;
    acc.dispatched += Number(s.total || 0);
    acc.completed += Number(s.completed || 0);
    acc.alerts += Number(s.alerts || 0);
    return acc;
  }, { forms: 0, dispatched: 0, completed: 0, alerts: 0 });

  const rate = totals.dispatched ? Math.round((totals.completed / totals.dispatched) * 100) : 0;

  document.getElementById('dash-kpis').innerHTML = `
    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Forms</div>
      <div class="mt-1 text-2xl font-extrabold">${totals.forms}</div>
    </div>
    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Caregiver Sessions</div>
      <div class="mt-1 text-2xl font-extrabold">${totals.dispatched}</div>
    </div>
    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Completion Rate</div>
      <div class="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">${rate}%</div>
    </div>
    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div class="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Alert Flags</div>
      <div class="mt-1 text-2xl font-extrabold text-amber-600 dark:text-amber-400">${totals.alerts}</div>
    </div>
  `;

  const listEl = document.getElementById('dash-forms-list');
  if (AppState.forms.length === 0) {
    listEl.innerHTML = `
      <div class="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m3.75 9v6m3-3H9m1.5-12H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/></svg>
        </div>
        <h2 class="text-base font-bold">No consent forms yet</h2>
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">Add students &amp; caregivers in Directory, then create your first multi-question WhatsApp consent form with reference attachments.</p>
        <div class="mt-4 flex justify-center gap-2">
          <a href="#/directory" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold">1. Add Students</a>
          <a href="#/forms/new" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">2. Create First Form</a>
        </div>
      </div>
    `;
    return;
  }

  listEl.innerHTML = AppState.forms.map((f) => {
    const s = f.stats || {};
    const total = Number(s.total || 0);
    const done = Number(s.completed || 0) + Number(s.declined || 0);
    const pct = total ? Math.round((done / total) * 100) : 0;
    return `
      <div class="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-400/60 transition-colors shadow-xs">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <a href="#/forms/${encodeURIComponent(f.id)}" class="text-base font-extrabold hover:text-emerald-600 dark:hover:text-emerald-400 truncate">${escapeHtml(f.title)}</a>
              ${statusBadge(f.status)}
              <span class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${escapeHtml(f.short_code)}</span>
              ${f.drive_file_name ? `<span class="text-[11px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 px-2 py-0.5 rounded-md">📎 ${escapeHtml(f.drive_file_name)}</span>` : ''}
              ${Number(s.alerts || 0) > 0 ? `<span class="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 rounded-md">⚠ ${s.alerts} Alerts</span>` : ''}
            </div>
            <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
              ${escapeHtml(f.sender_label)} • ${(f.questions || []).length} questions • Updated ${formatDateTime(f.updated_at)}
            </p>
            <div class="mt-3 flex items-center gap-3">
              <div class="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden max-w-md">
                <div class="h-full rounded-full bg-emerald-500 transition-all" style="width:${pct}%"></div>
              </div>
              <span class="text-xs font-bold text-slate-600 dark:text-slate-300">${done}/${total} responded (${pct}%)</span>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" data-quick-send="${escapeHtml(f.id)}" class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors">
              1-Click Send
            </button>
            <a href="#/forms/${encodeURIComponent(f.id)}" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition-colors">
              Analytics →
            </a>
          </div>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-quick-send]').forEach((btn) => {
    btn.addEventListener('click', () => openSendFormModal(btn.getAttribute('data-quick-send'), () => renderDashboardList(container)));
  });
}

export async function openSendFormModal(formId, onDone) {
  const dir = await apiRequest('/api/directory');
  if (!dir.ok) {
    showToast(dir.error || 'Could not load directory', 'error');
    return;
  }
  const students = dir.students || [];
  const groups = dir.groups || [];
  const classes = [...new Set(students.map((s) => s.class_name))].sort();

  openCustomModal({
    id: 'sendFormModal',
    title: '1-Click WhatsApp Dispatch',
    maxWidth: 'max-w-lg',
    bodyHtml: `
      <div class="space-y-4">
        <p class="text-xs text-slate-500 dark:text-slate-400">Select target classes, CCA/custom groups, or all active students. Each caregiver receives the form via the school's official WhatsApp number and answers one question at a time.</p>

        <label class="flex items-center gap-2.5 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 cursor-pointer">
          <input type="checkbox" id="send-all-students" class="rounded text-emerald-600 focus:ring-emerald-500" />
          <span class="text-xs font-bold">All Active Students (${students.length} students)</span>
        </label>

        ${classes.length ? `
          <div>
            <div class="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Classes</div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-36 overflow-y-auto">
              ${classes.map((c) => {
                const cnt = students.filter((s) => s.class_name === c).length;
                return `
                  <label class="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <input type="checkbox" name="send-class" value="${escapeHtml(c)}" class="rounded text-emerald-600" />
                    <span class="truncate">${escapeHtml(c)} (${cnt})</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${groups.length ? `
          <div>
            <div class="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">Custom / CCA Groups</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-32 overflow-y-auto">
              ${groups.map((g) => `
                <label class="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input type="checkbox" name="send-group" value="${escapeHtml(g.id)}" class="rounded text-emerald-600" />
                  <span class="truncate">${escapeHtml(g.name)}</span>
                </label>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${students.length === 0 ? `<div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-semibold">No active students in Directory yet. Add students first.</div>` : ''}
      </div>
    `,
    footerHtml: `
      <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Cancel</button>
      <button type="button" id="confirm-send-btn" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Dispatch via WhatsApp</button>
    `,
    onMount: (overlay, close) => {
      overlay.querySelector('#confirm-send-btn')?.addEventListener('click', async () => {
        const allStudents = Boolean(overlay.querySelector('#send-all-students')?.checked);
        const classNames = [...overlay.querySelectorAll('input[name="send-class"]:checked')].map((i) => i.value);
        const groupIds = [...overlay.querySelectorAll('input[name="send-group"]:checked')].map((i) => i.value);
        if (!allStudents && classNames.length === 0 && groupIds.length === 0) {
          showToast('Select at least one class, group, or All Students.', 'warning');
          return;
        }
        const btn = overlay.querySelector('#confirm-send-btn');
        btn.disabled = true;
        btn.textContent = 'Queuing & Sending...';
        const res = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/send`, {
          method: 'POST',
          body: { all_students: allStudents, class_names: classNames, group_ids: groupIds }
        });
        close();
        if (res.ok) {
          LiveSync.emit('forms', { formId });
          const note = res.waConfigured
            ? `Queued ${res.queuedSessions} caregiver sessions (${res.queuedMessages} WhatsApp messages dispatching now).`
            : `Created ${res.queuedSessions} caregiver sessions (WhatsApp credentials pending in Settings — fallback web links are active immediately).`;
          showToast(note, 'success', 5000);
          if (typeof onDone === 'function') onDone();
        } else {
          await customAlert('Dispatch Error', res.error || 'Failed to send form', 'error');
        }
      });
    }
  });
}

export async function renderFormAnalytics(container, formId) {
  container.innerHTML = `<div class="p-10 text-center text-sm text-slate-400">Loading form analytics...</div>`;
  const res = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/dashboard`);
  if (!res.ok) {
    container.innerHTML = `<div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm">${escapeHtml(res.error || 'Could not load form')}</div>`;
    return;
  }

  const { form, funnel, questionStats, sessions, chainTipHash, caregiverStartLink } = res;
  let statusFilter = 'all';
  let searchQuery = '';

  container.innerHTML = `
    <div class="mb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div>
        <a href="#/dashboard" class="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline">← Back to Dashboard</a>
        <div class="mt-1 flex flex-wrap items-center gap-2">
          <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight">${escapeHtml(form.title)}</h1>
          ${statusBadge(form.status)}
          <span class="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800">${escapeHtml(form.short_code)}</span>
        </div>
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
          ${escapeHtml(form.sender_label)} • Dual-Caregiver: <strong>${escapeHtml(form.dual_caregiver_mode)}</strong>
          ${form.drive_file_url ? ` • <a href="${escapeHtml(form.drive_file_url)}" target="_blank" rel="noopener" class="text-teal-600 dark:text-teal-400 underline font-semibold">📎 ${escapeHtml(form.drive_file_name)}</a>` : ''}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button id="btn-send-more" type="button" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">1-Click Send</button>
        <button id="btn-remind-non" type="button" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold">Remind Non-Responders</button>
        <button id="btn-export-csv" type="button" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold">CSV</button>
        <button id="btn-export-pdf" type="button" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold">Audit PDF (Drive)</button>
      </div>
    </div>

    ${caregiverStartLink ? `
      <div class="mb-5 p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div class="min-w-0">
          <span class="font-bold text-emerald-800 dark:text-emerald-300">Zero-Cost Caregiver-Initiated WhatsApp Link:</span>
          <code class="ml-1.5 text-[11px] break-all text-slate-700 dark:text-slate-300">${escapeHtml(caregiverStartLink)}</code>
        </div>
        <button id="btn-copy-wa-link" type="button" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold shrink-0">Copy Link</button>
      </div>
    ` : ''}

    <!-- Funnel Cards -->
    <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 mb-6">
      ${[
        ['Total', funnel.total, 'text-slate-900 dark:text-white'],
        ['Sent / Deliv.', funnel.queued + funnel.sent + funnel.delivered + funnel.read, 'text-amber-600 dark:text-amber-400'],
        ['In Progress', funnel.in_progress, 'text-sky-600 dark:text-sky-400'],
        ['Consented', funnel.completed, 'text-emerald-600 dark:text-emerald-400'],
        ['Declined', funnel.declined, 'text-rose-600 dark:text-rose-400'],
        ['Failed', funnel.failed, 'text-rose-600 dark:text-rose-400'],
        ['Alerts', funnel.alerts, 'text-amber-600 dark:text-amber-400']
      ].map(([lbl, val, cls]) => `
        <div class="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${lbl}</div>
          <div class="mt-0.5 text-xl font-extrabold ${cls}">${val}</div>
        </div>
      `).join('')}
    </div>

    <!-- Per-Question Breakdown -->
    ${questionStats.length ? `
      <div class="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        ${questionStats.map((qs, i) => {
          const entries = Object.entries(qs.counts || {});
          return `
            <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-xs font-extrabold text-slate-800 dark:text-slate-100">Q${i + 1}. ${escapeHtml(qs.shortLabel)}</h3>
                <span class="text-[11px] font-semibold text-slate-400">${qs.totalAnswered} answered</span>
              </div>
              <div class="mt-3 space-y-2">
                ${entries.length ? entries.map(([opt, cnt]) => {
                  const pct = qs.totalAnswered ? Math.round((cnt / qs.totalAnswered) * 100) : 0;
                  return `
                    <div>
                      <div class="flex justify-between text-xs font-semibold mb-1">
                        <span class="truncate">${escapeHtml(opt)}</span>
                        <span>${cnt} (${pct}%)</span>
                      </div>
                      <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div class="h-full bg-emerald-500 rounded-full" style="width:${pct}%"></div>
                      </div>
                    </div>
                  `;
                }).join('') : qs.totalAnswered === 0
                  ? `<p class="text-xs text-slate-400 italic">No responses recorded yet.</p>`
                  : `<p class="text-xs text-slate-400 italic">Open-ended / media responses (${qs.totalAnswered} recorded — view in table below).</p>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : ''}

    <!-- Student Matrix -->
    <div class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div class="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5 text-xs font-bold" id="status-filter-pills">
          ${['all', 'completed', 'declined', 'in_progress', 'failed', 'alerts'].map((st) => `
            <button type="button" data-filter="${st}" class="px-2.5 py-1 rounded-lg capitalize ${st === 'all' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${st.replace('_', ' ')}</button>
          `).join('')}
        </div>
        <input id="session-search" type="search" placeholder="Search student, class, phone..."
          class="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500 dark:text-slate-400">
            <tr>
              <th class="px-4 py-3 font-bold">Student</th>
              <th class="px-4 py-3 font-bold">Caregiver</th>
              <th class="px-4 py-3 font-bold">Status</th>
              <th class="px-4 py-3 font-bold">Alerts / Notes</th>
              <th class="px-4 py-3 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody id="sessions-tbody" class="divide-y divide-slate-100 dark:divide-slate-800"></tbody>
        </table>
      </div>
    </div>

    ${chainTipHash ? `
      <div class="mt-4 text-[11px] text-slate-400 font-mono truncate">
        Immutable Audit Chain Tip: ${escapeHtml(chainTipHash)}
      </div>
    ` : ''}
  `;

  function renderRows() {
    const tbody = document.getElementById('sessions-tbody');
    const filtered = sessions.filter((s) => {
      if (statusFilter === 'alerts' && !s.has_alert_flag) return false;
      else if (statusFilter !== 'all' && statusFilter !== 'alerts' && s.status !== statusFilter) return false;
      if (searchQuery) {
        const hay = `${s.student_name} ${s.class_name} ${s.caregiver_name} ${s.caregiver_phone}`.toLowerCase();
        if (!hay.includes(searchQuery)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-slate-400">No matching caregiver sessions.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((s) => {
      const fallbackUrl = `${window.location.origin}${window.location.pathname}#/respond/${encodeURIComponent(s.fallback_token)}`;
      return `
        <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
          <td class="px-4 py-3">
            <div class="font-bold text-slate-900 dark:text-white">${escapeHtml(s.student_name)}</div>
            <div class="text-[11px] text-slate-500">${escapeHtml(s.class_name)}</div>
          </td>
          <td class="px-4 py-3">
            <div class="font-semibold">${escapeHtml(s.caregiver_name)}</div>
            <div class="text-[11px] font-mono text-slate-500">${escapeHtml(s.caregiver_phone)}</div>
          </td>
          <td class="px-4 py-3">
            ${statusBadge(s.status)}
            ${s.status === 'failed' && s.error_message ? `<div class="mt-1 text-[10px] text-rose-500 max-w-[180px] truncate" title="${escapeHtml(s.error_message)}">${escapeHtml(s.error_message)}</div>` : ''}
          </td>
          <td class="px-4 py-3">
            ${s.has_alert_flag ? `<span class="inline-block px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-bold text-[11px]">⚠ ${escapeHtml(s.alert_summary)}</span>` : '<span class="text-slate-400">—</span>'}
          </td>
          <td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
            <button type="button" data-view-sess="${escapeHtml(s.id)}" class="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">Details</button>
            <button type="button" data-copy-fb="${escapeHtml(fallbackUrl)}" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50">Web Link</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-copy-fb]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(b.getAttribute('data-copy-fb'));
          showToast('Fallback web consent link copied!', 'success');
        } catch {
          await customAlert('Fallback Web Link', b.getAttribute('data-copy-fb'));
        }
      });
    });

    tbody.querySelectorAll('[data-view-sess]').forEach((b) => {
      b.addEventListener('click', () => {
        const sess = sessions.find((x) => x.id === b.getAttribute('data-view-sess'));
        if (!sess) return;
        const ansRows = (form.questions || []).map((q, i) => {
          const a = sess.answers?.[q.id];
          const val = typeof a === 'object' ? (a.label || a.value || '') : (a ?? '—');
          return `<div class="py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
            <div class="text-[11px] font-bold text-slate-400">Q${i + 1}: ${escapeHtml(q.prompt)}</div>
            <div class="mt-0.5 text-sm font-semibold">${escapeHtml(val)}</div>
            ${a?.driveFileUrl ? `<a href="${escapeHtml(a.driveFileUrl)}" target="_blank" class="text-xs text-emerald-600 underline">View Uploaded File</a>` : ''}
          </div>`;
        }).join('');
        openCustomModal({
          title: `${sess.student_name} — Response Audit`,
          bodyHtml: `
            <div class="space-y-3 text-xs">
              <div class="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <div><span class="text-slate-400">Caregiver:</span> <strong>${escapeHtml(sess.caregiver_name)}</strong></div>
                <div><span class="text-slate-400">Phone:</span> <strong class="font-mono">${escapeHtml(sess.caregiver_phone)}</strong></div>
                <div><span class="text-slate-400">Status:</span> ${statusBadge(sess.status)}</div>
                <div><span class="text-slate-400">Confirmed:</span> <strong>${formatDateTime(sess.confirmed_at)}</strong></div>
                <div class="col-span-2 truncate"><span class="text-slate-400">WAMID:</span> <code class="font-mono">${escapeHtml(sess.last_wamid || '—')}</code></div>
              </div>
              <div>${ansRows || '<p class="text-slate-400">No answers recorded yet.</p>'}</div>
            </div>
          `
        });
      });
    });
  }

  renderRows();

  document.getElementById('status-filter-pills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    statusFilter = btn.getAttribute('data-filter');
    document.querySelectorAll('#status-filter-pills button').forEach((b) => {
      b.className = b === btn
        ? 'px-2.5 py-1 rounded-lg capitalize bg-emerald-600 text-white'
        : 'px-2.5 py-1 rounded-lg capitalize bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
    });
    renderRows();
  });

  document.getElementById('session-search')?.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderRows();
  });

  document.getElementById('btn-send-more')?.addEventListener('click', () => openSendFormModal(formId, () => renderFormAnalytics(container, formId)));

  document.getElementById('btn-remind-non')?.addEventListener('click', async () => {
    const ok = await customConfirm('Send Non-Responder Reminders', 'Send a WhatsApp reminder to all caregivers who have not completed this form yet (respecting 30-min cooldown)?', 'Send Reminders');
    if (!ok) return;
    const r = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/remind`, { method: 'POST' });
    if (r.ok) showToast(`Queued ${r.remindedCount} reminders.`, 'success');
    else showToast(r.error || 'Reminder failed', 'error');
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', async () => {
    const url = getExportCsvUrl(formId);
    const token = getStoredToken();
    const resp = await fetch(url, { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!resp.ok) { showToast('CSV export failed', 'error'); return; }
    const blob = await resp.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `consent_${form.short_code}.csv`;
    a.click();
    showToast('CSV downloaded.', 'success');
  });

  document.getElementById('btn-export-pdf')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-export-pdf');
    btn.disabled = true;
    btn.textContent = 'Generating PDF...';
    const r = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/export-pdf`, { method: 'POST' });
    btn.disabled = false;
    btn.textContent = 'Audit PDF (Drive)';
    if (r.ok && r.fileUrl) {
      await customAlert('Audit PDF Saved to Google Drive', `File: ${r.fileName}\nSHA-256: ${r.pdfSha256}\n\nOpen Drive link:\n${r.fileUrl}`, 'success');
    } else {
      await customAlert('PDF Export Failed', r.error || 'Ensure GAS workspace is initialized in Settings.', 'error');
    }
  });

  document.getElementById('btn-copy-wa-link')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(caregiverStartLink);
      showToast('WhatsApp Start Link copied!', 'success');
    } catch {
      await customAlert('WhatsApp Start Link', caregiverStartLink);
    }
  });
}
