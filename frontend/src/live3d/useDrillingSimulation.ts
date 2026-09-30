import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  simulateStep,
  seedTelemetry,
  formationsAt,
  RISK_WARNING_DISTANCE,
  MOCK_HISTORICAL_RISKS,
  TARGET_DEPTH,
  type DrillingTelemetry,
  type HistoricalRisk,
} from "./drillingModel";
import { useActiveWell } from "../context/ActiveWellContext";
import { authFetch, API_BASE_URL, resetStreamApi } from "../services/api";

export const riskKey = (r: HistoricalRisk) => `${r.wellId}-${r.depth}`;

export interface ChartPoint { t: number; rop: number; md: number }
/** Full telemetry snapshot with timestamp — feeds the parameter-vs-depth trend charts. */
export type TelemetrySample = DrillingTelemetry & { ts: string };

export interface ApproachingRisk {
  risk: HistoricalRisk;
  distance: number;   // m remaining until the risk depth (>= 0)
  proximity: number;  // 0..1, 1 = at the risk depth
}

export interface DrillingSim {
  telemetry: DrillingTelemetry;      // throttled snapshot for cards/text (~10 Hz)
  depthRef: React.MutableRefObject<number>;   // live depth for the 3D scene (per-frame)
  speedRef: React.MutableRefObject<number>;   // live speed for bit rotation
  playing: boolean;
  speed: number;
  progress: number;                  // 0..1
  risks: HistoricalRisk[];
  chart: ChartPoint[];
  history: TelemetrySample[];        // rolling per-parameter history for trend charts
  activeRisk: ApproachingRisk | null; // nearest un-actioned approaching risk
  addressedIds: Set<string>;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  setSpeed: (s: number) => void;
  reset: () => void;
  triggerTestAlert: () => Promise<void>;
  addressRisk: (key: string) => void;
  ignoreRisk: (key: string) => void;
}

/**
 * Real WebSocket-linked drilling simulation bridged to ActiveWellContext and backend API.
 * Emits real-time Volve USROP sensor readings in exact sync with backend WebSocket & mobile app.
 */
export function useDrillingSimulation(): DrillingSim {
  const {
    selectedWell,
    isStreaming,
    speed: contextSpeed,
    setSpeed: contextSetSpeed,
    startStream,
    pauseStream,
    resetStream,
    currentMd,
    latestSensor,
    history: sensorHistory,
  } = useActiveWell();

  const [speed, setSpeedState] = useState<number>(contextSpeed || 1);
  const [addressedIds, setAddressedIds] = useState<Set<string>>(new Set());
  const [ignoredIds, setIgnoredIds] = useState<Set<string>>(new Set());
  const [customAlertRisk, setCustomAlertRisk] = useState<ApproachingRisk | null>(null);

  const depthRef = useRef<number>(typeof currentMd === "number" ? currentMd : 0);
  const speedRef = useRef<number>(speed);

  useEffect(() => {
    if (contextSpeed && contextSpeed > 0) {
      setSpeedState(contextSpeed);
      speedRef.current = contextSpeed;
    }
  }, [contextSpeed]);

  useEffect(() => {
    depthRef.current = typeof currentMd === "number" ? currentMd : 0;
  }, [currentMd]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  // Construct current DrillingTelemetry from real latestSensor or initial seed
  const telemetry: DrillingTelemetry = useMemo(() => {
    const depthVal = typeof currentMd === "number" ? currentMd : (latestSensor?.md ?? 0);
    if (latestSensor) {
      return {
        currentDepth: depthVal,
        targetDepth: TARGET_DEPTH,
        rop: latestSensor.rop ?? 25.0,
        rpm: latestSensor.rpm ?? 120.0,
        wob: latestSensor.wob ?? 15.0,
        torque: latestSensor.torque ?? 18.0,
        mudDensity: latestSensor.mud_density ?? 1.25,
        hookload: latestSensor.hookload ?? 140.0,
        spp: latestSensor.spp ?? 220.0,
        flowRate: latestSensor.flow_in ?? 2200.0,
      };
    }
    return {
      ...seedTelemetry(),
      currentDepth: depthVal,
    };
  }, [latestSensor, currentMd]);

  // History for trend charts
  const history: TelemetrySample[] = useMemo(() => {
    if (sensorHistory && sensorHistory.length > 0) {
      return sensorHistory.slice(-80).map((s) => ({
        currentDepth: s.md,
        targetDepth: TARGET_DEPTH,
        rop: s.rop ?? 0,
        rpm: s.rpm ?? 0,
        wob: s.wob ?? 0,
        torque: s.torque ?? 0,
        mudDensity: s.mud_density ?? 1.2,
        hookload: s.hookload ?? 140,
        spp: s.spp ?? 200,
        flowRate: s.flow_in ?? 2000,
        ts: s.timestamp || new Date().toISOString(),
      }));
    }
    return [];
  }, [sensorHistory]);

  // Chart points (ROP vs MD)
  const chart: ChartPoint[] = useMemo(() => {
    if (sensorHistory && sensorHistory.length > 0) {
      return sensorHistory.slice(-40).map((s) => ({
        t: s.timestamp ? new Date(s.timestamp).getTime() : Date.now(),
        rop: s.rop ?? 0,
        md: s.md,
      }));
    }
    return [];
  }, [sensorHistory]);

  // Play / pause controlling real backend stream
  const play = useCallback(async () => {
    await startStream(selectedWell, speed);
  }, [startStream, selectedWell, speed]);

  const pause = useCallback(async () => {
    await pauseStream();
  }, [pauseStream]);

  const toggle = useCallback(async () => {
    if (isStreaming) {
      await pauseStream();
    } else {
      await startStream(selectedWell, speed);
    }
  }, [isStreaming, pauseStream, startStream, selectedWell, speed]);

  // Set speed on backend
  const setSpeed = useCallback(async (s: number) => {
    setSpeedState(s);
    speedRef.current = s;
    if (contextSetSpeed) {
      await contextSetSpeed(s);
    } else {
      await startStream(selectedWell, s);
    }
  }, [contextSetSpeed, startStream, selectedWell]);

  const reset = useCallback(async () => {
    // Restart simulation from starting 0.0 mtrs onwards immediately
    depthRef.current = 0.0;
    setSpeedState(1);
    speedRef.current = 1;
    setAddressedIds(new Set());
    setIgnoredIds(new Set());
    setCustomAlertRisk(null);

    if (resetStream) {
      await resetStream(0.0);
    } else {
      await resetStreamApi(selectedWell, 0.0);
      await startStream(selectedWell, 1);
    }
  }, [resetStream, startStream, selectedWell]);

  const triggerTestAlert = useCallback(async () => {
    try {
      await authFetch(`${API_BASE_URL}/api/alerts/test?well_id=${encodeURIComponent(selectedWell)}&severity=CRITICAL&title=${encodeURIComponent('⚠ CRITICAL WELL CONTROL ALERT')}&message=${encodeURIComponent(`Bit at ${(currentMd || 3240).toFixed(1)}m detected abnormal pressure transient. Rig safety alert triggered.`)}`, {
        method: "POST"
      });
    } catch (e) {
      console.warn("Failed to trigger test alert:", e);
    }
  }, [selectedWell, currentMd]);

  // Listen to custom DOM event "ertmac:alert_created"
  useEffect(() => {
    const handleAlert = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail) return;
      const risk: HistoricalRisk = {
        wellId: detail.well_id || selectedWell,
        depth: detail.current_md || currentMd,
        type: "KICK",
        label: detail.title || "Drilling Anomaly",
        severity: detail.severity === "CRITICAL" ? "critical" : "watch",
        notes: detail.message || detail.description || "Alert triggered from anomaly detector",
        problem: detail.message || detail.description,
        actionTaken: "Check pit gain and reciprocate string. Follow muster guidelines.",
        resolution: "Immediate investigation dispatched to rig safety console.",
      };
      setCustomAlertRisk({
        risk,
        distance: 0,
        proximity: 1.0,
      });
    };
    window.addEventListener("ertmac:alert_created", handleAlert);
    return () => window.removeEventListener("ertmac:alert_created", handleAlert);
  }, [selectedWell, currentMd]);

  // Listen to "ertmac:alert_acknowledged" (e.g. from Mobile Worker dismissal)
  useEffect(() => {
    const handleAck = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setCustomAlertRisk(null);
      if (detail?.alert_id) {
        setAddressedIds((prev) => new Set(prev).add(detail.alert_id));
      }
    };
    window.addEventListener("ertmac:alert_acknowledged", handleAck);
    return () => window.removeEventListener("ertmac:alert_acknowledged", handleAck);
  }, []);

  const addressRisk = useCallback(async (key: string) => {
    setAddressedIds((prev) => new Set(prev).add(key));
    setCustomAlertRisk(null);
    try {
      await authFetch(`${API_BASE_URL}/api/safety/alerts/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertId: key,
          workerId: "WebConsole",
          timestamp: new Date().toISOString(),
          acknowledged: true,
        }),
      });
    } catch {
      // Non-blocking
    }
  }, []);

  const ignoreRisk = useCallback(async (key: string) => {
    setIgnoredIds((prev) => new Set(prev).add(key));
    setCustomAlertRisk(null);
    try {
      await authFetch(`${API_BASE_URL}/api/safety/alerts/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertId: key,
          workerId: "WebConsole",
          timestamp: new Date().toISOString(),
          acknowledged: true,
        }),
      });
    } catch {
      // Non-blocking
    }
  }, []);

  const progress = Math.min(1, telemetry.currentDepth / TARGET_DEPTH);

  const lastActiveRiskKeyRef = useRef<string | null>(null);

  // Active risk: either customAlertRisk or approaching historical risk
  const activeRisk = useMemo<ApproachingRisk | null>(() => {
    if (customAlertRisk) return customAlertRisk;
    const d = telemetry.currentDepth;
    let best: ApproachingRisk | null = null;
    for (const risk of MOCK_HISTORICAL_RISKS) {
      const key = riskKey(risk);
      if (addressedIds.has(key) || ignoredIds.has(key)) continue;
      const distance = risk.depth - d;
      // Alert when approaching within RISK_WARNING_DISTANCE (500m)
      // AND remain active while drilling through the hazard zone (up to 40m past risk depth)
      if (distance < -40 || distance > RISK_WARNING_DISTANCE) continue;
      const proximity = Math.max(0, Math.min(1, 1 - Math.max(0, distance) / RISK_WARNING_DISTANCE));
      if (!best || Math.abs(distance) < Math.abs(best.distance)) {
        best = { risk, distance: Math.max(0, distance), proximity };
      }
    }
    return best;
  }, [customAlertRisk, telemetry.currentDepth, addressedIds, ignoredIds]);

  // Dispatch toast notification whenever a new active risk zone is entered
  useEffect(() => {
    if (activeRisk) {
      const key = riskKey(activeRisk.risk);
      if (lastActiveRiskKeyRef.current !== key) {
        lastActiveRiskKeyRef.current = key;
        window.dispatchEvent(
          new CustomEvent("ertmac:toast", {
            detail: {
              severity: activeRisk.risk.severity === "critical" ? "CRITICAL" : "HIGH",
              title: `⚠ Approaching Risk: ${activeRisk.risk.label}`,
              description: `${activeRisk.risk.problem || activeRisk.risk.notes || ""} (${Math.round(activeRisk.distance)}m ahead)`,
            },
          })
        );
      }
    } else {
      lastActiveRiskKeyRef.current = null;
    }
  }, [activeRisk]);

  return {
    telemetry, depthRef, speedRef, playing: isStreaming, speed, progress,
    risks: MOCK_HISTORICAL_RISKS, chart, history, activeRisk, addressedIds,
    play, pause, toggle, setSpeed, reset, triggerTestAlert, addressRisk, ignoreRisk,
  };
}

export { formationsAt };
