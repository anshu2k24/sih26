/**
 * Global navigation structure for the horizontal top nav.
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
    label: "Records & Safety",
    children: [
      { label: "Worker Safety Console", to: "/worker-safety", description: "Mobile BLE gateway alert panel & audio siren" },
      { label: "Documents & Knowledge", to: "/documents", description: "Reports, records & note OCR" },
      { label: "Alerts", to: "/alerts", description: "Alert history & severity" },
      { label: "Reports & Handover", to: "/reports", description: "Shift handover & exports" },
    ],
  },
];
