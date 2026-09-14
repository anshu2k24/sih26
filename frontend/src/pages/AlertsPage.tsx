import React, { useState, useEffect } from "react";
import { useActiveWell } from "../context/ActiveWellContext";
import {
  fetchAlerts, acknowledgeAlertApi, investigateAlertApi,
  assignAlertApi, resolveAlertApi, fetchAlertNotes, addAlertNoteApi,
} from "../services/api";
import type { AlertItem, AlertNoteItem } from "../types/api";
import {
  ShieldAlert, RefreshCw, X, UserCheck, Search,
  MessageSquare, CheckCircle2, AlertOctagon, Clock, Send, AlertTriangle, Filter,
  Bell, Check
} from "lucide-react";

function getSeverityBadgeStyle(sev: string) {
  if (sev === "CRITICAL") return "bg-red-100 text-red-700 border-red-200";
  if (sev === "HIGH")     return "bg-amber-100 text-amber-800 border-amber-200";
  if (sev === "MEDIUM")   return "bg-purple-100 text-purple-700 border-purple-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function getStatusBadgeStyle(s: string) {
  if (s === "ACTIVE")       return "bg-red-50 text-red-600 border-red-200";
  if (s === "ACKNOWLEDGED") return "bg-amber-50 text-amber-700 border-amber-200";
  if (s === "INVESTIGATING") return "bg-blue-50 text-blue-700 border-blue-200";
  if (s === "RESOLVED")     return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-slate-50 text-slate-600 border-slate-200";
}

export const AlertsPage: React.FC = () => {
  const { selectedWell } = useActiveWell();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("ALL");
  const [selectedAlertModal, setSelectedAlertModal] = useState<AlertItem | null>(null);
  const [resolveNotes, setResolveNotes] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [newNoteText, setNewNoteText] = useState("");
  const [alertNotes, setAlertNotes] = useState<AlertNoteItem[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);

  const loadAlerts = () => {
    setLoading(true);
    fetchAlerts(selectedWell)
      .then((res) => { if (res?.alerts) setAlerts(res.alerts); setLoading(false); })
      .catch(() => setLoading(false));
  };

  useEffect(() => { loadAlerts(); }, [selectedWell]);

  useEffect(() => {
    const handler = (e: Event) => {
      const alert = (e as CustomEvent).detail as AlertItem;
      if (!alert) return;
      setAlerts((prev) => prev.some((a) => a.alert_id === alert.alert_id) ? prev : [alert, ...prev]);
    };
    window.addEventListener("ertmac:alert_created", handler);
    return () => window.removeEventListener("ertmac:alert_created", handler);
  }, []);

  useEffect(() => {
    if (selectedAlertModal) {
      setNotesLoading(true);
      fetchAlertNotes(selectedAlertModal.alert_id)
        .then(res => { if (res?.notes) setAlertNotes(res.notes); setNotesLoading(false); })
        .catch(() => setNotesLoading(false));
    } else {
      setAlertNotes([]);
    }
  }, [selectedAlertModal]);

  const handleAcknowledge = async (id: string) => {
    await acknowledgeAlertApi(id);
    loadAlerts();
  };
  const handleStartInvestigation = async (id: string) => {
    await investigateAlertApi(id);
    loadAlerts();
  };
  const handleAssign = async (id: string) => {
    if (!assigneeId.trim()) return;
    await assignAlertApi(id, assigneeId);
    setAssigneeId("");
    loadAlerts();
  };
  const handleAddNote = async (id: string) => {
    if (!newNoteText.trim()) return;
    const res = await addAlertNoteApi(id, newNoteText);
    if (res?.note) {
      setAlertNotes((prev) => [res.note, ...prev]);
      setNewNoteText("");
    }
  };
  const handleResolve = async (id: string) => {
    await resolveAlertApi(id, resolveNotes);
    setResolveNotes("");
    loadAlerts();
    setSelectedAlertModal(null);
  };

  const tabs = ["ALL", "ACTIVE", "ACKNOWLEDGED", "INVESTIGATING", "RESOLVED"];
  const counts = {
    ALL: alerts.length,
    ACTIVE: alerts.filter(a => a.status === "ACTIVE").length,
    ACKNOWLEDGED: alerts.filter(a => a.status === "ACKNOWLEDGED").length,
    INVESTIGATING: alerts.filter(a => a.status === "INVESTIGATING").length,
    RESOLVED: alerts.filter(a => a.status === "RESOLVED").length,
  };
  const filtered = activeTab === "ALL" ? alerts : alerts.filter(a => a.status === activeTab);

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--blue)] flex items-center gap-1.5 mb-1">
            <Bell className="w-3.5 h-3.5" /> Operations Record &amp; Safety
          </div>
          <h1 className="text-[26px] font-bold text-[var(--text)] tracking-tight">
            Alerts &amp; Incident Dispatch
          </h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Real-time severity classification, acknowledgment workflow &amp; audit tracking for {selectedWell || "all active wells"}.
          </p>
        </div>

        <button
          onClick={loadAlerts}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold font-mono bg-white border border-[var(--border)] text-[var(--text)] hover:bg-slate-50 transition-all shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Feed</span>
        </button>
      </div>

      {/* ── Filter Tabs ── */}
      <div className="flex border-b border-[var(--border)] gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const count = counts[t as keyof typeof counts];
          const active = activeTab === t;
          return (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-4 py-2.5 rounded-t-lg text-xs font-bold font-mono transition-all flex items-center gap-2 border-b-2 ${
                active
                  ? "border-[var(--blue)] text-[var(--blue)] bg-blue-50/50"
                  : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
              }`}
            >
              {t}
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${active ? "bg-blue-200 text-blue-800" : "bg-slate-200 text-slate-700"}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Alert Cards List ── */}
      <div className="space-y-4">
        {filtered.length === 0 && !loading && (
          <div className="bg-white border border-[var(--border)] rounded-xl p-12 text-center text-sm font-mono text-slate-400">
            No alerts found in [{activeTab}] for well {selectedWell || "field"}. Systems operating nominally.
          </div>
        )}

        {filtered.map((alt) => {
          const sevClass = getSeverityBadgeStyle(alt.severity);
          const statusClass = getStatusBadgeStyle(alt.status);

          return (
            <div
              key={alt.alert_id}
              className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-4 hover:border-blue-300 transition-all"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono border ${sevClass}`}>
                    {alt.severity}
                  </span>
                  <span className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono border ${statusClass}`}>
                    {alt.status}
                  </span>
                  <h3 className="text-base font-bold text-slate-900">{alt.title}</h3>
                  <span className="text-xs font-mono text-slate-400">({alt.well_id})</span>
                </div>

                <div className="flex items-center gap-2">
                  {alt.status === "ACTIVE" && (
                    <button
                      onClick={() => handleAcknowledge(alt.alert_id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold font-mono bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 flex items-center gap-1.5 transition-all"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledge
                    </button>
                  )}
                  {(alt.status === "ACTIVE" || alt.status === "ACKNOWLEDGED") && (
                    <button
                      onClick={() => handleStartInvestigation(alt.alert_id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold font-mono bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 flex items-center gap-1.5 transition-all"
                    >
                      <Search className="w-3.5 h-3.5" /> Investigate
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedAlertModal(alt)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold font-mono bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 flex items-center gap-1.5 transition-all"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Details &amp; Notes
                  </button>
                </div>
              </div>

              {/* Evidence & Diagnosis */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono text-xs text-slate-700 leading-relaxed">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                  Diagnosis &amp; Evidence
                </div>
                {alt.evidence}
              </div>

              {/* Card Footer */}
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-1">
                <span>Depth: <strong className="text-slate-800">{alt.current_md.toFixed(1)} m MD</strong></span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {new Date(alt.created_at).toLocaleString()}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Detail Modal ── */}
      {selectedAlertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-mono font-bold text-blue-600">{selectedAlertModal.alert_id}</span>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5">{selectedAlertModal.title}</h2>
              </div>
              <button
                onClick={() => setSelectedAlertModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-slate-700 leading-relaxed">
                <strong>Evidence Summary:</strong>
                <p className="mt-1">{selectedAlertModal.evidence}</p>
              </div>

              {/* Assignment */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Assign engineer (e.g. eng-john)"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800"
                />
                <button
                  onClick={() => handleAssign(selectedAlertModal.alert_id)}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white font-bold text-xs hover:bg-blue-700"
                >
                  Assign
                </button>
              </div>

              {/* Notes list */}
              <div className="space-y-2 pt-2">
                <strong className="text-slate-700">Audit Notes ({alertNotes.length}):</strong>
                {notesLoading ? (
                  <p className="text-slate-400">Loading notes...</p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {alertNotes.map((n) => (
                      <div key={n.id} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>{n.author_id}</span>
                          <span>{new Date(n.created_at).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-slate-800 text-xs mt-1">{n.note_text}</p>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Add operational note..."
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800"
                  />
                  <button
                    onClick={() => handleAddNote(selectedAlertModal.alert_id)}
                    className="px-3 py-2 rounded-lg bg-slate-800 text-white font-bold text-xs hover:bg-slate-900"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Resolve Section */}
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <textarea
                  placeholder="Resolution notes..."
                  value={resolveNotes}
                  onChange={(e) => setResolveNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono text-slate-800 h-20"
                />
                <button
                  onClick={() => handleResolve(selectedAlertModal.alert_id)}
                  className="w-full py-2.5 bg-emerald-600 text-white font-bold rounded-lg text-xs hover:bg-emerald-700"
                >
                  Mark Alert Resolved
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AlertsPage;
