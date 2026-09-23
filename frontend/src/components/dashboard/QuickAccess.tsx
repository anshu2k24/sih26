import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

/**
 * "Oil Field Operations" — full-bleed control-room hero section: brand row +
 * "SYSTEM ONLINE" status top, a centered eyebrow/headline mid-section, six
 * equal-width section tiles in a row (numbered, red accent underline that
 * lights up solid on hover), and a bottom info strip — cloned from the
 * reference composition.
 */

interface Module {
  to: string; num: string; label: string; desc: string;
}

// Module-level (not defined inside QuickAccess's render body) — an inline
// component definition would be a *new* component type on every re-render
// of QuickAccess (which happens often, driven by live telemetry context),
// forcibly remounting every tile and wiping its `hovered` state before a
// human could ever see the hover effect land.
const Tile: React.FC<{ m: Module }> = ({ m }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <NavLink
      to={m.to}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative overflow-hidden p-4 sm:p-5 flex flex-col justify-between min-h-[190px] sm:min-h-[220px] border-r border-white/10 last:border-r-0 transition-colors duration-300"
      style={{ background: hovered ? "rgba(255,255,255,0.06)" : "transparent" }}
    >
      {/* top row: numeral + arrow affordance */}
      <div className="relative flex items-start justify-between">
        <span className="text-[13px] font-bold text-white tabular-nums">{m.num}</span>
        <ArrowUpRight
          className="w-4 h-4 transition-all duration-300"
          style={{ color: "#FFFFFF", opacity: hovered ? 1 : 0.6, transform: hovered ? "translate(0,0)" : "translate(-2px,2px)" }}
        />
      </div>

      {/* bottom: title + subtitle */}
      <div className="relative mt-auto">
        <div className="text-[13px] sm:text-[14px] font-bold uppercase tracking-wide leading-tight text-white">
          {m.label}
        </div>
        <div className="text-[10.5px] mt-1 leading-snug text-white/50">
          {m.desc}
        </div>

        {/* accent underline — a short red segment by default, lights up the full bar on hover */}
        <div className="relative mt-3 h-[2px] w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className="absolute left-0 top-0 h-full rounded-full transition-all duration-300"
            style={{
              width: hovered ? "100%" : "22%",
              background: "#c0392b",
              boxShadow: hovered ? "0 0 10px rgba(192,57,43,0.8)" : "none",
            }}
          />
        </div>
      </div>
    </NavLink>
  );
};

export const QuickAccess: React.FC = () => {
  const modules: Module[] = [
    { to: "/live", num: "01", label: "Live Telemetry", desc: "Real-time drilling parameters, equipment health and field signals." },
    { to: "/map", num: "02", label: "Geospatial Map", desc: "Active & nearby wells" },
    { to: "/wells", num: "03", label: "Wells Inventory", desc: "Browse, select & compare" },
    { to: "/incidents", num: "04", label: "Incidents & Risk", desc: "Anomalies, hazards & predictions" },
    { to: "/alerts", num: "05", label: "Alerts", desc: "History & severity" },
    { to: "/reports", num: "06", label: "Reports & Handover", desc: "Shift handover & exports" },
  ];

  return (
    <section className="relative w-full overflow-hidden" style={{ minHeight: 640 }}>
      {/* Full-bleed control-room backdrop */}
      <img src="/bg.jpeg" alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
      <div className="absolute inset-0 bg-black/72" />

      <div className="relative flex flex-col" style={{ minHeight: 640 }}>
        {/* ── Centered headline ── */}
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
          <h2 className="font-headline text-white font-bold leading-[0.92] text-[44px] sm:text-[64px] lg:text-[76px] [text-shadow:0_2px_24px_rgba(0,0,0,0.5)]">
            Oil Field Operations
          </h2>
          <span className="mt-5 h-px w-10 bg-white/40" />
        </div>

        {/* ── Section tiles row ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-white/10" style={{ background: "rgba(0,0,0,0.35)" }}>
          {modules.map((m) => <Tile key={m.to} m={m} />)}
        </div>

        {/* ── Bottom info strip ── */}
        <div className="flex items-center justify-end px-6 sm:px-10 py-3.5 border-t border-white/10 text-[10.5px] font-medium uppercase tracking-wider text-white/45">
          <span>Scroll to Explore</span>
        </div>
      </div>
    </section>
  );
};
