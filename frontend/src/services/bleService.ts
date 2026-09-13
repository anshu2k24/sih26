// BLE Service for Worker Safety Alert
// Implements Web Bluetooth GATT Client connecting to hardware safety gateway
// Strictly truthful: NO virtual/simulated connection states in production.

export type BleLifecycleState =
  | 'BLUETOOTH_UNAVAILABLE'
  | 'PERMISSION_REQUIRED'
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DISCONNECTING'
  | 'ERROR';

export interface BleAlert {
  id: string;
  isAuthoritativeId: boolean; // true if supplied by authoritative hardware gateway
  type:
    | 'EVACUATION'
    | 'GAS_LEAK'
    | 'FIRE'
    | 'MEDICAL'
    | 'DRILL'
    | 'ALL_CLEAR'
    | 'WELL_KICK'
    | 'LOST_CIRCULATION'
    | 'STUCK_PIPE'
    | 'EQUIPMENT_FAILURE';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  message: string;
  zone?: string;
  timestamp: Date;
  sequence?: number;
  raw?: string;
}

export interface BleConnectionState {
  lifecycle: BleLifecycleState;
  supported: boolean;
  connected: boolean;
  deviceName?: string;
  error?: string;
}

export const SERVICE_UUID =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_BLE_SERVICE_UUID) ||
  '0000ffe0-0000-1000-8000-00805f9b34fb';
export const ALERT_CHAR_UUID =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_BLE_ALERT_CHARACTERISTIC_UUID) ||
  '0000ffe1-0000-1000-8000-00805f9b34fb';

const ALERT_TYPE_MAP: Record<string, BleAlert['type']> = {
  EVAC: 'EVACUATION',
  EVACUATION: 'EVACUATION',
  GAS: 'GAS_LEAK',
  GAS_LEAK: 'GAS_LEAK',
  H2S: 'GAS_LEAK',
  FIRE: 'FIRE',
  MED: 'MEDICAL',
  MEDICAL: 'MEDICAL',
  DRILL: 'DRILL',
  OK: 'ALL_CLEAR',
  ALL_CLEAR: 'ALL_CLEAR',
  WELL_KICK: 'WELL_KICK',
  KICK: 'WELL_KICK',
  LOST_CIRCULATION: 'LOST_CIRCULATION',
  MUD_LOSS: 'LOST_CIRCULATION',
  LOSS: 'LOST_CIRCULATION',
  STUCK_PIPE: 'STUCK_PIPE',
  PACKOFF: 'STUCK_PIPE',
  EQUIPMENT_FAILURE: 'EQUIPMENT_FAILURE',
};

const SEVERITY_MAP: Record<BleAlert['type'], BleAlert['severity']> = {
  EVACUATION: 'CRITICAL',
  GAS_LEAK: 'CRITICAL',
  FIRE: 'CRITICAL',
  WELL_KICK: 'CRITICAL',
  LOST_CIRCULATION: 'CRITICAL',
  STUCK_PIPE: 'HIGH',
  EQUIPMENT_FAILURE: 'HIGH',
  MEDICAL: 'HIGH',
  DRILL: 'LOW',
  ALL_CLEAR: 'INFO',
};

/**
 * Validates and parses raw BLE characteristic packet.
 * Supports:
 * 1. JSON: {"alert_id": "ALT-01", "type": "GAS_LEAK", "severity": "CRITICAL", "zone": "Zone-A", "message": "...", "timestamp": 1790000000, "sequence": 1}
 * 2. Delimited: "ALERT_ID|TYPE|SEVERITY|ZONE|MESSAGE" (Authoritative ID)
 * 3. Legacy Delimited: "TYPE|ZONE|MESSAGE" (Client-generated temporary ID)
 */
export function parseAlertPayload(raw: string): BleAlert | null {
  if (!raw || typeof raw !== 'string') return null;
  // Disallow control characters (excluding newline, carriage return, tab)
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(raw)) return null;

  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null; // Application payload boundary check (512 bytes)

  // JSON format
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      const rawType = String(parsed.type || 'EVAC').toUpperCase();
      const type = ALERT_TYPE_MAP[rawType] || 'EVACUATION';
      const severity = (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'].includes(parsed.severity?.toUpperCase())
        ? parsed.severity.toUpperCase()
        : SEVERITY_MAP[type]) as BleAlert['severity'];

      const hasAuthId = Boolean(parsed.alert_id || parsed.id);
      const id = hasAuthId
        ? String(parsed.alert_id || parsed.id)
        : `temp-client-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      let timestamp = new Date();
      if (typeof parsed.timestamp === 'number') {
        timestamp = new Date(parsed.timestamp > 1e11 ? parsed.timestamp : parsed.timestamp * 1000);
      } else if (parsed.timestamp) {
        const d = new Date(parsed.timestamp);
        if (!isNaN(d.getTime())) timestamp = d;
      }

      const sequence = typeof parsed.sequence === 'number' ? parsed.sequence : undefined;

      return {
        id,
        isAuthoritativeId: hasAuthId,
        type,
        severity,
        message: String(parsed.message || 'Safety hazard detected in zone'),
        zone: parsed.zone ? String(parsed.zone) : undefined,
        timestamp,
        sequence,
        raw: trimmed,
      };
    } catch {
      // Fall through to delimited
    }
  }

  // Delimited format: TYPE|ZONE|MESSAGE or ALERT_ID|TYPE|SEVERITY|ZONE|MESSAGE
  const parts = trimmed.split('|').map((p) => p.trim());
  if (parts.length === 0 || !parts[0]) return null;

  let id: string;
  let isAuthoritativeId: boolean;
  let type: BleAlert['type'];
  let severity: BleAlert['severity'];
  let zone: string | undefined;
  let message: string;

  if (parts.length >= 5) {
    // 5-part delimited frame: Transmitter supplies authoritative alert ID
    id = parts[0];
    isAuthoritativeId = true;
    const typeKey = parts[1].toUpperCase();
    type = ALERT_TYPE_MAP[typeKey] || 'EVACUATION';
    const sevKey = parts[2].toUpperCase();
    severity = (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'].includes(sevKey)
      ? sevKey
      : SEVERITY_MAP[type]) as BleAlert['severity'];
    zone = parts[3] || undefined;
    message = parts.slice(4).join('|') || 'Safety Alert';
  } else {
    // Legacy 3-part delimited frame: Missing authoritative ID -> Client generates temporary local ID
    const typeKey = parts[0].toUpperCase();
    type = ALERT_TYPE_MAP[typeKey] || 'EVACUATION';
    severity = SEVERITY_MAP[type];
    zone = parts[1] || undefined;
    message = parts[2] || (parts[1] ? `Incident reported in ${parts[1]}` : 'Immediate attention required');
    id = `temp-client-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    isAuthoritativeId = false;
  }

  return {
    id,
    isAuthoritativeId,
    type,
    severity,
    message,
    zone,
    timestamp: new Date(),
    raw: trimmed,
  };
}

export type AlertCallback = (alert: BleAlert) => void;
export type DisconnectCallback = () => void;

export class BleService {
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private onAlertCallback: AlertCallback | null = null;
  private onDisconnectCallback: DisconnectCallback | null = null;

  /**
   * Evaluates whether Web Bluetooth is supported and available in the current execution context.
   * Strictly requires:
   * 1. Window execution environment
   * 2. Secure Context (HTTPS or localhost)
   * 3. navigator.bluetooth API presence
   */
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      window.isSecureContext === true &&
      typeof navigator !== 'undefined' &&
      'bluetooth' in navigator
    );
  }

  isSecureContext(): boolean {
    return typeof window !== 'undefined' && window.isSecureContext === true;
  }

  async connect(onAlert: AlertCallback, onDisconnect?: DisconnectCallback): Promise<BleConnectionState> {
    if (!this.isSupported()) {
      const reason = !this.isSecureContext()
        ? 'Bluetooth requires a secure context (HTTPS) on supported browsers.'
        : 'Web Bluetooth API is not supported in this browser. Use Google Chrome on Android or Edge on Desktop.';
      return {
        lifecycle: 'BLUETOOTH_UNAVAILABLE',
        supported: false,
        connected: false,
        error: reason,
      };
    }

    try {
      this.onAlertCallback = onAlert;
      this.onDisconnectCallback = onDisconnect || null;

      // Request physical BLE device via native browser pairing picker
      this.device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [SERVICE_UUID] }],
        optionalServices: [SERVICE_UUID],
      });

      this.device.addEventListener('gattserverdisconnected', () => {
        this.characteristic = null;
        if (this.onDisconnectCallback) {
          this.onDisconnectCallback();
        }
      });

      if (!this.device.gatt) {
        throw new Error('Bluetooth GATT server unavailable on selected device.');
      }

      // Connect to physical GATT server
      const server = await this.device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE_UUID);
      this.characteristic = await service.getCharacteristic(ALERT_CHAR_UUID);

      this.characteristic.addEventListener('characteristicvaluechanged', (event: Event) => {
        const target = event.target as BluetoothRemoteGATTCharacteristic;
        const value = target.value;
        if (!value) return;
        const decoder = new TextDecoder('utf-8');
        const raw = decoder.decode(value);
        const parsed = parseAlertPayload(raw);
        if (parsed && this.onAlertCallback) {
          this.onAlertCallback(parsed);
        }
      });

      await this.characteristic.startNotifications();

      return {
        lifecycle: 'CONNECTED',
        supported: true,
        connected: true,
        deviceName: this.device.name ?? 'NWIS Rig Safety Node',
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const isUserCancel =
        message.includes('User cancelled') ||
        message.includes('User canceled') ||
        (err instanceof DOMException && err.name === 'NotFoundError');

      return {
        lifecycle: isUserCancel ? 'PERMISSION_REQUIRED' : 'ERROR',
        supported: true,
        connected: false,
        error: isUserCancel ? 'Device pairing was cancelled or no beacon was selected.' : message,
      };
    }
  }

  async disconnect(): Promise<void> {
    if (this.characteristic) {
      try {
        await this.characteristic.stopNotifications();
      } catch (_) {
        /* ignore */
      }
    }
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.characteristic = null;
  }

  isConnected(): boolean {
    return this.device?.gatt?.connected ?? false;
  }

  getDeviceName(): string | undefined {
    return this.device?.name;
  }
}

export const bleService = new BleService();
