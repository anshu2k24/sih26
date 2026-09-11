import React from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceArea, ReferenceDot,
} from "recharts";
import type { MetricDef } from "../../telemetry/telemetryTypes";
import { severityOf } from "../../telemetry/mockTelemetryData";
import { sev } from "./ui";

export interface ChartPoint { md: number; value: number; ts: string }

const CustomTooltip: React.FC<any> = ({ active, payload, def }) => {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload as ChartPoint;
  return (
    <div className="rounded-md bg-white border border-[var(--border-strong)] shadow-[0_8px_24px_rgba(16,32,58,0.14)] px-3 py-2 text-[12px]">
      <div className="flex justify-between gap-6"><span className="text-[var(--text-faint)]">Measured Depth</span><span className="font-semibold text-[var(--navy)] tabular-nums">{p.md.toFixed(1)} m</span></div>
      <div className="flex justify-between gap-6"><span className="text-[var(--text-faint)]">{def.label}</span><span className="font-semibold tabular-nums" style={{ color: "#1d4ed8" }}>{p.value.toFixed(def.decimals)} {def.unit}</span></div>
      <div className="flex justify-between gap-6"><span className="text-[var(--text-faint)]">Time</span><span className="font-mono text-[var(--text-muted)]">{new Date(p.ts).toLocaleTimeString("en-GB", { hour12: false })}</span></div>
    </div>
  );
};

export const TelemetryChart: React.FC<{ def: MetricDef; data: ChartPoint[]; large?: boolean }> = ({ def, data, large }) => {
  const last = data.length ? data[data.length - 1] : null;
  const level = last ? severityOf(last.value, def) : "NORMAL";
  const s = sev[level];

  return (
    <div className="bg-white border border-[var(--border)] rounded-lg p-4 shadow-[0_1px_2px_rgba(16,32,58,0.04)]">
      <div className="flex items-start justify-between mb-2">
        <div>
          <div className="text-[13px] font-bold text-[var(--navy)] tracking-tight">MD vs {def.label}</div>
          <div className="text-[10.5px] text-[var(--text-faint)]">{def.fullLabel} · {def.unit}</div>
        </div>
        {last && (
          <div className="text-right">
            <div className="text-[18px] font-bold tabular-nums leading-none" style={{ color: s.text }}>
              {last.value.toFixed(def.decimals)}
            </div>
            <div className="text-[10px] text-[var(--text-faint)] mt-0.5">now</div>
          </div>
        )}
      </div>

      <div style={{ height: large ? 220 : 168 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 10, left: -12, bottom: 2 }}>
            {/* subtle normal-range band */}
            <ReferenceArea y1={def.normal[0]} y2={def.normal[1]} fill="#16a34a" fillOpacity={0.05} strokeOpacity={0} />
            <CartesianGrid stroke="#eef1f5" vertical={false} />
            <XAxis
              dataKey="md" type="number" domain={["dataMin", "dataMax"]}
              tick={{ fontSize: 10, fill: "#8a97a8" }} tickLine={false} axisLine={{ stroke: "#e3e8ef" }}
              tickFormatter={(v) => `${Math.round(v)}`} minTickGap={40}
            />
            <YAxis tick={{ fontSize: 10, fill: "#8a97a8" }} tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} />
            <Tooltip content={<CustomTooltip def={def} />} cursor={{ stroke: "#d6a84f", strokeDasharray: "4 3" }} />
            <Line type="monotone" dataKey="value" stroke="#1d4ed8" strokeWidth={2} dot={false} isAnimationActive={false} />
            {last && <ReferenceDot x={last.md} y={last.value} r={4} fill="#d6a84f" stroke="#ffffff" strokeWidth={1.5} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-faint)]">
        <span>Measured depth (m) →</span>
        <span className="inline-flex items-center gap-1"><span className="w-2 h-[2px] rounded" style={{ background: "#1d4ed8" }} /> trend<span className="w-1.5 h-1.5 rounded-full ml-2" style={{ background: "#d6a84f" }} /> current</span>
      </div>
    </div>
  );
};
