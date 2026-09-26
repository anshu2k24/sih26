import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  ArrowRight,
  Activity,
  Globe2,
  Layers,
  ShieldAlert,
  BellRing,
  FileSpreadsheet,
  Building2,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { useActiveWell } from "../../context/ActiveWellContext";

/**
 * "Oil Field Operations" — Government & Institutional PSU Portal Command Deck.
 * Clean, prestigious crossbreed between an authentic Government / Statutory Regulatory Portal
 * (MoPNG, DGH, ONGC) and the site's modern white-first design language.
 * No neon/cyber AI tropes. Spacious, highly legible 3-column grid with official service codes.
 */

interface Module {
  to: string;
  num: string;
  serviceCode: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  tone: string;
  softBg: string;
  badgeBg: string;
  tag: string;
  statusText: string;
}

const ServiceCard: React.FC<{ m: Module; isStreaming: boolean }> = ({ m, isStreaming }) => {
  const [hovered, setHovered] = useState(false);
  const IconComponent = m.icon;

  return (
    <NavLink
      to={m.to}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group relative flex flex-col justify-between rounded-xl bg-white border transition-all duration-200 overflow-hidden"
      style={{
        borderColor: hovered ? m.tone : "#e2e8f0",
        boxShadow: hovered
          ? `0 12px 28px -6px rgba(11, 42, 74, 0.10), 0 0 0 1px ${m.tone}`
          : "0 1px 3px rgba(11, 42, 74, 0.04), 0 2px 6px -1px rgba(11, 42, 74, 0.02)",
        transform: hovered ? "translateY(-2px)" : "translateY(0)",
      }}
    >
      {/* Top statutory color bar */}
      <div
        className="h-1 w-full transition-all duration-300"
        style={{
          background: m.tone,
        }}
      />

      <div className="p-6 flex-1 flex flex-col justify-between">
        <div>
          {/* Header Row: Numeral + Code + Icon + Arrow */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span
                className="px-2 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums transition-colors"
                style={{
                  background: hovered ? m.tone : "#f1f5f9",
                  color: hovered ? "#ffffff" : "#334155",
                }}
              >
                {m.num}
              </span>
              <span className="text-[11px] font-mono font-medium text-slate-400">
                {m.serviceCode}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className="w-10 h-10 rounded-lg flex items-center justify-center transition-transform duration-200 group-hover:scale-105"
                style={{
                  background: m.softBg,
                  color: m.tone,
                  border: `1px solid ${m.tone}25`,
                }}
              >
                <IconComponent className="w-5 h-5" />
              </span>
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200"
                style={{
                  background: hovered ? m.softBg : "#f8fafc",
                  color: hovered ? m.tone : "#94a3b8",
                  border: `1px solid ${hovered ? m.tone + "40" : "#e2e8f0"}`,
                }}
              >
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </div>
            </div>
          </div>

          {/* Departmental Classification Tag */}
          <div className="mb-2.5">
            <span
              className="inline-block text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded"
              style={{
                background: m.badgeBg,
                color: m.tone,
              }}
            >
              {m.tag}
            </span>
          </div>

          {/* Module Title */}
          <h3 className="text-[18px] font-bold text-[#0b2a4a] group-hover:text-blue-700 transition-colors leading-snug">
            {m.label}
          </h3>

          {/* Description */}
          <p className="text-[13px] text-[#475569] leading-relaxed mt-1.5">
            {m.desc}
          </p>
        </div>

        {/* Bottom Metadata & Live State */}
        <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between text-[12px]">
          <span className="flex items-center gap-2 font-medium text-slate-500">
            <span
              className={`w-2 h-2 rounded-full ${m.num === "01" && isStreaming ? "animate-pulse" : ""}`}
              style={{ background: m.tone }}
            />
            {m.num === "01" && isStreaming ? "Active Stream (Live)" : m.statusText}
          </span>
          <span
            className="font-semibold inline-flex items-center gap-1 transition-colors"
            style={{ color: m.tone }}
          >
            Access Module <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </span>
        </div>
      </div>
    </NavLink>
  );
};

export const QuickAccess: React.FC = () => {
  const { isStreaming } = useActiveWell();

  const modules: Module[] = [
    {
      to: "/live",
      num: "01",
      serviceCode: "SRV-LTV",
      label: "Live Telemetry",
      desc: "Real-time drilling parameters, equipment health and field signals.",
      icon: Activity,
      tone: "#2563eb",
      softBg: "#eff6ff",
      badgeBg: "#dbeafe",
      tag: "Statutory Sensor Stream",
      statusText: "Real-Time Telemetry",
    },
    {
      to: "/map",
      num: "02",
      serviceCode: "SRV-GIS",
      label: "Geospatial Map",
      desc: "Active & nearby wells",
      icon: Globe2,
      tone: "#16a34a",
      softBg: "#f0fdf4",
      badgeBg: "#dcfce7",
      tag: "Spatial GIS Infrastructure",
      statusText: "Volve 15/9 Basin",
    },
    {
      to: "/wells",
      num: "03",
      serviceCode: "SRV-DIR",
      label: "Wells Inventory",
      desc: "Browse, select & compare",
      icon: Layers,
      tone: "#0284c7",
      softBg: "#f0f9ff",
      badgeBg: "#e0f2fe",
      tag: "National Well Directory",
      statusText: "24 Monitored Wells",
    },
    {
      to: "/incidents",
      num: "04",
      serviceCode: "SRV-HAZ",
      label: "Incidents & Risk",
      desc: "Anomalies, hazards & predictions",
      icon: ShieldAlert,
      tone: "#d97706",
      softBg: "#fffbeb",
      badgeBg: "#fef3c7",
      tag: "Safety & Hazard Warning",
      statusText: "OISD-189 Hazard Protocol",
    },
    {
      to: "/alerts",
      num: "05",
      serviceCode: "SRV-ALT",
      label: "Alerts",
      desc: "History & severity",
      icon: BellRing,
      tone: "#dc2626",
      softBg: "#fef2f2",
      badgeBg: "#fee2e2",
      tag: "Operational Dispatch",
      statusText: "Real-time Dispatch",
    },
    {
      to: "/reports",
      num: "06",
      serviceCode: "SRV-DDR",
      label: "Reports & Handover",
      desc: "Shift handover & exports",
      icon: FileSpreadsheet,
      tone: "#4f46e5",
      softBg: "#eef2ff",
      badgeBg: "#e0e7ff",
      tag: "Regulatory DDR & Tour Push",
      statusText: "Statutory PDF / DDR",
    },
  ];

  return (
    <section className="relative w-full bg-[#f8fafc] border-t border-b border-[#e2e8f0] text-slate-800">
      {/* ── Official Indian National Tricolor Ribbon ── */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#FF9933] via-[#ffffff] to-[#138808]" />

      <div className="max-w-[1600px] mx-auto px-6 lg:px-10 py-12 sm:py-16">
        {/* ── Official Institutional Header ── */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 pb-6 border-b border-[#e2e8f0]">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#cbd5e1] text-[11px] font-semibold text-slate-700 shadow-sm mb-3">
              <Building2 className="w-3.5 h-3.5 text-[#b45309]" />
              <span>भारत सरकार | Government of India • Ministry of Petroleum &amp; Natural Gas</span>
            </div>

            <h2 className="text-[28px] sm:text-[34px] font-bold text-[#0b2a4a] tracking-tight leading-tight">
              Oil Field Operations
            </h2>

            <p className="mt-2 text-[14.5px] text-[#475569] max-w-2xl leading-relaxed">
              Integrated statutory monitoring portal providing real-time Volve field telemetry, geospatial wellbore intelligence, and automated safety compliance.
            </p>
          </div>

          {/* Right-hand Institutional Compliance Badge */}
          <div className="flex items-center gap-4 bg-white px-5 py-3.5 rounded-xl border border-[#e2e8f0] shadow-sm shrink-0">
            <div className="pr-4 border-r border-slate-200">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Services</div>
              <div className="text-[17px] font-extrabold text-[#0b2a4a] font-mono leading-tight">06 Active</div>
            </div>
            <div className="pr-4 border-r border-slate-200">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Target Field</div>
              <div className="text-[17px] font-extrabold text-blue-700 font-mono leading-tight">Volve 15/9</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Compliance</div>
              <div className="text-[17px] font-extrabold text-emerald-700 font-mono leading-tight flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                OISD-189
              </div>
            </div>
          </div>
        </div>

        {/* ── 6 Spacious Institutional Service Cards (3×2 Grid) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {modules.map((m) => (
            <ServiceCard key={m.to} m={m} isStreaming={isStreaming} />
          ))}
        </div>
      </div>
    </section>
  );
};
