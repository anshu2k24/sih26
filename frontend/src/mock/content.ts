/**
 * Editable marketing / "what we do" content for the dashboard.
 * This is plain placeholder copy — edit freely to describe your platform.
 * (Kept separate from operational mock data so it's easy to find.)
 */

export const heroContent = {
  eyebrow: "Drilling Intelligence & Well Monitoring",
  title: "One command center for the entire drilling operation",
  subtitle:
    "ORIS unifies real-time telemetry, geospatial intelligence, risk prediction and well knowledge into a single, decision-ready platform for drilling engineers.",
  primaryCta: { label: "Explore Live Telemetry", to: "/live" },
  secondaryCta: { label: "View Wells Inventory", to: "/wells" },
};

export const aboutContent = {
  eyebrow: "What We Do",
  title: "From well planning to live drilling — one connected view",
  // EDIT: replace these paragraphs with your own description.
  paragraphs: [
    "ORIS helps drilling teams prepare for a well, monitor an active operation in real time, and understand the current condition of the well from a single interface.",
    "By bringing telemetry, offset-well history, geospatial context and automated risk intelligence together, engineers can spot anomalies early and make informed operational decisions faster.",
  ],
  highlights: [
    "Real-time telemetry with clear normal / warning / critical states",
    "Automated anomaly detection and risk prediction",
    "Geospatial and offset-well intelligence for context",
    "Centralized documents, records and searchable knowledge",
  ],
};

/** "What we do" value cards, shown as a centered pop carousel. */
export interface WhatWeDoCard {
  key: string;
  title: string;
  desc: string;
  to: string;
  icon: string;    // lucide icon name, mapped in the component
  accent: string;  // muted accent colour (hex)
}

export const whatWeDo: WhatWeDoCard[] = [
  { key: "plan", title: "Prepare & Plan", desc: "Understand the well before drilling with offset-well history and geospatial context.", to: "/wells", icon: "ClipboardList", accent: "#1d4ed8" },
  { key: "monitor", title: "Monitor in Real Time", desc: "Live telemetry with clear normal, warning and critical states across every channel.", to: "/live", icon: "Radio", accent: "#0e9d63" },
  { key: "risk", title: "Detect Risk Early", desc: "Automated anomaly detection and risk prediction before issues escalate.", to: "/incidents", icon: "ShieldAlert", accent: "#c0872f" },
  { key: "decide", title: "Decide with Confidence", desc: "Turn live drilling data into informed, timely operational decisions.", to: "/analytics", icon: "BarChart3", accent: "#4338ca" },
  { key: "know", title: "Centralize Knowledge", desc: "Documents, records and searchable well knowledge unified in one place.", to: "/documents", icon: "FolderOpen", accent: "#0e7490" },
];

export interface Capability {
  key: string;
  title: string;
  desc: string;
  to: string;
  icon: string; // lucide icon name, mapped in the component
}

export const capabilities: Capability[] = [
  { key: "live", title: "Live Telemetry", desc: "Stream drilling parameters with instant normal / abnormal indication.", to: "/live", icon: "Radio" },
  { key: "map", title: "Geospatial Intelligence", desc: "Active and nearby wells with geological and location context.", to: "/map", icon: "Map" },
  { key: "incidents", title: "Incident & Risk Intelligence", desc: "ML anomaly classification, hazard visualisation and predictions.", to: "/incidents", icon: "ShieldAlert" },
  { key: "docs", title: "Documents & Knowledge", desc: "Reports, records, searchable knowledge and handwritten-note OCR.", to: "/documents", icon: "FolderOpen" },
  { key: "analytics", title: "Operational Analytics", desc: "Drilling parameters, trends and performance over time.", to: "/analytics", icon: "BarChart3" },
  { key: "rag", title: "RAG / AI Search", desc: "Ask natural-language questions across well knowledge.", to: "/rag", icon: "Sparkles" },
];

export interface Stat { value: string; label: string; }

export const stats: Stat[] = [
  { value: "24", label: "Wells monitored" },
  { value: "6", label: "Active fields" },
  { value: "1 Hz", label: "Telemetry cadence" },
  { value: "99.9%", label: "Platform uptime" },
];
