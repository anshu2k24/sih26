import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { ChevronRight, Clock } from "lucide-react";

/**
 * Global platform footer — dark navy/cyan "government enterprise" treatment,
 * rendered once by AppLayout so it appears at the bottom of every authenticated
 * page (Dashboard included). Distinct from the rest of the light ORIS UI by
 * design: it's meant to read as the platform's closing shell, not another
 * dashboard section.
 */

const CYAN = "#38bdf8";
const CYAN_SOFT = "rgba(56,189,248,0.16)";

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
  <div>
    <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-white">{title}</h3>
    <span className="mt-2 block h-[2px] w-6 rounded-full" style={{ background: "var(--orange)" }} />
    <ul className="mt-4 space-y-2.5">{children}</ul>
  </div>
);

export const Footer: React.FC = () => {
  const { date, time } = useISTClock();

  return (
    <footer className="relative w-full text-slate-300" style={{ background: "linear-gradient(180deg, #060b16 0%, #0a1224 100%)" }}>
      {/* thin glowing cyan border along the top edge */}
      <div className="h-px w-full" style={{ background: `linear-gradient(90deg, transparent, ${CYAN}, transparent)`, boxShadow: `0 0 12px ${CYAN}` }} />

      <div className="max-w-[1600px] mx-auto px-6 py-7">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-8">
          {/* Brand block */}
          <div className="max-w-sm">
            <div className="flex items-center gap-3">
              <img src="/oris-icon-dark.png" alt="ORIS" className="w-11 h-11 object-contain" />
              <div className="leading-tight">
                <div className="text-[22px] font-extrabold tracking-tight text-white">ORIS</div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-300/80">
                  Oil Field Risk and<br />Intelligence System
                </div>
              </div>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-slate-400">
              An integrated operational intelligence platform for well monitoring, drilling risk assessment, historical analysis and informed engineering decision-making.
            </p>
          </div>

          <FooterColumn title="Quick Links">
            <FooterLink to="/dashboard">Dashboard</FooterLink>
            <FooterLink to="/live">Live Telemetry</FooterLink>
            <FooterLink to="/rag">Well Intelligence</FooterLink>
            <FooterLink to="/map">Well Map</FooterLink>
            <FooterLink to="/incidents">Risk Analysis</FooterLink>
            <FooterLink to="/wells">Historical Wells</FooterLink>
          </FooterColumn>
        </div>

        {/* Date/time strip */}
        <div className="mt-5 pt-4 border-t flex items-center justify-end gap-5" style={{ borderColor: "rgba(148,163,184,0.14)" }}>
          <div className="flex items-center gap-2.5 text-[12.5px] text-slate-400">
            <Clock className="w-3.5 h-3.5" style={{ color: CYAN }} />
            <span className="font-semibold text-white">{date}</span>
            <span className="text-slate-600">|</span>
            <span className="font-mono">{time}</span>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t" style={{ borderColor: "rgba(148,163,184,0.10)" }}>
        <div className="max-w-[1600px] mx-auto px-6 py-3 flex items-center justify-center text-[12px] text-slate-500">
          <span>ItWorksOnMyMachine</span>
        </div>
      </div>
    </footer>
  );
};
