// Dual-Hosting API Transport Client
// - Same-origin on Cloudflare Worker stable URL and Google AI Studio (Express proxy)
// - Automatically routes to WORKER_URL on GitHub Pages static failover
// - Attaches HttpOnly cookies (same-origin) + Bearer JWT fallback (cross-origin) + clientId

export function getConsentConfig() {
  return window.CONSENT_CONFIG || {
    APP_ENV: 'Dev',
    APP_VERSION: '1.0.0',
    WORKER_URL: '',
    GAS_URL: '',
    PRIMARY_URL: '',
    SECONDARY_URL: ''
  };
}

export function isStaticGithubHost() {
  const host = (window.location.hostname || '').toLowerCase();
  return !host || host === 'github.io' || host.endsWith('.github.io') || window.location.protocol === 'file:';
}

export function isWorkerHost() {
  const host = (window.location.hostname || '').toLowerCase();
  return host.endsWith('.workers.dev');
}

export function getApiBaseUrl() {
  const cfg = getConsentConfig();
  if (isStaticGithubHost()) {
    return (cfg.WORKER_URL || '').replace(/\/+$/, '');
  }
  return window.location.origin.replace(/\/+$/, '');
}

export function getClientId() {
  try {
    let cid = sessionStorage.getItem('cf_client_id');
    if (!cid) {
      cid = 'cli_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessionStorage.setItem('cf_client_id', cid);
    }
    return cid;
  } catch {
    return 'cli_' + Date.now().toString(36);
  }
}

export function getStoredToken() {
  try {
    return sessionStorage.getItem('cf_jwt') || localStorage.getItem('cf_jwt') || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      sessionStorage.setItem('cf_jwt', token);
      localStorage.setItem('cf_jwt', token);
    } else {
      sessionStorage.removeItem('cf_jwt');
      localStorage.removeItem('cf_jwt');
    }
  } catch {}
}

export async function apiRequest(path, { method = 'GET', body = null, timeoutMs = 25000 } = {}) {
  const base = getApiBaseUrl();
  const url = `${base}${path.startsWith('/') ? path : '/' + path}`;
  const headers = { 'X-Client-Id': getClientId() };
  if (body !== null && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers,
      credentials: 'include',
      body: body === null ? undefined : (typeof body === 'string' || body instanceof FormData ? body : JSON.stringify(body)),
      signal: controller.signal
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch {}
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        authError: res.status === 401 || Boolean(data?.authError),
        error: data?.error || `HTTP ${res.status}`
      };
    }
    return data || { ok: true };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err?.name === 'AbortError' ? 'Request timed out' : (err?.message || 'Network error')
    };
  } finally {
    clearTimeout(timer);
  }
}

export function getExportCsvUrl(formId) {
  const base = getApiBaseUrl();
  return `${base}/api/forms/${encodeURIComponent(formId)}/export-csv`;
}
