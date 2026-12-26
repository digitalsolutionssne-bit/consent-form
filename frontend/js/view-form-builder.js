// Multi-Question Consent Form Builder + Live One-Question-at-a-Time WhatsApp Preview

import { apiRequest } from './api.js';
import { AppState } from './state.js';
import { customAlert, escapeHtml, showToast } from './ui.js';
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
        shortLabel: 'Consent Decision',
        prompt: 'Do you give consent for your child to participate in this activity?',
        options: ['Yes - I Consent', 'No - I Decline'],
        flagOnValues: ['No - I Decline'],
        showIf: null
      },
      {
        id: 'q2',
        type: 'buttons',
        shortLabel: 'Allergies / Medical',
        prompt: 'Does your child have any food allergies or medical conditions we should note?',
        options: ['No', 'Yes'],
        flagOnValues: ['Yes'],
        showIf: { questionId: 'q1', equals: 'Yes - I Consent' }
      },
      {
        id: 'q3',
        type: 'text',
        shortLabel: 'Medical Details',
        prompt: 'Please specify your child’s allergies, medication, or emergency notes.',
        options: [],
        flagIfNonEmpty: true,
        showIf: { questionId: 'q2', equals: 'Yes' }
      }
    ]
  };

  let previewStep = 0;

  container.innerHTML = `
    <div class="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight">Create Consent Form</h1>
        <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Attach reference files and configure one-question-at-a-time WhatsApp prompts.</p>
      </div>
      <div class="flex items-center gap-2">
        <button id="btn-save-draft" type="button" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold">Save Draft</button>
        <button id="btn-save-and-send" type="button" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm">Save &amp; 1-Click Send →</button>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- Left: Form Builder -->
      <div class="lg:col-span-7 space-y-4">
        <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 class="text-sm font-extrabold uppercase tracking-wider text-slate-400">1. Form Details &amp; Reference File</h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="sm:col-span-2">
              <label class="block text-xs font-bold mb-1">Consent Form Title *</label>
              <input id="fb-title" type="text" placeholder="e.g., Primary 4 Science Museum Field Trip"
                class="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Teacher / Sender Attribution *</label>
              <input id="fb-sender" type="text" value="${escapeHtml(draft.sender_label)}" placeholder="e.g., Ms. Tan (Class 4B)"
                class="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Response Deadline</label>
              <input id="fb-deadline" type="date"
                class="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Dual-Caregiver Rule</label>
              <select id="fb-dual" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold">
                <option value="either">Either Parent/Guardian (First locks form)</option>
                <option value="both">Both Registered Caregivers Required</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Dispatch Mode</label>
              <select id="fb-dispatch" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold">
                <option value="template_push">1-Click WhatsApp Push (Utility Template)</option>
                <option value="caregiver_link">Zero-Cost Caregiver Link (wa.me START)</option>
              </select>
            </div>
          </div>

          <!-- Reference File Upload -->
          <div class="pt-2 border-t border-slate-100 dark:border-slate-800">
            <label class="block text-xs font-bold mb-1.5">Reference Attachment (PDF / Image, max 10 MB — saved to Google Drive &amp; sent via WhatsApp)</label>
            <div class="flex flex-col sm:flex-row sm:items-center gap-2">
              <input id="fb-file" type="file" accept=".pdf,image/png,image/jpeg,image/webp" class="text-xs file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-emerald-50 dark:file:bg-emerald-950/60 file:text-emerald-700 dark:file:text-emerald-300 file:font-bold" />
              <span id="fb-file-status" class="text-xs text-slate-500">No file attached</span>
            </div>
          </div>
        </div>

        <!-- Questions Builder -->
        <div class="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-extrabold uppercase tracking-wider text-slate-400">2. Questions (Sent One at a Time)</h2>
            <button id="btn-add-q" type="button" class="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold">+ Add Question</button>
          </div>
          <div id="fb-questions-list" class="space-y-3"></div>
        </div>
      </div>

      <!-- Right: Live WhatsApp Chat Preview -->
      <div class="lg:col-span-5 lg:sticky lg:top-20">
        <div class="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <div class="px-4 py-3 bg-emerald-700 text-white flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center font-extrabold text-xs">SC</div>
              <div>
                <div class="text-xs font-extrabold">School Official WhatsApp</div>
                <div class="text-[10px] text-emerald-100">One-Question-at-a-Time Live Preview</div>
              </div>
            </div>
            <div class="flex items-center gap-1">
              <button id="prev-step-btn" type="button" class="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[11px] font-bold">◀</button>
              <button id="next-step-btn" type="button" class="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[11px] font-bold">▶</button>
            </div>
          </div>
          <div id="wa-live-preview" class="wa-preview-bg p-4 min-h-[340px] max-h-[480px] overflow-y-auto space-y-3 text-xs"></div>
        </div>
      </div>
    </div>
  `;

  function renderQuestions() {
    const qWrap = document.getElementById('fb-questions-list');
    qWrap.innerHTML = draft.questions.map((q, idx) => {
      const priorQs = draft.questions.slice(0, idx);
      const showOpts = ['consent', 'buttons', 'list'].includes(q.type);
      return `
        <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5" data-q-idx="${idx}">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">Question ${idx + 1}</span>
            <div class="flex items-center gap-1.5">
              <select data-q-type="${idx}" class="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold">
                <option value="consent" ${q.type === 'consent' ? 'selected' : ''}>Consent (Yes/No)</option>
                <option value="buttons" ${q.type === 'buttons' ? 'selected' : ''}>Reply Buttons (≤3)</option>
                <option value="list" ${q.type === 'list' ? 'selected' : ''}>Choice List (4–10)</option>
                <option value="text" ${q.type === 'text' ? 'selected' : ''}>Free Text</option>
                <option value="number" ${q.type === 'number' ? 'selected' : ''}>Number</option>
                <option value="date" ${q.type === 'date' ? 'selected' : ''}>Date</option>
                <option value="media" ${q.type === 'media' ? 'selected' : ''}>Photo / PDF Upload</option>
              </select>
              ${draft.questions.length > 1 ? `<button type="button" data-q-del="${idx}" class="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-bold">Remove</button>` : ''}
            </div>
          </div>

          <input type="text" data-q-label="${idx}" value="${escapeHtml(q.shortLabel)}" placeholder="Short column label (for Dashboard/CSV)"
            class="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold" />
          <textarea data-q-prompt="${idx}" rows="2" placeholder="Question prompt shown to caregiver in WhatsApp..."
            class="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">${escapeHtml(q.prompt)}</textarea>

          ${showOpts ? `
            <div>
              <label class="block text-[11px] font-semibold text-slate-500 mb-1">Options (comma-separated, max 20 chars each for buttons)</label>
              <input type="text" data-q-opts="${idx}" value="${escapeHtml((q.options || []).join(', '))}"
                class="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs" />
            </div>
          ` : ''}

          ${priorQs.length ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <select data-q-cond-id="${idx}" class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px]">
                <option value="">Always show question</option>
                ${priorQs.map((pq, pIdx) => `<option value="${escapeHtml(pq.id)}" ${q.showIf?.questionId === pq.id ? 'selected' : ''}>Only if Q${pIdx + 1} (${escapeHtml(pq.shortLabel)}) equals...</option>`).join('')}
              </select>
              <input type="text" data-q-cond-val="${idx}" value="${escapeHtml(q.showIf?.equals || '')}" placeholder="Matching answer (e.g. Yes)"
                class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] ${q.showIf?.questionId ? '' : 'opacity-50'}" />
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    qWrap.querySelectorAll('[data-q-type]').forEach((el) => el.addEventListener('change', (e) => {
      const i = Number(el.getAttribute('data-q-type'));
      draft.questions[i].type = e.target.value;
      if (e.target.value === 'consent' && !draft.questions[i].options.length) draft.questions[i].options = ['Yes, I Consent', 'No, I Decline'];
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
    qWrap.querySelectorAll('[data-q-cond-id]').forEach((el) => el.addEventListener('change', (e) => {
      const i = Number(el.getAttribute('data-q-cond-id'));
      draft.questions[i].showIf = e.target.value ? { questionId: e.target.value, equals: draft.questions[i].showIf?.equals || '' } : null;
      renderQuestions();
    }));
    qWrap.querySelectorAll('[data-q-cond-val]').forEach((el) => el.addEventListener('input', (e) => {
      const i = Number(el.getAttribute('data-q-cond-val'));
      if (draft.questions[i].showIf) draft.questions[i].showIf.equals = e.target.value;
    }));
    qWrap.querySelectorAll('[data-q-del]').forEach((el) => el.addEventListener('click', () => {
      draft.questions.splice(Number(el.getAttribute('data-q-del')), 1);
      previewStep = 0;
      renderQuestions();
      renderPreview();
    }));
  }

  function renderPreview() {
    const box = document.getElementById('wa-live-preview');
    const title = draft.title || 'Science Museum Field Trip';
    const sender = draft.sender_label || 'Ms. Tan (Class 4B)';
    const totalSteps = draft.questions.length + 2; // 0=Invite, 1..N=Questions, N+1=Confirm
    previewStep = Math.max(0, Math.min(previewStep, totalSteps - 1));

    if (previewStep === 0) {
      box.innerHTML = `
        <div class="wa-bubble-bot max-w-[90%] rounded-2xl rounded-tl-xs p-3 shadow-xs space-y-2">
          ${draft.drive_file_name ? `
            <div class="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center gap-2 text-[11px] font-bold">
              <span>📄</span><span class="truncate">${escapeHtml(draft.drive_file_name)}</span>
            </div>
          ` : ''}
          <p class="leading-relaxed">
            Hello <strong>Mrs. Lim</strong>,<br/>
            You have a new school consent form for <strong>Alex Lim</strong>:<br/><br/>
            <strong>${escapeHtml(title)}</strong><br/>
            From: ${escapeHtml(sender)}<br/>
            Deadline: ${escapeHtml(draft.deadline_date || 'As soon as possible')}
          </p>
          <div class="pt-2 border-t border-slate-200 dark:border-slate-700 text-center text-emerald-600 dark:text-emerald-400 font-bold">
            ▶ Start Form
          </div>
        </div>
        <div class="text-center text-[10px] text-slate-500">Step 1/${totalSteps}: Initial WhatsApp Invitation (tap ▶ above to preview questions)</div>
      `;
      return;
    }

    if (previewStep <= draft.questions.length) {
      const q = draft.questions[previewStep - 1];
      const opts = q.options || [];
      box.innerHTML = `
        <div class="wa-bubble-bot max-w-[92%] rounded-2xl rounded-tl-xs p-3 shadow-xs space-y-2">
          <div class="text-[11px] text-slate-500 dark:text-slate-400">
            <strong>(${previewStep}/${draft.questions.length}) ${escapeHtml(title)}</strong><br/>
            <em>${escapeHtml(sender)} • For: Alex Lim</em>
          </div>
          <p class="text-xs leading-relaxed">${escapeHtml(q.prompt || '(Question text)')}</p>
          ${['consent', 'buttons'].includes(q.type) ? `
            <div class="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-col gap-1.5">
              ${opts.slice(0, 3).map((o) => `<div class="py-1.5 text-center rounded-lg bg-slate-50 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 font-bold">${escapeHtml(o)}</div>`).join('')}
            </div>
          ` : q.type === 'list' ? `
            <div class="pt-2 border-t border-slate-200 dark:border-slate-700 text-center text-emerald-600 dark:text-emerald-400 font-bold">☰ Choose Option (${opts.length} choices)</div>
          ` : `
            <div class="text-[11px] italic text-slate-500">Caregiver replies directly in WhatsApp (${escapeHtml(q.type)})</div>
          `}
        </div>
        <div class="text-center text-[10px] text-slate-500">Step ${previewStep + 1}/${totalSteps}: Question ${previewStep} of ${draft.questions.length}</div>
      `;
      return;
    }

    box.innerHTML = `
      <div class="wa-bubble-bot max-w-[92%] rounded-2xl rounded-tl-xs p-3 shadow-xs space-y-2">
        <p class="font-bold">📋 Please Review Your Consent</p>
        <p class="text-[11px] text-slate-500">${escapeHtml(title)} — Student: <strong>Alex Lim</strong></p>
        <div class="space-y-1 text-[11px]">
          ${draft.questions.map((q, i) => `<div>${i + 1}. <strong>${escapeHtml(q.shortLabel)}:</strong> <em>(Caregiver answer)</em></div>`).join('')}
        </div>
        <div class="pt-2 border-t border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-1.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
          <div class="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800">Confirm &amp; Submit</div>
          <div class="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800">Edit Answers</div>
        </div>
      </div>
      <div class="text-center text-[10px] text-slate-500">Final Step: Mandatory Confirmation Gate before locking audit record</div>
    `;
  }

  document.getElementById('fb-title')?.addEventListener('input', (e) => { draft.title = e.target.value; renderPreview(); });
  document.getElementById('fb-sender')?.addEventListener('input', (e) => { draft.sender_label = e.target.value; renderPreview(); });
  document.getElementById('fb-deadline')?.addEventListener('change', (e) => { draft.deadline_date = e.target.value; renderPreview(); });
  document.getElementById('fb-dual')?.addEventListener('change', (e) => { draft.dual_caregiver_mode = e.target.value; });
  document.getElementById('fb-dispatch')?.addEventListener('change', (e) => { draft.dispatch_mode = e.target.value; });
  document.getElementById('prev-step-btn')?.addEventListener('click', () => { previewStep = Math.max(0, previewStep - 1); renderPreview(); });
  document.getElementById('next-step-btn')?.addEventListener('click', () => { previewStep = Math.min(draft.questions.length + 1, previewStep + 1); renderPreview(); });

  document.getElementById('btn-add-q')?.addEventListener('click', () => {
    const n = draft.questions.length + 1;
    draft.questions.push({
      id: `q${n}_${Date.now().toString(36).slice(-3)}`,
      type: 'text',
      shortLabel: `Question ${n}`,
      prompt: '',
      options: [],
      showIf: null
    });
    renderQuestions();
    renderPreview();
  });

  document.getElementById('fb-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      await customAlert('File Too Large', 'Reference attachments must be 10 MB or smaller.', 'error');
      e.target.value = '';
      return;
    }
    const statusEl = document.getElementById('fb-file-status');
    statusEl.textContent = `Uploading ${file.name} to Google Drive...`;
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
        statusEl.innerHTML = `<span class="text-emerald-600 dark:text-emerald-400 font-bold">✓ Uploaded to Drive</span> (SHA-256: <code class="font-mono">${escapeHtml(draft.file_sha256.slice(0, 12))}…</code>)`;
        renderPreview();
        showToast('Reference file saved to Google Drive.', 'success');
      } else {
        statusEl.textContent = `Upload failed: ${up.error || 'Check GAS setup'}`;
        showToast(up.error || 'Reference upload failed', 'error');
      }
    };
    reader.readAsDataURL(file);
  });

  async function saveForm(andSend) {
    if (!draft.title.trim()) {
      showToast('Please enter a Consent Form Title.', 'warning');
      return;
    }
    if (draft.questions.some((q) => !q.prompt.trim())) {
      showToast('Please fill in the prompt text for every question.', 'warning');
      return;
    }
    const deadlineAt = draft.deadline_date ? Math.floor(new Date(draft.deadline_date + 'T23:59:00+08:00').getTime() / 1000) : null;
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
        questions: draft.questions,
        status: andSend ? 'active' : 'draft'
      }
    });
    if (!res.ok) {
      await customAlert('Save Failed', res.error || 'Could not save form', 'error');
      return;
    }
    LiveSync.emit('forms', { id: res.id });
    showToast(`Form saved (code ${res.short_code}).`, 'success');
    if (andSend) {
      openSendFormModal(res.id, () => { window.location.hash = `#/forms/${encodeURIComponent(res.id)}`; });
    } else {
      window.location.hash = `#/forms/${encodeURIComponent(res.id)}`;
    }
  }

  document.getElementById('btn-save-draft')?.addEventListener('click', () => saveForm(false));
  document.getElementById('btn-save-and-send')?.addEventListener('click', () => saveForm(true));

  renderQuestions();
  renderPreview();
}
