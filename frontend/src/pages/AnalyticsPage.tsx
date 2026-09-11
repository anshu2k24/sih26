import React from "react";
import { TelemetryGrid } from "../components/dashboard/TelemetryGrid";
import { DrillingTrends } from "../components/dashboard/DrillingTrends";

export const AnalyticsPage: React.FC = () => {
  return (
    <div className="max-w-[1400px] mx-auto px-6 py-10 space-y-12">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] mb-1">
          Operational Analytics
        </div>
        <h1 className="text-[26px] font-bold text-[var(--text)] tracking-tight">
          Drilling Parameters &amp; Trends
        </h1>
        <p className="text-[14px] text-[var(--text-muted)] mt-1">
          Real-time drilling parameters and recent operational trends for the active well · demonstration data
        </p>
      </div>

      <TelemetryGrid />
      <DrillingTrends />
    </div>
  );
};
