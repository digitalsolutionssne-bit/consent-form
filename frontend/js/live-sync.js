// WebSocket Live Presence + Silent Background Auto-Sync (AI Studio WS <-> GitHub Pages)

import { getClientId, isStaticGithubHost } from './api.js';

let ws = null;
let reconnectTimer = null;
let dataSyncTimer = null;
let onDeltaCallback = null;
let currentView = 'dashboard';
let isWsConnected = false;

function getWsUrl() {
  if (isStaticGithubHost()) return '';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

function updatePresencePill(count, mode = 'live') {
  const pill = document.getElementById('live-presence-pill');
  const txt = document.getElementById('live-presence-text');
  if (!pill || !txt) return;
  pill.classList.remove('hidden');
  pill.classList.add('inline-flex');
  if (mode === 'live') {
    const n = Math.max(1, Number(count || 1));
    txt.textContent = String(n);
    pill.title = `${n} live session${n > 1 ? 's' : ''} connected · auto-sync active`;
  } else {
    txt.textContent = 'Sync';
    pill.title = 'Silent auto-sync active';
  }
}

// Always-on lightweight silent check (every 5s while tab visible) so inbound
// WhatsApp webhook replies on Cloudflare Worker appear automatically without full-page reloads.
function startSilentDataSync() {
  if (dataSyncTimer) return;
  dataSyncTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (typeof onDeltaCallback === 'function') onDeltaCallback('poll');
  }, 5000);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && typeof onDeltaCallback === 'function') {
    onDeltaCallback('poll');
  }
});

function connectWs() {
  const url = getWsUrl();
  if (!url) {
    updatePresencePill(1, 'poll');
    return;
  }

  try {
    ws = new WebSocket(url);
  } catch {
    updatePresencePill(1, 'poll');
    return;
  }

  ws.addEventListener('open', () => {
    isWsConnected = true;
    ws.send(JSON.stringify({
      type: 'presence:join',
      clientId: getClientId(),
      view: currentView
    }));
  });

  ws.addEventListener('message', (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'presence:update') {
        updatePresencePill(msg.count, 'live');
      } else if (msg.type && msg.type.startsWith('delta:')) {
        if (typeof onDeltaCallback === 'function') {
          onDeltaCallback(msg.type.slice(6), msg.payload);
        }
      }
    } catch {}
  });

  ws.addEventListener('close', () => {
    isWsConnected = false;
    updatePresencePill(1, 'poll');
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectWs, 8000);
  });

  ws.addEventListener('error', () => {
    try { ws.close(); } catch {}
  });
}

window.addEventListener('pagehide', () => {
  if (!isStaticGithubHost() && navigator.sendBeacon) {
    try {
      navigator.sendBeacon('/api/presence/leave', JSON.stringify({ clientId: getClientId() }));
    } catch {}
  }
});

export const LiveSync = {
  init(onDelta) {
    onDeltaCallback = onDelta;
    startSilentDataSync();
    connectWs();
  },
  setView(viewName) {
    currentView = viewName;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'presence:view', view: viewName }));
      } catch {}
    }
  },
  emit(domain, payload = {}) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'live:emit', domain, payload }));
      } catch {}
    }
  },
  isConnected: () => isWsConnected
};
