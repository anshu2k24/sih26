import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  ClipboardList, Radio, ShieldAlert, BarChart3, FolderOpen, ChevronLeft, ChevronRight, ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import { aboutContent, whatWeDo, type WhatWeDoCard } from "../../mock/content";
import { WellFieldViz } from "./WellFieldViz";

const icons: Record<string, LucideIcon> = { ClipboardList, Radio, ShieldAlert, BarChart3, FolderOpen };

const CARD_W = 182;
const GAP = 14;
const STRIDE = CARD_W + GAP;

const tint = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

const CardView: React.FC<{ data: WhatWeDoCard; active: boolean; onSelect: () => void }> = ({ data, active, onSelect }) => {
  const Icon = icons[data.icon] ?? Radio;
  const inner = (
    <>
      <span className="absolute top-0 left-0 right-0 h-[3px] rounded-t-md" style={{ background: data.accent, opacity: active ? 1 : 0.6 }} />
      <span
        className="w-9 h-9 grid place-items-center rounded-md border transition-colors duration-300"
        style={
          active
            ? { background: data.accent, borderColor: data.accent, color: "#ffffff", boxShadow: `0 6px 16px ${tint(data.accent, 0.35)}` }
            : { background: tint(data.accent, 0.14), borderColor: tint(data.accent, 0.3), color: data.accent }
        }
      >
        <Icon style={{ width: 17, height: 17 }} />
      </span>
      <h3 className="font-serif-pro mt-3 text-[15px] font-semibold text-[var(--text)] tracking-tight leading-snug">{data.title}</h3>
      <p className="mt-1.5 text-[12px] leading-snug text-[var(--text-muted)]">{data.desc}</p>
      <span className="mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold transition-opacity duration-300"
        style={{ color: data.accent, opacity: active ? 1 : 0 }}>
        Explore <ArrowUpRight className="w-3.5 h-3.5" />
      </span>
    </>
  );

  const cardStyle: React.CSSProperties = {
    width: CARD_W,
    transform: active ? "scale(1.18) translateY(-10px)" : "scale(0.78)",
    opacity: active ? 1 : 0.38,
    transition: "transform 560ms cubic-bezier(0.34,1.56,0.64,1), opacity 420ms ease, box-shadow 420ms ease",
    boxShadow: active ? `0 20px 46px ${tint(data.accent, 0.2)}` : "none",
    borderColor: active ? tint(data.accent, 0.4) : "var(--border)",
  };

  if (active) {
    return (
      <NavLink to={data.to} className="relative shrink-0 block bg-white border rounded-md p-4" style={cardStyle}>
        {inner}
      </NavLink>
    );
  }
  return (
    <button type="button" tabIndex={-1} onClick={onSelect}
      className="relative shrink-0 block text-left bg-white border rounded-md p-4 cursor-pointer" style={cardStyle}>
      {inner}
    </button>
  );
};

export const PlatformOverview: React.FC = () => {
  const n = whatWeDo.length;
  // Tripled track for seamless looping; rest in the middle copy.
  const items = [...whatWeDo, ...whatWeDo, ...whatWeDo];
  const [pos, setPos] = useState(n);
  const [anim, setAnim] = useState(true);
  const [stageW, setStageW] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);

  const measure = useCallback(() => {
    const el = stageRef.current;
    if (el && el.clientWidth) setStageW(el.clientWidth);
  }, []);

  useLayoutEffect(() => {
    measure();
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [measure]);

  // re-enable transition on the frame after a silent snap
  useEffect(() => {
    if (anim) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnim(true)));
    return () => cancelAnimationFrame(id);
  }, [anim]);

  const realIndex = ((pos % n) + n) % n;
  const step = useCallback((d: number) => { measure(); setPos((p) => p + d); }, [measure]);
  const goTo = useCallback((i: number) => {
    measure();
    let d = i - (((pos % n) + n) % n);
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    setPos((p) => p + d);
  }, [pos, n, measure]);

  const onEnd = (e: React.TransitionEvent) => {
    if (e.target !== e.currentTarget) return; // ignore bubbled card transitions
    if (pos < n) { setAnim(false); setPos((p) => p + n); }
    else if (pos >= 2 * n) { setAnim(false); setPos((p) => p - n); }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
  };

  const offset = stageW ? stageW / 2 - (pos * STRIDE + CARD_W / 2) : 0;
  const activeAccent = whatWeDo[realIndex].accent;

  return (
    <section className="bg-gradient-to-b from-[#f8f6f0] to-[#f3f0e8] border-y border-[#e9e4d8]">
      <div className="max-w-[1600px] mx-auto px-6 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* LEFT — interactive oil-field visualization */}
          <div className="lg:col-span-7">
            <WellFieldViz />
          </div>

          {/* RIGHT — What We Do heading + compact carousel */}
          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--orange)] mb-3">{aboutContent.eyebrow}</div>
            <h2 className="text-[26px] sm:text-[30px] font-bold text-[var(--navy)] tracking-tight leading-[1.2]">
              {aboutContent.title}
            </h2>
            <p className="mt-3 text-[14px] text-[var(--text-muted)] leading-relaxed max-w-md">
              Integrated intelligence across the well lifecycle to improve decisions, reduce risk and maximise performance.
            </p>

            <div className="relative mt-8 outline-none" tabIndex={0} onKeyDown={onKey} role="group" aria-label="What we do">
              <button onClick={() => step(-1)} aria-label="Previous"
                className="absolute -left-1 top-1/2 -translate-y-1/2 z-20 w-9 h-9 grid place-items-center rounded-full bg-[var(--navy)] text-white border-2 border-[var(--orange)]/40 shadow-md hover:bg-[var(--orange)] hover:border-[var(--orange)] transition-colors cursor-pointer">
                <ChevronLeft style={{ width: 18, height: 18 }} />
              </button>

              <div ref={stageRef} className="overflow-hidden mx-0" style={{ paddingTop: 16, paddingBottom: 6 }}>
                <div
                  className="flex items-center"
                  onTransitionEnd={onEnd}
                  style={{
                    gap: GAP,
                    transform: `translateX(${offset}px)`,
                    transition: anim ? "transform 620ms cubic-bezier(0.25,0.8,0.3,1)" : "none",
                    willChange: "transform",
                  }}
                >
                  {items.map((c, j) => (
                    <CardView key={j} data={c} active={j === pos} onSelect={() => goTo(j % n)} />
                  ))}
                </div>
              </div>

              <button onClick={() => step(1)} aria-label="Next"
                className="absolute -right-1 top-1/2 -translate-y-1/2 z-20 w-9 h-9 grid place-items-center rounded-full bg-[var(--navy)] text-white border-2 border-[var(--orange)]/40 shadow-md hover:bg-[var(--orange)] hover:border-[var(--orange)] transition-colors cursor-pointer">
                <ChevronRight style={{ width: 18, height: 18 }} />
              </button>
            </div>

            <div className="mt-6 flex items-center gap-2.5">
              {whatWeDo.map((c, i) => (
                <button key={c.key} onClick={() => goTo(i)} aria-label={`Go to ${c.title}`} aria-current={i === realIndex}
                  className="rounded-full transition-all duration-300"
                  style={{ width: i === realIndex ? 24 : 8, height: 8, background: i === realIndex ? activeAccent : "#c7d0dc" }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
