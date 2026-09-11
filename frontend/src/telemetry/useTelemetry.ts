import { useCallback, useEffect, useRef, useState } from "react";
import type { ConnectionStatus, TelemetryData, WellInfo } from "./telemetryTypes";
import { mockWells, seedTelemetry, wellIds, TARGET_DEPTH } from "./mockTelemetryData";
import { createTelemetryStream } from "./mockTelemetryService";

const HISTORY_CAP = 120;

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
 * Central telemetry state. Components consume this hook, not the mock generator.
 * Swap `createTelemetryStream` (in mockTelemetryService) for a real transport later.
 */
export function useTelemetry(initialWellId = "WELL-04"): UseTelemetry {
  const [wellId, setWellId] = useState(initialWellId);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [samples, setSamples] = useState(0);

  const well = mockWells[wellId];
  const currentRef = useRef<TelemetryData>(seedTelemetry(well));
  const [latest, setLatest] = useState<TelemetryData>(currentRef.current);
  const [history, setHistory] = useState<TelemetryData[]>([currentRef.current]);
  const [status, setStatus] = useState<ConnectionStatus>("CONNECTING");

  // Reset stream state when the well changes
  useEffect(() => {
    const seed = seedTelemetry(mockWells[wellId]);
    currentRef.current = seed;
    setLatest(seed);
    setHistory([seed]);
    setSamples(0);
  }, [wellId]);

  // Manage the (mock) stream lifecycle
  useEffect(() => {
    if (!playing) {
      setStatus("PAUSED");
      return;
    }
    setStatus("CONNECTING");
    const t = setTimeout(() => setStatus("LIVE"), 350);
    const stream = createTelemetryStream({
      well: mockWells[wellId],
      initial: currentRef.current,
      intervalMs: 1000 / speed,
      onTick: (d) => {
        currentRef.current = d;
        setLatest(d);
        setHistory((h) => [...h, d].slice(-HISTORY_CAP));
        setSamples((n) => n + 1);
      },
    });
    return () => { clearTimeout(t); stream.stop(); };
  }, [wellId, playing, speed]);

  const setWell = useCallback((id: string) => setWellId(id), []);
  const toggle = useCallback(() => setPlaying((p) => !p), []);
  const reset = useCallback(() => {
    const seed = seedTelemetry(mockWells[wellId]);
    currentRef.current = seed;
    setLatest(seed);
    setHistory([seed]);
    setSamples(0);
  }, [wellId]);

  const progress = Math.min(1, latest.measuredDepth / TARGET_DEPTH);

  return {
    wellId, well, wells: wellIds, latest, history, status, playing, speed, samples,
    targetDepth: TARGET_DEPTH, progress, setWell, toggle, setSpeed, reset,
  };
}
