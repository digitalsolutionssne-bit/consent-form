// Reusable Recipient Targeting, Fuzzy Search & Exclusion Engine
// Deterministic logic: Final = Included \ Excluded (Exclusion always takes precedence).

import { escapeHtml, icon } from './ui.js';

export function deriveStudentLevel(student) {
  const g = String(student?.grade || '').trim();
  if (g) return g;
  const cls = String(student?.class_name || '').trim();
  const pref = cls.match(/^(P\d+|S\d+|Sec\s*\d+|K\d+|JC\d+)/i);
  if (pref) return pref[1].replace(/\s+/g, ' ').toUpperCase().replace(/^SEC/, 'Sec');
  const num = cls.match(/^(\d+)/);
  if (num) return `Level ${num[1]}`;
  return 'Unassigned';
}

export function normalizeTargetConfig(raw) {
  const empty = {
    include: { allStudents: false, levels: [], classes: [], groups: [], students: [] },
    exclude: { levels: [], classes: [], groups: [], students: [] }
  };
  if (!raw) return empty;
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { return empty; }
  }
  if (!obj || typeof obj !== 'object') return empty;
  const inc = obj.include || {};
  const exc = obj.exclude || {};
  return {
    include: {
      allStudents: Boolean(inc.allStudents || obj.all_students),
      levels: [...new Set((Array.isArray(inc.levels) ? inc.levels : []).map(String))],
      classes: [...new Set((Array.isArray(inc.classes) ? inc.classes : []).map(String))],
      groups: [...new Set((Array.isArray(inc.groups) ? inc.groups : []).map(String))],
      students: [...new Set((Array.isArray(inc.students) ? inc.students : []).map(String))]
    },
    exclude: {
      levels: [...new Set((Array.isArray(exc.levels) ? exc.levels : []).map(String))],
      classes: [...new Set((Array.isArray(exc.classes) ? exc.classes : []).map(String))],
      groups: [...new Set((Array.isArray(exc.groups) ? exc.groups : []).map(String))],
      students: [...new Set((Array.isArray(exc.students) ? exc.students : []).map(String))]
    }
  };
}

// Typo-tolerant multi-strategy fuzzy matcher (exact, prefix, substring, tokens, subsequence, Levenshtein)
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 3) return 4;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

function subsequenceScore(needle, hay) {
  let ni = 0;
  let consecutive = 0;
  let maxConsecutive = 0;
  for (let hi = 0; hi < hay.length && ni < needle.length; hi++) {
    if (hay[hi] === needle[ni]) {
      ni++;
      consecutive++;
      if (consecutive > maxConsecutive) maxConsecutive = consecutive;
    } else {
      consecutive = 0;
    }
  }
  if (ni !== needle.length) return 0;
  return 28 + Math.min(20, maxConsecutive * 4) - Math.min(15, Math.floor((hay.length - needle.length) / 3));
}

export function fuzzyScore(rawQuery, rawTarget) {
  const q = String(rawQuery || '').trim().toLowerCase();
  const t = String(rawTarget || '').trim().toLowerCase();
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 92;
  if (t.includes(q)) return 82;

  const qTokens = q.split(/\s+/).filter(Boolean);
  const tTokens = t.split(/[\s\-_/(),.]+/).filter(Boolean);

  if (qTokens.length > 0) {
    let total = 0;
    let matched = 0;
    for (const qt of qTokens) {
      let bestTok = 0;
      for (const tt of tTokens) {
        if (tt === qt) bestTok = Math.max(bestTok, 90);
        else if (tt.startsWith(qt)) bestTok = Math.max(bestTok, 80);
        else if (tt.includes(qt)) bestTok = Math.max(bestTok, 68);
        else if (qt.length >= 3) {
          const maxDist = qt.length >= 6 ? 2 : 1;
          const dist = levenshtein(qt, tt.slice(0, Math.max(qt.length + 1, tt.length)));
          if (dist <= maxDist) {
            bestTok = Math.max(bestTok, 62 - dist * 16);
          } else {
            const distFull = levenshtein(qt, tt);
            if (distFull <= maxDist) bestTok = Math.max(bestTok, 60 - distFull * 16);
          }
        }
      }
      if (bestTok === 0 && qt.length >= 2) {
        bestTok = subsequenceScore(qt, t);
      }
      if (bestTok > 0) {
        matched++;
        total += bestTok;
      }
    }
    if (matched === qTokens.length) {
      return Math.round(total / qTokens.length);
    }
    // Allow slight partial match only for 2+ token queries where most tokens matched strongly
    if (qTokens.length >= 2 && matched >= Math.ceil(qTokens.length * 0.7) && total / matched >= 60) {
      return Math.round((total / qTokens.length) * 0.7);
    }
  }

  return q.length >= 3 ? subsequenceScore(q, t) : 0;
}

export function buildDirectoryIndex(directory) {
  const studentsRaw = directory?.students || [];
  const caregivers = directory?.caregivers || [];
  const links = directory?.links || [];
  const groups = directory?.groups || [];
  const groupMembers = directory?.groupMembers || [];

  const cgById = new Map(caregivers.map((c) => [c.id, c]));
  const cgsByStudent = new Map();
  for (const l of links) {
    const cg = cgById.get(l.caregiver_id);
    if (!cg) continue;
    if (!cgsByStudent.has(l.student_id)) cgsByStudent.set(l.student_id, []);
    cgsByStudent.get(l.student_id).push(cg);
  }

  const groupById = new Map(groups.map((g) => [g.id, g]));
  const groupsByStudent = new Map();
  const studentsByGroup = new Map();
  for (const gm of groupMembers) {
    if (!studentsByGroup.has(gm.group_id)) studentsByGroup.set(gm.group_id, new Set());
    studentsByGroup.get(gm.group_id).add(gm.student_id);
    if (!groupsByStudent.has(gm.student_id)) groupsByStudent.set(gm.student_id, []);
    const g = groupById.get(gm.group_id);
    if (g) groupsByStudent.get(gm.student_id).push(g);
  }

  const students = studentsRaw.map((s) => {
    const level = deriveStudentLevel(s);
    const activeCaregivers = (cgsByStudent.get(s.id) || []).filter((c) => c.opt_in_status !== 'opted_out');
    const stGroups = groupsByStudent.get(s.id) || [];
    return {
      ...s,
      level,
      activeCaregivers,
      groups: stGroups,
      searchText: [
        s.full_name,
        s.class_name,
        level,
        s.student_code,
        ...stGroups.map((g) => g.name),
        ...activeCaregivers.map((c) => `${c.full_name} ${c.phone_e164}`)
      ].filter(Boolean).join(' ')
    };
  });

  const levelMap = new Map();
  const classMap = new Map();
  for (const s of students) {
    if (!levelMap.has(s.level)) levelMap.set(s.level, []);
    levelMap.get(s.level).push(s);
    if (!classMap.has(s.class_name)) classMap.set(s.class_name, []);
    classMap.get(s.class_name).push(s);
  }

  const levels = [...levelMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
    .map(([name, list]) => ({ name, count: list.length, studentIds: new Set(list.map((s) => s.id)) }));

  const classes = [...classMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
    .map(([name, list]) => ({ name, level: list[0]?.level || '', count: list.length, studentIds: new Set(list.map((s) => s.id)) }));

  const groupCatalog = groups.map((g) => {
    const rawSet = studentsByGroup.get(g.id) || new Set();
    const activeIds = new Set(students.filter((s) => rawSet.has(s.id)).map((s) => s.id));
    return { ...g, count: activeIds.size, studentIds: activeIds };
  });

  return {
    students,
    studentById: new Map(students.map((s) => [s.id, s])),
    levels,
    levelByName: new Map(levels.map((l) => [l.name, l])),
    classes,
    classByName: new Map(classes.map((c) => [c.name, c])),
    groups: groupCatalog,
    groupById: new Map(groupCatalog.map((g) => [g.id, g]))
  };
}

export function evaluateTargeting(config, index, existingSentStudentIds = new Set(), existingFailedStudentIds = new Set()) {
  const cfg = normalizeTargetConfig(config);
  const includedIds = new Set();

  if (cfg.include.allStudents) {
    for (const s of index.students) includedIds.add(s.id);
  }
  for (const lvl of cfg.include.levels) {
    for (const sid of index.levelByName.get(lvl)?.studentIds || []) includedIds.add(sid);
  }
  for (const cls of cfg.include.classes) {
    for (const sid of index.classByName.get(cls)?.studentIds || []) includedIds.add(sid);
  }
  for (const gid of cfg.include.groups) {
    for (const sid of index.groupById.get(gid)?.studentIds || []) includedIds.add(sid);
  }
  for (const sid of cfg.include.students) {
    if (index.studentById.has(sid)) includedIds.add(sid);
  }

  // Compute exclusions with explicit per-student reasons
  const excludedReasons = new Map();
  const addReason = (sid, reason) => {
    if (!includedIds.has(sid)) return;
    if (!excludedReasons.has(sid)) excludedReasons.set(sid, []);
    excludedReasons.get(sid).push(reason);
  };

  for (const lvl of cfg.exclude.levels) {
    for (const sid of index.levelByName.get(lvl)?.studentIds || []) addReason(sid, `Level ${lvl}`);
  }
  for (const cls of cfg.exclude.classes) {
    for (const sid of index.classByName.get(cls)?.studentIds || []) addReason(sid, `Class ${cls}`);
  }
  for (const gid of cfg.exclude.groups) {
    const g = index.groupById.get(gid);
    for (const sid of g?.studentIds || []) addReason(sid, `Group: ${g?.name || gid}`);
  }
  for (const sid of cfg.exclude.students) {
    if (includedIds.has(sid)) addReason(sid, 'Individual');
  }

  const finalStudents = [];
  const excludedStudents = [];
  const newStudents = [];
  const failedRetryStudents = [];
  const alreadySentStudents = [];
  const noCaregiverStudents = [];
  let finalCaregiverCount = 0;
  let newCaregiverCount = 0;
  let failedRetryCaregiverCount = 0;

  for (const s of index.students) {
    if (!includedIds.has(s.id)) continue;
    if (excludedReasons.has(s.id)) {
      excludedStudents.push({ student: s, reasons: excludedReasons.get(s.id) });
      continue;
    }
    finalStudents.push(s);
    const cgCount = s.activeCaregivers.length;
    finalCaregiverCount += cgCount;
    if (cgCount === 0) noCaregiverStudents.push(s);
    if (existingSentStudentIds.has(s.id)) {
      alreadySentStudents.push(s);
    } else if (existingFailedStudentIds.has(s.id)) {
      failedRetryStudents.push(s);
      failedRetryCaregiverCount += cgCount;
    } else {
      newStudents.push(s);
      newCaregiverCount += cgCount;
    }
  }

  // Detect direct Include + Exclude bucket conflicts
  const conflicts = [];
  for (const lvl of cfg.exclude.levels) {
    if (cfg.include.levels.includes(lvl)) conflicts.push({ kind: 'level', key: lvl, label: `Level ${lvl}` });
  }
  for (const cls of cfg.exclude.classes) {
    if (cfg.include.classes.includes(cls)) conflicts.push({ kind: 'class', key: cls, label: `Class ${cls}` });
  }
  for (const gid of cfg.exclude.groups) {
    if (cfg.include.groups.includes(gid)) {
      const g = index.groupById.get(gid);
      conflicts.push({ kind: 'group', key: gid, label: `Group ${g?.name || gid}` });
    }
  }

  return {
    config: cfg,
    includedCount: includedIds.size,
    includedIds,
    excludedCount: excludedStudents.length,
    excludedStudents,
    excludedReasons,
    finalStudents,
    newStudents,
    failedRetryStudents,
    alreadySentStudents,
    noCaregiverStudents,
    finalCaregiverCount,
    newCaregiverCount,
    failedRetryCaregiverCount,
    dispatchableCount: newStudents.length + failedRetryStudents.length,
    dispatchableCaregiverCount: newCaregiverCount + failedRetryCaregiverCount,
    conflicts,
    isEmptyInclusion: includedIds.size === 0,
    isAllExcluded: includedIds.size > 0 && finalStudents.length === 0
  };
}

export function summarizeTargetConfig(config, index) {
  const cfg = normalizeTargetConfig(config);
  const incParts = [];
  if (cfg.include.allStudents) incParts.push('All Students');
  if (cfg.include.levels.length) incParts.push(`Levels: ${cfg.include.levels.join(', ')}`);
  if (cfg.include.classes.length) incParts.push(`Classes: ${cfg.include.classes.join(', ')}`);
  if (cfg.include.groups.length) {
    incParts.push(`Groups: ${cfg.include.groups.map((id) => index.groupById.get(id)?.name || id).join(', ')}`);
  }
  if (cfg.include.students.length) incParts.push(`${cfg.include.students.length} student(s)`);

  const excParts = [];
  if (cfg.exclude.levels.length) excParts.push(`Levels: ${cfg.exclude.levels.join(', ')}`);
  if (cfg.exclude.classes.length) excParts.push(`Classes: ${cfg.exclude.classes.join(', ')}`);
  if (cfg.exclude.groups.length) {
    excParts.push(`Groups: ${cfg.exclude.groups.map((id) => index.groupById.get(id)?.name || id).join(', ')}`);
  }
  if (cfg.exclude.students.length) {
    excParts.push(`Students: ${cfg.exclude.students.map((id) => index.studentById.get(id)?.full_name || id).join(', ')}`);
  }

  return {
    includeText: incParts.join(' · ') || 'None selected',
    excludeText: excParts.join(' · ') || 'None'
  };
}

export function mountTargetingWidget(containerEl, { directory, initialConfig, existingSentStudentIds = new Set(), existingFailedStudentIds = new Set(), onChange }) {
  const index = buildDirectoryIndex(directory);
  const state = normalizeTargetConfig(initialConfig);
  let searchQuery = '';
  let previewExpanded = false;
  let excludeBucketTab = 'class';

  function emitChange() {
    const evalRes = evaluateTargeting(state, index, existingSentStudentIds, existingFailedStudentIds);
    if (typeof onChange === 'function') onChange(evalRes);
    return evalRes;
  }

  function countOverlap(studentIdSet, includedIds) {
    let n = 0;
    for (const sid of studentIdSet) if (includedIds.has(sid)) n++;
    return n;
  }

  function render() {
    const ev = emitChange();
    const hasAnyExclusions =
      state.exclude.levels.length + state.exclude.classes.length + state.exclude.groups.length + state.exclude.students.length > 0;

    // Overlapping buckets for 1-click full-bucket exclusion
    const overlappingLevels = index.levels
      .map((l) => ({ ...l, overlap: countOverlap(l.studentIds, ev.includedIds) }))
      .filter((l) => l.overlap > 0);
    const overlappingClasses = index.classes
      .map((c) => ({ ...c, overlap: countOverlap(c.studentIds, ev.includedIds) }))
      .filter((c) => c.overlap > 0);
    const overlappingGroups = index.groups
      .map((g) => ({ ...g, overlap: countOverlap(g.studentIds, ev.includedIds) }))
      .filter((g) => g.overlap > 0);

    // Fuzzy search results across Levels, Classes, Groups, and Students
    const q = searchQuery.trim();
    const bucketResults = [];
    const studentResults = [];
    if (q && !ev.isEmptyInclusion) {
      for (const l of overlappingLevels) {
        const score = Math.max(fuzzyScore(q, l.name), fuzzyScore(q, `level ${l.name}`));
        if (score >= 30) {
          bucketResults.push({
            kind: 'level',
            key: l.name,
            label: `Level ${l.name}`,
            sub: `${l.overlap} in target`,
            already: state.exclude.levels.includes(l.name),
            score: score + 6
          });
        }
      }
      for (const c of overlappingClasses) {
        const score = Math.max(fuzzyScore(q, c.name), fuzzyScore(q, `class ${c.name}`), fuzzyScore(q, `${c.level} ${c.name}`));
        if (score >= 30) {
          bucketResults.push({
            kind: 'class',
            key: c.name,
            label: `Class ${c.name}`,
            sub: `${c.level ? c.level + ' · ' : ''}${c.overlap} in target`,
            already: state.exclude.classes.includes(c.name),
            score: score + 5
          });
        }
      }
      for (const g of overlappingGroups) {
        const score = Math.max(fuzzyScore(q, g.name), fuzzyScore(q, `group ${g.name} ${g.type}`));
        if (score >= 30) {
          bucketResults.push({
            kind: 'group',
            key: g.id,
            label: g.name,
            sub: `${g.type.toUpperCase()} · ${g.overlap} in target`,
            already: state.exclude.groups.includes(g.id),
            score: score + 5
          });
        }
      }
      bucketResults.sort((a, b) => b.score - a.score);

      for (const s of index.students) {
        if (!ev.includedIds.has(s.id)) continue;
        const score = Math.max(
          fuzzyScore(q, s.full_name),
          fuzzyScore(q, `${s.full_name} ${s.class_name} ${s.level}`),
          fuzzyScore(q, s.searchText)
        );
        if (score >= 28) {
          studentResults.push({
            student: s,
            already: state.exclude.students.includes(s.id) || ev.excludedReasons.has(s.id),
            viaReasons: ev.excludedReasons.get(s.id) || [],
            score
          });
        }
      }
      studentResults.sort((a, b) => b.score - a.score);
    }

    const chipBtn = (active, clsActive, clsIdle) =>
      `px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${active ? clsActive : clsIdle}`;
    const incActive = 'border-emerald-500 bg-emerald-600 text-white shadow-xs';
    const incIdle = 'border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-black text-slate-700 dark:text-neutral-200 hover:border-emerald-400';
    const excActive = 'border-rose-500 bg-rose-600 text-white shadow-xs';
    const excIdle = 'border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-slate-700 dark:text-neutral-200 hover:border-rose-400';

    containerEl.innerHTML = `
      <div class="space-y-3 text-xs">
        ${index.students.length === 0 ? `
          <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-semibold">
            No active students in People yet. Add students first before targeting recipients.
          </div>
        ` : `
          <!-- STEP 1: INCLUDE TARGETS -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">1. Send To (Include)</span>
              <button type="button" data-toggle-all
                class="${chipBtn(state.include.allStudents, incActive, incIdle)}">
                ${state.include.allStudents ? icon('check', 'w-3.5 h-3.5') : ''}
                All Students (${index.students.length})
              </button>
            </div>

            ${index.levels.length ? `
              <div>
                <div class="text-[10px] font-bold uppercase text-slate-400 mb-1">Levels</div>
                <div class="flex flex-wrap gap-1.5">
                  ${index.levels.map((l) => `
                    <button type="button" data-inc-level="${escapeHtml(l.name)}"
                      class="${chipBtn(state.include.levels.includes(l.name), incActive, incIdle)}">
                      <span>${escapeHtml(l.name)}</span>
                      <span class="opacity-75 text-[10px]">(${l.count})</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${index.classes.length ? `
              <div>
                <div class="text-[10px] font-bold uppercase text-slate-400 mb-1">Classes</div>
                <div class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  ${index.classes.map((c) => `
                    <button type="button" data-inc-class="${escapeHtml(c.name)}"
                      class="${chipBtn(state.include.classes.includes(c.name), incActive, incIdle)}">
                      <span>${escapeHtml(c.name)}</span>
                      <span class="opacity-75 text-[10px]">(${c.count})</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${index.groups.length ? `
              <div>
                <div class="text-[10px] font-bold uppercase text-slate-400 mb-1">Groups</div>
                <div class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  ${index.groups.map((g) => `
                    <button type="button" data-inc-group="${escapeHtml(g.id)}"
                      class="${chipBtn(state.include.groups.includes(g.id), incActive, incIdle)}">
                      <span>${escapeHtml(g.name)}</span>
                      <span class="opacity-75 text-[10px]">(${g.count})</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <!-- STEP 2: EXCLUSION LIST (ACTIVE ONCE TARGETS ARE SELECTED) -->
          <div class="pt-3 border-t border-slate-200 dark:border-neutral-800 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">2. Exclusions</span>
                <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-neutral-900 text-slate-500 dark:text-neutral-400 font-bold">Optional</span>
              </div>
              ${hasAnyExclusions ? `
                <button type="button" data-clear-exclusions class="text-[11px] font-bold text-rose-500 hover:underline">Clear exclusions</button>
              ` : ''}
            </div>

            ${ev.isEmptyInclusion ? `
              <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-black border border-dashed border-slate-200 dark:border-neutral-800 text-[11px] text-slate-400">
                Select at least one Level, Class, Group, or All Students above to enable the exclusion list.
              </div>
            ` : `
              <!-- Fuzzy Search Bar -->
              <div class="relative">
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-3.5 h-3.5')}</span>
                <input type="search" data-exc-search value="${escapeHtml(searchQuery)}"
                  placeholder="Fuzzy search student, group, class, or level to exclude..."
                  aria-label="Fuzzy search exclusions"
                  class="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-black text-xs focus:outline-none focus:ring-2 focus:ring-rose-500" />
              </div>

              <!-- Fuzzy Search Results Dropdown -->
              ${q ? `
                <div class="rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 divide-y divide-slate-100 dark:divide-neutral-800 max-h-52 overflow-y-auto shadow-sm">
                  ${bucketResults.length === 0 && studentResults.length === 0 ? `
                    <div class="p-3 text-center text-[11px] text-slate-400">No included students, groups, classes, or levels match "${escapeHtml(q)}".</div>
                  ` : `
                    ${bucketResults.slice(0, 6).map((b) => `
                      <button type="button" data-pick-exc-bucket="${escapeHtml(b.kind)}" data-pick-exc-key="${escapeHtml(b.key)}"
                        class="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors">
                        <div class="min-w-0">
                          <div class="font-bold flex flex-wrap items-center gap-1.5">
                            <span class="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[9px] uppercase font-extrabold">Full ${escapeHtml(b.kind)}</span>
                            <span class="break-words">${escapeHtml(b.label)}</span>
                          </div>
                          <div class="text-[10px] text-slate-400">${escapeHtml(b.sub)}</div>
                        </div>
                        <span class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-lg ${b.already ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-neutral-900 text-rose-600 dark:text-rose-400'}">
                          ${b.already ? 'Excluded' : 'Exclude all'}
                        </span>
                      </button>
                    `).join('')}
                    ${studentResults.slice(0, 8).map((r) => `
                      <button type="button" data-pick-exc-student="${escapeHtml(r.student.id)}"
                        class="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors">
                        <div class="min-w-0">
                          <div class="font-bold break-words">${escapeHtml(r.student.full_name)}</div>
                          <div class="text-[10px] text-slate-400 break-words">
                            ${escapeHtml(r.student.class_name)} · ${escapeHtml(r.student.level)}
                            ${r.student.groups.length ? `· ${escapeHtml(r.student.groups.map((g) => g.name).join(', '))}` : ''}
                          </div>
                        </div>
                        <span class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-lg ${r.already ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-neutral-900 text-rose-600 dark:text-rose-400'}">
                          ${r.already ? (r.viaReasons.length ? `Excluded (${escapeHtml(r.viaReasons[0])})` : 'Excluded') : 'Exclude'}
                        </span>
                      </button>
                    `).join('')}
                  `}
                </div>
              ` : `
                <!-- Quick Full-Group / Level / Class Exclude Pills (Overlapping Targets Only) -->
                <div class="space-y-1.5">
                  <div class="flex items-center gap-1 text-[10px] font-bold">
                    <span class="text-slate-400 mr-1">Quick exclude full:</span>
                    ${[
                      ['class', `Classes (${overlappingClasses.length})`],
                      ['level', `Levels (${overlappingLevels.length})`],
                      ['group', `Groups (${overlappingGroups.length})`]
                    ].map(([tab, lbl]) => `
                      <button type="button" data-exc-tab="${tab}"
                        class="px-2 py-0.5 rounded-md ${excludeBucketTab === tab ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300' : 'text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200'}">${lbl}</button>
                    `).join('')}
                  </div>
                  <div class="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                    ${excludeBucketTab === 'level' ? (overlappingLevels.length ? overlappingLevels.map((l) => `
                      <button type="button" data-exc-level="${escapeHtml(l.name)}"
                        class="${chipBtn(state.exclude.levels.includes(l.name), excActive, excIdle)}">
                        <span>${escapeHtml(l.name)}</span>
                        <span class="opacity-75 text-[10px]">(-${l.overlap})</span>
                      </button>
                    `).join('') : '<span class="text-[11px] text-slate-400">No overlapping levels.</span>') : ''}
                    ${excludeBucketTab === 'class' ? (overlappingClasses.length ? overlappingClasses.map((c) => `
                      <button type="button" data-exc-class="${escapeHtml(c.name)}"
                        class="${chipBtn(state.exclude.classes.includes(c.name), excActive, excIdle)}">
                        <span>${escapeHtml(c.name)}</span>
                        <span class="opacity-75 text-[10px]">(-${c.overlap})</span>
                      </button>
                    `).join('') : '<span class="text-[11px] text-slate-400">No overlapping classes.</span>') : ''}
                    ${excludeBucketTab === 'group' ? (overlappingGroups.length ? overlappingGroups.map((g) => `
                      <button type="button" data-exc-group="${escapeHtml(g.id)}"
                        class="${chipBtn(state.exclude.groups.includes(g.id), excActive, excIdle)}">
                        <span>${escapeHtml(g.name)}</span>
                        <span class="opacity-75 text-[10px]">(-${g.overlap})</span>
                      </button>
                    `).join('') : '<span class="text-[11px] text-slate-400">No overlapping groups.</span>') : ''}
                  </div>
                </div>
              `}

              <!-- Active Exclusions Chips -->
              ${hasAnyExclusions ? `
                <div class="flex flex-wrap gap-1.5 pt-1">
                  ${state.exclude.levels.map((lvl) => `
                    <span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                      <span>Level: ${escapeHtml(lvl)}</span>
                      <button type="button" data-rm-exc-level="${escapeHtml(lvl)}" aria-label="Remove exclusion" class="hover:text-rose-900 dark:hover:text-white">${icon('x', 'w-3 h-3')}</button>
                    </span>
                  `).join('')}
                  ${state.exclude.classes.map((cls) => `
                    <span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                      <span>Class: ${escapeHtml(cls)}</span>
                      <button type="button" data-rm-exc-class="${escapeHtml(cls)}" aria-label="Remove exclusion" class="hover:text-rose-900 dark:hover:text-white">${icon('x', 'w-3 h-3')}</button>
                    </span>
                  `).join('')}
                  ${state.exclude.groups.map((gid) => `
                    <span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                      <span>Group: ${escapeHtml(index.groupById.get(gid)?.name || gid)}</span>
                      <button type="button" data-rm-exc-group="${escapeHtml(gid)}" aria-label="Remove exclusion" class="hover:text-rose-900 dark:hover:text-white">${icon('x', 'w-3 h-3')}</button>
                    </span>
                  `).join('')}
                  ${state.exclude.students.map((sid) => {
                    const st = index.studentById.get(sid);
                    return `
                      <span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                        <span>${escapeHtml(st ? `${st.full_name} (${st.class_name})` : sid)}</span>
                        <button type="button" data-rm-exc-student="${escapeHtml(sid)}" aria-label="Remove exclusion" class="hover:text-rose-900 dark:hover:text-white">${icon('x', 'w-3 h-3')}</button>
                      </span>
                    `;
                  }).join('')}
                </div>
              ` : ''}
            `}
          </div>

          <!-- STEP 3: ROBUST ERROR-PREVENTION SUMMARY & AUDIT DRAWER -->
          <div class="pt-3 border-t border-slate-200 dark:border-neutral-800 space-y-2">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-black border border-slate-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span class="text-slate-500 dark:text-neutral-400">Included <strong class="text-slate-900 dark:text-white">${ev.includedCount}</strong></span>
                <span class="text-slate-400">−</span>
                <span class="text-rose-600 dark:text-rose-400">Excluded <strong>${ev.excludedCount}</strong></span>
                <span class="text-slate-400">=</span>
                <span class="px-2 py-0.5 rounded-lg ${ev.finalStudents.length > 0 ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'}">
                  Final: ${ev.finalStudents.length} student${ev.finalStudents.length === 1 ? '' : 's'} · ${ev.finalCaregiverCount} caregiver${ev.finalCaregiverCount === 1 ? '' : 's'}
                </span>
              </div>
              ${ev.includedCount > 0 ? `
                <button type="button" data-toggle-preview class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1">
                  ${icon('eye', 'w-3.5 h-3.5')}
                  <span>${previewExpanded ? 'Hide list' : 'Verify list'}</span>
                </button>
              ` : ''}
            </div>

            ${ev.conflicts.length ? `
              <div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  ${icon('alert', 'w-4 h-4 shrink-0')}
                  <span><strong>Conflict:</strong> ${escapeHtml(ev.conflicts.map((c) => c.label).join(', '))} selected in both Include &amp; Exclude (Exclude wins).</span>
                </div>
                <button type="button" data-resolve-conflicts class="shrink-0 px-2 py-1 rounded-lg bg-amber-200/80 dark:bg-amber-900 text-amber-950 dark:text-amber-100 font-bold">Resolve</button>
              </div>
            ` : ''}

            ${ev.isAllExcluded ? `
              <div class="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1.5">
                ${icon('alert', 'w-4 h-4 shrink-0')}
                <span>All ${ev.includedCount} included student(s) are excluded — 0 final recipients. Adjust exclusions before sending.</span>
              </div>
            ` : ''}

            ${ev.noCaregiverStudents.length ? `
              <div class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] flex items-center gap-1.5">
                ${icon('alert', 'w-4 h-4 shrink-0')}
                <span><strong>${ev.noCaregiverStudents.length} student(s)</strong> have no active caregiver (${escapeHtml(ev.noCaregiverStudents.slice(0, 3).map((s) => s.full_name).join(', '))}${ev.noCaregiverStudents.length > 3 ? '…' : ''}) and will be skipped.</span>
              </div>
            ` : ''}

            ${(existingSentStudentIds.size > 0 || existingFailedStudentIds.size > 0) && ev.finalStudents.length > 0 ? `
              <div class="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 text-[11px] font-semibold flex items-center gap-1.5">
                ${icon('shield', 'w-4 h-4 shrink-0')}
                <span><strong>Duplicate Guard:</strong> ${ev.alreadySentStudents.length} already sent (auto-skipped)${ev.failedRetryStudents.length ? ` · <strong class="text-rose-600 dark:text-rose-400">${ev.failedRetryStudents.length} failed (will retry)</strong>` : ''} · <strong>${ev.newStudents.length} new student(s)</strong> (${ev.dispatchableCaregiverCount} caregiver(s) to queue).</span>
              </div>
            ` : ''}

            ${previewExpanded && ev.includedCount > 0 ? `
              <div class="rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-2.5 space-y-2 max-h-48 overflow-y-auto text-[11px]">
                <div>
                  <div class="font-extrabold uppercase text-[10px] text-emerald-600 dark:text-emerald-400 mb-1">Will Receive (${ev.finalStudents.length})</div>
                  ${ev.finalStudents.length ? `
                    <div class="space-y-1">
                      ${ev.finalStudents.map((s) => `
                        <div class="flex items-center justify-between gap-2 py-0.5">
                          <span class="break-words"><strong>${escapeHtml(s.full_name)}</strong> <span class="text-slate-400">(${escapeHtml(s.class_name)} · ${escapeHtml(s.level)})</span></span>
                          <span class="shrink-0 text-[10px] font-bold ${existingSentStudentIds.has(s.id) ? 'text-sky-500' : (existingFailedStudentIds.has(s.id) ? 'text-rose-500' : (s.activeCaregivers.length ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'))}">
                            ${existingSentStudentIds.has(s.id) ? 'Already sent' : (existingFailedStudentIds.has(s.id) ? 'Retry failed' : (s.activeCaregivers.length ? `${s.activeCaregivers.length} CG` : 'No CG'))}
                          </span>
                        </div>
                      `).join('')}
                    </div>
                  ` : `<div class="text-slate-400">None</div>`}
                </div>
                ${ev.excludedStudents.length ? `
                  <div class="pt-2 border-t border-slate-100 dark:border-neutral-800">
                    <div class="font-extrabold uppercase text-[10px] text-rose-500 mb-1">Excluded (${ev.excludedStudents.length})</div>
                    <div class="space-y-1">
                      ${ev.excludedStudents.map(({ student: s, reasons }) => `
                        <div class="flex items-center justify-between gap-2 py-0.5">
                          <span class="break-words line-through text-slate-400">${escapeHtml(s.full_name)} (${escapeHtml(s.class_name)})</span>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <span class="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[10px] font-semibold">${escapeHtml(reasons.join(', '))}</span>
                            ${state.exclude.students.includes(s.id) ? `<button type="button" data-rm-exc-student="${escapeHtml(s.id)}" class="text-[10px] font-bold text-emerald-600 hover:underline">Restore</button>` : ''}
                          </div>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                ` : ''}
              </div>
            ` : ''}
          </div>
        `}
      </div>
    `;

    // Bind events
    const toggleItem = (arr, val) => {
      const i = arr.indexOf(val);
      if (i >= 0) arr.splice(i, 1);
      else arr.push(val);
    };

    containerEl.querySelector('[data-toggle-all]')?.addEventListener('click', () => {
      state.include.allStudents = !state.include.allStudents;
      render();
    });
    containerEl.querySelectorAll('[data-inc-level]').forEach((b) => b.addEventListener('click', () => {
      toggleItem(state.include.levels, b.getAttribute('data-inc-level'));
      render();
    }));
    containerEl.querySelectorAll('[data-inc-class]').forEach((b) => b.addEventListener('click', () => {
      toggleItem(state.include.classes, b.getAttribute('data-inc-class'));
      render();
    }));
    containerEl.querySelectorAll('[data-inc-group]').forEach((b) => b.addEventListener('click', () => {
      toggleItem(state.include.groups, b.getAttribute('data-inc-group'));
      render();
    }));

    containerEl.querySelectorAll('[data-exc-tab]').forEach((b) => b.addEventListener('click', () => {
      excludeBucketTab = b.getAttribute('data-exc-tab');
      render();
    }));
    containerEl.querySelectorAll('[data-exc-level]').forEach((b) => b.addEventListener('click', () => {
      toggleItem(state.exclude.levels, b.getAttribute('data-exc-level'));
      render();
    }));
    containerEl.querySelectorAll('[data-exc-class]').forEach((b) => b.addEventListener('click', () => {
      toggleItem(state.exclude.classes, b.getAttribute('data-exc-class'));
      render();
    }));
    containerEl.querySelectorAll('[data-exc-group]').forEach((b) => b.addEventListener('click', () => {
      toggleItem(state.exclude.groups, b.getAttribute('data-exc-group'));
      render();
    }));

    containerEl.querySelectorAll('[data-pick-exc-bucket]').forEach((b) => b.addEventListener('click', () => {
      const kind = b.getAttribute('data-pick-exc-bucket');
      const key = b.getAttribute('data-pick-exc-key');
      if (kind === 'level' && !state.exclude.levels.includes(key)) state.exclude.levels.push(key);
      if (kind === 'class' && !state.exclude.classes.includes(key)) state.exclude.classes.push(key);
      if (kind === 'group' && !state.exclude.groups.includes(key)) state.exclude.groups.push(key);
      searchQuery = '';
      render();
    }));
    containerEl.querySelectorAll('[data-pick-exc-student]').forEach((b) => b.addEventListener('click', () => {
      const sid = b.getAttribute('data-pick-exc-student');
      if (!state.exclude.students.includes(sid)) state.exclude.students.push(sid);
      searchQuery = '';
      render();
    }));

    containerEl.querySelectorAll('[data-rm-exc-level]').forEach((b) => b.addEventListener('click', () => {
      state.exclude.levels = state.exclude.levels.filter((x) => x !== b.getAttribute('data-rm-exc-level'));
      render();
    }));
    containerEl.querySelectorAll('[data-rm-exc-class]').forEach((b) => b.addEventListener('click', () => {
      state.exclude.classes = state.exclude.classes.filter((x) => x !== b.getAttribute('data-rm-exc-class'));
      render();
    }));
    containerEl.querySelectorAll('[data-rm-exc-group]').forEach((b) => b.addEventListener('click', () => {
      state.exclude.groups = state.exclude.groups.filter((x) => x !== b.getAttribute('data-rm-exc-group'));
      render();
    }));
    containerEl.querySelectorAll('[data-rm-exc-student]').forEach((b) => b.addEventListener('click', () => {
      state.exclude.students = state.exclude.students.filter((x) => x !== b.getAttribute('data-rm-exc-student'));
      render();
    }));

    containerEl.querySelector('[data-clear-exclusions]')?.addEventListener('click', () => {
      state.exclude = { levels: [], classes: [], groups: [], students: [] };
      searchQuery = '';
      render();
    });

    containerEl.querySelector('[data-resolve-conflicts]')?.addEventListener('click', () => {
      state.include.levels = state.include.levels.filter((l) => !state.exclude.levels.includes(l));
      state.include.classes = state.include.classes.filter((c) => !state.exclude.classes.includes(c));
      state.include.groups = state.include.groups.filter((g) => !state.exclude.groups.includes(g));
      render();
    });

    containerEl.querySelector('[data-toggle-preview]')?.addEventListener('click', () => {
      previewExpanded = !previewExpanded;
      render();
    });

    const searchInput = containerEl.querySelector('[data-exc-search]');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        searchQuery = e.target.value;
        render();
        const nextInput = containerEl.querySelector('[data-exc-search]');
        if (nextInput) {
          nextInput.focus();
          if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
        }
      });
    }
  }

  render();

  return {
    getEvaluation: () => evaluateTargeting(state, index, existingSentStudentIds, existingFailedStudentIds),
    getConfig: () => normalizeTargetConfig(state),
    getSummary: () => summarizeTargetConfig(state, index),
    index
  };
}
