/**
 * Mock well inventory + the currently active well.
 * Replace with API data (GET /api/wells, /api/wells/:id) later.
 */
export type DrillStatus = "DRILLING" | "TRIPPING" | "CIRCULATING" | "STANDBY" | "COMPLETED";

export interface Well {
  id: string;
  name: string;
  field: string;
  location: string;
  operator: string;
  status: DrillStatus;
  operation: string;      // current operation description
  currentDepthM: number;  // measured depth
  targetDepthM: number;
  tvdM: number;
  holeSize: string;
  spudDate: string;
  elapsed: string;        // time on current operation (HH:MM:SS)
  lat: number;
  lng: number;
}

export const wells: Well[] = [
  {
    id: "15/9-F-15",
    name: "15/9-F-15",
    field: "Volve Field",
    location: "North Sea, Block 15/9",
    operator: "Equinor",
    status: "DRILLING",
    operation: 'Rotary drilling · 8½" reservoir section',
    currentDepthM: 3180.0,
    targetDepthM: 3750.0,
    tvdM: 2980.0,
    holeSize: '8½"',
    spudDate: "2008-04-12",
    elapsed: "03:42:18",
    lat: 58.4419,
    lng: 1.8899,
  },
  {
    id: "15/9-F-12",
    name: "15/9-F-12",
    field: "Volve Field",
    location: "North Sea, Block 15/9",
    operator: "Equinor",
    status: "CIRCULATING",
    operation: "Circulating bottoms-up",
    currentDepthM: 3420.0,
    targetDepthM: 3600.0,
    tvdM: 3120.0,
    holeSize: '12¼"',
    spudDate: "2007-11-20",
    elapsed: "00:51:07",
    lat: 58.4402,
    lng: 1.8885,
  },
  {
    id: "15/9-F-14",
    name: "15/9-F-14",
    field: "Volve Field",
    location: "North Sea, Block 15/9",
    operator: "Equinor",
    status: "TRIPPING",
    operation: "Tripping out for bit change",
    currentDepthM: 3200.0,
    targetDepthM: 3800.0,
    tvdM: 3050.0,
    holeSize: '12¼"',
    spudDate: "2008-01-15",
    elapsed: "01:18:44",
    lat: 58.4431,
    lng: 1.8912,
  },
  {
    id: "15/9-F-4",
    name: "15/9-F-4",
    field: "Volve Field",
    location: "North Sea, Block 15/9",
    operator: "Equinor",
    status: "COMPLETED",
    operation: "Producing well",
    currentDepthM: 3650.0,
    targetDepthM: 3650.0,
    tvdM: 3250.0,
    holeSize: '8½"',
    spudDate: "2006-09-05",
    elapsed: "00:00:00",
    lat: 58.4395,
    lng: 1.8870,
  },
];

export const activeWell: Well = wells[0];
