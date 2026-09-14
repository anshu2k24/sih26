import React from "react";

/** Reusable surface card: white, hairline border, minimal radius, very subtle hover elevation. */
export const Card: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean; as?: "div" | "section" }
> = ({ interactive = false, className = "", children, as = "div", ...rest }) => {
  const Comp: any = as;
  return (
    <Comp
      className={
        "bg-white border border-[var(--border)] rounded-md " +
        (interactive
          ? "transition-all duration-200 hover:-translate-y-[2px] hover:shadow-[0_10px_28px_rgba(16,32,58,0.10)] hover:border-[var(--border-strong)] "
          : "shadow-[0_1px_2px_rgba(16,32,58,0.04)] ") +
        className
      }
      {...rest}
    >
      {children}
    </Comp>
  );
};

/** Small uppercase institutional eyebrow label. */
export const Eyebrow: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = "" }) => (
  <div className={"text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] " + className}>
    {children}
  </div>
);

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ eyebrow, title, description, action, className = "" }) => (
  <div className={"flex items-end justify-between gap-4 mb-4 " + className}>
    <div>
      {eyebrow && <Eyebrow className="mb-1.5">{eyebrow}</Eyebrow>}
      <h2 className="text-[18px] font-bold text-[var(--text)] tracking-tight leading-tight">{title}</h2>
      {description && <p className="text-[13px] text-[var(--text-muted)] mt-1">{description}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export type Level = "NORMAL" | "WARNING" | "CRITICAL";

const levelStyles: Record<string, { dot: string; text: string; bg: string; border: string }> = {
  NORMAL:   { dot: "#15803d", text: "#15803d", bg: "#ecfdf3", border: "#c6efd4" },
  WARNING:  { dot: "#b45309", text: "#b45309", bg: "#fff7ed", border: "#fde3c4" },
  CRITICAL: { dot: "#b91c1c", text: "#b91c1c", bg: "#fef2f2", border: "#fbcfcf" },
  INFO:     { dot: "#1d4ed8", text: "#1d4ed8", bg: "#eff4ff", border: "#cfe0ff" },
};

export const StatusPill: React.FC<{
  level: Level | "INFO";
  label?: string;
  pulse?: boolean;
  className?: string;
}> = ({ level, label, pulse = false, className = "" }) => {
  const s = levelStyles[level];
  return (
    <span
      className={"inline-flex items-center gap-2 px-2.5 py-1 rounded text-[11px] font-semibold tracking-wide " + className}
      style={{ color: s.text, background: s.bg, border: `1px solid ${s.border}` }}
    >
      <span
        className={"w-1.5 h-1.5 rounded-full " + (pulse ? "oris-pulse" : "")}
        style={{ background: s.dot }}
      />
      {label ?? level}
    </span>
  );
};
