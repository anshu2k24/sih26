import React from "react";
import { NavLink } from "react-router-dom";
import { MapPin, Gauge, Crosshair, Ruler, CalendarDays, Building2, ChevronDown } from "lucide-react";
import { Card, StatusPill } from "../ui/primitives";
import { useActiveWell } from "../../context/ActiveWellContext";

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
  const { selectedWell, setSelectedWell, wells, currentMd, tvd, isStreaming } = useActiveWell();
  const targetDepthM = 3500;
  const progress = Math.min(100, ((currentMd || 0) / targetDepthM) * 100);

  return (
    <Card className="p-5 h-full flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">
            Active Well Context
          </div>
          <div className="flex items-center gap-3">
            <div className="relative inline-flex items-center">
              <select
                value={selectedWell}
                onChange={(e) => setSelectedWell(e.target.value)}
                className="appearance-none pr-7 text-[22px] font-bold text-[var(--navy)] bg-transparent outline-none cursor-pointer"
              >
                {wells.map((w) => (
                  <option key={w.well_id} value={w.well_id}>
                    {w.well_id}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-[var(--blue)] absolute right-1 pointer-events-none" />
            </div>
            <StatusPill
              level={isStreaming ? "NORMAL" : "WARNING"}
              label={isStreaming ? "LIVE REPLAY" : "STANDBY"}
              pulse={isStreaming}
            />
          </div>
          <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)] mt-1">
            <MapPin className="w-3.5 h-3.5 text-[var(--blue)]" /> Volve Field · Block 15/9 (North Sea)
          </div>
        </div>
        <NavLink to="/map" className="text-[12.5px] font-semibold text-[var(--blue)] hover:underline shrink-0">
          View on map →
        </NavLink>
      </div>

      {/* Depth progress */}
      <div className="mt-5">
        <div className="flex items-center justify-between text-[12px] mb-1.5">
          <span className="text-[var(--text-muted)]">Replay progress to target depth</span>
          <span className="font-semibold text-[var(--text)] tabular-nums">
            {(currentMd || 0).toFixed(0)} / {targetDepthM} m
          </span>
        </div>
        <div className="h-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
          <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progress}%`, background: "var(--blue)" }} />
        </div>
        <div className="text-[11px] text-[var(--text-faint)] mt-1">{progress.toFixed(1)}% of Volve target depth</div>
      </div>

      {/* Facts */}
      <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4">
        <Fact icon={<Gauge className="w-4 h-4" />} label="Measured Depth (MD)" value={`${(currentMd || 0).toFixed(1)} m`} />
        <Fact icon={<Crosshair className="w-4 h-4" />} label="True Vertical Depth (TVD)" value={`${(tvd || (currentMd || 0) * 0.9).toFixed(1)} m`} />
        <Fact icon={<Ruler className="w-4 h-4" />} label="Hole Section" value='8 ½" Production' />
        <Fact icon={<CalendarDays className="w-4 h-4" />} label="Data Provenance" value="Equinor Volve 1Hz" />
      </div>

      <div className="mt-auto pt-5 flex items-center gap-2.5 text-[13px] text-[var(--text-muted)] border-t border-[var(--border)] mt-5">
        <Building2 className="w-4 h-4 text-[var(--text-faint)]" />
        <span className="text-[var(--text-faint)]">Operator</span>
        <span className="font-medium text-[var(--text)]">Equinor Energy ASA (Volve 15/9)</span>
      </div>
    </Card>
  );
};
