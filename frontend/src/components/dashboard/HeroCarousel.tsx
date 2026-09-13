import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { heroSlides, type BadgeTone } from "../../mock/carousel";

const dotColor: Record<BadgeTone, string> = { live: "#34d399", amber: "#fbbf24", critical: "#f87171" };

const Badge: React.FC<{ label: string; tone: BadgeTone }> = ({ label, tone }) => (
  <div className="inline-flex items-center gap-2 mb-4 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/90 bg-black/35 backdrop-blur-[3px] border border-white/10 px-3 py-1.5 rounded">
    <span className="w-1.5 h-1.5 rounded-full oris-pulse" style={{ background: dotColor[tone] }} />
    {label}
  </div>
);


export const HeroCarousel: React.FC = () => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = heroSlides.length;
  const multi = count > 1;

  const go = useCallback((n: number) => setIndex(((n % count) + count) % count), [count]);
  const prev = useCallback(() => go(index - 1), [go, index]);
  const next = useCallback(() => go(index + 1), [go, index]);

  useEffect(() => {
    if (!multi || paused) return;
    const id = setInterval(() => setIndex((v) => (v + 1) % count), 6500);
    return () => clearInterval(id);
  }, [multi, paused, count]);

  const onKey = (e: React.KeyboardEvent) => {
    if (!multi) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    if (e.key === "ArrowRight") { e.preventDefault(); next(); }
  };

  return (
    <section
      className="relative w-full overflow-hidden bg-[var(--navy)] outline-none"
      style={{ height: "clamp(720px, 90vh, 950px)" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKey}
      tabIndex={multi ? 0 : -1}
      aria-roledescription="carousel"
      aria-label="Drilling operations imagery"
    >
      {/* Sliding track — image + text move together */}
      <div
        className="flex h-full transition-transform duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]"
        style={{ width: `${count * 100}%`, transform: `translateX(-${index * (100 / count)}%)` }}
      >
        {heroSlides.map((s) => (
          <div
            key={s.id}
            className="relative h-full bg-cover bg-center"
            style={{ width: `${100 / count}%`, backgroundImage: `url("${s.image}")` }}
          >
            {/* Layered scrims: bottom-weighted for text legibility */}
            <div className="absolute inset-0" style={{
              background: "linear-gradient(180deg, rgba(9,22,42,0.30) 0%, transparent 22%, transparent 50%, rgba(9,22,42,0.78) 100%)",
            }} />
            <div className="absolute inset-0" style={{
              background: "linear-gradient(90deg, rgba(9,22,42,0.55) 0%, rgba(9,22,42,0.12) 45%, transparent 72%)",
            }} />

            {/* Slide-specific information (bottom-left) */}
            <div className="absolute inset-x-0 bottom-0">
              <div className="max-w-[1400px] mx-auto pl-14 sm:pl-20 pr-8 pb-16">
                <div className="max-w-2xl">
                  <Badge label={s.badge} tone={s.badgeTone} />
                  <h1 className="font-headline text-white font-bold leading-[0.9] text-[42px] sm:text-[56px] lg:text-[64px] max-w-[15ch] [text-shadow:0_2px_22px_rgba(0,0,0,0.55)]">
                    {s.title}
                  </h1>
                  <p className="mt-4 text-white/85 text-[15px] sm:text-[16px] font-medium max-w-xl [text-shadow:0_1px_12px_rgba(0,0,0,0.6)]">
                    {s.description}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Top framing row */}
      <div className="absolute top-6 left-0 right-0 z-20 pointer-events-none">
        <div className="max-w-[1400px] mx-auto px-8 flex items-center justify-between">
          <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-white/75">
            Drilling Intelligence &amp; Well Monitoring
          </div>
          <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-white/85 bg-black/25 backdrop-blur-[2px] px-3 py-1.5 rounded">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 oris-pulse" />
            TELEMETRY LIVE · 1 Hz
          </div>
        </div>
      </div>

      {/* Controls */}
      {multi && (
        <>
          <button
            onClick={prev}
            aria-label="Previous slide"
            className="group absolute left-5 top-1/2 -translate-y-1/2 z-30 w-12 h-12 grid place-items-center rounded-full bg-black/25 hover:bg-black/50 text-white backdrop-blur-[2px] border border-white/15 transition-all"
          >
            <ChevronLeft className="w-5 h-5 transition-transform group-hover:-translate-x-0.5" />
          </button>
          <button
            onClick={next}
            aria-label="Next slide"
            className="group absolute right-5 top-1/2 -translate-y-1/2 z-30 w-12 h-12 grid place-items-center rounded-full bg-black/25 hover:bg-black/50 text-white backdrop-blur-[2px] border border-white/15 transition-all"
          >
            <ChevronRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
          </button>

          {/* Pagination */}
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5">
            {heroSlides.map((s, i) => (
              <button
                key={s.id}
                onClick={() => go(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                className="transition-all rounded-full"
                style={{
                  width: i === index ? 26 : 8,
                  height: 8,
                  background: i === index ? "#ffffff" : "rgba(255,255,255,0.45)",
                }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};
