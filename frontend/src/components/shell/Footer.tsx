import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { ChevronRight, Clock } from "lucide-react";

/**
 * Global platform footer — dark navy/cyan "government enterprise" treatment,
 * rendered once by AppLayout so it appears at the bottom of every authenticated
 * page.
 */

const CYAN = "#38bdf8";

function useISTClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const date = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const time = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
  return { date, time: `${time} IST` };
}

const FooterLink: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
  <li>
    <NavLink
      to={to}
      className="group inline-flex items-center gap-1 text-[13px] text-slate-400 hover:text-cyan-300 transition-colors duration-150"
    >
      <span className="group-hover:underline group-hover:decoration-cyan-300/40 group-hover:underline-offset-4">{children}</span>
      <ChevronRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150" />
    </NavLink>
  </li>
);

const FooterColumn: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="min-w-[130px]">
    <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-white">{title}</h3>
    <span className="mt-2 block h-[2px] w-6 rounded-full" style={{ background: "var(--orange)" }} />
    <ul className="mt-3.5 space-y-2.5">{children}</ul>
  </div>
);

export const Footer: React.FC = () => {
  const { date, time } = useISTClock();

  return (
    <footer className="relative w-full text-slate-300" style={{ background: "linear-gradient(180deg, #060b16 0%, #0a1224 100%)" }}>
      {/* thin glowing cyan border along the top edge */}
      <div className="h-px w-full" style={{ background: `linear-gradient(90deg, transparent, ${CYAN}, transparent)`, boxShadow: `0 0 12px ${CYAN}` }} />

      {/* Main footer body with pages positioned cleanly beside one another */}
      <div className="max-w-[1600px] mx-auto px-6 py-7">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-10">
          {/* Brand block */}
          <div className="max-w-md shrink-0">
            <div className="flex items-center gap-3">
              <img src="/oris-icon-dark.png" alt="ORIS" className="w-10 h-10 object-contain shrink-0" />
              <div className="leading-tight">
                <div className="text-[20px] font-extrabold tracking-tight text-white">ORIS</div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-300/80">
                  Oil Field Risk and Intelligence System
                </div>
              </div>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-slate-400">
              An integrated operational intelligence platform for real-time well monitoring, drilling risk assessment, historical analysis, and informed engineering decision-making.
            </p>
          </div>

          {/* Navigation link columns positioned beside one another */}
          <div className="flex items-start gap-12 sm:gap-20">
            <FooterColumn title="Quick Links">
              <FooterLink to="/dashboard">Dashboard</FooterLink>
              <FooterLink to="/live">Live Telemetry</FooterLink>
              <FooterLink to="/map">Well Map</FooterLink>
              <FooterLink to="/incidents">Risk Analysis</FooterLink>
              <FooterLink to="/wells">Historical Wells</FooterLink>
            </FooterColumn>

            <FooterColumn title="Operations">
              <FooterLink to="/documents">Documents &amp; OCR</FooterLink>
              <FooterLink to="/rag">Well Intelligence</FooterLink>
              <FooterLink to="/worker-safety">Worker Safety</FooterLink>
            </FooterColumn>
          </div>
        </div>
      </div>

      {/* Unified single bottom bar: Copyright/Name on Left, Date & Time on Right */}
      <div className="border-t" style={{ borderColor: "rgba(148,163,184,0.12)" }}>
        <div className="max-w-[1600px] mx-auto px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12.5px] text-slate-400">
          <div className="flex items-center gap-2">
            <span>&copy; {new Date().getFullYear()}</span>
            <span className="font-semibold text-slate-200">ItWorksOnMyMachine</span>
            <span className="text-slate-600">&bull;</span>
            <span className="text-slate-400">All rights reserved</span>
          </div>

          <div className="flex items-center gap-2 text-slate-400">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span className="font-medium text-slate-300">{date}</span>
            <span className="text-slate-600">|</span>
            <span className="font-mono text-cyan-300/90">{time}</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
