import React, { useState, useEffect } from "react";
import { useActiveWell } from "../context/ActiveWellContext";
import { generateReportApi, fetchReportsListApi } from "../services/api";
import {
  FileText,
  Download,
  PlusCircle,
  RefreshCw,
  Eye,
  XCircle,
  Sparkles,
  FolderOpen,
  FileCheck
} from "lucide-react";

export const ReportsPage: React.FC = () => {
  const { selectedWell, currentMd } = useActiveWell();
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);

  // Form selection
  const [reportType, setReportType] = useState<string>("DDR");
  const [outgoingEng, setOutgoingEng] = useState<string>("Drilling Superintendent");

  // Selected report modal view
  const [selectedReportModal, setSelectedReportModal] = useState<any | null>(null);

  const loadReports = async () => {
    setLoading(true);
    const data = await fetchReportsListApi(selectedWell);
    if (data && data.reports) {
      setReports(data.reports);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadReports();
  }, [selectedWell]);

  const handleGenerateReport = async () => {
    setGenerating(true);
    const res = await generateReportApi(reportType, selectedWell, currentMd, outgoingEng);
    setGenerating(false);
    if (res && res.report) {
      setSelectedReportModal(res.report);
      loadReports();
    }
  };

  const handleDownloadMarkdown = (reportItem: any) => {
    const content = reportItem.content_md || `# ${reportItem.title}\nReport ID: ${reportItem.id}\nWell: ${reportItem.well_id}`;
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${reportItem.id || reportItem.report_id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getReportTypeBadge = (type: string) => {
    switch (type) {
      case "DDR":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "SHIFT_HANDOVER":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "INCIDENT_SUMMARY":
        return "bg-red-50 text-red-700 border-red-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--blue)] flex items-center gap-1.5 mb-1">
            <FileCheck className="w-3.5 h-3.5" /> Records &amp; Shift Handover
          </div>
          <h1 className="text-[26px] font-bold text-[var(--text)] tracking-tight">
            Operational Reports &amp; Handover Console
          </h1>
          <p className="text-[14px] text-[var(--text-muted)] mt-1">
            Generate Equinor Volve provenanced Daily Drilling Reports (DDR), shift handover documentation &amp; incident summaries for {selectedWell || "active well"}.
          </p>
        </div>

        <button
          onClick={loadReports}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold font-mono bg-white border border-[var(--border)] text-[var(--text)] hover:bg-slate-50 transition-all shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Reports</span>
        </button>
      </div>

      {/* Report Generator Panel */}
      <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-100 pb-4 gap-2">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-[var(--blue)]" /> Generate New Operational Report
          </h2>
          <div className="text-xs font-mono text-slate-500">
            Target Well: <strong className="text-[var(--blue)]">{selectedWell}</strong> | MD: <strong className="text-emerald-600">{currentMd.toFixed(1)} m</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2.5 text-xs font-semibold font-mono text-[var(--text)] focus:outline-none focus:border-[var(--blue)]"
            >
              <option value="DDR">DAILY DRILLING REPORT (DDR)</option>
              <option value="SHIFT_HANDOVER">SHIFT HANDOVER REPORT</option>
              <option value="INCIDENT_SUMMARY">INCIDENT &amp; PROXIMITY SUMMARY</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">Superintendent / Sign-off</label>
            <input
              type="text"
              value={outgoingEng}
              onChange={(e) => setOutgoingEng(e.target.value)}
              placeholder="Enter engineer name / title..."
              className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-lg px-3 py-2.5 text-xs font-mono text-[var(--text)] focus:outline-none focus:border-[var(--blue)]"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={handleGenerateReport}
              disabled={generating}
              className="w-full py-2.5 rounded-lg text-xs font-bold text-white uppercase tracking-wider bg-[var(--blue)] hover:bg-blue-700 transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${generating ? "animate-spin" : ""}`} />
              <span>{generating ? "Generating Report..." : "Generate Report"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Generated Reports Archive Table */}
      <div className="bg-white border border-[var(--border)] rounded-xl shadow-sm overflow-hidden space-y-0">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[var(--blue)]" /> Generated Reports Archive ({reports.length} Records)
          </h2>
          <span className="text-xs font-mono text-slate-400">Format: Markdown &amp; Struct JSON</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider">
                <th className="p-4">Report ID</th>
                <th className="p-4">Type</th>
                <th className="p-4">Well ID</th>
                <th className="p-4">Title</th>
                <th className="p-4">MD Depth</th>
                <th className="p-4">Created At</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {reports.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400">
                    No reports generated yet for well {selectedWell}. Select a report type above and click 'Generate Report'.
                  </td>
                </tr>
              )}
              {reports.map((rep) => (
                <tr key={rep.id || rep.report_id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-4 font-bold text-blue-600">{rep.id || rep.report_id}</td>
                  <td className="p-4">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getReportTypeBadge(rep.report_type)}`}>
                      {rep.report_type}
                    </span>
                  </td>
                  <td className="p-4 font-bold text-slate-900">{rep.well_id}</td>
                  <td className="p-4 text-slate-600 max-w-[220px] truncate">{rep.title}</td>
                  <td className="p-4 text-emerald-600 font-bold">{rep.current_md ? `${rep.current_md.toFixed(1)} m` : "N/A"}</td>
                  <td className="p-4 text-slate-400">{new Date(rep.created_at || rep.generated_at).toLocaleString()}</td>
                  <td className="p-4 text-right space-x-2">
                    <button
                      onClick={() => setSelectedReportModal(rep)}
                      className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold transition-all inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> Preview
                    </button>
                    <button
                      onClick={() => handleDownloadMarkdown(rep)}
                      className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-[11px] font-semibold transition-all inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" /> Export MD
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report Preview Modal */}
      {selectedReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-block mb-1 ${getReportTypeBadge(selectedReportModal.report_type)}`}>
                  {selectedReportModal.report_type}
                </span>
                <h2 className="text-xl font-bold text-slate-900">{selectedReportModal.title}</h2>
              </div>
              <button
                onClick={() => setSelectedReportModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 font-mono text-xs text-slate-800 overflow-x-auto max-h-[60vh] overflow-y-auto">
              <pre className="whitespace-pre-wrap leading-relaxed">
                {selectedReportModal.content_md || JSON.stringify(selectedReportModal, null, 2)}
              </pre>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => handleDownloadMarkdown(selectedReportModal)}
                className="px-4 py-2 rounded-lg bg-[var(--blue)] text-white text-xs font-bold hover:bg-blue-700 flex items-center gap-2 shadow-sm"
              >
                <Download className="w-4 h-4" /> Export Markdown
              </button>
              <button
                onClick={() => setSelectedReportModal(null)}
                className="px-4 py-2 rounded-lg text-slate-600 text-xs font-semibold hover:bg-slate-100"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportsPage;
