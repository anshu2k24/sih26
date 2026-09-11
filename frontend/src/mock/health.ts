/**
 * Mock operational health + ML risk summary.
 * Replace with ML service output (/api/wells/:id/risk) later.
 */
export type HealthLevel = "NORMAL" | "WARNING" | "CRITICAL";

export interface Anomaly {
  id: string;
  label: string;
  channel: string;
  confidence: number; // 0..1
  since: string;
}

export interface OperationalHealth {
  overall: HealthLevel;
  riskScore: number;      // 0..100
  riskLevel: HealthLevel;
  classification: "NORMAL" | "ANOMALY";
  classifierConfidence: number; // 0..1
  activeAnomalies: Anomaly[];
}

export const operationalHealth: OperationalHealth = {
  overall: "WARNING",
  riskScore: 42,
  riskLevel: "WARNING",
  classification: "ANOMALY",
  classifierConfidence: 0.78,
  activeAnomalies: [
    {
      id: "an-1",
      label: "Standpipe pressure rising above expected window",
      channel: "SPP",
      confidence: 0.78,
      since: "15:02",
    },
    {
      id: "an-2",
      label: "Torque oscillation pattern (possible stick-slip)",
      channel: "Torque",
      confidence: 0.61,
      since: "14:48",
    },
  ],
};
