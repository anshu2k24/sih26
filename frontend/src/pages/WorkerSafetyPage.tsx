import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDrillingStream } from '../hooks/useDrillingStream';
import { useBluetoothAlerts } from '../hooks/useBluetoothAlerts';
import { ConnectionPanel } from '../components/worker-safety/ConnectionPanel';
import { playAlertSound } from '../services/audioService';
import {
  saveAlertToHistory,
  loadAlertHistory,
  clearAlertHistory,
  acknowledgeAlertInHistory,
  type DrillAlert,
} from '../services/storageService';
import { logAlertAcknowledgement, fetchWells } from '../services/workerApiService';
import '../styles/dashboard.css';


const SEV_CFG = {
  CRITICAL: { bg: '#7f1d1d', border: '#ef4444', glow: '#ef4444', label: 'CRITICAL ANOMALY', icon: '🚨' },
  HIGH:     { bg: '#78350f', border: '#f97316', glow: '#f97316', label: 'HIGH RISK',        icon: '⚡' },
  MEDIUM:   { bg: '#713f12', border: '#eab308', glow: '#eab308', label: 'MEDIUM RISK',      icon: '⚠️' },
  LOW:      { bg: '#1e3a5f', border: '#3b82f6', glow: '#3b82f6', label: 'LOW RISK',         icon: 'ℹ️' },
};

function fmt(v: number | null | undefined, dec = 1) {
  return v == null ? '--' : v.toFixed(dec);
}

export function WorkerSafetyPage() {
  const { user, profile, logout } = useAuth();
  const [activeAlert, setActiveAlert] = useState<DrillAlert | null>(null);
  const [alertHistory, setAlertHistory] = useState<DrillAlert[]>([]);
  const [tab, setTab] = useState<'status' | 'history'>('status');
  const [availableWells, setAvailableWells] = useState<string[]>([]);
  const [selectedWell, setSelectedWell] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('well') || '';
    }
    return '';
  });
  const [showBlePanel, setShowBlePanel] = useState(false);
  const alertQueueRef = useRef<DrillAlert[]>([]);
  const showingRef = useRef(false);
  // Whether audio has been unlocked (requires a user gesture first)
  const audioUnlockedRef = useRef(false);

  const userName = profile?.full_name || user?.email || 'Field Operator';
  const userRole = profile?.role || 'DRILLING_ENGINEER';

  // Dynamic well discovery from backend API
  useEffect(() => {
    let active = true;
    fetchWells().then((wells) => {
      if (!active) return;
      if (wells && wells.length > 0) {
        setAvailableWells(wells);
        const params = new URLSearchParams(window.location.search);
        const urlWell = params.get('well');
        if (urlWell && wells.includes(urlWell)) {
          setSelectedWell(urlWell);
        } else if (!selectedWell || !wells.includes(selectedWell)) {
          setSelectedWell(wells[0]);
        }
      }
    });
    return () => { active = false; };
  }, [selectedWell]);

  // Load stored alert history on initial mount
  useEffect(() => {
    const stored = loadAlertHistory();
    if (stored.length > 0) {
      const valid = stored.filter(a => !(a.id?.startsWith('ml-') && a.md === 0));
      setAlertHistory(valid);
    }
  }, []);

  // Sync dismissals from Web console via WebSocket
  useEffect(() => {
    const handleAck = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const alertId = detail?.alert_id;
      if (!alertId) return;
      alertQueueRef.current = alertQueueRef.current.filter((a) => a.id !== alertId);
      setAlertHistory((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true, ackStatus: 'SERVER_CONFIRMED' } : a))
      );
      if (activeAlert?.id === alertId) {
        if (alertQueueRef.current.length > 0) {
          setActiveAlert(alertQueueRef.current[0]);
        } else {
          showingRef.current = false;
          setActiveAlert(null);
        }
      }
    };
    window.addEventListener('worker:alert_acknowledged', handleAck);
    return () => window.removeEventListener('worker:alert_acknowledged', handleAck);
  }, [activeAlert]);

  const handleHighAlert = useCallback((alert: DrillAlert) => {
    // Ignore any zero-depth telemetry alerts (unless it's a surface BLE zone alert)
    if (alert.md <= 0 && !alert.id.startsWith('ble-')) return;

    // Prevent duplicate re-enqueuing if alert is already active or in queue
    if (alertQueueRef.current.some((a) => a.id === alert.id) || activeAlert?.id === alert.id) {
      return;
    }

    // Save to local storage for persistence across reloads & offline
    saveAlertToHistory(alert);

    // Save to state
    setAlertHistory((prev) => {
      const filtered = prev.filter((a) => a.id !== alert.id);
      return [alert, ...filtered].slice(0, 200);
    });

    // Queue for active overlay presentation
    alertQueueRef.current.push(alert);
    if (!showingRef.current) {
      showingRef.current = true;
      setActiveAlert(alertQueueRef.current[0]);
    }

    // Sound + vibration (only after user has interacted — gesture requirement)
    if (audioUnlockedRef.current) {
      playAlertSound(alert.severity);
    }
    if ('vibrate' in navigator) {
      navigator.vibrate(alert.severity === 'CRITICAL' ? [400, 100, 400, 100, 800] : [300, 100, 300]);
    }
  }, [activeAlert]);

  const { wsStatus, latest, mlState, history, speed, currentMd } = useDrillingStream({
    wellId: selectedWell,
    onHighAlert: handleHighAlert,
  });

  // Unified BLE Alert Receiver
  const handleBleAlert = useCallback(
    (bAlert: any) => {
      handleHighAlert({
        id: bAlert.id,
        wellId: bAlert.zone ? `Zone ${bAlert.zone}` : selectedWell,
        md: latest?.md ?? (currentMd > 0 ? currentMd : 0),
        severity: bAlert.severity === 'INFO' ? 'LOW' : bAlert.severity,
        title: `${bAlert.type.replace(/_/g, ' ')} Alert`,
        description: bAlert.message,
        timestamp: bAlert.timestamp,
      });
    },
    [selectedWell, latest?.md, currentMd, handleHighAlert]
  );

  // Web Bluetooth Safety Beacon Integration
  const {
    connectionState: bleState,
    connect: connectBle,
    disconnect: disconnectBle,
  } = useBluetoothAlerts({ onAlert: handleBleAlert });

  async function dismissAlert() {
    const current = alertQueueRef.current[0];
    if (current) {
      // Immediate optimistic update with LOCAL_ONLY
      acknowledgeAlertInHistory(current.id, 'LOCAL_ONLY');
      setAlertHistory((prev) =>
        prev.map((a) => (a.id === current.id ? { ...a, acknowledged: true, ackStatus: 'LOCAL_ONLY' } : a))
      );

      // Log acknowledgement to backend API for 2-way web sync
      try {
        const confirmed = await logAlertAcknowledgement({
          workerId: user?.email || userName,
          alertId: current.id,
          severity: current.severity,
          message: current.description,
          timestamp: new Date().toISOString(),
          acknowledged: true,
        });

        if (confirmed) {
          acknowledgeAlertInHistory(current.id, 'SERVER_CONFIRMED');
          setAlertHistory((prev) =>
            prev.map((a) => (a.id === current.id ? { ...a, acknowledged: true, ackStatus: 'SERVER_CONFIRMED' } : a))
          );
        }
      } catch {
        // Keeps 'LOCAL_ONLY' ackStatus
      }
    }

    alertQueueRef.current.shift();
    if (alertQueueRef.current.length > 0) {
      setActiveAlert(alertQueueRef.current[0]);
      if (audioUnlockedRef.current) playAlertSound(alertQueueRef.current[0].severity);
    } else {
      showingRef.current = false;
      setActiveAlert(null);
    }
  }

  function handleClearHistory() {
    clearAlertHistory();
    setAlertHistory([]);
  }

  // Unlock audio on first user interaction
  function unlockAudio() {
    audioUnlockedRef.current = true;
  }

  const riskPct = (mlState?.risk_score ?? 0) * 100;
  const riskColor = riskPct >= 85 ? '#ef4444' : riskPct >= 65 ? '#f97316' : riskPct >= 40 ? '#eab308' : '#10b981';

  const wsColor = wsStatus === 'live' ? '#10b981' : wsStatus === 'connecting' ? '#f59e0b' : '#ef4444';
  const wsLabel = wsStatus === 'live' ? `REPLAY · ${speed}x` : wsStatus === 'connecting' ? 'CONNECTING…' : 'DISCONNECTED';

  const isMonitoringActive = wsStatus === 'live' || bleState.connected;
  const currentDepth = latest?.md ?? (currentMd > 0 ? currentMd : 0);
  const maxDepth = Math.max(3500, Math.ceil((currentDepth * 1.05) / 100) * 100);
  const bleDotColor = bleState.connected
    ? '#10b981'
    : bleState.lifecycle === 'CONNECTING'
    ? '#f59e0b'
    : bleState.lifecycle === 'ERROR'
    ? '#ef4444'
    : '#64748b';
  const bleLabel = bleState.connected
    ? 'BLE: CONNECTED'
    : bleState.lifecycle === 'CONNECTING'
    ? 'BLE: CONNECTING…'
    : bleState.lifecycle === 'BLUETOOTH_UNAVAILABLE'
    ? 'BLE: UNAVAILABLE'
    : bleState.lifecycle === 'ERROR'
    ? 'BLE: ERROR'
    : 'BLE: NOT CONNECTED';

  return (
    <div className="dash-root" onClick={unlockAudio}>
      {/* ── Full-screen Alert Overlay ── */}
      {activeAlert && (
        <div
          className={`alert-overlay ${activeAlert.severity === 'CRITICAL' ? 'alert-overlay--critical' : ''}`}
          style={{ '--glow': SEV_CFG[activeAlert.severity].glow } as React.CSSProperties}
        >
          <div
            className="alert-card"
            style={{
              background: SEV_CFG[activeAlert.severity].bg,
              borderColor: SEV_CFG[activeAlert.severity].border,
              boxShadow: `0 0 60px ${SEV_CFG[activeAlert.severity].glow}44, 0 0 120px ${SEV_CFG[activeAlert.severity].glow}22`,
            }}
          >
            <div className="alert-badge-row">
              <span className="alert-badge" style={{ background: SEV_CFG[activeAlert.severity].border }}>
                {SEV_CFG[activeAlert.severity].icon} {SEV_CFG[activeAlert.severity].label}
              </span>
              {activeAlert.severity === 'CRITICAL' && <span className="alert-blink">● LIVE</span>}
            </div>

            <h1 className="alert-type" style={{ color: SEV_CFG[activeAlert.severity].border }}>
              {activeAlert.title}
            </h1>

            <div className="alert-zone">
              <span className="alert-zone-label">Well</span>
              <span className="alert-zone-value">{activeAlert.wellId}</span>
              <span className="alert-zone-label" style={{ marginLeft: 12 }}>MD</span>
              <span className="alert-zone-value">
                {(activeAlert.md > 0 ? activeAlert.md : (latest?.md ?? currentMd ?? 0)).toFixed(1)} m
              </span>
            </div>

            <p className="alert-message">{activeAlert.description}</p>
            <p className="alert-ts">{activeAlert.timestamp.toLocaleTimeString()}</p>

            <button
              id="alert-dismiss-btn"
              className="alert-dismiss-btn"
              style={{ borderColor: SEV_CFG[activeAlert.severity].border, color: SEV_CFG[activeAlert.severity].border }}
              onClick={dismissAlert}
            >
              ACKNOWLEDGE & PROCEED SAFELY
            </button>

            {alertQueueRef.current.length > 1 && (
              <p className="alert-queue-note">
                +{alertQueueRef.current.length - 1} more alert{alertQueueRef.current.length > 2 ? 's' : ''} queued
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── Header ── */}
      <header className="dash-header">
        <div className="dash-header-left">
          <div className="dash-logo">
            <svg viewBox="0 0 100 100" width="28" height="28">
              <defs>
                <linearGradient id="hg2" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#ef4444" />
                </linearGradient>
              </defs>
              <path d="M50 5 L90 25 L90 55 C90 75 72 90 50 97 C28 90 10 75 10 55 L10 25 Z" fill="url(#hg2)" />
              <text x="50" y="62" textAnchor="middle" fontFamily="Arial" fontSize="36" fontWeight="bold" fill="white">!</text>
            </svg>
          </div>
          <div>
            <p className="dash-app-name">Worker Safety Console</p>
            <p className="dash-app-sub">eRTMAC-NWIS</p>
          </div>
        </div>
        <div className="dash-header-right">
          {alertHistory.length > 0 && (
            <span className="dash-alert-count">{alertHistory.length}</span>
          )}
          <button id="logout-btn" className="dash-logout-btn" onClick={logout}>⎋ Exit</button>
        </div>
      </header>

      {/* ── Worker card ── */}
      <div className="dash-worker-card">
        <div className="dash-worker-avatar">{userName.charAt(0).toUpperCase()}</div>
        <div className="dash-worker-info">
          <p className="dash-worker-name">{userName}</p>
          <p className="dash-worker-meta">{userRole} · {user?.email || userName}</p>
        </div>
        {/* WS live dot */}
        <div className="dash-ws-pill" style={{ borderColor: wsColor + '44', background: wsColor + '11' }}>
          <span className="dash-ws-dot" style={{ background: wsColor, boxShadow: `0 0 6px ${wsColor}` }} />
          <span style={{ color: wsColor, fontSize: '0.68rem', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{wsLabel}</span>
        </div>
        {/* BLE status button */}
        <button
          id="ble-toggle-btn"
          className="dash-ws-pill"
          style={{
            borderColor: bleDotColor + '44',
            background: bleDotColor + '11',
            cursor: 'pointer',
          }}
          onClick={() => setShowBlePanel((s) => !s)}
          title="Toggle BLE Safety Node Connection"
        >
          <span className="dash-ws-dot" style={{ background: bleDotColor, boxShadow: bleState.connected ? '0 0 6px #10b981' : 'none' }} />
          <span style={{ color: bleDotColor, fontSize: '0.68rem', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{bleLabel}</span>
        </button>
      </div>

      {/* BLE Connection Drawer */}
      {showBlePanel && (
        <div style={{ padding: '8px 14px', background: 'var(--bg-surface)', borderBottom: '1px solid var(--border)' }}>
          <ConnectionPanel
            state={bleState}
            onConnect={connectBle}
            onDisconnect={disconnectBle}
            isConnecting={bleState.lifecycle === 'CONNECTING'}
          />
        </div>
      )}

      {/* Section 23: Safety Monitoring Inactive Warning */}
      {!isMonitoringActive && (
        <div className="safety-warning-banner" role="alert">
          <span className="safety-warning-icon">⚠️</span>
          <div className="safety-warning-text">
            <strong>SAFETY MONITORING NOT ACTIVE</strong>
            <p>
              {wsStatus === 'connecting'
                ? 'Connecting to real-time telemetry stream… Stand by.'
                : 'Both WebSocket telemetry and BLE beacon are disconnected. Live hazards cannot be received.'}
            </p>
          </div>
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="dash-tabs">
        <button id="tab-status" className={`dash-tab ${tab === 'status' ? 'dash-tab--active' : ''}`} onClick={() => setTab('status')}>
          📡 Volve Telemetry Replay
        </button>
        <button id="tab-history" className={`dash-tab ${tab === 'history' ? 'dash-tab--active' : ''}`} onClick={() => setTab('history')}>
          📋 Alerts {alertHistory.length > 0 && <span className="dash-tab-badge">{alertHistory.length}</span>}
        </button>
      </div>

      {/* ── Content ── */}
      <main className="dash-content">
        {tab === 'status' && (
          <>
            {/* Live depth + well */}
            <section className="dash-section">
              <h2 className="dash-section-title">Active Well</h2>
              <div className="drill-well-row">
                <div>
                  {availableWells.length > 1 ? (
                    <select
                      id="well-selector"
                      className="drill-well-select"
                      value={selectedWell}
                      onChange={(e) => setSelectedWell(e.target.value)}
                    >
                      {!selectedWell && <option value="">Select a well</option>}
                      {availableWells.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="drill-well-name">{selectedWell || 'Select a well'}</div>
                  )}
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 3 }}>
                    Real Volve historical telemetry — replayed in real time
                  </div>
                </div>
                <div className="drill-md">
                  <span className="drill-md-val">{fmt(latest?.md ?? (currentMd > 0 ? currentMd : null), 1)}</span>
                  <span className="drill-md-unit">m MD</span>
                </div>
              </div>
              {/* Depth progress bar */}
              <div className="drill-depth-bar-bg">
                <div
                  className="drill-depth-bar-fill"
                  style={{ width: `${Math.min(100, (currentDepth / maxDepth) * 100)}%` }}
                />
              </div>
              <p className="drill-depth-label">TVD: {fmt(latest?.tvd, 1)} m · Max Depth: {maxDepth} m</p>
            </section>

            {/* ML Risk Gauge */}
            <section className="dash-section">
              <h2 className="dash-section-title">ML Risk Score</h2>
              <div className="risk-gauge-wrap">
                <div className="risk-pct" style={{ color: riskColor }}>
                  {mlState?.risk_score != null ? `${riskPct.toFixed(0)}%` : '--'}
                </div>
                <div className="risk-bar-bg">
                  <div
                    className="risk-bar-fill"
                    style={{
                      width: `${riskPct}%`,
                      background: riskColor,
                      boxShadow: riskPct >= 65 ? `0 0 12px ${riskColor}` : 'none',
                    }}
                  />
                </div>
                <p className="risk-label" style={{ color: riskColor }}>
                  {mlState?.status === 'SUCCESS'
                    ? riskPct >= 85 ? '⚠️ ANOMALY — Verify all channels'
                    : riskPct >= 65 ? '⚡ Elevated risk — Monitor closely'
                    : '✅ Normal operating envelope'
                    : mlState?.gate_reason ?? 'Waiting for data…'}
                </p>
              </div>
              {mlState?.features_constructed != null && (
                <p className="risk-features">
                  {mlState.features_constructed} features constructed
                </p>
              )}
            </section>

            {/* Live sensor readings */}
            <section className="dash-section">
              <h2 className="dash-section-title">Live Sensor Readings</h2>
              <div className="sensor-grid">
                {[
                  { label: 'ROP',   val: fmt(latest?.rop, 1),         unit: 'm/h' },
                  { label: 'WOB',   val: fmt(latest?.wob, 1),         unit: 'kN'  },
                  { label: 'RPM',   val: fmt(latest?.rpm, 0),         unit: 'rpm' },
                  { label: 'SPP',   val: fmt(latest?.spp, 0),         unit: 'bar' },
                  { label: 'Torque',val: fmt(latest?.torque, 1),      unit: 'kNm' },
                  { label: 'Flow',  val: fmt(latest?.flow_in, 0),     unit: 'L/m' },
                  { label: 'Mudρ', val: fmt(latest?.mud_density, 2),  unit: 'g/cc'},
                ].map((s) => (
                  <div className="sensor-card" key={s.label}>
                    <span className="sensor-label">{s.label}</span>
                    <span className="sensor-val">{s.val}</span>
                    <span className="sensor-unit">{s.unit}</span>
                  </div>
                ))}
              </div>
              {latest?.timestamp && (
                <p className="sensor-ts">Last update: {new Date(latest.timestamp).toLocaleTimeString()}</p>
              )}
            </section>

            {/* Spark mini chart — last 50 MD readings */}
            {history.length > 1 && (
              <section className="dash-section">
                <h2 className="dash-section-title">ROP Trend (last {Math.min(history.length, 50)} samples)</h2>
                <SparkLine data={history.slice(-50).map(h => h.rop ?? 0)} color="#f59e0b" />
              </section>
            )}
          </>
        )}

        {tab === 'history' && (
          <section className="dash-section">
            <div className="hist-header-row">
              <span className="hist-count">{alertHistory.length} alert{alertHistory.length !== 1 ? 's' : ''}</span>
              {alertHistory.length > 0 && (
                <button id="hist-clear-btn" className="hist-clear-btn" onClick={handleClearHistory}>
                  Clear
                </button>
              )}
            </div>
            {alertHistory.length === 0 ? (
              <div className="hist-empty">
                <span>🛡️</span>
                <p>No alerts yet — all systems nominal.</p>
              </div>
            ) : (
              <ul className="hist-list">
                {alertHistory.map((a) => (
                  <li key={a.id} className="hist-item">
                    <span
                      className="hist-sev"
                      style={{ background: SEV_CFG[a.severity].border + '22', color: SEV_CFG[a.severity].border, borderColor: SEV_CFG[a.severity].border + '55' }}
                    >
                      {a.severity}
                    </span>
                    <div className="hist-body">
                      <p className="hist-title">{a.title}</p>
                      <p className="hist-desc">{a.description.slice(0, 80)}{a.description.length > 80 ? '…' : ''}</p>
                      <p className="hist-well">Well: {a.wellId} · MD {a.md.toFixed(1)} m</p>
                      {a.acknowledged && (
                        <span
                          style={{
                            display: 'inline-block',
                            marginTop: 4,
                            fontSize: '0.68rem',
                            fontWeight: 600,
                            padding: '2px 6px',
                            borderRadius: 4,
                            background: a.ackStatus === 'SERVER_CONFIRMED' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                            color: a.ackStatus === 'SERVER_CONFIRMED' ? '#10b981' : '#f59e0b',
                            border: `1px solid ${a.ackStatus === 'SERVER_CONFIRMED' ? '#10b98144' : '#f59e0b44'}`,
                          }}
                        >
                          {a.ackStatus === 'SERVER_CONFIRMED' ? '✅ Server Confirmed' : '⚠️ Local Ack Only'}
                        </span>
                      )}
                    </div>
                    <span className="hist-ts-sm">{a.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

/* ── Tiny SVG sparkline ── */
function SparkLine({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const W = 300, H = 60;
  const points = data
    .map((v, i) => `${(i / (data.length - 1)) * W},${H - ((v - min) / range) * H}`)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="spark-svg" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
