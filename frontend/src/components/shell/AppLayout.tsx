import React from "react";
import { Outlet, Navigate, useLocation, NavLink } from "react-router-dom";
import { TopNav } from "./TopNav";
import { useMockAuth } from "../../mock/mockAuth";

const Footer: React.FC = () => (
  <footer className="mt-12 border-t border-[var(--border)] bg-white">
    <div className="max-w-[1400px] mx-auto px-5 py-6 flex flex-col md:flex-row items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <img src="/oris-badge.png" alt="ORIS" className="w-6 h-6 object-contain" />
        <span className="text-[12.5px] text-[var(--text-muted)]">
          ORIS · Oil Field Risk &amp; Intelligence System
        </span>
      </div>
      <div className="flex items-center gap-5 text-[12px] text-[var(--text-muted)]">
        <NavLink to="/documents" className="hover:text-[var(--blue)] transition-colors">Documents</NavLink>
        <NavLink to="/reports" className="hover:text-[var(--blue)] transition-colors">Reports</NavLink>
        <span className="text-[var(--text-faint)]">Volve USROP Telemetry Replay — demonstration data</span>
      </div>
    </div>
  </footer>
);

/** Protected layout: TopNav + routed content + footer. Uses demo auth. */
export const AppLayout: React.FC = () => {
  const { status } = useMockAuth();
  const location = useLocation();

  if (status !== "authenticated") {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <TopNav />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
