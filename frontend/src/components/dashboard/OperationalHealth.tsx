import React from "react";
import { NavLink } from "react-router-dom";
import { ShieldAlert, Activity } from "lucide-react";
import { operationalHealth as h } from "../../mock/health";
import { Card, StatusPill, type Level } from "../ui/primitives";

const riskColor = (lvl: Level) => (lvl === "CRITICAL" ? "#b91c1c" : lvl === "WARNING" ? "#b45309" : "#15803d");

export const OperationalHealth: React.FC = () => {
  return (
    <Card className="p-5 h-full flex flex-col">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)]">Operational Health</div>
        <StatusPill level={h.overall} pulse={h.overall !== "NORMAL"} />
      </div>

      {/* Risk score + classification */}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">Risk Level</div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[30px] font-bold tabular-nums" style={{ color: riskColor(h.riskLevel) }}>{h.riskScore}</span>
            <span className="text-[13px] text-[var(--text-muted)]">/ 100</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${h.riskScore}%`, background: riskColor(h.riskLevel) }} />
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">ML Classification</div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: h.classification === "ANOMALY" ? "#b45309" : "#15803d" }} />
            <span className="text-[16px] font-bold" style={{ color: h.classification === "ANOMALY" ? "#b45309" : "#15803d" }}>
              {h.classification}
            </span>
          </div>
          <div className="text-[12px] text-[var(--text-muted)] mt-1.5">
            Confidence {(h.classifierConfidence * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Active anomalies */}
      <div className="mt-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] uppercase tracking-eyebrow text-[var(--text-faint)]">
            Active Anomalies ({h.activeAnomalies.length})
          </span>
        </div>
        <div className="space-y-2">
          {h.activeAnomalies.map((a) => (
            <div key={a.id} className="flex items-start gap-2.5 p-2.5 rounded bg-[var(--surface-2)] border border-[var(--border)]">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "#b45309" }} />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--text)] leading-snug">{a.label}</div>
                <div className="text-[11.5px] text-[var(--text-faint)] mt-0.5">
                  {a.channel} · conf {(a.confidence * 100).toFixed(0)}% · since {a.since}
                </div>
              </div>
            </div>
          ))}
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
