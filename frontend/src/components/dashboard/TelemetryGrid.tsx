import React from "react";
import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { telemetryChannels, type TelemetryChannel } from "../../mock/telemetry";
import { Card, SectionHeader } from "../ui/primitives";
import { NavLink } from "react-router-dom";

const stateBar: Record<string, string> = {
  normal: "#15803d",
  warning: "#b45309",
  critical: "#b91c1c",
};

const StatTile: React.FC<{ c: TelemetryChannel }> = ({ c }) => {
  const Delta = c.delta > 0 ? ArrowUpRight : c.delta < 0 ? ArrowDownRight : Minus;
  return (
    <Card interactive className="p-4 relative overflow-hidden">
      {/* left state accent */}
      <span className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: stateBar[c.state] }} />
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)]">{c.key}</span>
        <span
          className="inline-flex items-center gap-0.5 text-[11px] font-medium"
          style={{ color: c.delta > 0 ? "#15803d" : c.delta < 0 ? "#b45309" : "var(--text-faint)" }}
        >
          <Delta className="w-3 h-3" />
          {Math.abs(c.delta)}
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-[26px] font-bold tabular-nums text-[var(--text)] tracking-tight">{c.value}</span>
        <span className="text-[12px] text-[var(--text-muted)] font-medium">{c.unit}</span>
      </div>
      <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">{c.label}</div>
    </Card>
  );
};

export const TelemetryGrid: React.FC = () => (
  <div>
    <SectionHeader
      eyebrow="Live Status"
      title="Real-Time Drilling Parameters"
      description="Streaming at 1 Hz from the active well · demonstration data"
      action={
        <NavLink to="/live" className="text-[13px] font-semibold text-[var(--blue)] hover:underline">
          Open Live Telemetry →
        </NavLink>
      }
    />
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {telemetryChannels.map((c) => (
        <StatTile key={c.key} c={c} />
      ))}
    </div>
  </div>
);
