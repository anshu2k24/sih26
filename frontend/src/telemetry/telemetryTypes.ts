/**
 * ORIS Live Telemetry — shared types.
 * The UI consumes these shapes; the source (mock now, WebSocket later) is
 * abstracted behind telemetry/mockTelemetryService + useTelemetry.
 */

export type MetricKey =
  | "rop" | "wob" | "rpm" | "torque" | "hookload" | "spp" | "flowRate" | "mudDensity";

export interface TelemetryData {
  timestamp: string;      // ISO
  measuredDepth: number;  // m
  rop: number;            // m/h
  wob: number;            // kkgf
  rpm: number;            // rpm
  torque: number;         // kN·m
  hookload: number;       // t
  spp: number;            // bar
  flowRate: number;       // l/min
  mudDensity: number;     // g/cm³
}

export type ConnectionStatus = "LIVE" | "CONNECTING" | "PAUSED" | "DISCONNECTED";
export type Severity = "NORMAL" | "WATCH" | "CRITICAL";
export type DrillStatus = "DRILLING" | "TRIPPING" | "CIRCULATING" | "STANDBY";

export interface WellInfo {
  id: string;
  field: string;
  rig: string;
  drillStatus: DrillStatus;
  wellStatus: Severity;
  measuredDepth: number;
  baseline: Record<MetricKey, number>;
}

export type TimelineType = "NOTE" | "ALERT" | "AUDIT" | "DOCUMENT";

export interface TimelineEvent {
  id: string;
  type: TimelineType;
  title: string;
  description: string;
  timestamp: string;
  measuredDepth: number;
  source: string;
  level?: Severity; // for ALERT
}

export type RiskSeverity = "watch" | "critical";

/** Historical incident from a previous well, used for predictive risk warnings. */
export interface HistoricalRisk {
  id: string;
  wellId: string;
  location: string;
  depth: number;      // m — depth at which the incident occurred
  problem: string;
  severity: RiskSeverity;
  description: string;
  confidence: number; // 0..1
}

export interface MetricDef {
  key: MetricKey;
  label: string;      // ROP
  fullLabel: string;  // Rate of Penetration
  unit: string;       // m/h
  decimals: number;
  /** value inside `normal` → NORMAL; inside `bounds` (but outside normal) → WATCH; outside `bounds` → CRITICAL */
  normal: [number, number];
  bounds: [number, number];
}
