// Streamlined Public Fallback Consent Form (One Question at a Time)

import { apiRequest } from './api.js';
import { escapeHtml, icon, showToast } from './ui.js';

export async function renderFallbackFormView(container, token) {
  container.innerHTML = `<div class="max-w-md mx-auto py-16 text-center text-xs text-slate-400">Loading...</div>`;
  const res = await apiRequest(`/api/public/respond/${encodeURIComponent(token)}`);
  if (!res.ok) {
    container.innerHTML = `
      <div class="max-w-md mx-auto py-12">
        <div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-full bg-rose-100 dark:bg-rose-900 text-rose-600 flex items-center justify-center">${icon('alert', 'w-5 h-5')}</div>
          <h1 class="text-base font-extrabold text-rose-700 dark:text-rose-300">Invalid Link</h1>
          <p class="text-xs text-rose-600 dark:text-rose-400">${escapeHtml(res.error || 'Link expired.')}</p>
        </div>
      </div>
    `;
    return;
  }

  const { session, form } = res;
  const isEditingExisting = session.status === 'completed' || session.status === 'declined';
  const canEditExisting = isEditingExisting && form.status === 'active';

  function renderRecordedScreen() {
    const allQs = form.questions || [];
    const ansListHtml = allQs.map((q, i) => {
      const a = session.answers?.[q.id];
      const isSkipped = a === undefined || a === null || a === '' || (typeof a === 'object' && a.skipped);
      const val = isSkipped ? 'NA · Skipped' : (typeof a === 'object' ? (a.label || a.value || '') : String(a));
      return `
        <div class="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-neutral-800 last:border-0 text-left text-xs">
          <span class="${isSkipped ? 'text-slate-400 italic' : 'text-slate-500 dark:text-neutral-400 font-semibold'}">${i + 1}. ${escapeHtml(q.shortLabel || q.prompt)}</span>
          <span class="${isSkipped ? 'text-slate-400 italic text-[11px]' : 'font-bold text-slate-900 dark:text-white'} text-right">${escapeHtml(val)}</span>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="max-w-md mx-auto py-10">
        <div class="p-6 rounded-2xl bg-white dark:bg-neutral-950 border border-emerald-200 dark:border-emerald-900/70 text-center space-y-3 shadow-sm">
          <div class="w-12 h-12 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">${icon('check', 'w-7 h-7')}</div>
          <div>
            <h1 class="text-base font-extrabold text-emerald-800 dark:text-emerald-300">Consent Recorded</h1>
            <p class="mt-0.5 text-xs text-slate-600 dark:text-neutral-300"><strong>${escapeHtml(form.title)}</strong> · ${escapeHtml(session.student_name)} (${escapeHtml(session.class_name)})</p>
            <span class="mt-1.5 inline-block text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-200/70 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200">${escapeHtml(session.status)}</span>
          </div>
          ${allQs.length ? `<div class="p-3 rounded-xl bg-slate-50 dark:bg-black border border-slate-200/80 dark:border-neutral-800">${ansListHtml}</div>` : ''}
          ${canEditExisting ? `
            <button id="fb-reedit-btn" type="button" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors">
              ${icon('edit', 'w-4 h-4')} Edit Response
            </button>
          ` : form.status === 'closed' ? `
            <div class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-700 dark:text-rose-300 font-semibold inline-flex items-center justify-center gap-1.5 w-full">
              ${icon('lock', 'w-3.5 h-3.5')} This form is closed and no longer accepts edits.
            </div>
          ` : ''}
        </div>
      </div>
    `;
    container.querySelector('#fb-reedit-btn')?.addEventListener('click', () => {
      stepIdx = 0;
      renderStep();
    });
  }

  const answers = {};
  for (const [qid, val] of Object.entries(session.answers || {})) {
    if (val && typeof val === 'object' && val.skipped) continue;
    answers[qid] = val;
  }
  let stepIdx = 0;

  if (session.status === 'superseded') {
    container.innerHTML = `
      <div class="max-w-md mx-auto py-12">
        <div class="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
          <div class="w-12 h-12 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">${icon('check', 'w-7 h-7')}</div>
          <h1 class="text-base font-extrabold text-emerald-800 dark:text-emerald-300">Already Completed</h1>
          <p class="text-xs text-slate-600 dark:text-neutral-300">Consent for <strong>${escapeHtml(form.title)}</strong> (${escapeHtml(session.student_name)}) has already been submitted by another registered caregiver.</p>
        </div>
      </div>
    `;
    return;
  }

  if (isEditingExisting) {
    renderRecordedScreen();
    return;
  }

  if (form.status && form.status !== 'active') {
    container.innerHTML = `
      <div class="max-w-md mx-auto py-12">
        <div class="p-6 rounded-2xl bg-white dark:bg-neutral-950 border border-rose-200 dark:border-rose-900/70 text-center space-y-2.5 shadow-sm">
          <div class="w-12 h-12 mx-auto rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center">${icon('lock', 'w-6 h-6')}</div>
          <h1 class="text-base font-extrabold text-rose-700 dark:text-rose-300">Form Closed</h1>
          <p class="text-xs text-slate-600 dark:text-neutral-300"><strong>${escapeHtml(form.title)}</strong> is currently closed and is no longer accepting new responses or edits.</p>
          <p class="text-[11px] text-slate-400">Please contact ${escapeHtml(form.sender_label || 'the school office')} if you need assistance.</p>
        </div>
      </div>
    `;
    return;
  }

  function getApplicable() {
    return (form.questions || []).filter((q) => {
      if (!q.showIf || !q.showIf.questionId) return true;
      const prev = answers[q.showIf.questionId];
      const cmp = typeof prev === 'object' ? (prev.value || prev.label || '') : String(prev || '');
      return cmp.toLowerCase() === String(q.showIf.equals || '').toLowerCase();
    });
  }

  function renderStep() {
    const applicable = getApplicable();
    const maxTotal = Math.max((form.questions || []).length, applicable.length);
    const isReview = stepIdx >= applicable.length;
    const pct = Math.min(100, Math.round(((stepIdx + (isReview ? 0 : 0.5)) / Math.max(1, maxTotal)) * 100));

    container.innerHTML = `
      <div class="max-w-md mx-auto pt-4 space-y-3">
        <div class="p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h1 class="text-base font-extrabold leading-snug">${escapeHtml(form.title)}</h1>
              <p class="mt-0.5 text-[11px] text-slate-400">${escapeHtml(session.student_name)} (${escapeHtml(session.class_name)}) · ${escapeHtml(form.sender_label)}</p>
            </div>
            ${form.drive_file_url ? `
              <a href="${escapeHtml(form.drive_file_url)}" target="_blank" rel="noopener" title="${escapeHtml(form.drive_file_name)}"
                class="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 shrink-0">
                ${icon('clip', 'w-4 h-4')}
              </a>
            ` : ''}
          </div>
          <div class="mt-3 h-1.5 rounded-full bg-slate-100 dark:bg-neutral-900 overflow-hidden">
            <div class="h-full bg-emerald-500 transition-all" style="width:${isReview ? 100 : pct}%"></div>
          </div>
        </div>

        <div class="p-5 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 shadow-xs" id="fb-step-card"></div>
      </div>
    `;

    const card = document.getElementById('fb-step-card');
    if (isReview) {
      const allQs = form.questions || [];
      const applicableIds = new Set(applicable.map((q) => q.id));
      const summaryRows = allQs.map((q, i) => {
        const a = answers[q.id];
        const isSkipped = !applicableIds.has(q.id) || a === undefined || a === null || a === '' || (typeof a === 'object' && a.skipped);
        if (isSkipped) {
          return `
            <div class="p-2.5 rounded-xl bg-slate-50/40 dark:bg-black/40 border border-dashed border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-2 opacity-75">
              <span class="text-slate-400 italic font-medium flex items-center gap-1.5">
                <span class="w-4 h-4 rounded-full bg-slate-200 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400 text-[10px] font-bold flex items-center justify-center shrink-0">–</span>
                <span>${i + 1}. ${escapeHtml(q.shortLabel || q.prompt)}</span>
              </span>
              <span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-900 text-slate-400 dark:text-neutral-500 text-[10px] font-bold uppercase shrink-0" title="Skipped based on previous answers">NA · Skipped</span>
            </div>
          `;
        }
        const val = typeof a === 'object' ? (a.label || a.value || '') : String(a);
        return `
          <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-neutral-900/80 border border-emerald-200/70 dark:border-emerald-900/60 flex items-center justify-between gap-2">
            <span class="text-slate-600 dark:text-neutral-300 font-semibold flex items-center gap-1.5">
              <span class="text-emerald-600 dark:text-emerald-400 shrink-0">${icon('check', 'w-4 h-4')}</span>
              <span>${i + 1}. ${escapeHtml(q.shortLabel || q.prompt)}</span>
            </span>
            <span class="font-bold text-right text-slate-900 dark:text-white">${escapeHtml(val)}</span>
          </div>
        `;
      }).join('');

      card.innerHTML = `
        <h2 class="text-sm font-extrabold mb-3">Confirm Answers (${allQs.length}/${allQs.length})</h2>
        <div class="space-y-2 text-xs mb-4">${summaryRows}</div>
        <div class="flex gap-2">
          <button id="fb-edit-btn" type="button" class="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-neutral-700 text-xs font-bold">Edit</button>
          <button id="fb-submit-btn" type="button" class="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">${icon('check', 'w-4 h-4')} Submit</button>
        </div>
      `;
      card.querySelector('#fb-edit-btn')?.addEventListener('click', () => { stepIdx = 0; renderStep(); });
      card.querySelector('#fb-submit-btn')?.addEventListener('click', async () => {
        const btn = card.querySelector('#fb-submit-btn');
        btn.disabled = true; btn.textContent = 'Submitting...';
        const payloadAnswers = {};
        for (const q of allQs) {
          const a = answers[q.id];
          const isSkipped = !applicableIds.has(q.id) || a === undefined || a === null || a === '' || (typeof a === 'object' && a.skipped);
          payloadAnswers[q.id] = isSkipped ? { label: 'NA', value: 'NA', skipped: true } : a;
        }
        const r = await apiRequest(`/api/public/respond/${encodeURIComponent(token)}`, { method: 'POST', body: { answers: payloadAnswers, allow_edit: isEditingExisting } });
        if (r.ok) { showToast(isEditingExisting ? 'Response updated!' : 'Recorded!', 'success'); renderFallbackFormView(container, token); }
        else { btn.disabled = false; btn.textContent = 'Submit'; showToast(r.error || 'Failed', 'error'); }
      });
      return;
    }

    const q = applicable[stepIdx];
    const opts = Array.isArray(q.options) ? q.options : [];
    const isChoice = ['consent', 'buttons', 'list'].includes(q.type) && opts.length > 0;
    const prevVal = answers[q.id]?.label || answers[q.id]?.value || '';

    card.innerHTML = `
      <div class="text-[10px] font-bold uppercase text-slate-400 mb-1">${stepIdx + 1} / ${maxTotal}</div>
      <h2 class="text-sm sm:text-base font-bold mb-4">${escapeHtml(q.prompt)}</h2>
      ${isChoice ? `
        <div class="space-y-2">
          ${opts.map((o) => `
            <button type="button" data-choice="${escapeHtml(o.label || o)}"
              class="w-full text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-neutral-700 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/40 text-sm font-bold flex items-center justify-between transition-colors">
              <span>${escapeHtml(o.label || o)}</span>
              ${icon('chevRight', 'w-4 h-4 text-slate-400')}
            </button>
          `).join('')}
        </div>
      ` : `
        <div class="space-y-3">
          <input id="fb-q-input" type="${q.type === 'number' ? 'number' : q.type === 'date' ? 'date' : 'text'}" value="${escapeHtml(prevVal)}"
            placeholder="Your answer..."
            class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black text-sm" />
          <div class="flex justify-between gap-2">
            ${stepIdx > 0 ? `<button id="fb-back" type="button" class="p-2.5 rounded-xl border border-slate-300 dark:border-neutral-700">${icon('chevLeft', 'w-4 h-4')}</button>` : '<span></span>'}
            <button id="fb-next" type="button" class="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1">Next ${icon('chevRight', 'w-3.5 h-3.5')}</button>
          </div>
        </div>
      `}
    `;

    card.querySelectorAll('[data-choice]').forEach((b) => {
      b.addEventListener('click', () => {
        const val = b.getAttribute('data-choice');
        answers[q.id] = { label: val, value: val };
        stepIdx += 1;
        renderStep();
      });
    });

    card.querySelector('#fb-back')?.addEventListener('click', () => { stepIdx = Math.max(0, stepIdx - 1); renderStep(); });
    card.querySelector('#fb-next')?.addEventListener('click', () => {
      const val = card.querySelector('#fb-q-input')?.value?.trim() || '';
      if (!val) { showToast('Enter an answer.', 'warning'); return; }
      answers[q.id] = { label: val, value: val };
      stepIdx += 1;
      renderStep();
    });
  }

  renderStep();
}
