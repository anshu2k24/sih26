import React from "react";
import { X } from "lucide-react";
import type { ApproachingRisk } from "./useDrillingSimulation";

/**
 * "Approaching Risk" popover shown over the visualization when the bit nears a
 * historical risk depth. Pulsing red bulb; Address / Ignore acknowledge actions.
 */
export const RiskAlertPopover: React.FC<{
  active: ApproachingRisk;
  onAddress: () => void;
  onIgnore: () => void;
}> = ({ active, onAddress, onIgnore }) => {
  const { risk, distance } = active;
  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 w-[280px] rounded-xl bg-white border border-red-200 shadow-[0_16px_40px_rgba(239,68,68,0.22)] overflow-hidden">
      <div className="h-1 bg-gradient-to-r from-red-500 to-orange-400" />
      <div className="p-3.5">
        <div className="flex items-start gap-2.5">
          {/* pulsing red warning bulb */}
          <span className="relative mt-0.5 shrink-0">
            <span className="absolute inset-0 rounded-full bg-red-500/40 oris-pulse" style={{ width: 26, height: 26 }} />
            <span className="relative grid place-items-center w-[26px] h-[26px] rounded-full bg-red-500 text-white text-[13px]">⚠</span>
          </span>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-bold text-red-600 leading-tight">Approaching Risk</div>
            <div className="text-[13px] font-semibold text-[var(--navy)] mt-0.5">Potential {risk.label}</div>
            <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5 leading-snug">
              Previously observed in {risk.wellId} at {risk.depth.toLocaleString()} m
              <span className="text-[var(--text-faint)]"> · {Math.max(0, Math.round(distance))} m ahead</span>
            </div>
          </div>
          <button onClick={onIgnore} className="text-[var(--text-faint)] hover:text-[var(--text)] shrink-0" aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button onClick={onAddress}
            className="flex-1 px-3 py-1.5 rounded-md text-[12.5px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer">
            Address
          </button>
          <button onClick={onIgnore}
            className="flex-1 px-3 py-1.5 rounded-md text-[12.5px] font-semibold text-[var(--text-muted)] bg-[var(--bg)] hover:bg-slate-200 border border-[var(--border)] transition-colors cursor-pointer">
            Ignore
          </button>
        </div>
      </div>
    </div>
  );
};
