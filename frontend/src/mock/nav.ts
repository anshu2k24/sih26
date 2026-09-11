/**
 * Global navigation structure for the horizontal top nav.
 * Some sections are grouped under dropdowns to keep the bar scannable.
 * Only /dashboard is built in this phase; the rest route to a placeholder.
 */
export interface NavChild {
  label: string;
  to: string;
  description?: string;
}

export interface NavItem {
  label: string;
  to?: string;         // direct link
  children?: NavChild[]; // dropdown
}

export const navItems: NavItem[] = [
  { label: "Dashboard", to: "/dashboard" },
  { label: "Live Telemetry", to: "/live" },
  { label: "Map", to: "/map" },
  { label: "Wells", to: "/wells" },
  {
    label: "Intelligence",
    children: [
      { label: "Incidents & Risk", to: "/incidents", description: "Anomaly detection, hazards & predictions" },
      { label: "Operational Analytics", to: "/analytics", description: "Trends, KPIs & performance" },
      { label: "RAG / AI Search", to: "/rag", description: "Ask questions across well knowledge" },
    ],
  },
  {
    label: "Records",
    children: [
      { label: "Documents & Knowledge", to: "/documents", description: "Reports, records & note OCR" },
      { label: "Alerts", to: "/alerts", description: "Alert history & severity" },
      { label: "Reports & Handover", to: "/reports", description: "Shift handover & exports" },
    ],
  },
];
