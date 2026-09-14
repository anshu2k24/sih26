import React from "react";
import type { MetricDef } from "../../telemetry/telemetryTypes";
import { severityOf } from "../../telemetry/mockTelemetryData";
import { sev, Sparkline } from "./ui";

export const TelemetryMetricCard: React.FC<{
  def: MetricDef;
  value: number;
  prev: number;
  spark: number[];
}> = ({ def, value, prev, spark }) => {
  const level = severityOf(value, def);
  const s = sev[level];
  const deltaPct = prev ? ((value - prev) / prev) * 100 : 0;
  const up = deltaPct >= 0;

  return (
    <div className="group relative bg-white border border-[var(--border)] rounded-lg p-4 transition-all duration-200 hover:-translate-y-[2px] hover:shadow-[0_10px_26px_rgba(16,32,58,0.08)] hover:border-[var(--border-strong)]">
      {/* severity accent rail */}
      <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r" style={{ background: s.dot }} />

      <div className="flex items-start justify-between">
        <div>
          <div className="text-[13px] font-bold text-[var(--navy)] tracking-tight">{def.label}</div>
          <div className="text-[10.5px] text-[var(--text-faint)]">{def.fullLabel}</div>
        </div>
        <span className="w-1.5 h-1.5 rounded-full mt-1" style={{ background: s.dot }} title={s.label} />
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="flex items-baseline gap-1">
          <span className="text-[26px] font-bold tabular-nums text-[var(--text)] leading-none">
            {value.toFixed(def.decimals)}
          </span>
          <span className="text-[12px] text-[var(--text-muted)] font-medium">{def.unit}</span>
        </div>
        <Sparkline data={spark} />
      </div>

      <div className="mt-2.5 flex items-center justify-between">
        <span className="text-[11px] font-semibold tabular-nums" style={{ color: Math.abs(deltaPct) < 0.05 ? "var(--text-faint)" : up ? "#15803d" : "#1d4ed8" }}>
          {up ? "▲" : "▼"} {Math.abs(deltaPct).toFixed(1)}%
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: s.text }}>{level}</span>
      </div>
    </div>
  );
};
