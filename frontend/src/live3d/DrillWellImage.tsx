import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TARGET_DEPTH, riskColor, type HistoricalRisk } from "./drillingModel";
import { riskKey } from "./useDrillingSimulation";

/**
 * Image-based well visualization. Uses the realistic "3d well no rod" geological
 * cutaway as the backdrop and overlays the FUNCTIONING drill: the string extends
 * from the surface down to `depthRef` (updated every frame — no React re-render,
 * same depth logic/cadence as before), with the tracking depth pill, fixed depth
 * scale, target depth and historical risk markers.
 *
 * The stage fills the ENTIRE container (no letterboxing / side margins) using a
 * manually-computed "cover" crop: the square source image is scaled up until it
 * fills the container in the constrained dimension, and any excess is cropped —
 * biased vertically so the whole rig→target-depth range always stays visible.
 * Every overlay is placed by converting its (fx, fy) fraction of the SOURCE
 * image into on-screen pixels via that same transform, so nothing drifts when
 * the panel resizes. Only `top`/`height` (which depend on the live depth) are
 * mutated per animation frame via refs — everything resize-driven is a plain
 * derived value recomputed when the `cover` state changes (i.e. on resize).
 */

const NATURAL_SIZE = 1254; // "3d well no rod.png" is a 1254×1254 square image

// Depth axis calibrated to the SOURCE image (fractions of its own square size).
const Y_TOP = 0.30;   // 0 m — surface, just under the rig
const Y_BOT = 0.885;  // TARGET_DEPTH — block bottom
const X_WELL = 0.492; // wellbore horizontal position
const yFrac = (d: number) => Y_TOP + (d / TARGET_DEPTH) * (Y_BOT - Y_TOP);

// The rig's mast/antenna reaches almost to the very top of the source image
// (measured ≈1.9% down) — this (not Y_TOP, which only calibrates the DEPTH
// axis) is the true boundary that must never be cropped so the full rig stays
// visible. Margins are kept minimal so the well fills as much width as the
// panel's aspect ratio allows without cutting into the rig or target depth.
const SCENE_TOP = 0.018;
const PAD_TOP = 0.006;
// Bottom pad gives the current-depth pill room to render without clipping
// when drilling nears target depth (it's vertically centered on its anchor).
const PAD_BOTTOM = 0.03;

// Drill string thickness, as a fraction of the rendered image size (unchanged
// proportion from the previous version).
const STRING_W_FRAC = 0.015;
// Bit SVG: its steel-collar top spans x∈[38,62] of a 100-wide viewBox (24
// units) — sizing the SVG by this multiplier makes that segment exactly as
// wide as the string, so the two connect with no visible seam.
const BIT_SVG_WIDTH_MULT = 100 / 24;
const BIT_SVG_ASPECT = 150 / 100;

interface Cover { scale: number; offsetX: number; offsetY: number; cw: number; ch: number }

/**
 * "object-fit: cover" math, biased so the FULL rig-to-target-depth range
 * [SCENE_TOP-pad, Y_BOT+pad] always stays visible — even if that means not
 * filling every last pixel of width. Filling the width is only attempted when
 * it doesn't require cropping into that essential range; otherwise the zoom
 * backs off just enough to keep the whole scene (rig included) in frame.
 */
function computeCover(cw: number, ch: number): Cover {
  if (!cw || !ch) return { scale: 1, offsetX: 0, offsetY: 0, cw: 0, ch: 0 };
  const scaleW = cw / NATURAL_SIZE;
  const scaleH = ch / NATURAL_SIZE;
  let offsetX: number, offsetY: number, scale: number;

  if (scaleW >= scaleH) {
    // Wide panel (the common case): default is to fill the width, which
    // crops vertically — but never past the essential [visTop, visBot] range.
    const visTop = Math.max(0, SCENE_TOP - PAD_TOP);
    const visBot = Math.min(1, Y_BOT + PAD_BOTTOM);
    const essential = visBot - visTop;

    scale = scaleW;
    let dispSize = NATURAL_SIZE * scale;
    let windowFrac = ch / dispSize;
    if (windowFrac < essential) {
      // Filling the width would cut into the rig or the target-depth area —
      // back off the zoom to just fit the essential range (never zoom out
      // further than a plain "contain" fit, i.e. scale never below scaleH).
      const requiredScale = ch / (essential * NATURAL_SIZE);
      scale = Math.max(scaleH, requiredScale);
      dispSize = NATURAL_SIZE * scale;
      windowFrac = ch / dispSize;
    }
    offsetX = (cw - dispSize) / 2;
    if (windowFrac < 1) {
      let winStart = visTop - (windowFrac - essential) / 2;
      winStart = Math.max(0, Math.min(1 - windowFrac, winStart));
      offsetY = -winStart * dispSize;
    } else {
      offsetY = (ch - dispSize) / 2;
    }
  } else {
    // Tall/narrow panel → fill height (shows the full scene vertically with
    // zero crop) and center-crop the sides; the wellbore (X_WELL≈0.49) is
    // already near-center, so this never risks cropping it out.
    scale = scaleH;
    const dispSize = NATURAL_SIZE * scale;
    offsetX = (cw - dispSize) / 2;
    offsetY = (ch - dispSize) / 2;
  }
  return { scale, offsetX, offsetY, cw, ch };
}

/** Small, crisp, scalable drill-bit graphic: steel collar → gold multi-cone body with dark cutters. */
const DrillBitVisual: React.FC = () => (
  <svg viewBox="0 0 100 150" width="100%" height="100%" style={{ display: "block", overflow: "visible" }}>
    <defs>
      <linearGradient id="oris-bit-steel" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#eef2f6" />
        <stop offset="20%" stopColor="#c7d0d9" />
        <stop offset="48%" stopColor="#8b96a3" />
        <stop offset="74%" stopColor="#5a6470" />
        <stop offset="100%" stopColor="#373f48" />
      </linearGradient>
      <linearGradient id="oris-bit-gold" x1="0.15" y1="0" x2="0.9" y2="1">
        <stop offset="0%" stopColor="#f6dd93" />
        <stop offset="22%" stopColor="#e0b04b" />
        <stop offset="50%" stopColor="#b8862c" />
        <stop offset="74%" stopColor="#8a611c" />
        <stop offset="100%" stopColor="#583c10" />
      </linearGradient>
      <radialGradient id="oris-bit-cutter" cx="35%" cy="28%" r="80%">
        <stop offset="0%" stopColor="#4d4d4d" />
        <stop offset="55%" stopColor="#1b1b1b" />
        <stop offset="100%" stopColor="#040404" />
      </radialGradient>
    </defs>

    {/* steel tool-joint / collar — continues the string, flares slightly */}
    <path d="M38,0 L62,0 L70,14 L72,27 L28,27 L30,14 Z" fill="url(#oris-bit-steel)" stroke="#232a32" strokeWidth="0.7" />
    <line x1="30" y1="13" x2="70" y2="13" stroke="#232a32" strokeOpacity="0.55" strokeWidth="0.8" />
    <circle cx="42" cy="9" r="2.6" fill="#12161a" />
    <circle cx="58" cy="9" r="2.6" fill="#12161a" />

    {/* gold multi-cone cutting body */}
    <path
      d="M28,27 C12,43 8,65 16,85 C22,101 34,115 50,127 C66,115 78,101 84,85 C92,65 88,43 72,27 Z"
      fill="url(#oris-bit-gold)" stroke="#3a2809" strokeWidth="0.7"
    />
    {/* lobe separators — suggest the 3-cone structure */}
    <path d="M43,29 C34,51 34,81 46,109" fill="none" stroke="#3a2809" strokeOpacity="0.5" strokeWidth="1.1" />
    <path d="M57,29 C66,51 66,81 54,109" fill="none" stroke="#3a2809" strokeOpacity="0.5" strokeWidth="1.1" />
    {/* highlight sheen */}
    <ellipse cx="38" cy="50" rx="10" ry="23" fill="#ffe9b0" opacity="0.3" />

    {/* tungsten-carbide cutter studs */}
    {[
      [36, 41], [50, 37], [64, 41],
      [28, 59], [44, 59], [58, 59], [72, 59],
      [24, 77], [40, 81], [52, 87], [64, 81], [76, 77],
      [34, 99], [50, 109], [66, 99],
    ].map(([cx, cy], i) => (
      <circle key={i} cx={cx} cy={cy} r={i % 4 === 0 ? 3.4 : 2.5} fill="url(#oris-bit-cutter)" stroke="#000" strokeWidth="0.3" />
    ))}

    {/* bottom nozzle throat */}
    <ellipse cx="50" cy="125" rx="6" ry="3" fill="#241a08" opacity="0.75" />
  </svg>
);

export const DrillWellImage: React.FC<{
  depthRef: React.MutableRefObject<number>;
  speedRef?: React.MutableRefObject<number>;
  playing?: boolean;
  risks: HistoricalRisk[];
  addressedIds: Set<string>;
}> = ({ depthRef, speedRef, playing = true, risks, addressedIds }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const stringRef = useRef<HTMLDivElement>(null);
  const bitBoxRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const pillTextRef = useRef<HTMLDivElement>(null);
  const pillSubRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [cover, setCover] = useState<Cover>({ scale: 1, offsetX: 0, offsetY: 0, cw: 0, ch: 0 });
  const coverRef = useRef(cover);

  useEffect(() => { coverRef.current = cover; }, [cover]);

  // Recompute the cover-crop transform whenever the panel resizes.
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setCover(computeCover(r.width, r.height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Depth-driven animation — SAME rAF loop, SAME depthRef read every frame,
  // SAME yFrac mapping as before. Only the coordinate system (px via the
  // cover transform) changed; the drilling logic itself is untouched.
  const lastText = useRef(0);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const c = coverRef.current;
      if (c.cw) {
        const depth = depthRef.current;
        const yf = yFrac(depth);
        const topPx = c.offsetY + Y_TOP * NATURAL_SIZE * c.scale;
        const curYPx = c.offsetY + yf * NATURAL_SIZE * c.scale;
        const now = performance.now();
        const spd = speedRef?.current || 50;

        if (stringRef.current) {
          stringRef.current.style.height = `${Math.max(0, curYPx - topPx)}px`;
          if (playing) {
            const sheenPos = (now * 0.04 * spd) % 200;
            stringRef.current.style.backgroundPosition = `${sheenPos}% 0%`;
          }
        }
        if (bitBoxRef.current) {
          bitBoxRef.current.style.top = `${curYPx - 1}px`; // 1px overlap → seamless
          if (playing) {
            const vib = Math.sin(now * 0.04 * Math.min(spd, 50)) * (spd >= 50 ? 1.2 : spd >= 10 ? 0.8 : 0.4);
            bitBoxRef.current.style.transform = `translateX(calc(-50% + ${vib.toFixed(2)}px))`;
          } else {
            bitBoxRef.current.style.transform = "translateX(-50%)";
          }
        }
        if (pillRef.current) pillRef.current.style.top = `${curYPx}px`;
        if (pillTextRef.current && now - lastText.current > 50) {
          lastText.current = now;
          pillTextRef.current.textContent = `${depth.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
          if (pillSubRef.current) {
            pillSubRef.current.textContent = playing ? `· ${spd}x SPEED` : `· PAUSED`;
            pillSubRef.current.style.color = playing ? (spd === 50 ? "#93c5fd" : spd === 10 ? "#6ee7b7" : "#fde047") : "#fca5a5";
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [depthRef, speedRef, playing]);

  const ticks = useMemo(() => {
    const t: number[] = [];
    for (let d = 0; d <= TARGET_DEPTH; d += 500) t.push(d);
    return t;
  }, []);

  const ready = cover.cw > 0;
  const ptX = (fx: number) => cover.offsetX + fx * NATURAL_SIZE * cover.scale;
  const ptY = (fy: number) => cover.offsetY + fy * NATURAL_SIZE * cover.scale;

  // Resize-driven (not depth-driven) layout — cheap, recomputed only when `cover` changes.
  const xPx = ptX(X_WELL);
  const stringWidthPx = STRING_W_FRAC * NATURAL_SIZE * cover.scale;
  const stringTopPx = ptY(Y_TOP);
  const bitWidthPx = stringWidthPx * BIT_SVG_WIDTH_MULT;
  const bitHeightPx = bitWidthPx * BIT_SVG_ASPECT;

  return (
    <div ref={stageRef} className="relative w-full h-full overflow-hidden" style={{ background: "linear-gradient(180deg, #7bb5ec 0%, #bcd8ef 55%, #dfe8f1 100%)" }}>
      {ready && (
        <>
          <img
            src="/3d%20well%20no%20rod.png"
            alt="Geological well cutaway"
            className="absolute select-none"
            draggable={false}
            style={{ left: cover.offsetX, top: cover.offsetY, width: NATURAL_SIZE * cover.scale, height: NATURAL_SIZE * cover.scale }}
          />

          {/* drilled string in the wellbore (metallic) — top/height alone are depth-driven */}
          <div
            ref={stringRef}
            className="absolute z-10 pointer-events-none"
            style={{
              left: xPx, width: stringWidthPx, top: stringTopPx,
              transform: "translateX(-50%)", borderRadius: 2,
              background: "linear-gradient(90deg,#6b7482 0%,#aeb8c2 24%,#eef2f6 47%,#c7d0d8 63%,#7d8794 100%)",
              backgroundSize: "200% 100%",
              boxShadow: "0 0 5px rgba(0,0,0,0.45)",
            }}
          />

          {/* drill bit — steel collar + gold multi-cone body, attached seamlessly to the string */}
          <div
            ref={bitBoxRef}
            className="absolute z-10 pointer-events-none"
            style={{ left: xPx, width: bitWidthPx, height: bitHeightPx, transform: "translateX(-50%)" }}
          >
            <DrillBitVisual />
          </div>

          {/* current-depth pill — tracks the bit */}
          <div ref={pillRef} className="absolute z-20 pointer-events-none" style={{ left: xPx }}>
            <div style={{
              position: "absolute", transform: "translate(calc(-100% - 16px), -50%)", whiteSpace: "nowrap",
              background: "#1d4ed8", color: "#fff", padding: "4px 11px", borderRadius: 9,
              boxShadow: "0 4px 14px rgba(29,78,216,0.4)", textAlign: "center", fontVariantNumeric: "tabular-nums",
            }}>
              <div style={{ fontSize: 8.5, letterSpacing: 0.6, textTransform: "uppercase", opacity: 0.85 }}>
                Current Depth <span ref={pillSubRef} className="font-bold ml-1">· 50x SPEED</span>
              </div>
              <div ref={pillTextRef} style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.1 }}>0.0 m</div>
            </div>
          </div>

          {/* fixed depth scale — a ruler overlaid directly on the sky, beside the block (per reference) */}
          <div className="absolute z-20 pointer-events-none" style={{ left: 18, top: ptY(Y_TOP) - 46 }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "#fff", textShadow: "0 1px 3px rgba(0,0,0,0.55)" }}>Depth (m)</div>
          </div>
          {/* vertical ruler spine spanning the first to last tick */}
          <div className="absolute z-20 pointer-events-none" style={{ left: 16, top: ptY(yFrac(0)), height: Math.max(0, ptY(yFrac(TARGET_DEPTH)) - ptY(yFrac(0))), width: 1.5, background: "rgba(255,255,255,0.75)", boxShadow: "0 0 3px rgba(0,0,0,0.4)" }} />
          {ticks.map((d) => (
            <div key={d} className="absolute z-20 pointer-events-none flex items-center gap-2"
              style={{ left: 16, top: ptY(yFrac(d)), transform: "translateY(-50%)" }}>
              <span style={{ width: 9, height: 1.5, background: "#fff", display: "inline-block", boxShadow: "0 0 3px rgba(0,0,0,0.4)" }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#fff", fontVariantNumeric: "tabular-nums", textShadow: "0 1px 3px rgba(0,0,0,0.55)" }}>{d.toLocaleString()}</span>
            </div>
          ))}

          {/* target depth */}
          <div className="absolute z-20 pointer-events-none" style={{ left: xPx, top: ptY(Y_BOT), transform: "translate(-50%, -100%)", marginTop: -6 }}>
            <div style={{ whiteSpace: "nowrap", background: "#0f2a4a", color: "#fff", padding: "4px 11px", borderRadius: 9, textAlign: "center", boxShadow: "0 4px 14px rgba(0,0,0,0.3)" }}>
              <div style={{ fontSize: 8.5, letterSpacing: 0.8, textTransform: "uppercase", opacity: 0.7 }}>Target Depth</div>
              <div style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.1 }}>{TARGET_DEPTH.toLocaleString()} m</div>
            </div>
          </div>

          {/* historical risk markers, fixed at their depths */}
          {risks.map((r) => {
            const color = riskColor(r);
            const key = riskKey(r);
            const addressed = addressedIds.has(key);
            const isHover = hovered === key;
            return (
              <div key={key} className="absolute z-30" style={{ left: xPx, top: ptY(yFrac(r.depth)), transform: "translate(-50%,-50%)" }}>
                <div
                  onMouseEnter={() => setHovered(key)}
                  onMouseLeave={() => setHovered(null)}
                  className="relative grid place-items-center cursor-pointer"
                  style={{ width: 26, height: 26 }}
                >
                  <span className="absolute rounded-full oris-pulse" style={{ width: 20, height: 20, background: color, opacity: addressed ? 0.12 : 0.28 }} />
                  <span className="rounded-full" style={{ width: 11, height: 11, background: color, border: "2px solid #fff", boxShadow: `0 0 8px ${color}`, opacity: addressed ? 0.55 : 1 }} />
                </div>
                <div className="absolute left-1/2 top-1/2 -translate-y-1/2 whitespace-nowrap"
                  style={{ marginLeft: 16, display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, padding: "2px 8px", fontSize: 11, fontWeight: 600, color: "#0f2a4a", boxShadow: "0 2px 8px rgba(16,32,58,0.14)", opacity: addressed ? 0.6 : 1 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 99, background: color }} />
                  {r.label}
                  <span style={{ color: "#94a3b8", fontWeight: 500 }}>({r.wellId})</span>
                </div>
                {isHover && (
                  <div className="absolute left-1/2 top-1/2 z-40" style={{ marginLeft: 16, marginTop: 10, width: 230, background: "#0f2a4a", color: "#fff", borderRadius: 10, padding: "12px 14px", boxShadow: "0 16px 40px rgba(0,0,0,0.45)", fontSize: 12 }}>
                    <div style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: "#93c5fd", fontWeight: 700, marginBottom: 8 }}>Historical Well Information</div>
                    <Row k="Well Name" v={r.wellId} />
                    <Row k="Issue" v={r.label} />
                    <Row k="Depth" v={`${r.depth.toLocaleString()} m`} />
                    {r.year && <Row k="Year" v={String(r.year)} />}
                    {r.notes && <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.12)", color: "#cbd5e1", lineHeight: 1.45 }}>{r.notes}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
};

const Row: React.FC<{ k: string; v: string }> = ({ k, v }) => (
  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 4 }}>
    <span style={{ color: "#93a4bd" }}>{k}</span>
    <span style={{ fontWeight: 700 }}>{v}</span>
  </div>
);
