import React from "react";
import { X, AlertTriangle, CheckCircle2, MapPin, Gauge } from "lucide-react";
import type { HistoricalRisk } from "./drillingModel";

/**
 * Historical Well / Offset Asset Intelligence panel — opened when an engineer
 * clicks "Address" on an Approaching Risk alert. Shows which offset well the
 * risk came from, what happened, what the previous engineer did about it, and
 * how it was resolved. Reuses the app's existing slide-over drawer shell
 * (backdrop + right panel) for visual consistency with the Well Detail Drawer.
 *
 * Data comes entirely from the `HistoricalRisk` record — `problem` /
 * `actionTaken` / `resolution` are mock fields for now (see drillingModel.ts);
 * a backend can populate the same fields from real offset-well DDR records
 * without any change here.
 */
export const HistoricalRiskPanel: React.FC<{
  risk: HistoricalRisk;
  onClose: () => void;
}> = ({ risk, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity" onClick={onClose} />

      {/* Slide-over panel */}
      <div className="relative w-full max-w-xl bg-white shadow-2xl border-l border-[var(--border)] h-full flex flex-col z-10 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--border)] bg-[var(--surface-2)] flex items-start justify-between">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-eyebrow text-[var(--blue)]">
              Historical Well Intelligence
            </div>
            <div className="flex items-center gap-2.5 mt-1">
              <h2 className="font-headline text-[28px] font-bold text-[var(--navy)] leading-none font-mono">{risk.wellId}</h2>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                HISTORICAL RECORD
              </span>
            </div>
            <p className="text-[13px] text-[var(--text-muted)] mt-1">
              {risk.wellName || `Offset Wellbore ${risk.wellId}`}
            </p>
          </div>
          <button onClick={onClose}
            className="w-8 h-8 grid place-items-center rounded-md text-[var(--text-faint)] hover:text-[var(--text)] hover:bg-slate-200 transition-colors"
            aria-label="Close panel">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Field / depth / year quick facts */}
          <div className="grid grid-cols-3 gap-3">
            <SpecBox icon={<MapPin className="w-3.5 h-3.5" />} label="Field / Basin" value={risk.field || "Krishna-Godavari Basin"} />
            <SpecBox icon={<Gauge className="w-3.5 h-3.5" />} label="Incident Depth" value={`${risk.depth.toLocaleString()} m`} mono />
            <SpecBox label="Year" value={risk.year ? String(risk.year) : "—"} />
          </div>

          {/* Problem detected — RED */}
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              <h3 className="text-[12.5px] font-bold uppercase tracking-wider text-red-700">Problem Detected</h3>
            </div>
            <div className="text-[15px] font-bold text-[var(--navy)] leading-tight">{risk.label}</div>
            <div className="text-[11.5px] text-red-700/80 font-semibold mt-0.5">Depth: {risk.depth.toLocaleString()} m</div>
            <p className="text-[13px] text-[var(--text)] mt-2 leading-relaxed">
              {risk.problem || `${risk.label} was encountered while drilling through this formation.`}
            </p>
          </div>

          {/* Previous engineer action — informational */}
          <div>
            <h3 className="text-[12.5px] font-bold uppercase tracking-wider text-[var(--navy)] mb-2">Previous Engineer Action</h3>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
              <p className="text-[13px] text-[var(--text)] leading-relaxed">
                {risk.actionTaken || "No recorded corrective action for this event."}
              </p>
            </div>
          </div>

          {/* Solution / resolution — GREEN */}
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <h3 className="text-[12.5px] font-bold uppercase tracking-wider text-emerald-700">Solution / Action Taken</h3>
            </div>
            <p className="text-[13px] text-emerald-900 leading-relaxed">
              {risk.resolution || risk.actionTaken || "Drilling resumed after parameters were adjusted."}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between text-[11px] text-[var(--text-faint)]">
          <span>Offset well record · {risk.field || "Krishna-Godavari Basin"}</span>
          <button onClick={onClose} className="font-semibold text-[var(--blue)] hover:underline cursor-pointer">
            Close Panel
          </button>
        </div>
      </div>
    </div>
  );
};

const SpecBox: React.FC<{ icon?: React.ReactNode; label: string; value: string; mono?: boolean }> = ({ icon, label, value, mono }) => (
  <div className="p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
    <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
      {icon}{label}
    </div>
    <div className={`text-[12.5px] font-semibold text-[var(--navy)] mt-0.5 truncate ${mono ? "font-mono" : ""}`}>{value}</div>
  </div>
);
