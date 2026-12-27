// Streamlined Consent Form Builder + Compact Live WhatsApp Preview

import { apiRequest } from './api.js';
import { AppState } from './state.js';
import { customAlert, customConfirm, escapeHtml, icon, showToast } from './ui.js';
import { openSendFormModal } from './view-dashboard.js';
import { LiveSync } from './live-sync.js';

export function renderFormBuilder(container) {
  const draft = {
    title: '',
    sender_label: `${AppState.user?.name || 'Teacher'}${AppState.user?.department ? ' (' + AppState.user.department + ')' : ''}`,
    description: '',
    deadline_date: '',
    dual_caregiver_mode: 'either',
    dispatch_mode: 'template_push',
    drive_file_id: '',
    drive_file_url: '',
    drive_file_name: '',
    drive_file_mime: '',
    file_sha256: '',
    wa_media_id: '',
    wa_media_uploaded_at: 0,
    questions: [
      {
        id: 'q1',
        type: 'consent',
        shortLabel: 'Consent',
        prompt: 'Do you give consent for your child to participate in this activity?',
        options: ['Yes - I Consent', 'No - I Decline'],
        flagOnValues: ['No - I Decline'],
        showIf: null,
        showBranch: false
      },
      {
        id: 'q2',
        type: 'buttons',
        shortLabel: 'Allergies / Medical',
        prompt: 'Does your child have any food allergies or medical conditions we should note?',
        options: ['No', 'Yes'],
        flagOnValues: ['Yes'],
        showIf: { questionId: 'q1', equals: 'Yes - I Consent' },
        showBranch: true
      },
      {
        id: 'q3',
        type: 'text',
        shortLabel: 'Medical Details',
        prompt: 'Please specify allergies, medication, or emergency notes.',
        options: [],
        flagIfNonEmpty: true,
        showIf: { questionId: 'q2', equals: 'Yes' },
        showBranch: true
      }
    ]
  };

  let previewStep = 0;

  container.innerHTML = `
    <div class="mb-4 flex items-center justify-between gap-2">
      <h1 class="text-lg sm:text-xl font-extrabold tracking-tight">New Form</h1>
      <div class="flex items-center gap-1.5">
        <button id="btn-save-draft" type="button" title="Save Draft"
          class="px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-50 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('save', 'w-4 h-4')} <span>Draft</span>
        </button>
        <button id="btn-save-and-send" type="button" title="Save & Send via WhatsApp"
          class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5">
          ${icon('send', 'w-4 h-4')} <span>Save &amp; Send</span>
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <!-- Left: Compact Builder -->
      <div class="lg:col-span-7 space-y-3.5">
        <div class="p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 space-y-3">
          <input id="fb-title" type="text" placeholder="Form title (e.g., P4 Science Excursion) *"
            class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500" />

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input id="fb-sender" type="text" value="${escapeHtml(draft.sender_label)}" placeholder="Sender (e.g., Ms. Tan, 4B)" aria-label="Sender"
              class="px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <div class="relative">
              <input id="fb-deadline" type="date" aria-label="Deadline" title="Response deadline"
                class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
          </div>

          <!-- Compact Toggles + Attachment Chip -->
          <div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <div class="inline-flex rounded-xl bg-slate-100 dark:bg-neutral-900 p-0.5 font-bold" id="dual-toggle">
              <button type="button" data-dual="either" class="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-950 shadow-xs text-emerald-700 dark:text-emerald-400">Either Parent</button>
              <button type="button" data-dual="both" class="px-2.5 py-1 rounded-lg text-slate-500">Both</button>
            </div>
            <div class="inline-flex rounded-xl bg-slate-100 dark:bg-neutral-900 p-0.5 font-bold" id="mode-toggle">
              <button type="button" data-mode="template_push" class="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-950 shadow-xs text-emerald-700 dark:text-emerald-400">WA Push</button>
              <button type="button" data-mode="caregiver_link" class="px-2.5 py-1 rounded-lg text-slate-500">WA Link</button>
            </div>
            <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-slate-300 dark:border-neutral-700 hover:border-emerald-500 cursor-pointer font-bold text-slate-600 dark:text-neutral-300 transition-colors">
              ${icon('clip', 'w-3.5 h-3.5 text-emerald-600')}
              <span id="fb-file-status" class="truncate max-w-[160px]">Attach PDF / Image</span>
              <input id="fb-file" type="file" accept=".pdf,image/png,image/jpeg,image/webp" class="hidden" />
            </label>
          </div>
        </div>

        <!-- Questions -->
        <div class="p-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 space-y-2.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Questions (1 at a time)</span>
            <button id="btn-add-q" type="button" class="px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1">
              ${icon('plus', 'w-3.5 h-3.5')} Add
            </button>
          </div>
          <div id="fb-questions-list" class="space-y-2.5"></div>
        </div>
      </div>

      <!-- Right: Compact WhatsApp Chat Preview -->
      <div class="lg:col-span-5 lg:sticky lg:top-16">
        <div class="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-neutral-800 shadow-md bg-white dark:bg-neutral-950">
          <div class="px-3.5 py-2.5 bg-emerald-700 text-white flex items-center justify-between">
            <div class="flex items-center gap-2">
              <div class="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center font-extrabold text-[11px]">WA</div>
              <div class="text-xs font-extrabold">WhatsApp Preview</div>
            </div>
            <div class="flex items-center gap-1">
              <button id="prev-step-btn" type="button" title="Previous step" aria-label="Previous step" class="p-1 rounded-lg bg-white/15 hover:bg-white/25">${icon('chevLeft', 'w-4 h-4')}</button>
              <button id="next-step-btn" type="button" title="Next step" aria-label="Next step" class="p-1 rounded-lg bg-white/15 hover:bg-white/25">${icon('chevRight', 'w-4 h-4')}</button>
            </div>
          </div>
          <div id="wa-live-preview" class="wa-preview-bg p-3.5 min-h-[290px] max-h-[430px] overflow-y-auto space-y-2.5 text-xs"></div>
        </div>
      </div>
    </div>
  `;

  function renderQuestions() {
    const qWrap = document.getElementById('fb-questions-list');
    qWrap.innerHTML = draft.questions.map((q, idx) => {
      const priorQs = draft.questions.slice(0, idx);
      const showOpts = ['consent', 'buttons', 'list'].includes(q.type);
      const hasBranch = Boolean(q.showIf?.questionId) || q.showBranch;
      return `
        <div class="p-3 rounded-xl border border-slate-200 dark:border-neutral-800 bg-slate-50/70 dark:bg-black/80 space-y-2 transition-all" data-q-card="${idx}" data-q-idx="${idx}">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 flex-1 min-w-0">
              <button type="button" draggable="true" data-drag-handle="${idx}" title="Drag to reorder" aria-label="Drag to reorder question ${idx + 1}"
                class="p-1 -ml-1 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-grab active:cursor-grabbing touch-none shrink-0">
                ${icon('grip', 'w-4 h-4')}
              </button>
              <span class="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-[11px] font-extrabold flex items-center justify-center shrink-0">${idx + 1}</span>
              <input type="text" data-q-label="${idx}" value="${escapeHtml(q.shortLabel)}" placeholder="Short label" aria-label="Question label"
                class="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-bold" />
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <select data-q-type="${idx}" aria-label="Question type" class="px-2 py-1 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-bold">
                <option value="consent" ${q.type === 'consent' ? 'selected' : ''}>Consent</option>
                <option value="buttons" ${q.type === 'buttons' ? 'selected' : ''}>Buttons</option>
                <option value="list" ${q.type === 'list' ? 'selected' : ''}>List</option>
                <option value="text" ${q.type === 'text' ? 'selected' : ''}>Text</option>
                <option value="number" ${q.type === 'number' ? 'selected' : ''}>Number</option>
                <option value="date" ${q.type === 'date' ? 'selected' : ''}>Date</option>
                <option value="media" ${q.type === 'media' ? 'selected' : ''}>Upload</option>
              </select>
              ${priorQs.length ? `
                <button type="button" data-q-branch-toggle="${idx}" title="Conditional branching" aria-label="Toggle branching"
                  class="p-1.5 rounded-lg ${q.showIf?.questionId ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : 'text-slate-400 hover:bg-slate-200 dark:hover:bg-neutral-800'}">
                  ${icon('branch', 'w-3.5 h-3.5')}
                </button>
              ` : ''}
              ${draft.questions.length > 1 ? `
                <button type="button" data-q-del="${idx}" title="Remove question" aria-label="Remove question"
                  class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                  ${icon('trash', 'w-3.5 h-3.5')}
                </button>
              ` : ''}
            </div>
          </div>

          <textarea data-q-prompt="${idx}" rows="2" placeholder="Prompt sent to caregiver..."
            class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs">${escapeHtml(q.prompt)}</textarea>

          ${showOpts ? `
            <input type="text" data-q-opts="${idx}" value="${escapeHtml((q.options || []).join(', '))}" placeholder="Options (comma-separated)"
              class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs" />
          ` : ''}

          ${priorQs.length && hasBranch ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
              <select data-q-cond-id="${idx}" class="px-2 py-1 rounded-lg border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-[11px]">
                <option value="">Always show</option>
                ${priorQs.map((pq, pIdx) => `<option value="${escapeHtml(pq.id)}" ${q.showIf?.questionId === pq.id ? 'selected' : ''}>If Q${pIdx + 1} (${escapeHtml(pq.shortLabel)}) =</option>`).join('')}
              </select>
              <input type="text" data-q-cond-val="${idx}" value="${escapeHtml(q.showIf?.equals || '')}" placeholder="Answer value (e.g. Yes)"
                class="px-2 py-1 rounded-lg border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-[11px] ${q.showIf?.questionId ? '' : 'opacity-50'}" />
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    // Reorder logic with automatic invalid-branch detection & user confirmation modal
    async function attemptReorder(fromIdx, toIdx) {
      if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= draft.questions.length || toIdx >= draft.questions.length) {
        return;
      }
      const next = draft.questions.map((q) => ({ ...q, showIf: q.showIf ? { ...q.showIf } : null }));
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);

      const posById = {};
      const labelById = {};
      next.forEach((q, i) => {
        posById[q.id] = i;
        labelById[q.id] = q.shortLabel || `Q${i + 1}`;
      });

      const invalidList = [];
      next.forEach((q, i) => {
        if (!q.showIf || !q.showIf.questionId) return;
        const depIdx = posById[q.showIf.questionId];
        if (depIdx === undefined || depIdx >= i) {
          invalidList.push({
            question: q,
            label: q.shortLabel || `Q${i + 1}`,
            depLabel: labelById[q.showIf.questionId] || q.showIf.questionId
          });
        }
      });

      if (invalidList.length > 0) {
        const bulletLines = invalidList
          .map((item) => `• "${item.label}" (conditioned on "${item.depLabel}")`)
          .join('\n');
        const ok = await customConfirm(
          'Remove Invalid Branching?',
          `Moving this question breaks conditional branching that depends on an earlier question:\n\n${bulletLines}\n\nContinue reordering and automatically remove ${invalidList.length === 1 ? 'this branching rule' : 'these branching rules'}?`,
          'Reorder & Remove',
          true
        );
        if (!ok) return;
        for (const item of invalidList) {
          item.question.showIf = null;
          item.question.showBranch = false;
        }
        draft.questions = next;
        previewStep = 0;
        renderQuestions();
        renderPreview();
        showToast(`Reordered & removed ${invalidList.length} invalid branch${invalidList.length > 1 ? 'es' : ''}.`, 'warning');
        return;
      }

      draft.questions = next;
      previewStep = 0;
      renderQuestions();
      renderPreview();
      showToast('Question order updated.', 'success', 2000);
    }

    // Desktop HTML5 Drag & Drop + Mobile Touch Drag on Grip Handles
    let dragFromIdx = -1;
    let dropTargetIdx = -1;

    function clearDropIndicators() {
      qWrap.querySelectorAll('[data-q-card]').forEach((c) => {
        c.classList.remove('opacity-40', 'ring-2', 'ring-emerald-500', 'border-emerald-500');
      });
    }

    qWrap.querySelectorAll('[data-drag-handle]').forEach((handle) => {
      const idx = Number(handle.getAttribute('data-drag-handle'));
      const card = qWrap.querySelector(`[data-q-card="${idx}"]`);

      handle.addEventListener('dragstart', (e) => {
        dragFromIdx = idx;
        dropTargetIdx = idx;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
        if (card && e.dataTransfer.setDragImage) {
          e.dataTransfer.setDragImage(card, 24, 24);
        }
        setTimeout(() => card?.classList.add('opacity-40'), 0);
      });

      handle.addEventListener('dragend', () => {
        dragFromIdx = -1;
        dropTargetIdx = -1;
        clearDropIndicators();
      });

      // Touch drag support for mobile viewports
      handle.addEventListener('touchstart', (e) => {
        if (!e.touches?.length) return;
        dragFromIdx = idx;
        dropTargetIdx = idx;
        card?.classList.add('opacity-40');
      }, { passive: true });

      handle.addEventListener('touchmove', (e) => {
        if (dragFromIdx < 0 || !e.touches?.length) return;
        e.preventDefault();
        const touchY = e.touches[0].clientY;
        let hovered = dragFromIdx;
        qWrap.querySelectorAll('[data-q-card]').forEach((c) => {
          const rect = c.getBoundingClientRect();
          const cIdx = Number(c.getAttribute('data-q-card'));
          c.classList.remove('ring-2', 'ring-emerald-500');
          if (touchY >= rect.top && touchY <= rect.bottom) {
            hovered = cIdx;
            if (cIdx !== dragFromIdx) c.classList.add('ring-2', 'ring-emerald-500');
          }
        });
        dropTargetIdx = hovered;
      }, { passive: false });

      handle.addEventListener('touchend', () => {
        const from = dragFromIdx;
        const to = dropTargetIdx;
        dragFromIdx = -1;
        dropTargetIdx = -1;
        clearDropIndicators();
        if (from >= 0 && to >= 0 && from !== to) {
          attemptReorder(from, to);
        }
      });
    });

    qWrap.querySelectorAll('[data-q-card]').forEach((card) => {
      const targetIdx = Number(card.getAttribute('data-q-card'));
      card.addEventListener('dragover', (e) => {
        if (dragFromIdx < 0) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (targetIdx !== dragFromIdx) {
          card.classList.add('ring-2', 'ring-emerald-500');
        }
      });
      card.addEventListener('dragleave', () => {
        card.classList.remove('ring-2', 'ring-emerald-500');
      });
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = dragFromIdx >= 0 ? dragFromIdx : Number(e.dataTransfer.getData('text/plain'));
        dragFromIdx = -1;
        dropTargetIdx = -1;
        clearDropIndicators();
        if (!Number.isNaN(from) && from !== targetIdx) {
          attemptReorder(from, targetIdx);
        }
      });
    });

    qWrap.querySelectorAll('[data-q-type]').forEach((el) => el.addEventListener('change', (e) => {
      const i = Number(el.getAttribute('data-q-type'));
      draft.questions[i].type = e.target.value;
      if (e.target.value === 'consent' && !draft.questions[i].options.length) draft.questions[i].options = ['Yes - I Consent', 'No - I Decline'];
      if (e.target.value === 'buttons' && !draft.questions[i].options.length) draft.questions[i].options = ['Yes', 'No'];
      renderQuestions();
      renderPreview();
    }));
    qWrap.querySelectorAll('[data-q-label]').forEach((el) => el.addEventListener('input', (e) => {
      draft.questions[Number(el.getAttribute('data-q-label'))].shortLabel = e.target.value;
      renderPreview();
    }));
    qWrap.querySelectorAll('[data-q-prompt]').forEach((el) => el.addEventListener('input', (e) => {
      draft.questions[Number(el.getAttribute('data-q-prompt'))].prompt = e.target.value;
      renderPreview();
    }));
    qWrap.querySelectorAll('[data-q-opts]').forEach((el) => el.addEventListener('input', (e) => {
      draft.questions[Number(el.getAttribute('data-q-opts'))].options = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
      renderPreview();
    }));
    qWrap.querySelectorAll('[data-q-branch-toggle]').forEach((el) => el.addEventListener('click', () => {
      const i = Number(el.getAttribute('data-q-branch-toggle'));
      draft.questions[i].showBranch = !draft.questions[i].showBranch;
      renderQuestions();
    }));
    qWrap.querySelectorAll('[data-q-cond-id]').forEach((el) => el.addEventListener('change', (e) => {
      const i = Number(el.getAttribute('data-q-cond-id'));
      draft.questions[i].showIf = e.target.value ? { questionId: e.target.value, equals: draft.questions[i].showIf?.equals || '' } : null;
      renderQuestions();
    }));
    qWrap.querySelectorAll('[data-q-cond-val]').forEach((el) => el.addEventListener('input', (e) => {
      const i = Number(el.getAttribute('data-q-cond-val'));
      if (draft.questions[i].showIf) draft.questions[i].showIf.equals = e.target.value;
    }));
    qWrap.querySelectorAll('[data-q-del]').forEach((el) => el.addEventListener('click', async () => {
      const idx = Number(el.getAttribute('data-q-del'));
      const removed = draft.questions[idx];
      const dependents = draft.questions.filter((q, i) => i !== idx && q.showIf?.questionId === removed.id);
      if (dependents.length > 0) {
        const lines = dependents.map((q) => `• "${q.shortLabel || q.id}"`).join('\n');
        const ok = await customConfirm(
          'Remove Question & Dependent Branching?',
          `Deleting "${removed.shortLabel || 'this question'}" will also clear conditional branching on:\n\n${lines}\n\nContinue?`,
          'Remove',
          true
        );
        if (!ok) return;
        for (const dep of dependents) {
          dep.showIf = null;
          dep.showBranch = false;
        }
      }
      draft.questions.splice(idx, 1);
      previewStep = 0;
      renderQuestions();
      renderPreview();
    }));
  }

  function renderPreview() {
    const box = document.getElementById('wa-live-preview');
    const title = draft.title || 'Science Excursion';
    const sender = draft.sender_label || 'Ms. Tan (4B)';
    const totalSteps = draft.questions.length + 2;
    previewStep = Math.max(0, Math.min(previewStep, totalSteps - 1));
    const dots = Array.from({ length: totalSteps }, (_, i) =>
      `<span class="w-1.5 h-1.5 rounded-full ${i === previewStep ? 'bg-emerald-600' : 'bg-slate-400/50'}"></span>`
    ).join('');

    let bubbleHtml = '';
    if (previewStep === 0) {
      bubbleHtml = `
        <div class="wa-bubble-bot max-w-[92%] rounded-2xl rounded-tl-xs p-3 shadow-xs space-y-2">
          ${draft.drive_file_name ? `<div class="p-2 rounded-xl bg-slate-100 dark:bg-neutral-900 flex items-center gap-1.5 text-[11px] font-bold">${icon('pdf', 'w-3.5 h-3.5 text-teal-600')} <span class="truncate">${escapeHtml(draft.drive_file_name)}</span></div>` : ''}
          <p class="leading-relaxed"><strong>${escapeHtml(title)}</strong><br/>From: ${escapeHtml(sender)} · For: <strong>Alex Lim</strong></p>
          <div class="pt-2 border-t border-slate-200 dark:border-neutral-700 text-center text-emerald-600 dark:text-emerald-400 font-bold">Start Form</div>
        </div>
      `;
    } else if (previewStep <= draft.questions.length) {
      const q = draft.questions[previewStep - 1];
      const opts = q.options || [];
      bubbleHtml = `
        <div class="wa-bubble-bot max-w-[92%] rounded-2xl rounded-tl-xs p-3 shadow-xs space-y-2">
          <div class="text-[11px] text-slate-500"><strong>(${previewStep}/${draft.questions.length}) ${escapeHtml(title)}</strong> · Alex Lim</div>
          <p class="leading-relaxed">${escapeHtml(q.prompt || '(Question prompt)')}</p>
          ${['consent', 'buttons'].includes(q.type) ? `
            <div class="pt-2 border-t border-slate-200 dark:border-neutral-700 flex flex-col gap-1">
              ${opts.slice(0, 3).map((o) => `<div class="py-1.5 text-center rounded-lg bg-slate-50 dark:bg-neutral-900 text-emerald-600 dark:text-emerald-400 font-bold">${escapeHtml(o)}</div>`).join('')}
            </div>
          ` : `<div class="text-[11px] italic text-slate-400">Caregiver replies (${escapeHtml(q.type)})</div>`}
        </div>
      `;
    } else {
      bubbleHtml = `
        <div class="wa-bubble-bot max-w-[92%] rounded-2xl rounded-tl-xs p-3 shadow-xs space-y-2">
          <p class="font-bold">Review &amp; Confirm</p>
          <div class="space-y-1 text-[11px]">${draft.questions.map((q, i) => `<div>${i + 1}. <strong>${escapeHtml(q.shortLabel)}:</strong> …</div>`).join('')}</div>
          <div class="pt-2 border-t border-slate-200 dark:border-neutral-700 grid grid-cols-2 gap-1.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
            <div class="py-1.5 rounded-lg bg-slate-50 dark:bg-neutral-900">Confirm</div>
            <div class="py-1.5 rounded-lg bg-slate-50 dark:bg-neutral-900">Edit</div>
          </div>
        </div>
      `;
    }

    box.innerHTML = `${bubbleHtml}<div class="flex justify-center gap-1.5 pt-2">${dots}</div>`;
  }

  document.getElementById('fb-title')?.addEventListener('input', (e) => { draft.title = e.target.value; renderPreview(); });
  document.getElementById('fb-sender')?.addEventListener('input', (e) => { draft.sender_label = e.target.value; renderPreview(); });
  document.getElementById('fb-deadline')?.addEventListener('change', (e) => { draft.deadline_date = e.target.value; renderPreview(); });
  document.getElementById('prev-step-btn')?.addEventListener('click', () => { previewStep = Math.max(0, previewStep - 1); renderPreview(); });
  document.getElementById('next-step-btn')?.addEventListener('click', () => { previewStep = Math.min(draft.questions.length + 1, previewStep + 1); renderPreview(); });

  document.getElementById('dual-toggle')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dual]');
    if (!b) return;
    draft.dual_caregiver_mode = b.getAttribute('data-dual');
    document.querySelectorAll('#dual-toggle button').forEach((x) => {
      x.className = x === b ? 'px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-950 shadow-xs text-emerald-700 dark:text-emerald-400' : 'px-2.5 py-1 rounded-lg text-slate-500';
    });
  });

  document.getElementById('mode-toggle')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    draft.dispatch_mode = b.getAttribute('data-mode');
    document.querySelectorAll('#mode-toggle button').forEach((x) => {
      x.className = x === b ? 'px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-950 shadow-xs text-emerald-700 dark:text-emerald-400' : 'px-2.5 py-1 rounded-lg text-slate-500';
    });
  });

  document.getElementById('btn-add-q')?.addEventListener('click', () => {
    const n = draft.questions.length + 1;
    draft.questions.push({ id: `q${n}_${Date.now().toString(36).slice(-3)}`, type: 'text', shortLabel: `Q${n}`, prompt: '', options: [], showIf: null, showBranch: false });
    renderQuestions();
    renderPreview();
  });

  document.getElementById('fb-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      await customAlert('File Too Large', 'Max attachment size is 10 MB.', 'error');
      e.target.value = '';
      return;
    }
    const statusEl = document.getElementById('fb-file-status');
    statusEl.textContent = 'Uploading...';
    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = String(reader.result || '').split(',')[1] || '';
      const up = await apiRequest('/api/forms/upload-reference', {
        method: 'POST',
        body: { fileName: file.name, mimeType: file.type || 'application/pdf', base64Data }
      });
      if (up.ok) {
        draft.drive_file_id = up.driveFileId || '';
        draft.drive_file_url = up.driveFileUrl || '';
        draft.drive_file_name = up.fileName || file.name;
        draft.drive_file_mime = up.mimeType || file.type;
        draft.file_sha256 = up.fileSha256 || '';
        draft.wa_media_id = up.waMediaId || '';
        draft.wa_media_uploaded_at = up.waMediaUploadedAt || 0;
        statusEl.textContent = draft.drive_file_name;
        statusEl.className = 'truncate max-w-[160px] text-emerald-600 dark:text-emerald-400';
        renderPreview();
        showToast('Attached to Drive.', 'success');
      } else {
        statusEl.textContent = 'Attach PDF / Image';
        showToast(up.error || 'Upload failed', 'error');
      }
    };
    reader.readAsDataURL(file);
  });

  async function saveForm(andSend) {
    if (!draft.title.trim()) { showToast('Enter a form title.', 'warning'); return; }
    if (draft.questions.some((q) => !q.prompt.trim())) { showToast('Fill every question prompt.', 'warning'); return; }
    const deadlineAt = draft.deadline_date ? Math.floor(new Date(draft.deadline_date + 'T23:59:00+08:00').getTime() / 1000) : null;
    const cleanQuestions = draft.questions.map(({ showBranch, ...q }) => q);
    const res = await apiRequest('/api/forms', {
      method: 'POST',
      body: {
        title: draft.title.trim(),
        sender_label: draft.sender_label.trim(),
        description: draft.description,
        deadline_at: deadlineAt,
        dual_caregiver_mode: draft.dual_caregiver_mode,
        dispatch_mode: draft.dispatch_mode,
        drive_file_id: draft.drive_file_id,
        drive_file_url: draft.drive_file_url,
        drive_file_name: draft.drive_file_name,
        drive_file_mime: draft.drive_file_mime,
        file_sha256: draft.file_sha256,
        wa_media_id: draft.wa_media_id,
        wa_media_uploaded_at: draft.wa_media_uploaded_at,
        questions: cleanQuestions,
        status: andSend ? 'active' : 'draft'
      }
    });
    if (!res.ok) { await customAlert('Save Failed', res.error || 'Could not save form', 'error'); return; }
    LiveSync.emit('forms', { id: res.id });
    showToast(`Saved (${res.short_code}).`, 'success');
    if (andSend) openSendFormModal(res.id, () => { window.location.hash = `#/forms/${encodeURIComponent(res.id)}`; });
    else window.location.hash = `#/forms/${encodeURIComponent(res.id)}`;
  }

  document.getElementById('btn-save-draft')?.addEventListener('click', () => saveForm(false));
  document.getElementById('btn-save-and-send')?.addEventListener('click', () => saveForm(true));

  renderQuestions();
  renderPreview();
}
