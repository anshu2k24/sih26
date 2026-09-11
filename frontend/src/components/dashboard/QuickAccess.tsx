import React from "react";
import { NavLink } from "react-router-dom";
import {
  Radio, Map, Database, ShieldAlert, FolderOpen, Bell, FileText, BarChart3, Sparkles, ArrowRight,
} from "lucide-react";
import { SectionHeader } from "../ui/primitives";

interface Entry { to: string; label: string; desc: string; Icon: React.FC<any>; }

const entries: Entry[] = [
  { to: "/live", label: "Live Telemetry", desc: "Real-time channels & indicators", Icon: Radio },
  { to: "/map", label: "Geospatial Map", desc: "Active & nearby wells", Icon: Map },
  { to: "/wells", label: "Wells Inventory", desc: "Browse, select & compare", Icon: Database },
  { to: "/incidents", label: "Incidents & Risk", desc: "Anomalies, hazards & predictions", Icon: ShieldAlert },
  { to: "/documents", label: "Documents", desc: "Reports, records & note OCR", Icon: FolderOpen },
  { to: "/alerts", label: "Alerts", desc: "History & severity", Icon: Bell },
  { to: "/reports", label: "Reports & Handover", desc: "Shift handover & exports", Icon: FileText },
  { to: "/analytics", label: "Analytics", desc: "Trends, KPIs & performance", Icon: BarChart3 },
  { to: "/rag", label: "RAG / AI Search", desc: "Ask across well knowledge", Icon: Sparkles },
];

export const QuickAccess: React.FC = () => (
  <div>
    <SectionHeader eyebrow="Command Center" title="Operational Sections" description="Jump into the detailed workspaces" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {entries.map(({ to, label, desc, Icon }) => (
        <NavLink
          key={to}
          to={to}
          className="group flex items-center gap-4 p-4 bg-white border border-[var(--border)] rounded-md transition-all duration-200 hover:-translate-y-[2px] hover:shadow-[0_10px_28px_rgba(16,32,58,0.10)] hover:border-[var(--border-strong)]"
        >
          <span className="w-11 h-11 grid place-items-center rounded-md bg-[var(--surface-2)] border border-[var(--border)] text-[var(--navy)] group-hover:text-[var(--blue)] transition-colors">
            <Icon className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-[var(--text)]">{label}</div>
            <div className="text-[12.5px] text-[var(--text-muted)] truncate">{desc}</div>
          </div>
          <ArrowRight className="w-4 h-4 text-[var(--text-faint)] group-hover:text-[var(--blue)] group-hover:translate-x-0.5 transition-all" />
        </NavLink>
      ))}
    </div>
  </div>
);
