import React, { useEffect, useRef, useState } from "react";

/**
 * Interactive oil-field visualization.
 * Uses /3d visual.png as the field texture and drives a continuous, eased
 * "camera" (translate + scale) that travels toward the well nearest the cursor,
 * focusing it with a vignette, highlight ring and a live glass info panel.
 * No 3D library — rAF + CSS transforms only.
 */

type Status = "normal" | "critical";
interface Well {
  id: string;
  x: number; // normalized position in the image (0..1)
  y: number;
  status: Status;
  normal?: { depth: string; pressure: string; production: string };
  critical?: { issue: string; value: string; delta: string; risk: string };
}

const WELLS: Well[] = [
  { id: "WELL-01", x: 0.205, y: 0.225, status: "normal", normal: { depth: "3,180 m", pressure: "138 PSI", production: "452 BOPD" } },
  { id: "WELL-07", x: 0.708, y: 0.305, status: "normal", normal: { depth: "3,050 m", pressure: "133 PSI", production: "438 BOPD" } },
  { id: "WELL-02", x: 0.198, y: 0.470, status: "normal", normal: { depth: "3,420 m", pressure: "142 PSI", production: "486 BOPD" } },
  { id: "WELL-03", x: 0.622, y: 0.492, status: "normal", normal: { depth: "2,960 m", pressure: "129 PSI", production: "401 BOPD" } },
  { id: "WELL-04", x: 0.452, y: 0.560, status: "critical", critical: { issue: "Pressure Anomaly", value: "184 PSI", delta: "↑ 52%", risk: "87" } },
  { id: "WELL-05", x: 0.205, y: 0.775, status: "normal", normal: { depth: "3,540 m", pressure: "147 PSI", production: "503 BOPD" } },
  { id: "WELL-06", x: 0.660, y: 0.775, status: "normal", normal: { depth: "3,300 m", pressure: "140 PSI", production: "472 BOPD" } },
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const WellFieldViz: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const cursor = useRef({ x: 0.5, y: 0.5, inside: false });

  // current + target camera state
  const cam = useRef({ x: 0, y: 0, z: 1.06, focus: 0 });
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const vp = viewportRef.current!;
    const camEl = camRef.current!;
    const panelEl = panelRef.current;
    const vignetteEl = vignetteRef.current!;

    const tick = () => {
      const W = vp.clientWidth || 1;
      const H = vp.clientHeight || 1;
      const active = activeRef.current ? WELLS.find((w) => w.id === activeRef.current) ?? null : null;

      // target camera
      let tz: number, tx: number, ty: number, tfocus: number;
      if (active) {
        tz = 1.72;
        tx = -tz * (active.x - 0.5) * W;
        ty = -tz * (active.y - 0.5) * H;
        tfocus = 1;
      } else {
        tz = 1.06;
        const mx = cursor.current.inside ? cursor.current.x : 0.5;
        const my = cursor.current.inside ? cursor.current.y : 0.5;
        tx = -(mx - 0.5) * 34;
        ty = -(my - 0.5) * 24;
        tfocus = 0;
      }

      const s = 0.09; // easing
      cam.current.z = lerp(cam.current.z, tz, s);
      cam.current.x = lerp(cam.current.x, tx, s);
      cam.current.y = lerp(cam.current.y, ty, s);
      cam.current.focus = lerp(cam.current.focus, tfocus, s);

      const { x, y, z, focus } = cam.current;
      camEl.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${z.toFixed(4)})`;
      vignetteEl.style.opacity = (focus * 0.6).toFixed(3);

      // position info panel at active well's live screen position
      if (panelEl && active) {
        const sx = W / 2 + z * (active.x * W - W / 2) + x;
        const sy = H / 2 + z * (active.y * H - H / 2) + y;
        let px = sx + 26;
        let py = sy - 30;
        px = Math.min(Math.max(px, 12), W - 232);
        py = Math.min(Math.max(py, 12), H - 150);
        panelEl.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
        panelEl.style.opacity = focus.toFixed(3);
      } else if (panelEl) {
        panelEl.style.opacity = "0";
      }

      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const onMove = (e: React.MouseEvent) => {
    const vp = viewportRef.current!;
    const r = vp.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width;
    const my = (e.clientY - r.top) / r.height;
    cursor.current = { x: mx, y: my, inside: true };

    // nearest well in overview space (stable reference), within threshold
    const aspect = r.height / r.width;
    let best: string | null = null;
    let bestD = 0.13; // normalized threshold
    for (const w of WELLS) {
      const dx = mx - w.x;
      const dy = (my - w.y) * aspect;
      const d = Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; best = w.id; }
    }
    if (best !== activeRef.current) { activeRef.current = best; setActiveId(best); }
  };

  const onLeave = () => {
    cursor.current.inside = false;
    activeRef.current = null;
    setActiveId(null);
  };

  const activeWell = activeId ? WELLS.find((w) => w.id === activeId) ?? null : null;

  return (
    <div
      ref={viewportRef}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className="relative w-full h-[380px] sm:h-[460px] lg:h-[560px] overflow-hidden rounded-xl border border-[#12314e] bg-[#07121f] shadow-[0_20px_50px_rgba(8,20,40,0.35)] cursor-crosshair"
    >
      {/* Camera layer (image + rings move together) */}
      <div ref={camRef} className="absolute inset-0 will-change-transform" style={{ transformOrigin: "50% 50%" }}>
        <img src="/3d%20visual.png" alt="Offshore oil field — interactive well map" draggable={false} className="w-full h-full object-cover select-none" />

        {/* highlight rings per well */}
        {WELLS.map((w) => {
          const isActive = w.id === activeId;
          const isCrit = w.status === "critical";
          return (
            <div key={w.id} className="absolute" style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, transform: "translate(-50%,-50%)" }}>
              <span
                className={"block rounded-full transition-all duration-300 " + (isCrit ? "oris-pulse" : "")}
                style={{
                  width: isActive ? 54 : 30,
                  height: isActive ? 54 : 30,
                  border: `2px solid ${isCrit ? "rgba(239,68,68,0.9)" : "rgba(52,211,153,0.85)"}`,
                  boxShadow: isActive
                    ? `0 0 22px ${isCrit ? "rgba(239,68,68,0.55)" : "rgba(52,211,153,0.5)"}`
                    : "none",
                  opacity: isActive ? 1 : 0.0,
                }}
              />
            </div>
          );
        })}

        {/* focus vignette */}
        <div ref={vignetteRef} className="absolute inset-0 pointer-events-none" style={{ opacity: 0, background: "radial-gradient(circle at 50% 50%, transparent 22%, rgba(4,10,20,0.72) 72%)" }} />
      </div>

      {/* ---- Overlay UI (not transformed) ---- */}

      {/* status chip */}
      <div className="absolute left-4 bottom-4 z-10 flex items-center gap-4 rounded-lg px-4 py-2.5 text-white"
        style={{ background: "rgba(6,15,25,0.78)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="text-[13px] font-bold tabular-nums">7</span>
          <span className="text-[11px] text-white/60">Active Wells</span>
        </div>
        <span className="w-px h-5 bg-white/10" />
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-red-500 oris-pulse" />
          <span className="text-[13px] font-bold tabular-nums">1</span>
          <span className="text-[11px] text-white/60">Critical Alert</span>
        </div>
        <span className="w-px h-5 bg-white/10" />
        <div>
          <span className="text-[13px] font-bold tabular-nums">3,420</span>
          <span className="text-[10px] text-white/50 ml-1">BOPD</span>
          <span className="text-[11px] text-emerald-400 ml-2">↑ 2.4%</span>
        </div>
      </div>

      {/* hint */}
      <div className="absolute left-4 top-4 z-10 text-[11px] font-medium text-white/70 tracking-wide">
        Hover to explore the field
      </div>

      {/* live info panel */}
      <div
        ref={panelRef}
        className="absolute top-0 left-0 z-20 w-[216px] pointer-events-none rounded-lg p-3.5"
        style={{
          opacity: 0,
          transition: "opacity 200ms ease",
          background: "rgba(6,15,25,0.86)",
          backdropFilter: "blur(10px)",
          border: `1px solid ${activeWell?.status === "critical" ? "rgba(239,68,68,0.45)" : "rgba(52,211,153,0.35)"}`,
          boxShadow: "0 16px 40px rgba(0,0,0,0.45)",
        }}
      >
        {activeWell && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-bold text-white tracking-wide">{activeWell.id}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                style={activeWell.status === "critical"
                  ? { color: "#fca5a5", background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.4)" }
                  : { color: "#6ee7b7", background: "rgba(16,185,129,0.14)", border: "1px solid rgba(16,185,129,0.4)" }}>
                {activeWell.status}
              </span>
            </div>
            <div className="mt-2.5 space-y-1.5">
              {activeWell.status === "critical" && activeWell.critical ? (
                <>
                  <div className="text-[12px] text-white/85 font-medium">{activeWell.critical.issue}</div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[18px] font-bold text-white tabular-nums">{activeWell.critical.value}</span>
                    <span className="text-[12px] font-semibold text-red-400">{activeWell.critical.delta}</span>
                  </div>
                  <div className="text-[11px] text-white/60">Risk Score <span className="text-red-400 font-bold">{activeWell.critical.risk}</span></div>
                </>
              ) : activeWell.normal ? (
                <div className="grid grid-cols-1 gap-1 text-[11.5px]">
                  <Row k="Depth" v={activeWell.normal.depth} />
                  <Row k="Pressure" v={activeWell.normal.pressure} />
                  <Row k="Production" v={activeWell.normal.production} />
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const Row: React.FC<{ k: string; v: string }> = ({ k, v }) => (
  <div className="flex items-center justify-between">
    <span className="text-white/55">{k}</span>
    <span className="text-white font-semibold tabular-nums">{v}</span>
  </div>
);
