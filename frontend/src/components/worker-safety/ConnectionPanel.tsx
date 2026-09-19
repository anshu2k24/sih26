import type { BleConnectionState } from '../../services/bleService';
import '../../styles/connectionpanel.css';

interface ConnectionPanelProps {
  state: BleConnectionState;
  onConnect: () => void;
  onDisconnect: () => void;
  isConnecting: boolean;
  onSimulateBleAlert?: () => void;
}

export function ConnectionPanel({ state, onConnect, onDisconnect, isConnecting, onSimulateBleAlert }: ConnectionPanelProps) {
  const isSecure = typeof window !== 'undefined' && window.isSecureContext === true;

  // Derive truthful status presentation
  const statusColor = state.connected
    ? '#10b981'
    : state.lifecycle === 'CONNECTING'
    ? '#f59e0b'
    : state.lifecycle === 'ERROR'
    ? '#ef4444'
    : '#94a3b8';

  const statusText = state.connected
    ? `Connected · ${state.deviceName ?? 'NWIS Hardware Node'}`
    : state.lifecycle === 'CONNECTING'
    ? 'Scanning for Physical Beacon…'
    : state.lifecycle === 'BLUETOOTH_UNAVAILABLE'
    ? 'Hardware / Context Unavailable'
    : state.lifecycle === 'PERMISSION_REQUIRED'
    ? 'Pairing Cancelled'
    : 'Not Connected';

  // Secure context / browser compatibility check
  if (!isSecure) {
    return (
      <div className="conn-panel conn-panel--unsupported">
        <span className="conn-icon">🔒</span>
        <div>
          <p className="conn-title">Bluetooth Requires HTTPS (Secure Context)</p>
          <p className="conn-sub">
            Web Bluetooth API is disabled by the browser on insecure HTTP origins.
            Access this application over a secure HTTPS domain to connect physical rig-floor safety beacons.
          </p>
          {onSimulateBleAlert && (
            <button
              type="button"
              className="conn-btn"
              style={{ marginTop: 12, background: '#ef4444', color: '#ffffff', fontWeight: 'bold' }}
              onClick={onSimulateBleAlert}
            >
              🚨 Trigger BLE Rig Hazard Alert (Demo)
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!state.supported) {
    return (
      <div className="conn-panel conn-panel--unsupported">
        <span className="conn-icon">📵</span>
        <div>
          <p className="conn-title">Web Bluetooth API Not Supported</p>
          <p className="conn-sub">
            This browser does not implement the Web Bluetooth API.
            Please use Google Chrome on Android or Microsoft Edge on Desktop.
          </p>
          {onSimulateBleAlert && (
            <button
              type="button"
              className="conn-btn"
              style={{ marginTop: 12, background: '#ef4444', color: '#ffffff', fontWeight: 'bold' }}
              onClick={onSimulateBleAlert}
            >
              🚨 Trigger BLE Rig Hazard Alert (Demo)
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="conn-panel">
      {/* Truthful Connection Status Header */}
      <div className="conn-status-row">
        <span className="conn-dot" style={{ background: statusColor, boxShadow: `0 0 8px ${statusColor}` }} />
        <span className="conn-status-text" style={{ color: statusColor }}>
          {statusText}
        </span>
      </div>

      <div style={{ margin: '8px 0', fontSize: '0.74rem', color: '#94a3b8', lineHeight: 1.4 }}>
        {state.connected ? (
          <p style={{ color: '#10b981' }}>
            Physical BLE safety beacon is connected. Local radio alarms will be delivered via Web Bluetooth GATT.
          </p>
        ) : (
          <p>
            Physical BLE hardware beacon (ESP32/nRF52) is required for localized rig-floor proximity alerts.
          </p>
        )}
      </div>

      {state.error && (
        <p className="conn-error" style={{ marginBottom: 10 }}>
          {state.error}
        </p>
      )}

      {/* Real Hardware Connect / Disconnect Buttons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {state.connected ? (
          <button id="ble-disconnect-btn" className="conn-btn conn-btn--danger" onClick={onDisconnect}>
            Disconnect Hardware Beacon
          </button>
        ) : (
          <button
            id="ble-connect-btn"
            className="conn-btn conn-btn--primary"
            onClick={onConnect}
            disabled={isConnecting || state.lifecycle === 'CONNECTING'}
          >
            {isConnecting || state.lifecycle === 'CONNECTING' ? (
              <>
                <span className="conn-spinner" />
                <span>Scanning for Nearby Beacon…</span>
              </>
            ) : (
              <>
                <span>📡</span> Connect Physical Safety Beacon
              </>
            )}
          </button>
        )}

        {onSimulateBleAlert && (
          <button
            type="button"
            className="conn-btn"
            style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', fontWeight: 'bold' }}
            onClick={onSimulateBleAlert}
          >
            🚨 Trigger BLE Rig Hazard Alert (Demo)
          </button>
        )}
      </div>
    </div>
  );
}
