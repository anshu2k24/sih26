import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  RotateCcw, AlertTriangle, ArrowUpRight, Anchor, RefreshCw, Zap, Gauge, Droplets, Target, type LucideIcon,
} from "lucide-react";
import type { HistoricalRisk, MetricKey, TelemetryData, WellInfo } from "../../telemetry/telemetryTypes";
import { metricByKey } from "../../telemetry/mockTelemetryData";

const H = 560;                 // viz height (px)
const SCALE_W = 52;            // depth-scale column width
const Y_TOP = 0.235 * H;       // y of 0 m — aligns with the ground line in the image
const Y_BOT = 0.885 * H;       // y of target depth — aligns with the drill bit
const RISK_LOOKAHEAD = 500;    // m
const TICKS = [0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000];
const CX = `calc((100% + ${SCALE_W}px) / 2)`;

const PARAM_ICON: Record<MetricKey, LucideIcon> = {
  rop: ArrowUpRight, wob: Anchor, rpm: RefreshCw, torque: Zap, hookload: Gauge, spp: Gauge, flowRate: Droplets, mudDensity: Droplets,
};
const PARAM_ORDER: MetricKey[] = ["rop", "wob", "rpm", "torque", "hookload", "spp", "flowRate", "mudDensity"];
const riskColor = (r: HistoricalRisk) => (r.severity === "critical" ? "#ef4444" : "#d6a84f");

export const DrillingVisualization: React.FC<{
  well: WellInfo;
  latest: TelemetryData;
  prev: TelemetryData;
  currentDepth: number;
  targetDepth: number;
  progress: number;
  playing: boolean;
  risks: HistoricalRisk[];
  onReset: () => void;
}> = ({ well, latest, prev, currentDepth, targetDepth, progress, playing, risks, onReset }) => {
  const navigate = useNavigate();
  const [acknowledged, setAcknowledged] = useState<Set<string>>(new Set());
  const [hovered, setHovered] = useState<string | null>(null);

  // smooth (rAF-interpolated) depth so the current-position marker glides down continuously
  const [displayDepth, setDisplayDepth] = useState(currentDepth);
  const targetRef = useRef(currentDepth);
  useEffect(() => { targetRef.current = currentDepth; }, [currentDepth]);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setDisplayDepth((d) => {
        const t = targetRef.current;
        if (Math.abs(t - d) < 0.15) return t;
        return d + (t - d) * 0.12;
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const y = (d: number) => Y_TOP + (Math.min(Math.max(d, 0), targetDepth) / targetDepth) * (Y_BOT - Y_TOP);
  const curY = y(displayDepth);
  const isApproaching = (r: HistoricalRisk) => r.depth > currentDepth && r.depth - currentDepth <= RISK_LOOKAHEAD;

  const activeRisk = risks.filter((r) => isApproaching(r) && !acknowledged.has(r.id)).sort((a, b) => a.depth - b.depth)[0];
  const hoveredRisk = risks.find((r) => r.id === hovered);

  const ignore = (id: string) => setAcknowledged((s) => new Set(s).add(id));
  const address = (r: HistoricalRisk) => navigate("/wells", { state: { historicalRisk: r, fromWell: well.id } });

  // hover-to-zoom toward the hovered risk depth (image + markers only)
  const zoomStyle: React.CSSProperties = hoveredRisk
    ? { transform: "scale(1.4)", transformOrigin: `center ${y(hoveredRisk.depth)}px`, transition: "transform 300ms ease" }
    : { transform: "scale(1)", transformOrigin: "center 50%", transition: "transform 300ms ease" };

  return (
    <div className="bg-white border border-[var(--border)] rounded-lg shadow-[0_1px_2px_rgba(16,32,58,0.04)] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
        <h3 className="text-[14px] font-bold text-[var(--navy)]">Live Drilling Visualization</h3>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: playing ? "#0f8b8d" : "#64748b" }}>
            <span className={"w-1.5 h-1.5 rounded-full " + (playing ? "oris-pulse" : "")} style={{ background: playing ? "#12b981" : "#94a3b8" }} />
            {playing ? "Drilling" : "Paused"}
          </span>
          <button onClick={onReset} title="Reset to surface"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border)] text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--navy)] hover:border-[var(--border-strong)] transition-colors">
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_248px]">
        {/* ── Well cross-section (image) ─────────────────────── */}
        <div className="relative border-b lg:border-b-0 lg:border-r border-[var(--border)] px-3 py-3">
          <div className="relative overflow-hidden rounded-md" style={{ height: H }}>
            {/* depth scale (static) */}
            <div className="absolute left-0 top-0 bottom-0 z-40" style={{ width: SCALE_W }}>
              <div className="absolute right-1 top-1 text-[9px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">Depth (m)</div>
              <div className="absolute right-0 w-px bg-[var(--border)]" style={{ top: y(0), height: y(targetDepth) - y(0) }} />
              {TICKS.map((d) => (
                <div key={d} className="absolute right-0 flex items-center gap-1 -translate-y-1/2" style={{ top: y(d) }}>
                  <span className="text-[10px] tabular-nums text-[var(--text-muted)]">{d.toLocaleString()}</span>
                  <span className="w-2 h-px bg-[var(--border-strong)]" />
                </div>
              ))}
            </div>

            {/* zoomable image + markers */}
            <div className="absolute inset-0" style={zoomStyle}>
              <div className="absolute top-0 bottom-0" style={{ left: SCALE_W, right: 0 }}>
                <img src="/3d%20well.png" alt="Well cross-section with drill string" draggable={false}
                  className="absolute left-1/2 -translate-x-1/2 top-0 h-full object-contain select-none pointer-events-none" />
              </div>

              {/* risk markers on the well */}
              {risks.map((r) => {
                const approaching = isApproaching(r) && !acknowledged.has(r.id);
                const c = riskColor(r);
                return (
                  <div key={r.id} className="absolute z-30" style={{ top: y(r.depth), left: CX }}>
                    <span
                      onMouseEnter={() => setHovered(r.id)} onMouseLeave={() => setHovered(null)}
                      className={"block w-3.5 h-3.5 rounded-full border-2 border-white cursor-pointer -translate-x-1/2 -translate-y-1/2 " + (approaching ? "oris-pulse" : "")}
                      style={{ background: c, boxShadow: `0 0 0 3px ${c}44` }}
                    />
                    <div className="absolute -translate-y-1/2 whitespace-nowrap" style={{ top: 0, left: 14 }}>
                      <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-white/85 backdrop-blur-[1px]" style={{ color: "var(--navy)" }}>
                        {r.problem} <span className="text-[9.5px] text-[var(--text-faint)]">({r.wellId})</span>
                      </span>
                    </div>
                    {hovered === r.id && (
                      <div className="absolute z-50 w-60 -translate-y-1/2 rounded-lg bg-white border shadow-[0_16px_40px_rgba(16,32,58,0.22)] p-3.5" style={{ top: 0, left: 26, borderColor: c + "66" }}>
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-bold text-[var(--navy)]">{r.wellId}</span>
                          <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: c }}>{r.severity}</span>
                        </div>
                        <Row k="Location" v={r.location} />
                        <Row k="Depth" v={`${r.depth.toLocaleString()} m`} />
                        <Row k="Problem" v={r.problem} />
                        <div className="mt-2 text-[11.5px] text-[var(--text-muted)] leading-snug">{r.description}</div>
                        <div className="mt-2 text-[11px]"><span className="text-[var(--text-faint)]">Historical confidence </span><span className="font-bold" style={{ color: c }}>{Math.round(r.confidence * 100)}%</span></div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* current drilling position — glides down the well */}
              <div className="absolute z-30" style={{ top: curY, left: SCALE_W, right: 0 }}>
                <div className="absolute left-0 right-0 h-px -translate-y-1/2" style={{ background: "rgba(29,78,216,0.55)" }} />
                <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `calc(50% + ${SCALE_W / 2}px)` }}>
                  <span className="block w-3.5 h-3.5 rounded-full bg-[var(--blue)] border-2 border-white oris-pulse" style={{ boxShadow: "0 0 0 3px rgba(29,78,216,0.25)" }} />
                </div>
                <div className="absolute -translate-y-1/2" style={{ left: `calc(50% + ${SCALE_W / 2}px - 12px)`, transform: "translate(-100%,-50%)" }}>
                  <div className="px-2 py-1 rounded-md bg-[var(--navy)] text-white text-[11px] font-bold tabular-nums shadow whitespace-nowrap">
                    {Math.round(currentDepth).toLocaleString()} m
                  </div>
                </div>
              </div>

              {/* target depth */}
              <div className="absolute z-20 flex items-center gap-1.5" style={{ top: y(targetDepth), left: `calc(${CX} + 14px)` }}>
                <Target className="w-3.5 h-3.5 text-white -translate-y-1/2" />
                <div className="-translate-y-1/2">
                  <div className="text-[9px] uppercase tracking-wider text-white/85 leading-none" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}>Target Depth</div>
                  <div className="text-[13px] font-bold text-white tabular-nums" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}>{targetDepth.toLocaleString()} m</div>
                </div>
              </div>
            </div>

            {/* predictive risk popover (outside zoom so it stays legible) */}
            {activeRisk && (
              <div className="absolute z-50 w-56 rounded-lg bg-white border-2 shadow-[0_16px_44px_rgba(16,32,58,0.25)] p-3.5" style={{ top: Math.max(8, y(activeRisk.depth) - 96), left: "calc(50% + 10px)", borderColor: riskColor(activeRisk) }}>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <AlertTriangle className="w-4 h-4" style={{ color: riskColor(activeRisk) }} />
                  <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: riskColor(activeRisk) }}>Upcoming Risk</span>
                </div>
                <div className="text-[14px] font-bold text-[var(--navy)]">{activeRisk.problem}</div>
                <div className="mt-1 text-[11.5px] text-[var(--text-muted)] leading-snug">
                  Historical Well <span className="font-semibold text-[var(--text)]">{activeRisk.wellId}</span> · {activeRisk.location}
                </div>
                <div className="text-[11.5px] text-[var(--text-muted)]">
                  Previous issue at ~{activeRisk.depth.toLocaleString()} m · {Math.round(activeRisk.depth - currentDepth)} m ahead · {Math.round(activeRisk.confidence * 100)}%
                </div>
                <div className="mt-2.5 flex gap-2">
                  <button onClick={() => address(activeRisk)} className="flex-1 px-2.5 py-1.5 rounded-md text-[12px] font-semibold text-white" style={{ background: "var(--blue)" }}>Address Risk</button>
                  <button onClick={() => ignore(activeRisk.id)} className="flex-1 px-2.5 py-1.5 rounded-md text-[12px] font-semibold text-[var(--text-muted)] border border-[var(--border-strong)] hover:bg-[var(--surface-2)]">Ignore</button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Live parameters + progress ─────────────────────── */}
        <div className="p-4">
          <div className="text-[13px] font-bold text-[var(--navy)] mb-3">Live Drilling Parameters</div>
          <div className="space-y-1.5">
            {PARAM_ORDER.map((k) => {
              const def = metricByKey[k];
              const Icon = PARAM_ICON[k];
              const val = latest[k] as number;
              const dPct = prev[k] ? ((val - (prev[k] as number)) / (prev[k] as number)) * 100 : 0;
              const flat = Math.abs(dPct) < 0.05;
              return (
                <div key={k} className="flex items-center gap-2.5 py-1">
                  <span className="w-6 h-6 grid place-items-center rounded bg-[var(--surface-2)] text-[var(--text-muted)] shrink-0"><Icon className="w-3.5 h-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-semibold text-[var(--navy)] leading-none">{def.label}</div>
                    <div className="text-[9.5px] text-[var(--text-faint)]">{def.unit}</div>
                  </div>
                  <div className="text-[14px] font-bold tabular-nums text-[var(--text)]">{val.toFixed(def.decimals)}</div>
                  <div className="w-11 text-right text-[10px] font-semibold tabular-nums" style={{ color: flat ? "var(--text-faint)" : dPct > 0 ? "#15803d" : "#b91c1c" }}>
                    {flat ? "— 0.0%" : `${dPct > 0 ? "↑" : "↓"} ${Math.abs(dPct).toFixed(1)}%`}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[12px] font-semibold text-[var(--navy)]">Drilling Progress</span>
              <span className="text-[12px] font-bold tabular-nums" style={{ color: "var(--blue)" }}>{Math.round(progress * 100)}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
              <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progress * 100}%`, background: "var(--blue)" }} />
            </div>
            <div className="mt-1.5 text-center text-[11px] text-[var(--text-muted)] tabular-nums">
              {Math.round(currentDepth).toLocaleString()} m / {targetDepth.toLocaleString()} m
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{ k: string; v: string }> = ({ k, v }) => (
  <div className="flex items-center justify-between mt-1.5 text-[11.5px]">
    <span className="text-[var(--text-faint)]">{k}</span>
    <span className="font-semibold text-[var(--text)]">{v}</span>
  </div>
);
