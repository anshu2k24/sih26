/**
 * Hero carousel slides — each slide is a complete unit: image + status badge +
 * industrial headline + value proposition + a typed data panel. They transition
 * together. The four slides tell the product story: SEE → MONITOR → PREDICT → CONNECT.
 *
 * Data values reflect the app's existing demo data (src/mock/telemetry.ts,
 * content.ts, WellFieldViz WELL-04) rather than invented figures.
 *
 * To replace imagery, drop a file into `frontend/public/` and update `image`.
 */
export type BadgeTone = "live" | "amber" | "critical";

export interface TelemetryItem { label: string; value: string; delta?: string; deltaTone?: "up" | "warn" }
export interface AlertRow { label: string; value: string; critical?: boolean }

export interface HeroSlide {
  id: string;
  image: string;              // path under /public
  badge: string;
  badgeTone: BadgeTone;
  title: string;              // industrial headline
  description: string;        // one-sentence value proposition
  kind: "strip" | "telemetry" | "alert";
  strip?: string[];
  telemetry?: TelemetryItem[];
  alert?: { well: string; level: string; rows: AlertRow[] };
}

export const heroSlides: HeroSlide[] = [
  // 01 — SEE
  {
    id: "slide-see",
    image: "/pic0.png",
    badge: "LIVE — TELEMETRY STREAMING",
    badgeTone: "live",
    title: "Know every well. In real time.",
    description: "Live telemetry, well health and drilling intelligence — unified in one operational view.",
    kind: "strip",
    strip: ["24 WELLS", "6 ACTIVE FIELDS", "1 Hz TELEMETRY", "99.9% UPTIME"],
  },
  // 02 — MONITOR
  {
    id: "slide-monitor",
    image: "/pic1.png",
    badge: "LIVE DRILLING TELEMETRY",
    badgeTone: "live",
    title: "Turn live data into drilling decisions.",
    description: "Monitor pressure, depth, temperature and drilling parameters as they change — without waiting for reports.",
    kind: "telemetry",
    telemetry: [
      { label: "Pressure", value: "214 bar", delta: "↑", deltaTone: "warn" },
      { label: "Depth", value: "1,509 m" },
      { label: "RPM", value: "118 rpm" },
      { label: "WOB", value: "12.6 klbf" },
    ],
  },
  // 03 — PREDICT
  {
    id: "slide-predict",
    image: "/pic2.png",
    badge: "AUTOMATED ANOMALY DETECTION",
    badgeTone: "amber",
    title: "Spot the signal before it becomes a problem.",
    description: "Detect abnormal well behaviour early and surface the wells that need attention first.",
    kind: "alert",
    alert: {
      well: "WELL-04",
      level: "CRITICAL",
      rows: [
        { label: "Pressure", value: "184 PSI  ↑ 52%", critical: true },
        { label: "Risk Score", value: "87 / 100", critical: true },
        { label: "Status", value: "CRITICAL", critical: true },
      ],
    },
  },
  // 04 — CONNECT
  {
    id: "slide-connect",
    image: "/hero_light.jpg",
    badge: "ONSHORE + OFFSHORE ASSETS",
    badgeTone: "live",
    title: "One field. Every well. One operational view.",
    description: "See rigs, wells, telemetry and field conditions together — from a single connected dashboard.",
    kind: "strip",
    strip: ["24 WELLS", "7 ACTIVE", "6 FIELDS", "1 CRITICAL"],
  },
];
