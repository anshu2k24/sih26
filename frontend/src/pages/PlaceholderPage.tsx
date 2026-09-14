import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Construction, ArrowLeft, AlertTriangle } from "lucide-react";
import { Card } from "../components/ui/primitives";
import type { HistoricalRisk } from "../telemetry/telemetryTypes";

export const PlaceholderPage: React.FC<{ title: string; description?: string }> = ({ title, description }) => {
  const location = useLocation();
  const risk = (location.state as any)?.historicalRisk as HistoricalRisk | undefined;
  const fromWell = (location.state as any)?.fromWell as string | undefined;

  return (
    <div className="max-w-[1400px] mx-auto px-5 py-10">
      <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">Section</div>
      <h1 className="text-[26px] font-bold text-[var(--text)] tracking-tight">{title}</h1>

      {/* Incoming historical incident handed off from Live Telemetry → Address */}
      {risk && (
        <Card className="mt-5 p-5" style={{ borderColor: (risk.severity === "critical" ? "#f4b4b4" : "#fadfae") }}>
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 grid place-items-center rounded-md shrink-0"
              style={{ background: risk.severity === "critical" ? "#fee2e2" : "#fff7ea", color: risk.severity === "critical" ? "#b91c1c" : "#b45309" }}>
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)]">
                Historical incident · flagged while drilling {fromWell ?? ""}
              </div>
              <h2 className="text-[18px] font-bold text-[var(--navy)] mt-0.5">{risk.problem} — {risk.wellId}</h2>
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-xl">
                <Fact k="Previous Well" v={risk.wellId} />
                <Fact k="Location" v={risk.location} />
                <Fact k="Depth" v={`${risk.depth.toLocaleString()} m`} />
                <Fact k="Confidence" v={`${Math.round(risk.confidence * 100)}%`} />
              </div>
              <p className="mt-3 max-w-2xl text-[13.5px] text-[var(--text-muted)] leading-relaxed">{risk.description}</p>
              <p className="mt-2 text-[12px] text-[var(--text-faint)]">
                The full well record — formation context, historical telemetry, root cause and preventive measures — will be shown here once the backend well-intelligence data is connected.
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="mt-6 p-10 flex flex-col items-center text-center">
        <span className="w-14 h-14 grid place-items-center rounded-md bg-[var(--surface-2)] border border-[var(--border)] text-[var(--navy)]">
          <Construction className="w-7 h-7" />
        </span>
        <h2 className="mt-4 text-[18px] font-bold text-[var(--text)]">This workspace is coming in a later phase</h2>
        <p className="mt-2 max-w-md text-[14px] text-[var(--text-muted)]">
          {description ?? `The ${title} module is part of the planned build. The Dashboard command center is live — detailed functionality for this section will be implemented next.`}
        </p>
        <NavLink to="/dashboard" className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-[13px] font-semibold text-white" style={{ background: "var(--blue)" }}>
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </NavLink>
      </Card>
    </div>
  );
};

const Fact: React.FC<{ k: string; v: string }> = ({ k, v }) => (
  <div>
    <div className="text-[10px] uppercase tracking-wider text-[var(--text-faint)]">{k}</div>
    <div className="text-[13px] font-semibold text-[var(--navy)] mt-0.5">{v}</div>
  </div>
);
