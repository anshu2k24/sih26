import type { MetricDef, MetricKey, Severity, TelemetryData, TimelineEvent, WellInfo } from "./telemetryTypes";

/** Metric definitions + engineering thresholds (shared by cards and charts). */
export const METRIC_DEFS: MetricDef[] = [
  { key: "rop",        label: "ROP",         fullLabel: "Rate of Penetration",  unit: "m/h",   decimals: 1, normal: [10, 34],   bounds: [6, 40] },
  { key: "wob",        label: "WOB",         fullLabel: "Weight on Bit",        unit: "kkgf",  decimals: 1, normal: [8, 22],    bounds: [5, 26] },
  { key: "rpm",        label: "RPM",         fullLabel: "Rotary Speed",         unit: "rpm",   decimals: 0, normal: [90, 140],  bounds: [70, 150] },
  { key: "torque",     label: "Torque",      fullLabel: "Surface Torque",       unit: "kN·m",  decimals: 1, normal: [8, 24],    bounds: [6, 28] },
  { key: "hookload",   label: "Hookload",    fullLabel: "Total Hookload",       unit: "t",     decimals: 1, normal: [60, 160],  bounds: [40, 175] },
  { key: "spp",        label: "SPP",         fullLabel: "Standpipe Pressure",   unit: "bar",   decimals: 0, normal: [150, 170], bounds: [140, 180] },
  { key: "flowRate",   label: "Flow Rate",   fullLabel: "Mud Flow In",          unit: "l/min", decimals: 0, normal: [2000, 3000], bounds: [1800, 3200] },
  { key: "mudDensity", label: "Mud Density", fullLabel: "Drilling Mud Density", unit: "g/cm³", decimals: 2, normal: [1.10, 1.50], bounds: [1.00, 1.60] },
];

export const metricByKey: Record<MetricKey, MetricDef> =
  Object.fromEntries(METRIC_DEFS.map((m) => [m.key, m])) as Record<MetricKey, MetricDef>;

export function severityOf(value: number, def: MetricDef): Severity {
  if (value >= def.normal[0] && value <= def.normal[1]) return "NORMAL";
  if (value >= def.bounds[0] && value <= def.bounds[1]) return "WATCH";
  return "CRITICAL";
}

/** Real Volve field wells. 15/9-F-15 is the primary drilling well. */
export const mockWells: Record<string, WellInfo> = {
  "15/9-F-15": { id: "15/9-F-15", field: "Volve Field", rig: "Mærsk Inspirer", drillStatus: "DRILLING",    wellStatus: "NORMAL",
    measuredDepth: 3180, baseline: { rop: 22.4, wob: 13.5, rpm: 118, torque: 14.2, hookload: 132, spp: 162, flowRate: 2280, mudDensity: 1.30 } },
  "15/9-F-12": { id: "15/9-F-12", field: "Volve Field", rig: "Mærsk Inspirer", drillStatus: "CIRCULATING", wellStatus: "NORMAL",
    measuredDepth: 3420, baseline: { rop: 18.6, wob: 12.1, rpm: 110, torque: 12.8, hookload: 128, spp: 158, flowRate: 2210, mudDensity: 1.28 } },
  "15/9-F-14": { id: "15/9-F-14", field: "Volve Field", rig: "Mærsk Inspirer", drillStatus: "TRIPPING",    wellStatus: "WATCH",
    measuredDepth: 3200, baseline: { rop: 24.9, wob: 15.0, rpm: 124, torque: 16.4, hookload: 140, spp: 176, flowRate: 2420, mudDensity: 1.33 } },
  "15/9-F-4":  { id: "15/9-F-4",  field: "Volve Field", rig: "Mærsk Inspirer", drillStatus: "DRILLING",    wellStatus: "CRITICAL",
    measuredDepth: 3650, baseline: { rop: 28.4, wob: 18.2, rpm: 124, torque: 21.6, hookload: 86.4, spp: 184, flowRate: 2840, mudDensity: 1.18 } },
  "15/9-F-1":  { id: "15/9-F-1",  field: "Volve Field", rig: "Mærsk Inspirer", drillStatus: "STANDBY",   wellStatus: "NORMAL",
    measuredDepth: 3500, baseline: { rop: 20.1, wob: 14.4, rpm: 116, torque: 15.1, hookload: 145, spp: 165, flowRate: 2350, mudDensity: 1.31 } },
  "15/9-F-11": { id: "15/9-F-11", field: "Volve Field", rig: "Mærsk Inspirer", drillStatus: "STANDBY",     wellStatus: "NORMAL",
    measuredDepth: 2900, baseline: { rop: 16.8, wob: 11.2, rpm: 104, torque: 11.9, hookload: 120, spp: 154, flowRate: 2120, mudDensity: 1.26 } },
  "15/9-F-9":  { id: "15/9-F-9",  field: "Volve Field", rig: "Mærsk Inspirer", drillStatus: "STANDBY",   wellStatus: "NORMAL",
    measuredDepth: 3300, baseline: { rop: 26.2, wob: 16.1, rpm: 128, torque: 17.3, hookload: 138, spp: 168, flowRate: 2500, mudDensity: 1.29 } },
};

export const wellIds = Object.keys(mockWells);

/** Drilling-session depth constants (frontend mock). */
export const TARGET_DEPTH = 4000;   // m
export const SESSION_START = 0;     // m — the live drilling run begins at the surface

/** Build a seed telemetry sample from a well's baseline (live drilling session start). */
export function seedTelemetry(well: WellInfo): TelemetryData {
  return {
    timestamp: new Date().toISOString(),
    measuredDepth: SESSION_START,
    rop: well.baseline.rop,
    wob: well.baseline.wob,
    rpm: well.baseline.rpm,
    torque: well.baseline.torque,
    hookload: well.baseline.hookload,
    spp: well.baseline.spp,
    flowRate: well.baseline.flowRate,
    mudDensity: well.baseline.mudDensity,
  };
}

const t = (minsAgo: number) => new Date(Date.now() - minsAgo * 60_000).toISOString();

/** Seed timeline for a well (demo). WELL-04 carries a critical alert. */
export function initialTimeline(wellId: string): TimelineEvent[] {
  const w = mockWells[wellId];
  const md = w?.measuredDepth ?? 0;
  const base: TimelineEvent[] = [
    { id: "seed-note-1", type: "NOTE", title: "Drilling parameters stable", description: "ROP and WOB within expected operating range for this section.", timestamp: t(11), measuredDepth: md - 15, source: "A. Mookerjee" },
    { id: "seed-doc-1", type: "DOCUMENT", title: "Daily drilling report uploaded", description: "DDR for the current shift attached to the well record.", timestamp: t(24), measuredDepth: md - 38, source: "Reports" },
    { id: "seed-audit-1", type: "AUDIT", title: "Mud density adjusted", description: "Mud engineer updated target density; change logged to audit trail.", timestamp: t(41), measuredDepth: md - 62, source: "System" },
  ];
  if (w?.wellStatus === "CRITICAL") {
    base.unshift({
      id: "seed-alert-crit", type: "ALERT", level: "CRITICAL",
      title: "Standpipe pressure anomaly", description: "SPP rose beyond the expected window — possible pack-off. Reduce flow and evaluate.",
      timestamp: t(2), measuredDepth: md - 2, source: "Anomaly Engine",
    });
  } else if (w?.wellStatus === "WATCH") {
    base.unshift({
      id: "seed-alert-watch", type: "ALERT", level: "WATCH",
      title: "Torque trending upward", description: "Surface torque approaching the upper watch band. Continue monitoring.",
      timestamp: t(6), measuredDepth: md - 9, source: "Anomaly Engine",
    });
  }
  return base;
}
