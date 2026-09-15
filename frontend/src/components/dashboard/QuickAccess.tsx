import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import { Radio, Map, Database, ShieldAlert, Bell, FileText, ArrowUpRight } from "lucide-react";
import { useActiveWell } from "../../context/ActiveWellContext";

/**
 * "Operational Sections" — a bento-style grid of colour-coded navigation
 * tiles. Each tile is light by default with a huge translucent numeral in
 * the corner; on hover it flips to a dark, saturated version of its own
 * hue (icon/text/numeral all going light-on-dark) rather than just lifting
 * with a shadow. The "Live Telemetry" tile is the featured, taller anchor
 * on the left, matching the reference composition.
 */

interface Tone {
  bg: string; bgHover: string;
  icon: string; iconHover: string;
  numeral: string; numeralHover: string;
}

// Icons are always a dark neutral on the tinted background (matching the
// reference), not per-hue accent colours — only the background/numeral
// carry the tile's colour identity.
const ICON = "rgba(15,23,42,0.65)";
const TONES: Record<string, Tone> = {
  blue:   { bg: "#AFCFF7", bgHover: "#0B2A4A", icon: ICON, iconHover: "#FFFFFF", numeral: "rgba(15,23,42,0.20)", numeralHover: "rgba(255,255,255,0.14)" },
  teal:   { bg: "#A6E6D6", bgHover: "#0F5C56", icon: ICON, iconHover: "#FFFFFF", numeral: "rgba(15,23,42,0.20)", numeralHover: "rgba(255,255,255,0.14)" },
  purple: { bg: "#D3C3F5", bgHover: "#4C1D95", icon: ICON, iconHover: "#FFFFFF", numeral: "rgba(15,23,42,0.20)", numeralHover: "rgba(255,255,255,0.14)" },
  green:  { bg: "#B3E6BE", bgHover: "#14532D", icon: ICON, iconHover: "#FFFFFF", numeral: "rgba(15,23,42,0.20)", numeralHover: "rgba(255,255,255,0.14)" },
  orange: { bg: "#F7CD91", bgHover: "#92400E", icon: ICON, iconHover: "#FFFFFF", numeral: "rgba(15,23,42,0.20)", numeralHover: "rgba(255,255,255,0.14)" },
  pink:   { bg: "#F6BEDA", bgHover: "#831843", icon: ICON, iconHover: "#FFFFFF", numeral: "rgba(15,23,42,0.20)", numeralHover: "rgba(255,255,255,0.14)" },
};

interface Module {
  to: string; num: string; label: string; desc: string;
  Icon: React.FC<any>; tone: Tone; meta?: string; dot?: string; featured?: boolean;
}

// Module-level (not defined inside QuickAccess's render body) — an inline
// component definition would be a *new* component type on every re-render
// of QuickAccess (which happens often, driven by live telemetry context),
// forcibly remounting every tile and wiping its `hovered` state before a
// human could ever see the hover effect land.
const Tile: React.FC<{ m: Module; className?: string }> = ({ m, className = "" }) => {
  const [hovered, setHovered] = useState(false);
  const t = m.tone;
  return (
    <NavLink
      to={m.to}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={"relative overflow-hidden p-4 flex flex-col justify-between transition-colors duration-300 " + className}
      style={{ background: hovered ? t.bgHover : t.bg }}
    >
      {/* huge translucent numeral, top-right */}
      <span
        className="absolute -top-1 right-2 text-[44px] sm:text-[52px] font-extrabold leading-none select-none pointer-events-none transition-colors duration-300"
        style={{ color: hovered ? t.numeralHover : t.numeral }}
      >
        {m.num}
      </span>

      {/* top row: icon + arrow affordance */}
      <div className="relative flex items-start justify-between">
        <m.Icon className="w-5 h-5 transition-colors duration-300" style={{ color: hovered ? t.iconHover : t.icon }} strokeWidth={2} />
        <ArrowUpRight
          className="w-4 h-4 transition-all duration-300"
          style={{
            color: hovered ? t.iconHover : t.icon,
            opacity: hovered ? 1 : 0.7,
            transform: hovered ? "translate(0,0)" : "translate(-2px,2px)",
          }}
        />
      </div>

      {/* bottom: meta pill (Live Telemetry only) + title + subtitle */}
      <div className="relative mt-4">
        {m.meta && (
          <div
            className="inline-flex items-center gap-1.5 mb-2 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide transition-colors duration-300"
            style={{ background: "rgba(255,255,255,0.9)", color: hovered ? t.bgHover : "#0F172A" }}
          >
            {m.dot && <span className="w-1.5 h-1.5 rounded-full" style={{ background: m.dot }} />}
            {m.meta}
          </div>
        )}
        <div className="text-[17px] sm:text-[19px] font-black leading-tight transition-colors duration-300" style={{ color: hovered ? "#FFFFFF" : "#0A0E17" }}>
          {m.label}
        </div>
        <div className="text-[10.5px] mt-0.5 leading-snug transition-colors duration-300" style={{ color: hovered ? "rgba(255,255,255,0.7)" : "#374151" }}>
          {m.desc}
        </div>
      </div>
    </NavLink>
  );
};

export const QuickAccess: React.FC = () => {
  const { isStreaming } = useActiveWell();

  const modules: Module[] = [
    { to: "/live", num: "01", label: "Live Telemetry", desc: "Real-time channels & indicators", Icon: Radio, tone: TONES.blue,
      meta: isStreaming ? "LIVE" : "STANDBY", dot: isStreaming ? "#10b981" : "#94a3b8", featured: true },
    { to: "/map", num: "02", label: "Geospatial Map", desc: "Active & nearby wells", Icon: Map, tone: TONES.teal },
    { to: "/wells", num: "03", label: "Wells Inventory", desc: "Browse, select & compare", Icon: Database, tone: TONES.purple },
    { to: "/incidents", num: "04", label: "Incidents & Risk", desc: "Anomalies, hazards & predictions", Icon: ShieldAlert, tone: TONES.green },
    { to: "/alerts", num: "05", label: "Alerts", desc: "History & severity", Icon: Bell, tone: TONES.orange },
    { to: "/reports", num: "06", label: "Reports & Handover", desc: "Shift handover & exports", Icon: FileText, tone: TONES.pink },
  ];

  const featured = modules[0];
  const rest = modules.slice(1);

  return (
    <section className="w-full">
      <div className="max-w-[1600px] mx-auto px-6 py-14">
        {/* ── Header ── */}
        <div className="mb-9 sm:mb-10 max-w-2xl">
          <h2 className="text-[26px] sm:text-[30px] font-bold text-[var(--navy)] tracking-tight leading-[1.2]">
            Operational Sections
          </h2>
          <p className="mt-3 text-[14px] text-[var(--text-muted)] leading-relaxed">
            Access real-time monitoring, spatial intelligence, asset management and operational analytics.
          </p>
        </div>

        {/* ── Body: ORIS control-room image (left) + compact bento box (right) ── */}
        <div className="flex flex-col lg:flex-row items-stretch gap-6 lg:gap-8">
          {/* Left — ORIS control-room illustration */}
          <div className="lg:w-[40%] shrink-0 relative rounded-2xl overflow-hidden min-h-[280px] lg:min-h-0">
            <img
              src="/oris%20mock.png"
              alt="ORIS control room — offshore rig monitoring and geospatial telemetry"
              className="absolute inset-0 w-full h-full object-cover"
              draggable={false}
            />
          </div>

          {/* Right — compact bento box: tiles flush against each other with a thin
              divider line between every cell (a light gap, not a solid black filler
              — every cell stays colourful, no block of black eating into the palette). */}
          <div className="lg:w-[60%] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-2 gap-[3px] bg-[var(--bg)]" style={{ gridAutoRows: "1fr" }}>
              <Tile m={featured} className="row-span-2 min-h-[220px]" />
              {rest.slice(0, 2).map((m) => <Tile key={m.to} m={m} className="min-h-[130px]" />)}
              {rest.slice(2, 4).map((m) => <Tile key={m.to} m={m} className="min-h-[130px]" />)}
              <Tile m={rest[4]} className="col-span-2 min-h-[110px]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
