import React from "react";
import { NavLink } from "react-router-dom";
import { Radio, Map, Database, ShieldAlert, Bell, FileText, ArrowUpRight } from "lucide-react";
import { useActiveWell } from "../../context/ActiveWellContext";

/**
 * "Operational Sections" — a full-width dashboard section (no outer card).
 * ORIS control-room illustration on the left, six lightweight navigation
 * rows on the right. Sits directly on the page background like every other
 * dashboard section; only the surrounding card chrome changed here.
 */

type Tone = "blue" | "orange" | "indigo" | "red" | "amber" | "teal";
const TONE: Record<Tone, { icon: string; soft: string }> = {
  blue:   { icon: "var(--blue)", soft: "#EAF3FF" },
  orange: { icon: "var(--orange)", soft: "#FFF2E2" },
  indigo: { icon: "#6d28d9", soft: "#F1EBFC" },
  red:    { icon: "#dc2626", soft: "#FEECEC" },
  amber:  { icon: "#d97706", soft: "#FFF5DF" },
  teal:   { icon: "#0f8b8d", soft: "#E8F7F5" },
};

interface Module { to: string; label: string; desc: string; Icon: React.FC<any>; tone: Tone; meta?: string; dot?: string }

export const QuickAccess: React.FC = () => {
  const { isStreaming } = useActiveWell();

  const modules: Module[] = [
    { to: "/live", label: "Live Telemetry", desc: "Real-time channels & indicators", Icon: Radio, tone: "blue",
      meta: isStreaming ? "LIVE" : "STANDBY", dot: isStreaming ? "#10b981" : "#94a3b8" },
    { to: "/map", label: "Geospatial Map", desc: "Active & nearby wells", Icon: Map, tone: "orange" },
    { to: "/wells", label: "Wells Inventory", desc: "Browse, select & compare", Icon: Database, tone: "indigo" },
    { to: "/incidents", label: "Incidents & Risk", desc: "Anomalies, hazards & predictions", Icon: ShieldAlert, tone: "red" },
    { to: "/alerts", label: "Alerts", desc: "History & severity", Icon: Bell, tone: "amber" },
    { to: "/reports", label: "Reports & Handover", desc: "Shift handover & exports", Icon: FileText, tone: "teal" },
  ];

  return (
    <section className="w-full">
      <div className="max-w-[1600px] mx-auto px-6 py-14">
        {/* ── Header ── */}
        <div className="mb-9 sm:mb-10 max-w-2xl">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--orange)]">Operational Sections</span>
            <span className="h-px w-8 bg-[var(--orange)]/50" />
          </div>
          <h2 className="text-[26px] sm:text-[30px] font-bold text-[var(--navy)] tracking-tight leading-[1.2]">
            Operational Sections
          </h2>
          <p className="mt-3 text-[14px] text-[var(--text-muted)] leading-relaxed">
            Access real-time monitoring, spatial intelligence, asset management and operational analytics.
          </p>
        </div>

        {/* ── Body: image (left) + 2×3 navigation grid (right) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left — ORIS control-room illustration, no card wrapper */}
          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden min-h-[300px] lg:min-h-[440px]">
            <img
              src="/oris%20mock.png"
              alt="ORIS control room — offshore rig monitoring and geospatial telemetry"
              className="absolute inset-0 w-full h-full object-cover"
              draggable={false}
            />
          </div>

          {/* Right — six spacious navigation rows, 2-column grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 auto-rows-fr">
            {modules.map(({ to, label, desc, Icon, tone, meta, dot }) => {
              const t = TONE[tone];
              return (
                <NavLink
                  key={to}
                  to={to}
                  className="group relative flex items-start gap-4 rounded-2xl border border-[var(--border)] bg-white p-5 pr-12 transition-all duration-200 hover:-translate-y-[2px] hover:border-[var(--blue)]/30 shadow-[0_1px_4px_rgba(16,32,58,0.04)] hover:shadow-[0_10px_22px_rgba(16,32,58,0.08)]"
                >
                  <span
                    className="w-11 h-11 rounded-xl grid place-items-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{ background: t.soft, color: t.icon }}
                  >
                    <Icon className="w-5 h-5" strokeWidth={1.8} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-bold text-[var(--navy)] leading-tight">{label}</div>
                    <div className="text-[12px] text-[var(--text-muted)] mt-0.5 leading-snug">{desc}</div>
                    {meta && (
                      <div className="flex items-center gap-1.5 mt-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--text-faint)]">
                        {dot && <span className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />}
                        {meta}
                      </div>
                    )}
                  </div>

                  <span
                    className="absolute top-4 right-4 w-8 h-8 rounded-full border border-[var(--border-strong)] text-[var(--blue)] grid place-items-center transition-colors duration-200 group-hover:bg-[var(--blue)] group-hover:border-[var(--blue)] group-hover:text-white"
                  >
                    <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </NavLink>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
