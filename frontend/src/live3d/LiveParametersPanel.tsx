import React, { useEffect, useRef, useState } from "react";
import { TrendingUp, Weight, RefreshCw, Cog, ArrowDownToLine, Gauge, Droplet, FlaskConical } from "lucide-react";
import { Sparkline } from "../components/live/ui";
import type { DrillingTelemetry } from "./drillingModel";
import type { TelemetrySample } from "./useDrillingSimulation";

type MetricKey = "rop" | "wob" | "rpm" | "torque" | "hookload" | "spp" | "flowRate" | "mudDensity";

interface MetricDef {
  key: MetricKey; label: string; sub: string; unit: string; decimals: number;
  icon: React.ReactNode; tint: string; spark: string;
}

const IC = "w-4 h-4";
// Order matches the reference: ROP/WOB, RPM/Torque, Hookload/SPP, Flow Rate/Mud Density.
const METRICS: MetricDef[] = [
  { key: "rop",        label: "ROP",         sub: "Rate of Penetration", unit: "m/h",   decimals: 1, icon: <TrendingUp className={IC} />,     tint: "#1d4ed8", spark: "#1d4ed8" },
  { key: "wob",        label: "WOB",         sub: "Weight on Bit",       unit: "kgf",   decimals: 1, icon: <Weight className={IC} />,         tint: "#0e9f6e", spark: "#0e9f6e" },
  { key: "rpm",        label: "RPM",         sub: "Rotary Speed",        unit: "rpm",   decimals: 0, icon: <RefreshCw className={IC} />,      tint: "#d97706", spark: "#d97706" },
  { key: "torque",     label: "Torque",      sub: "Surface Torque",      unit: "kN·m",  decimals: 1, icon: <Cog className={IC} />,            tint: "#7c3aed", spark: "#7c3aed" },
  { key: "hookload",   label: "Hookload",    sub: "Total Hookload",      unit: "t",     decimals: 1, icon: <ArrowDownToLine className={IC} />, tint: "#0d9488", spark: "#0d9488" },
  { key: "spp",        label: "SPP",         sub: "Standpipe Pressure",  unit: "bar",   decimals: 0, icon: <Gauge className={IC} />,          tint: "#dc2626", spark: "#dc2626" },
  { key: "flowRate",   label: "Flow Rate",   sub: "Mud Flow Rate",       unit: "l/min", decimals: 0, icon: <Droplet className={IC} />,        tint: "#2563eb", spark: "#2563eb" },
  { key: "mudDensity", label: "Mud Density", sub: "Mud Density",         unit: "g/cm³", decimals: 2, icon: <FlaskConical className={IC} />,   tint: "#16a34a", spark: "#16a34a" },
];

const MetricCard: React.FC<{ def: MetricDef; value: number; delta: number; series: number[] }> = ({ def, value, delta, series }) => {
  const up = delta >= 0;
  return (
    <div className="rounded-xl border border-[rgba(6,59,115,0.08)] bg-white p-4 sm:p-5 flex flex-col justify-between shadow-[0_6px_18px_rgba(6,59,115,0.08)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-lg grid place-items-center shrink-0" style={{ background: def.tint + "16", color: def.tint }}>
            {def.icon}
          </span>
          <div className="min-w-0">
            <div className="text-[15px] font-bold text-[#0A3F73] leading-tight">{def.label}</div>
            <div className="text-[11px] text-[#5C7C9A] leading-tight truncate">{def.sub}</div>
          </div>
        </div>
        <span className={"text-[12px] font-bold tabular-nums shrink-0 " + (up ? "text-emerald-600" : "text-red-500")}>
          {up ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[30px] font-bold text-[#0A3F73] tabular-nums leading-none">{value.toFixed(def.decimals)}</span>
          <span className="text-[12px] text-[#5C7C9A]">{def.unit}</span>
        </div>
        <Sparkline data={series} color={def.spark} width={82} height={28} />
      </div>
    </div>
  );
};

export const LiveParametersPanel: React.FC<{
  telemetry: DrillingTelemetry;
  history: TelemetrySample[];
  playing?: boolean;
}> = ({ telemetry, history, playing = true }) => {
  // Deltas vs a snapshot refreshed every ~1.5s (keeps them from jittering at 10 Hz).
  const [prev, setPrev] = useState<DrillingTelemetry>(telemetry);
  const snapRef = useRef(telemetry);
  useEffect(() => { snapRef.current = telemetry; });
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setPrev(snapRef.current), 1500);
    return () => clearInterval(id);
  }, [playing]);
  const delta = (k: MetricKey) => {
    if (!playing) return 0;
    const p = prev[k]; const c = telemetry[k];
    return p ? ((c - p) / p) * 100 : 0;
  };
  const series = (k: MetricKey) => history.slice(-24).map((h) => h[k]);

  return (
    <div className="h-full flex flex-col p-1">
      <div className="flex items-center justify-between pb-4 shrink-0">
        <div className="flex items-center gap-2.5">
          <h2 className="font-headline text-[17px] sm:text-[19px] font-bold uppercase tracking-wide text-[#0A3F73]">Live Drilling Parameters</h2>
          <span className="h-[3px] w-7 rounded-full shrink-0" style={{ background: "#FF9D2E" }} />
        </div>
        <span className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${playing ? "text-emerald-600" : "text-amber-600"}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${playing ? "bg-emerald-500 oris-pulse" : "bg-amber-500"}`} />
          {playing ? "Live" : "Paused"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 flex-1">
        {METRICS.map((m) => (
          <MetricCard key={m.key} def={m} value={telemetry[m.key]} delta={delta(m.key)} series={series(m.key)} />
        ))}
      </div>
    </div>
  );
};
