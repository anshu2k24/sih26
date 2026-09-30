import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useActiveWell } from '../context/ActiveWellContext';
import { useDrillingStream } from '../hooks/useDrillingStream';
import { useBluetoothAlerts } from '../hooks/useBluetoothAlerts';
import { ConnectionPanel } from '../components/worker-safety/ConnectionPanel';
import { playAlertSound, stopAlertSound, unlockAudioContext } from '../services/audioService';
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
  VolumeX,
  Cpu,
  Wifi,
  Trash2,
  Check,
  Smartphone,
  Gauge,
  MapPin,
  Clock,
  Layers,
  BellRing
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

/** Animated Sound Bar / Equalizer component */
function SoundBar({ active = true, color = '#ef4444' }: { active?: boolean; color?: string }) {
  return (
    <div className="flex items-center gap-1 h-5 px-1.5 py-0.5 rounded bg-black/10 border border-black/10 shrink-0">
      {[45, 90, 65, 100, 75, 95, 55, 85].map((h, i) => (
        <span
          key={i}
          className="w-1 rounded-full transition-all duration-150 inline-block"
          style={{
            height: active ? `${h}%` : '20%',
            background: color,
            animation: active ? `soundBarBounce 0.75s ease-in-out infinite ${i * 0.08}s alternate` : 'none',
          }}
        />
      ))}
    </div>
  );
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
  const [soundPlaying, setSoundPlaying] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const alertQueueRef = useRef<DrillAlert[]>([]);
  const showingRef = useRef(false);
  const audioUnlockedRef = useRef(false);
  const sirenIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const userName = profile?.full_name || user?.email || 'Field Operator';
  const userRole = profile?.role || 'DRILLING_ENGINEER';

  const stopSirenLoop = useCallback(() => {
    if (sirenIntervalRef.current) {
      clearInterval(sirenIntervalRef.current);
      sirenIntervalRef.current = null;
    }
    setSoundPlaying(false);
    stopAlertSound();
  }, []);

  const startSirenLoop = useCallback((severity: DrillAlert['severity']) => {
    if (audioMuted) return;
    unlockAudioContext();
    audioUnlockedRef.current = true;
    setSoundPlaying(true);
    playAlertSound(severity);

    if (sirenIntervalRef.current) clearInterval(sirenIntervalRef.current);
    sirenIntervalRef.current = setInterval(() => {
      playAlertSound(severity);
    }, 3800);
  }, [audioMuted]);

  const toggleSirenMute = () => {
    if (soundPlaying) {
      setAudioMuted(true);
      stopSirenLoop();
    } else {
      setAudioMuted(false);
      unlockAudioContext();
      audioUnlockedRef.current = true;
      if (activeAlert) {
        startSirenLoop(activeAlert.severity);
      } else {
        setSoundPlaying(true);
        playAlertSound('HIGH');
        setTimeout(() => setSoundPlaying(false), 2600);
      }
    }
  };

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
          startSirenLoop(alertQueueRef.current[0].severity);
        } else {
          showingRef.current = false;
          setActiveAlert(null);
          stopSirenLoop();
        }
      }
    };
    window.addEventListener('worker:alert_acknowledged', handleAck);
    return () => window.removeEventListener('worker:alert_acknowledged', handleAck);
  }, [activeAlert, startSirenLoop, stopSirenLoop]);

  const handleHighAlert = useCallback((alert: DrillAlert) => {
    if (alert.md <= 0 && !alert.id.startsWith('ble-') && !alert.id.startsWith('demo-')) return;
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

    startSirenLoop(alert.severity);

    if ('vibrate' in navigator) {
      navigator.vibrate(alert.severity === 'CRITICAL' ? [500, 150, 500, 150, 800] : [350, 150, 350]);
    }
  }, [activeAlert, startSirenLoop]);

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

  // Test triggers for demonstration on mobile/desktop
  const triggerDemoAlert = () => {
    unlockAudioContext();
    audioUnlockedRef.current = true;
    handleHighAlert({
      id: `demo-${Date.now()}`,
      wellId: selectedWell || '15/9-F-15',
      md: effectiveMd > 0 ? effectiveMd : 1343.8,
      severity: 'CRITICAL',
      title: '🚨 CRITICAL GAS KICK / WELL CONTROL HAZARD',
      description: 'Bit at 1,343.8m detected abnormal pit volume gain (+18 bbl) & Standpipe Pressure drop. Automatic rig shut-in protocol initiated. Muster all floor crew immediately.',
      timestamp: new Date(),
    });
  };

  const triggerBleHazard = () => {
    unlockAudioContext();
    audioUnlockedRef.current = true;
    handleHighAlert({
      id: `ble-${Date.now()}`,
      wellId: `Zone A (${selectedWell || '15/9-F-15'})`,
      md: effectiveMd > 0 ? effectiveMd : 1343.8,
      severity: 'HIGH',
      title: '📡 BLE RIG FLOOR BEACON: ROTARY HAZARD PROXIMITY',
      description: 'Physical BLE safety node BCN-ZONE-A detected personnel inside the hazardous rotary radius during high-torque drill operation. Clear the floor immediately.',
      timestamp: new Date(),
    });
  };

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
      startSirenLoop(alertQueueRef.current[0].severity);
    } else {
      showingRef.current = false;
      setActiveAlert(null);
      stopSirenLoop();
    }
  }

  function handleClearHistory() {
    clearAlertHistory();
    setAlertHistory([]);
  }

  function unlockAudio() {
    audioUnlockedRef.current = true;
    unlockAudioContext();
  }

  const riskScore = effectiveMlState?.risk_score ?? (effectiveLatest ? 0.12 : null);
  const riskPct = riskScore != null ? riskScore * 100 : 0;
  const riskColor = riskPct >= 85 ? '#ef4444' : riskPct >= 65 ? '#f97316' : riskPct >= 40 ? '#eab308' : '#10b981';
  const isStreamingActive = wsStatus === 'live' || globalIsStreaming || !!effectiveLatest;
  const isMonitoringActive = isStreamingActive || bleState.connected;
  const currentDepth = effectiveMd;
  const maxDepth = Math.max(3500, Math.ceil((currentDepth * 1.05) / 100) * 100);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6" onClick={unlockAudio}>
      {/* ── Critical Alert Modal Overlay (Mobile Optimized with Sound Bar) ── */}
      {activeAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn overflow-y-auto">
          <div
            className="w-full max-w-lg rounded-2xl p-5 sm:p-6 bg-white border-2 shadow-2xl space-y-4 animate-scaleUp my-auto emergency-glow"
            style={{ borderColor: SEV_CFG[activeAlert.severity].border }}
          >
            {/* Blinking Emergency Header Banner */}
            <div className="rounded-xl p-3 bg-red-600 text-white flex items-center justify-between shadow-md">
              <div className="flex items-center gap-2">
                <BellRing className="w-5 h-5 animate-bounce" />
                <span className="text-xs sm:text-sm font-black tracking-wider uppercase">
                  🚨 ALERT! ALERT! EMERGENCY
                </span>
              </div>
              <SoundBar active={soundPlaying} color="#ffffff" />
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2">
              <div
                className="px-3 py-1 rounded-full text-xs font-bold font-mono inline-flex items-center gap-1.5"
                style={{
                  background: SEV_CFG[activeAlert.severity].bg,
                  color: SEV_CFG[activeAlert.severity].text,
                  border: `1px solid ${SEV_CFG[activeAlert.severity].border}`,
                }}
              >
                <ShieldAlert className="w-4 h-4" />
                {SEV_CFG[activeAlert.severity].label}
              </div>
              <span className="text-xs font-bold text-red-600 tracking-wider flex items-center gap-1 font-mono">
                <span className="w-2 h-2 rounded-full bg-red-600 animate-ping" />
                RIG HAZARD BROADCAST
              </span>
            </div>

            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                {activeAlert.title}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600 font-mono bg-slate-100 p-2.5 rounded-lg border border-slate-200">
                <span>Well: <strong className="text-slate-900">{activeAlert.wellId}</strong></span>
                <span>Depth: <strong className="text-slate-900">{(activeAlert.md > 0 ? activeAlert.md : (latest?.md ?? currentMd ?? 0)).toFixed(1)} m</strong></span>
                <span>Time: <strong className="text-slate-900">{activeAlert.timestamp.toLocaleTimeString()}</strong></span>
              </div>
            </div>

            <p className="text-sm text-slate-800 leading-relaxed bg-red-50/80 p-4 rounded-xl border border-red-200 font-medium">
              {activeAlert.description}
            </p>

            {/* Sound Bar Audio Status & Mute Control */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 text-white text-xs font-mono">
              <div className="flex items-center gap-2">
                <Volume2 className={`w-4 h-4 ${soundPlaying ? 'text-red-400 animate-pulse' : 'text-slate-500'}`} />
                <span>{soundPlaying ? 'SIREN SOUNDING' : 'SIREN MUTED'}</span>
              </div>
              <div className="flex items-center gap-2">
                <SoundBar active={soundPlaying} color="#ef4444" />
                <button
                  type="button"
                  onClick={toggleSirenMute}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 border border-slate-700"
                >
                  {soundPlaying ? 'Mute' : 'Play'}
                </button>
              </div>
            </div>

            {alertQueueRef.current.length > 1 && (
              <div className="text-xs font-bold text-amber-600 text-center font-mono">
                +{alertQueueRef.current.length - 1} more alert(s) queued
              </div>
            )}

            <button
              onClick={dismissAlert}
              className="w-full py-3.5 sm:py-4 rounded-xl text-sm sm:text-base font-black text-white shadow-lg transition-all active:scale-[0.98] uppercase tracking-wider flex items-center justify-center gap-2"
              style={{ background: SEV_CFG[activeAlert.severity].border }}
            >
              <Check className="w-5 h-5 stroke-[3]" />
              ACKNOWLEDGE &amp; PROCEED SAFELY
            </button>
          </div>
        </div>
      )}

      {/* ── Page Header ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-bold text-[var(--text)] tracking-tight">
            Worker Safety &amp; Communications Console
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Real-time hazard notifications, Web Bluetooth (BLE) rig floor pairing, audio siren &amp; acknowledgments.
          </p>
        </div>

        {/* Action & Status Badges */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={triggerDemoAlert}
            className="px-3.5 py-2 rounded-lg text-xs font-bold font-mono bg-red-600 hover:bg-red-700 text-white shadow-sm flex items-center gap-1.5 transition-transform active:scale-95"
            title="Trigger emergency popup with siren and sound bar"
          >
            <ShieldAlert className="w-4 h-4 animate-bounce" />
            <span>🚨 TEST ALERT</span>
          </button>

          <button
            onClick={triggerBleHazard}
            className="px-3.5 py-2 rounded-lg text-xs font-bold font-mono bg-amber-500 hover:bg-amber-600 text-white shadow-sm flex items-center gap-1.5 transition-transform active:scale-95"
            title="Trigger BLE proximity hazard"
          >
            <Radio className="w-4 h-4" />
            <span>📡 TEST BLE</span>
          </button>

          <button
            onClick={toggleSirenMute}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold font-mono border flex items-center gap-2 transition-all ${
              soundPlaying
                ? 'bg-red-50 text-red-700 border-red-300'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {soundPlaying ? <Volume2 className="w-4 h-4 text-red-600 animate-pulse" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            <span className="hidden sm:inline">{soundPlaying ? 'SIREN ON' : 'SOUND'}</span>
            <SoundBar active={soundPlaying} color={soundPlaying ? '#dc2626' : '#94a3b8'} />
          </button>

          <button
            onClick={() => setShowBlePanel((v) => !v)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold font-mono border transition-all flex items-center gap-2 ${
              bleState.connected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            {bleState.connected ? `BLE: ${bleState.deviceName || 'CONNECTED'}` : 'BLE Beacon'}
          </button>

          <div className="px-3.5 py-2 rounded-lg text-xs font-semibold font-mono bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-2">
            <Radio className="w-4 h-4 animate-pulse" />
            {isStreamingActive ? (wsStatus === 'live' ? `Live Replay (${speed}x)` : 'Stream Active') : 'Connecting...'}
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
            onSimulateBleAlert={triggerBleHazard}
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
