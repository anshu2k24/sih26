import { getServerUrl } from './serverConfig';

export interface ApiWorkerRegistration {
  workerId: string;
  name: string;
  role: string;
  zone: string;
}

export interface ApiAlertLog {
  workerId: string;
  alertId: string;
  type?: string;
  severity?: string;
  message?: string;
  zone?: string;
  timestamp?: string;
  acknowledged?: boolean;
}

export interface WellItem {
  well_id: string;
  status?: string;
  name?: string;
  field?: string;
  operator?: string;
  water_depth_m?: number;
}

function getApiBase(): string {
  return getServerUrl();
}

async function post<T>(path: string, body: unknown): Promise<T | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const baseUrl = getApiBase();
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    clearTimeout(t);
    return null;
  }
}

/** Register worker with backend */
export async function registerWorker(data: ApiWorkerRegistration): Promise<void> {
  await post('/api/safety/workers', data);
}

/** Log an acknowledged alert to backend; returns true if confirmed by server */
export async function logAlertAcknowledgement(data: ApiAlertLog): Promise<boolean> {
  let confirmed = false;
  if (data.alertId) {
    const res = await post(`/api/alerts/${encodeURIComponent(data.alertId)}/acknowledge`, {
      worker_id: data.workerId,
      mode: 'OFFLINE_FIELD_MODE',
      timestamp: data.timestamp || new Date().toISOString(),
    });
    if (res !== null) confirmed = true;
  }
  const r2 = await post('/api/safety/alerts/ack', {
    workerId: data.workerId,
    alertId: data.alertId,
    severity: data.severity,
    message: data.message,
    timestamp: data.timestamp || new Date().toISOString(),
  });
  if (r2 !== null) confirmed = true;

  return confirmed;
}

/** Fetch available wells dynamically from backend API */
export async function fetchWells(): Promise<string[]> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const baseUrl = getApiBase();
    let token: string | null = null;
    if (typeof localStorage !== 'undefined') {
      token = localStorage.getItem('sb-access-token');
      if (!token) {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
            try {
              const parsed = JSON.parse(localStorage.getItem(key) || '{}');
              token = parsed.access_token || parsed?.currentSession?.access_token || null;
              if (token) break;
            } catch {
              // Ignore JSON parse errors
            }
          }
        }
      }
    }
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch(`${baseUrl}/api/wells`, { headers, signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return ["15/9-F-15", "15/9-F-14", "15/9-F-12", "15/9-F-4", "15/9-F-5", "15/9-F-7", "15/9-F-9", "15/9-F-1", "15/9-F-11"];
    const data = await res.json();
    const result = (data.wells || []).map((w: any) => (typeof w === 'string' ? w : w.well_id));
    return result.length > 0 ? result : ["15/9-F-15", "15/9-F-14", "15/9-F-12", "15/9-F-4", "15/9-F-5", "15/9-F-7", "15/9-F-9", "15/9-F-1", "15/9-F-11"];
  } catch {
    clearTimeout(t);
    return ["15/9-F-15", "15/9-F-14", "15/9-F-12", "15/9-F-4", "15/9-F-5", "15/9-F-7", "15/9-F-9", "15/9-F-1", "15/9-F-11"];
  }
}

/** Fetch well telemetry state */
export async function fetchWellState(wellId: string): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const baseUrl = getApiBase();
    const res = await fetch(`${baseUrl}/api/wells/${encodeURIComponent(wellId)}/state`, {
      headers: { 'Authorization': 'Bearer MobileWorker' },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(t);
    return null;
  }
}
