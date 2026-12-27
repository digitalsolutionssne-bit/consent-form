// Streamlined School Directory (People & Groups) — Full Edit & Unlimited Caregivers per Student

import { apiRequest } from './api.js';
import { AppState } from './state.js';
import { customConfirm, escapeHtml, icon, openCustomModal, showToast } from './ui.js';
import { LiveSync } from './live-sync.js';

export async function renderDirectoryView(container) {
  container.innerHTML = `
    <div class="mb-4 flex items-center justify-between gap-2">
      <h1 class="text-lg sm:text-xl font-extrabold tracking-tight">People</h1>
      <div class="flex items-center gap-1.5">
        <button id="btn-import-csv" type="button" title="Bulk CSV Import" aria-label="Import CSV"
          class="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-50 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('upload', 'w-4 h-4')} <span class="hidden sm:inline">CSV</span>
        </button>
        <button id="btn-new-group" type="button" title="New Group" aria-label="New Group"
          class="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-slate-50 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1.5">
          ${icon('folderPlus', 'w-4 h-4')} <span class="hidden sm:inline">Group</span>
        </button>
        <button id="btn-add-student" type="button" title="Add Student" aria-label="Add Student"
          class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5">
          ${icon('userPlus', 'w-4 h-4')} <span>Add</span>
        </button>
      </div>
    </div>

    <div id="dir-summary" class="grid grid-cols-3 gap-2.5 mb-4"></div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-8 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 overflow-hidden">
        <div class="p-3 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-2">
          <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Students</span>
          <input id="dir-search" type="search" placeholder="Search..." aria-label="Search students"
            class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs w-44 sm:w-60 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 dark:bg-neutral-900/80 text-[10px] uppercase text-slate-400">
              <tr>
                <th class="px-3.5 py-2.5 font-bold">Student</th>
                <th class="px-3.5 py-2.5 font-bold">Class</th>
                <th class="px-3.5 py-2.5 font-bold">Caregivers</th>
                <th class="px-3.5 py-2.5 font-bold text-right"></th>
              </tr>
            </thead>
            <tbody id="dir-students-tbody" class="divide-y divide-slate-100 dark:divide-neutral-800">
              <tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">Loading...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="lg:col-span-4 rounded-2xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 overflow-hidden">
        <div class="p-3 border-b border-slate-200 dark:border-neutral-800">
          <span class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Groups</span>
        </div>
        <div id="dir-groups-list" class="p-3 space-y-2 text-xs">Loading...</div>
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
    <div class="p-3 rounded-xl bg-white dark:bg-neutral-950 border border-slate-200/80 dark:border-neutral-800 text-center">
      <div class="text-lg sm:text-xl font-extrabold leading-none">${val}</div>
      <div class="mt-1 text-[10px] font-bold uppercase text-slate-400">${lbl}</div>
    </div>
  `).join('');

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
        <div class="space-y-3.5 text-xs">
          <div class="grid grid-cols-2 gap-2">
            <input id="stu-name" type="text" value="${escapeHtml(existingStudent?.full_name || '')}" placeholder="Student name *"
              class="col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black font-semibold" />
            <input id="stu-class" type="text" value="${escapeHtml(existingStudent?.class_name || '')}" placeholder="Class (e.g. 4B) *"
              class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
            <input id="stu-grade" type="text" value="${escapeHtml(existingStudent?.grade || '')}" placeholder="Level (e.g. P4)"
              class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black" />
          </div>

          <div class="pt-2.5 border-t border-slate-200 dark:border-neutral-800 space-y-2">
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
        const wrap = overlay.querySelector('#cg-rows-wrap');

        function renderCgRows() {
          wrap.innerHTML = cgList.map((c, idx) => `
            <div class="p-2.5 rounded-xl border border-slate-200 dark:border-neutral-800 bg-slate-50/70 dark:bg-black/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5" data-cg-row="${idx}">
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
      return `${st.full_name} ${st.class_name} ${cgLinks.map((c) => `${c?.full_name} ${c?.phone_e164}`).join(' ')}`.toLowerCase().includes(q);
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
          <td class="px-3.5 py-2.5 font-bold">${escapeHtml(st.full_name)}</td>
          <td class="px-3.5 py-2.5"><span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-900 font-bold text-[11px]">${escapeHtml(st.class_name)}</span></td>
          <td class="px-3.5 py-2.5 space-y-0.5">
            ${cgs.map((c) => `
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-semibold">${escapeHtml(c.full_name)}</span>
                <span class="font-mono text-[10px] text-slate-400">${escapeHtml(c.phone_e164)}</span>
                ${childrenPerCg[c.id] > 1 ? `<span title="${childrenPerCg[c.id]} siblings linked" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">${icon('users', 'w-3 h-3')} ${childrenPerCg[c.id]}</span>` : ''}
              </div>
            `).join('') || '<span class="text-amber-600 text-[11px]">—</span>'}
          </td>
          <td class="px-3.5 py-2.5 text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1">
              <button type="button" data-edit-stu="${escapeHtml(st.id)}" title="Edit student & caregivers" aria-label="Edit student"
                class="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50">
                ${icon('edit', 'w-3.5 h-3.5')}
              </button>
              <button type="button" data-del-stu="${escapeHtml(st.id)}" title="Archive student" aria-label="Archive student"
                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">
                ${icon('trash', 'w-3.5 h-3.5')}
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
        <div class="p-2.5 rounded-xl border border-slate-200/80 dark:border-neutral-800 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold truncate">${escapeHtml(g.name)}</div>
            <div class="text-[10px] text-slate-400 uppercase">${escapeHtml(g.type)} · ${cnt}</div>
          </div>
          <div class="inline-flex items-center gap-1 shrink-0">
            <button type="button" data-edit-grp="${escapeHtml(g.id)}" title="Edit group" aria-label="Edit group"
              class="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50">
              ${icon('edit', 'w-3.5 h-3.5')}
            </button>
            <button type="button" data-del-grp="${escapeHtml(g.id)}" title="Delete group" aria-label="Delete group"
              class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50">
              ${icon('trash', 'w-3.5 h-3.5')}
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
          <div class="grid grid-cols-2 gap-2">
            <input id="grp-name" type="text" value="${escapeHtml(existingGroup?.name || '')}" placeholder="Group name *"
              class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black font-semibold" />
            <select id="grp-type" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black">
              <option value="cca" ${existingGroup?.type === 'cca' ? 'selected' : ''}>CCA</option>
              <option value="custom" ${existingGroup?.type === 'custom' ? 'selected' : ''}>Custom</option>
              <option value="class" ${existingGroup?.type === 'class' ? 'selected' : ''}>Class</option>
            </select>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold uppercase text-slate-400">Members (<span id="grp-sel-count">${selectedSet.size}</span>)</span>
            <input id="grp-stu-search" type="search" placeholder="Filter students..." aria-label="Filter students"
              class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs w-40" />
          </div>
          <div id="grp-stu-list" class="max-h-48 overflow-y-auto border border-slate-200 dark:border-neutral-800 rounded-xl p-2 space-y-1">
            ${AppState.directory.students.map((st) => `
              <label data-stu-label="${escapeHtml((st.full_name + ' ' + st.class_name).toLowerCase())}"
                class="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-neutral-900 cursor-pointer">
                <input type="checkbox" name="grp-stu" value="${escapeHtml(st.id)}" ${selectedSet.has(st.id) ? 'checked' : ''} class="rounded text-emerald-600" />
                <span><strong>${escapeHtml(st.full_name)}</strong> <span class="text-slate-400">(${escapeHtml(st.class_name)})</span></span>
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

  document.getElementById('btn-import-csv')?.addEventListener('click', () => {
    openCustomModal({
      title: 'CSV Import',
      maxWidth: 'max-w-lg',
      bodyHtml: `
        <div class="space-y-2.5 text-xs">
          <div class="text-[11px] text-slate-400 font-mono">student_name,class,parent1,phone1,parent2,phone2</div>
          <textarea id="csv-paste" rows="6" placeholder="Alex Tan,4B,Mrs Tan,+6591234567,,&#10;Maya Tan,2A,Mrs Tan,+6591234567,,"
            class="w-full p-3 rounded-xl border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-black font-mono text-xs"></textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 text-xs font-semibold">Cancel</button>
        <button type="button" id="run-csv-import" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Import</button>
      `,
      onMount: (overlay, close) => {
        overlay.querySelector('#run-csv-import')?.addEventListener('click', async () => {
          const raw = overlay.querySelector('#csv-paste').value.trim();
          if (!raw) return;
          const rows = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.toLowerCase().startsWith('student_name')).map((line) => {
            const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
            return { student_name: cols[0] || '', class_name: cols[1] || '', caregiver1_name: cols[2] || '', caregiver1_phone: cols[3] || '', caregiver2_name: cols[4] || '', caregiver2_phone: cols[5] || '' };
          });
          const r = await apiRequest('/api/directory/import-csv', { method: 'POST', body: { rows } });
          close();
          if (r.ok) { LiveSync.emit('directory'); showToast(`Imported ${r.importedStudents} students.`, 'success'); renderDirectoryView(container); }
          else showToast(r.error || 'Import failed', 'error');
        });
      }
    });
  });

  document.getElementById('btn-new-group')?.addEventListener('click', () => openGroupModal(null));
}
