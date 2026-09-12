import React, { useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import type { DrillingTelemetry, HistoricalRisk } from "./drillingModel";

/**
 * Operational Timeline — relocated to the bottom, full width, horizontal.
 * Derives milestones from the current depth + historical risk zones so it reads
 * as a secondary status strip. Backend can later replace `nodes` with real events.
 */
interface Node {
  time: string;
  title: string;
  sub: string;
  depth: number;
  kind: "done" | "current" | "upcoming";
}

export const DrillingTimeline: React.FC<{
  telemetry: DrillingTelemetry;
  risks: HistoricalRisk[];
  addressedIds: Set<string>;
}> = ({ telemetry, risks }) => {
  const [filter, setFilter] = useState("All Events");
  const d = telemetry.currentDepth;

  const rawNodes: Node[] = [
    { time: "09:30", title: "Surface Casing", sub: "Completed", depth: 0, kind: "done" },
    { time: "10:15", title: "Current Operation", sub: `Drilling @ ${Math.round(d).toLocaleString()} m`, depth: d, kind: "current" },
    ...risks.map((r): Node => ({
      time: "—",
      title: `Expected ${r.label} Zone`,
      sub: `${r.depth.toLocaleString()} m`,
      depth: r.depth,
      kind: d >= r.depth ? "done" : "upcoming",
    })),
    { time: "22:00", title: "Target Depth", sub: `${telemetry.targetDepth.toLocaleString()} m`, depth: telemetry.targetDepth, kind: d >= telemetry.targetDepth ? "done" : "upcoming" },
  ];
  const nodes = rawNodes.sort((a, b) => a.depth - b.depth);

  const dot = (k: Node["kind"]) =>
    k === "done" ? "bg-emerald-500 border-emerald-500"
    : k === "current" ? "bg-[var(--blue)] border-[var(--blue)] ring-4 ring-[rgba(29,78,216,0.15)]"
    : "bg-white border-[var(--border-strong)]";

  return (
    <div className="bg-white border border-[var(--border)] rounded-xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,32,58,0.04)]">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-headline text-[17px] font-bold text-[var(--navy)]">Operational Timeline</h2>
        <div className="relative">
          <select value={filter} onChange={(e) => setFilter(e.target.value)}
            className="appearance-none pr-7 pl-3 py-1.5 rounded-md border border-[var(--border)] bg-white text-[11.5px] font-semibold text-[var(--text-muted)] outline-none cursor-pointer">
            <option>All Events</option><option>Completed</option><option>Upcoming</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-faint)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      <div className="relative overflow-x-auto">
        {/* connector line */}
        <div className="absolute left-0 right-0 top-[9px] h-px bg-[var(--border)]" />
        <div className="relative flex items-start justify-between gap-4 min-w-[720px]">
          {nodes.map((n, i) => (
            <div key={i} className="flex flex-col items-center text-center flex-1">
              <span className={"w-[18px] h-[18px] rounded-full border-2 grid place-items-center " + dot(n.kind)}>
                {n.kind === "done" && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
              </span>
              <div className="mt-2 text-[11.5px] font-bold text-[var(--navy)] tabular-nums">{n.time}</div>
              <div className="text-[11.5px] font-semibold text-[var(--text)] leading-tight mt-0.5">{n.title}</div>
              <div className={"text-[10.5px] mt-0.5 " + (n.kind === "current" ? "text-[var(--blue)] font-semibold" : "text-[var(--text-muted)]")}>{n.sub}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
