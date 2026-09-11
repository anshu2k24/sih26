import React from "react";
import { NavLink } from "react-router-dom";
import { MapPin, Gauge, Crosshair, Ruler, CalendarDays, Building2 } from "lucide-react";
import { activeWell } from "../../mock/wells";
import { Card, StatusPill } from "../ui/primitives";

const Fact: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <div className="flex items-start gap-2.5">
    <div className="mt-0.5 text-[var(--text-faint)]">{icon}</div>
    <div>
      <div className="text-[11px] uppercase tracking-eyebrow text-[var(--text-faint)]">{label}</div>
      <div className="text-[14px] font-semibold text-[var(--text)] mt-0.5">{value}</div>
    </div>
  </div>
);

export const CurrentWell: React.FC = () => {
  const w = activeWell;
  const progress = Math.min(100, (w.currentDepthM / w.targetDepthM) * 100);

  return (
    <Card className="p-5 h-full flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">Current Well</div>
          <div className="flex items-center gap-3">
            <h3 className="text-[22px] font-bold text-[var(--text)] tracking-tight">{w.name}</h3>
            <StatusPill level="NORMAL" label={w.status} pulse />
          </div>
          <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)] mt-1">
            <MapPin className="w-3.5 h-3.5" /> {w.field} · {w.location}
          </div>
        </div>
        <NavLink to="/wells" className="text-[12.5px] font-semibold text-[var(--blue)] hover:underline shrink-0">
          Change well
        </NavLink>
      </div>

      {/* Depth progress */}
      <div className="mt-5">
        <div className="flex items-center justify-between text-[12px] mb-1.5">
          <span className="text-[var(--text-muted)]">Depth progress to target</span>
          <span className="font-semibold text-[var(--text)] tabular-nums">
            {w.currentDepthM.toFixed(0)} / {w.targetDepthM.toFixed(0)} m
          </span>
        </div>
        <div className="h-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${progress}%`, background: "var(--blue)" }} />
        </div>
        <div className="text-[11px] text-[var(--text-faint)] mt-1">{progress.toFixed(0)}% complete</div>
      </div>

      {/* Facts */}
      <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4">
        <Fact icon={<Gauge className="w-4 h-4" />} label="Measured Depth" value={`${w.currentDepthM.toFixed(1)} m`} />
        <Fact icon={<Crosshair className="w-4 h-4" />} label="True Vertical Depth" value={`${w.tvdM.toFixed(1)} m`} />
        <Fact icon={<Ruler className="w-4 h-4" />} label="Hole Size" value={w.holeSize} />
        <Fact icon={<CalendarDays className="w-4 h-4" />} label="Spud Date" value={w.spudDate} />
      </div>

      <div className="mt-auto pt-5 flex items-center gap-2.5 text-[13px] text-[var(--text-muted)] border-t border-[var(--border)] mt-5">
        <Building2 className="w-4 h-4 text-[var(--text-faint)]" />
        <span className="text-[var(--text-faint)]">Operator</span>
        <span className="font-medium text-[var(--text)]">{w.operator}</span>
      </div>
    </Card>
  );
};
