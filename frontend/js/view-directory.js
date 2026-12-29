// Streamlined School Directory (People & Groups)
// Includes Bulk Excel (.xlsx) 2-Step Template Download & Preview Import, Full Edit & Unlimited Caregivers per Student

import { apiRequest } from './api.js';
import { AppState } from './state.js';
import { customConfirm, escapeHtml, icon, openCustomModal, showToast } from './ui.js';
import { LiveSync } from './live-sync.js';
import { parsePeopleSpreadsheetFile } from './xlsx-helper.js';

export async function renderDirectoryView(container) {
  container.innerHTML = `
    <div class="mb-5 flex flex-wrap items-center justify-between gap-2.5">
      <h1 class="text-lg sm:text-xl font-extrabold tracking-tight">People</h1>
      <div class="flex flex-wrap items-center gap-2">
        <button id="btn-import-excel" type="button" title="Bulk Import via Excel (.xlsx)" aria-label="Bulk Excel Import"
          class="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          ${icon('sheet', 'w-4 h-4')} <span>Excel Import</span>
        </button>
        <button id="btn-new-group" type="button" title="New Group" aria-label="New Group"
          class="px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-50 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          ${icon('folderPlus', 'w-4 h-4')} <span>Group</span>
        </button>
        <button id="btn-add-student" type="button" title="Add Student" aria-label="Add Student"
          class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 transition-colors">
          ${icon('userPlus', 'w-4 h-4')} <span>Add</span>
        </button>
      </div>
    </div>

    <div id="dir-summary" class="grid grid-cols-3 gap-3 mb-5"></div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-8 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 overflow-hidden">
        <div class="p-3.5 sm:p-4 border-b border-slate-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2.5">
          <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Students</span>
          <input id="dir-search" type="search" placeholder="Search name, class, or phone..." aria-label="Search students"
            class="px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 dark:bg-neutral-900/80 text-[10px] uppercase text-slate-400">
              <tr>
                <th class="px-4 py-3 font-bold">Student</th>
                <th class="px-4 py-3 font-bold">Class</th>
                <th class="px-4 py-3 font-bold">Caregivers</th>
                <th class="px-4 py-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody id="dir-students-tbody" class="divide-y divide-slate-100 dark:divide-neutral-800">
              <tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">Loading...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="lg:col-span-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 overflow-hidden">
        <div class="p-3.5 sm:p-4 border-b border-slate-200 dark:border-neutral-800">
          <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Groups</span>
        </div>
        <div id="dir-groups-list" class="p-3.5 space-y-2.5 text-xs">Loading...</div>
      </div>
    </div>
  `;

  const res = await apiRequest('/api/directory');
  if (!res.ok) { showToast(res.error || 'Could not load directory', 'error'); return; }

  AppState.directory = {
    students: res.students || [],
    caregivers: res.caregivers || [],
    links: res.links || [],
    groups: res.groups || [],
    groupMembers: res.groupMembers || []
  };

  const cgById = Object.fromEntries(AppState.directory.caregivers.map((c) => [c.id, c]));
  const childrenPerCg = {};
  for (const l of AppState.directory.links) childrenPerCg[l.caregiver_id] = (childrenPerCg[l.caregiver_id] || 0) + 1;

  document.getElementById('dir-summary').innerHTML = [
    ['Students', AppState.directory.students.length],
    ['Caregivers', AppState.directory.caregivers.length],
    ['Groups', AppState.directory.groups.length]
  ].map(([lbl, val]) => `
    <div class="p-3.5 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 text-center">
      <div class="text-lg sm:text-xl font-extrabold leading-none">${val}</div>
      <div class="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">${lbl}</div>
    </div>
  `).join('');

  function openExcelImportModal() {
    let parsedRecords = [];
    let parsedWarnings = [];
    let skippedSamples = 0;
    let uploadedFileName = '';

    openCustomModal({
      id: 'excelImportModal',
      title: 'Bulk People Import via Excel (.xlsx)',
      maxWidth: 'max-w-lg',
      bodyHtml: `
        <div class="space-y-4 text-xs">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              ${icon('sheet', 'w-5 h-5')}
            </div>
            <div class="text-slate-500 dark:text-neutral-400 leading-relaxed">
              Download the formatted Excel template, fill in students &amp; caregivers (hover column headers for tips), and upload it back to preview and import.
            </div>
          </div>

          <!-- STEP 1 · DOWNLOAD TEMPLATE -->
          <div class="p-4 rounded-2xl border border-slate-200 dark:border-neutral-800 bg-slate-50/70 dark:bg-black/70 space-y-3">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              STEP 1 &middot; DOWNLOAD TEMPLATE
            </div>
            <p class="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
              Includes <strong>People Import</strong> sheet (with header guide notes, Text-formatted phone columns, and role dropdowns) plus a <strong>Quick Guide</strong> tab.
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <a href="./assets/ConsentForm_People_Template.xlsx" download="ConsentForm_People_Template.xlsx" id="btn-download-xlsx-tpl"
                class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs transition-colors">
                ${icon('download', 'w-4 h-4')}
                <span>Download Excel Template</span>
              </a>
            </div>
          </div>

          <!-- STEP 2 · UPLOAD FILLED EXCEL -->
          <div class="p-4 rounded-2xl border border-slate-200 dark:border-neutral-800 bg-slate-50/70 dark:bg-black/70 space-y-3">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              STEP 2 &middot; UPLOAD FILLED EXCEL
            </div>
            <p class="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
              Upload your saved <code class="font-mono">.xlsx</code> (or <code class="font-mono">.csv</code>) file to preview &amp; import.
            </p>
            <div class="flex flex-wrap items-center gap-2.5">
              <label class="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:border-emerald-500 text-slate-800 dark:text-neutral-100 text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors">
                <span class="text-emerald-600 dark:text-emerald-400">${icon('upload', 'w-4 h-4')}</span>
                <span>Upload Filled Excel</span>
                <input id="xlsx-file-input" type="file" accept=".xlsx,.csv" class="hidden" />
              </label>
              <span id="xlsx-file-name" class="text-[11px] text-slate-500 dark:text-neutral-400 break-all"></span>
            </div>

            <div id="xlsx-preview-area" class="hidden space-y-2.5 pt-2 border-t border-slate-200 dark:border-neutral-800"></div>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-semibold">Cancel</button>
        <button type="button" id="btn-confirm-xlsx-import" disabled
          class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          ${icon('upload', 'w-3.5 h-3.5')} <span id="xlsx-import-btn-label">Import 0 People</span>
        </button>
      `,
      onMount: (overlay, close) => {
        const fileInput = overlay.querySelector('#xlsx-file-input');
        const fileNameEl = overlay.querySelector('#xlsx-file-name');
        const previewEl = overlay.querySelector('#xlsx-preview-area');
        const importBtn = overlay.querySelector('#btn-confirm-xlsx-import');
        const importLbl = overlay.querySelector('#xlsx-import-btn-label');

        function renderPreview() {
          const count = parsedRecords.length;
          const totalCgs = parsedRecords.reduce((sum, r) => sum + (r.caregivers?.length || 0), 0);
          importBtn.disabled = count === 0;
          importLbl.textContent = `Import ${count} ${count === 1 ? 'Person' : 'People'}`;

          previewEl.classList.remove('hidden');
          previewEl.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span class="font-bold text-emerald-700 dark:text-emerald-300">
                Ready: ${count} student${count === 1 ? '' : 's'} · ${totalCgs} caregiver${totalCgs === 1 ? '' : 's'}
              </span>
              ${skippedSamples > 0 ? `<span class="text-slate-400">${skippedSamples} sample row${skippedSamples === 1 ? '' : 's'} auto-skipped</span>` : ''}
            </div>

            ${parsedWarnings.length ? `
              <div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] space-y-1">
                <div class="font-bold">Heads-up (${parsedWarnings.length}):</div>
                ${parsedWarnings.slice(0, 5).map((w) => `<div class="break-words">• ${escapeHtml(w)}</div>`).join('')}
                ${parsedWarnings.length > 5 ? `<div class="italic">...and ${parsedWarnings.length - 5} more note(s).</div>` : ''}
              </div>
            ` : ''}

            ${count > 0 ? `
              <div class="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 divide-y divide-slate-100 dark:divide-neutral-800 text-[11px]">
                ${parsedRecords.slice(0, 20).map((r) => `
                  <div class="px-3 py-2 space-y-0.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-bold text-slate-900 dark:text-white">${escapeHtml(r.student_name)}</span>
                      <span class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-900 font-bold text-[10px]">${escapeHtml(r.class_name)}${r.grade ? ' · ' + escapeHtml(r.grade) : ''}</span>
                      ${r.groups.map((g) => `<span class="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-[10px] font-semibold">${escapeHtml(g)}</span>`).join('')}
                    </div>
                    <div class="text-slate-500 dark:text-neutral-400 break-words">
                      ${r.caregivers.length
                        ? r.caregivers.map((c) => `${escapeHtml(c.full_name)} (${escapeHtml(c.phone)})`).join(' · ')
                        : '<span class="text-amber-600">No caregiver phone listed</span>'}
                    </div>
                  </div>
                `).join('')}
                ${count > 20 ? `<div class="px-3 py-2 text-center text-slate-400 font-semibold">+ ${count - 20} more student(s) ready to import</div>` : ''}
              </div>
            ` : `
              <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                No importable rows found. Fill in your students below the header row (and remove "(Sample)" from any edited sample rows).
              </div>
            `}
          `;
        }

        fileInput?.addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          uploadedFileName = file.name;
          fileNameEl.textContent = `Reading ${uploadedFileName}...`;
          try {
            const parsed = await parsePeopleSpreadsheetFile(file);
            parsedRecords = parsed.records || [];
            parsedWarnings = parsed.warnings || [];
            skippedSamples = parsed.skippedSamples || 0;
            fileNameEl.textContent = uploadedFileName;
            renderPreview();
          } catch (err) {
            parsedRecords = [];
            parsedWarnings = [err?.message || 'Could not read Excel file.'];
            fileNameEl.textContent = uploadedFileName;
            renderPreview();
          }
        });

        importBtn?.addEventListener('click', async () => {
          if (!parsedRecords.length) return;
          importBtn.disabled = true;
          importLbl.textContent = 'Importing...';
          const r = await apiRequest('/api/directory/import', {
            method: 'POST',
            body: { rows: parsedRecords }
          });
          if (r.ok) {
            close();
            LiveSync.emit('directory');
            const summaryParts = [];
            if (r.importedStudents) summaryParts.push(`${r.importedStudents} added`);
            if (r.updatedStudents) summaryParts.push(`${r.updatedStudents} updated`);
            if (r.linkedCaregivers) summaryParts.push(`${r.linkedCaregivers} caregiver link(s)`);
            showToast(`Imported cleanly: ${summaryParts.join(', ') || 'done'}.`, 'success', 4500);
            renderDirectoryView(container);
          } else {
            importBtn.disabled = false;
            importLbl.textContent = `Import ${parsedRecords.length} People`;
            showToast(r.error || 'Import failed', 'error');
          }
        });
      }
    });
  }

  function openStudentModal(existingStudent = null) {
    const isEdit = Boolean(existingStudent);
    const initialCaregivers = isEdit
      ? AppState.directory.links
          .filter((l) => l.student_id === existingStudent.id)
          .sort((a, b) => Number(b.is_primary || 0) - Number(a.is_primary || 0))
          .map((l) => {
            const c = cgById[l.caregiver_id];
            return c ? { caregiver_id: c.id, full_name: c.full_name || '', phone: c.phone_e164 || '', relationship: l.relationship || '' } : null;
          })
          .filter(Boolean)
      : [{ caregiver_id: '', full_name: '', phone: '', relationship: 'Parent' }];

    if (initialCaregivers.length === 0) {
      initialCaregivers.push({ caregiver_id: '', full_name: '', phone: '', relationship: 'Parent' });
    }

    const cgList = initialCaregivers.map((c) => ({ ...c }));

    openCustomModal({
      id: 'studentEditModal',
      title: isEdit ? 'Edit Student & Caregivers' : 'Add Student',
      maxWidth: 'max-w-lg',
      bodyHtml: `
        <div class="space-y-4 text-xs">
          ${!isEdit ? `
            <div class="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span class="text-emerald-800 dark:text-emerald-200 font-semibold">Adding multiple students at once?</span>
              <button type="button" id="btn-switch-to-excel" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1">
                ${icon('sheet', 'w-3.5 h-3.5')} Use Excel Template
              </button>
            </div>
          ` : ''}

          <div class="grid grid-cols-2 gap-2.5">
            <input id="stu-name" type="text" value="${escapeHtml(existingStudent?.full_name || '')}" placeholder="Student name *"
              class="col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black font-semibold" />
            <input id="stu-class" type="text" value="${escapeHtml(existingStudent?.class_name || '')}" placeholder="Class (e.g. 4B) *"
              class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
            <input id="stu-grade" type="text" value="${escapeHtml(existingStudent?.grade || '')}" placeholder="Level (e.g. P4)"
              class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
          </div>

          <div class="pt-3 border-t border-slate-200 dark:border-neutral-800 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Caregivers (WhatsApp)</span>
              <button type="button" id="btn-add-cg-row"
                class="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 font-bold inline-flex items-center gap-1">
                ${icon('plus', 'w-3.5 h-3.5')} Caregiver
              </button>
            </div>
            <div id="cg-rows-wrap" class="space-y-2"></div>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-semibold">Cancel</button>
        <button type="button" id="save-stu-btn" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('save', 'w-3.5 h-3.5')} ${isEdit ? 'Update' : 'Save'}
        </button>
      `,
      onMount: (overlay, close) => {
        overlay.querySelector('#btn-switch-to-excel')?.addEventListener('click', () => {
          close();
          openExcelImportModal();
        });

        const wrap = overlay.querySelector('#cg-rows-wrap');

        function renderCgRows() {
          wrap.innerHTML = cgList.map((c, idx) => `
            <div class="p-2.5 rounded-xl border border-slate-200 dark:border-neutral-800 bg-slate-50/70 dark:bg-black/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2" data-cg-row="${idx}">
              <input type="text" data-cg-name="${idx}" value="${escapeHtml(c.full_name)}" placeholder="Name (e.g. Mrs. Tan)"
                class="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs" />
              <input type="tel" data-cg-phone="${idx}" value="${escapeHtml(c.phone)}" placeholder="+65 9123 4567"
                class="sm:w-36 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono" />
              <div class="flex items-center gap-1.5">
                <input type="text" data-cg-rel="${idx}" value="${escapeHtml(c.relationship)}" placeholder="Role"
                  class="flex-1 sm:w-24 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs" />
                <button type="button" data-cg-del="${idx}" title="Remove caregiver" aria-label="Remove caregiver"
                  class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0">
                  ${icon('trash', 'w-3.5 h-3.5')}
                </button>
              </div>
            </div>
          `).join('');

          wrap.querySelectorAll('[data-cg-name]').forEach((el) => el.addEventListener('input', (e) => {
            cgList[Number(el.getAttribute('data-cg-name'))].full_name = e.target.value;
          }));
          wrap.querySelectorAll('[data-cg-phone]').forEach((el) => el.addEventListener('input', (e) => {
            cgList[Number(el.getAttribute('data-cg-phone'))].phone = e.target.value;
          }));
          wrap.querySelectorAll('[data-cg-rel]').forEach((el) => el.addEventListener('input', (e) => {
            cgList[Number(el.getAttribute('data-cg-rel'))].relationship = e.target.value;
          }));
          wrap.querySelectorAll('[data-cg-del]').forEach((el) => el.addEventListener('click', () => {
            cgList.splice(Number(el.getAttribute('data-cg-del')), 1);
            renderCgRows();
          }));
        }

        renderCgRows();

        overlay.querySelector('#btn-add-cg-row')?.addEventListener('click', () => {
          cgList.push({ caregiver_id: '', full_name: '', phone: '', relationship: 'Caregiver' });
          renderCgRows();
        });

        overlay.querySelector('#save-stu-btn')?.addEventListener('click', async () => {
          const fullName = overlay.querySelector('#stu-name').value.trim();
          const className = overlay.querySelector('#stu-class').value.trim();
          if (!fullName || !className) {
            showToast('Student name and class are required.', 'warning');
            return;
          }
          const caregivers = cgList
            .filter((c) => String(c.phone || '').trim())
            .map((c) => ({
              caregiver_id: c.caregiver_id || '',
              full_name: String(c.full_name || '').trim() || 'Parent',
              phone: String(c.phone || '').trim(),
              relationship: String(c.relationship || '').trim() || 'Caregiver'
            }));

          const btn = overlay.querySelector('#save-stu-btn');
          btn.disabled = true;
          const r = await apiRequest('/api/directory/students', {
            method: 'POST',
            body: {
              id: existingStudent?.id || undefined,
              full_name: fullName,
              class_name: className,
              grade: overlay.querySelector('#stu-grade').value.trim(),
              caregivers
            }
          });
          if (r.ok) {
            close();
            LiveSync.emit('directory');
            showToast(isEdit ? 'Student updated.' : 'Student added.', 'success');
            renderDirectoryView(container);
          } else {
            btn.disabled = false;
            showToast(r.error || 'Save failed', 'error');
          }
        });
      }
    });
  }

  let q = '';
  function renderStudents() {
    const tbody = document.getElementById('dir-students-tbody');
    const list = AppState.directory.students.filter((st) => {
      if (!q) return true;
      const cgLinks = AppState.directory.links.filter((l) => l.student_id === st.id).map((l) => cgById[l.caregiver_id]);
      return `${st.full_name} ${st.class_name} ${st.grade || ''} ${cgLinks.map((c) => `${c?.full_name} ${c?.phone_e164}`).join(' ')}`.toLowerCase().includes(q);
    });
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">No students yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = list.map((st) => {
      const cgs = AppState.directory.links
        .filter((l) => l.student_id === st.id)
        .sort((a, b) => Number(b.is_primary || 0) - Number(a.is_primary || 0))
        .map((l) => ({ ...cgById[l.caregiver_id], relationship: l.relationship }))
        .filter((c) => c && c.id);
      return `
        <tr class="hover:bg-slate-50/70 dark:hover:bg-neutral-900/60">
          <td class="px-4 py-3 font-bold align-top break-words">${escapeHtml(st.full_name)}</td>
          <td class="px-4 py-3 align-top">
            <span class="inline-flex px-2 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-900 font-bold text-[11px]">${escapeHtml(st.class_name)}</span>
            ${st.grade ? `<div class="mt-1 text-[10px] text-slate-400">${escapeHtml(st.grade)}</div>` : ''}
          </td>
          <td class="px-4 py-3 space-y-1 align-top">
            ${cgs.map((c) => `
              <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span class="font-semibold break-words">${escapeHtml(c.full_name)}</span>
                <span class="font-mono text-[11px] text-slate-500 dark:text-neutral-400">${escapeHtml(c.phone_e164)}</span>
                ${childrenPerCg[c.id] > 1 ? `<span title="${childrenPerCg[c.id]} siblings linked" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">${icon('users', 'w-3 h-3')} ${childrenPerCg[c.id]}</span>` : ''}
              </div>
            `).join('') || '<span class="text-amber-600 text-[11px]">No caregiver</span>'}
          </td>
          <td class="px-4 py-3 text-right align-top">
            <div class="inline-flex items-center gap-1">
              <button type="button" data-edit-stu="${escapeHtml(st.id)}" title="Edit student & caregivers" aria-label="Edit student"
                class="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50">
                ${icon('edit', 'w-4 h-4')}
              </button>
              <button type="button" data-del-stu="${escapeHtml(st.id)}" title="Archive student" aria-label="Archive student"
                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                ${icon('trash', 'w-4 h-4')}
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-edit-stu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stu = AppState.directory.students.find((s) => s.id === btn.getAttribute('data-edit-stu'));
        if (stu) openStudentModal(stu);
      });
    });

    tbody.querySelectorAll('[data-del-stu]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await customConfirm('Archive Student', 'Remove from active lists? Past consent records remain intact.', 'Archive', true);
        if (!ok) return;
        const r = await apiRequest(`/api/directory/students/${encodeURIComponent(btn.getAttribute('data-del-stu'))}`, { method: 'DELETE' });
        if (r.ok) { LiveSync.emit('directory'); showToast('Archived.', 'success'); renderDirectoryView(container); }
      });
    });
  }

  function renderGroups() {
    const wrap = document.getElementById('dir-groups-list');
    if (!AppState.directory.groups.length) {
      wrap.innerHTML = `<p class="text-slate-400 text-center py-4">No groups yet.</p>`;
      return;
    }
    wrap.innerHTML = AppState.directory.groups.map((g) => {
      const cnt = AppState.directory.groupMembers.filter((m) => m.group_id === g.id).length;
      return `
        <div class="p-3 rounded-xl border border-slate-200/80 dark:border-neutral-800 flex items-center justify-between gap-2.5">
          <div class="min-w-0">
            <div class="font-bold break-words">${escapeHtml(g.name)}</div>
            <div class="mt-0.5 text-[10px] text-slate-400 uppercase">${escapeHtml(g.type)} · ${cnt} student${cnt === 1 ? '' : 's'}</div>
          </div>
          <div class="inline-flex items-center gap-1 shrink-0">
            <button type="button" data-edit-grp="${escapeHtml(g.id)}" title="Edit group" aria-label="Edit group"
              class="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50">
              ${icon('edit', 'w-4 h-4')}
            </button>
            <button type="button" data-del-grp="${escapeHtml(g.id)}" title="Delete group" aria-label="Delete group"
              class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">
              ${icon('trash', 'w-4 h-4')}
            </button>
          </div>
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('[data-edit-grp]').forEach((b) => {
      b.addEventListener('click', () => {
        const grp = AppState.directory.groups.find((g) => g.id === b.getAttribute('data-edit-grp'));
        if (grp) openGroupModal(grp);
      });
    });

    wrap.querySelectorAll('[data-del-grp]').forEach((b) => {
      b.addEventListener('click', async () => {
        const ok = await customConfirm('Delete Group', 'Delete this group?', 'Delete', true);
        if (!ok) return;
        await apiRequest(`/api/directory/groups/${encodeURIComponent(b.getAttribute('data-del-grp'))}`, { method: 'DELETE' });
        LiveSync.emit('directory');
        renderDirectoryView(container);
      });
    });
  }

  function openGroupModal(existingGroup = null) {
    const isEdit = Boolean(existingGroup);
    const selectedSet = new Set(
      isEdit
        ? AppState.directory.groupMembers.filter((m) => m.group_id === existingGroup.id).map((m) => m.student_id)
        : []
    );

    openCustomModal({
      id: 'groupEditModal',
      title: isEdit ? 'Edit Group' : 'New Group',
      bodyHtml: `
        <div class="space-y-3 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input id="grp-name" type="text" value="${escapeHtml(existingGroup?.name || '')}" placeholder="Group name *"
              class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black font-semibold" />
            <select id="grp-type" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black">
              <option value="cca" ${existingGroup?.type === 'cca' ? 'selected' : ''}>CCA</option>
              <option value="custom" ${existingGroup?.type === 'custom' ? 'selected' : ''}>Custom</option>
              <option value="class" ${existingGroup?.type === 'class' ? 'selected' : ''}>Class</option>
            </select>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[11px] font-bold uppercase text-slate-400">Members (<span id="grp-sel-count">${selectedSet.size}</span>)</span>
            <input id="grp-stu-search" type="search" placeholder="Filter students..." aria-label="Filter students"
              class="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs w-44" />
          </div>
          <div id="grp-stu-list" class="max-h-48 overflow-y-auto border border-slate-200 dark:border-neutral-800 rounded-xl p-2 space-y-1">
            ${AppState.directory.students.map((st) => `
              <label data-stu-label="${escapeHtml((st.full_name + ' ' + st.class_name).toLowerCase())}"
                class="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-neutral-900 cursor-pointer">
                <input type="checkbox" name="grp-stu" value="${escapeHtml(st.id)}" ${selectedSet.has(st.id) ? 'checked' : ''} class="rounded text-emerald-600" />
                <span class="break-words"><strong>${escapeHtml(st.full_name)}</strong> <span class="text-slate-400">(${escapeHtml(st.class_name)})</span></span>
              </label>
            `).join('') || '<p class="text-slate-400 p-2">Add students first.</p>'}
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-semibold">Cancel</button>
        <button type="button" id="save-grp-btn" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('save', 'w-3.5 h-3.5')} ${isEdit ? 'Update' : 'Save'}
        </button>
      `,
      onMount: (overlay, close) => {
        const countEl = overlay.querySelector('#grp-sel-count');
        overlay.querySelector('#grp-stu-list')?.addEventListener('change', () => {
          const checked = overlay.querySelectorAll('input[name="grp-stu"]:checked').length;
          if (countEl) countEl.textContent = String(checked);
        });
        overlay.querySelector('#grp-stu-search')?.addEventListener('input', (e) => {
          const term = e.target.value.trim().toLowerCase();
          overlay.querySelectorAll('[data-stu-label]').forEach((lbl) => {
            lbl.classList.toggle('hidden', Boolean(term) && !lbl.getAttribute('data-stu-label').includes(term));
          });
        });
        overlay.querySelector('#save-grp-btn')?.addEventListener('click', async () => {
          const name = overlay.querySelector('#grp-name').value.trim();
          if (!name) { showToast('Enter a group name.', 'warning'); return; }
          const studentIds = [...overlay.querySelectorAll('input[name="grp-stu"]:checked')].map((i) => i.value);
          const btn = overlay.querySelector('#save-grp-btn');
          btn.disabled = true;
          const r = await apiRequest('/api/directory/groups', {
            method: 'POST',
            body: {
              id: existingGroup?.id || undefined,
              name,
              type: overlay.querySelector('#grp-type').value,
              student_ids: studentIds
            }
          });
          if (r.ok) {
            close();
            LiveSync.emit('directory');
            showToast(isEdit ? 'Group updated.' : 'Group saved.', 'success');
            renderDirectoryView(container);
          } else {
            btn.disabled = false;
            showToast(r.error || 'Save failed', 'error');
          }
        });
      }
    });
  }

  renderStudents();
  renderGroups();

  document.getElementById('dir-search')?.addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); renderStudents(); });
  document.getElementById('btn-add-student')?.addEventListener('click', () => openStudentModal(null));
  document.getElementById('btn-import-excel')?.addEventListener('click', () => openExcelImportModal());
  document.getElementById('btn-new-group')?.addEventListener('click', () => openGroupModal(null));
}
