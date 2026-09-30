import React from "react";
import { useActiveWell } from "../context/ActiveWellContext";
import { RiskCenter } from "../components/risk/RiskCenter";
import { Activity, Radio, AlertTriangle } from "lucide-react";

export const RiskPage: React.FC = () => {
  const { mlState, selectedWell, latestSensor, currentMd, samplesReceived, incidentFeed } = useActiveWell();
  const isActive =
    (mlState.status === "SUCCESS" || mlState.status === "ML_READY" || (!mlState.is_blocked && (mlState.risk_score !== null || (samplesReceived ?? 0) > 0))) &&
    mlState.status !== "ML_NOT_READY";
  const isAnomaly = isActive && (mlState.risk_score != null && mlState.risk_score >= 0.5);

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-7">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[30px] font-bold text-[var(--navy)] tracking-tight">
            Incident &amp; Risk Intelligence Center
          </h1>
        </div>

        {/* Status pill */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-[12px] font-bold border whitespace-nowrap shadow-sm ${
              isAnomaly
                ? "bg-red-50 text-red-600 border-red-200"
                : isActive
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-700 border-amber-200"
            }`}
          >
            {isActive ? (
              <>
                {isAnomaly ? <AlertTriangle className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5 animate-pulse" />}
                {isAnomaly ? "ANOMALY DETECTED" : "MODEL LIVE"}
              </>
            ) : (
              <>
                <Activity className="w-3.5 h-3.5 animate-pulse" />
                WARMING UP
              </>
            )}
          </div>
          <span className="text-[11px] text-[var(--text-faint)]">Live monitoring · Isolation Forest</span>
        </div>
      </div>

      {/* ── Main Risk Center Component ── */}
      <RiskCenter
        mlState={mlState}
        latestSensor={latestSensor}
        currentMd={currentMd}
        samplesReceived={samplesReceived}
        incidentFeed={incidentFeed}
        selectedWell={selectedWell}
      />
    </div>
  );
};

export default RiskPage;
