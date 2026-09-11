import type { HistoricalRisk, WellInfo } from "./telemetryTypes";

/**
 * Historical well incidents used by the predictive-risk system on the Live
 * Telemetry drilling visualization. Replace with backend well-intelligence data later.
 */
export const mockHistoricalRisks: HistoricalRisk[] = [
  {
    id: "risk-well07-stuck", wellId: "WELL-07", location: "Krishna-Godavari Basin",
    depth: 1050, problem: "Stuck Pipe", severity: "critical", confidence: 0.87,
    description: "Drill string became stuck while drilling this formation; required extended jarring and a costly fishing operation.",
  },
  {
    id: "risk-well12-loss", wellId: "WELL-12", location: "Krishna-Godavari Basin",
    depth: 1950, problem: "Lost Circulation", severity: "watch", confidence: 0.74,
    description: "Significant mud losses into a naturally fractured interval; lost-circulation material and a reduced flow rate were required.",
  },
  {
    id: "risk-well03-torque", wellId: "WELL-03", location: "Krishna-Godavari Basin",
    depth: 2700, problem: "High Torque", severity: "critical", confidence: 0.81,
    description: "Surface torque spiked sharply through an abrasive stringer; drilling parameters were reduced to protect the bottom-hole assembly.",
  },
];

/** Risks relevant to the active well — matched by basin/field. */
export function risksForWell(well: WellInfo): HistoricalRisk[] {
  if (!well?.field) return [];
  const key = well.field.toLowerCase();
  return mockHistoricalRisks
    .filter((r) => r.location.toLowerCase().includes(key))
    .sort((a, b) => a.depth - b.depth);
}
