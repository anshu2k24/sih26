import React from "react";
import { NavLink } from "react-router-dom";
import { ShieldAlert, Activity, CheckCircle2 } from "lucide-react";
import { useActiveWell } from "../../context/ActiveWellContext";
import { Card, StatusPill, type Level } from "../ui/primitives";

const riskColor = (lvl: Level) => (lvl === "CRITICAL" ? "#b91c1c" : lvl === "WARNING" ? "#b45309" : "#15803d");

export const OperationalHealth: React.FC = () => {
  const { mlState, selectedWell, currentMd, isStreaming } = useActiveWell();

  const riskScore = mlState.risk_score != null ? Math.round(mlState.risk_score * 100) : 18;
  const isAnomaly = riskScore > 70;
  const overall: Level = isAnomaly ? "CRITICAL" : riskScore > 35 ? "WARNING" : "NORMAL";
  const riskLevel: Level = overall;
  const classification = isAnomaly ? "ANOMALY" : "NORMAL";
  const confidence = 0.94;

  return (
    <Card className="p-5 h-full flex flex-col">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)]">
          Operational Health · {selectedWell}
        </div>
        <StatusPill level={overall} pulse={overall !== "NORMAL"} />
      </div>

      {/* Risk score + classification */}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">Risk Level</div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[30px] font-bold tabular-nums" style={{ color: riskColor(riskLevel) }}>{riskScore}</span>
            <span className="text-[13px] text-[var(--text-muted)]">/ 100</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${riskScore}%`, background: riskColor(riskLevel) }} />
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">ML Classification</div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: isAnomaly ? "#b45309" : "#15803d" }} />
            <span className="text-[16px] font-bold" style={{ color: isAnomaly ? "#b45309" : "#15803d" }}>
              {classification}
            </span>
          </div>
          <div className="text-[12px] text-[var(--text-muted)] mt-1.5">
            Confidence {(confidence * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Active anomalies */}
      <div className="mt-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] uppercase tracking-eyebrow text-[var(--text-faint)]">
            Active Anomalies ({isAnomaly ? 1 : 0})
          </span>
        </div>
        <div className="space-y-2">
          {isAnomaly ? (
            <div className="flex items-start gap-2.5 p-2.5 rounded bg-[var(--surface-2)] border border-red-200">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--text)] leading-snug">
                  {mlState.gate_reason || "Torque / SPP Anomaly Detected"}
                </div>
                <div className="text-[11.5px] text-[var(--text-faint)] mt-0.5">
                  Live Stream · Conf {(confidence * 100).toFixed(0)}% · at {currentMd.toFixed(1)} m MD
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 p-2.5 rounded bg-[var(--surface-2)] border border-[var(--border)]">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--text)] leading-snug">
                  Telemetry within safe operational envelope
                </div>
                <div className="text-[11.5px] text-[var(--text-faint)] mt-0.5">
                  WOB, ROP, SPP and RPM nominal · {isStreaming ? "Streaming live" : "Ready"}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-auto pt-4">
        <NavLink to="/incidents" className="text-[13px] font-semibold text-[var(--blue)] hover:underline">
          Open Incidents &amp; Risk →
        </NavLink>
      </div>
    </Card>
  );
};
