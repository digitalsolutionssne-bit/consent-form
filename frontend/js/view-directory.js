// Built-in School Directory (Students, Caregivers, Auto-Linked Siblings, CSV Importer, Custom Groups)

import { apiRequest } from './api.js';
import { AppState } from './state.js';
import { customConfirm, escapeHtml, openCustomModal, showToast } from './ui.js';
import { LiveSync } from './live-sync.js';

export async function renderDirectoryView(container) {
  container.innerHTML = `
    <div class="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight">School Directory &amp; Groups</h1>
        <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Manage students, E.164 WhatsApp caregivers (siblings auto-linked by phone), and CCA/trip groups.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button id="btn-import-csv" type="button" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold">Bulk CSV Import</button>
        <button id="btn-new-group" type="button" class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold">+ New Group</button>
        <button id="btn-add-student" type="button" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm">+ Add Student</button>
      </div>
    </div>

    <div id="dir-summary" class="grid grid-cols-3 gap-3 mb-5"></div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div class="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Students &amp; Caregivers</h2>
          <input id="dir-search" type="search" placeholder="Filter by student, class, phone..."
            class="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs w-48 sm:w-64" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase text-slate-500">
              <tr>
                <th class="px-4 py-2.5 font-bold">Student</th>
                <th class="px-4 py-2.5 font-bold">Class</th>
                <th class="px-4 py-2.5 font-bold">Caregivers (WhatsApp)</th>
                <th class="px-4 py-2.5 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody id="dir-students-tbody" class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">Loading directory...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div class="p-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Custom / CCA Groups</h2>
        </div>
        <div id="dir-groups-list" class="p-3.5 space-y-2.5 text-xs">Loading...</div>
      </div>
    </div>
  `;

  const res = await apiRequest('/api/directory');
  if (!res.ok) {
    showToast(res.error || 'Could not load directory', 'error');
    return;
  }

  AppState.directory = {
    students: res.students || [],
    caregivers: res.caregivers || [],
    links: res.links || [],
    groups: res.groups || [],
    groupMembers: res.groupMembers || []
  };

  const cgById = Object.fromEntries(AppState.directory.caregivers.map((c) => [c.id, c]));
  const childrenPerCg = {};
  for (const l of AppState.directory.links) {
    childrenPerCg[l.caregiver_id] = (childrenPerCg[l.caregiver_id] || 0) + 1;
  }

  document.getElementById('dir-summary').innerHTML = `
    <div class="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
      <div class="text-[10px] font-bold uppercase text-slate-400">Active Students</div>
      <div class="text-xl font-extrabold mt-0.5">${AppState.directory.students.length}</div>
    </div>
    <div class="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
      <div class="text-[10px] font-bold uppercase text-slate-400">Caregivers</div>
      <div class="text-xl font-extrabold mt-0.5">${AppState.directory.caregivers.length}</div>
    </div>
    <div class="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
      <div class="text-[10px] font-bold uppercase text-slate-400">Custom Groups</div>
      <div class="text-xl font-extrabold mt-0.5">${AppState.directory.groups.length}</div>
    </div>
  `;

  let q = '';
  function renderStudents() {
    const tbody = document.getElementById('dir-students-tbody');
    const list = AppState.directory.students.filter((st) => {
      if (!q) return true;
      const cgLinks = AppState.directory.links.filter((l) => l.student_id === st.id).map((l) => cgById[l.caregiver_id]);
      const hay = `${st.full_name} ${st.class_name} ${cgLinks.map((c) => `${c?.full_name} ${c?.phone_e164}`).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-8 text-center text-slate-400">No students found. Click "+ Add Student" or "Bulk CSV Import".</td></tr>`;
      return;
    }
    tbody.innerHTML = list.map((st) => {
      const cgs = AppState.directory.links
        .filter((l) => l.student_id === st.id)
        .map((l) => ({ ...cgById[l.caregiver_id], relationship: l.relationship }))
        .filter((c) => c.id);
      return `
        <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
          <td class="px-4 py-2.5 font-bold">${escapeHtml(st.full_name)}</td>
          <td class="px-4 py-2.5"><span class="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-semibold">${escapeHtml(st.class_name)}</span></td>
          <td class="px-4 py-2.5 space-y-1">
            ${cgs.map((c) => `
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-semibold">${escapeHtml(c.full_name)}</span>
                <span class="font-mono text-[11px] text-slate-500">${escapeHtml(c.phone_e164)}</span>
                ${childrenPerCg[c.id] > 1 ? `<span class="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">Siblings (${childrenPerCg[c.id]})</span>` : ''}
              </div>
            `).join('') || '<span class="text-amber-600 text-[11px]">No caregiver linked</span>'}
          </td>
          <td class="px-4 py-2.5 text-right">
            <button type="button" data-del-stu="${escapeHtml(st.id)}" class="text-rose-600 hover:underline font-semibold">Archive</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-del-stu]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await customConfirm('Archive Student', 'Remove this student from active directory lists? Past consent audit records remain preserved.', 'Archive', true);
        if (!ok) return;
        const r = await apiRequest(`/api/directory/students/${encodeURIComponent(btn.getAttribute('data-del-stu'))}`, { method: 'DELETE' });
        if (r.ok) { LiveSync.emit('directory'); showToast('Student archived.', 'success'); renderDirectoryView(container); }
      });
    });
  }

  function renderGroups() {
    const wrap = document.getElementById('dir-groups-list');
    if (!AppState.directory.groups.length) {
      wrap.innerHTML = `<p class="text-slate-400 italic">No custom groups yet (e.g. Robotics CCA, Field Trip Bus A).</p>`;
      return;
    }
    wrap.innerHTML = AppState.directory.groups.map((g) => {
      const cnt = AppState.directory.groupMembers.filter((m) => m.group_id === g.id).length;
      return `
        <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <div class="font-bold">${escapeHtml(g.name)}</div>
            <div class="text-[11px] text-slate-400 capitalize">${escapeHtml(g.type)} • ${cnt} students</div>
          </div>
          <button type="button" data-del-grp="${escapeHtml(g.id)}" class="text-rose-600 font-semibold text-[11px] hover:underline">Delete</button>
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('[data-del-grp]').forEach((b) => {
      b.addEventListener('click', async () => {
        const ok = await customConfirm('Delete Group', 'Delete this group? Students remain in the directory.', 'Delete', true);
        if (!ok) return;
        await apiRequest(`/api/directory/groups/${encodeURIComponent(b.getAttribute('data-del-grp'))}`, { method: 'DELETE' });
        LiveSync.emit('directory');
        renderDirectoryView(container);
      });
    });
  }

  renderStudents();
  renderGroups();

  document.getElementById('dir-search')?.addEventListener('input', (e) => {
    q = e.target.value.trim().toLowerCase();
    renderStudents();
  });

  document.getElementById('btn-add-student')?.addEventListener('click', () => {
    openCustomModal({
      title: 'Add Student & Caregiver',
      bodyHtml: `
        <div class="space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2">
            <div class="col-span-2">
              <label class="block font-bold mb-1">Student Full Name *</label>
              <input id="stu-name" type="text" placeholder="e.g., Alex Tan" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label class="block font-bold mb-1">Class *</label>
              <input id="stu-class" type="text" placeholder="e.g., 4B" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label class="block font-bold mb-1">Grade / Level</label>
              <input id="stu-grade" type="text" placeholder="e.g., P4" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
          </div>
          <div class="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div class="font-bold text-emerald-700 dark:text-emerald-400">Primary Caregiver (WhatsApp)</div>
            <div class="grid grid-cols-2 gap-2">
              <input id="cg1-name" type="text" placeholder="Caregiver Name (e.g. Mrs. Tan)" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              <input id="cg1-phone" type="tel" placeholder="+65 9123 4567" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div class="font-bold text-slate-500 pt-1">Second Caregiver (Optional)</div>
            <div class="grid grid-cols-2 gap-2">
              <input id="cg2-name" type="text" placeholder="Second Caregiver Name" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              <input id="cg2-phone" type="tel" placeholder="+65 9876 5432" class="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Cancel</button>
        <button type="button" id="save-stu-btn" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Save Student</button>
      `,
      onMount: (overlay, close) => {
        overlay.querySelector('#save-stu-btn')?.addEventListener('click', async () => {
          const caregivers = [];
          const p1 = overlay.querySelector('#cg1-phone').value.trim();
          if (p1) caregivers.push({ full_name: overlay.querySelector('#cg1-name').value.trim() || 'Parent/Guardian', phone: p1, relationship: 'Primary Caregiver' });
          const p2 = overlay.querySelector('#cg2-phone').value.trim();
          if (p2) caregivers.push({ full_name: overlay.querySelector('#cg2-name').value.trim() || 'Parent/Guardian', phone: p2, relationship: 'Secondary Caregiver' });

          const r = await apiRequest('/api/directory/students', {
            method: 'POST',
            body: {
              full_name: overlay.querySelector('#stu-name').value.trim(),
              class_name: overlay.querySelector('#stu-class').value.trim(),
              grade: overlay.querySelector('#stu-grade').value.trim(),
              caregivers
            }
          });
          if (r.ok) {
            close();
            LiveSync.emit('directory');
            showToast('Student saved.', 'success');
            renderDirectoryView(container);
          } else {
            showToast(r.error || 'Could not save student', 'error');
          }
        });
      }
    });
  });

  document.getElementById('btn-import-csv')?.addEventListener('click', () => {
    openCustomModal({
      title: 'Bulk CSV Roster Import',
      maxWidth: 'max-w-xl',
      bodyHtml: `
        <div class="space-y-3 text-xs">
          <p class="text-slate-500">Paste CSV rows with columns: <code class="font-mono">student_name,class_name,caregiver1_name,caregiver1_phone,caregiver2_name,caregiver2_phone</code>. Siblings sharing the same phone are automatically linked.</p>
          <textarea id="csv-paste" rows="7" placeholder="Alex Tan,4B,Mrs Tan,+6591234567,Mr Tan,+6598765432&#10;Maya Tan,2A,Mrs Tan,+6591234567,,"
            class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"></textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Cancel</button>
        <button type="button" id="run-csv-import" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Import Rows</button>
      `,
      onMount: (overlay, close) => {
        overlay.querySelector('#run-csv-import')?.addEventListener('click', async () => {
          const raw = overlay.querySelector('#csv-paste').value.trim();
          if (!raw) return;
          const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const rows = [];
          for (const line of lines) {
            if (line.toLowerCase().startsWith('student_name')) continue;
            const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
            rows.push({
              student_name: cols[0] || '',
              class_name: cols[1] || '',
              caregiver1_name: cols[2] || '',
              caregiver1_phone: cols[3] || '',
              caregiver2_name: cols[4] || '',
              caregiver2_phone: cols[5] || ''
            });
          }
          const r = await apiRequest('/api/directory/import-csv', { method: 'POST', body: { rows } });
          close();
          if (r.ok) {
            LiveSync.emit('directory');
            showToast(`Imported ${r.importedStudents} students & ${r.linkedCaregivers} caregiver links.`, 'success');
            renderDirectoryView(container);
          } else {
            showToast(r.error || 'Import failed', 'error');
          }
        });
      }
    });
  });

  document.getElementById('btn-new-group')?.addEventListener('click', () => {
    openCustomModal({
      title: 'Create Custom / CCA Group',
      bodyHtml: `
        <div class="space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-bold mb-1">Group Name *</label>
              <input id="grp-name" type="text" placeholder="e.g., Robotics CCA" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label class="block font-bold mb-1">Type</label>
              <select id="grp-type" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                <option value="cca">CCA</option>
                <option value="custom">Custom / Field Trip</option>
                <option value="class">Class</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block font-bold mb-1">Select Students</label>
            <div class="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl p-2 space-y-1">
              ${AppState.directory.students.map((st) => `
                <label class="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input type="checkbox" name="grp-stu" value="${escapeHtml(st.id)}" class="rounded text-emerald-600" />
                  <span><strong>${escapeHtml(st.full_name)}</strong> (${escapeHtml(st.class_name)})</span>
                </label>
              `).join('') || '<p class="text-slate-400 p-2">Add students first.</p>'}
            </div>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" data-close-modal class="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Cancel</button>
        <button type="button" id="save-grp-btn" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Save Group</button>
      `,
      onMount: (overlay, close) => {
        overlay.querySelector('#save-grp-btn')?.addEventListener('click', async () => {
          const studentIds = [...overlay.querySelectorAll('input[name="grp-stu"]:checked')].map((i) => i.value);
          const r = await apiRequest('/api/directory/groups', {
            method: 'POST',
            body: {
              name: overlay.querySelector('#grp-name').value.trim(),
              type: overlay.querySelector('#grp-type').value,
              student_ids: studentIds
            }
          });
          if (r.ok) {
            close();
            LiveSync.emit('directory');
            showToast('Group created.', 'success');
            renderDirectoryView(container);
          } else {
            showToast(r.error || 'Could not create group', 'error');
          }
        });
      }
    });
  });
}
