import type { HistoricalRisk, WellInfo } from "./telemetryTypes";

/**
 * Historical well incidents used by the predictive-risk system on the Live
 * Telemetry drilling visualization. Replace with backend well-intelligence data later.
 */
export const mockHistoricalRisks: HistoricalRisk[] = [
  {
    id: "risk-volve-f12-stuck", wellId: "15/9-F-12", location: "Volve Field, North Sea",
    depth: 1420, problem: "Stuck Pipe", severity: "critical", confidence: 0.87,
    description: "Historical stuck pipe incident at 1420m in offset well 15/9-F-12. Differential sticking in Hugin formation.",
  },
  {
    id: "risk-volve-f14-loss", wellId: "15/9-F-14", location: "Volve Field, North Sea",
    depth: 2180, problem: "Lost Circulation", severity: "watch", confidence: 0.74,
    description: "Severe mud loss documented at 2180m in offset well 15/9-F-14. Fractured Skagerrak formation taking fluid.",
  },
  {
    id: "risk-volve-f4-kick", wellId: "15/9-F-4", location: "Volve Field, North Sea",
    depth: 2750, problem: "Gas Influx / Kick", severity: "critical", confidence: 0.81,
    description: "Gas influx kick recorded at 2750m in offset well 15/9-F-4 during reservoir section entry.",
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
