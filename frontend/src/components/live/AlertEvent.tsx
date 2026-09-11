import React from "react";
import { AlertOctagon } from "lucide-react";
import type { WellInfo } from "../../telemetry/telemetryTypes";
import { metricByKey } from "../../telemetry/mockTelemetryData";

/** Prominent (but restrained) critical banner shown only when the active well is CRITICAL. */
export const AlertEvent: React.FC<{ well: WellInfo; spp: number }> = ({ well, spp }) => {
  const def = metricByKey.spp;
  const changePct = ((spp - def.normal[1]) / def.normal[1]) * 100;
  return (
    <div className="rounded-lg border px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4"
      style={{ background: "#fef4f4", borderColor: "#f4b4b4" }}>
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <span className="w-10 h-10 grid place-items-center rounded-md shrink-0" style={{ background: "#fee2e2", color: "#b91c1c" }}>
          <AlertOctagon className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-bold text-[var(--navy)]">{well.id}</span>
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded" style={{ color: "#b91c1c", background: "#fee2e2", border: "1px solid #f4b4b4" }}>
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 oris-pulse" /> Critical
            </span>
          </div>
          <div className="text-[13.5px] font-semibold text-[var(--text)] mt-0.5">Standpipe pressure anomaly detected</div>
          <div className="text-[12px] text-[var(--text-muted)] truncate">SPP is outside the expected operating window — evaluate for pack-off.</div>
        </div>
      </div>
      <div className="flex items-center gap-6 shrink-0 pl-1">
        <Fig label="Pressure" value={`${spp.toFixed(0)} bar`} tone="#b91c1c" />
        <Fig label="Change" value={`↑ ${Math.max(changePct, 0).toFixed(1)}%`} tone="#b45309" />
        <Fig label="Risk Score" value="87 / 100" tone="#b91c1c" />
      </div>
    </div>
  );
};

const Fig: React.FC<{ label: string; value: string; tone: string }> = ({ label, value, tone }) => (
  <div className="text-center">
    <div className="text-[10px] uppercase tracking-wider text-[var(--text-faint)]">{label}</div>
    <div className="text-[15px] font-bold tabular-nums mt-0.5" style={{ color: tone }}>{value}</div>
  </div>
);
