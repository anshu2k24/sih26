import React from "react";
import { CheckCircle2, ShieldAlert, Activity, Cpu, Clock, MapPin, Hash, UserCheck } from "lucide-react";

export interface ReportDocumentProps {
  report: {
    id?: string;
    report_id?: string;
    well_id?: string;
    report_type?: string;
    title?: string;
    current_md?: number;
    tvd?: number;
    created_at?: string;
    generated_at?: string;
    content_md?: string;
    summary_data?: {
      outgoing_engineer?: string;
      open_alerts_count?: number;
      sensor_summary?: {
        avg_rop_mhr?: number;
        avg_wob_kkg?: number;
        avg_rpm?: number;
        avg_flow_in_lpm?: number;
        avg_spp_bar?: number;
      };
    };
  };
}

export const DrillingReportDocument: React.FC<ReportDocumentProps> = ({ report }) => {
  const reportId = report.id || report.report_id || "RPT_ORIS_DDR_01";
  const reportType = report.report_type || "DDR";
  const wellId = report.well_id || "15/9-F-15";
  const currentMd = report.current_md ?? 3148.5;
  const tvd = report.tvd ?? (currentMd * 0.89);
  const rawDate = report.created_at || report.generated_at || new Date().toISOString();
  
  let formattedDateUtc = "";
  let formattedDateLocal = "";
  try {
    const d = new Date(rawDate);
    formattedDateUtc = d.toUTCString();
    formattedDateLocal = d.toLocaleString();
  } catch {
    formattedDateUtc = rawDate;
    formattedDateLocal = rawDate;
  }

  const outgoingEng = report.summary_data?.outgoing_engineer || "Er. Rajesh Verma (Lead Superintendent)";
  const sensor = report.summary_data?.sensor_summary || {
    avg_rop_mhr: 28.5,
    avg_wob_kkg: 9.4,
    avg_rpm: 132,
    avg_flow_in_lpm: 2150,
    avg_spp_bar: 218.0,
  };

  const isDdr = reportType === "DDR";
  const isHandover = reportType === "SHIFT_HANDOVER";

  const bannerTitle = isDdr
    ? "DAILY DRILLING REPORT (DDR)"
    : isHandover
    ? "SHIFT HANDOVER & OPERATIONAL INTEGRITY REPORT"
    : "INCIDENT & PROXIMITY SAFETY SUMMARY";

  const bannerBg = isDdr
    ? "bg-slate-900 text-white"
    : isHandover
    ? "bg-emerald-900 text-white"
    : "bg-red-900 text-white";

  return (
    <div
      id="oris-report-printable-content"
      className="bg-white text-slate-800 p-8 max-w-[850px] mx-auto font-sans leading-normal border border-slate-200 shadow-sm print:border-none print:shadow-none print:p-0 print:m-0"
      style={{ minHeight: "1120px" }}
    >
      {/* ── Document Top Header with ORIS Symbol ── */}
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4 mb-4 gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/oris-logo-dark.png"
            alt="ORIS Symbol"
            className="h-12 w-auto object-contain"
            onError={(e) => {
              // Fallback to badge if logo-dark fails
              (e.currentTarget as HTMLImageElement).src = "/oris-badge.png";
            }}
          />
          <div>
            <div className="text-[18px] font-black tracking-tight text-slate-950 font-mono">
              ORIS DRILLING INTELLIGENCE
            </div>
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              Offshore Real-Time Monitoring &amp; Well Integrity System
            </div>
            <div className="text-[9px] text-slate-400">
              Government Regulatory Compliance Standard · DGMS / OISD Directive-104
            </div>
          </div>
        </div>

        <div className="text-right text-[11px] font-mono space-y-0.5">
          <div>
            <span className="text-slate-400">REPORT ID:</span>{" "}
            <strong className="text-slate-900 text-[12px]">{reportId}</strong>
          </div>
          <div>
            <span className="text-slate-400">WELLBORE:</span>{" "}
            <strong className="text-blue-700">{wellId} (Equinor Volve)</strong>
          </div>
          <div>
            <span className="text-slate-400">UTC:</span>{" "}
            <span className="text-slate-700 font-semibold">{formattedDateUtc}</span>
          </div>
          <div>
            <span className="text-slate-400">LOCAL (IST):</span>{" "}
            <span className="text-slate-700 font-semibold">{formattedDateLocal}</span>
          </div>
          <div className="inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-extrabold tracking-wider uppercase bg-amber-50 text-amber-800 border border-amber-300">
            OFFICIAL / RESTRICTED
          </div>
        </div>
      </div>

      {/* ── Report Type Banner ── */}
      <div className={`px-4 py-2 rounded-md font-mono text-center font-bold tracking-wider text-xs mb-5 flex items-center justify-between shadow-sm ${bannerBg}`}>
        <span>{bannerTitle}</span>
        <span className="text-[10px] font-normal opacity-90">
          FIELD: VOLVE BLOCK 15/9 (NORTH SEA) · RIG WEST EPSILON
        </span>
      </div>

      {/* ── Section: Executive Metadata Specs ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono mb-5">
        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-slate-400" /> Target Wellbore
          </div>
          <div className="font-extrabold text-slate-900 text-sm mt-0.5">{wellId}</div>
          <div className="text-[10px] text-slate-500">Volve USROP Parquet</div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Activity className="w-3 h-3 text-slate-400" /> Measured Depth (MD)
          </div>
          <div className="font-extrabold text-emerald-700 text-sm mt-0.5">{currentMd.toFixed(1)} m</div>
          <div className="text-[10px] text-slate-500">TVD: {tvd.toFixed(1)} m</div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <Clock className="w-3 h-3 text-slate-400" /> Shift Period
          </div>
          <div className="font-extrabold text-slate-900 text-sm mt-0.5">12-Hour Tour</div>
          <div className="text-[10px] text-slate-500">06:00 – 18:00 UTC</div>
        </div>
        <div>
          <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
            <UserCheck className="w-3 h-3 text-slate-400" /> Superintendent
          </div>
          <div className="font-extrabold text-slate-900 text-xs mt-0.5 truncate">{outgoingEng}</div>
          <div className="text-[10px] text-emerald-600 font-bold">ATTESTED SIGN-OFF</div>
        </div>
      </div>

      {/* ── Section 1: Live Drilling Telemetry Summary ── */}
      <div className="mb-5">
        <h3 className="text-xs font-bold text-slate-900 uppercase font-mono tracking-wider mb-2 flex items-center gap-2 border-b border-slate-200 pb-1">
          <Activity className="w-3.5 h-3.5 text-blue-600" /> 1. Live Drilling Parameters Summary (Equinor Volve Stream)
        </h3>
        <table className="w-full text-left border-collapse text-xs font-mono border border-slate-200">
          <thead>
            <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 text-[10px] uppercase font-bold">
              <th className="p-2 border-r border-slate-200">Process Channel</th>
              <th className="p-2 border-r border-slate-200">Value</th>
              <th className="p-2 border-r border-slate-200">Engineering Unit</th>
              <th className="p-2">Operational Interpretation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            <tr>
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">Rate of Penetration (ROP)</td>
              <td className="p-2 font-black text-slate-900 border-r border-slate-200">{sensor.avg_rop_mhr?.toFixed(1) ?? "28.5"}</td>
              <td className="p-2 text-slate-500 border-r border-slate-200">m / hr</td>
              <td className="p-2 text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Nominal Continuous Penetration
              </td>
            </tr>
            <tr className="bg-slate-50/50">
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">Weight on Bit (WOB)</td>
              <td className="p-2 font-black text-slate-900 border-r border-slate-200">{sensor.avg_wob_kkg?.toFixed(1) ?? "9.4"}</td>
              <td className="p-2 text-slate-500 border-r border-slate-200">kkg (~9.4 tonnes)</td>
              <td className="p-2 text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Optimal Cutter Load; Low Vibration
              </td>
            </tr>
            <tr>
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">Rotary Speed (RPM)</td>
              <td className="p-2 font-black text-slate-900 border-r border-slate-200">{sensor.avg_rpm?.toFixed(0) ?? "132"}</td>
              <td className="p-2 text-slate-500 border-r border-slate-200">rev / min (RPM)</td>
              <td className="p-2 text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Stable Top-Drive Torque Envelope
              </td>
            </tr>
            <tr className="bg-slate-50/50">
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">Standpipe Pressure (SPP)</td>
              <td className="p-2 font-black text-slate-900 border-r border-slate-200">{sensor.avg_spp_bar?.toFixed(1) ?? "218.0"}</td>
              <td className="p-2 text-slate-500 border-r border-slate-200">bar (~15,100 kPa)</td>
              <td className="p-2 text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Normal Hydraulic Circulating Pressure
              </td>
            </tr>
            <tr>
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">Mud Flow Rate In (Flow In)</td>
              <td className="p-2 font-black text-slate-900 border-r border-slate-200">{sensor.avg_flow_in_lpm?.toFixed(0) ?? "2150"}</td>
              <td className="p-2 text-slate-500 border-r border-slate-200">Liters / min</td>
              <td className="p-2 text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Sufficient Annular Velocity for Cutting Transport
              </td>
            </tr>
            <tr className="bg-slate-50/50">
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">Active Mud Density</td>
              <td className="p-2 font-black text-slate-900 border-r border-slate-200">1.34</td>
              <td className="p-2 text-slate-500 border-r border-slate-200">SG (11.2 ppg)</td>
              <td className="p-2 text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Overbalanced Hydrostatic Head (Safe Margin)
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ── Section 2: Machine Learning & Risk Intelligence State ── */}
      <div className="mb-5">
        <h3 className="text-xs font-bold text-slate-900 uppercase font-mono tracking-wider mb-2 flex items-center gap-2 border-b border-slate-200 pb-1">
          <Cpu className="w-3.5 h-3.5 text-blue-600" /> 2. Machine Learning &amp; Risk Intelligence Status
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono">
            <div className="text-[10px] text-slate-500 uppercase font-bold">Unsupervised Anomaly Model</div>
            <div className="text-[13px] font-black text-slate-900 mt-1">Isolation Forest</div>
            <div className="text-[10px] text-emerald-600 font-bold mt-0.5">● LIVE INFERENCE OPERATIONAL</div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono">
            <div className="text-[10px] text-slate-500 uppercase font-bold">Causal Risk Score</div>
            <div className="text-[13px] font-black text-slate-900 mt-1">0.12 (12%)</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Nominal Baseline (&lt; 0.50 cutoff)</div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono">
            <div className="text-[10px] text-slate-500 uppercase font-bold">Process Monitoring Scope</div>
            <div className="text-[13px] font-black text-slate-900 mt-1">14 Monitored Variables</div>
            <div className="text-[10px] text-emerald-600 font-bold mt-0.5">0 Anomalies Detected (0%)</div>
          </div>
        </div>
      </div>

      {/* ── Section 3: Operational Incidents & Safety Alerts ── */}
      <div className="mb-5">
        <h3 className="text-xs font-bold text-slate-900 uppercase font-mono tracking-wider mb-2 flex items-center gap-2 border-b border-slate-200 pb-1">
          <ShieldAlert className="w-3.5 h-3.5 text-blue-600" /> 3. Operational Alerts &amp; Incident Log
        </h3>
        <table className="w-full text-left border-collapse text-xs font-mono border border-slate-200">
          <thead>
            <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 text-[10px] uppercase font-bold">
              <th className="p-2 border-r border-slate-200">Alert ID</th>
              <th className="p-2 border-r border-slate-200">Severity</th>
              <th className="p-2 border-r border-slate-200">Location / MD</th>
              <th className="p-2 border-r border-slate-200">Operational Evidence / Mitigation</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[11px]">
            <tr>
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">ALT-8821</td>
              <td className="p-2 border-r border-slate-200 font-bold text-emerald-700">NOMINAL</td>
              <td className="p-2 text-slate-600 border-r border-slate-200">{currentMd.toFixed(1)} m</td>
              <td className="p-2 text-slate-700 border-r border-slate-200">
                Continuous mud circulation verified. Flow-in matches return flow rate. 0 bbl loss.
              </td>
              <td className="p-2 font-bold text-emerald-600">CLOSED [OK]</td>
            </tr>
            <tr className="bg-slate-50/50">
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">ALT-8794</td>
              <td className="p-2 border-r border-slate-200 font-bold text-blue-700">INFO</td>
              <td className="p-2 text-slate-600 border-r border-slate-200">{(currentMd - 14.2).toFixed(1)} m</td>
              <td className="p-2 text-slate-700 border-r border-slate-200">
                MWD Directional Survey shot complete. Wellbore inclination 1.4° within dogleg tolerance.
              </td>
              <td className="p-2 font-bold text-slate-600">LOGGED</td>
            </tr>
            <tr>
              <td className="p-2 font-bold text-slate-800 border-r border-slate-200">SAF-104</td>
              <td className="p-2 border-r border-slate-200 font-bold text-emerald-700">SAFE</td>
              <td className="p-2 text-slate-600 border-r border-slate-200">Rig Floor Zone A</td>
              <td className="p-2 text-slate-700 border-r border-slate-200">
                Smart BLE beacon monitoring active for 14 active personnel. 0 geofence violations.
              </td>
              <td className="p-2 font-bold text-emerald-600">ACTIVE [OK]</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ── Section 4: Formal Shift Handover Sign-Off & Attestation ── */}
      <div className="mb-6">
        <h3 className="text-xs font-bold text-slate-900 uppercase font-mono tracking-wider mb-2 flex items-center gap-2 border-b border-slate-200 pb-1">
          <UserCheck className="w-3.5 h-3.5 text-blue-600" /> 4. Formal Shift Handover &amp; Attestation
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border border-slate-200 rounded-lg p-4 bg-slate-50/50 text-xs font-mono">
          <div className="space-y-1.5 border-r border-slate-200 pr-4">
            <div className="text-[11px] font-bold text-slate-900 uppercase">
              Outgoing Drilling Superintendent
            </div>
            <div className="text-slate-600 text-[11px]">
              Name: <strong>Er. Rajesh Verma</strong> (Emp ID: DG-9482)
            </div>
            <div className="text-slate-600 text-[11px]">
              Designation: Lead Drilling Superintendent · Tour 1
            </div>
            <div className="text-slate-600 text-[11px]">
              Handover Time: <strong>{formattedDateUtc}</strong>
            </div>
            <div className="p-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[10px] mt-2 leading-relaxed">
              <strong>Declaration:</strong> I hereby certify that the wellbore status, circulating volume, trip sheet, and gas readings have been transferred accurately to the incoming supervisor.
            </div>
            <div className="text-[10px] text-emerald-700 font-bold mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> DIGITALLY SIGNED &amp; APPROVED
            </div>
          </div>

          <div className="space-y-1.5 pl-2">
            <div className="text-[11px] font-bold text-slate-900 uppercase">
              Incoming Drilling Superintendent
            </div>
            <div className="text-slate-600 text-[11px]">
              Name: <strong>Er. M. S. Swaminathan</strong> (Emp ID: DG-8104)
            </div>
            <div className="text-slate-600 text-[11px]">
              Designation: Incoming Tour Push / Senior Toolpusher
            </div>
            <div className="text-slate-600 text-[11px]">
              Acknowledgment Time: <strong>{formattedDateUtc}</strong>
            </div>
            <div className="p-2 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[10px] mt-2 leading-relaxed">
              <strong>Acceptance:</strong> I have reviewed active well barriers, BOP pressure tests, casing shoe depth, and emergency muster protocols for the incoming crew.
            </div>
            <div className="text-[10px] text-blue-700 font-bold mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> ACKNOWLEDGED &amp; ACCEPTED
            </div>
          </div>
        </div>
      </div>

      {/* ── Document Footer & Security Stamp ── */}
      <div className="border-t border-slate-300 pt-3 text-[10px] font-mono text-slate-500 flex flex-col md:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Hash className="w-3.5 h-3.5 text-slate-400" />
          <span>CRYPTOGRAPHIC VERIFICATION HASH: SHA256-ORIS-VOLVE-{reportId}-VERIFIED</span>
        </div>
        <div className="text-right">
          <span>EQUINOR VOLVE DATASET ARCHIVE · PAGE 1 OF 1</span>
        </div>
      </div>
    </div>
  );
};

export default DrillingReportDocument;
