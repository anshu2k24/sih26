import React, { useState, useEffect } from "react";
import { useActiveWell } from "../context/ActiveWellContext";
import { fetchAuditLogs } from "../services/api";
import type { AuditEvent } from "../types/api";
import {
  ShieldCheck,
  RefreshCw,
  Search,
  Download,
  Lock,
  ChevronDown,
  ChevronRight,
  Filter,
  CheckCircle2,
  FileSearch,
} from "lucide-react";

export const AuditPage: React.FC = () => {
  const { selectedWell } = useActiveWell();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  const loadAuditLogs = () => {
    setLoading(true);
    fetchAuditLogs(selectedWell, 100)
      .then((res) => {
        if (res && res.events) {
          setEvents(res.events);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    loadAuditLogs();
  }, [selectedWell]);

  const toggleExpand = (id: string) => {
    setExpandedAuditId((prev) => (prev === id ? null : id));
  };

  const exportCSV = () => {
    if (events.length === 0) return;
    const headers = ["Audit ID", "Timestamp", "Actor ID", "Actor Role", "Action", "Resource Type", "Resource ID", "Well ID"];
    const rows = events.map((e) => [
      e.audit_id,
      e.timestamp,
      e.actor_id,
      e.actor_role || "N/A",
      e.action,
      e.resource_type,
      e.resource_id,
      e.well_id || "N/A",
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.map((c) => `"${c}"`).join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `audit_trail_${selectedWell.replace(/\//g, "_")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredEvents = events.filter((evt) => {
    if (actionFilter !== "ALL" && !evt.action.includes(actionFilter)) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchAction = evt.action.toLowerCase().includes(q);
      const matchActor = evt.actor_id.toLowerCase().includes(q);
      const matchResource = (evt.resource_type + ":" + evt.resource_id).toLowerCase().includes(q);
      return matchAction || matchActor || matchResource;
    }
    return true;
  });

  const getActionBadgeStyle = (action: string) => {
    if (action.includes("ALERT")) return "bg-amber-50 text-amber-700 border-amber-200";
    if (action.includes("VERIF") || action.includes("DOCUMENT")) return "bg-blue-50 text-blue-700 border-blue-200";
    if (action.includes("REPORT")) return "bg-purple-50 text-purple-700 border-purple-200";
    if (action.includes("AUTH") || action.includes("USER")) return "bg-slate-100 text-slate-700 border-slate-200";
    return "bg-slate-50 text-slate-600 border-slate-200";
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-12">
      <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-[22px] font-bold text-[var(--navy)] tracking-tight">
                IMMUTABLE OPERATIONAL AUDIT LOGS
              </h1>
              <span className="text-[11px] px-2.5 py-1 rounded-md font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> APPEND-ONLY RLS ENFORCED
              </span>
            </div>
            <p className="text-[13px] text-[var(--text-muted)] mt-1">
              Cryptographically verified append-only audit trail for well operational compliance.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={exportCSV}
              disabled={events.length === 0}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--blue)] hover:bg-[#165bc6] text-white font-semibold text-[13px] shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>

            <button
              onClick={loadAuditLogs}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)] font-semibold text-[13px] shadow-sm transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col lg:flex-row items-center gap-4">
          {/* Search Field */}
          <div className="flex-1 w-full flex items-center gap-2.5 px-4 py-2.5 bg-white border border-[var(--border)] rounded-xl shadow-sm focus-within:border-[var(--blue)] transition-all">
            <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search action, actor ID, or resource..."
              className="bg-transparent border-none text-[var(--text)] text-[13px] w-full focus:outline-none placeholder:text-[var(--text-faint)]"
            />
          </div>

          {/* Filter Controls */}
          <div className="flex items-center gap-2 px-3 py-2 bg-white border border-[var(--border)] rounded-xl shadow-sm w-full lg:w-auto overflow-x-auto">
            <div className="flex items-center gap-1.5 px-2">
              <Filter className="w-4 h-4 text-[var(--blue)]" />
              <span className="text-[12px] text-[var(--text-muted)] font-semibold uppercase tracking-wider">Filter:</span>
            </div>
            {(["ALL", "ALERT", "DOCUMENT", "REPORT", "USER"] as const).map((category) => {
              const isActive = actionFilter === category;
              return (
                <button
                  key={category}
                  onClick={() => setActionFilter(category)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-[var(--blue)] text-white shadow-sm"
                      : "bg-white border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        {/* Audit Log Table Container */}
        <div className="bg-white border border-[var(--border)] rounded-xl shadow-sm overflow-hidden flex flex-col">
          {/* Header Row */}
          <div className="px-6 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--surface-2)]">
            <span className="text-[14px] font-bold text-[var(--navy)]">
              Audit Records <span className="text-[var(--blue)]">({filteredEvents.length} shown)</span>
            </span>
            <span className="text-[11px] px-2.5 py-1 rounded-md font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> DB RLS Policy: UPDATE &amp; DELETE Blocked
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1000px]">
              <thead>
                <tr className="border-b border-[var(--border)] bg-slate-50/80">
                  <th className="p-3.5 w-10"></th>
                  <th className="p-3.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider font-mono">AUDIT ID</th>
                  <th className="p-3.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider font-mono">TIMESTAMP</th>
                  <th className="p-3.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider font-mono">ACTOR</th>
                  <th className="p-3.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider font-mono">ROLE</th>
                  <th className="p-3.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider font-mono">ACTION</th>
                  <th className="p-3.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider font-mono">RESOURCE</th>
                  <th className="p-3.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider font-mono">WELL ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-[12.5px]">
                {filteredEvents.length === 0 && !loading && (
                  <tr>
                    <td colSpan={8} className="p-12 text-center">
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center border border-slate-200">
                          <FileSearch className="w-6 h-6 text-slate-400" />
                        </div>
                        <div>
                          <div className="text-[15px] font-semibold text-[var(--text)]">No operational audit events found</div>
                          <div className="text-[13px] text-[var(--text-muted)]">No events match the current filters.</div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                {filteredEvents.map((evt) => {
                  const isExpanded = expandedAuditId === evt.audit_id;
                  return (
                    <React.Fragment key={evt.audit_id}>
                      <tr
                        onClick={() => toggleExpand(evt.audit_id)}
                        className="hover:bg-[var(--surface-2)] cursor-pointer transition-colors"
                      >
                        <td className="p-3.5">
                          <div className="w-6 h-6 rounded flex items-center justify-center border border-[var(--border)] bg-white">
                            {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-[var(--blue)]" /> : <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />}
                          </div>
                        </td>
                        <td className="p-3.5 font-mono font-semibold text-[var(--blue)]">{evt.audit_id}</td>
                        <td className="p-3.5 text-[var(--text-muted)] font-mono">{new Date(evt.timestamp).toLocaleString()}</td>
                        <td className="p-3.5 text-[var(--text)] font-semibold">{evt.actor_id}</td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[10px] uppercase font-mono">
                            {evt.actor_role || "SYSTEM"}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border font-mono ${getActionBadgeStyle(evt.action)}`}>
                            {evt.action}
                          </span>
                        </td>
                        <td className="p-3.5 text-[var(--text-muted)] font-mono">{evt.resource_type}:{evt.resource_id}</td>
                        <td className="p-3.5 text-[var(--navy)] font-semibold">{evt.well_id || "N/A"}</td>
                      </tr>

                      {/* State Diff & Payload Inspector */}
                      {isExpanded && (
                        <tr className="bg-slate-50 border-b border-[var(--border)]">
                          <td colSpan={8} className="p-5">
                            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2 mb-3">
                              <span className="text-[12px] font-bold text-[var(--navy)] uppercase tracking-wider flex items-center gap-2 font-mono">
                                <FileSearch className="w-4 h-4 text-[var(--blue)]" />
                                Payload &amp; State Diff Inspector <span className="text-[var(--text-muted)]">({evt.audit_id})</span>
                              </span>
                              <span className="text-[11px] text-[var(--text-muted)] font-mono">Organization: {evt.organization_id}</span>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 font-mono">
                              <div className="p-3.5 rounded-lg border border-slate-200 bg-white">
                                <span className="text-[10px] text-slate-500 font-bold block uppercase tracking-wider mb-2">BEFORE STATE</span>
                                <pre className="text-[11px] text-slate-800 overflow-x-auto">
                                  {evt.before_state ? JSON.stringify(evt.before_state, null, 2) : "None (New Creation)"}
                                </pre>
                              </div>

                              <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/50">
                                <span className="text-[10px] text-emerald-700 font-bold block uppercase tracking-wider mb-2">AFTER STATE</span>
                                <pre className="text-[11px] text-emerald-900 overflow-x-auto">
                                  {evt.after_state ? JSON.stringify(evt.after_state, null, 2) : "Recorded Action"}
                                </pre>
                              </div>

                              <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/50">
                                <span className="text-[10px] text-blue-700 font-bold block uppercase tracking-wider mb-2">EVENT PAYLOAD METADATA</span>
                                <pre className="text-[11px] text-blue-900 overflow-x-auto">
                                  {evt.payload ? JSON.stringify(evt.payload, null, 2) : "{}"}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

