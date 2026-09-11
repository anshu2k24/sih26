import React from "react";
import { NavLink } from "react-router-dom";
import { Radio, Map, ShieldAlert, FolderOpen, BarChart3, Sparkles, ArrowRight, type LucideIcon } from "lucide-react";
import { capabilities } from "../../mock/content";

const icons: Record<string, LucideIcon> = { Radio, Map, ShieldAlert, FolderOpen, BarChart3, Sparkles };

/** hex -> rgba */
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

type Group = "blue" | "amber" | "teal";
const palette: Record<Group, { ac: string; bg: string; hov: string; ic: string }> = {
  blue:  { ac: "#2563EB", bg: "#eef4ff", hov: "#e2ecff", ic: "#dbe7ff" },
  amber: { ac: "#b9740f", bg: "#fff6e6", hov: "#ffeecd", ic: "#fbe6c4" },
  teal:  { ac: "#0f8b8d", bg: "#e9f7f5", hov: "#d8f0ec", ic: "#d1ece9" },
};
// blue: telemetry + documents · amber: geospatial + analytics · teal: incidents + RAG
const groupByKey: Record<string, Group> = {
  live: "blue", map: "amber", incidents: "teal", docs: "blue", analytics: "amber", rag: "teal",
};

const stats = [
  { value: "28", label: "States" },
  { value: "8", label: "Union Territories" },
  { value: "1", label: "Unified Platform" },
];

const CapCard: React.FC<{ cap: typeof capabilities[number] }> = ({ cap }) => {
  const g = palette[groupByKey[cap.key] ?? "blue"];
  const Icon = icons[cap.icon] ?? Radio;
  return (
    <NavLink
      to={cap.to}
      style={{ ["--cbg" as any]: g.bg, ["--chov" as any]: g.hov, ["--cac" as any]: g.ac, ["--cic" as any]: g.ic }}
      className={
        "group relative overflow-hidden rounded-lg border border-[#e7ebf1] p-5 min-h-[152px] flex flex-col " +
        "bg-[var(--cbg)] hover:bg-[var(--chov)] hover:border-[var(--cac)] " +
        "shadow-[0_1px_2px_rgba(11,42,74,0.05)] hover:shadow-[0_14px_34px_rgba(11,42,74,0.12)] " +
        "transition-all duration-300 hover:-translate-y-[3px]"
      }
    >
      {/* faint oversized motif */}
      <Icon
        aria-hidden
        className="absolute -right-3 -bottom-3 w-24 h-24 opacity-[0.06] group-hover:opacity-[0.13] transition-opacity duration-300"
        style={{ color: g.ac }}
      />
      <div className="relative z-10 flex flex-col h-full">
        <span
          className="w-10 h-10 grid place-items-center rounded-md"
          style={{ background: g.ic, color: g.ac, border: `1px solid ${rgba(g.ac, 0.22)}` }}
        >
          <Icon className="w-5 h-5" />
        </span>
        <h3 className="mt-3.5 text-[15px] font-bold text-[#0b2a4a] tracking-tight">{cap.title}</h3>
        <p className="mt-1 text-[12.5px] leading-snug text-[var(--text-muted)] line-clamp-2">{cap.desc}</p>
        <span className="mt-auto pt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: g.ac }}>
          Open <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
        </span>
      </div>
    </NavLink>
  );
};

export const Capabilities: React.FC = () => (
  <section className="relative overflow-hidden">
    {/* subtle depth glows */}
    <div aria-hidden className="pointer-events-none absolute -top-24 right-10 w-[520px] h-[520px] rounded-full blur-3xl"
      style={{ background: "radial-gradient(circle, rgba(37,99,235,0.06), transparent 70%)" }} />
    <div aria-hidden className="pointer-events-none absolute bottom-0 left-1/3 w-[420px] h-[420px] rounded-full blur-3xl"
      style={{ background: "radial-gradient(circle, rgba(217,138,22,0.05), transparent 70%)" }} />

    <div className="relative max-w-[1400px] mx-auto px-6 py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* LEFT — intro + map + stats */}
        <div className="lg:col-span-4">
          <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[#b9740f] mb-3">Capabilities</div>
          <h2 className="text-[26px] sm:text-[30px] font-extrabold text-[#0b2a4a] tracking-tight leading-[1.12]">
            What the platform brings together
          </h2>
          <p className="mt-3 text-[14px] text-[var(--text-muted)] leading-relaxed max-w-sm">
            Each capability has a dedicated workspace — the dashboard is your way in.
          </p>

          <img src="/indiamap.png" alt="Map of India — coverage across states and union territories"
            className="mt-6 w-full max-w-[300px] select-none" draggable={false}
            style={{ mixBlendMode: "multiply" }} />

          <div className="mt-6">
            <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] mb-3">
              Across States &amp; UTs
            </div>
            <div className="grid grid-cols-3 gap-4 max-w-sm">
              {stats.map((s) => (
                <div key={s.label}>
                  <div className="text-[24px] font-extrabold text-[#2563EB] tabular-nums leading-none">{s.value}</div>
                  <div className="mt-1 text-[11px] uppercase tracking-wide text-[var(--text-muted)] leading-tight">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT — 3 × 2 compact cards (vertically centred beside the map) */}
        <div className="lg:col-span-8 flex items-center">
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {capabilities.map((cap) => <CapCard key={cap.key} cap={cap} />)}
          </div>
        </div>
      </div>
    </div>
  </section>
);
