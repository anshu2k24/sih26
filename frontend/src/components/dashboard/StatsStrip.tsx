import React from "react";
import { Drill, MapPin, Activity, Clock, type LucideIcon } from "lucide-react";
import { stats } from "../../mock/content";

/**
 * Floating operational metrics panel shown just under the hero.
 * Values/labels come from mock/content `stats`; icon, accent and the small
 * status line are presentation-only config here.
 */
interface MetricStyle {
  Icon: LucideIcon;
  tone: string;      // accent
  tint: string;      // icon tile bg
  context: string;   // small status line
  dot?: string;      // optional status dot colour
}

const STYLES: MetricStyle[] = [
  { Icon: Drill,    tone: "#1d4ed8", tint: "#eef4ff", context: "Live assets under observation" },
  { Icon: MapPin,   tone: "#b8801f", tint: "#fff6e6", context: "All systems operational", dot: "#d6a84f" },
  { Icon: Activity, tone: "#0f8b8d", tint: "#e7f7f5", context: "Live data streaming", dot: "#12b981" },
  { Icon: Clock,    tone: "#1d4ed8", tint: "#eaf3fb", context: "Operational availability" },
];

const OperationalMetric: React.FC<{ value: string; label: string; s: MetricStyle }> = ({ value, label, s }) => (
  <div
    className={
      "group relative p-6 lg:px-8 transition-colors duration-200 " +
      // mobile 2-col separators
      "border-[var(--border)] [&:nth-child(2)]:border-l [&:nth-child(4)]:border-l [&:nth-child(n+3)]:border-t " +
      // desktop 4-col separators
      "lg:border-t-0 lg:border-l lg:[&:nth-child(4n+1)]:border-l-0 " +
      "hover:bg-[var(--surface-2)]"
    }
  >
    {/* accent underline on hover */}
    <span className="absolute left-6 lg:left-8 bottom-3 h-[2px] w-8 rounded opacity-0 group-hover:opacity-100 group-hover:w-12 transition-all duration-200" style={{ background: s.tone }} />

    <div className="flex items-start gap-3.5">
      <span
        className="w-10 h-10 grid place-items-center rounded-md border shrink-0 transition-transform duration-200 group-hover:scale-105"
        style={{ background: s.tint, borderColor: s.tone + "33", color: s.tone }}
      >
        <s.Icon className="w-5 h-5" strokeWidth={1.9} />
      </span>
      <div className="min-w-0">
        <div className="text-[28px] font-extrabold tabular-nums text-[var(--navy)] leading-none tracking-tight">{value}</div>
        <div className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">{label}</div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-[var(--text-faint)]">
          {s.dot && <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.dot }} />}
          {s.context}
        </div>
      </div>
    </div>
  </div>
);

export const StatsStrip: React.FC = () => (
  <section className="relative z-20 -mt-4">
    <div className="max-w-[1400px] mx-auto px-5 sm:px-6">
      <div className="rounded-xl bg-white border border-[var(--border)] shadow-[0_24px_60px_rgba(16,32,58,0.16)] overflow-hidden">
        {/* restrained amber → teal energy accent */}
        <div className="h-[3px] w-full" style={{ background: "linear-gradient(90deg, #d6a84f 0%, #0f8b8d 100%)" }} />
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {stats.map((m, i) => (
            <OperationalMetric key={m.label} value={m.value} label={m.label} s={STYLES[i] ?? STYLES[0]} />
          ))}
        </div>
      </div>
    </div>
  </section>
);
