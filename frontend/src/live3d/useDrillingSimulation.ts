import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  simulateStep,
  seedTelemetry,
  formationsAt,
  RISK_WARNING_DISTANCE,
  MOCK_HISTORICAL_RISKS,
  type DrillingTelemetry,
  type HistoricalRisk,
} from "./drillingModel";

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
  addressRisk: (key: string) => void;
  ignoreRisk: (key: string) => void;
}

/**
 * Self-contained drilling simulation. Backend swap: feed `telemetry.currentDepth`
 * from the real stream and stop the rAF loop — the rest of the API is unchanged.
 */
export function useDrillingSimulation(): DrillingSim {
  const [telemetry, setTelemetry] = useState<DrillingTelemetry>(seedTelemetry);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeedState] = useState(1);
  const [chart, setChart] = useState<ChartPoint[]>([]);
  const [history, setHistory] = useState<TelemetrySample[]>([]);
  const [addressedIds, setAddressedIds] = useState<Set<string>>(new Set());
  const [ignoredIds, setIgnoredIds] = useState<Set<string>>(new Set());

  const telemetryRef = useRef<DrillingTelemetry>(telemetry);
  const depthRef = useRef<number>(0);
  const playingRef = useRef(playing);
  const speedRef = useRef(speed);
  const lastState = useRef(0);
  const lastChart = useRef(0);

  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => { speedRef.current = speed; }, [speed]);

  // Single animation loop drives depth + telemetry; React state is throttled.
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000); // clamp large gaps (tab switch)
      prev = now;
      if (playingRef.current) {
        const next = simulateStep(telemetryRef.current, dt, speedRef.current);
        telemetryRef.current = next;
        depthRef.current = next.currentDepth;
        if (now - lastState.current > 100) {          // ~10 Hz UI refresh
          lastState.current = now;
          setTelemetry(next);
        }
        if (now - lastChart.current > 1000) {          // 1 Hz chart sample
          lastChart.current = now;
          setChart((c) => [...c.slice(-40), { t: now, rop: next.rop, md: next.currentDepth }]);
          setHistory((h) => [...h.slice(-80), { ...next, ts: new Date().toISOString() }]);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const play = useCallback(() => setPlaying(true), []);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => setPlaying((p) => !p), []);
  const setSpeed = useCallback((s: number) => setSpeedState(s), []);
  const reset = useCallback(() => {
    const seed = seedTelemetry();
    telemetryRef.current = seed;
    depthRef.current = 0;
    setTelemetry(seed);
    setChart([]);
    setHistory([]);
    setAddressedIds(new Set());
    setIgnoredIds(new Set());
  }, []);

  const addressRisk = useCallback((key: string) =>
    setAddressedIds((prev) => new Set(prev).add(key)), []);
  const ignoreRisk = useCallback((key: string) =>
    setIgnoredIds((prev) => new Set(prev).add(key)), []);

  const progress = Math.min(1, telemetry.currentDepth / telemetry.targetDepth);

  // Nearest approaching risk that hasn't been addressed or ignored.
  const activeRisk = useMemo<ApproachingRisk | null>(() => {
    const d = telemetry.currentDepth;
    let best: ApproachingRisk | null = null;
    for (const risk of MOCK_HISTORICAL_RISKS) {
      const key = riskKey(risk);
      if (addressedIds.has(key) || ignoredIds.has(key)) continue;
      const distance = risk.depth - d;
      if (distance < 0 || distance > RISK_WARNING_DISTANCE) continue;
      const proximity = 1 - distance / RISK_WARNING_DISTANCE;
      if (!best || distance < best.distance) best = { risk, distance, proximity };
    }
    return best;
  }, [telemetry.currentDepth, addressedIds, ignoredIds]);

  return {
    telemetry, depthRef, speedRef, playing, speed, progress,
    risks: MOCK_HISTORICAL_RISKS, chart, history, activeRisk, addressedIds,
    play, pause, toggle, setSpeed, reset, addressRisk, ignoreRisk,
  };
}

export { formationsAt };
