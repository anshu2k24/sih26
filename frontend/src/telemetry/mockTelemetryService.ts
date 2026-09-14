import type { MetricKey, TelemetryData, WellInfo } from "./telemetryTypes";
import { TARGET_DEPTH } from "./mockTelemetryData";

/**
 * Mock telemetry source. This is the ONLY place that knows data is synthetic.
 * Replace `createTelemetryStream` with a WebSocket/SSE implementation of the
 * same signature and the UI/hook keep working unchanged.
 */

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// per-metric gentle step as a fraction of the well baseline (keeps values realistic, no wild jumps)
const STEP_PCT: Record<MetricKey, number> = {
  rop: 0.02, wob: 0.015, rpm: 0.015, torque: 0.02, hookload: 0.01, spp: 0.012, flowRate: 0.012, mudDensity: 0.006,
};

const METRIC_KEYS: MetricKey[] = ["rop", "wob", "rpm", "torque", "hookload", "spp", "flowRate", "mudDensity"];

/** Advance one sample: gentle random walk with mild mean-reversion to baseline + depth progression. */
export function nextTelemetry(cur: TelemetryData, well: WellInfo): TelemetryData {
  const nextNum = (key: MetricKey) => {
    const base = well.baseline[key];
    const step = Math.max(Math.abs(base) * STEP_PCT[key], 0.01);
    const drift = rnd(-step, step);
    const revert = (base - cur[key]) * 0.06; // pull softly back toward baseline
    const v = cur[key] + drift + revert;
    return Math.round(v * 1000) / 1000;
  };
  return {
    timestamp: new Date().toISOString(),
    measuredDepth: Math.min(TARGET_DEPTH, Math.round((cur.measuredDepth + cur.rop / 5) * 100) / 100),
    rop: nextNum("rop"),
    wob: nextNum("wob"),
    rpm: nextNum("rpm"),
    torque: nextNum("torque"),
    hookload: nextNum("hookload"),
    spp: nextNum("spp"),
    flowRate: nextNum("flowRate"),
    mudDensity: nextNum("mudDensity"),
  };
}

export interface TelemetryStreamHandle { stop: () => void }

export function createTelemetryStream(opts: {
  well: WellInfo;
  initial: TelemetryData;
  intervalMs: number;
  onTick: (d: TelemetryData) => void;
}): TelemetryStreamHandle {
  let cur = opts.initial;
  const id = setInterval(() => {
    cur = nextTelemetry(cur, opts.well);
    opts.onTick(cur);
  }, opts.intervalMs);
  return { stop: () => clearInterval(id) };
}

export { METRIC_KEYS };
