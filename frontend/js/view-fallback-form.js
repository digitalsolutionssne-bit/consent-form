// Public Tokenized Web Fallback Consent Form (One Question at a Time for Non-WhatsApp Caregivers)

import { apiRequest } from './api.js';
import { escapeHtml, showToast } from './ui.js';

export async function renderFallbackFormView(container, token) {
  container.innerHTML = `<div class="max-w-lg mx-auto py-16 text-center text-sm text-slate-400">Loading consent form...</div>`;
  const res = await apiRequest(`/api/public/respond/${encodeURIComponent(token)}`);
  if (!res.ok) {
    container.innerHTML = `
      <div class="max-w-lg mx-auto py-12">
        <div class="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-center">
          <h1 class="text-lg font-extrabold text-rose-700 dark:text-rose-300">Invalid Consent Link</h1>
          <p class="mt-2 text-xs text-rose-600 dark:text-rose-400">${escapeHtml(res.error || 'This link may have expired.')}</p>
        </div>
      </div>
    `;
    return;
  }

  const { session, form } = res;
  if (session.status === 'completed' || session.status === 'declined' || session.status === 'superseded') {
    container.innerHTML = `
      <div class="max-w-lg mx-auto py-12">
        <div class="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
          <div class="text-3xl">✅</div>
          <h1 class="text-lg font-extrabold text-emerald-800 dark:text-emerald-300">Response Already Recorded</h1>
          <p class="text-xs text-slate-600 dark:text-slate-300"><strong>${escapeHtml(form.title)}</strong> for <strong>${escapeHtml(session.student_name)}</strong> (${escapeHtml(session.class_name)}).</p>
          <p class="text-[11px] font-mono text-slate-500">Status: ${escapeHtml(session.status.toUpperCase())}</p>
        </div>
      </div>
    `;
    return;
  }

  const answers = { ...(session.answers || {}) };
  let stepIdx = 0;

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
    const isReview = stepIdx >= applicable.length;

    container.innerHTML = `
      <div class="max-w-lg mx-auto pt-4 space-y-4">
        <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div class="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Official School Consent Form</div>
          <h1 class="mt-1 text-xl font-extrabold">${escapeHtml(form.title)}</h1>
          <p class="mt-1 text-xs text-slate-500">${escapeHtml(form.sender_label)} • For: <strong>${escapeHtml(session.student_name)}</strong> (${escapeHtml(session.class_name)})</p>
          ${form.drive_file_url ? `
            <a href="${escapeHtml(form.drive_file_url)}" target="_blank" rel="noopener"
              class="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-bold border border-teal-200 dark:border-teal-800">
              📄 View Reference Document (${escapeHtml(form.drive_file_name)}) ↗
            </a>
          ` : ''}
        </div>

        <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm" id="fb-step-card"></div>
      </div>
    `;

    const card = document.getElementById('fb-step-card');
    if (isReview) {
      card.innerHTML = `
        <h2 class="text-sm font-extrabold mb-3">Review &amp; Confirm Your Consent</h2>
        <div class="space-y-2.5 text-xs mb-5">
          ${applicable.map((q, i) => {
            const a = answers[q.id];
            const val = typeof a === 'object' ? (a.label || a.value || '') : String(a ?? '—');
            return `<div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <div class="text-[11px] text-slate-400 font-bold">Q${i + 1}. ${escapeHtml(q.shortLabel || q.prompt)}</div>
              <div class="mt-0.5 font-bold">${escapeHtml(val)}</div>
            </div>`;
          }).join('')}
        </div>
        <div class="flex gap-2">
          <button id="fb-edit-btn" type="button" class="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold">Edit Answers</button>
          <button id="fb-submit-btn" type="button" class="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Confirm &amp; Submit</button>
        </div>
      `;
      card.querySelector('#fb-edit-btn')?.addEventListener('click', () => { stepIdx = 0; renderStep(); });
      card.querySelector('#fb-submit-btn')?.addEventListener('click', async () => {
        const btn = card.querySelector('#fb-submit-btn');
        btn.disabled = true; btn.textContent = 'Submitting...';
        const r = await apiRequest(`/api/public/respond/${encodeURIComponent(token)}`, { method: 'POST', body: { answers } });
        if (r.ok) {
          showToast('Consent recorded!', 'success');
          renderFallbackFormView(container, token);
        } else {
          btn.disabled = false; btn.textContent = 'Confirm & Submit';
          showToast(r.error || 'Submission failed', 'error');
        }
      });
      return;
    }

    const q = applicable[stepIdx];
    const opts = Array.isArray(q.options) ? q.options : [];
    const isChoice = ['consent', 'buttons', 'list'].includes(q.type) && opts.length > 0;
    const prevVal = answers[q.id]?.label || answers[q.id]?.value || '';

    card.innerHTML = `
      <div class="text-[11px] font-bold text-slate-400 mb-1">Question ${stepIdx + 1} of ${applicable.length}</div>
      <h2 class="text-base font-bold mb-4">${escapeHtml(q.prompt)}</h2>
      ${isChoice ? `
        <div class="space-y-2">
          ${opts.map((o) => `
            <button type="button" data-choice="${escapeHtml(o.label || o)}"
              class="w-full text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/40 text-sm font-bold transition-colors">
              ${escapeHtml(o.label || o)}
            </button>
          `).join('')}
        </div>
      ` : `
        <div class="space-y-3">
          <input id="fb-q-input" type="${q.type === 'number' ? 'number' : q.type === 'date' ? 'date' : 'text'}" value="${escapeHtml(prevVal)}"
            placeholder="Type your response..."
            class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm" />
          <div class="flex justify-between gap-2">
            ${stepIdx > 0 ? `<button id="fb-back" type="button" class="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold">Back</button>` : '<span></span>'}
            <button id="fb-next" type="button" class="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Next →</button>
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
      if (!val) { showToast('Please enter a response.', 'warning'); return; }
      answers[q.id] = { label: val, value: val };
      stepIdx += 1;
      renderStep();
    });
  }

  renderStep();
}
