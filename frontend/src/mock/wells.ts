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
    id: "WELL-07",
    name: "WELL-07",
    field: "Digboi Field",
    location: "Assam, India",
    operator: "ORIS Drilling Division",
    status: "DRILLING",
    operation: 'Rotary drilling · 8½" section',
    currentDepthM: 1509.1,
    targetDepthM: 2450.0,
    tvdM: 1487.6,
    holeSize: '8½"',
    spudDate: "2026-08-28",
    elapsed: "03:42:18",
    lat: 27.39,
    lng: 95.62,
  },
  {
    id: "WELL-04",
    name: "WELL-04",
    field: "Naharkatiya Field",
    location: "Assam, India",
    operator: "ORIS Drilling Division",
    status: "CIRCULATING",
    operation: "Circulating bottoms-up",
    currentDepthM: 2110.4,
    targetDepthM: 2600.0,
    tvdM: 2071.9,
    holeSize: '12¼"',
    spudDate: "2026-08-14",
    elapsed: "00:51:07",
    lat: 27.29,
    lng: 95.34,
  },
  {
    id: "WELL-12",
    name: "WELL-12",
    field: "Moran Field",
    location: "Upper Assam Basin",
    operator: "ORIS Drilling Division",
    status: "TRIPPING",
    operation: "Tripping out for bit change",
    currentDepthM: 986.2,
    targetDepthM: 1800.0,
    tvdM: 980.0,
    holeSize: '12¼"',
    spudDate: "2026-09-01",
    elapsed: "01:18:44",
    lat: 27.18,
    lng: 94.92,
  },
  {
    id: "WELL-19",
    name: "WELL-19",
    field: "Jorhat Field",
    location: "Assam, India",
    operator: "ORIS Drilling Division",
    status: "STANDBY",
    operation: "Awaiting cementing crew",
    currentDepthM: 640.0,
    targetDepthM: 2200.0,
    tvdM: 638.5,
    holeSize: '17½"',
    spudDate: "2026-09-05",
    elapsed: "05:03:29",
    lat: 26.75,
    lng: 94.20,
  },
];

export const activeWell: Well = wells[0];
