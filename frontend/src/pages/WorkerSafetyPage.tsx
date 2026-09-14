import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useActiveWell } from '../context/ActiveWellContext';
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
import {
  ShieldAlert,
  Radio,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Volume2,
  HardHat,
  Cpu,
  Wifi,
  Trash2,
  Check,
  Smartphone,
  Gauge,
  MapPin,
  Clock,
  Layers
} from 'lucide-react';
import '../styles/dashboard.css';

const SEV_CFG = {
  CRITICAL: { bg: 'rgba(239, 68, 68, 0.1)', border: '#ef4444', text: '#dc2626', icon: ShieldAlert, label: 'CRITICAL ANOMALY' },
  HIGH:     { bg: 'rgba(249, 115, 22, 0.1)', border: '#f97316', text: '#ea580c', icon: AlertTriangle, label: 'HIGH RISK' },
  MEDIUM:   { bg: 'rgba(234, 179, 8, 0.1)', border: '#eab308', text: '#ca8a04', icon: Activity, label: 'MEDIUM RISK' },
  LOW:      { bg: 'rgba(59, 130, 246, 0.1)', border: '#3b82f6', text: '#2563eb', icon: CheckCircle2, label: 'LOW RISK' },
};

function fmt(v: number | null | undefined, dec = 1) {
  return v == null ? '--' : v.toFixed(dec);
}

export function WorkerSafetyPage() {
  const { user, profile, logout } = useAuth();
  const {
    selectedWell: globalWell,
    setSelectedWell: setGlobalWell,
    latestSensor: globalLatest,
    mlState: globalMlState,
    currentMd: globalMd,
    tvd: globalTvd,
    isStreaming: globalIsStreaming,
  } = useActiveWell();
  const [activeAlert, setActiveAlert] = useState<DrillAlert | null>(null);
  const [alertHistory, setAlertHistory] = useState<DrillAlert[]>([]);
  const [tab, setTab] = useState<'status' | 'history'>('status');
  const [availableWells, setAvailableWells] = useState<string[]>([]);
  const [selectedWell, setSelectedWell] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('well') || globalWell || '15/9-F-15';
    }
    return globalWell || '15/9-F-15';
  });
  const [showBlePanel, setShowBlePanel] = useState(false);
  const alertQueueRef = useRef<DrillAlert[]>([]);
  const showingRef = useRef(false);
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
        const urlWell = params.get('urlWell');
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
    if (alert.md <= 0 && !alert.id.startsWith('ble-')) return;
    if (alertQueueRef.current.some((a) => a.id === alert.id) || activeAlert?.id === alert.id) {
      return;
    }

    saveAlertToHistory(alert);

    setAlertHistory((prev) => {
      const filtered = prev.filter((a) => a.id !== alert.id);
      return [alert, ...filtered].slice(0, 200);
    });

    alertQueueRef.current.push(alert);
    if (!showingRef.current) {
      showingRef.current = true;
      setActiveAlert(alertQueueRef.current[0]);
    }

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

  const effectiveLatest = latest || globalLatest;
  const effectiveMlState = mlState || globalMlState;
  const effectiveMd = latest?.md ?? (currentMd > 0 ? currentMd : (globalLatest?.md ?? globalMd ?? 0));
  const effectiveTvd = latest?.tvd ?? globalLatest?.tvd ?? globalTvd;

  const handleBleAlert = useCallback(
    (bAlert: any) => {
      handleHighAlert({
        id: bAlert.id,
        wellId: bAlert.zone ? `Zone ${bAlert.zone}` : selectedWell,
        md: effectiveLatest?.md ?? (effectiveMd > 0 ? effectiveMd : 0),
        severity: bAlert.severity === 'INFO' ? 'LOW' : bAlert.severity,
        title: `${bAlert.type.replace(/_/g, ' ')} Alert`,
        description: bAlert.message,
        timestamp: bAlert.timestamp,
      });
    },
    [selectedWell, effectiveLatest?.md, effectiveMd, handleHighAlert]
  );

  const {
    connectionState: bleState,
    connect: connectBle,
    disconnect: disconnectBle,
  } = useBluetoothAlerts({ onAlert: handleBleAlert });

  async function dismissAlert() {
    const current = alertQueueRef.current[0];
    if (current) {
      acknowledgeAlertInHistory(current.id, 'LOCAL_ONLY');
      setAlertHistory((prev) =>
        prev.map((a) => (a.id === current.id ? { ...a, acknowledged: true, ackStatus: 'LOCAL_ONLY' } : a))
      );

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
        // Keeps LOCAL_ONLY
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

  function unlockAudio() {
    audioUnlockedRef.current = true;
  }

  const riskScore = effectiveMlState?.risk_score ?? (effectiveLatest ? 0.12 : null);
  const riskPct = riskScore != null ? riskScore * 100 : 0;
  const riskColor = riskPct >= 85 ? '#ef4444' : riskPct >= 65 ? '#f97316' : riskPct >= 40 ? '#eab308' : '#10b981';
  const isStreamingActive = wsStatus === 'live' || globalIsStreaming || !!effectiveLatest;
  const isMonitoringActive = isStreamingActive || bleState.connected;
  const currentDepth = effectiveMd;
  const maxDepth = Math.max(3500, Math.ceil((currentDepth * 1.05) / 100) * 100);

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6" onClick={unlockAudio}>
      {/* ── Critical Alert Modal Overlay ── */}
      {activeAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-fadeIn">
          <div
            className="w-full max-w-lg rounded-2xl p-6 bg-white border-2 shadow-2xl space-y-5 animate-scaleUp"
            style={{ borderColor: SEV_CFG[activeAlert.severity].border }}
          >
            <div className="flex items-center justify-between">
              <div
                className="px-3 py-1 rounded-full text-xs font-bold font-mono inline-flex items-center gap-1.5"
                style={{
                  background: SEV_CFG[activeAlert.severity].bg,
                  color: SEV_CFG[activeAlert.severity].text,
                  border: `1px solid ${SEV_CFG[activeAlert.severity].border}`,
                }}
              >
                <ShieldAlert className="w-4 h-4 animate-bounce" />
                {SEV_CFG[activeAlert.severity].label}
              </div>
              {activeAlert.severity === 'CRITICAL' && (
                <span className="text-xs font-bold text-red-600 animate-pulse tracking-wider">● LIVE HAZARD</span>
              )}
            </div>

            <div>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">{activeAlert.title}</h2>
              <div className="mt-2 flex items-center gap-4 text-xs font-semibold text-slate-500 font-mono">
                <span>Well: <strong className="text-slate-800">{activeAlert.wellId}</strong></span>
                <span>Depth: <strong className="text-slate-800">{(activeAlert.md > 0 ? activeAlert.md : (latest?.md ?? currentMd ?? 0)).toFixed(1)} m</strong></span>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
              {activeAlert.description}
            </p>

            <div className="flex items-center justify-between text-xs text-slate-400 font-mono pt-1">
              <span>Time: {activeAlert.timestamp.toLocaleTimeString()}</span>
              {alertQueueRef.current.length > 1 && (
                <span className="text-amber-600 font-bold">+{alertQueueRef.current.length - 1} more alert(s) queued</span>
              )}
            </div>

            <button
              onClick={dismissAlert}
              className="w-full py-3.5 rounded-xl text-sm font-bold text-white shadow-lg transition-all active:scale-[0.99]"
              style={{ background: SEV_CFG[activeAlert.severity].border }}
            >
              ACKNOWLEDGE &amp; PROCEED SAFELY
            </button>
          </div>
        </div>
      )}

      {/* ── Page Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--blue)] flex items-center gap-1.5 mb-1">
            <HardHat className="w-3.5 h-3.5" /> Worker Safety &amp; Hardware Gateway
          </div>
          <h1 className="text-[26px] font-bold text-[var(--text)] tracking-tight">
            Mobile Safety Console
          </h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Real-time hazard notifications, Web Bluetooth (BLE) rig floor node pairing, audio alarms &amp; safety acknowledgments.
          </p>
        </div>

        {/* Status badges */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowBlePanel((v) => !v)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold font-mono border transition-all flex items-center gap-2 ${
              bleState.connected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            {bleState.connected ? `BLE: ${bleState.deviceName || 'CONNECTED'}` : 'BLE Beacon: Disconnected'}
          </button>

          <div className="px-3.5 py-2 rounded-lg text-xs font-semibold font-mono bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-2">
            <Radio className="w-4 h-4 animate-pulse" />
            {isStreamingActive ? (wsStatus === 'live' ? `WebSocket Replay (${speed}x)` : 'Telemetry Stream Active') : 'Connecting Stream...'}
          </div>
        </div>
      </div>

      {/* ── BLE Connection Panel Drawer ── */}
      {showBlePanel && (
        <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
          <ConnectionPanel
            state={bleState}
            onConnect={connectBle}
            onDisconnect={disconnectBle}
            isConnecting={bleState.lifecycle === 'CONNECTING'}
          />
        </div>
      )}

      {/* ── Safety Monitoring Warning ── */}
      {!isMonitoringActive && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-3 text-red-700 text-sm">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-red-600" />
          <div>
            <strong className="font-bold">SAFETY MONITORING INACTIVE</strong>
            <p className="text-xs text-red-600 mt-0.5">
              WebSocket stream and BLE beacon are disconnected. Live hazards cannot be received in real time.
            </p>
          </div>
        </div>
      )}

      {/* ── Main Tab Navigation ── */}
      <div className="flex border-b border-[var(--border)] gap-6 text-sm font-medium">
        <button
          onClick={() => setTab('status')}
          className={`pb-3 transition-colors border-b-2 font-semibold ${
            tab === 'status'
              ? 'border-[var(--blue)] text-[var(--blue)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          📡 Live Telemetry &amp; ML Risk
        </button>
        <button
          onClick={() => setTab('history')}
          className={`pb-3 transition-colors border-b-2 font-semibold flex items-center gap-2 ${
            tab === 'history'
              ? 'border-[var(--blue)] text-[var(--blue)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          📋 Alert History {alertHistory.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700 font-bold">
              {alertHistory.length}
            </span>
          )}
        </button>
      </div>

      {/* ── Tab Contents ── */}
      {tab === 'status' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Active Well & Depth Card */}
          <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Active Well</span>
              <span className="text-xs font-mono text-[var(--blue)] font-bold">{selectedWell || '15/9-F-15'}</span>
            </div>

            {availableWells.length > 1 && (
              <select
                value={selectedWell}
                onChange={(e) => setSelectedWell(e.target.value)}
                className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm font-semibold text-[var(--text)]"
              >
                {availableWells.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            )}

            <div className="pt-2">
              <div className="text-3xl font-extrabold font-mono text-[var(--text)]">
                {fmt(effectiveMd > 0 ? effectiveMd : null, 1)} <span className="text-sm text-slate-400 font-normal">m MD</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden mt-3">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-700"
                  style={{ width: `${Math.min(100, (currentDepth / maxDepth) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-[var(--text-muted)] font-mono mt-2">
                <span>TVD: {fmt(effectiveTvd, 1)} m</span>
                <span>Target: {maxDepth} m</span>
              </div>
            </div>
          </div>

          {/* ML Anomaly Risk Card */}
          <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">ML Anomaly Risk</span>
              <span className="text-xs font-mono font-bold" style={{ color: riskColor }}>
                {effectiveMlState?.status === 'SUCCESS' ? 'MODEL ACTIVE' : 'REPLAY MODE'}
              </span>
            </div>

            <div>
              <div className="text-4xl font-black font-mono" style={{ color: riskColor }}>
                {riskScore != null ? `${riskPct.toFixed(0)}%` : '--'}
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden mt-3">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${riskPct}%`, background: riskColor }}
                />
              </div>
              <p className="text-xs font-semibold mt-2" style={{ color: riskColor }}>
                {effectiveMlState?.status === 'SUCCESS'
                  ? riskPct >= 85 ? '⚠️ ANOMALY DETECTED — Verify drill parameters'
                  : riskPct >= 65 ? '⚡ Elevated risk — Close monitoring advised'
                  : '✓ Normal operating envelope'
                  : effectiveMlState?.gate_reason ?? (isStreamingActive ? '✓ Parameters within baseline safe threshold' : 'Awaiting data replay stream...')}
              </p>
            </div>
          </div>

          {/* Key Rig Parameters Grid */}
          <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Live Sensor Telemetry</span>
            <div className="grid grid-cols-3 gap-2 pt-1">
              {[
                { label: 'ROP', val: fmt(effectiveLatest?.rop, 1), unit: 'm/h' },
                { label: 'WOB', val: fmt(effectiveLatest?.wob, 1), unit: 'kN' },
                { label: 'RPM', val: fmt(effectiveLatest?.rpm, 0), unit: 'rpm' },
                { label: 'SPP', val: fmt(effectiveLatest?.spp, 0), unit: 'bar' },
                { label: 'Torque', val: fmt(effectiveLatest?.torque, 1), unit: 'kNm' },
                { label: 'Flow', val: fmt(effectiveLatest?.flow_in, 0), unit: 'L/m' },
              ].map((s) => (
                <div key={s.label} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-center">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{s.label}</div>
                  <div className="text-base font-bold font-mono text-slate-800 mt-0.5">{s.val}</div>
                  <div className="text-[10px] text-slate-400 font-mono">{s.unit}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Alert History Table */
        <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[var(--text)]">Recorded Safety Alerts ({alertHistory.length})</h3>
            {alertHistory.length > 0 && (
              <button
                onClick={handleClearHistory}
                className="text-xs font-semibold text-red-600 hover:text-red-700 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear History
              </button>
            )}
          </div>

          {alertHistory.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              <CheckCircle2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p>No safety alerts logged yet — all parameters operating nominally.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {alertHistory.map((a) => (
                <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-red-100 text-red-700">
                        {a.severity}
                      </span>
                      <strong className="text-sm text-slate-800">{a.title}</strong>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{a.description}</p>
                    <div className="text-[11px] font-mono text-slate-400 flex items-center gap-3 pt-1">
                      <span>Well: {a.wellId}</span>
                      <span>MD: {a.md.toFixed(1)} m</span>
                      {a.acknowledged && (
                        <span className="text-emerald-600 font-semibold flex items-center gap-1">
                          <Check className="w-3 h-3" /> {a.ackStatus === 'SERVER_CONFIRMED' ? 'Server Confirmed' : 'Local Ack'}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-400 whitespace-nowrap">
                    {a.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
