import React, { useState } from "react";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import { Mail, Lock, ArrowRight, ShieldCheck, BarChart3, Users } from "lucide-react";
import { useMockAuth } from "../mock/mockAuth";

type Mode = "LOGIN" | "SIGNUP" | "FORGOT";

export const DemoLoginPage: React.FC = () => {
  const { status, login } = useMockAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as any)?.from?.pathname || "/dashboard";

  const [mode, setMode] = useState<Mode>("LOGIN");
  const [email, setEmail] = useState("a.mookerjee@oris.gov.in");
  const [password, setPassword] = useState("demo1234");
  const [show, setShow] = useState(false);

  if (status === "authenticated") return <Navigate to={from} replace />;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    login(email, password);
    navigate(from, { replace: true });
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_0.95fr] bg-[var(--bg)]">
      {/* Left visual */}
      <div className="relative hidden lg:block overflow-hidden">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: 'url("/hero_light.jpg")' }} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(160deg, rgba(15,42,74,0.86) 0%, rgba(15,42,74,0.55) 55%, rgba(15,42,74,0.35) 100%)" }} />
        <div className="relative z-10 h-full flex flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <img src="/oris-badge.png" alt="ORIS" className="w-10 h-10 object-contain" />
            <div className="leading-tight">
              <div className="text-[20px] font-extrabold tracking-tight">ORIS</div>
              <div className="text-[10px] font-semibold uppercase tracking-eyebrow text-white/70">Secure Access</div>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-white/70 mb-3">Oil Field Risk &amp; Intelligence System</div>
            <h1 className="text-[46px] font-extrabold leading-[0.98] tracking-tight [text-shadow:0_2px_18px_rgba(0,0,0,0.4)]">
              Smarter decisions.<br /><span className="text-blue-300">Safer drilling.</span>
            </h1>
            <p className="mt-4 max-w-md text-white/80 text-[15px] leading-relaxed">
              Real-time monitoring, historical well intelligence and decision support for drilling operations.
            </p>
            <div className="mt-8 flex items-center gap-8">
              {[{ Icon: ShieldCheck, t: "Secure" }, { Icon: BarChart3, t: "Data-Driven" }, { Icon: Users, t: "Safer Operations" }].map(({ Icon, t }) => (
                <div key={t} className="flex flex-col items-center gap-2 text-white/85">
                  <Icon className="w-5 h-5 text-blue-300" />
                  <span className="text-[12px] font-medium">{t}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="text-[11px] text-white/50">ORIS · Government · PSU Drilling Operations Portal</div>
        </div>
      </div>

      {/* Right form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[420px] bg-white border border-[var(--border)] rounded-lg p-8 shadow-[0_10px_40px_rgba(16,32,58,0.10)]">
          <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--blue)] mb-2">Welcome back</div>
          <h2 className="text-[26px] font-bold text-[var(--text)] tracking-tight">Sign in to ORIS</h2>
          <p className="text-[13px] text-[var(--text-muted)] mt-1">Access your drilling intelligence dashboard.</p>

          <div className="flex items-center gap-5 mt-6 border-b border-[var(--border)]">
            {(["LOGIN", "SIGNUP", "FORGOT"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={"pb-2.5 text-[13.5px] font-semibold relative transition-colors " +
                  (mode === m ? "text-[var(--blue)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}
              >
                {m === "LOGIN" ? "Log In" : m === "SIGNUP" ? "Sign Up" : "Forgot Password"}
                {mode === m && <span className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[var(--blue)]" />}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[12px] font-semibold text-[var(--text-muted)] mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--blue)]" />
                <input
                  type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-11 pr-3 py-3 rounded-md border border-[var(--border-strong)] text-[14px] text-[var(--text)] outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[rgba(29,78,216,0.15)] transition"
                />
              </div>
            </div>

            {mode !== "FORGOT" && (
              <div>
                <label className="block text-[12px] font-semibold text-[var(--text-muted)] mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--blue)]" />
                  <input
                    type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-11 pr-3 py-3 rounded-md border border-[var(--border-strong)] text-[14px] text-[var(--text)] outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[rgba(29,78,216,0.15)] transition"
                  />
                </div>
                <label className="mt-2 flex items-center gap-2 text-[12.5px] text-[var(--text-muted)] cursor-pointer">
                  <input type="checkbox" checked={show} onChange={() => setShow((v) => !v)} className="accent-[var(--blue)]" />
                  Show Password
                </label>
              </div>
            )}

            <button
              type="submit"
              className="w-full flex items-center justify-between px-5 py-3 rounded-md text-white font-semibold text-[14px] transition-all"
              style={{ background: "linear-gradient(135deg,#3b82f6,#1d4ed8)", boxShadow: "0 8px 22px rgba(29,78,216,0.25)" }}
            >
              <span>{mode === "LOGIN" ? "Sign In" : mode === "SIGNUP" ? "Create Account" : "Send Reset Link"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-[11.5px] text-[var(--text-faint)] text-center">
            Demo access — authentication is mocked for this prototype.
          </p>
        </div>
      </div>
    </div>
  );
};
