import React, { useEffect, useMemo, useRef, useState } from "react";
import { useActiveWell } from "../../context/ActiveWellContext";
import { useAuth } from "../../context/AuthContext";

/**
 * Interactive oil-field visualization.
 * Uses /3d visual.png as the field texture and drives a continuous, eased
 * "camera" (translate + scale) that travels toward the well nearest the cursor,
 * focusing it with a vignette, highlight ring and a live glass info panel.
 * Connected to live backend telemetry and real Equinor Volve wellbores.
 */

type Status = "normal" | "critical";

interface FieldWell {
  id: string;
  name: string;
  x: number; // normalized position in the image (0..1)
  y: number;
  status: Status;
  isCurrent: boolean;
  normal?: { depth: string; pressure: string; production: string; torque?: string; wob?: string };
  critical?: { issue: string; value: string; delta: string; risk: string };
}

const PLATFORM_SLOTS = [
  { x: 0.205, y: 0.225, fallbackId: "15/9-F-14", name: "Volve F-14", slot: "Slot 2", depth: "3,420 m", pressure: "142 PSI", type: "Offset Well" },
  { x: 0.708, y: 0.305, fallbackId: "15/9-F-7",  name: "Volve F-7",  slot: "Slot 6", depth: "3,050 m", pressure: "133 PSI", type: "Water Injector" },
  { x: 0.198, y: 0.470, fallbackId: "15/9-F-9 A",name: "Volve F-9 A",slot: "Slot 5", depth: "3,180 m", pressure: "138 PSI", type: "Sidetrack Producer" },
  { x: 0.622, y: 0.492, fallbackId: "15/9-F-5",  name: "Volve F-5",  slot: "Slot 7", depth: "2,960 m", pressure: "129 PSI", type: "Oil Producer" },
  { x: 0.452, y: 0.560, fallbackId: "15/9-F-15", name: "Volve F-15", slot: "Slot 3", depth: "3,300 m", pressure: "184 PSI", type: "Active Wellbore" }, // Center active platform
  { x: 0.205, y: 0.775, fallbackId: "15/9-F-12", name: "Volve F-12", slot: "Slot 4", depth: "3,540 m", pressure: "147 PSI", type: "Water Injector" },
  { x: 0.660, y: 0.775, fallbackId: "15/9-F-4",  name: "Volve F-4",  slot: "Slot 8", depth: "3,300 m", pressure: "140 PSI", type: "Historical Producer" },
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const WellFieldViz: React.FC = () => {
  const { status } = useAuth();
  const authed = status === "authenticated";
  const {
    wells,
    selectedWell,
    setSelectedWell,
    latestSensor,
    currentMd,
    isStreaming,
    mlState,
  } = useActiveWell();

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

  // Dynamically map real Volve wells to the 7 platforms in the 3D visual
  const fieldWells: FieldWell[] = useMemo(() => {
    const otherWells = (wells && wells.length > 0)
      ? wells.filter((w) => w.well_id !== selectedWell)
      : [];

    return PLATFORM_SLOTS.map((slot, index) => {
      // Slot index 4 is the central drilling platform with the high derrick -> Map to active well
      if (index === 4) {
        const riskScore = mlState.risk_score != null ? Math.round(mlState.risk_score * 100) : 18;
        const isAnomaly = riskScore > 70;
        return {
          id: selectedWell,
          name: wells.find((w) => w.well_id === selectedWell)?.name || `Volve ${selectedWell}`,
          x: slot.x,
          y: slot.y,
          status: isAnomaly ? "critical" : "normal",
          isCurrent: true,
          critical: isAnomaly
            ? {
                issue: mlState.gate_reason || "Torque / SPP Anomaly Detected",
                value: latestSensor?.spp ? `${latestSensor.spp.toFixed(0)} PSI` : "184 PSI",
                delta: isStreaming ? "LIVE DRILL" : "STANDBY",
                risk: String(riskScore),
              }
            : undefined,
          normal: !isAnomaly
            ? {
                depth: currentMd > 0 ? `${currentMd.toFixed(1)} m` : "3,180.0 m",
                pressure: latestSensor?.spp ? `${latestSensor.spp.toFixed(0)} PSI` : "142 PSI",
                production: latestSensor?.rop ? `${latestSensor.rop.toFixed(1)} m/h ROP` : "24.5 m/h ROP",
                torque: latestSensor?.torque ? `${latestSensor.torque.toFixed(0)} kN·m` : "14 kN·m",
                wob: latestSensor?.wob ? `${latestSensor.wob.toFixed(1)} kN` : "120 kN",
              }
            : undefined,
        };
      }

      // Remaining slots mapped to other real Volve wells
      const otherIdx = index < 4 ? index : index - 1;
      const otherWell = otherWells[otherIdx];
      const wellId = otherWell?.well_id || slot.fallbackId;
      const wellName = otherWell?.name || slot.name;

      return {
        id: wellId,
        name: wellName,
        x: slot.x,
        y: slot.y,
        status: "normal",
        isCurrent: false,
        normal: {
          depth: slot.depth,
          pressure: slot.pressure,
          production: slot.type,
        },
      };
    });
  }, [wells, selectedWell, latestSensor, currentMd, isStreaming, mlState]);

  // Keep ref in sync for rAF loop
  const fieldWellsRef = useRef<FieldWell[]>(fieldWells);
  useEffect(() => {
    fieldWellsRef.current = fieldWells;
  }, [fieldWells]);

  useEffect(() => {
    const vp = viewportRef.current!;
    const camEl = camRef.current!;
    const panelEl = panelRef.current;
    const vignetteEl = vignetteRef.current!;

    const tick = () => {
      const W = vp.clientWidth || 1;
      const H = vp.clientHeight || 1;
      const active = activeRef.current ? fieldWellsRef.current.find((w) => w.id === activeRef.current) ?? null : null;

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
        py = Math.min(Math.max(py, 12), H - 170);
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

    // nearest well in overview space within threshold
    const aspect = r.height / r.width;
    let best: string | null = null;
    let bestD = 0.13;
    for (const w of fieldWellsRef.current) {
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

  const onClickField = () => {
    if (activeRef.current && activeRef.current !== selectedWell) {
      setSelectedWell(activeRef.current);
    }
  };

  const activeWell = activeId ? fieldWells.find((w) => w.id === activeId) ?? null : null;
  const isAnomaly = mlState.risk_score != null && mlState.risk_score > 0.7;

  return (
    <div
      ref={viewportRef}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      onClick={onClickField}
      className="relative w-full h-[420px] sm:h-[500px] lg:h-[620px] overflow-hidden rounded-xl border border-[#12314e] bg-[#07121f] shadow-[0_20px_50px_rgba(8,20,40,0.35)] cursor-pointer"
      title="Click any platform to switch the active well"
    >
      {/* Camera layer (image + rings move together) */}
      <div ref={camRef} className="absolute inset-0 will-change-transform" style={{ transformOrigin: "50% 50%" }}>
        <img src="/3d%20visual.png" alt="Offshore oil field — interactive well map" draggable={false} className="w-full h-full object-cover select-none" />

        {/* highlight rings and real well badges per well */}
        {fieldWells.map((w) => {
          const isActive = w.id === activeId;
          const isCrit = w.status === "critical";
          const isSelected = w.id === selectedWell;

          return (
            <div
              key={w.id}
              className="absolute"
              style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, transform: "translate(-50%,-50%)" }}
            >
              {/* Pulsing ring */}
              <span
                className={"block rounded-full transition-all duration-300 " + (isCrit || isSelected ? "oris-pulse" : "")}
                style={{
                  width: isActive ? 56 : 32,
                  height: isActive ? 56 : 32,
                  border: `2px solid ${isCrit ? "rgba(239,68,68,0.9)" : isSelected ? "rgba(16,185,129,0.95)" : "rgba(52,211,153,0.7)"}`,
                  boxShadow: isActive
                    ? `0 0 24px ${isCrit ? "rgba(239,68,68,0.6)" : isSelected ? "rgba(16,185,129,0.6)" : "rgba(52,211,153,0.5)"}`
                    : isSelected
                    ? "0 0 14px rgba(16,185,129,0.45)"
                    : "none",
                  opacity: isActive || isSelected ? 1 : 0.4,
                }}
              />

              {/* Real wellbore badge overlay */}
              <div
                className="absolute left-1/2 -top-6 -translate-x-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide select-none whitespace-nowrap transition-transform duration-200"
                style={{
                  background: isCrit
                    ? "rgba(185, 28, 28, 0.92)"
                    : isSelected
                    ? "rgba(6, 78, 59, 0.92)"
                    : "rgba(10, 25, 47, 0.85)",
                  border: isCrit
                    ? "1px solid rgba(252, 165, 165, 0.7)"
                    : isSelected
                    ? "1px solid rgba(52, 211, 153, 0.8)"
                    : "1px solid rgba(255, 255, 255, 0.18)",
                  color: "#ffffff",
                  boxShadow: isSelected
                    ? "0 0 14px rgba(16, 185, 129, 0.55)"
                    : "0 2px 8px rgba(0, 0, 0, 0.45)",
                  transform: `translate(-50%, ${isActive ? "-4px" : "0px"}) scale(${isActive ? 1.08 : 1})`,
                }}
              >
                <span
                  className={"w-1.5 h-1.5 rounded-full " + (isSelected || isCrit ? "oris-pulse" : "")}
                  style={{
                    background: isCrit ? "#ef4444" : isSelected ? "#34d399" : "#10b981",
                  }}
                />
                {authed && <span className="font-mono">{w.id}</span>}
                {isSelected && (
                  <span className="text-[8px] uppercase tracking-wider bg-emerald-500/30 text-emerald-200 px-1 py-0.2 rounded font-black">
                    ACTIVE
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {/* focus vignette */}
        <div ref={vignetteRef} className="absolute inset-0 pointer-events-none" style={{ opacity: 0, background: "radial-gradient(circle at 50% 50%, transparent 22%, rgba(4,10,20,0.72) 72%)" }} />
      </div>

      {/* ---- Overlay UI (not transformed) ---- */}

      {/* status chip */}
      <div className="absolute left-4 bottom-4 z-10 flex items-center gap-4 rounded-lg px-4 py-2.5 text-white"
        style={{ background: "rgba(6,15,25,0.85)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="text-[13px] font-bold tabular-nums">{wells.length > 0 ? wells.length : 14}</span>
          <span className="text-[11px] text-white/60">Volve Wells</span>
        </div>
        <span className="w-px h-5 bg-white/10" />
        <div className="flex items-center gap-2">
          <span className={"w-2 h-2 rounded-full " + (isAnomaly ? "bg-red-500 oris-pulse" : "bg-emerald-400")} />
          <span className="text-[13px] font-bold tabular-nums">{isAnomaly ? 1 : 0}</span>
          <span className="text-[11px] text-white/60">{isAnomaly ? "Critical Alert" : "Alerts"}</span>
        </div>
        <span className="w-px h-5 bg-white/10" />
        <div className="flex items-center gap-1.5">
          {authed && <span className="text-[11px] font-mono text-white/70">{selectedWell}</span>}
          <span className="text-[13px] font-bold tabular-nums">{currentMd > 0 ? currentMd.toFixed(1) : "3,000.0"}</span>
          <span className="text-[10px] text-white/50">m MD</span>
          <span className="text-[11px] text-emerald-400 ml-1">
            {latestSensor?.rop ? `↑ ${latestSensor.rop.toFixed(1)} m/h` : "Live"}
          </span>
        </div>
      </div>

      {/* hint */}
      <div className="absolute left-4 top-4 z-10 flex items-center gap-2 text-[11px] font-medium text-white/80 tracking-wide bg-black/40 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/10">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 oris-pulse" />
        Hover to inspect · Click any well to switch active well
      </div>

      {/* live info panel */}
      <div
        ref={panelRef}
        className="absolute top-0 left-0 z-20 w-[230px] pointer-events-none rounded-lg p-3.5"
        style={{
          opacity: 0,
          transition: "opacity 200ms ease",
          background: "rgba(6,15,25,0.88)",
          backdropFilter: "blur(10px)",
          border: `1px solid ${activeWell?.status === "critical" ? "rgba(239,68,68,0.5)" : activeWell?.isCurrent ? "rgba(16,185,129,0.5)" : "rgba(52,211,153,0.35)"}`,
          boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
        }}
      >
        {activeWell && (
          <>
            <div className="flex items-center justify-between">
              {authed && (
                <div>
                  <span className="text-[13px] font-bold text-white tracking-wide font-mono">{activeWell.id}</span>
                  <div className="text-[10px] text-white/50 truncate max-w-[120px]">{activeWell.name}</div>
                </div>
              )}
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                style={activeWell.status === "critical"
                  ? { color: "#fca5a5", background: "rgba(239,68,68,0.18)", border: "1px solid rgba(239,68,68,0.4)" }
                  : activeWell.isCurrent
                  ? { color: "#6ee7b7", background: "rgba(16,185,129,0.18)", border: "1px solid rgba(16,185,129,0.4)" }
                  : { color: "#93c5fd", background: "rgba(59,130,246,0.14)", border: "1px solid rgba(59,130,246,0.3)" }}>
                {activeWell.status === "critical" ? "CRITICAL" : activeWell.isCurrent ? (isStreaming ? "DRILLING" : "ACTIVE") : "OFFSET"}
              </span>
            </div>

            <div className="mt-2.5 space-y-1.5">
              {activeWell.status === "critical" && activeWell.critical ? (
                <>
                  <div className="text-[11.5px] text-white/85 font-medium leading-snug">{activeWell.critical.issue}</div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[18px] font-bold text-white tabular-nums">{activeWell.critical.value}</span>
                    <span className="text-[11px] font-semibold text-red-400">{activeWell.critical.delta}</span>
                  </div>
                  <div className="text-[11px] text-white/60">Risk Score <span className="text-red-400 font-bold">{activeWell.critical.risk} / 100</span></div>
                </>
              ) : activeWell.normal ? (
                <div className="grid grid-cols-1 gap-1 text-[11.5px]">
                  <Row k="Depth (MD)" v={activeWell.normal.depth} />
                  <Row k="Pressure" v={activeWell.normal.pressure} />
                  <Row k={activeWell.isCurrent ? "ROP" : "Type"} v={activeWell.normal.production} />
                  {activeWell.normal.wob && <Row k="WOB" v={activeWell.normal.wob} />}
                  {activeWell.normal.torque && <Row k="Torque" v={activeWell.normal.torque} />}
                </div>
              ) : null}

              <div className="pt-1.5 border-t border-white/10 text-[10px] text-center">
                {activeWell.isCurrent ? (
                  <span className="text-emerald-400 font-semibold">● Active Stream Wellbore</span>
                ) : (
                  <span className="text-blue-300/80">Click platform to switch to this well</span>
                )}
              </div>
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

