import React, { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, Bell, LogOut, User, Menu, X, Search } from "lucide-react";
import { navItems, type NavItem } from "../../mock/nav";
import { notifications } from "../../mock/alerts";
import { useMockAuth } from "../../mock/mockAuth";

/* ── Live IST clock for the utility strip ─────────────────────────────── */
function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const UtilityBar: React.FC = () => {
  const now = useClock();
  const stamp = now.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
    timeZone: "Asia/Kolkata",
  });
  return (
    <div className="w-full bg-[#0f2a4a] text-white/90">
      <div className="max-w-[1400px] mx-auto px-5 h-9 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-2 tracking-wide">
          <span className="hidden sm:inline text-white/70">Government · PSU Drilling Operations Portal</span>
          <span className="sm:hidden text-white/70">ORIS Portal</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-white/80 font-mono">As on {stamp} IST</span>
          <span className="hidden md:flex items-center gap-2 text-white/60">
            <button className="hover:text-white transition-colors" title="Decrease text size">A-</button>
            <button className="hover:text-white transition-colors" title="Default text size">A</button>
            <button className="hover:text-white transition-colors" title="Increase text size">A+</button>
          </span>
        </div>
      </div>
    </div>
  );
};

/* ── Dropdown for grouped nav items ───────────────────────────────────── */
const NavDropdown: React.FC<{ item: NavItem; onNavigate: () => void }> = ({ item, onNavigate }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const childActive = item.children?.some((c) => location.pathname === c.to);

  return (
    <div ref={ref} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={
          "inline-flex items-center gap-1 h-full px-3 py-2 text-[14px] font-medium rounded transition-colors " +
          (childActive ? "text-[var(--blue)]" : "text-[var(--text)] hover:text-[var(--blue)]")
        }
      >
        {item.label}
        <ChevronDown className={"w-3.5 h-3.5 transition-transform " + (open ? "rotate-180" : "")} />
      </button>
      {open && (
        <div
          className="absolute left-0 top-full pt-2 w-72 z-50"
          style={{ animation: "oris-fade-in 120ms ease-out" }}
        >
          <div className="bg-white border border-[var(--border)] rounded-md shadow-[0_16px_40px_rgba(16,32,58,0.14)] overflow-hidden">
            {item.children!.map((c) => (
              <NavLink
                key={c.to}
                to={c.to}
                onClick={onNavigate}
                className="block px-4 py-3 hover:bg-[var(--surface-2)] transition-colors border-b border-[var(--border)] last:border-b-0"
              >
                <div className="text-[13.5px] font-semibold text-[var(--text)]">{c.label}</div>
                {c.description && <div className="text-[12px] text-[var(--text-muted)] mt-0.5">{c.description}</div>}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Notifications ────────────────────────────────────────────────────── */
const sevColor: Record<string, string> = { critical: "#b91c1c", warning: "#b45309", info: "#1d4ed8" };

const NotificationsMenu: React.FC = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative w-9 h-9 grid place-items-center rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--blue)] hover:border-[var(--border-strong)] transition-colors"
        title="Notifications"
      >
        <Bell className="w-4.5 h-4.5" style={{ width: 18, height: 18 }} />
        <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 grid place-items-center rounded-full bg-[var(--orange)] text-white text-[10px] font-bold">
          {notifications.length}
        </span>
      </button>
      {open && (
        <div className="absolute right-0 top-full pt-2 w-80 z-50" style={{ animation: "oris-fade-in 120ms ease-out" }}>
          <div className="bg-white border border-[var(--border)] rounded-md shadow-[0_16px_40px_rgba(16,32,58,0.14)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--text)]">Notifications</span>
              <span className="text-[11px] text-[var(--text-faint)]">{notifications.length} new</span>
            </div>
            {notifications.map((n) => (
              <div key={n.id} className="px-4 py-3 border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--surface-2)] transition-colors">
                <div className="flex items-start gap-2.5">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ background: sevColor[n.severity] }} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[var(--text)] truncate">{n.title}</div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate">{n.detail}</div>
                    <div className="text-[11px] text-[var(--text-faint)] mt-0.5">{n.well} · {n.ago}</div>
                  </div>
                </div>
              </div>
            ))}
            <button
              onClick={() => { setOpen(false); navigate("/alerts"); }}
              className="w-full px-4 py-2.5 text-[12px] font-semibold text-[var(--blue)] hover:bg-[var(--surface-2)] transition-colors"
            >
              View all alerts →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Profile ──────────────────────────────────────────────────────────── */
const ProfileMenu: React.FC = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { profile, logout } = useMockAuth();
  const navigate = useNavigate();
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 pl-1.5 pr-2.5 h-9 rounded-md border border-[var(--border)] hover:border-[var(--border-strong)] transition-colors"
      >
        <span className="w-6 h-6 grid place-items-center rounded bg-[var(--navy)] text-white text-[11px] font-bold">
          {profile?.initials ?? "–"}
        </span>
        <span className="hidden sm:flex flex-col items-start leading-tight">
          <span className="text-[12.5px] font-semibold text-[var(--text)]">{profile?.name ?? "Guest"}</span>
          <span className="text-[10.5px] text-[var(--text-faint)]">{profile?.role ?? ""}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--text-faint)]" />
      </button>
      {open && (
        <div className="absolute right-0 top-full pt-2 w-56 z-50" style={{ animation: "oris-fade-in 120ms ease-out" }}>
          <div className="bg-white border border-[var(--border)] rounded-md shadow-[0_16px_40px_rgba(16,32,58,0.14)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border)]">
              <div className="text-[13px] font-semibold text-[var(--text)]">{profile?.name}</div>
              <div className="text-[11.5px] text-[var(--text-muted)]">{profile?.email}</div>
            </div>
            <button className="w-full flex items-center gap-2.5 px-4 py-2.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors">
              <User className="w-4 h-4 text-[var(--text-muted)]" /> Profile & preferences
            </button>
            <button
              onClick={() => { logout(); navigate("/login"); }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-[13px] text-[var(--crit)] hover:bg-[var(--surface-2)] transition-colors border-t border-[var(--border)]"
            >
              <LogOut className="w-4 h-4" /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Top navigation shell ─────────────────────────────────────────────── */
export const TopNav: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    "relative inline-flex items-center h-full px-3 py-2 text-[14px] font-medium rounded transition-colors " +
    (isActive
      ? "text-[var(--blue)] after:absolute after:left-3 after:right-3 after:-bottom-[1px] after:h-[2px] after:bg-[var(--blue)]"
      : "text-[var(--text)] hover:text-[var(--blue)]");

  return (
    <header className="sticky top-0 z-40">
      <UtilityBar />
      <div className="bg-white border-b border-[var(--border)]">
        <div className="max-w-[1400px] mx-auto px-5 h-16 flex items-center gap-6">
          {/* Brand */}
          <NavLink to="/dashboard" className="flex items-center gap-3 shrink-0">
            <img src="/oris-badge.png" alt="ORIS" className="w-9 h-9 object-contain" />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-[19px] font-extrabold tracking-tight text-[var(--navy)]">ORIS</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--orange)]" />
              </div>
              <div className="text-[9.5px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)]">
                Oil Field Risk &amp; Intelligence System
              </div>
            </div>
          </NavLink>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-0.5 h-full ml-2">
            {navItems.map((item) =>
              item.children ? (
                <NavDropdown key={item.label} item={item} onNavigate={() => {}} />
              ) : (
                <NavLink key={item.to} to={item.to!} className={linkClass} end={item.to === "/dashboard"}>
                  {item.label}
                </NavLink>
              )
            )}
          </nav>

          <div className="flex-1" />

          {/* Right cluster */}
          <div className="flex items-center gap-2.5">
            <button
              className="hidden md:grid w-9 h-9 place-items-center rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--blue)] hover:border-[var(--border-strong)] transition-colors"
              title="Search"
            >
              <Search style={{ width: 18, height: 18 }} />
            </button>
            <NotificationsMenu />
            <ProfileMenu />
            <button
              className="lg:hidden w-9 h-9 grid place-items-center rounded-md border border-[var(--border)] text-[var(--text)]"
              onClick={() => setMobileOpen((v) => !v)}
              title="Menu"
            >
              {mobileOpen ? <X style={{ width: 18, height: 18 }} /> : <Menu style={{ width: 18, height: 18 }} />}
            </button>
          </div>
        </div>

        {/* Mobile nav */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[var(--border)] bg-white">
            <div className="max-w-[1400px] mx-auto px-5 py-2">
              {navItems.map((item) =>
                item.children ? (
                  <div key={item.label} className="py-1">
                    <div className="px-2 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)]">{item.label}</div>
                    {item.children.map((c) => (
                      <NavLink key={c.to} to={c.to} className="block px-2 py-2 text-[14px] text-[var(--text)] hover:text-[var(--blue)]">
                        {c.label}
                      </NavLink>
                    ))}
                  </div>
                ) : (
                  <NavLink key={item.to} to={item.to!} className="block px-2 py-2.5 text-[14px] font-medium text-[var(--text)] hover:text-[var(--blue)] border-b border-[var(--border)] last:border-b-0">
                    {item.label}
                  </NavLink>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
