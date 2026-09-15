import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  ClipboardList, Radio, ShieldAlert, BarChart3, FolderOpen, ChevronLeft, ChevronRight, ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import { aboutContent, whatWeDo, type WhatWeDoCard } from "../../mock/content";
import { WellFieldViz } from "./WellFieldViz";

const icons: Record<string, LucideIcon> = { ClipboardList, Radio, ShieldAlert, BarChart3, FolderOpen };

const CARD_W = 210;
const GAP = 18;
const STRIDE = CARD_W + GAP;
const ACTIVE_H = 270;
const IDLE_H = 190;
const TRACK_COLOR = "#EDEDED";

/**
 * Card-swipe carousel — spotlight card design: the active card is a large
 * white card with a crisp black border and full-colour icon/copy, floating
 * above a light-gray "track" of ghosted, barely-legible neighbour cards.
 * Clicking a ghosted neighbour swipes it into focus.
 */
const CardView: React.FC<{ data: WhatWeDoCard; active: boolean; onSelect: () => void }> = ({ data, active, onSelect }) => {
  const Icon = icons[data.icon] ?? Radio;

  const inner = (
    <>
      <span
        className="w-14 h-14 grid place-items-center rounded-lg transition-colors duration-300"
        style={{ background: active ? data.accent : "#D9D9D9", color: "#ffffff" }}
      >
        <Icon style={{ width: 26, height: 26 }} />
      </span>
      <h3
        className="mt-5 text-[21px] font-bold tracking-tight leading-tight transition-colors duration-300"
        style={{ color: active ? "#111827" : "#B9B9B9" }}
      >
        {data.title}
      </h3>
      <p
        className="mt-2.5 text-[13.5px] leading-snug max-w-[210px] transition-colors duration-300"
        style={{ color: active ? "#4B5563" : "#C7C7C7" }}
      >
        {data.desc}
      </p>
      {active && (
        <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold" style={{ color: "var(--blue)" }}>
          Explore <ArrowUpRight className="w-4 h-4" />
        </span>
      )}
    </>
  );

  const cardStyle: React.CSSProperties = {
    width: CARD_W,
    height: active ? ACTIVE_H : IDLE_H,
    transition: "height 550ms cubic-bezier(0.22,1,0.36,1), background-color 350ms ease, border-color 350ms ease",
    background: active ? "#ffffff" : TRACK_COLOR,
    border: active ? "2px solid #111827" : "1px solid transparent",
  };

  if (active) {
    return (
      <NavLink to={data.to} className="relative shrink-0 flex flex-col items-start p-7 rounded-md" style={cardStyle}>
        {inner}
      </NavLink>
    );
  }
  return (
    <button type="button" tabIndex={-1} onClick={onSelect}
      className="relative shrink-0 flex flex-col items-start text-left p-7 rounded-md cursor-pointer" style={cardStyle}>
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

            <div className="relative mt-8 outline-none flex items-center gap-3" tabIndex={0} onKeyDown={onKey} role="group" aria-label="What we do">
              <button onClick={() => step(-1)} aria-label="Previous"
                className="shrink-0 z-20 w-11 h-11 grid place-items-center rounded-md text-white shadow-md transition-transform duration-150 hover:scale-105 cursor-pointer"
                style={{ background: "var(--orange)" }}>
                <ChevronLeft style={{ width: 20, height: 20 }} />
              </button>

              <div ref={stageRef} className="relative flex-1 overflow-x-hidden">
                {/* decorative track — same fill as idle cards, so the gaps between
                    them read as one continuous light-gray tray behind the spotlight card */}
                <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 rounded-md" style={{ height: IDLE_H, background: TRACK_COLOR }} />
                <div
                  className="relative flex items-center"
                  onTransitionEnd={onEnd}
                  style={{
                    gap: GAP,
                    transform: `translateX(${offset}px)`,
                    transition: anim ? "transform 550ms cubic-bezier(0.22,1,0.36,1)" : "none",
                    willChange: "transform",
                  }}
                >
                  {items.map((c, j) => (
                    <CardView key={j} data={c} active={j === pos} onSelect={() => goTo(j % n)} />
                  ))}
                </div>
              </div>

              <button onClick={() => step(1)} aria-label="Next"
                className="shrink-0 z-20 w-11 h-11 grid place-items-center rounded-md text-white shadow-md transition-transform duration-150 hover:scale-105 cursor-pointer"
                style={{ background: "var(--orange)" }}>
                <ChevronRight style={{ width: 20, height: 20 }} />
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
