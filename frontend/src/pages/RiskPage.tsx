import React from "react";
import { useActiveWell } from "../context/ActiveWellContext";
import { RiskCenter } from "../components/risk/RiskCenter";
import { Activity, Radio, Brain, ShieldAlert, Cpu } from "lucide-react";

export const RiskPage: React.FC = () => {
  const { mlState, selectedWell, latestSensor, currentMd } = useActiveWell();
  const isActive = mlState.status === "SUCCESS" && !mlState.is_blocked;
  const isAnomaly = isActive && mlState.risk_score === 1.0;

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--blue)] flex items-center gap-1.5 mb-1">
            <Brain className="w-3.5 h-3.5" /> Intelligence &amp; Anomaly Detection
          </div>
          <h1 className="text-[26px] font-bold text-[var(--text)] tracking-tight">
            Incidents &amp; ML Risk Center
          </h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Real-time machine learning anomaly classification, hazard prediction models &amp; causal risk fusion for {selectedWell || "active well"}.
          </p>
        </div>

        {/* Status pill */}
        <div
          className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold font-mono border whitespace-nowrap shadow-sm ${
            isAnomaly
              ? "bg-red-50 text-red-600 border-red-200"
              : isActive
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-amber-50 text-amber-700 border-amber-200"
          }`}
        >
          {isActive ? (
            <>
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              {isAnomaly ? "⚠ ANOMALY DETECTED" : "✓ MODEL LIVE & CLASSIFYING"}
            </>
          ) : (
            <>
              <Activity className="w-3.5 h-3.5 animate-pulse" />
              STREAM REPLAY — {selectedWell}
            </>
          )}
        </div>
      </div>

      {/* ── Main Risk Center Component ── */}
      <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm">
        <RiskCenter mlState={mlState} latestSensor={latestSensor} currentMd={currentMd} />
      </div>
    </div>
  );
};

export default RiskPage;
