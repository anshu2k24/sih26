import React from "react";
import type { Severity } from "../../telemetry/telemetryTypes";

export const sev: Record<Severity, { text: string; bg: string; border: string; dot: string; label: string }> = {
  NORMAL:   { text: "#15803d", bg: "#ecfdf3", border: "#c6efd4", dot: "#22c55e", label: "Normal" },
  WATCH:    { text: "#b45309", bg: "#fff7ea", border: "#fadfae", dot: "#d6a84f", label: "Watch" },
  CRITICAL: { text: "#b91c1c", bg: "#fef2f2", border: "#fbcfcf", dot: "#ef4444", label: "Critical" },
};

export const SeverityPill: React.FC<{ level: Severity; pulse?: boolean; className?: string }> = ({ level, pulse, className = "" }) => {
  const s = sev[level];
  return (
    <span
      className={"inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10.5px] font-bold uppercase tracking-wider " + className}
      style={{ color: s.text, background: s.bg, border: `1px solid ${s.border}` }}
    >
      <span className={"w-1.5 h-1.5 rounded-full " + (pulse ? "oris-pulse" : "")} style={{ background: s.dot }} />
      {level}
    </span>
  );
};

/** Tiny inline sparkline. */
export const Sparkline: React.FC<{ data: number[]; color?: string; width?: number; height?: number }> = ({
  data, color = "#1d4ed8", width = 96, height = 28,
}) => {
  if (data.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * (width - 2) + 1;
    const y = height - 2 - ((v - min) / span) * (height - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = pts[pts.length - 1].split(",");
  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.2} fill="#d6a84f" />
    </svg>
  );
};
