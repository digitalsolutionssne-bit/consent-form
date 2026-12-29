// Streamlined Icon-First Consent Dashboard & Form Analytics

import { apiRequest, getExportCsvUrl, getStoredToken } from './api.js';
import { AppState } from './state.js';
import { customAlert, customConfirm, escapeHtml, formatDateTime, icon, openCustomModal, showToast, statusBadge } from './ui.js';
import { LiveSync } from './live-sync.js';
import { deriveStudentLevel, mountTargetingWidget } from './targeting.js';
import {
  getAnswerText,
  loadDashboardLayout,
  normalizeStatusGroup,
  renderVisualizationStudio
} from './dashboard-viz.js';

function buildFormsListFingerprint(forms) {
  return (forms || []).map((f) => {
    const s = f.stats || {};
    return `${f.id}|${f.title}|${f.status}|${f.updated_at}|${(f.questions || []).length}|${s.total || 0}|${s.completed || 0}|${s.declined || 0}|${s.failed || 0}|${s.alerts || 0}`;
  }).join(';;');
}

function buildAnalyticsFingerprint(data) {
  const f = data?.form || {};
  const fn = data?.funnel || {};
  const sess = (data?.sessions || []).map((s) =>
    `${s.id}|${s.status}|${s.updated_at}|${s.confirmed_at}|${s.has_alert_flag}|${s.error_message || ''}|${JSON.stringify(s.answers || {})}`
  ).join(';');
  return `${f.updated_at || 0}|${f.title || ''}|${f.status || ''}|${(f.questions || []).length}|${JSON.stringify(fn)}|${data?.chainTipHash || ''}|${sess}`;
}

export async function renderDashboardList(container) {
  container.innerHTML = `
    <div class="flex items-center justify-between gap-2 mb-4">
      <h1 class="text-lg sm:text-xl font-extrabold tracking-tight">Forms</h1>
      <div class="flex items-center gap-1.5">
        <a href="#/directory" title="People & Groups" aria-label="People & Groups"
          class="p-2 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-slate-50 dark:hover:bg-neutral-800 text-slate-600 dark:text-neutral-300 transition-colors">
          ${icon('users', 'w-4 h-4')}
        </a>
        <a href="#/forms/new" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors inline-flex items-center gap-1.5">
          ${icon('plus', 'w-4 h-4')}
          <span>New</span>
        </a>
      </div>
    </div>

    <div id="dash-kpis" class="grid grid-cols-4 gap-2 sm:gap-3 mb-4"></div>
    <div id="dash-forms-list" class="space-y-2.5">
      <div class="p-8 text-center text-xs text-slate-400">Loading...</div>
    </div>
  `;

  let lastFp = '';
  let inFlight = false;

  function paintDashboardList(forms) {
    AppState.forms = forms || [];
    const totals = AppState.forms.reduce((acc, f) => {
      const s = f.stats || {};
      acc.forms += 1;
      acc.dispatched += Number(s.total || 0);
      acc.completed += Number(s.completed || 0);
      acc.alerts += Number(s.alerts || 0);
      return acc;
    }, { forms: 0, dispatched: 0, completed: 0, alerts: 0 });

    const rate = totals.dispatched ? Math.round((totals.completed / totals.dispatched) * 100) : 0;
    const kpisEl = document.getElementById('dash-kpis');
    if (kpisEl) {
      kpisEl.innerHTML = [
        { ic: 'pdf', val: totals.forms, lbl: 'Forms', tone: 'text-slate-800 dark:text-neutral-100' },
        { ic: 'send', val: totals.dispatched, lbl: 'Sent', tone: 'text-sky-600 dark:text-sky-400' },
        { ic: 'check', val: `${rate}%`, lbl: 'Done', tone: 'text-emerald-600 dark:text-emerald-400' },
        { ic: 'alert', val: totals.alerts, lbl: 'Alerts', tone: 'text-amber-600 dark:text-amber-400' }
      ].map((k) => `
        <div class="p-3 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 flex items-center gap-2.5">
          <div class="hidden sm:flex w-8 h-8 rounded-xl bg-slate-100 dark:bg-neutral-900 items-center justify-center ${k.tone}">${icon(k.ic, 'w-4 h-4')}</div>
          <div class="min-w-0">
            <div class="text-base sm:text-xl font-extrabold leading-none ${k.tone}">${k.val}</div>
            <div class="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">${k.lbl}</div>
          </div>
        </div>
      `).join('');
    }

    const listEl = document.getElementById('dash-forms-list');
    if (!listEl) return;
    if (AppState.forms.length === 0) {
      listEl.innerHTML = `
        <div class="p-8 rounded-2xl bg-white dark:bg-neutral-950 border border-dashed border-slate-300 dark:border-neutral-700 text-center space-y-3">
          <div class="w-11 h-11 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">${icon('pdf', 'w-6 h-6')}</div>
          <div class="text-sm font-bold">No consent forms yet</div>
          <div class="flex justify-center gap-2">
            <a href="#/directory" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 text-xs font-bold inline-flex items-center gap-1.5">${icon('users', 'w-3.5 h-3.5')} People</a>
            <a href="#/forms/new" class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5">${icon('plus', 'w-3.5 h-3.5')} New Form</a>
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
        <div class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 hover:border-emerald-400/70 transition-colors">
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <a href="#/forms/${encodeURIComponent(f.id)}" class="text-sm sm:text-base font-extrabold hover:text-emerald-600 dark:hover:text-emerald-400 truncate">${escapeHtml(f.title)}</a>
                ${statusBadge(f.status)}
                ${f.drive_file_name ? `<span title="${escapeHtml(f.drive_file_name)}" class="inline-flex items-center p-1 rounded-md bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400">${icon('clip', 'w-3.5 h-3.5')}</span>` : ''}
                ${Number(s.failed || 0) > 0 ? `<span title="${s.failed} failed delivery(s)" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">${icon('sync', 'w-3 h-3')} ${s.failed} failed</span>` : ''}
                ${Number(s.alerts || 0) > 0 ? `<span title="${s.alerts} alert flag(s)" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold">${icon('alert', 'w-3 h-3')} ${s.alerts}</span>` : ''}
              </div>
              <div class="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                <span class="truncate">${escapeHtml(f.sender_label)}</span>
                <span>·</span>
                <span>${(f.questions || []).length}Q</span>
                <span class="hidden sm:inline">·</span>
                <span class="hidden sm:inline font-mono">${escapeHtml(f.short_code)}</span>
              </div>
              <div class="mt-2.5 flex items-center gap-2.5">
                <div class="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-neutral-900 overflow-hidden max-w-sm">
                  <div class="h-full rounded-full bg-emerald-500 transition-all" style="width:${pct}%"></div>
                </div>
                <span class="text-[11px] font-bold text-slate-500 dark:text-neutral-400 whitespace-nowrap">${done}/${total} · ${pct}%</span>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${f.status !== 'draft' ? `
                <button type="button" data-quick-toggle-status="${escapeHtml(f.id)}" data-cur-status="${escapeHtml(f.status)}" data-form-title="${escapeHtml(f.title)}"
                  title="${f.status === 'closed' ? 'Reopen Form' : 'Close Form'}" aria-label="${f.status === 'closed' ? 'Reopen form' : 'Close form'}"
                  class="p-2.5 sm:px-2.5 sm:py-2 rounded-xl border ${f.status === 'closed' ? 'border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50' : 'border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600'} text-xs font-bold inline-flex items-center gap-1 transition-colors">
                  ${icon(f.status === 'closed' ? 'unlock' : 'lock', 'w-4 h-4')}
                </button>
              ` : ''}
              <a href="#/forms/${encodeURIComponent(f.id)}/edit" title="${f.status === 'draft' ? 'Edit Draft' : 'Edit Form'}" aria-label="Edit form"
                class="p-2.5 sm:px-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-neutral-200 text-xs font-bold inline-flex items-center gap-1 transition-colors">
                ${icon('edit', 'w-4 h-4')}
                <span class="hidden md:inline">Edit</span>
              </a>
              <button type="button" data-quick-send="${escapeHtml(f.id)}" ${f.status === 'closed' ? 'disabled' : ''} title="${f.status === 'closed' ? 'Reopen form to send' : '1-Click Send via WhatsApp'}" aria-label="Send form"
                class="p-2.5 sm:px-3 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
                ${icon('send', 'w-4 h-4')}
                <span class="hidden sm:inline">Send</span>
              </button>
              <a href="#/forms/${encodeURIComponent(f.id)}" title="Open Analytics" aria-label="Open Analytics"
                class="p-2.5 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-neutral-200 text-xs font-bold inline-flex items-center gap-1 transition-colors">
                ${icon('chart', 'w-4 h-4')}
                <span class="hidden sm:inline">View</span>
              </a>
            </div>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-quick-send]').forEach((btn) => {
      btn.addEventListener('click', () => openSendFormModal(btn.getAttribute('data-quick-send'), () => silentRefreshList({ force: true })));
    });

    listEl.querySelectorAll('[data-quick-toggle-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const fid = btn.getAttribute('data-quick-toggle-status');
        const cur = btn.getAttribute('data-cur-status');
        const fTitle = btn.getAttribute('data-form-title') || 'this form';
        const closing = cur !== 'closed';
        const ok = await customConfirm(
          closing ? 'Close Consent Form?' : 'Reopen Consent Form?',
          closing
            ? `Close "${fTitle}"? Caregivers will no longer be able to submit new entries or edit existing responses via WhatsApp or web link.`
            : `Reopen "${fTitle}" to accept new responses and edits again?`,
          closing ? 'Close Form' : 'Reopen Form',
          closing
        );
        if (!ok) return;
        const r = await apiRequest(`/api/forms/${encodeURIComponent(fid)}/status`, {
          method: 'POST',
          body: { status: closing ? 'closed' : 'active' }
        });
        if (r.ok) {
          LiveSync.emit('forms', { formId: fid });
          showToast(closing ? 'Form closed.' : 'Form reopened.', closing ? 'warning' : 'success');
          await silentRefreshList({ force: true });
        } else {
          showToast(r.error || 'Could not update form status', 'error');
        }
      });
    });
  }

  async function silentRefreshList({ force = false } = {}) {
    if (inFlight || AppState.activeView !== 'dashboard') return;
    inFlight = true;
    try {
      const next = await apiRequest('/api/forms');
      if (!next.ok || AppState.activeView !== 'dashboard') return;
      const fp = buildFormsListFingerprint(next.forms);
      if (!force && fp === lastFp) return;
      lastFp = fp;
      paintDashboardList(next.forms || []);
    } finally {
      inFlight = false;
    }
  }

  const res = await apiRequest('/api/forms');
  if (!res.ok) {
    document.getElementById('dash-forms-list').innerHTML =
      `<div class="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">${escapeHtml(res.error || 'Could not load forms')}</div>`;
    return;
  }

  lastFp = buildFormsListFingerprint(res.forms);
  paintDashboardList(res.forms || []);
  AppState.silentRefresh = silentRefreshList;
}

export function openShareWaLinkModal({ title, shortCode, caregiverStartLink, summaryNote = '' }) {
  if (!caregiverStartLink) {
    showToast('Configure WhatsApp display phone in Settings first.', 'warning');
    return;
  }
  const shareText = `Please complete the consent form "${title}" via WhatsApp by tapping this link and sending the pre-filled message:\n${caregiverStartLink}\n\n(Or message: START ${shortCode})`;

  openCustomModal({
    id: 'shareWaLinkModal',
    title: 'Share Free WhatsApp Link',
    maxWidth: 'max-w-lg',
    bodyHtml: `
      <div class="space-y-3 text-xs">
        ${summaryNote ? `
          <div class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
            ${icon('check', 'w-4 h-4 shrink-0')}
            <span>${escapeHtml(summaryNote)}</span>
          </div>
        ` : ''}
        <div class="text-slate-500 dark:text-neutral-400">
          Share this <strong>$0 free</strong> link via Parents Gateway, class chat, email, or QR code. When a caregiver taps it and sends <code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-900 font-mono font-bold text-emerald-600 dark:text-emerald-400">START ${escapeHtml(shortCode)}</code>, WhatsApp automatically delivers the reference file and questions one at a time.
        </div>
        <div>
          <div class="text-[10px] font-bold uppercase text-slate-400 mb-1">Direct WhatsApp Link</div>
          <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-black border border-slate-200 dark:border-neutral-800 font-mono text-[11px] break-all select-all">${escapeHtml(caregiverStartLink)}</div>
        </div>
        <div>
          <div class="text-[10px] font-bold uppercase text-slate-400 mb-1">Ready-to-Paste Parent Message</div>
          <textarea id="wa-share-msg-box" rows="4" readonly class="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-black border border-slate-200 dark:border-neutral-800 text-[11px] focus:outline-none">${escapeHtml(shareText)}</textarea>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 text-xs font-semibold">Done</button>
      <button type="button" id="btn-copy-wa-only" class="px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5">${icon('link', 'w-3.5 h-3.5')} Copy Link</button>
      <button type="button" id="btn-copy-wa-msg" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5">${icon('copy', 'w-3.5 h-3.5')} Copy Message</button>
    `,
    onMount: (overlay) => {
      overlay.querySelector('#btn-copy-wa-only')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(caregiverStartLink); showToast('WhatsApp link copied.', 'success'); }
        catch { showToast('Select and copy the link above.', 'info'); }
      });
      overlay.querySelector('#btn-copy-wa-msg')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(shareText); showToast('Parent message copied.', 'success'); }
        catch { overlay.querySelector('#wa-share-msg-box')?.select(); showToast('Press Ctrl+C to copy.', 'info'); }
      });
    }
  });
}

export async function openSendFormModal(formId, onDone, prefillConfig = null) {
  const [dir, formDash] = await Promise.all([
    apiRequest('/api/directory'),
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/dashboard`)
  ]);
  if (!dir.ok) {
    showToast(dir.error || 'Could not load directory', 'error');
    return;
  }

  const formTitle = formDash.ok ? (formDash.form?.title || 'Consent Form') : 'Consent Form';
  const initialConfig = prefillConfig || (formDash.ok ? formDash.form?.target_config : null);
  const existingSessions = formDash.ok ? (formDash.sessions || []) : [];
  const existingSentStudentIds = new Set(
    existingSessions.filter((s) => s.status !== 'failed').map((s) => s.student_id)
  );
  const existingFailedStudentIds = new Set(
    existingSessions.filter((s) => s.status === 'failed' && !existingSentStudentIds.has(s.student_id)).map((s) => s.student_id)
  );
  const hasExistingHistory = existingSentStudentIds.size > 0 || existingFailedStudentIds.size > 0;

  openCustomModal({
    id: 'sendFormModal',
    title: `Send: ${formTitle}`,
    maxWidth: 'max-w-xl',
    bodyHtml: `<div id="send-targeting-root"></div>`,
    footerHtml: `
      <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 text-xs font-semibold">Cancel</button>
      <button type="button" id="confirm-send-btn" disabled
        class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5">
        ${icon('send', 'w-3.5 h-3.5')} <span id="confirm-send-lbl">Send</span>
      </button>
    `,
    onMount: (overlay, close) => {
      const root = overlay.querySelector('#send-targeting-root');
      const btn = overlay.querySelector('#confirm-send-btn');
      const lbl = overlay.querySelector('#confirm-send-lbl');

      let latestEval = null;
      const widget = mountTargetingWidget(root, {
        directory: dir,
        initialConfig,
        existingSentStudentIds,
        existingFailedStudentIds,
        onChange: (ev) => {
          latestEval = ev;
          const targetCount = hasExistingHistory ? ev.dispatchableCount : ev.finalStudents.length;
          const targetCgs = hasExistingHistory ? ev.dispatchableCaregiverCount : ev.finalCaregiverCount;
          const blocked = ev.isEmptyInclusion || ev.isAllExcluded || targetCount === 0 || targetCgs === 0;
          btn.disabled = blocked;
          if (ev.isEmptyInclusion) lbl.textContent = 'Select Recipients';
          else if (ev.isAllExcluded) lbl.textContent = '0 Recipients (All Excluded)';
          else if (hasExistingHistory && targetCount === 0) lbl.textContent = 'All Already Sent';
          else if (targetCgs === 0) lbl.textContent = 'No Active Caregivers';
          else if (ev.failedRetryStudents.length > 0 && ev.newStudents.length === 0) {
            lbl.textContent = `Retry ${ev.failedRetryStudents.length} Failed (${targetCgs} CG)`;
          } else if (ev.failedRetryStudents.length > 0 && ev.newStudents.length > 0) {
            lbl.textContent = `Send ${ev.newStudents.length} New + ${ev.failedRetryStudents.length} Retry`;
          } else if (hasExistingHistory) {
            lbl.textContent = `Send to ${ev.newStudents.length} New (${targetCgs} CG)`;
          } else {
            lbl.textContent = `Send to ${targetCount} Student${targetCount === 1 ? '' : 's'} (${targetCgs} CG)`;
          }
        }
      });

      btn?.addEventListener('click', async () => {
        const ev = latestEval || widget.getEvaluation();
        const summary = widget.getSummary();
        const targetCount = hasExistingHistory ? ev.dispatchableCount : ev.finalStudents.length;
        const targetCgs = hasExistingHistory ? ev.dispatchableCaregiverCount : ev.finalCaregiverCount;
        if (ev.isEmptyInclusion || ev.isAllExcluded || targetCount === 0 || targetCgs === 0) return;

        const lines = [
          `Form: ${formTitle}`,
          `Include: ${summary.includeText}`,
          `Exclude: ${summary.excludeText}`,
          `Final: ${ev.finalStudents.length} student(s) (${ev.excludedCount} excluded)`
        ];
        if (hasExistingHistory) {
          const parts = [`${ev.alreadySentStudents.length} already sent (skipped)`];
          if (ev.failedRetryStudents.length) parts.push(`${ev.failedRetryStudents.length} failed (will retry)`);
          parts.push(`${ev.newStudents.length} new student(s)`);
          lines.push(`Duplicate Guard: ${parts.join(' · ')} (${targetCgs} caregiver(s))`);
        } else {
          lines.push(`Messages to queue: ${targetCgs} caregiver(s)`);
        }
        if (ev.noCaregiverStudents.length > 0) {
          lines.push(`Notice: ${ev.noCaregiverStudents.length} student(s) have no active caregiver and will be skipped.`);
        }

        const ok = await customConfirm('Confirm WhatsApp Dispatch', lines.join('\n'), 'Dispatch Now', false);
        if (!ok) return;

        btn.disabled = true;
        lbl.textContent = 'Sending...';
        const res = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/send`, {
          method: 'POST',
          body: { target_config: widget.getConfig() }
        });
        close();
        if (res.ok) {
          LiveSync.emit('forms', { formId });
          const notes = [];
          if (res.retriedSessions) notes.push(`${res.retriedSessions} retried`);
          if (res.skippedAlreadySent) notes.push(`${res.skippedAlreadySent} already sent skipped`);
          const suffix = notes.length ? ` (${notes.join(', ')})` : '';
          if (res.dispatchMode === 'caregiver_link' && res.caregiverStartLink) {
            showToast(`Prepared ${res.queuedSessions} session(s) for free WA Link${suffix}.`, 'success', 4000);
            if (typeof onDone === 'function') onDone();
            openShareWaLinkModal({
              title: res.formTitle || formTitle,
              shortCode: res.shortCode || '',
              caregiverStartLink: res.caregiverStartLink,
              summaryNote: `${res.queuedSessions} caregiver session(s) queued ($0 Meta template fee)${suffix}.`
            });
          } else {
            showToast(
              res.waConfigured
                ? `Dispatched to ${res.queuedSessions} caregiver(s)${suffix}.`
                : `Queued ${res.queuedSessions} session(s)${suffix}.`,
              'success',
              4500
            );
            if (typeof onDone === 'function') onDone();
          }
        } else {
          await customAlert('Dispatch Error', res.error || 'Failed to send form', 'error');
        }
      });
    }
  });
}

export async function renderFormAnalytics(container, formId) {
  container.innerHTML = `<div class="p-10 text-center text-xs text-slate-400">Loading...</div>`;
  const res = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/dashboard`);
  if (!res.ok) {
    container.innerHTML = `<div class="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">${escapeHtml(res.error || 'Could not load form')}</div>`;
    return;
  }

  let form = res.form;
  let funnel = res.funnel;
  let sessions = res.sessions || [];
  let chainTipHash = res.chainTipHash || '';
  const caregiverStartLink = res.caregiverStartLink || '';
  let lastFingerprint = buildAnalyticsFingerprint(res);
  let lastSessionStamps = new Map(sessions.map((s) => [s.id, `${s.status}|${s.updated_at}|${JSON.stringify(s.answers || {})}`]));
  let recentlyUpdatedIds = new Set();
  let syncInFlight = false;

  let statusFilter = 'all';
  let searchQuery = '';
  let chartFilter = null; // { metric, value, label }
  let sortCol = null; // 'student' | 'class' | 'caregiver' | 'status' | 'q:<id>'
  let sortDir = null; // 'asc' | 'desc' | null
  let customizeMode = false;

  let questions = Array.isArray(form.questions) ? form.questions : [];
  let qById = new Map(questions.map((q) => [q.id, q]));
  let totalCols = 5 + questions.length;
  let dashLayout = loadDashboardLayout(formId, questions);

  const getKpiMetrics = () => ({
    all: funnel.total,
    pending: funnel.queued + funnel.sent + funnel.delivered + funnel.read + funnel.in_progress,
    completed: funnel.completed,
    failed: funnel.declined + funnel.failed,
    alerts: funnel.alerts
  });
  const initKpis = getKpiMetrics();

  const STATUS_RANK = {
    completed: 1,
    declined: 2,
    awaiting_confirmation: 3,
    in_progress: 4,
    read: 5,
    delivered: 6,
    sent: 7,
    queued: 8,
    failed: 9,
    superseded: 10
  };

  container.innerHTML = `
    <div class="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div class="flex items-center gap-2 min-w-0">
        <a href="#/dashboard" title="Back to Forms" aria-label="Back to Forms"
          class="p-2 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0">
          ${icon('back', 'w-4 h-4')}
        </a>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <h1 class="text-base sm:text-xl font-extrabold tracking-tight truncate">${escapeHtml(form.title)}</h1>
            <span id="analytics-status-badge">${statusBadge(form.status)}</span>
          </div>
          <div class="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
            <span>${escapeHtml(form.sender_label)}</span>
            <span>·</span>
            <span class="font-mono">${escapeHtml(form.short_code)}</span>
            ${form.drive_file_url ? `· <a href="${escapeHtml(form.drive_file_url)}" target="_blank" rel="noopener" title="${escapeHtml(form.drive_file_name)}" class="inline-flex items-center gap-0.5 text-teal-600 dark:text-teal-400 hover:underline font-semibold">${icon('clip', 'w-3 h-3')} PDF</a>` : ''}
          </div>
        </div>
      </div>

      <!-- Compact Icon Action Toolbar -->
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <button id="btn-customize-dash" type="button" title="Customize Dashboard & Charts" aria-label="Customize Dashboard"
          class="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          ${icon('sliders', 'w-4 h-4')} <span class="hidden md:inline">Customize</span>
        </button>
        <span id="status-toggle-slot" class="inline-flex"></span>
        <a href="#/forms/${encodeURIComponent(form.id)}/edit" title="${form.status === 'draft' ? 'Edit Draft' : 'Edit Form'}" aria-label="Edit Form"
          class="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('edit', 'w-4 h-4')} <span class="hidden sm:inline">Edit</span>
        </a>
        <button id="btn-send-more" type="button" title="1-Click Send" aria-label="Send"
          class="p-2 sm:px-3 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('send', 'w-4 h-4')} <span class="hidden sm:inline">Send</span>
        </button>
        <span id="retry-btn-slot" class="inline-flex"></span>
        <button id="btn-remind-non" type="button" title="Remind Non-Responders" aria-label="Remind"
          class="p-2 sm:px-3 sm:py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('bell', 'w-4 h-4')} <span class="hidden sm:inline">Remind</span>
        </button>
        <button id="btn-export-csv" type="button" title="Download CSV" aria-label="Download CSV"
          class="p-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1">
          ${icon('download', 'w-4 h-4')} <span class="hidden lg:inline">CSV</span>
        </button>
        <button id="btn-export-pdf" type="button" title="Generate Audit PDF in Google Drive" aria-label="Audit PDF"
          class="p-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1">
          ${icon('pdf', 'w-4 h-4')} <span class="hidden lg:inline">PDF</span>
        </button>
        ${caregiverStartLink ? `
          <button id="btn-copy-wa-link" type="button" title="Share Zero-Cost WhatsApp Start Link" aria-label="Share WhatsApp Start Link"
            class="p-2 sm:px-3 sm:py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5">
            ${icon('link', 'w-4 h-4')} <span class="hidden lg:inline">WA Link</span>
          </button>
        ` : ''}
      </div>
    </div>

    <!-- Closed Form Banner (Visible When Form Status === Closed) -->
    <div id="form-closed-banner" class="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-rose-800 dark:text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2 ${form.status === 'closed' ? '' : 'hidden'}">
      <div class="flex items-center gap-2">
        ${icon('lock', 'w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400')}
        <span><strong>Form Closed:</strong> Caregivers trying to submit new entries or edit existing answers receive a closed notice.</span>
      </div>
      <button type="button" id="btn-banner-reopen" class="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1">
        ${icon('unlock', 'w-3.5 h-3.5')} Reopen
      </button>
    </div>

    <!-- Clickable 5-Metric KPI Strip (Toggleable via Customize) -->
    <div id="dash-kpi-strip" class="grid grid-cols-5 gap-2 mb-4 ${dashLayout.showKpis ? '' : 'hidden'}">
      ${[
        ['all', 'Total', initKpis.all, 'text-slate-900 dark:text-white'],
        ['pending', 'Pending', initKpis.pending, 'text-sky-600 dark:text-sky-400'],
        ['completed', 'Done', initKpis.completed, 'text-emerald-600 dark:text-emerald-400'],
        ['failed', 'Decl/Fail', initKpis.failed, 'text-rose-600 dark:text-rose-400'],
        ['alerts', 'Alerts', initKpis.alerts, 'text-amber-600 dark:text-amber-400']
      ].map(([fKey, lbl, val, cls]) => `
        <button type="button" data-kpi-filter="${fKey}" title="Filter table by ${lbl}"
          class="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 hover:border-emerald-500/60 text-center transition-colors cursor-pointer">
          <div data-kpi-val="${fKey}" class="text-base sm:text-xl font-extrabold leading-none ${cls}">${val}</div>
          <div class="mt-1 text-[10px] font-bold uppercase text-slate-400 truncate">${lbl}</div>
        </button>
      `).join('')}
    </div>

    <!-- Dynamic Customizable Visualizations Studio -->
    <div id="dash-viz-studio"></div>

    <!-- Sortable Student Matrix -->
    <div class="rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 overflow-hidden">
      <div class="p-3 border-b border-slate-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <div class="flex flex-wrap items-center gap-1 text-[11px] font-bold" id="status-filter-pills">
            ${[
              ['all', 'All'],
              ['completed', 'Done'],
              ['pending', 'Pending'],
              ['failed', 'Failed'],
              ['alerts', 'Alerts']
            ].map(([k, lbl]) => `
              <button type="button" data-filter="${k}" class="px-2.5 py-1 rounded-lg ${k === 'all' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-300'}">${lbl}</button>
            `).join('')}
          </div>
          <div id="active-filter-chips" class="flex flex-wrap items-center gap-1.5"></div>
        </div>
        <input id="session-search" type="search" placeholder="Search..." aria-label="Search responses"
          class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs w-full sm:w-52 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead id="sessions-thead" class="bg-slate-50 dark:bg-neutral-900/80 text-[10px] uppercase text-slate-400 select-none"></thead>
          <tbody id="sessions-tbody" class="divide-y divide-slate-100 dark:divide-neutral-800"></tbody>
        </table>
      </div>
    </div>

    <div id="analytics-chain-wrap" class="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400 font-mono truncate ${chainTipHash ? '' : 'hidden'}" title="${escapeHtml(chainTipHash)}">
      ${icon('shield', 'w-3.5 h-3.5 text-emerald-500')} <span id="analytics-chain-hash" class="truncate">${escapeHtml(chainTipHash)}</span>
    </div>
  `;

  function getSortLabel(colKey) {
    if (colKey === 'student') return 'Student';
    if (colKey === 'class') return 'Class';
    if (colKey === 'caregiver') return 'Caregiver';
    if (colKey === 'status') return 'Status';
    if (colKey?.startsWith('q:')) {
      const qid = colKey.slice(2);
      const qIdx = questions.findIndex((q) => q.id === qid);
      const q = qById.get(qid);
      return q ? `Q${qIdx + 1}. ${q.shortLabel || q.prompt?.slice(0, 18) || ''}` : colKey;
    }
    return '';
  }

  function renderTableHeader() {
    const thead = document.getElementById('sessions-thead');
    if (!thead) return;
    const cols = [
      { key: 'student', label: 'Student', title: 'Sort by Student name' },
      { key: 'class', label: 'Class', title: 'Sort by Class' },
      { key: 'caregiver', label: 'Caregiver', title: 'Sort by Caregiver' },
      { key: 'status', label: 'Status', title: 'Sort by Status' },
      ...questions.map((q, idx) => ({
        key: `q:${q.id}`,
        label: `Q${idx + 1}. ${q.shortLabel || q.prompt?.slice(0, 22) || `Q${idx + 1}`}`,
        title: `Sort by ${q.prompt || q.shortLabel || `Q${idx + 1}`}`
      }))
    ];

    thead.innerHTML = `
      <tr>
        ${cols.map((c) => {
          const active = sortCol === c.key && sortDir;
          const ic = active ? (sortDir === 'asc' ? 'sortAsc' : 'sortDesc') : 'sort';
          return `
            <th class="px-3.5 py-2 font-bold whitespace-nowrap max-w-[200px]" aria-sort="${active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}">
              <button type="button" data-sort-col="${escapeHtml(c.key)}" title="${escapeHtml(c.title)}"
                class="group inline-flex items-center gap-1 max-w-full hover:text-slate-900 dark:hover:text-white transition-colors ${active ? 'text-emerald-600 dark:text-emerald-400' : ''}">
                <span class="truncate">${escapeHtml(c.label)}</span>
                <span class="${active ? 'opacity-100 text-emerald-500' : 'opacity-45 group-hover:opacity-100'}">${icon(ic, 'w-3 h-3')}</span>
              </button>
            </th>
          `;
        }).join('')}
        <th class="px-3.5 py-2 font-bold text-right whitespace-nowrap">Actions</th>
      </tr>
    `;

    thead.querySelectorAll('[data-sort-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-sort-col');
        if (sortCol !== key) {
          sortCol = key;
          sortDir = 'asc';
        } else if (sortDir === 'asc') {
          sortDir = 'desc';
        } else {
          sortCol = null;
          sortDir = null;
        }
        renderTableHeader();
        renderActiveChips();
        renderRows();
      });
    });
  }

  function renderActiveChips() {
    const chipsEl = document.getElementById('active-filter-chips');
    if (!chipsEl) return;
    const chips = [];
    if (chartFilter) {
      let dimLabel = chartFilter.metric;
      if (chartFilter.metric === 'status') dimLabel = 'Status';
      else if (chartFilter.metric === 'alerts') dimLabel = 'Alerts';
      else if (chartFilter.metric === 'class') dimLabel = 'Class';
      else if (chartFilter.metric === 'level') dimLabel = 'Level';
      else if (chartFilter.metric.startsWith('q:')) dimLabel = getSortLabel(chartFilter.metric);
      chips.push(`
        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
          <span>${escapeHtml(dimLabel)}: ${escapeHtml(chartFilter.value)}</span>
          <button type="button" data-clear-chart-filter aria-label="Clear chart filter" class="hover:text-emerald-950 dark:hover:text-white">${icon('x', 'w-3 h-3')}</button>
        </span>
      `);
    }
    if (sortCol && sortDir) {
      chips.push(`
        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 text-[10px] font-bold">
          <span>Sort: ${escapeHtml(getSortLabel(sortCol))} (${sortDir === 'asc' ? '↑' : '↓'})</span>
          <button type="button" data-clear-sort aria-label="Clear sort" class="hover:text-slate-950 dark:hover:text-white">${icon('x', 'w-3 h-3')}</button>
        </span>
      `);
    }
    chipsEl.innerHTML = chips.join('');
    chipsEl.querySelector('[data-clear-chart-filter]')?.addEventListener('click', () => {
      chartFilter = null;
      refreshVizStudio();
      renderActiveChips();
      renderRows();
    });
    chipsEl.querySelector('[data-clear-sort]')?.addEventListener('click', () => {
      sortCol = null;
      sortDir = null;
      renderTableHeader();
      renderActiveChips();
      renderRows();
    });
  }

  function refreshVizStudio() {
    const kpiStrip = document.getElementById('dash-kpi-strip');
    if (kpiStrip) kpiStrip.classList.toggle('hidden', !dashLayout.showKpis);

    const custBtn = document.getElementById('btn-customize-dash');
    if (custBtn) {
      custBtn.className = customizeMode
        ? 'p-2 sm:px-3 sm:py-2 rounded-xl border border-emerald-500 bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors'
        : 'p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors';
    }

    renderVisualizationStudio(document.getElementById('dash-viz-studio'), {
      formId,
      sessions,
      questions,
      layout: dashLayout,
      customizeMode,
      activeFilter: chartFilter,
      onLayoutChange: (nextLayout) => {
        dashLayout = nextLayout;
        refreshVizStudio();
      },
      onFilterToggle: (metric, value) => {
        if (chartFilter && chartFilter.metric === metric && chartFilter.value === value) {
          chartFilter = null;
        } else {
          chartFilter = { metric, value };
        }
        refreshVizStudio();
        renderActiveChips();
        renderRows();
      }
    });
  }

  function compareSessions(a, b) {
    if (!sortCol || !sortDir) return 0;
    const mult = sortDir === 'asc' ? 1 : -1;

    if (sortCol === 'student') {
      return mult * String(a.student_name || '').localeCompare(String(b.student_name || ''), undefined, { numeric: true, sensitivity: 'base' });
    }
    if (sortCol === 'class') {
      return mult * String(a.class_name || '').localeCompare(String(b.class_name || ''), undefined, { numeric: true, sensitivity: 'base' });
    }
    if (sortCol === 'caregiver') {
      return mult * String(a.caregiver_name || '').localeCompare(String(b.caregiver_name || ''), undefined, { numeric: true, sensitivity: 'base' });
    }
    if (sortCol === 'status') {
      const ra = STATUS_RANK[a.status] || 99;
      const rb = STATUS_RANK[b.status] || 99;
      return mult * (ra - rb);
    }
    if (sortCol.startsWith('q:')) {
      const qid = sortCol.slice(2);
      const q = qById.get(qid);
      const va = getAnswerText(a, qid);
      const vb = getAnswerText(b, qid);
      const emptyA = !va || va.toUpperCase() === 'NA';
      const emptyB = !vb || vb.toUpperCase() === 'NA';
      // Always keep unanswered & NA rows at the bottom regardless of asc/desc
      if (emptyA && emptyB) return 0;
      if (emptyA) return 1;
      if (emptyB) return -1;
      if (q?.type === 'number') {
        const na = Number(va);
        const nb = Number(vb);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return mult * (na - nb);
      }
      return mult * va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' });
    }
    return 0;
  }

  function renderRows() {
    const tbody = document.getElementById('sessions-tbody');
    const filtered = sessions.filter((s) => {
      if (statusFilter === 'alerts' && !s.has_alert_flag) return false;
      else if (statusFilter === 'pending' && !['queued', 'sent', 'delivered', 'read', 'in_progress', 'awaiting_confirmation'].includes(s.status)) return false;
      else if (statusFilter === 'completed' && s.status !== 'completed') return false;
      else if (statusFilter === 'failed' && !['failed', 'declined'].includes(s.status)) return false;

      if (chartFilter) {
        const { metric, value } = chartFilter;
        if (metric === 'status' && normalizeStatusGroup(s.status) !== value) return false;
        if (metric === 'alerts' && (s.has_alert_flag ? 'Flagged' : 'Clear') !== value) return false;
        if (metric === 'class' && (s.class_name || 'Unassigned') !== value) return false;
        if (metric === 'level' && deriveStudentLevel({ grade: s.grade, class_name: s.class_name }) !== value) return false;
        if (metric.startsWith('q:')) {
          const ans = getAnswerText(s, metric.slice(2)) || 'Unanswered';
          if (ans !== value) return false;
        }
      }

      if (searchQuery) {
        const ansText = Object.values(s.answers || {})
          .map((a) => (a && typeof a === 'object' ? (a.label || a.value || '') : String(a || '')))
          .join(' ');
        const hay = `${s.student_name} ${s.class_name} ${s.caregiver_name} ${s.caregiver_phone} ${ansText}`.toLowerCase();
        if (!hay.includes(searchQuery)) return false;
      }
      return true;
    });

    if (sortCol && sortDir) {
      filtered.sort(compareSessions);
    }

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="${totalCols}" class="px-4 py-8 text-center text-slate-400">No matching responses.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((s) => {
      const fallbackUrl = `${window.location.origin}${window.location.pathname}#/respond/${encodeURIComponent(s.fallback_token)}`;
      const qCells = questions.map((q) => {
        const raw = s.answers?.[q.id];
        if (raw === undefined || raw === null || raw === '') {
          return `<td class="px-3.5 py-2.5 text-slate-300 dark:text-neutral-700 whitespace-nowrap">—</td>`;
        }
        const isSkipped = (typeof raw === 'object' && raw.skipped === true);
        const label = typeof raw === 'object' ? String(raw.label || raw.value || '') : String(raw);
        const fileUrl = typeof raw === 'object' ? (raw.driveFileUrl || '') : '';
        const lower = label.toLowerCase();
        if (isSkipped || lower.trim() === 'na' || lower.trim() === 'n/a') {
          return `<td class="px-3.5 py-2.5 whitespace-nowrap"><span title="Not applicable based on previous answers" class="inline-flex px-2 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-900 text-slate-400 dark:text-neutral-500 text-[11px] font-semibold italic">NA</span></td>`;
        }
        const isFlagged =
          (Array.isArray(q.flagOnValues) && q.flagOnValues.some((fv) => lower.includes(String(fv).toLowerCase()))) ||
          (q.flagIfNonEmpty && label.trim() && !['none', 'no', 'nil', 'na', 'n/a'].includes(lower.trim()));

        if (fileUrl) {
          return `<td class="px-3.5 py-2.5 whitespace-nowrap">
            <a href="${escapeHtml(fileUrl)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-semibold hover:underline">
              ${icon('clip', 'w-3.5 h-3.5')} <span class="max-w-[140px] truncate">${escapeHtml(label || 'File')}</span>
            </a>
          </td>`;
        }
        if (q.type === 'consent') {
          const declined = lower.includes('no') || lower.includes('decline');
          const cls = declined
            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
          return `<td class="px-3.5 py-2.5 whitespace-nowrap"><span class="inline-flex px-2 py-0.5 rounded-md font-bold text-[11px] ${cls}">${escapeHtml(label)}</span></td>`;
        }
        if (isFlagged) {
          return `<td class="px-3.5 py-2.5">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-bold text-[11px] max-w-[200px] truncate" title="${escapeHtml(label)}">
              ${icon('alert', 'w-3 h-3')} <span class="truncate">${escapeHtml(label)}</span>
            </span>
          </td>`;
        }
        return `<td class="px-3.5 py-2.5 max-w-[200px] truncate font-medium" title="${escapeHtml(label)}">${escapeHtml(label)}</td>`;
      }).join('');

      const rowHighlight = recentlyUpdatedIds.has(s.id)
        ? 'bg-emerald-50/70 dark:bg-emerald-950/35 transition-colors duration-700'
        : 'hover:bg-slate-50/70 dark:hover:bg-neutral-900/60 transition-colors duration-700';

      return `
        <tr class="${rowHighlight}">
          <td class="px-3.5 py-2.5 whitespace-nowrap">
            <div class="font-bold">${escapeHtml(s.student_name)}</div>
          </td>
          <td class="px-3.5 py-2.5 whitespace-nowrap">
            <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-300 text-[11px] font-bold">${escapeHtml(s.class_name)}</span>
          </td>
          <td class="px-3.5 py-2.5 whitespace-nowrap">
            <div class="font-semibold truncate max-w-[120px] sm:max-w-none">${escapeHtml(s.caregiver_name)}</div>
            <div class="text-[10px] font-mono text-slate-400">${escapeHtml(s.caregiver_phone)}</div>
          </td>
          <td class="px-3.5 py-2.5 whitespace-nowrap">
            <div class="flex items-center gap-1">
              ${statusBadge(s.status)}
              ${s.has_alert_flag ? `<span title="${escapeHtml(s.alert_summary)}" class="text-amber-500">${icon('alert', 'w-3.5 h-3.5')}</span>` : ''}
            </div>
            ${s.status === 'failed' && s.error_message ? `<div class="mt-0.5 text-[10px] text-rose-500 max-w-[140px] truncate" title="${escapeHtml(s.error_message)}">${escapeHtml(s.error_message)}</div>` : ''}
          </td>
          ${qCells}
          <td class="px-3.5 py-2.5 text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1">
              ${s.status === 'failed' ? `
                <button type="button" data-retry-sess="${escapeHtml(s.id)}" data-retry-name="${escapeHtml(s.student_name)}" title="Retry Failed Attempt" aria-label="Retry Failed Attempt"
                  class="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60">
                  ${icon('sync', 'w-3.5 h-3.5')}
                </button>
              ` : ''}
              <button type="button" data-view-sess="${escapeHtml(s.id)}" title="View Answers & Audit" aria-label="View Details"
                class="p-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800">
                ${icon('eye', 'w-3.5 h-3.5')}
              </button>
              <button type="button" data-copy-fb="${escapeHtml(fallbackUrl)}" title="Copy Fallback Web Link" aria-label="Copy Web Link"
                class="p-1.5 rounded-lg bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:text-emerald-700">
                ${icon('link', 'w-3.5 h-3.5')}
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-retry-sess]').forEach((b) => {
      b.addEventListener('click', async () => {
        const sid = b.getAttribute('data-retry-sess');
        const stuName = b.getAttribute('data-retry-name') || 'this recipient';
        const ok = await customConfirm('Retry Failed Delivery', `Re-queue and retry WhatsApp delivery for ${stuName}?`, 'Retry Now');
        if (!ok) return;
        b.disabled = true;
        const r = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/retry-failed`, {
          method: 'POST',
          body: { session_id: sid }
        });
        if (r.ok) {
          LiveSync.emit('forms', { formId });
          const failedAgain = r.drainResult?.failed || 0;
          if (failedAgain > 0) {
            showToast(`Retry attempted for ${stuName} — delivery failed again (check row error).`, 'warning', 4500);
          } else {
            showToast(`Retried delivery for ${stuName}.`, 'success');
          }
          await silentRefreshAnalytics({ force: true });
        } else {
          b.disabled = false;
          showToast(r.error || 'Retry failed', 'error');
        }
      });
    });

    tbody.querySelectorAll('[data-copy-fb]').forEach((b) => {
      b.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(b.getAttribute('data-copy-fb')); showToast('Web link copied.', 'success'); }
        catch { await customAlert('Fallback Link', b.getAttribute('data-copy-fb')); }
      });
    });

    tbody.querySelectorAll('[data-view-sess]').forEach((b) => {
      b.addEventListener('click', () => {
        const sess = sessions.find((x) => x.id === b.getAttribute('data-view-sess'));
        if (!sess) return;
        const ansRows = (form.questions || []).map((q, i) => {
          const a = sess.answers?.[q.id];
          const isSkipped = typeof a === 'object' && a?.skipped === true;
          const val = typeof a === 'object' ? (a.label || a.value || '') : (a ?? '—');
          return `<div class="py-2 border-b border-slate-100 dark:border-neutral-800 last:border-0">
            <div class="text-[11px] font-bold text-slate-400">Q${i + 1}. ${escapeHtml(q.shortLabel || q.prompt)}</div>
            <div class="mt-0.5 text-sm ${isSkipped ? 'text-slate-400 italic font-medium' : 'font-semibold'}">${escapeHtml(isSkipped ? 'NA (skipped)' : val)}</div>
            ${a?.driveFileUrl ? `<a href="${escapeHtml(a.driveFileUrl)}" target="_blank" class="text-xs text-emerald-600 underline">View File ↗</a>` : ''}
          </div>`;
        }).join('');
        openCustomModal({
          title: `${sess.student_name} (${sess.class_name})`,
          bodyHtml: `
            <div class="space-y-3 text-xs">
              <div class="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-neutral-900/80">
                <div><span class="text-slate-400">Caregiver</span><div class="font-bold">${escapeHtml(sess.caregiver_name)}</div></div>
                <div><span class="text-slate-400">Phone</span><div class="font-mono font-bold">${escapeHtml(sess.caregiver_phone)}</div></div>
                <div><span class="text-slate-400">Status</span><div class="mt-0.5">${statusBadge(sess.status)}</div></div>
                <div><span class="text-slate-400">Confirmed</span><div class="font-bold">${formatDateTime(sess.confirmed_at)}</div></div>
              </div>
              <div>${ansRows || '<p class="text-slate-400">No answers yet.</p>'}</div>
            </div>
          `
        });
      });
    });
  }

  function renderRetryButtonSlot() {
    const slot = document.getElementById('retry-btn-slot');
    if (!slot) return;
    if (funnel.failed > 0 && form.status !== 'closed') {
      slot.innerHTML = `
        <button id="btn-retry-failed" type="button" title="Retry ${funnel.failed} Failed Attempt(s)" aria-label="Retry Failed"
          class="p-2 sm:px-3 sm:py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('sync', 'w-4 h-4')} <span class="hidden sm:inline">Retry (${funnel.failed})</span>
        </button>
      `;
      slot.querySelector('#btn-retry-failed')?.addEventListener('click', async () => {
        const ok = await customConfirm(
          'Retry All Failed Attempts',
          `Re-queue and retry WhatsApp delivery for all ${funnel.failed} failed recipient(s) on "${form.title}"?`,
          `Retry ${funnel.failed} Failed`
        );
        if (!ok) return;
        const btn = slot.querySelector('#btn-retry-failed');
        btn.disabled = true;
        const r = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/retry-failed`, { method: 'POST', body: {} });
        if (r.ok) {
          LiveSync.emit('forms', { formId });
          const sentNow = r.drainResult?.sent || 0;
          const failedAgain = r.drainResult?.failed || 0;
          if (failedAgain > 0 && sentNow === 0) {
            showToast(`Retried ${r.retriedCount} session(s) — ${failedAgain} failed again (hover error text on row for Meta reason).`, 'warning', 5000);
          } else if (failedAgain > 0) {
            showToast(`Retried ${r.retriedCount}: ${sentNow} sent, ${failedAgain} failed again.`, 'warning', 5000);
          } else {
            showToast(`Retried ${r.retriedCount} failed session(s) cleanly.`, 'success', 4000);
          }
          await silentRefreshAnalytics({ force: true });
        } else {
          btn.disabled = false;
          showToast(r.error || 'Retry failed', 'error');
        }
      });
    } else {
      slot.innerHTML = '';
    }
  }

  async function toggleFormOpenClosed() {
    const closing = form.status !== 'closed';
    const ok = await customConfirm(
      closing ? 'Close Consent Form?' : 'Reopen Consent Form?',
      closing
        ? `Close "${form.title}"?\n\nCaregivers will no longer be able to submit new responses or edit existing answers via WhatsApp or web link until you reopen it.`
        : `Reopen "${form.title}" so caregivers can submit responses and edits again?`,
      closing ? 'Close Form' : 'Reopen Form',
      closing
    );
    if (!ok) return;
    const r = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/status`, {
      method: 'POST',
      body: { status: closing ? 'closed' : 'active' }
    });
    if (r.ok) {
      LiveSync.emit('forms', { formId });
      showToast(closing ? 'Form closed — new entries & edits are now blocked.' : 'Form reopened — now accepting responses.', closing ? 'warning' : 'success', 3800);
      await silentRefreshAnalytics({ force: true });
    } else {
      showToast(r.error || 'Could not update form status', 'error');
    }
  }

  function renderStatusControls() {
    const isClosed = form.status === 'closed';
    const badgeEl = document.getElementById('analytics-status-badge');
    if (badgeEl) badgeEl.innerHTML = statusBadge(form.status);

    const bannerEl = document.getElementById('form-closed-banner');
    if (bannerEl) bannerEl.classList.toggle('hidden', !isClosed);

    const sendBtn = document.getElementById('btn-send-more');
    if (sendBtn) {
      sendBtn.disabled = isClosed;
      sendBtn.title = isClosed ? 'Reopen form to send' : '1-Click Send';
    }
    const remindBtn = document.getElementById('btn-remind-non');
    if (remindBtn) {
      remindBtn.disabled = isClosed;
      remindBtn.title = isClosed ? 'Reopen form to remind' : 'Remind Non-Responders';
    }

    const slot = document.getElementById('status-toggle-slot');
    if (slot) {
      if (form.status === 'draft') {
        slot.innerHTML = '';
      } else {
        slot.innerHTML = `
          <button id="btn-toggle-form-status" type="button" title="${isClosed ? 'Reopen Form' : 'Close Form'}" aria-label="${isClosed ? 'Reopen Form' : 'Close Form'}"
            class="p-2 sm:px-3 sm:py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${isClosed ? 'border-emerald-500 bg-emerald-600 hover:bg-emerald-700 text-white' : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70'}">
            ${icon(isClosed ? 'unlock' : 'lock', 'w-4 h-4')} <span class="hidden sm:inline">${isClosed ? 'Reopen' : 'Close'}</span>
          </button>
        `;
        slot.querySelector('#btn-toggle-form-status')?.addEventListener('click', toggleFormOpenClosed);
      }
    }
  }

  function patchKpiNumbers() {
    const m = getKpiMetrics();
    for (const [k, val] of Object.entries(m)) {
      const el = document.querySelector(`[data-kpi-val="${k}"]`);
      if (el && el.textContent !== String(val)) {
        el.textContent = String(val);
      }
    }
  }

  async function silentRefreshAnalytics({ force = false } = {}) {
    if (syncInFlight || AppState.activeView !== 'form-detail' || AppState.activeFormId !== formId) return;
    syncInFlight = true;
    try {
      const next = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/dashboard`);
      if (!next.ok || AppState.activeView !== 'form-detail' || AppState.activeFormId !== formId) return;
      const nextFp = buildAnalyticsFingerprint(next);
      if (!force && nextFp === lastFingerprint) return;

      const prevQKey = questions.map((q) => `${q.id}:${q.shortLabel}`).join('|');
      const nextSessions = next.sessions || [];
      const changedIds = new Set();
      const nextStamps = new Map();
      for (const s of nextSessions) {
        const st = `${s.status}|${s.updated_at}|${JSON.stringify(s.answers || {})}`;
        nextStamps.set(s.id, st);
        if (lastSessionStamps.get(s.id) !== st) changedIds.add(s.id);
      }

      lastFingerprint = nextFp;
      lastSessionStamps = nextStamps;
      recentlyUpdatedIds = changedIds;
      form = next.form;
      funnel = next.funnel;
      sessions = nextSessions;
      chainTipHash = next.chainTipHash || '';
      questions = Array.isArray(form.questions) ? form.questions : [];
      qById = new Map(questions.map((q) => [q.id, q]));
      totalCols = 5 + questions.length;

      patchKpiNumbers();
      renderStatusControls();
      renderRetryButtonSlot();
      if (questions.map((q) => `${q.id}:${q.shortLabel}`).join('|') !== prevQKey) {
        renderTableHeader();
      }
      refreshVizStudio();
      renderRows();

      const chainWrap = document.getElementById('analytics-chain-wrap');
      const chainEl = document.getElementById('analytics-chain-hash');
      if (chainWrap && chainEl) {
        chainWrap.classList.toggle('hidden', !chainTipHash);
        chainWrap.title = chainTipHash;
        chainEl.textContent = chainTipHash;
      }

      if (changedIds.size > 0) {
        setTimeout(() => {
          recentlyUpdatedIds = new Set();
          if (AppState.activeView === 'form-detail' && AppState.activeFormId === formId) {
            renderRows();
          }
        }, 2200);
      }
    } finally {
      syncInFlight = false;
    }
  }

  renderStatusControls();
  renderRetryButtonSlot();
  renderTableHeader();
  renderActiveChips();
  refreshVizStudio();
  renderRows();
  AppState.silentRefresh = silentRefreshAnalytics;

  document.getElementById('btn-banner-reopen')?.addEventListener('click', toggleFormOpenClosed);

  document.getElementById('btn-customize-dash')?.addEventListener('click', () => {
    customizeMode = !customizeMode;
    refreshVizStudio();
  });

  function applyStatusFilter(nextFilter) {
    statusFilter = nextFilter;
    document.querySelectorAll('#status-filter-pills button').forEach((b) => {
      b.className = b.getAttribute('data-filter') === statusFilter
        ? 'px-2.5 py-1 rounded-lg bg-emerald-600 text-white'
        : 'px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-300';
    });
    renderRows();
  }

  document.querySelectorAll('[data-kpi-filter]').forEach((kpiBtn) => {
    kpiBtn.addEventListener('click', () => applyStatusFilter(kpiBtn.getAttribute('data-kpi-filter')));
  });

  document.getElementById('status-filter-pills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    applyStatusFilter(btn.getAttribute('data-filter'));
  });

  document.getElementById('session-search')?.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderRows();
  });

  document.getElementById('btn-send-more')?.addEventListener('click', () => openSendFormModal(formId, () => silentRefreshAnalytics({ force: true })));

  document.getElementById('btn-remind-non')?.addEventListener('click', async () => {
    const promptMsg = form.dispatch_mode === 'caregiver_link'
      ? 'Send a free interactive reminder to pending caregivers with an open 24h chat window? (For others, re-share the free WA Link.)'
      : 'Send a WhatsApp reminder to caregivers who have not finished yet?';
    const ok = await customConfirm('Remind Non-Responders', promptMsg, 'Remind');
    if (!ok) return;
    const r = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/remind`, { method: 'POST' });
    if (r.ok) {
      if (r.remindedCount > 0) {
        const extra = r.skippedOutOfWindow ? ` (${r.skippedOutOfWindow} outside 24h window — re-share free WA Link)` : '';
        showToast(`Queued ${r.remindedCount} free reminder(s)${extra}.`, 'success', 4500);
      } else if (r.skippedOutOfWindow > 0 && r.caregiverStartLink) {
        openShareWaLinkModal({
          title: form.title,
          shortCode: form.short_code,
          caregiverStartLink: r.caregiverStartLink,
          summaryNote: `${r.skippedOutOfWindow} pending caregiver(s) are outside the 24h chat window — re-share the free WA Link below ($0 fee).`
        });
      } else {
        showToast('No eligible non-responders to remind right now.', 'info');
      }
    } else {
      showToast(r.error || 'Reminder failed', 'error');
    }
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
    const r = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/export-pdf`, { method: 'POST' });
    btn.disabled = false;
    if (r.ok && r.fileUrl) {
      await customAlert('Audit PDF Saved', `${r.fileName}\nSHA-256: ${r.pdfSha256}\n\n${r.fileUrl}`, 'success');
    } else {
      await customAlert('PDF Export Failed', r.error || 'Initialize Drive in Settings first.', 'error');
    }
  });

  document.getElementById('btn-copy-wa-link')?.addEventListener('click', () => {
    openShareWaLinkModal({
      title: form.title,
      shortCode: form.short_code,
      caregiverStartLink
    });
  });
}
