import React, { useEffect, useMemo, useState } from "react";
import { StickyNote, AlertTriangle, ShieldCheck, FileText, Send } from "lucide-react";
import type { TimelineEvent, TimelineType } from "../../telemetry/telemetryTypes";
import { initialTimeline } from "../../telemetry/mockTelemetryData";
import { sev } from "./ui";

const TYPE_META: Record<TimelineType, { icon: React.FC<any>; color: string; bg: string }> = {
  NOTE:     { icon: StickyNote,   color: "#1d4ed8", bg: "#eff4ff" },
  ALERT:    { icon: AlertTriangle, color: "#b45309", bg: "#fff7ea" },
  AUDIT:    { icon: ShieldCheck,  color: "#475569", bg: "#f1f5f9" },
  DOCUMENT: { icon: FileText,     color: "#0e7490", bg: "#e7f7f5" },
};

const FILTERS: ("ALL" | TimelineType)[] = ["ALL", "NOTE", "ALERT", "AUDIT", "DOCUMENT"];

const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
};

const EventRow: React.FC<{ ev: TimelineEvent }> = ({ ev }) => {
  const m = TYPE_META[ev.type];
  const Icon = m.icon;
  const isAlert = ev.type === "ALERT" && ev.level;
  const color = isAlert ? sev[ev.level!].dot : m.color;
  const bg = isAlert ? sev[ev.level!].bg : m.bg;
  return (
    <div className="flex gap-3 px-1 py-3 border-b border-[var(--border)] last:border-b-0">
      <span className="w-8 h-8 grid place-items-center rounded-md shrink-0" style={{ background: bg, color }}>
        <Icon className="w-4 h-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color }}>
            {ev.type}{isAlert ? ` · ${ev.level}` : ""}
          </span>
        </div>
        <div className="text-[13px] font-semibold text-[var(--text)] mt-0.5 leading-snug">{ev.title}</div>
        <div className="text-[12px] text-[var(--text-muted)] leading-snug mt-0.5">{ev.description}</div>
        <div className="text-[11px] text-[var(--text-faint)] mt-1 flex items-center gap-2 flex-wrap">
          <span>{new Date(ev.timestamp).toLocaleTimeString("en-GB", { hour12: false })}</span>
          <span>·</span>
          <span>MD {ev.measuredDepth.toFixed(0)} m</span>
          <span>·</span>
          <span>{ev.source}</span>
          <span className="ml-auto text-[var(--text-faint)]">{timeAgo(ev.timestamp)}</span>
        </div>
      </div>
    </div>
  );
};

export const OperationalTimeline: React.FC<{ wellId: string; currentMD: number }> = ({ wellId, currentMD }) => {
  const [events, setEvents] = useState<TimelineEvent[]>(() => initialTimeline(wellId));
  const [filter, setFilter] = useState<"ALL" | TimelineType>("ALL");
  const [note, setNote] = useState("");

  useEffect(() => { setEvents(initialTimeline(wellId)); setFilter("ALL"); }, [wellId]);

  const visible = useMemo(
    () => (filter === "ALL" ? events : events.filter((e) => e.type === filter)),
    [events, filter]
  );

  const postNote = () => {
    const text = note.trim();
    if (!text) return;
    setEvents((prev) => [
      { id: `note-${Date.now()}`, type: "NOTE", title: "Shift note", description: text,
        timestamp: new Date().toISOString(), measuredDepth: currentMD, source: "A. Mookerjee" },
      ...prev,
    ]);
    setNote("");
  };

  return (
    <div className="bg-white border border-[var(--border)] rounded-lg shadow-[0_1px_2px_rgba(16,32,58,0.04)] flex flex-col">
      <div className="px-4 pt-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-bold text-[var(--navy)]">Operational Timeline</h3>
          <span className="text-[11px] text-[var(--text-faint)]">{events.length} events</span>
        </div>

        {/* Shift note input */}
        <div className="mt-3 flex items-center gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") postNote(); }}
            placeholder="Add an observation or shift note…"
            className="flex-1 px-3 py-2 rounded-md border border-[var(--border-strong)] text-[13px] text-[var(--text)] outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[rgba(29,78,216,0.15)] transition"
          />
          <button onClick={postNote}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-[12px] font-semibold text-white shrink-0"
            style={{ background: "var(--blue)" }}>
            <Send className="w-3.5 h-3.5" /> Post
          </button>
        </div>

        {/* Filters */}
        <div className="mt-3 flex items-center gap-1.5 flex-wrap">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={"px-2.5 py-1 rounded text-[11px] font-semibold transition-colors " +
                (filter === f ? "bg-[var(--navy)] text-white" : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]")}>
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 px-4 pb-2 overflow-y-auto" style={{ maxHeight: 560 }}>
        {visible.length ? visible.map((ev) => <EventRow key={ev.id} ev={ev} />) : (
          <div className="py-10 text-center text-[13px] text-[var(--text-faint)]">No {filter.toLowerCase()} events.</div>
        )}
      </div>
    </div>
  );
};
