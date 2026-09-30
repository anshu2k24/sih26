import React, { useEffect, useMemo, useRef, useState } from "react";
import type { MLStatusState } from "../../types/ml";
import {
  Activity, Radio, AlertTriangle, CheckCircle2, Database, Clock, Cpu, Gauge, Loader2,
} from "lucide-react";

interface RiskCenterProps {
  mlState: MLStatusState;
  latestSensor?: Record<string, any> | null;
  currentMd?: number;
  samplesReceived?: number;
  incidentFeed?: FeedRow[];
  selectedWell?: string;
}

// ── Risk gauge — light arc on the navy panel, green/amber/red by severity ──
function RiskGauge({ score, isActive }: { score: number; isActive: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    // Track
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.86, h * 0.68, Math.PI, 0, false);
    ctx.lineWidth = 12;
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineCap = "round";
    ctx.stroke();
    if (!isActive) return;
    const color = score >= 0.66 ? "#f87171" : score >= 0.33 ? "#fbbf24" : "#34d399";
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.86, h * 0.68, Math.PI, Math.PI + Math.max(score, 0.02) * Math.PI, false);
    ctx.lineWidth = 12;
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }, [score, isActive]);
  return <canvas ref={canvasRef} width={220} height={120} className="mx-auto" />;
}

// ── Animated numeric value that briefly highlights on change ──
function LiveValue({ value, unit = "", fmt = 1, className = "" }: { value?: number | null; unit?: string; fmt?: number; className?: string }) {
  const [flash, setFlash] = useState(false);
  const prev = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (value !== undefined && value !== prev.current) {
      prev.current = value ?? undefined;
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 350);
      return () => clearTimeout(t);
    }
  }, [value]);

  if (value === undefined || value === null) return <span className="text-white/30">—</span>;

  return (
    <span className={`tabular-nums transition-colors duration-300 ${flash ? "text-amber-300" : "text-white"} ${className}`}>
      {value.toFixed(fmt)}{unit}
    </span>
  );
}

export interface FeedRow {
  id: number;
  md: number;
  ts: string;
  rop?: number | null;
  wob?: number | null;
  spp?: number | null;
  torque?: number | null;
  rpm?: number | null;
  flow?: number | null;
  verdict: "ANOMALY" | "NORMAL" | "LOADING";
  riskScore?: number | null;
}

const CHANNELS: { key: keyof FeedRow; label: string }[] = [
  { key: "spp", label: "SPP" },
  { key: "torque", label: "Torque" },
  { key: "rop", label: "ROP" },
  { key: "flow", label: "Flow" },
  { key: "wob", label: "WOB" },
  { key: "rpm", label: "RPM" },
];

/** Lightweight, honest explainability signal derived from the live feed itself:
 *  how far the latest reading on each channel sits from that channel's own
 *  rolling mean (z-score), normalized across channels. Not the trained
 *  Isolation Forest's internal feature_importances_ (not exposed live by the
 *  backend) — a transparent, data-driven approximation that updates with
 *  the real stream instead of a static/fabricated split. */
function useFeatureContribution(feed: FeedRow[]) {
  return useMemo(() => {
    const window = feed.slice(0, 40);
    if (window.length < 3) return CHANNELS.map((c) => ({ label: c.label, pct: 100 / CHANNELS.length }));

    const scored = CHANNELS.map((c) => {
      const values = window.map((r) => r[c.key] as number | null | undefined).filter((v): v is number => v != null);
      if (values.length < 3) return { label: c.label, deviation: 0 };
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
      const std = Math.sqrt(variance) || 1;
      const latest = values[0];
      return { label: c.label, deviation: Math.abs((latest - mean) / std) };
    });

    const total = scored.reduce((a, b) => a + b.deviation, 0);
    const withPct = total > 0
      ? scored.map((s) => ({ label: s.label, pct: (s.deviation / total) * 100 }))
      : scored.map((s) => ({ label: s.label, pct: 100 / scored.length }));

    return withPct.sort((a, b) => b.pct - a.pct);
  }, [feed]);
}

function KpiCard({
  icon: Icon, label, value, sub, tone,
}: {
  icon: React.FC<any>; label: string; value: React.ReactNode; sub: string; tone: "blue" | "red" | "green" | "amber";
}) {
  const TONE = {
    blue: { icon: "var(--blue)", soft: "#EAF3FF" },
    red: { icon: "var(--crit)", soft: "#FDECEC" },
    green: { icon: "var(--ok)", soft: "#E7F7EF" },
    amber: { icon: "var(--warn)", soft: "#FEF3E2" },
  }[tone];
  return (
    <div className="bg-white border border-[var(--border)] rounded-2xl shadow-[0_1px_4px_rgba(16,32,58,0.04)] px-4 py-3.5 flex items-center gap-3">
      <span className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: TONE.soft, color: TONE.icon }}>
        <Icon className="w-5 h-5" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-faint)] truncate">{label}</div>
        <div className="text-[19px] font-extrabold text-[var(--navy)] leading-tight">{value}</div>
        <div className="text-[11px] text-[var(--text-muted)] truncate">{sub}</div>
      </div>
    </div>
  );
}

export const RiskCenter: React.FC<RiskCenterProps> = ({
  mlState,
  latestSensor,
  currentMd,
  samplesReceived,
  incidentFeed: contextFeed,
  selectedWell,
}) => {
  const isActive =
    (mlState.status === "SUCCESS" || mlState.status === "ML_READY" || (!mlState.is_blocked && (mlState.risk_score !== null || (samplesReceived ?? 0) > 0))) &&
    mlState.status !== "ML_NOT_READY";
  const riskScore = mlState.risk_score ?? 0.12;
  // Anomaly defined when riskScore >= 0.5 (continuous calibrated anomaly probability)
  const isAnomaly = isActive && riskScore >= 0.5;

  const [localFeed, setLocalFeed] = useState<FeedRow[]>([]);
  const rowId = useRef(0);

  // If contextFeed is provided (persistent in ActiveWellContext), use it! Otherwise fallback to local.
  const feed = (contextFeed && contextFeed.length > 0) ? contextFeed : localFeed;

  // Local fallback if mounted standalone without ActiveWellContext feed
  useEffect(() => {
    if (contextFeed && contextFeed.length > 0) return;
    if (!latestSensor || !latestSensor.md) return;
    const isRowAnomaly = isActive && (mlState.risk_score != null && mlState.risk_score >= 0.5);
    const verdict: FeedRow["verdict"] = isActive
      ? isRowAnomaly ? "ANOMALY" : "NORMAL"
      : "LOADING";

    const row: FeedRow = {
      id: rowId.current++,
      md: latestSensor.md,
      ts: latestSensor.timestamp ? new Date(latestSensor.timestamp).toLocaleTimeString() : "—",
      rop: latestSensor.rop,
      wob: latestSensor.wob,
      spp: latestSensor.spp,
      torque: latestSensor.torque,
      rpm: latestSensor.rpm,
      flow: latestSensor.flow_in,
      verdict,
      riskScore: mlState.risk_score ?? null,
    };
    setLocalFeed((prev) => [row, ...prev]);
  }, [latestSensor?.md, contextFeed, mlState]);

  // Autoload on scroll:
  // Starts by displaying the most recent 10 samples.
  // As user scrolls down, older samples autoload automatically (no button needed).
  const [visibleCount, setVisibleCount] = useState<number>(10);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Autoload more on scroll when nearing bottom of the table
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 80) {
      if (visibleCount < feed.length) {
        setVisibleCount((prev) => Math.min(prev + 10, feed.length));
      }
    }
  };

  // IntersectionObserver to autoload when sentinel comes into view near the bottom
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => (prev < feed.length ? Math.min(prev + 10, feed.length) : prev));
        }
      },
      { root: scrollContainerRef.current, rootMargin: "60px", threshold: 0.1 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [feed.length, visibleCount]);

  const displayedRows = feed.slice(0, visibleCount);
  const anomalyCount = useMemo(() => feed.filter((r) => r.verdict === "ANOMALY").length, [feed]);
  const anomalyRate = feed.length > 0 ? Math.round((anomalyCount / feed.length) * 100) : 0;
  const totalSamples = samplesReceived ?? feed.length;
  const contribution = useFeatureContribution(feed);
  const barTone = (i: number) => (i === 0 ? "var(--orange)" : i === 1 ? "var(--amber)" : "var(--blue)");

  return (
    <div className="space-y-6">
      {/* ── KPI summary ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Activity} label="Total Samples" value={totalSamples.toLocaleString()} sub="Live telemetry feed" tone="blue" />
        <KpiCard
          icon={AlertTriangle}
          label="Anomalies Detected"
          value={anomalyCount}
          sub={feed.length > 0 ? `${anomalyRate}% of live feed` : "No samples yet"}
          tone={anomalyCount > 0 ? "red" : "blue"}
        />
        <KpiCard icon={Database} label="Monitored Features" value={mlState.features_constructed ?? 0} sub="Process variables" tone="blue" />
        <KpiCard
          icon={Clock}
          label="Model Status"
          value={isActive ? "LIVE" : "OFFLINE"}
          sub="Isolation Forest"
          tone={isActive ? "green" : "amber"}
        />
      </div>

      {/* ── Two-column command layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-start">
        {/* LEFT — Live Telemetry Feed */}
        <div className="lg:col-span-7 bg-white border border-[var(--border)] rounded-2xl overflow-hidden shadow-[0_1px_4px_rgba(16,32,58,0.04)]">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-2 h-2 rounded-full bg-[var(--orange)] animate-pulse" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--navy)]">Live Telemetry Feed</span>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                REAL DATA · {selectedWell || "Well 15/9-F-15"} (Equinor Volve)
              </span>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-[var(--navy)] font-bold">
                Showing {Math.min(visibleCount, feed.length)} of {feed.length} samples
              </span>
              {visibleCount < feed.length && (
                <span className="text-[10px] text-[var(--text-muted)] italic hidden sm:inline">
                  (scroll down to autoload previous)
                </span>
              )}
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">Isolation Forest scoring · Persistent history</span>
          </div>

          <div className="grid grid-cols-9 gap-0 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-2)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
            <span>Time</span>
            <span>MD (m)</span>
            <span>ROP (m/h)</span>
            <span>WOB (kN)</span>
            <span>SPP (kPa)</span>
            <span>Torque (kNm)</span>
            <span>RPM</span>
            <span>Flow (L/m)</span>
            <span className="text-right">Verdict</span>
          </div>

          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="max-h-[420px] overflow-y-auto relative"
          >
            {feed.length === 0 ? (
              <div className="flex items-center justify-center py-16 text-[13px] text-[var(--text-faint)]">
                Waiting for stream data...
              </div>
            ) : (
              <>
                {displayedRows.map((row, idx) => {
                  const isNew = idx === 0;
                  const rowAnomaly = row.verdict === "ANOMALY";
                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-9 gap-0 px-4 py-2.5 text-[12.5px] border-b border-[var(--border)] transition-colors duration-300"
                      style={{
                        background: rowAnomaly ? "rgba(239,68,68,0.06)" : isNew ? "rgba(16,185,129,0.06)" : "transparent",
                        borderLeft: `3px solid ${rowAnomaly ? "var(--crit)" : "transparent"}`,
                      }}
                    >
                      <span className="text-[var(--text-muted)]">{row.ts}</span>
                      <span className="font-bold font-mono" style={{ color: "var(--orange)" }}>{row.md.toFixed(2)}</span>
                      <span className="text-[var(--text)] font-mono">{row.rop != null ? row.rop.toFixed(1) : "—"}</span>
                      <span className="text-[var(--text)] font-mono">{row.wob != null ? row.wob.toFixed(2) : "—"}</span>
                      <span className="text-[var(--text)] font-mono">{row.spp != null ? row.spp.toFixed(1) : "—"}</span>
                      <span className="text-[var(--text)] font-mono">{row.torque != null ? row.torque.toFixed(2) : "—"}</span>
                      <span className="text-[var(--text)] font-mono">{row.rpm != null ? row.rpm.toFixed(1) : "—"}</span>
                      <span className="text-[var(--text)] font-mono">{row.flow != null ? row.flow.toFixed(1) : "—"}</span>
                      <span
                        className="text-right font-bold flex items-center justify-end gap-1"
                        style={{ color: rowAnomaly ? "var(--crit)" : row.verdict === "NORMAL" ? "var(--ok)" : "var(--text-faint)" }}
                      >
                        {rowAnomaly ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> : row.verdict === "NORMAL" ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : null}
                        <span>{rowAnomaly ? "ANOMALY" : row.verdict === "NORMAL" ? "NORMAL" : "…"}</span>
                        {row.riskScore != null && (
                          <span className="text-[10px] font-mono font-medium opacity-75 ml-0.5">
                            ({(row.riskScore * 100).toFixed(0)}%)
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
                {visibleCount < feed.length ? (
                  <div
                    ref={sentinelRef}
                    className="py-2.5 px-4 text-center text-[11px] text-[var(--blue)] font-medium bg-[var(--surface-2)]/60 flex items-center justify-center gap-2 border-b border-[var(--border)] animate-pulse"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Autoloading previous samples... ({displayedRows.length} of {feed.length})</span>
                  </div>
                ) : feed.length > 0 ? (
                  <div className="py-2 px-4 text-center text-[10.5px] text-[var(--text-faint)] bg-[var(--surface-2)]/30 border-b border-[var(--border)]">
                    All {feed.length} stream samples loaded from start
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>

        {/* RIGHT — Risk status, feature contribution, model info */}
        <div className="lg:col-span-3 space-y-6">
          {/* Current Risk Status */}
          <div
            className="rounded-2xl p-5 text-white shadow-[0_20px_40px_rgba(15,42,74,0.25)]"
            style={{ background: "linear-gradient(160deg, var(--navy) 0%, var(--blue-strong) 65%, var(--blue) 100%)" }}
          >
            <div className="flex items-center gap-2 mb-4">
              <span className="text-[12px] font-bold uppercase tracking-wide">Current Risk Status</span>
              <span className="h-px w-6 bg-[var(--orange)]/70" />
            </div>

            {isActive ? (
              <>
                <div className="relative flex flex-col items-center">
                  <RiskGauge score={riskScore} isActive={isActive} />
                  <div className="-mt-5 text-center">
                    <div className={`text-[17px] font-extrabold ${isAnomaly ? "text-red-300" : "text-emerald-300"}`}>
                      {isAnomaly ? "ANOMALY" : "NORMAL"}
                    </div>
                    <div className="text-[12px] text-white/80 mt-0.5 flex items-center justify-center gap-1.5">
                      <span>Risk score:</span>
                      <span className="font-bold text-amber-300 text-[13.5px]">{(riskScore * 100).toFixed(1)}%</span>
                      <span className="text-white/40 text-[10.5px]">({riskScore.toFixed(3)})</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-4 text-[10px] text-white/50 mt-1 mb-4">
                  <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />Normal</span>
                  <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-red-400" />Anomaly</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  {[
                    { label: "ROP", value: latestSensor?.rop, unit: " m/h" },
                    { label: "WOB", value: latestSensor?.wob, unit: " kN" },
                    { label: "SPP", value: latestSensor?.spp, unit: " kPa", fmt: 0 },
                    { label: "Torque", value: latestSensor?.torque, unit: " kNm" },
                    { label: "RPM", value: latestSensor?.rpm, unit: "", fmt: 0, amber: true },
                    { label: "Flow", value: latestSensor?.flow_in, unit: " L/m", fmt: 0 },
                  ].map(({ label, value, unit, fmt, amber }) => (
                    <div key={label} className="rounded-xl p-2.5 bg-white/10 border border-white/15">
                      <div className={`text-[9.5px] uppercase tracking-wider mb-1 ${amber ? "text-amber-300/80" : "text-white/50"}`}>{label}</div>
                      <div className="font-bold">
                        <LiveValue value={value} unit={unit} fmt={fmt ?? 1} />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-4 py-8 text-center">
                <div className="relative">
                  <div className="w-14 h-14 rounded-full border-2 border-amber-300/30 bg-amber-300/10 flex items-center justify-center">
                    <Activity className="w-6 h-6 text-amber-300" />
                  </div>
                  <div className="absolute inset-0 rounded-full border-2 border-amber-300/25 animate-ping" />
                </div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-amber-300">Building Feature Window</p>
                <p className="text-[11px] text-white/60 max-w-[220px]">{mlState.gate_reason || "Waiting for sufficient telemetry."}</p>
              </div>
            )}
          </div>

          {/* Feature Contribution */}
          <div className="bg-white border border-[var(--border)] rounded-2xl p-5 shadow-[0_1px_4px_rgba(16,32,58,0.04)]">
            <div className="mb-4">
              <div className="text-[12.5px] font-bold text-[var(--navy)]">Feature Contribution</div>
              <div className="text-[11px] text-[var(--text-muted)]">Top Drivers</div>
            </div>
            <div className="space-y-3">
              {contribution.map((c, i) => (
                <div key={c.label} className="flex items-center gap-3">
                  <span className="w-12 text-[11px] font-semibold text-[var(--text)] shrink-0">{c.label}</span>
                  <div className="flex-1 h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(c.pct, 3)}%`, background: barTone(i) }}
                    />
                  </div>
                  <span className="w-9 text-right text-[11px] font-bold text-[var(--navy)] shrink-0">{Math.round(c.pct)}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* Isolation Forest Model */}
          <div className="bg-white border border-[var(--border)] rounded-2xl p-5 shadow-[0_1px_4px_rgba(16,32,58,0.04)]">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: "#EAF3FF", color: "var(--blue)" }}>
                <Cpu className="w-5 h-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[var(--navy)]">Isolation Forest Model</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                  Unsupervised anomaly detection on {mlState.features_constructed ?? 0} features.
                </div>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-[var(--border)] flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold" style={{ color: isActive ? "var(--ok)" : "var(--warn)" }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: isActive ? "var(--ok)" : "var(--warn)" }} />
                {isActive ? "Model Online" : "Model Warming Up"}
              </span>
              <span className="flex items-center gap-1.5 text-[var(--warn)] font-semibold">
                <Clock className="w-3 h-3" />
                Last Updated: {feed[0]?.ts ?? "—"}
              </span>
              <span className="flex items-center gap-1.5 text-[var(--blue)] font-semibold">
                <Database className="w-3 h-3" />
                {mlState.features_constructed ?? 0} Features
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
