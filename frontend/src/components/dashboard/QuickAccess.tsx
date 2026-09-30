import React from "react";
import { NavLink } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Activity,
  Globe2,
  Layers,
  ShieldAlert,
  BellRing,
  FileSpreadsheet,
  Building2,
  ShieldCheck,
} from "lucide-react";
import { useActiveWell } from "../../context/ActiveWellContext";

interface Module {
  to: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  statusText: string;
}

const ServiceCard: React.FC<{ m: Module; isStreaming: boolean }> = ({ m, isStreaming }) => {
  const IconComponent = m.icon;
  const isLive = m.to === "/live";

  return (
    <NavLink
      to={m.to}
      className="group relative flex flex-col justify-between rounded-xl bg-white border border-slate-200/90 p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.08)] hover:border-slate-300 transition-all duration-200"
    >
      <div>
        {/* Header: Icon + Subtle Open Arrow */}
        <div className="flex items-center justify-between mb-4">
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
            <IconComponent className="w-5 h-5" />
          </div>
          <div className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 group-hover:text-blue-600 group-hover:bg-slate-50 transition-all">
            <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </div>

        {/* Title */}
        <h3 className="text-[17px] font-semibold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
          {m.label}
        </h3>

        {/* Description */}
        <p className="text-[13.5px] text-slate-500 leading-relaxed mt-2">
          {m.desc}
        </p>
      </div>

      {/* Footer: Status Indicator + Open */}
      <div className="mt-6 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="flex items-center gap-2 font-medium">
          <span
            className={`w-2 h-2 rounded-full ${
              isLive && isStreaming
                ? "bg-emerald-500 animate-pulse ring-2 ring-emerald-200"
                : isLive
                ? "bg-emerald-500"
                : "bg-slate-300"
            }`}
          />
          <span className="text-slate-600">
            {isLive && isStreaming ? "Active Stream (Live)" : m.statusText}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-slate-400 group-hover:text-blue-600 transition-colors">
          Open <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </NavLink>
  );
};

export const QuickAccess: React.FC = () => {
  const { isStreaming } = useActiveWell();

  const modules: Module[] = [
    {
      to: "/live",
      label: "Live Telemetry",
      desc: "Real-time drilling parameters, equipment health, and field signals.",
      icon: Activity,
      statusText: "Real-Time Telemetry",
    },
    {
      to: "/map",
      label: "Geospatial Map",
      desc: "Interactive spatial mapping for active and surrounding wellbores.",
      icon: Globe2,
      statusText: "Volve 15/9 Basin",
    },
    {
      to: "/wells",
      label: "Wells Inventory",
      desc: "Browse, filter, and compare monitored wells and geological parameters.",
      icon: Layers,
      statusText: "24 Monitored Wells",
    },
    {
      to: "/incidents",
      label: "Incidents & Risk",
      desc: "Safety anomaly detection, hazard protocols, and risk predictions.",
      icon: ShieldAlert,
      statusText: "OISD-189 Hazard Protocol",
    },
    {
      to: "/alerts",
      label: "Alerts",
      desc: "Real-time event dispatch, severity classifications, and audit logs.",
      icon: BellRing,
      statusText: "Real-time Dispatch",
    },
    {
      to: "/reports",
      label: "Reports & Handover",
      desc: "Shift handover summaries, automated exports, and statutory PDF generation.",
      icon: FileSpreadsheet,
      statusText: "Statutory PDF / DDR",
    },
  ];

  return (
    <section className="relative w-full bg-[#f8fafc] border-t border-b border-[#e2e8f0] text-slate-800">
      {/* ── Subtle Institutional Accent ── */}
      <div className="h-[2px] w-full bg-gradient-to-r from-[#FF9933] via-[#cbd5e1] to-[#138808]" />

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
          <div className="flex items-center gap-4 bg-white px-5 py-3 rounded-xl border border-[#e2e8f0] shadow-sm shrink-0">
            <div className="pr-4 border-r border-slate-200">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Services</div>
              <div className="text-[16px] font-semibold text-[#0b2a4a] font-mono leading-tight">06 Active</div>
            </div>
            <div className="pr-4 border-r border-slate-200">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Target Field</div>
              <div className="text-[16px] font-semibold text-blue-700 font-mono leading-tight">Volve 15/9</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Compliance</div>
              <div className="text-[16px] font-semibold text-emerald-700 font-mono leading-tight flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                OISD-189
              </div>
            </div>
          </div>
        </div>

        {/* ── 6 Clean Enterprise Service Cards (3×2 Grid) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {modules.map((m) => (
            <ServiceCard key={m.to} m={m} isStreaming={isStreaming} />
          ))}
        </div>
      </div>
    </section>
  );
};
