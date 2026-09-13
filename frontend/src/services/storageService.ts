// Worker profile stored in Local Storage
export interface WorkerProfile {
  workerId: string;
  name: string;
  role: string;
  zone: string;
  registeredAt: string;
}

const STORAGE_KEY = 'nwis_worker_profile';

export function saveWorkerProfile(profile: WorkerProfile): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export function loadWorkerProfile(): WorkerProfile | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as WorkerProfile;
  } catch {
    return null;
  }
}

export function clearWorkerProfile(): void {
  localStorage.removeItem(STORAGE_KEY);
}

// Alert history stored in Local Storage (max 200 entries)
export interface DrillAlert {
  id: string;
  wellId: string;
  md: number;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  timestamp: Date;
  acknowledged?: boolean;
  acknowledgedAt?: string;
  ackStatus?: 'SERVER_CONFIRMED' | 'LOCAL_ONLY';
}

const HISTORY_KEY = 'nwis_alert_history';
const MAX_HISTORY = 200;

export function saveAlertToHistory(alert: DrillAlert): void {
  const history = loadAlertHistory();
  // Avoid duplicate entries with same ID
  const existingIdx = history.findIndex((a) => a.id === alert.id);
  if (existingIdx !== -1) {
    history[existingIdx] = alert;
  } else {
    history.unshift(alert);
  }
  if (history.length > MAX_HISTORY) history.splice(MAX_HISTORY);
  
  const serializable = history.map((a) => ({
    ...a,
    timestamp: a.timestamp instanceof Date ? a.timestamp.toISOString() : a.timestamp,
  }));
  localStorage.setItem(HISTORY_KEY, JSON.stringify(serializable));
}

export function loadAlertHistory(): DrillAlert[] {
  const raw = localStorage.getItem(HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as (Omit<DrillAlert, 'timestamp'> & { timestamp: string })[];
    return parsed.map((a) => ({
      ...a,
      timestamp: new Date(a.timestamp),
    }));
  } catch {
    return [];
  }
}

export function acknowledgeAlertInHistory(
  alertId: string,
  ackStatus: 'SERVER_CONFIRMED' | 'LOCAL_ONLY' = 'LOCAL_ONLY'
): void {
  const history = loadAlertHistory();
  const target = history.find((a) => a.id === alertId);
  if (target) {
    target.acknowledged = true;
    target.acknowledgedAt = new Date().toISOString();
    target.ackStatus = ackStatus;
    const serializable = history.map((a) => ({
      ...a,
      timestamp: a.timestamp instanceof Date ? a.timestamp.toISOString() : a.timestamp,
    }));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(serializable));
  }
}

export function clearAlertHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}
