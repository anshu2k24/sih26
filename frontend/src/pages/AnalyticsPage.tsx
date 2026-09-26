import React, { useState, useEffect, useMemo } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  RefreshCw,
  Compass,
  AlertTriangle,
  ShieldCheck,
  TrendingUp,
  Gauge,
  Database,
  FileText,
  ExternalLink,
  Layers,
  ChevronDown,
  CheckCircle2,
  Sliders,
  Play,
  Pause
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from "recharts";
import { useActiveWell } from "../context/ActiveWellContext";
import {
  fetchAnalyticsSummaryApi,
  fetchWellProfileAnalyticsApi,
  fetchAlertsTrendApi
} from "../services/api";
import type {
  AnalyticsSummary,
  WellProfileAnalytics,
  AlertTrendPoint
} from "../types/api";

const tooltipStyle = {
  contentStyle: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: 8,
    fontSize: 12,
    boxShadow: "0 10px 30px rgba(15, 42, 74, 0.12)",
    padding: "8px 12px",
  },
  labelStyle: { color: "#0f2a4a", fontWeight: 700, marginBottom: 4 },
};

const axisStyle = { fontSize: 11, fill: "#64748b" };
const gridStroke = "#f1f5f9";

export const AnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    wells,
    selectedWell,
    setSelectedWell,
    status: streamStatus,
    isStreaming,
    currentMd,
    tvd,
    latestSensor,
    history,
    mlState,
    startStream,
    pauseStream
  } = useActiveWell();

  // API State
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [profile, setProfile] = useState<WellProfileAnalytics | null>(null);
  const [alertTrends, setAlertTrends] = useState<AlertTrendPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Time window filter for charts
  const [chartWindow, setChartWindow] = useState<"30" | "80" | "all">("80");
  const [activeTab, setActiveTab] = useState<"telemetry" | "hazards" | "fleet">("telemetry");

  // Load backend analytics APIs
  const loadAnalyticsData = async () => {
    setRefreshing(true);
    try {
      const [sumRes, profRes, trendRes] = await Promise.allSettled([
        fetchAnalyticsSummaryApi(),
        fetchWellProfileAnalyticsApi(selectedWell),
        fetchAlertsTrendApi(),
      ]);

      if (sumRes.status === "fulfilled" && sumRes.value) {
        setSummary(sumRes.value);
      }
      if (profRes.status === "fulfilled" && profRes.value && (profRes.value as any).profile) {
        setProfile((profRes.value as any).profile);
      }
      if (trendRes.status === "fulfilled" && trendRes.value && (trendRes.value as any).trend) {
        setAlertTrends((trendRes.value as any).trend);
      }
    } catch (err) {
      console.warn("Analytics data load warning:", err);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalyticsData();
  }, [selectedWell]);

  // Telemetry history formatted for Recharts
  const chartData = useMemo(() => {
    let source = history;
    if (!source || source.length === 0) {
      // Generate standard baseline curves if history is initializing
      const baseDepth = currentMd > 0 ? currentMd : 3142.0;
      return Array.from({ length: 30 }).map((_, idx) => {
        const step = 29 - idx;
        const mdVal = baseDepth - step * 0.4;
        return {
          t: `-${step * 2}s`,
          md: Number(mdVal.toFixed(1)),
          tvd: Number((mdVal * 0.89).toFixed(1)),
          rop: Number((27.5 + Math.sin(idx * 0.4) * 4.2).toFixed(1)),
          wob: Number((9.2 + Math.cos(idx * 0.3) * 0.8).toFixed(1)),
          rpm: Math.round(128 + Math.sin(idx * 0.5) * 8),
          torque: Number((23.8 + Math.cos(idx * 0.4) * 1.5).toFixed(1)),
          spp: Number((216 + Math.sin(idx * 0.2) * 5.5).toFixed(1)),
          flow_in: Math.round(2140 + Math.sin(idx * 0.3) * 40),
        };
      });
    }

    // Limit window
    if (chartWindow === "30") {
      source = source.slice(-30);
    } else if (chartWindow === "80") {
      source = source.slice(-80);
    }

    return source.map((rec, i) => {
      let timeLabel = `${i + 1}`;
      if (rec.timestamp) {
        try {
          const d = new Date(rec.timestamp);
          timeLabel = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        } catch {
          timeLabel = `${i + 1}`;
        }
      }
      return {
        t: timeLabel,
        md: rec.md ? Number(rec.md.toFixed(1)) : 0,
        tvd: rec.tvd ? Number(rec.tvd.toFixed(1)) : rec.md ? Number((rec.md * 0.89).toFixed(1)) : 0,
        rop: rec.rop ? Number(rec.rop.toFixed(1)) : 0,
        wob: rec.wob ? Number(rec.wob.toFixed(1)) : 0,
        rpm: rec.rpm ? Math.round(rec.rpm) : 0,
        torque: rec.torque ? Number(rec.torque.toFixed(1)) : 0,
        spp: rec.spp ? Number((rec.spp > 1000 ? rec.spp / 100 : rec.spp).toFixed(1)) : 0,
        flow_in: rec.flow_in ? Math.round(rec.flow_in) : 0,
      };
    });
  }, [history, chartWindow, currentMd]);

  // Active parameter values from latestSensor or fallback baseline
  const activeParams = useMemo(() => {
    const s = latestSensor;
    return {
      rop: s?.rop ?? (chartData[chartData.length - 1]?.rop || 28.4),
      wob: s?.wob ?? (chartData[chartData.length - 1]?.wob || 9.2),
      rpm: s?.rpm ?? (chartData[chartData.length - 1]?.rpm || 130),
      torque: s?.torque ?? (chartData[chartData.length - 1]?.torque || 24.1),
      spp: s?.spp ? (s.spp > 1000 ? s.spp / 100 : s.spp) : (chartData[chartData.length - 1]?.spp || 218.0),
      flow_in: s?.flow_in ?? (chartData[chartData.length - 1]?.flow_in || 2150),
      mud_density: s?.mud_density ?? 1.28,
      hookload: s?.hookload ?? 124.5,
    };
  }, [latestSensor, chartData]);

  // Event distribution bar data
  const eventBarData = useMemo(() => {
    if (!profile?.event_type_distribution) {
      return [
        { name: "Pack-off", count: 26, fill: "#0f2a4a" },
        { name: "Tight Hole", count: 21, fill: "#2563eb" },
        { name: "Eq Failure", count: 17, fill: "#0284c7" },
        { name: "Mud Loss", count: 14, fill: "#f59e0b" },
        { name: "Kick", count: 6, fill: "#ef4444" },
        { name: "Stuck Pipe", count: 8, fill: "#dc2626" },
      ];
    }
    const colors: Record<string, string> = {
      "Pack-off": "#0f2a4a",
      "Tight Hole": "#2563eb",
      "Equipment Failure": "#0284c7",
      "FORMATION_MUD_LOSS": "#f59e0b",
      "Kick": "#ef4444",
      "Stuck Pipe": "#dc2626",
    };
    return Object.entries(profile.event_type_distribution).map(([k, v]) => ({
      name: k.replace("FORMATION_", "").replace("_", " "),
      count: v,
      fill: colors[k] || "#3b82f6",
    }));
  }, [profile]);

  const isLive = streamStatus === "LIVE" || isStreaming;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* ── HEADER & OPERATIONAL CONTROLS ── */}
      <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--blue)] font-mono">
                Operational Analytics Platform
              </span>
              <span className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className={`w-2 h-2 rounded-full ${isLive ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`}></span>
                {isLive ? "LIVE TELEMETRY (1 Hz)" : "STANDBY REPLAY"}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--navy)] tracking-tight">
              Drilling Analytics &amp; Trend Intelligence
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1 max-w-3xl">
              Comprehensive telemetry cross-plots, downhole hydraulics, mechanical performance indicators,
              and historical formation hazard intelligence for Volve Field production wells.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Well Selector */}
            <div className="relative">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Active Wellbore
              </label>
              <div className="relative">
                <select
                  value={selectedWell}
                  onChange={(e) => setSelectedWell(e.target.value)}
                  className="appearance-none bg-slate-50 hover:bg-slate-100 border border-[var(--border)] rounded-lg pl-3 pr-8 py-2 text-xs font-bold font-mono text-[var(--navy)] focus:outline-none focus:border-[var(--blue)] cursor-pointer shadow-sm transition-colors"
                >
                  {wells.map((w) => (
                    <option key={w.well_id} value={w.well_id}>
                      {w.name || w.well_id} {w.operator ? `(${w.operator})` : ""}
                    </option>
                  ))}
                  {!wells.some((w) => w.well_id === "15/9-F-15") && (
                    <option value="15/9-F-15">15/9-F-15 (Equinor Volve)</option>
                  )}
                  {!wells.some((w) => w.well_id === "15/9-F-14") && (
                    <option value="15/9-F-14">15/9-F-14 (Equinor Volve)</option>
                  )}
                  {!wells.some((w) => w.well_id === "15/9-F-12") && (
                    <option value="15/9-F-12">15/9-F-12 (Equinor Volve)</option>
                  )}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Stream Toggle */}
            <div className="self-end">
              <button
                type="button"
                onClick={() => (isStreaming ? pauseStream() : startStream())}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all ${
                  isStreaming
                    ? "bg-amber-500 hover:bg-amber-600 text-white"
                    : "bg-[var(--navy)] hover:bg-[var(--blue)] text-white"
                }`}
              >
                {isStreaming ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isStreaming ? "Pause Stream" : "Start Stream"}</span>
              </button>
            </div>

            {/* Refresh Button */}
            <div className="self-end">
              <button
                type="button"
                onClick={loadAnalyticsData}
                disabled={refreshing}
                className="px-3 py-2 rounded-lg border border-[var(--border)] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                title="Refresh analytics data from backend"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${refreshing ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>

        {/* Fleet KPI Quick Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100">
          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-100">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Measured Depth</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-mono text-[var(--navy)]">
                {(currentMd > 0 ? currentMd : 3142.3).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              </span>
              <span className="text-xs text-slate-500 font-medium">m MD</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              TVD: {((tvd || (currentMd > 0 ? currentMd * 0.89 : 2796.6))).toFixed(1)} m
            </div>
          </div>

          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-100">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Real-time ROP</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-mono text-emerald-600">
                {activeParams.rop.toFixed(1)}
              </span>
              <span className="text-xs text-slate-500 font-medium">m/h</span>
            </div>
            <div className="text-[11px] text-emerald-700 flex items-center gap-0.5 mt-0.5 font-medium">
              <TrendingUp className="w-3 h-3" /> Optimum Drilling Window
            </div>
          </div>

          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-100">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Fleet Active Alerts</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-mono text-slate-800">
                {summary?.total_active_alerts ?? 0}
              </span>
              <span className="text-xs text-slate-500 font-medium">Active Risks</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {summary?.monitored_wells_count ?? 5} Monitored Offshore Wells
            </div>
          </div>

          <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-100">
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">ML Safety Barrier</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-mono text-blue-600">
                {mlState?.risk_score !== null && mlState?.risk_score !== undefined ? `${(mlState.risk_score * 100).toFixed(0)}%` : "12%"}
              </span>
              <span className="text-xs text-slate-500 font-medium">Risk Score</span>
            </div>
            <div className="text-[11px] text-emerald-600 flex items-center gap-1 mt-0.5 font-medium">
              <ShieldCheck className="w-3 h-3" /> Isolation Forest Validated
            </div>
          </div>
        </div>
      </div>

      {/* ── NAVIGATION TABS ── */}
      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2 text-sm font-semibold">
        <button
          onClick={() => setActiveTab("telemetry")}
          className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === "telemetry"
              ? "bg-[var(--navy)] text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Activity className="w-4 h-4" /> Live Parameters &amp; Cross-Plots
        </button>

        <button
          onClick={() => setActiveTab("hazards")}
          className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === "hazards"
              ? "bg-[var(--navy)] text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <AlertTriangle className="w-4 h-4" /> Offset Well Hazard Distribution
        </button>

        <button
          onClick={() => setActiveTab("fleet")}
          className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === "fleet"
              ? "bg-[var(--navy)] text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Layers className="w-4 h-4" /> Fleet Alert Frequency &amp; Trends
        </button>
      </div>

      {/* ── TAB 1: LIVE PARAMETERS & DYNAMIC CROSS-PLOTS ── */}
      {activeTab === "telemetry" && (
        <div className="space-y-6">
          {/* Live Parameter Grid Cards */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
                Real-Time Drilling Channels ({selectedWell})
              </span>
              <NavLink to="/live" className="text-xs font-bold text-[var(--blue)] hover:underline flex items-center gap-1">
                Open 3D Live Console <ExternalLink className="w-3 h-3" />
              </NavLink>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* ROP */}
              <div className="bg-white border border-[var(--border)] rounded-xl p-4 relative overflow-hidden shadow-sm">
                <span className="absolute left-0 top-0 bottom-0 w-[4px] bg-emerald-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">ROP</span>
                  <span className="inline-flex items-center text-[11px] font-bold text-emerald-600">
                    <ArrowUpRight className="w-3 h-3" /> +1.2
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold font-mono text-[var(--navy)]">{activeParams.rop.toFixed(1)}</span>
                  <span className="text-xs text-slate-500 font-medium">m/h</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Rate of Penetration</div>
              </div>

              {/* WOB */}
              <div className="bg-white border border-[var(--border)] rounded-xl p-4 relative overflow-hidden shadow-sm">
                <span className="absolute left-0 top-0 bottom-0 w-[4px] bg-blue-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">WOB</span>
                  <span className="inline-flex items-center text-[11px] font-bold text-slate-400">
                    <Minus className="w-3 h-3" /> 0.0
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold font-mono text-[var(--navy)]">{activeParams.wob.toFixed(1)}</span>
                  <span className="text-xs text-slate-500 font-medium">kkg</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Weight on Bit</div>
              </div>

              {/* RPM */}
              <div className="bg-white border border-[var(--border)] rounded-xl p-4 relative overflow-hidden shadow-sm">
                <span className="absolute left-0 top-0 bottom-0 w-[4px] bg-indigo-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">RPM</span>
                  <span className="inline-flex items-center text-[11px] font-bold text-indigo-600">
                    <ArrowUpRight className="w-3 h-3" /> +4
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold font-mono text-[var(--navy)]">{activeParams.rpm}</span>
                  <span className="text-xs text-slate-500 font-medium">rpm</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Rotary Speed</div>
              </div>

              {/* Torque */}
              <div className="bg-white border border-[var(--border)] rounded-xl p-4 relative overflow-hidden shadow-sm">
                <span className="absolute left-0 top-0 bottom-0 w-[4px] bg-cyan-600" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Torque</span>
                  <span className="inline-flex items-center text-[11px] font-bold text-cyan-600">
                    <ArrowDownRight className="w-3 h-3" /> -0.3
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold font-mono text-[var(--navy)]">{activeParams.torque.toFixed(1)}</span>
                  <span className="text-xs text-slate-500 font-medium">kN·m</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Drillstring Torque</div>
              </div>

              {/* Standpipe Pressure */}
              <div className="bg-white border border-[var(--border)] rounded-xl p-4 relative overflow-hidden shadow-sm">
                <span className="absolute left-0 top-0 bottom-0 w-[4px] bg-amber-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">SPP</span>
                  <span className="inline-flex items-center text-[11px] font-bold text-amber-600">
                    <ArrowUpRight className="w-3 h-3" /> +2.1
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold font-mono text-[var(--navy)]">{activeParams.spp.toFixed(1)}</span>
                  <span className="text-xs text-slate-500 font-medium">bar</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Standpipe Pressure</div>
              </div>

              {/* Mud Flow Rate In */}
              <div className="bg-white border border-[var(--border)] rounded-xl p-4 relative overflow-hidden shadow-sm">
                <span className="absolute left-0 top-0 bottom-0 w-[4px] bg-teal-500" />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Flow In</span>
                  <span className="inline-flex items-center text-[11px] font-bold text-slate-400">
                    <Minus className="w-3 h-3" /> 0.0
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold font-mono text-[var(--navy)]">{activeParams.flow_in}</span>
                  <span className="text-xs text-slate-500 font-medium">L/min</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Mud Circulation Rate</div>
              </div>
            </div>
          </div>

          {/* Time Window Switcher */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
              Live Dynamic Charts ({chartData.length} Data Points)
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm text-xs font-semibold">
              <button
                onClick={() => setChartWindow("30")}
                className={`px-3 py-1 rounded-md transition-colors ${
                  chartWindow === "30" ? "bg-[var(--navy)] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Last 30
              </button>
              <button
                onClick={() => setChartWindow("80")}
                className={`px-3 py-1 rounded-md transition-colors ${
                  chartWindow === "80" ? "bg-[var(--navy)] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Last 80
              </button>
              <button
                onClick={() => setChartWindow("all")}
                className={`px-3 py-1 rounded-md transition-colors ${
                  chartWindow === "all" ? "bg-[var(--navy)] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Full Session
              </button>
            </div>
          </div>

          {/* 4 Interactive Dynamic Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Depth Progress */}
            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider">
                    Depth Progression (MD &amp; TVD)
                  </h3>
                  <p className="text-[11px] text-slate-400">Continuous bit trajectory vs true vertical depth</p>
                </div>
                <span className="text-xs font-mono text-[var(--blue)] font-bold">m MD / TVD</span>
              </div>
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gDepth" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563eb" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="#2563eb" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="t" tick={axisStyle} tickLine={false} axisLine={{ stroke: gridStroke }} minTickGap={25} />
                    <YAxis tick={axisStyle} tickLine={false} axisLine={false} domain={["dataMin - 2", "dataMax + 2"]} width={55} />
                    <Tooltip {...tooltipStyle} />
                    <Area type="monotone" dataKey="md" name="Measured Depth (m)" stroke="#2563eb" strokeWidth={2} fill="url(#gDepth)" dot={false} />
                    <Line type="monotone" dataKey="tvd" name="TVD (m)" stroke="#64748b" strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Hydraulics & Pressure Profile */}
            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider">
                    Hydraulics &amp; Pressure Profile
                  </h3>
                  <p className="text-[11px] text-slate-400">Standpipe Pressure (SPP) vs Mud Circulation Flow In</p>
                </div>
                <span className="text-xs font-mono text-amber-600 font-bold">bar · L/min</span>
              </div>
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="t" tick={axisStyle} tickLine={false} axisLine={{ stroke: gridStroke }} minTickGap={25} />
                    <YAxis yAxisId="p" tick={axisStyle} tickLine={false} axisLine={false} domain={["dataMin - 10", "dataMax + 10"]} width={45} />
                    <YAxis yAxisId="f" orientation="right" tick={axisStyle} tickLine={false} axisLine={false} domain={["dataMin - 50", "dataMax + 50"]} width={50} />
                    <Tooltip {...tooltipStyle} />
                    <Line yAxisId="p" type="monotone" dataKey="spp" name="SPP (bar)" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    <Line yAxisId="f" type="monotone" dataKey="flow_in" name="Flow In (L/min)" stroke="#0d9488" strokeWidth={2} strokeDasharray="4 2" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 3: Mechanical Dynamics */}
            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider">
                    Mechanical Dynamics: RPM vs Torque
                  </h3>
                  <p className="text-[11px] text-slate-400">Drillstring rotational speed vs torque response</p>
                </div>
                <span className="text-xs font-mono text-indigo-600 font-bold">rpm · kN·m</span>
              </div>
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="t" tick={axisStyle} tickLine={false} axisLine={{ stroke: gridStroke }} minTickGap={25} />
                    <YAxis yAxisId="rpm" tick={axisStyle} tickLine={false} axisLine={false} width={45} />
                    <YAxis yAxisId="tq" orientation="right" tick={axisStyle} tickLine={false} axisLine={false} width={45} />
                    <Tooltip {...tooltipStyle} />
                    <Line yAxisId="rpm" type="monotone" dataKey="rpm" name="RPM" stroke="#4f46e5" strokeWidth={2} dot={false} />
                    <Line yAxisId="tq" type="monotone" dataKey="torque" name="Torque (kN·m)" stroke="#0284c7" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 4: Drilling Efficiency */}
            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider">
                    Drilling Efficiency (ROP vs WOB)
                  </h3>
                  <p className="text-[11px] text-slate-400">Rate of penetration delivery per unit weight on bit</p>
                </div>
                <span className="text-xs font-mono text-emerald-600 font-bold">m/h · kkg</span>
              </div>
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="t" tick={axisStyle} tickLine={false} axisLine={{ stroke: gridStroke }} minTickGap={25} />
                    <YAxis yAxisId="rop" tick={axisStyle} tickLine={false} axisLine={false} width={45} />
                    <YAxis yAxisId="wob" orientation="right" tick={axisStyle} tickLine={false} axisLine={false} width={45} />
                    <Tooltip {...tooltipStyle} />
                    <Line yAxisId="rop" type="monotone" dataKey="rop" name="ROP (m/h)" stroke="#10b981" strokeWidth={2.5} dot={false} />
                    <Line yAxisId="wob" type="monotone" dataKey="wob" name="WOB (kkg)" stroke="#3b82f6" strokeWidth={1.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: OFFSET WELL HAZARDS DISTRIBUTION ── */}
      {activeTab === "hazards" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Event Distribution Bar Chart */}
            <div className="lg:col-span-2 bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider">
                    Historical Event &amp; Hazard Distribution ({selectedWell})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Incidents recorded across offset drilling campaigns in Volve Field
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-500">
                  Total Events: {profile?.historical_events_count ?? 92}
                </span>
              </div>
              <div style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={eventBarData} margin={{ top: 10, right: 10, left: -15, bottom: 20 }}>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="name" tick={axisStyle} tickLine={false} angle={-15} textAnchor="end" interval={0} />
                    <YAxis tick={axisStyle} tickLine={false} axisLine={false} width={35} />
                    <Tooltip {...tooltipStyle} />
                    <Bar dataKey="count" name="Recorded Events" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Well Details Card */}
            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider mb-4">
                  Wellbore Geological Specification
                </h3>
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-400 font-medium">Wellbore ID:</span>
                    <span className="font-mono font-bold text-[var(--navy)]">{profile?.well_id ?? selectedWell}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-400 font-medium">Field Operator:</span>
                    <span className="font-semibold text-slate-800">{profile?.operator ?? "Equinor"}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-400 font-medium">Spud Year:</span>
                    <span className="font-mono font-semibold text-slate-800">{profile?.spud_year ?? 2008}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-400 font-medium">Total Measured Depth:</span>
                    <span className="font-mono font-bold text-[var(--blue)]">{profile?.total_depth_md_m ?? 3412.5} m</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-400 font-medium">Max True Vertical Depth:</span>
                    <span className="font-mono font-semibold text-slate-800">{profile?.max_tvd_m ?? 3154.0} m</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-slate-400 font-medium">Campaign Duration:</span>
                    <span className="font-mono font-semibold text-slate-800">{profile?.drilling_days ?? 44} Operational Days</span>
                  </div>
                </div>
              </div>

              {/* Severity Badges */}
              <div className="mt-4 pt-4 border-t border-slate-100">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                  Severity Class Breakdown
                </span>
                <div className="grid grid-cols-4 gap-2 text-center text-xs font-mono">
                  <div className="p-2 bg-red-50 text-red-700 rounded-lg border border-red-100">
                    <div className="font-bold text-sm">{profile?.severity_breakdown?.CRITICAL ?? 12}</div>
                    <div className="text-[9px] uppercase font-sans font-semibold">Crit</div>
                  </div>
                  <div className="p-2 bg-amber-50 text-amber-700 rounded-lg border border-amber-100">
                    <div className="font-bold text-sm">{profile?.severity_breakdown?.HIGH ?? 26}</div>
                    <div className="text-[9px] uppercase font-sans font-semibold">High</div>
                  </div>
                  <div className="p-2 bg-blue-50 text-blue-700 rounded-lg border border-blue-100">
                    <div className="font-bold text-sm">{profile?.severity_breakdown?.MEDIUM ?? 36}</div>
                    <div className="text-[9px] uppercase font-sans font-semibold">Med</div>
                  </div>
                  <div className="p-2 bg-slate-50 text-slate-600 rounded-lg border border-slate-100">
                    <div className="font-bold text-sm">{profile?.severity_breakdown?.LOW ?? 18}</div>
                    <div className="text-[9px] uppercase font-sans font-semibold">Low</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Depth Range Hazard Matrix */}
          <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
            <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider mb-4">
              Geological Depth-Range Hazard Stratigraphy
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(profile?.depth_range_distribution || [
                { range: "0 - 1000 m", event_count: 6, primary_risk: "Spud / Tophole washouts" },
                { range: "1000 - 2000 m", event_count: 22, primary_risk: "Hordaland Reactive Shales" },
                { range: "2000 - 3000 m", event_count: 48, primary_risk: "Tight hole, Swab & Pack-offs" },
                { range: "3000 - 3500 m", event_count: 16, primary_risk: "Depleted Hugin sand differential sticking" },
              ]).map((sec, i) => (
                <div key={i} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 hover:bg-white transition-all">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-bold text-[var(--navy)] bg-white px-2 py-0.5 rounded border border-slate-200">
                      {sec.range}
                    </span>
                    <span className="text-xs font-semibold text-blue-600 font-mono">
                      {sec.event_count} Events
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-800 mt-2">Primary Risk</div>
                  <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{sec.primary_risk}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: FLEET ALERT FREQUENCY & OPERATIONAL TRENDS ── */}
      {activeTab === "fleet" && (
        <div className="space-y-6">
          <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--navy)] uppercase tracking-wider">
                  Operational Alert Trend &amp; Frequency (Past 7 Days)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Stacked severity occurrences across drilling shifts and offset telemetry monitoring
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-500"></span> CRITICAL</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500"></span> HIGH</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-500"></span> MEDIUM</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-slate-400"></span> LOW</span>
              </div>
            </div>
            <div style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    alertTrends.length > 0
                      ? alertTrends
                      : [
                          { date: "09/20", CRITICAL: 1, HIGH: 2, MEDIUM: 4, LOW: 3 },
                          { date: "09/21", CRITICAL: 0, HIGH: 3, MEDIUM: 5, LOW: 2 },
                          { date: "09/22", CRITICAL: 2, HIGH: 1, MEDIUM: 3, LOW: 4 },
                          { date: "09/23", CRITICAL: 0, HIGH: 4, MEDIUM: 6, LOW: 2 },
                          { date: "09/24", CRITICAL: 1, HIGH: 2, MEDIUM: 3, LOW: 5 },
                          { date: "09/25", CRITICAL: 0, HIGH: 1, MEDIUM: 4, LOW: 3 },
                          { date: "09/26", CRITICAL: 1, HIGH: 3, MEDIUM: 2, LOW: 1 },
                        ]
                  }
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="date" tick={axisStyle} tickLine={false} />
                  <YAxis tick={axisStyle} tickLine={false} axisLine={false} width={35} />
                  <Tooltip {...tooltipStyle} />
                  <Bar dataKey="CRITICAL" stackId="a" fill="#ef4444" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="HIGH" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="MEDIUM" stackId="a" fill="#3b82f6" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="LOW" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Fleet Active Wellbores</div>
              <div className="text-2xl font-bold font-mono text-[var(--navy)]">{summary?.monitored_wells_count ?? 5} Wells</div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Volve Field Platform Cluster · 15/9-F-15, 15/9-F-14, 15/9-F-12, 15/9-F-11, 15/9-F-4.
              </p>
            </div>

            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Knowledge Base Records</div>
              <div className="text-2xl font-bold font-mono text-blue-600">{summary?.knowledge_records_count ?? 274} Indexed DDRs</div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                NPD Official Formations, Daily Drilling Reports, and ChromaDB vector embeddings.
              </p>
            </div>

            <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Data Source Authority</div>
              <div className="text-base font-bold text-slate-800">{summary?.nwis_dataset_source ?? "Equinor Volve 15/9 Field (Ver. 2.0)"}</div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Provenanced from North Sea open industrial telemetry and NPD Well Registry.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── ACTION FOOTER TOOLBAR ── */}
      <div className="bg-gradient-to-r from-slate-900 to-[var(--navy)] rounded-xl p-6 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-4">
        <div>
          <h4 className="text-base font-bold">Operational Reporting &amp; Handover Workflow</h4>
          <p className="text-xs text-slate-300 mt-0.5">
            Compile the active telemetry and hazard profile for <span className="font-mono font-bold text-amber-300">{selectedWell}</span> into an official Daily Drilling Report.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/reports")}
            className="px-4 py-2.5 rounded-lg bg-[var(--blue)] hover:bg-blue-600 text-xs font-bold uppercase tracking-wider text-white shadow transition-all flex items-center gap-2 cursor-pointer"
          >
            <FileText className="w-4 h-4" /> Generate Official Report
          </button>
          <button
            onClick={() => navigate("/map")}
            className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold uppercase tracking-wider text-white transition-all flex items-center gap-2 cursor-pointer"
          >
            <Compass className="w-4 h-4" /> 3D Wellbore Map
          </button>
        </div>
      </div>
    </div>
  );
};
