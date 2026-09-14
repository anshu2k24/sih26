/**
 * ORIS — Live Drilling model & mock data layer.
 *
 * ⚙️  BACKEND-SWAP BOUNDARY
 * Everything in this file is mock/simulated. A backend engineer can replace:
 *   • `simulateStep()`            → real 1 Hz telemetry from the WebSocket stream
 *   • `MOCK_HISTORICAL_RISKS`     → `GET /api/wells/:id/historical-proximity`
 *   • `MOCK_FORMATIONS`           → real geological column for the well
 * …without touching the 3D visualization or the page. The UI only ever reads
 * the `DrillingTelemetry` shape and the `HistoricalRisk[]` / `Formation[]` arrays.
 */

// ── Core telemetry shape (stable contract for the UI + future backend) ──────
export interface DrillingTelemetry {
  currentDepth: number; // m, measured depth of the bit
  targetDepth: number;  // m
  rop: number;          // Rate of penetration, m/h
  rpm: number;          // Rotary speed
  wob: number;          // Weight on bit, klbf/kkgf
  torque: number;       // kN·m
  mudDensity: number;   // g/cm³
  hookload: number;     // t
  spp: number;          // Standpipe pressure, bar
  flowRate: number;     // l/min
}

export type RiskType = "STUCK_PIPE" | "LOST_CIRCULATION" | "HIGH_TORQUE" | "KICK" | "WELL_CONTROL";
export type RiskSeverity = "critical" | "watch";

export interface HistoricalRisk {
  wellId: string;
  depth: number;     // m — the depth at which the offset well hit the problem
  type: RiskType;
  label: string;     // human label, e.g. "Stuck Pipe"
  severity: RiskSeverity;
  year?: number;
  notes?: string;
  // ── historical well intelligence (shown in the Address → offset-well panel) ──
  wellName?: string;    // descriptive name for the offset wellbore
  field?: string;       // field/basin the offset well belongs to
  problem?: string;     // what happened — plain-language incident summary
  actionTaken?: string; // what the previous engineer did in response
  resolution?: string;  // the eventual outcome
}

export interface Formation {
  name: string;
  from: number; // m
  to: number;   // m
  description: string;
}

// ── Simulation / feature configuration (not hardcoded into components) ──────
export const TARGET_DEPTH = 4000;          // m
/** Warn this many metres BEFORE reaching a historical risk depth. */
export const RISK_WARNING_DISTANCE = 500;  // m
/** Base drilling speed used by the simulator (m/s of screen time at 1×). */
export const SIM_BASE_MPS = 22;            // reaches 4000 m in ~3 min at 1×

// ── Historical offset-well incidents (aligned with backend NWIS proximity) ──
export const MOCK_HISTORICAL_RISKS: HistoricalRisk[] = [
  {
    wellId: "15/9-F-12",
    depth: 1420,
    type: "STUCK_PIPE",
    label: "Stuck Pipe (Hugin Fm)",
    severity: "critical",
    year: 2011,
    notes: "Historical stuck pipe incident at 1420m in offset well 15/9-F-12. Monitor torque and drag.",
    wellName: "Offset Wellbore 15/9-F-12",
    field: "Volve Field, North Sea",
    problem: "Historical stuck pipe incident at 1420m in offset well 15/9-F-12. Differential sticking precursor.",
    actionTaken: "Reduced WOB, worked string, circulated drilling fluid to restore circulation.",
    resolution: "String freed successfully after jar activation and mud reconditioning.",
  },
  {
    wellId: "15/9-F-14",
    depth: 2180,
    type: "LOST_CIRCULATION",
    label: "Severe Mud Loss (Skagerrak)",
    severity: "critical",
    year: 2012,
    notes: "Severe mud loss documented at 2180m in offset well 15/9-F-14. Check pit volume and mud weight.",
    wellName: "Offset Wellbore 15/9-F-14",
    field: "Volve Field, North Sea",
    problem: "Severe mud loss documented at 2180m in offset well 15/9-F-14. Check pit volume and mud weight.",
    actionTaken: "Reduced pump rate, spotted 50 bbl high-viscosity LCM pill.",
    resolution: "Losses stabilized and normal circulation was restored.",
  },
  {
    wellId: "15/9-F-4",
    depth: 2750,
    type: "KICK",
    label: "Gas Influx / Kick (Sleipner)",
    severity: "critical",
    year: 2013,
    notes: "Gas influx kick recorded at 2750m in offset well 15/9-F-4. Prepare shut-in procedures.",
    wellName: "Offset Wellbore 15/9-F-4",
    field: "Volve Field, North Sea",
    problem: "Gas influx kick recorded at 2750m in offset well 15/9-F-4. Prepare shut-in procedures.",
    actionTaken: "Shut in well on annular preventer, recorded pressures, circulated out kick.",
    resolution: "Influx safely vented and mud density adjusted to kill weight.",
  },
  {
    wellId: "15/9-F-1",
    depth: 3120,
    type: "STUCK_PIPE",
    label: "Shale Pack-off (Smith Bank)",
    severity: "critical",
    year: 2014,
    notes: "Shale pack-off event logged at 3120m in offset well 15/9-F-1. Reciprocate string.",
    wellName: "Offset Wellbore 15/9-F-1",
    field: "Volve Field, North Sea",
    problem: "Reactive shale sloughed into wellbore causing pack-off around BHA.",
    actionTaken: "Reciprocated and rotated drillstring while pumping high-viscosity sweeps.",
    resolution: "Hole stabilized and normal drilling resumed.",
  },
];

// ── Mock geological column (replace with backend formation tops) ────────────
export const MOCK_FORMATIONS: Formation[] = [
  { name: "Alluvium",  from: 0,    to: 800,  description: "Unconsolidated near-surface sediments and gravels." },
  { name: "Shale",     from: 800,  to: 1300, description: "Grey shale with interbedded siltstone." },
  { name: "Sandstone", from: 1300, to: 1900, description: "Medium-grained sandstone with silt layers." },
  { name: "Clay",      from: 1900, to: 2450, description: "Plastic red-brown clay; potential swelling zone." },
  { name: "Limestone", from: 2450, to: 3200, description: "Fractured limestone; potential loss zone." },
  { name: "Shale",     from: 3200, to: 4000, description: "Deep compacted charcoal shale / sandstone." },
];

/** Telemetry baselines the simulator drifts around. */
const BASELINE: Omit<DrillingTelemetry, "currentDepth" | "targetDepth"> = {
  rop: 28.9, rpm: 127, wob: 17.9, torque: 21.7, mudDensity: 1.18, hookload: 86.1, spp: 186, flowRate: 2870,
};

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const drift = (v: number, base: number, amp: number, revert = 0.05) =>
  clamp(v + (Math.random() - 0.5) * amp + (base - v) * revert, base * 0.7, base * 1.3);

/**
 * Advance the simulated telemetry by `dt` seconds at the given `speed`.
 * Pure-ish: returns the next telemetry snapshot. Depth increases smoothly.
 * Replace this with real streamed values when the backend is connected.
 */
export function simulateStep(cur: DrillingTelemetry, dt: number, speed: number): DrillingTelemetry {
  const nextDepth = clamp(cur.currentDepth + SIM_BASE_MPS * speed * dt, 0, cur.targetDepth);
  // Torque/WOB rise a little as the bit goes deeper into harder rock.
  const depthFactor = 1 + (nextDepth / cur.targetDepth) * 0.15;
  return {
    currentDepth: nextDepth,
    targetDepth: cur.targetDepth,
    rop: drift(cur.rop, BASELINE.rop, 1.6),
    rpm: drift(cur.rpm, BASELINE.rpm, 4),
    wob: drift(cur.wob, BASELINE.wob * depthFactor, 0.8),
    torque: drift(cur.torque, BASELINE.torque * depthFactor, 1.0),
    mudDensity: drift(cur.mudDensity, BASELINE.mudDensity, 0.02),
    hookload: drift(cur.hookload, BASELINE.hookload, 1.4),
    spp: drift(cur.spp, BASELINE.spp, 3),
    flowRate: drift(cur.flowRate, BASELINE.flowRate, 40),
  };
}

export function seedTelemetry(): DrillingTelemetry {
  return { currentDepth: 0, targetDepth: TARGET_DEPTH, ...BASELINE };
}

/** Formation containing a depth (and the one after it). */
export function formationsAt(depth: number): { current: Formation | null; next: Formation | null } {
  const idx = MOCK_FORMATIONS.findIndex((f) => depth >= f.from && depth < f.to);
  if (idx === -1) {
    const last = MOCK_FORMATIONS[MOCK_FORMATIONS.length - 1];
    return { current: depth >= last.to ? last : MOCK_FORMATIONS[0], next: null };
  }
  return { current: MOCK_FORMATIONS[idx], next: MOCK_FORMATIONS[idx + 1] ?? null };
}

/** Estimated time to target at the current ROP, as a friendly string. */
export function estimatedTime(t: DrillingTelemetry): string {
  const remaining = Math.max(0, t.targetDepth - t.currentDepth);
  if (t.rop <= 0) return "—";
  const hours = remaining / t.rop;
  if (hours >= 48) return `${(hours / 24).toFixed(1)} days`;
  if (hours >= 1) return `${hours.toFixed(1)} h`;
  return `${Math.round(hours * 60)} min`;
}

const RISK_COLORS: Record<RiskSeverity, string> = { critical: "#ef4444", watch: "#f59e0b" };
export const riskColor = (r: HistoricalRisk) => RISK_COLORS[r.severity];
