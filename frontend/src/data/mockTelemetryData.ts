// Live telemetry feed ticker items for ORIS Document Workspace
export interface TelemetryTickerItem {
  wellId: string;
  depth: string;
  pressure?: string;
  status: string;
}

export const sampleTelemetryTicker: TelemetryTickerItem[] = [
  { wellId: 'W-402-A', depth: '3,450 m', pressure: '5,420 psi', status: 'Active Drilling' },
  { wellId: 'G-108-B', depth: '4,120 m', pressure: '6,180 psi', status: 'BOP Inspection' },
  { wellId: 'A-77-C', depth: '2,890 m', pressure: '3,950 psi', status: 'Perforating' },
  { wellId: 'CB-22-North', depth: '1,950 m', pressure: '2,810 psi', status: 'LCM Curing' },
  { wellId: '15/9-F-15', depth: '3,142 m', pressure: '4,610 psi', status: 'Active Drilling' },
];
