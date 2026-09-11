import React, { useEffect, useState } from "react";
import { Play, Pause, ChevronDown, MapPin, Server, Layers, ArrowDownToLine, Activity } from "lucide-react";
import { useTelemetry } from "../telemetry/useTelemetry";
import { metricByKey } from "../telemetry/mockTelemetryData";
import type { MetricKey, HistoricalRisk } from "../telemetry/telemetryTypes";
import type { NearbyEvent } from "../types/events";
import { TelemetryChart, type ChartPoint } from "../components/live/TelemetryChart";
import { OperationalTimeline } from "../components/live/OperationalTimeline";
import { AlertEvent } from "../components/live/AlertEvent";
import { SeverityPill } from "../components/live/ui";
import { DrillingVisualization } from "../components/live/DrillingVisualization";
import { fetchOffsetEvents } from "../services/api";

const statusStyle = (s: string) =>
  s === "LIVE" ? { dot: "#22c55e", text: "#15803d", label: "Live", pulse: true }
  : s === "CONNECTING" ? { dot: "#d6a84f", text: "#b45309", label: "Connecting", pulse: true }
  : s === "PAUSED" ? { dot: "#94a3b8", text: "#64748b", label: "Paused", pulse: false }
  : { dot: "#ef4444", text: "#b91c1c", label: "Disconnected", pulse: false };

const Fact: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode }> = ({ icon, label, value }) => (
  <div className="flex items-center gap-2.5">
    <span className="text-[var(--text-faint)]">{icon}</span>
    <div>
      <div className="text-[10px] uppercase tracking-wider text-[var(--text-faint)]">{label}</div>
      <div className="text-[14px] font-semibold text-[var(--navy)] leading-tight">{value}</div>
    </div>
  </div>
);

export const LiveTelemetryPage: React.FC = () => {
  const {
    wellId,
    well,
    wells,
    latest,
    history,
    status,
    playing,
    speed,
    samples,
    targetDepth,
    progress,
    setWell,
    toggle,
    setSpeed,
    reset,
  } = useTelemetry();

  const ss = statusStyle(status);
  const [realRisks, setRealRisks] = useState<HistoricalRisk[]>([]);

  // Fetch authentic historical DDR offset events correlated to current depth
  useEffect(() => {
    if (!wellId) return;
    fetchOffsetEvents(wellId, latest.measuredDepth || 3000, 1500)
      .then((res) => {
        if (res && res.nearby_events && res.nearby_events.length > 0) {
          const mapped: HistoricalRisk[] = res.nearby_events.map((ev: NearbyEvent, idx: number) => {
            const isCrit =
              ev.event_type.toLowerCase().includes("kick") ||
              ev.event_type.toLowerCase().includes("loss") ||
              ev.event_type.toLowerCase().includes("stuck");
            return {
              id: `risk-${idx}-${ev.onset_md}`,
              wellId: ev.offset_wellbore,
              location: `Volve ${ev.offset_wellbore}`,
              depth: ev.onset_md,
              problem: ev.event_type,
              severity: isCrit ? "critical" : "watch",
              description: ev.primary_evidence || ev.event_type,
              confidence: ev.similarity_score || 0.95,
            };
          });
          setRealRisks(mapped);
        }
      })
      .catch(() => {});
  }, [wellId, Math.floor((latest.measuredDepth || 0) / 100)]);

  const chartData = (key: MetricKey): ChartPoint[] =>
    history.map((h) => ({ md: h.measuredDepth, value: h[key] as number, ts: h.timestamp }));
  const prev = history.length > 1 ? history[history.length - 2] : latest;

  return (
    <div className="min-h-[calc(100vh-6rem)] bg-[var(--bg)]">
      <div className="max-w-[1500px] mx-auto px-5 sm:px-6 py-7">

        {/* ── Header ─────────────────────────────────────────────── */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-headline text-[30px] sm:text-[34px] font-bold text-[var(--navy)] leading-none">Live Telemetry</h1>
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wider"
                style={{ color: ss.text, background: "#ffffff", border: "1px solid var(--border)" }}>
                <span className={"w-1.5 h-1.5 rounded-full " + (ss.pulse ? "oris-pulse" : "")} style={{ background: ss.dot }} />
                {ss.label}
              </span>
            </div>
            <p className="text-[13.5px] text-[var(--text-muted)] mt-1.5">
              {well.field} · {well.rig} — drilling from {latest.measuredDepth.toFixed(0)} m toward {targetDepth.toLocaleString()} m · {playing ? `${speed}× live replay` : "paused"} · {samples.toLocaleString()} samples received
            </p>
          </div>

          {/* Real Backend Simulation Controls */}
          <div className="flex items-center gap-3">
            <button onClick={toggle}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-[13px] font-semibold transition-colors cursor-pointer"
              style={playing
                ? { color: "#b45309", background: "#fff7ea", border: "1px solid #fadfae" }
                : { color: "#15803d", background: "#ecfdf3", border: "1px solid #c6efd4" }}>
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {playing ? "Pause Stream" : "Resume Stream"}
            </button>
            <div className="inline-flex items-center rounded-md border border-[var(--border)] overflow-hidden bg-white">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-faint)] px-2.5">Speed</span>
              {[1, 10, 50].map((s) => (
                <button key={s} onClick={() => setSpeed(s)}
                  className={"px-3 py-2 text-[12px] font-bold tabular-nums transition-colors cursor-pointer " +
                    (speed === s ? "bg-[var(--blue)] text-white" : "text-[var(--text-muted)] hover:text-[var(--navy)]")}>
                  {s}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ── Well context bar ───────────────────────────────────── */}
        <div className="mt-5 bg-white border border-[var(--border)] rounded-lg px-5 py-4 flex flex-col xl:flex-row xl:items-center gap-5 xl:gap-8 shadow-[0_1px_2px_rgba(16,32,58,0.04)]">
          {/* Active well selector */}
          <div className="relative shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-faint)] mb-1">Active Well</div>
            <div className="relative inline-flex items-center">
              <select value={wellId} onChange={(e) => setWell(e.target.value)}
                className="appearance-none pr-9 pl-3 py-2 rounded-md border border-[var(--border-strong)] bg-white text-[16px] font-bold text-[var(--navy)] outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[rgba(29,78,216,0.15)] cursor-pointer">
                {wells.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
              <ChevronDown className="w-4 h-4 text-[var(--blue)] absolute right-3 pointer-events-none" />
            </div>
          </div>

          <div className="hidden xl:block w-px self-stretch bg-[var(--border)]" />

          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 flex-1">
            <Fact icon={<MapPin className="w-4 h-4" />} label="Field" value={well.field} />
            <Fact icon={<Server className="w-4 h-4" />} label="Rig" value={well.rig} />
            <Fact icon={<ArrowDownToLine className="w-4 h-4" />} label="Current Depth" value={`${latest.measuredDepth.toFixed(1)} m`} />
            <Fact icon={<Layers className="w-4 h-4" />} label="Drilling Status" value={<span className="tracking-wide">{well.drillStatus}</span>} />
            <Fact icon={<Activity className="w-4 h-4" />} label="Well Health" value={<SeverityPill level={well.wellStatus} pulse={well.wellStatus !== "NORMAL"} />} />
          </div>
        </div>

        {/* ── Critical alert (only if critical) ──────────────────── */}
        {well.wellStatus === "CRITICAL" && (
          <div className="mt-5">
            <AlertEvent well={well} spp={latest.spp} />
          </div>
        )}

        {/* ── Workspace: charts + 3D drilling visualization ──────── */}
        <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Real parameter charts */}
          <div className="xl:col-span-6 space-y-4">
            <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)]">
              Parameter Trends vs Measured Depth (1Hz Volve Telemetry)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TelemetryChart def={metricByKey.rop} data={chartData("rop")} />
              <TelemetryChart def={metricByKey.wob} data={chartData("wob")} />
              <TelemetryChart def={metricByKey.rpm} data={chartData("rpm")} />
              <TelemetryChart def={metricByKey.torque} data={chartData("torque")} />
              <TelemetryChart def={metricByKey.hookload} data={chartData("hookload")} />
              <TelemetryChart def={metricByKey.spp} data={chartData("spp")} />
              <TelemetryChart def={metricByKey.flowRate} data={chartData("flowRate")} />
              <TelemetryChart def={metricByKey.mudDensity} data={chartData("mudDensity")} />
            </div>
          </div>

          {/* 3D drilling visualization with real depth & offset DDR risks */}
          <div className="xl:col-span-6">
            <DrillingVisualization
              well={well}
              latest={latest}
              prev={prev}
              currentDepth={latest.measuredDepth}
              targetDepth={targetDepth}
              progress={progress}
              playing={playing}
              risks={realRisks}
              onReset={reset}
            />
          </div>
        </div>

        {/* ── Operational timeline (full width, below) ───────────── */}
        <div className="mt-6">
          <OperationalTimeline wellId={wellId} currentMD={latest.measuredDepth} />
        </div>
      </div>
    </div>
  );
};
