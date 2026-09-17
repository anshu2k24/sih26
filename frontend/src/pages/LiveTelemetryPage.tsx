import React, { useState } from "react";
import { Play, Pause, RotateCcw, Plus } from "lucide-react";
import { useActiveWell } from "../context/ActiveWellContext";
import { useDrillingSimulation, riskKey } from "../live3d/useDrillingSimulation";
import { DrillWellImage } from "../live3d/DrillWellImage";
import { LiveParametersPanel } from "../live3d/LiveParametersPanel";
import { RiskAlertPopover } from "../live3d/RiskAlertPopover";
import { HistoricalRiskPanel } from "../live3d/HistoricalRiskPanel";
import { OperationalTimeline } from "../components/live/OperationalTimeline";
import { TelemetryChart } from "../components/live/TelemetryChart";
import { metricByKey } from "../telemetry/mockTelemetryData";
import type { MetricKey } from "../telemetry/telemetryTypes";
import type { HistoricalRisk } from "../live3d/drillingModel";

/**
 * Live Telemetry — real-time 3D drilling visualization (hero) + live parameters,
 * with the parameter-vs-depth trend charts and the operational timeline below.
 * The drilling simulation (self-contained, backend-swappable) drives everything.
 */
export const LiveTelemetryPage: React.FC = () => {
  const sim = useDrillingSimulation();
  const { telemetry, depthRef, playing, speed, history, risks, activeRisk, addressedIds } = sim;
  const { selectedWell } = useActiveWell();
  // Historical offset-well panel opened by "Address" — holds its own copy of the
  // risk so it stays open even after the alert clears (addressing dismisses it).
  const [openHistoricalRisk, setOpenHistoricalRisk] = useState<HistoricalRisk | null>(null);

  const trend = (key: MetricKey) => history.map((h) => ({ md: h.currentDepth, value: h[key] as number, ts: h.ts }));
  const TREND_KEYS: MetricKey[] = ["rop", "wob", "rpm", "torque", "hookload", "spp", "flowRate", "mudDensity"];

  return (
    <div className="min-h-[calc(100vh-6rem)] bg-[var(--bg)]">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-4 space-y-4">

        {/* ── TOP: heading + well info + controls ── */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-headline text-[30px] sm:text-[34px] font-bold text-[var(--navy)] leading-none">Live Telemetry</h1>
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 oris-pulse" />
                {playing ? "Drilling in Progress" : "Drilling Paused"}
              </span>
            </div>
            <p className="text-[13.5px] text-[var(--text-muted)] mt-2">
              <span className="font-semibold text-[var(--navy)]">{selectedWell}</span> · Volve Field, North Sea · Mærsk Inspirer Rig
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button onClick={sim.toggle}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-[13px] font-bold text-white bg-[var(--navy)] hover:bg-[var(--blue)] transition-colors shadow-sm">
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {playing ? "Pause Drilling" : "Resume Drilling"}
            </button>
            <div className="inline-flex items-center rounded-md border border-[var(--border)] overflow-hidden bg-white">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-faint)] px-2.5">
                <Plus className="w-3 h-3" /> Speed
              </span>
              {[1, 10, 50].map((s) => (
                <button key={s} onClick={() => sim.setSpeed(s)}
                  className={"px-3 py-2.5 text-[12px] font-bold tabular-nums transition-colors " +
                    (speed === s ? "bg-[var(--navy)] text-white" : "text-[var(--text-muted)] hover:text-[var(--navy)]")}>
                  {s}x
                </button>
              ))}
            </div>
            <button onClick={sim.reset} title="Reset to surface"
              className="p-2.5 rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--navy)] hover:border-[var(--blue)] transition-colors">
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── HERO ROW: large 3D visualization + live parameters — same height, ~55/45 split ── */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* 3D well visualization (hero) — stretches to match the parameters panel's height */}
          <section className="xl:col-span-7 bg-white border border-[var(--border)] rounded-xl shadow-[0_1px_2px_rgba(16,32,58,0.04)] overflow-hidden min-h-[420px]">
            <div className="relative w-full h-full">
              <DrillWellImage
                depthRef={depthRef}
                speedRef={sim.speedRef}
                playing={playing}
                risks={risks}
                addressedIds={addressedIds}
              />
              {activeRisk && (
                <RiskAlertPopover
                  active={activeRisk}
                  onAddress={() => {
                    sim.addressRisk(riskKey(activeRisk.risk));
                    setOpenHistoricalRisk(activeRisk.risk); // open that risk's offset-well record — dynamic per wellId
                  }}
                  onIgnore={() => sim.ignoreRisk(riskKey(activeRisk.risk))}
                />
              )}
            </div>
          </section>

          {/* Live drilling parameters — establishes the row's height; the 3D panel stretches to match */}
          <div className="xl:col-span-5">
            <LiveParametersPanel telemetry={telemetry} history={history} playing={playing} />
          </div>
        </div>

        {/* ── Parameter trends vs measured depth ── */}
        <section>
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-headline text-[17px] font-bold text-[var(--navy)]">Parameter Trends</h2>
            <span className="text-[12px] text-[var(--text-muted)]">vs Measured Depth</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TREND_KEYS.map((key) => (
              <TelemetryChart key={key} def={metricByKey[key]} data={trend(key)} />
            ))}
          </div>
        </section>

        {/* ── Operational timeline (full-width strip, bottom) ── */}
        <OperationalTimeline wellId={selectedWell || "WELL-04"} currentMD={telemetry.currentDepth} />
      </div>

      {/* Historical offset-well intelligence — opened via "Address" on an approaching-risk alert */}
      {openHistoricalRisk && (
        <HistoricalRiskPanel risk={openHistoricalRisk} onClose={() => setOpenHistoricalRisk(null)} />
      )}
    </div>
  );
};
