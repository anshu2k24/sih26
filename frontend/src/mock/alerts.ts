/**
 * Mock recent operational alerts.
 * Replace with GET /api/alerts and/or live notifications later.
 */
export type AlertSeverity = "critical" | "warning" | "info";

export interface AlertItem {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  well: string;
  time: string;   // display time
  ago: string;    // relative
}

export const recentAlerts: AlertItem[] = [
  {
    id: "al-1",
    severity: "critical",
    title: "Kick indicators detected",
    detail: "Flow-out rise with pit gain trend on WELL-04.",
    well: "WELL-04",
    time: "15:08",
    ago: "2 min ago",
  },
  {
    id: "al-2",
    severity: "warning",
    title: "Standpipe pressure above window",
    detail: "SPP 214 bar vs 190–205 expected on WELL-07.",
    well: "WELL-07",
    time: "15:02",
    ago: "8 min ago",
  },
  {
    id: "al-3",
    severity: "warning",
    title: "Possible stick-slip",
    detail: "Torque oscillation pattern flagged by classifier.",
    well: "WELL-07",
    time: "14:48",
    ago: "22 min ago",
  },
  {
    id: "al-4",
    severity: "info",
    title: "Offset event proximity",
    detail: "Historical mud-loss recorded 61 m ahead (WELL-11B).",
    well: "WELL-07",
    time: "14:30",
    ago: "40 min ago",
  },
];

export const notifications: AlertItem[] = recentAlerts.slice(0, 3);
