import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Printer, Download, ArrowLeft, RefreshCw, FileText } from "lucide-react";
import { DrillingReportDocument } from "../components/reports/DrillingReportDocument";
import { downloadReportPdf } from "../utils/pdfExport";
import { fetchReportsListApi } from "../services/api";

export const ReportPrintViewPage: React.FC = () => {
  const { reportId } = useParams<{ reportId: string }>();
  const navigate = useNavigate();
  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);

  useEffect(() => {
    // 1. Try local storage or session cache first for instant load
    const cachedReports = localStorage.getItem("oris_reports_cache");
    if (cachedReports) {
      try {
        const parsed = JSON.parse(cachedReports);
        const match = parsed.find((r: any) => (r.id === reportId || r.report_id === reportId));
        if (match) {
          setReport(match);
          setLoading(false);
          return;
        }
      } catch (e) {
        // ignore
      }
    }

    // 2. Fetch from backend API
    const loadReport = async () => {
      setLoading(true);
      const res = await fetchReportsListApi();
      if (res && res.reports) {
        const match = res.reports.find((r: any) => (r.id === reportId || r.report_id === reportId));
        if (match) {
          setReport(match);
        } else {
          // Fallback dummy report for direct navigation
          setReport({
            id: reportId || "RPT_DDR_VOLVE_DEFAULT",
            report_id: reportId || "RPT_DDR_VOLVE_DEFAULT",
            well_id: "15/9-F-15",
            report_type: reportId?.includes("HND") ? "SHIFT_HANDOVER" : "DDR",
            title: `Equinor Volve Official Drilling Report — ${reportId}`,
            current_md: 3148.5,
            tvd: 2802.2,
            created_at: new Date().toISOString(),
          });
        }
      }
      setLoading(false);
    };

    loadReport();
  }, [reportId]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (!report) return;
    setDownloading(true);
    await downloadReportPdf(report.id || report.report_id || "report");
    setDownloading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 font-mono text-sm">
        <div className="flex items-center gap-3 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
          <span>Loading official document {reportId}...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white text-slate-800 pb-12">
      {/* ── Floating Print & Download Toolbar (Hidden during Print) ── */}
      <div className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200 px-6 py-3 flex items-center justify-between shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/reports")}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Reports</span>
          </button>
          <div className="h-4 w-px bg-slate-200" />
          <div className="text-xs font-mono font-bold text-slate-900 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-blue-600" />
            <span>Document Preview:</span>
            <span className="text-blue-700">{report?.id || reportId}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handlePrint}
            className="px-4 py-2 rounded-lg text-xs font-bold font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-all flex items-center gap-1.5 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save as PDF</span>
          </button>

          <button
            onClick={handleDownload}
            disabled={downloading}
            className="px-4 py-2 rounded-lg text-xs font-bold font-mono text-white bg-blue-600 hover:bg-blue-700 transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <Download className={`w-3.5 h-3.5 ${downloading ? "animate-spin" : ""}`} />
            <span>{downloading ? "Generating PDF..." : "Download PDF"}</span>
          </button>
        </div>
      </div>

      {/* ── Document Page Container ── */}
      <div className="max-w-[850px] mx-auto mt-6 print:mt-0 print:max-w-none">
        {report && <DrillingReportDocument report={report} />}
      </div>
    </div>
  );
};

export default ReportPrintViewPage;
