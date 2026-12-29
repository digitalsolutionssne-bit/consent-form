// Automatic "What's New" Changelog Modal with Device-Aware (Desktop vs Mobile) Walkthrough Clips

import { escapeHtml, icon, openCustomModal } from './ui.js';

const SEEN_STORAGE_KEY = 'cf_seen_changelog_version';
let _cachedChangelog = null;
let _modalOpen = false;

export function isMobileViewport() {
  try {
    if (window.matchMedia && window.matchMedia('(max-width: 767px)').matches) return true;
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 900) return true;
  } catch {}
  return window.innerWidth < 768;
}

export async function fetchChangelog(forceRefresh = false) {
  if (_cachedChangelog && !forceRefresh) return _cachedChangelog;
  try {
    const res = await fetch(`./changelog.json?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.releases) || !data.releases.length) return null;
    _cachedChangelog = data;
    return data;
  } catch {
    return null;
  }
}

export function getSeenChangelogVersion() {
  try {
    return localStorage.getItem(SEEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function markChangelogSeen(version) {
  if (!version) return;
  try {
    localStorage.setItem(SEEN_STORAGE_KEY, String(version));
  } catch {}
  const dot = document.getElementById('whats-new-dot');
  if (dot) dot.classList.add('hidden');
}

export async function openChangelogModal({ force = false } = {}) {
  if (_modalOpen) return;
  const data = await fetchChangelog(true);
  if (!data || !data.releases?.length) return;

  const latestVersion = String(data.latestVersion || data.releases[0].version || '');
  const seenVersion = getSeenChangelogVersion();
  if (!force && latestVersion && seenVersion === latestVersion) return;

  const mobile = isMobileViewport();
  let activeReleaseIdx = 0;

  function renderReleaseBody(rel) {
    const items = Array.isArray(rel.items) ? rel.items : [];
    const deviceLabel = mobile ? 'Mobile Guide' : 'Desktop Guide';

    return `
      <div class="space-y-4 text-xs">
        <div class="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 space-y-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider">New Update</span>
            <span class="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">${escapeHtml(rel.date || '')}</span>
          </div>
          <div class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug pt-0.5">${escapeHtml(rel.headline || "What's New")}</div>
          ${rel.intro ? `<p class="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">${escapeHtml(rel.intro)}</p>` : ''}
        </div>

        <div class="space-y-3.5">
          ${items.map((item) => {
            const vidSrc = item.video ? (mobile ? (item.video.mobile || item.video.desktop) : (item.video.desktop || item.video.mobile)) : '';
            const frameCls = mobile
              ? 'mx-auto w-full max-w-[260px] rounded-2xl border border-slate-200 dark:border-neutral-800 bg-black overflow-hidden shadow-md'
              : 'w-full rounded-2xl border border-slate-200 dark:border-neutral-800 bg-black overflow-hidden shadow-md';

            return `
              <div class="p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-neutral-800 bg-slate-50/60 dark:bg-black/60 space-y-2.5">
                <div class="flex items-start gap-2">
                  <span class="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0">${icon('sparkles', 'w-4 h-4')}</span>
                  <div class="min-w-0 flex-1">
                    <h4 class="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">${escapeHtml(item.title)}</h4>
                    <p class="mt-1 text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">${escapeHtml(item.summary)}</p>
                  </div>
                </div>
                ${vidSrc ? `
                  <div class="space-y-1.5 pt-1">
                    <div class="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <span>Quick Demo</span>
                      <span class="px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-neutral-900 text-slate-600 dark:text-neutral-300">${deviceLabel}</span>
                    </div>
                    <div class="${frameCls}">
                      <video controls playsinline muted loop preload="metadata" class="w-full h-auto block" src="${escapeHtml(vidSrc)}"></video>
                    </div>
                    ${item.video?.caption ? `<div class="text-[11px] text-slate-500 dark:text-neutral-400 text-center">${escapeHtml(item.video.caption)}</div>` : ''}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>

        ${data.releases.length > 1 ? `
          <div class="pt-2 border-t border-slate-200 dark:border-neutral-800 flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold uppercase text-slate-400 mr-1">Updates:</span>
            ${data.releases.map((r, idx) => `
              <button type="button" data-changelog-rel="${idx}"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${idx === activeReleaseIdx ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-300'}">
                ${escapeHtml(r.date || r.version)}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  _modalOpen = true;
  openCustomModal({
    id: 'whatsNewChangelogModal',
    title: "What's New in Consent Form Platform",
    maxWidth: 'max-w-2xl',
    bodyHtml: `<div id="changelog-modal-content">${renderReleaseBody(data.releases[0])}</div>`,
    footerHtml: `
      <button type="button" id="btn-changelog-got-it" class="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
        ${icon('check', 'w-4 h-4')} Got It
      </button>
    `,
    onMount: (overlay, close) => {
      const finish = () => {
        markChangelogSeen(latestVersion);
        _modalOpen = false;
        close();
      };

      const rebindReleaseTabs = () => {
        overlay.querySelectorAll('[data-changelog-rel]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeReleaseIdx = Number(btn.getAttribute('data-changelog-rel')) || 0;
            const slot = overlay.querySelector('#changelog-modal-content');
            if (slot) slot.innerHTML = renderReleaseBody(data.releases[activeReleaseIdx]);
            rebindReleaseTabs();
          });
        });
      };
      rebindReleaseTabs();

      overlay.querySelector('#btn-changelog-got-it')?.addEventListener('click', finish);
      overlay.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => {
          markChangelogSeen(latestVersion);
          _modalOpen = false;
        });
      });
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          markChangelogSeen(latestVersion);
          _modalOpen = false;
        }
      });
    }
  });
}

export async function checkAndShowChangelogOnUpdate() {
  const data = await fetchChangelog(true);
  if (!data || !data.releases?.length) return;

  const latestVersion = String(data.latestVersion || data.releases[0].version || '');
  const seenVersion = getSeenChangelogVersion();
  const hasUnseen = Boolean(latestVersion && seenVersion !== latestVersion);

  const dot = document.getElementById('whats-new-dot');
  if (dot) dot.classList.toggle('hidden', !hasUnseen);

  if (hasUnseen) {
    await openChangelogModal({ force: false });
  }
}
