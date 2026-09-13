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
export const RISK_WARNING_DISTANCE = 100;  // m
/** Base drilling speed used by the simulator (m/s of screen time at 1×). */
export const SIM_BASE_MPS = 22;            // reaches 4000 m in ~3 min at 1×

// ── Mock historical offset-well incidents (replace with backend proximity) ──
export const MOCK_HISTORICAL_RISKS: HistoricalRisk[] = [
  {
    wellId: "WELL-07", depth: 1000, type: "STUCK_PIPE", label: "Stuck Pipe", severity: "critical",
    year: 2022, notes: "High torque and pipe sticking observed in a similar sandstone formation.",
    wellName: "Offset Wellbore WELL-07", field: "Krishna-Godavari Basin",
    problem: "Drill string became stuck while drilling through the formation.",
    actionTaken: "Reduced WOB and RPM, circulated drilling fluid, and worked the string until the pipe was freed.",
    resolution: "Pipe was successfully freed and drilling resumed with adjusted parameters.",
  },
  {
    wellId: "WELL-12", depth: 2000, type: "LOST_CIRCULATION", label: "Lost Circulation", severity: "watch",
    year: 2021, notes: "Significant mud losses into a naturally fractured interval; LCM pill required.",
    wellName: "Offset Wellbore WELL-12", field: "Krishna-Godavari Basin",
    problem: "Partial loss of drilling fluid was observed while drilling through the formation.",
    actionTaken: "Reduced pumping pressure and applied lost-circulation material to restore fluid returns.",
    resolution: "Fluid losses stabilized and normal circulation was restored.",
  },
  {
    wellId: "WELL-03", depth: 2800, type: "HIGH_TORQUE", label: "High Torque", severity: "critical",
    year: 2023, notes: "Surface torque spiked through an abrasive stringer; parameters reduced to protect the BHA.",
    wellName: "Offset Wellbore WELL-03", field: "Krishna-Godavari Basin",
    problem: "Surface torque increased significantly while drilling through the formation.",
    actionTaken: "Reduced WOB and RPM, circulated the hole, and adjusted drilling parameters.",
    resolution: "Torque returned to an acceptable range and drilling continued safely.",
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
