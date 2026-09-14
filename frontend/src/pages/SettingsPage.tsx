import React, { useState, useEffect } from "react";
import { fetchSystemSettings, updateSystemSettingsApi, deleteSystemSettingsApi } from "../services/api";
import type { SystemSettings } from "../types/api";
import { useAuth } from "../context/AuthContext";
import {
  Sliders,
  Mail,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Database,
  UserCheck,
  BellRing,
  Shield,
  AlertTriangle,
  Activity,
  Gauge,
  MapPin,
  FileText,
  Clock,
  Zap,
  ShieldCheck,
} from "lucide-react";

export const SettingsPage: React.FC = () => {
  const { profile } = useAuth();
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  // Form State
  const [emailInput, setEmailInput] = useState<string>("");
  const [emailRateLimit, setEmailRateLimit] = useState<number>(4);
  const [sendToLoginAccount, setSendToLoginAccount] = useState<boolean>(true);
  const [radiusInput, setRadiusInput] = useState<number>(5.0);
  const [depthInput, setDepthInput] = useState<number>(50.0);

  // Alert Severity & Channel Preferences
  const [emailEnabled, setEmailEnabled] = useState<boolean>(true);
  const [criticalAlerts, setCriticalAlerts] = useState<boolean>(true);
  const [highAlerts, setHighAlerts] = useState<boolean>(true);
  const [mediumAlerts, setMediumAlerts] = useState<boolean>(false);
  const [historicalAlerts, setHistoricalAlerts] = useState<boolean>(false);
  const [systemNotifications, setSystemNotifications] = useState<boolean>(true);
  const [reportNotifications, setReportNotifications] = useState<boolean>(false);

  // Action Status States
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await fetchSystemSettings();
      if (res) {
        setSettings(res);
        setEmailRateLimit(res.email_rate_limit_per_sec ?? 4);
        const shouldRouteLogin = res.send_to_login_account ?? true;
        setSendToLoginAccount(shouldRouteLogin);

        if (shouldRouteLogin && profile?.email) {
          setEmailInput(profile.email);
        } else {
          setEmailInput(res.notification_recipient_email || profile?.email || "");
        }

        setRadiusInput(res.search_radius_km_default ?? 5.0);
        setDepthInput(res.depth_window_m_default ?? 50.0);

        setEmailEnabled(res.email_enabled ?? true);
        setCriticalAlerts(res.critical_alerts ?? true);
        setHighAlerts(res.high_alerts ?? true);
        setMediumAlerts(res.medium_alerts ?? false);
        setHistoricalAlerts(res.historical_alerts ?? false);
        setSystemNotifications(res.system_notifications ?? true);
        setReportNotifications(res.report_notifications ?? false);
      }
    } catch (err) {
      console.error("Failed to load user settings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, [profile]);

  // ── CREATE / UPDATE (Save to Supabase) ──────────────────────────────────
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccess(null);
    setSaveError(null);

    const targetEmail = sendToLoginAccount && profile?.email ? profile.email : emailInput.trim();

    if (!targetEmail) {
      setSaveError("Notification recipient email is required.");
      return;
    }

    setSaving(true);
    const updated = await updateSystemSettingsApi({
      notification_recipient_email: targetEmail,
      email_rate_limit_per_sec: Number(emailRateLimit),
      send_to_login_account: sendToLoginAccount,
      search_radius_km_default: Number(radiusInput),
      depth_window_m_default: Number(depthInput),
      email_enabled: emailEnabled,
      critical_alerts: criticalAlerts,
      high_alerts: highAlerts,
      medium_alerts: mediumAlerts,
      historical_alerts: historicalAlerts,
      system_notifications: systemNotifications,
      report_notifications: reportNotifications,
    });
    setSaving(false);

    if (updated) {
      setSettings(updated);
      setSaveSuccess(
        `Settings saved! Email notifications set to max ${emailRateLimit}/sec for account ${targetEmail}.`
      );
    } else {
      setSaveError("Failed to save settings to Supabase. Please check your network connection.");
    }
  };

  // ── DELETE / RESET (Reset to default in Supabase) ─────────────────────────
  const handleReset = async () => {
    if (!window.confirm("Are you sure you want to reset your personal settings to default values?")) {
      return;
    }

    setSaveSuccess(null);
    setSaveError(null);
    setResetting(true);

    const res = await deleteSystemSettingsApi();
    setResetting(false);

    if (res) {
      setSettings(res);
      setEmailRateLimit(4);
      setSendToLoginAccount(true);
      setEmailInput(profile?.email || "");
      setRadiusInput(5.0);
      setDepthInput(50.0);
      setEmailEnabled(true);
      setCriticalAlerts(true);
      setHighAlerts(true);
      setMediumAlerts(false);
      setHistoricalAlerts(false);
      setSystemNotifications(true);
      setReportNotifications(false);
      setSaveSuccess("Your configuration has been reset to default values (4 emails/sec rate limit for login account).");
    } else {
      setSaveError("Failed to reset settings in Supabase.");
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-12">
      <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-bold text-[var(--navy)] tracking-tight">
              OPERATOR CONFIGURATION &amp; PERSONAL SETTINGS
            </h1>
            <p className="text-[13px] text-[var(--text-muted)] mt-1">
              Manage alert dispatch thresholds, proximity correlation parameters, and Supabase cloud sync preferences.
            </p>
          </div>

          {/* User Identity Pill */}
          <div className="flex items-center gap-3 px-4 py-2.5 bg-white border border-[var(--border)] rounded-xl shadow-sm shrink-0">
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center">
              <UserCheck className="w-5 h-5 text-[var(--blue)]" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-[var(--navy)]">{profile?.full_name || profile?.email || "Operator"}</div>
              <div className="text-[11px] text-[var(--text-muted)] font-mono mt-0.5 flex items-center gap-2">
                {profile?.email} 
                <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">• ADMIN</span>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Settings Edit Form */}
        <div className="bg-white border border-[var(--border)] rounded-xl p-6 space-y-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-[var(--blue)]" />
              <h2 className="text-[15px] font-bold text-[var(--navy)] uppercase tracking-wider">
                SUPABASE CLOUD SETTINGS (CRUD)
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold font-mono text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                INDIVIDUAL USER ISOLATION
              </span>
            </div>
          </div>

          {saveSuccess && (
            <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-lg p-4 text-[13px] text-emerald-800">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
              <span className="font-medium">{saveSuccess}</span>
            </div>
          )}

          {saveError && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-lg p-4 text-[13px] text-red-800">
              <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
              <span className="font-medium">{saveError}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--blue)]" />
              <span className="text-[12px] uppercase tracking-wider font-bold">Loading user settings from Supabase...</span>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-6">
              {/* Section 1: Email Target & Rate Limiting Governance */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* 1A: Recipient Account */}
                <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-4 flex flex-col justify-between">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 shrink-0 rounded-lg bg-white border border-[var(--border)] flex items-center justify-center shadow-sm">
                      <Mail className="w-5 h-5 text-[var(--blue)]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <label className="text-[13px] text-[var(--navy)] font-bold uppercase tracking-wider block">
                          ALERT DISPATCH EMAIL
                        </label>
                        {sendToLoginAccount && (
                          <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">
                            ● LOGIN ACCOUNT
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                        Drilling alerts, offset hazards, and rig reports will be dispatched to this address.
                      </p>
                    </div>
                  </div>

                  {/* Login Account Binding Toggle */}
                  <div className="pt-2">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none mb-3">
                      <input
                        type="checkbox"
                        checked={sendToLoginAccount}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSendToLoginAccount(checked);
                          if (checked && profile?.email) {
                            setEmailInput(profile.email);
                          }
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-[var(--blue)] focus:ring-[var(--blue)] cursor-pointer"
                      />
                      <span className="text-[12.5px] text-[var(--text)] font-medium">
                        Send to Login Account ({profile?.email || "Authenticated Operator"})
                      </span>
                    </label>

                    <div className="relative">
                      <input
                        type="email"
                        value={emailInput}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          if (sendToLoginAccount && e.target.value !== profile?.email) {
                            setSendToLoginAccount(false);
                          }
                        }}
                        placeholder="operator@company.com"
                        className="w-full rounded-lg px-4 py-2.5 text-[13px] font-mono text-[var(--navy)] bg-white border border-[var(--border)] focus:outline-none focus:border-[var(--blue)] shadow-sm"
                      />
                      {profile?.email && emailInput !== profile.email && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmailInput(profile.email || "");
                            setSendToLoginAccount(true);
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold text-emerald-700 hover:bg-emerald-100 px-2 py-1 bg-emerald-50 border border-emerald-200 rounded transition-colors cursor-pointer"
                        >
                          Use Login Email
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 1B: Email Rate Limiter (Max 4 Mails per Sec) */}
                <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-4 flex flex-col justify-between">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 shrink-0 rounded-lg bg-white border border-[var(--border)] flex items-center justify-center shadow-sm">
                      <Clock className="w-5 h-5 text-[var(--blue)]" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[13px] text-[var(--navy)] font-bold uppercase tracking-wider block">
                          EMAIL RATE LIMIT (PER SECOND)
                        </label>
                        <span 
                          className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border shadow-sm ${
                            emailRateLimit <= 4 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {emailRateLimit} MAILS / SEC
                        </span>
                      </div>
                      <p className="text-[12px] text-[var(--text-muted)] leading-relaxed">
                        Sliding-window dispatch throttler. Guarantees maximum of {emailRateLimit} emails/sec to prevent alert storms.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 space-y-3">
                    {/* Slider */}
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">1/s</span>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="1"
                        value={emailRateLimit}
                        onChange={(e) => setEmailRateLimit(parseInt(e.target.value, 10))}
                        className="w-full h-2 rounded-lg bg-slate-200 appearance-none cursor-pointer accent-[var(--blue)]"
                      />
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">10/s</span>
                    </div>

                    {/* Presets */}
                    <div className="flex items-center justify-between gap-2">
                      {[1, 2, 4, 8].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setEmailRateLimit(val)}
                          className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-mono font-bold transition-all border cursor-pointer ${
                            emailRateLimit === val
                              ? "bg-[var(--blue)] border-[var(--blue)] text-white shadow-sm"
                              : "bg-white border-[var(--border)] text-[var(--text-muted)] hover:bg-slate-50"
                          }`}
                        >
                          {val}/s {val === 4 ? "(Def)" : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Correlation Windows */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[var(--blue)]" />
                    <label className="text-[12px] text-[var(--navy)] font-bold uppercase tracking-wider block">
                      DEFAULT PROXIMITY SEARCH RADIUS (KM)
                    </label>
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Search radius applied when querying offset historical wells.
                  </p>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="100"
                      value={radiusInput}
                      onChange={(e) => setRadiusInput(parseFloat(e.target.value) || 5.0)}
                      className="w-full rounded-lg px-4 py-2.5 text-[14px] font-mono font-bold text-[var(--navy)] bg-white border border-[var(--border)] focus:outline-none focus:border-[var(--blue)] shadow-sm"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] text-[11px] font-bold font-mono pointer-events-none">
                      KM
                    </span>
                  </div>
                </div>

                <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[var(--blue)]" />
                    <label className="text-[12px] text-[var(--navy)] font-bold uppercase tracking-wider block">
                      DEFAULT DEPTH CORRELATION WINDOW (M)
                    </label>
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Vertical depth search band (± MD) for finding matching historical DDR events.
                  </p>
                  <div className="relative">
                    <input
                      type="number"
                      step="5"
                      min="5"
                      max="500"
                      value={depthInput}
                      onChange={(e) => setDepthInput(parseFloat(e.target.value) || 50.0)}
                      className="w-full rounded-lg px-4 py-2.5 text-[14px] font-mono font-bold text-[var(--navy)] bg-white border border-[var(--border)] focus:outline-none focus:border-[var(--blue)] shadow-sm"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] text-[11px] font-bold font-mono pointer-events-none">
                      M
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 3: Notification Filtering Matrix */}
              <div className="p-6 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-4">
                <div className="flex items-center gap-2.5">
                  <BellRing className="w-5 h-5 text-[var(--blue)]" />
                  <h3 className="text-[14px] text-[var(--navy)] font-bold uppercase tracking-wider block">
                    NOTIFICATION FILTER MATRIX
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                  {/* Email Dispatch */}
                  <label className="flex items-start gap-3.5 p-4 rounded-xl border border-[var(--border)] bg-white hover:border-[var(--blue)] transition-all cursor-pointer shadow-sm">
                    <input
                      type="checkbox"
                      checked={emailEnabled}
                      onChange={(e) => setEmailEnabled(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[var(--blue)] focus:ring-[var(--blue)] cursor-pointer"
                    />
                    <div className="flex-1">
                      <span className="font-bold text-[var(--navy)] text-[13px] block">Email Dispatch</span>
                      <span className="text-[11px] text-[var(--text-muted)] mt-0.5 block">Master email toggle</span>
                    </div>
                    <Mail className="w-5 h-5 text-[var(--blue)] shrink-0" />
                  </label>

                  {/* Critical Severity */}
                  <label className="flex items-start gap-3.5 p-4 rounded-xl border border-red-200 bg-red-50/40 hover:border-red-300 transition-all cursor-pointer shadow-sm">
                    <input
                      type="checkbox"
                      checked={criticalAlerts}
                      onChange={(e) => setCriticalAlerts(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-red-300 text-red-600 focus:ring-red-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <span className="font-bold text-red-700 text-[13px] block">Critical Severity</span>
                      <span className="text-[11px] text-red-600/80 mt-0.5 block">Packs, kicks &amp; stuck pipe</span>
                    </div>
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                  </label>

                  {/* High Severity */}
                  <label className="flex items-start gap-3.5 p-4 rounded-xl border border-amber-200 bg-amber-50/40 hover:border-amber-300 transition-all cursor-pointer shadow-sm">
                    <input
                      type="checkbox"
                      checked={highAlerts}
                      onChange={(e) => setHighAlerts(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <span className="font-bold text-amber-700 text-[13px] block">High Severity</span>
                      <span className="text-[11px] text-amber-600/80 mt-0.5 block">Losses, tight hole, vibrations</span>
                    </div>
                    <Activity className="w-5 h-5 text-amber-600 shrink-0" />
                  </label>

                  {/* Medium Severity */}
                  <label className="flex items-start gap-3.5 p-4 rounded-xl border border-blue-200 bg-blue-50/40 hover:border-blue-300 transition-all cursor-pointer shadow-sm">
                    <input
                      type="checkbox"
                      checked={mediumAlerts}
                      onChange={(e) => setMediumAlerts(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-blue-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <span className="font-bold text-blue-700 text-[13px] block">Medium Severity</span>
                      <span className="text-[11px] text-blue-600/80 mt-0.5 block">Parameter drifts &amp; warnings</span>
                    </div>
                    <Gauge className="w-5 h-5 text-blue-600 shrink-0" />
                  </label>

                  {/* Offset Events */}
                  <label className="flex items-start gap-3.5 p-4 rounded-xl border border-purple-200 bg-purple-50/40 hover:border-purple-300 transition-all cursor-pointer shadow-sm">
                    <input
                      type="checkbox"
                      checked={historicalAlerts}
                      onChange={(e) => setHistoricalAlerts(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-purple-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <span className="font-bold text-purple-700 text-[13px] block">Offset Events</span>
                      <span className="text-[11px] text-purple-600/80 mt-0.5 block">Historical proximity matches</span>
                    </div>
                    <MapPin className="w-5 h-5 text-purple-600 shrink-0" />
                  </label>

                  {/* Report Handovers */}
                  <label className="flex items-start gap-3.5 p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 hover:border-emerald-300 transition-all cursor-pointer shadow-sm">
                    <input
                      type="checkbox"
                      checked={reportNotifications}
                      onChange={(e) => setReportNotifications(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <div className="flex-1">
                      <span className="font-bold text-emerald-700 text-[13px] block">Report Handovers</span>
                      <span className="text-[11px] text-emerald-600/80 mt-0.5 block">Automated shift summaries</span>
                    </div>
                    <FileText className="w-5 h-5 text-emerald-600 shrink-0" />
                  </label>
                </div>
              </div>

              {/* Action Buttons (Save & Reset) */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={resetting || saving}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-[13px] text-[var(--text-muted)] bg-white border border-[var(--border)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {resetting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Resetting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4 text-red-500" />
                      Reset to Defaults
                    </>
                  )}
                </button>

                <button
                  type="submit"
                  disabled={saving || resetting}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg font-semibold text-[13px] text-white bg-[var(--blue)] hover:bg-[#165bc6] shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Save Settings to Supabase
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Cloud & Supabase Sync Metadata */}
        {settings && (
          <div className="bg-white border border-[var(--border)] rounded-xl p-6 space-y-4 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <h2 className="text-[14px] font-bold text-[var(--navy)] uppercase tracking-wider flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-[var(--blue)]" />
                ACTIVE SUPABASE CLOUD STATUS &amp; PROVENANCE
              </h2>
              {settings.updated_at && (
                <span className="text-[11px] text-[var(--text-muted)] font-mono tracking-wider uppercase">
                  LAST UPDATED: {new Date(settings.updated_at).toLocaleString()}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 font-mono">
              {/* Supabase Postgres */}
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
                <div className="flex items-center gap-2 mb-2">
                  <Database className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-800 text-[10px] font-bold tracking-wider uppercase">SUPABASE POSTGRES</span>
                </div>
                <strong className="text-emerald-700 text-[13px] font-bold tracking-wide block">CONNECTED (CLOUD)</strong>
              </div>

              {/* Account Isolation */}
              <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40">
                <div className="flex items-center gap-2 mb-2">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  <span className="text-blue-800 text-[10px] font-bold tracking-wider uppercase">ACCOUNT ISOLATION</span>
                </div>
                <strong className="text-blue-700 text-[13px] font-bold tracking-wide block truncate" title={profile?.email}>
                  {profile?.email || "Per-User"}
                </strong>
              </div>

              {/* Email Rate Limit */}
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span className="text-amber-800 text-[10px] font-bold tracking-wider uppercase">EMAIL RATE LIMIT</span>
                </div>
                <strong className="text-amber-700 text-[13px] font-bold tracking-wide block">
                  {settings.email_rate_limit_per_sec ?? 4} / SEC (LOGIN USER)
                </strong>
              </div>

              {/* Resend Notifications */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2 mb-2">
                  <BellRing className="w-4 h-4 text-slate-600" />
                  <span className="text-slate-700 text-[10px] font-bold tracking-wider uppercase">RESEND NOTIFICATIONS</span>
                </div>
                <strong className={`text-[13px] font-bold tracking-wide block ${settings.resend_notifications_enabled ? 'text-emerald-700' : 'text-slate-600'}`}>
                  {settings.resend_notifications_enabled ? "ACTIVE (LIVE)" : "STUBBED"}
                </strong>
              </div>

              {/* ML Readiness Gate */}
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-800 text-[10px] font-bold tracking-wider uppercase">ML READINESS GATE</span>
                </div>
                <strong className="text-emerald-700 text-[13px] font-bold tracking-wide block">ENFORCED (RL_PROTECTED)</strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

