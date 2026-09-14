/**
 * Server Config — stores the local ORIS backend URL
 * (e.g. http://192.168.1.10:8000 on the rig's local WiFi)
 * Falls back to localhost for development.
 */

const SERVER_KEY = 'nwis_server_url';
function getDefaultServer(): string {
  if (typeof window !== 'undefined' && window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${proto}//${window.location.hostname}:8000`;
  }
  return 'http://127.0.0.1:8000';
}

export function getServerUrl(): string {
  return localStorage.getItem(SERVER_KEY) || getDefaultServer();
}

export function setServerUrl(url: string): void {
  const clean = url.trim().replace(/\/$/, '');
  localStorage.setItem(SERVER_KEY, clean);
}

export function getWsUrl(): string {
  return getServerUrl().replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
}

/** Probe the backend to see if it's reachable */
export async function probeServer(url?: string): Promise<boolean> {
  const base = (url ?? getServerUrl()).trim().replace(/\/$/, '');
  try {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${base}/health`, { signal: ctrl.signal });
    clearTimeout(timeout);
    return res.ok;
  } catch {
    try {
      // Fallback — try /api/wells (backend may not have /health)
      const ctrl2 = new AbortController();
      const timeout2 = setTimeout(() => ctrl2.abort(), 4000);
      const res2 = await fetch(`${base}/api/wells`, { signal: ctrl2.signal });
      clearTimeout(timeout2);
      return res2.status < 500;
    } catch {
      return false;
    }
  }
}
