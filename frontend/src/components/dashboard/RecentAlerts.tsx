import React from "react";
import { NavLink } from "react-router-dom";
import { AlertTriangle, AlertOctagon, Info } from "lucide-react";
import { recentAlerts, type AlertSeverity } from "../../mock/alerts";
import { Card } from "../ui/primitives";

const meta: Record<AlertSeverity, { color: string; bg: string; Icon: React.FC<any>; label: string }> = {
  critical: { color: "#b91c1c", bg: "#fef2f2", Icon: AlertOctagon, label: "Critical" },
  warning:  { color: "#b45309", bg: "#fff7ed", Icon: AlertTriangle, label: "Warning" },
  info:     { color: "#1d4ed8", bg: "#eff4ff", Icon: Info, label: "Info" },
};

export const RecentAlerts: React.FC = () => (
  <Card className="p-5 h-full flex flex-col">
    <div className="flex items-center justify-between mb-3">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">Recent Alerts</div>
        <h3 className="text-[16px] font-bold text-[var(--text)] tracking-tight">Requires Attention</h3>
      </div>
      <NavLink to="/alerts" className="text-[12.5px] font-semibold text-[var(--blue)] hover:underline">View all</NavLink>
    </div>

    <div className="divide-y divide-[var(--border)] -mx-1">
      {recentAlerts.map((a) => {
        const m = meta[a.severity];
        return (
          <div key={a.id} className="flex items-start gap-3 px-1 py-3 group cursor-default">
            <span className="mt-0.5 w-7 h-7 grid place-items-center rounded shrink-0" style={{ background: m.bg }}>
              <m.Icon className="w-4 h-4" style={{ color: m.color }} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-semibold text-[var(--text)] truncate">{a.title}</span>
                <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0" style={{ color: m.color, background: m.bg }}>
                  {m.label}
                </span>
              </div>
              <div className="text-[12.5px] text-[var(--text-muted)] truncate">{a.detail}</div>
              <div className="text-[11px] text-[var(--text-faint)] mt-0.5">{a.well} · {a.ago}</div>
            </div>
          </div>
        );
      })}
    </div>
  </Card>
);
