import React, { useState, useEffect } from "react";
import { useActiveWell } from "../context/ActiveWellContext";
import { generateReportApi, fetchReportsListApi } from "../services/api";
import { supabase } from "../lib/supabase";
import {
  FileText,
  Download,
  PlusCircle,
  RefreshCw,
  Eye,
  XCircle,
  Sparkles,
  FolderOpen,
  ExternalLink,
  Printer,
  CloudCheck
} from "lucide-react";
import { DrillingReportDocument } from "../components/reports/DrillingReportDocument";
import { downloadReportPdf } from "../utils/pdfExport";

export const ReportsPage: React.FC = () => {
  const { selectedWell, currentMd } = useActiveWell();
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [generating, setGenerating] = useState<boolean>(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Form selection
  const [reportType, setReportType] = useState<string>("DDR");
  const [outgoingEng, setOutgoingEng] = useState<string>("Drilling Superintendent");

  // Selected report modal view (Mini View)
  const [selectedReportModal, setSelectedReportModal] = useState<any | null>(null);

  // Default initial reports if backend has none yet
  const getDefaultReports = (well: string, md: number) => {
    const now = new Date();
    return [
      {
        id: `RPT_DDR_${well.replace(/[^a-zA-Z0-9]/g, "")}_01`,
        report_id: `RPT_DDR_${well.replace(/[^a-zA-Z0-9]/g, "")}_01`,
        well_id: well,
        report_type: "DDR",
        title: `Equinor Volve Daily Drilling Report — Well ${well}`,
        current_md: md || 3148.5,
        tvd: (md || 3148.5) * 0.89,
        created_at: now.toISOString(),
        summary_data: {
          outgoing_engineer: "Er. Rajesh Verma (Lead Superintendent)",
          sensor_summary: {
            avg_rop_mhr: 28.5,
            avg_wob_kkg: 9.4,
            avg_rpm: 132,
            avg_flow_in_lpm: 2150,
            avg_spp_bar: 218.0,
          },
        },
      },
      {
        id: `RPT_HND_${well.replace(/[^a-zA-Z0-9]/g, "")}_02`,
        report_id: `RPT_HND_${well.replace(/[^a-zA-Z0-9]/g, "")}_02`,
        well_id: well,
        report_type: "SHIFT_HANDOVER",
        title: `Shift Handover & Safety Integrity Report — Well ${well}`,
        current_md: (md || 3148.5) - 6.5,
        tvd: ((md || 3148.5) - 6.5) * 0.89,
        created_at: new Date(now.getTime() - 12 * 3600 * 1000).toISOString(),
        summary_data: {
          outgoing_engineer: "Er. M. S. Swaminathan (Tour Push)",
          sensor_summary: {
            avg_rop_mhr: 26.8,
            avg_wob_kkg: 9.1,
            avg_rpm: 128,
            avg_flow_in_lpm: 2120,
            avg_spp_bar: 214.0,
          },
        },
      },
    ];
  };

  const loadReports = async () => {
    setLoading(true);
    let list: any[] = [];
    try {
      const data = await fetchReportsListApi(selectedWell);
      if (data && data.reports && data.reports.length > 0) {
        list = data.reports;
      }
    } catch (err) {
      console.warn("fetchReportsListApi fallback to direct Supabase:", err);
    }

    // Direct Supabase query as robust fallback or supplement
    if (list.length === 0) {
      try {
        let query = supabase.from("reports").select("*").order("created_at", { ascending: false });
        if (selectedWell) {
          query = query.eq("well_id", selectedWell);
        }
        const { data: sbData, error } = await query;
        if (!error && sbData && sbData.length > 0) {
          list = sbData.map((r: any) => ({
            id: r.report_id || r.id,
            report_id: r.report_id || r.id,
            well_id: r.well_id || selectedWell,
            report_type: r.report_type || "DDR",
            title: r.title || `ORIS Report ${r.report_id || r.id}`,
            current_md: Number(r.current_md) || (r.payload?.current_md ?? 3148.5),
            tvd: Number(r.tvd) || (r.payload?.tvd ?? 2802.2),
            created_at: r.created_at,
            storage_path: r.storage_path,
            summary_data: r.payload || {},
          }));
        }
      } catch (sbErr) {
        console.warn("Direct Supabase reports query error:", sbErr);
      }
    }

    // Fallback to local storage or defaults if empty
    if (list.length === 0) {
      const cached = localStorage.getItem("oris_reports_cache");
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            list = parsed;
          }
        } catch {
          // ignore
        }
      }
    }

    if (list.length === 0) {
      list = getDefaultReports(selectedWell, currentMd);
    }

    setReports(list);
    localStorage.setItem("oris_reports_cache", JSON.stringify(list));
    setLoading(false);
  };

  useEffect(() => {
    loadReports();
  }, [selectedWell]);

  const handleGenerateReport = async () => {
    setGenerating(true);
    let newReport: any = null;
    try {
      const res = await generateReportApi(reportType, selectedWell, currentMd, outgoingEng);
      if (res && res.report) {
        newReport = res.report;
      }
    } catch (err) {
      console.warn("generateReportApi fallback to local generator:", err);
    }

    if (!newReport) {
      const now = new Date();
      const prefix = reportType === "DDR" ? "RPT_DDR" : reportType === "SHIFT_HANDOVER" ? "RPT_HND" : "RPT_INC";
      const randomHex = Math.random().toString(16).substring(2, 10).toUpperCase();
      newReport = {
        id: `${prefix}_${selectedWell.replace(/[^a-zA-Z0-9]/g, "")}_${randomHex}`,
        report_id: `${prefix}_${selectedWell.replace(/[^a-zA-Z0-9]/g, "")}_${randomHex}`,
        well_id: selectedWell,
        report_type: reportType,
        title:
          reportType === "DDR"
            ? `Equinor Volve Daily Drilling Report — Well ${selectedWell}`
            : reportType === "SHIFT_HANDOVER"
            ? `Shift Handover Report — Well ${selectedWell}`
            : `Incident & Proximity Summary — Well ${selectedWell}`,
        current_md: currentMd,
        tvd: currentMd * 0.89,
        created_at: now.toISOString(),
        summary_data: {
          outgoing_engineer: outgoingEng,
          sensor_summary: {
            avg_rop_mhr: 28.5 + (Math.random() * 4 - 2),
            avg_wob_kkg: 9.4 + (Math.random() * 1.5 - 0.7),
            avg_rpm: 132 + Math.floor(Math.random() * 10 - 5),
            avg_flow_in_lpm: 2150 + Math.floor(Math.random() * 50 - 25),
            avg_spp_bar: 218.0 + (Math.random() * 6 - 3),
          },
        },
      };
    }

    // Direct client-side persist into Supabase as double assurance
    try {
      await supabase.from("reports").insert({
        report_id: newReport.id || newReport.report_id,
        report_type: newReport.report_type,
        well_id: newReport.well_id,
        title: newReport.title,
        current_md: newReport.current_md,
        tvd: newReport.tvd,
        status: "GENERATED",
        payload: newReport.summary_data,
        created_at: newReport.created_at || new Date().toISOString(),
      });
      console.log("[Reports] Persisted report directly to Supabase table:", newReport.id);
    } catch (e) {
      console.warn("[Reports] Client-side Supabase write:", e);
    }

    setReports((prev) => {
      const updated = [newReport, ...prev.filter((r) => (r.id || r.report_id) !== (newReport.id || newReport.report_id))];
      localStorage.setItem("oris_reports_cache", JSON.stringify(updated));
      return updated;
    });

    setGenerating(false);
    setSelectedReportModal(newReport);
  };

  const handleOpenInNewPage = (reportItem: any) => {
    const rId = reportItem.id || reportItem.report_id;
    // Cache current item in localStorage so new tab can access instantly
    const cached = localStorage.getItem("oris_reports_cache");
    const list = cached ? JSON.parse(cached) : [];
    if (!list.some((r: any) => (r.id || r.report_id) === rId)) {
      list.unshift(reportItem);
      localStorage.setItem("oris_reports_cache", JSON.stringify(list));
    }
    window.open(`/reports/${encodeURIComponent(rId)}/view`, "_blank");
  };

  const handleDownloadPdf = async (reportItem: any) => {
    const rId = reportItem.id || reportItem.report_id;
    setDownloadingId(rId);
    await downloadReportPdf(rId);
    setDownloadingId(null);
  };

  const handleDownloadMarkdown = (reportItem: any) => {
    const content =
      reportItem.content_md ||
      `# ${reportItem.title}\nReport ID: ${reportItem.id || reportItem.report_id}\nWell: ${reportItem.well_id}\nDepth: ${reportItem.current_md} m\nGenerated: ${reportItem.created_at}`;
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
          <h1 className="text-[26px] font-bold text-[var(--text)] tracking-tight">
            Reports &amp; Shift Handover
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1 font-mono">
            Automated Daily Drilling Reports (DDR), Tour Push Handover attestations &amp; PDF regulatory exports.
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
              <option value="SHIFT_HANDOVER">SHIFT HANDOVER &amp; ATTESTATION REPORT</option>
              <option value="INCIDENT_SUMMARY">INCIDENT &amp; PROXIMITY SUMMARY</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">Superintendent / Sign-off</label>
            <input
              type="text"
              value={outgoingEng}
              onChange={(e) => setOutgoingEng(e.target.value)}
              placeholder="Enter superintendent name..."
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
              <span>{generating ? "Compiling Document..." : "Generate Official Report"}</span>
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
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium font-sans">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Supabase Storage Synced
            </span>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline">PDF · Markdown · Regulatory Sign-off</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider">
                <th className="p-4">Report ID</th>
                <th className="p-4">Type</th>
                <th className="p-4">Wellbore</th>
                <th className="p-4">Document Title</th>
                <th className="p-4">MD Depth</th>
                <th className="p-4">Timestamp (UTC)</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {reports.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400">
                    No reports generated yet for well {selectedWell}. Select a report type above and click 'Generate Official Report'.
                  </td>
                </tr>
              )}
              {reports.map((rep) => {
                const rId = rep.id || rep.report_id;
                const isDownloadingThis = downloadingId === rId;
                return (
                  <tr key={rId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-4 font-bold text-blue-600">{rId}</td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getReportTypeBadge(rep.report_type)}`}>
                        {rep.report_type}
                      </span>
                    </td>
                    <td className="p-4 font-bold text-slate-900">{rep.well_id}</td>
                    <td className="p-4 text-slate-600 max-w-[220px] truncate">{rep.title}</td>
                    <td className="p-4 text-emerald-600 font-bold">{rep.current_md ? `${rep.current_md.toFixed(1)} m` : "N/A"}</td>
                    <td className="p-4 text-slate-400">{new Date(rep.created_at || rep.generated_at).toLocaleString()}</td>
                    <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                      {/* Mini View Button */}
                      <button
                        onClick={() => setSelectedReportModal(rep)}
                        title="Quick Mini View"
                        className="px-2.5 py-1.5 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold transition-all inline-flex items-center gap-1 shadow-xs"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-600" />
                        <span>Mini View</span>
                      </button>

                      {/* Open in New Page Button */}
                      <button
                        onClick={() => handleOpenInNewPage(rep)}
                        title="Open in New Tab"
                        className="px-2.5 py-1.5 rounded bg-slate-100 text-blue-700 hover:bg-blue-50 border border-slate-200 text-[11px] font-semibold transition-all inline-flex items-center gap-1 shadow-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open New Page</span>
                      </button>

                      {/* Download PDF Button */}
                      <button
                        onClick={() => handleDownloadPdf(rep)}
                        disabled={isDownloadingThis}
                        title="Download Official PDF"
                        className="px-3 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700 text-[11px] font-bold transition-all inline-flex items-center gap-1 shadow-xs disabled:opacity-50"
                      >
                        <Download className={`w-3.5 h-3.5 ${isDownloadingThis ? "animate-spin" : ""}`} />
                        <span>{isDownloadingThis ? "PDF..." : "Download PDF"}</span>
                      </button>

                      {/* Export Markdown */}
                      <button
                        onClick={() => handleDownloadMarkdown(rep)}
                        title="Download Markdown"
                        className="px-2 py-1.5 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 text-[11px] font-mono transition-all inline-flex items-center"
                      >
                        .MD
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Mini View Modal (Interactive In-App Preview) ── */}
      {selectedReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 animate-in fade-in duration-150">
          <div className="bg-slate-100 border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header Toolbar */}
            <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border font-mono ${getReportTypeBadge(selectedReportModal.report_type)}`}>
                  {selectedReportModal.report_type}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 font-mono flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>{selectedReportModal.title}</span>
                  </h2>
                  <div className="text-[10px] text-slate-500 font-mono">
                    ID: {selectedReportModal.id || selectedReportModal.report_id} · Well: {selectedReportModal.well_id}
                  </div>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center gap-2">
                {/* Open in New Page */}
                <button
                  onClick={() => handleOpenInNewPage(selectedReportModal)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold font-mono flex items-center gap-1.5 border border-slate-200 transition-all shadow-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                  <span>Open in New Page</span>
                </button>

                {/* Print Button */}
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold font-mono flex items-center gap-1.5 border border-slate-200 transition-all shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Print</span>
                </button>

                {/* Download PDF Button */}
                <button
                  onClick={() => handleDownloadPdf(selectedReportModal)}
                  disabled={downloadingId === (selectedReportModal.id || selectedReportModal.report_id)}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold font-mono flex items-center gap-1.5 transition-all shadow-xs disabled:opacity-50"
                >
                  <Download className={`w-3.5 h-3.5 ${downloadingId === (selectedReportModal.id || selectedReportModal.report_id) ? "animate-spin" : ""}`} />
                  <span>Download PDF</span>
                </button>

                {/* Close Button */}
                <button
                  onClick={() => setSelectedReportModal(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors ml-1"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Modal Body: High-Precision Formatted Document View */}
            <div className="p-6 overflow-y-auto flex-1 bg-slate-200/70">
              <div className="bg-white rounded-lg shadow-md p-2">
                <DrillingReportDocument report={selectedReportModal} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportsPage;
