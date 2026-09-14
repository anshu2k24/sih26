import { useCallback, useMemo, useState } from "react";
import type { ConnectionStatus, DrillStatus, Severity, TelemetryData, WellInfo } from "./telemetryTypes";
import { useActiveWell } from "../context/ActiveWellContext";

const TARGET_DEPTH = 3500;

export interface UseTelemetry {
  wellId: string;
  well: WellInfo;
  wells: string[];
  latest: TelemetryData;
  history: TelemetryData[];
  status: ConnectionStatus;
  playing: boolean;
  speed: number;
  samples: number;
  targetDepth: number;
  progress: number; // 0..1 of target depth
  setWell: (id: string) => void;
  toggle: () => void;
  setSpeed: (s: number) => void;
  reset: () => void;
}

/**
 * Real telemetry hook bridging ActiveWellContext and WebSocket streaming
 * into the ORIS Live Telemetry UI components.
 */
export function useTelemetry(_initialWellId = "15/9-F-15"): UseTelemetry {
  const {
    wells: backendWells,
    selectedWell,
    setSelectedWell,
    status: streamStatus,
    isStreaming,
    startStream,
    pauseStream,
    currentMd,
    samplesReceived,
    latestSensor,
    history: sensorHistory,
    mlState,
  } = useActiveWell();

  const [speed, setSpeedState] = useState<number>(1);

  // Available well IDs from backend
  const wells = useMemo(() => {
    if (backendWells && backendWells.length > 0) {
      return backendWells.map((w) => w.well_id);
    }
    return ["15/9-F-15", "15/9-F-14", "15/9-F-12", "15/9-F-9 A"];
  }, [backendWells]);

  // Derived connection status
  const status: ConnectionStatus = useMemo(() => {
    if (streamStatus === "LIVE") {
      return isStreaming ? "LIVE" : "PAUSED";
    }
    if (streamStatus === "CONNECTING") return "CONNECTING";
    return "DISCONNECTED";
  }, [streamStatus, isStreaming]);

  // Derive Well Health from real backend ML / hazard engine
  const wellStatus: Severity = useMemo(() => {
    if (mlState?.status === "SUCCESS" && mlState?.risk_score === 1.0) {
      return "CRITICAL";
    }
    if (mlState?.risk_score !== null && mlState?.risk_score !== undefined && mlState.risk_score > 0.5) {
      return "WATCH";
    }
    return "NORMAL";
  }, [mlState]);

  // Derive Drill Status from real sensor activity
  const drillStatus: DrillStatus = useMemo(() => {
    if (!isStreaming) return "STANDBY";
    const rop = latestSensor?.rop ?? 0;
    const rpm = latestSensor?.rpm ?? 0;
    if (rop > 0.1) return "DRILLING";
    if (rpm > 5) return "CIRCULATING";
    return "DRILLING";
  }, [isStreaming, latestSensor]);

  // Construct well info for ORIS UI cards
  const well: WellInfo = useMemo(() => {
    return {
      id: selectedWell || "15/9-F-15",
      field: "Volve (North Sea)",
      rig: "Mærsk Inspirer",
      drillStatus,
      wellStatus,
      measuredDepth: currentMd || 0,
      baseline: {
        rop: 25,
        wob: 12,
        rpm: 120,
        torque: 18,
        hookload: 140,
        spp: 220,
        flowRate: 2800,
        mudDensity: 1.35,
      },
    };
  }, [selectedWell, drillStatus, wellStatus, currentMd]);

  // Latest sensor record mapped to UI TelemetryData shape
  const latest: TelemetryData = useMemo(() => {
    return {
      timestamp: latestSensor?.timestamp || new Date().toISOString(),
      measuredDepth: latestSensor?.md ?? currentMd ?? 0,
      rop: latestSensor?.rop ?? 0,
      wob: latestSensor?.wob ?? 0,
      rpm: latestSensor?.rpm ?? 0,
      torque: latestSensor?.torque ?? 0,
      hookload: latestSensor?.hookload ?? 0,
      spp: latestSensor?.spp ?? 0,
      flowRate: latestSensor?.flow_in ?? 0,
      mudDensity: latestSensor?.mud_density ?? 0,
    };
  }, [latestSensor, currentMd]);

  // Real historical sensor records mapped to UI TelemetryData[]
  const history: TelemetryData[] = useMemo(() => {
    if (!sensorHistory || sensorHistory.length === 0) {
      return [latest];
    }
    return sensorHistory.map((rec) => ({
      timestamp: rec.timestamp,
      measuredDepth: rec.md,
      rop: rec.rop ?? 0,
      wob: rec.wob ?? 0,
      rpm: rec.rpm ?? 0,
      torque: rec.torque ?? 0,
      hookload: rec.hookload ?? 0,
      spp: rec.spp ?? 0,
      flowRate: rec.flow_in ?? 0,
      mudDensity: rec.mud_density ?? 0,
    }));
  }, [sensorHistory, latest]);

  // Pause / resume stream controlling backend simulation
  const toggle = useCallback(async () => {
    if (isStreaming) {
      await pauseStream();
    } else {
      await startStream(selectedWell, speed);
    }
  }, [isStreaming, pauseStream, startStream, selectedWell, speed]);

  // Speed multiplier controlling backend replay rate
  const setSpeed = useCallback(async (s: number) => {
    setSpeedState(s);
    await startStream(selectedWell, s);
  }, [startStream, selectedWell]);

  // Update global active well
  const setWell = useCallback((id: string) => {
    setSelectedWell(id);
  }, [setSelectedWell]);

  // Restart stream at current position
  const reset = useCallback(async () => {
    await startStream(selectedWell, speed);
  }, [startStream, selectedWell, speed]);

  const progress = Math.min(1, Math.max(0, (currentMd || 0) / TARGET_DEPTH));

  return {
    wellId: selectedWell,
    well,
    wells,
    latest,
    history,
    status,
    playing: isStreaming,
    speed,
    samples: samplesReceived,
    targetDepth: TARGET_DEPTH,
    progress,
    setWell,
    toggle,
    setSpeed,
    reset,
  };
}
