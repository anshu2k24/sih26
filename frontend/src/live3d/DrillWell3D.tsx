// @ts-nocheck
import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import {
  MOCK_FORMATIONS,
  TARGET_DEPTH,
  riskColor,
  type HistoricalRisk,
} from "./drillingModel";
import { riskKey } from "./useDrillingSimulation";

/**
 * REAL 3D drilling visualization (Three.js via react-three-fiber).
 * The geological environment (strata block, wellbore, rig, surface/sky) is a
 * procedurally built cutaway. The animated drill string + bit (DrillString) is
 * UNCHANGED — its depth movement is driven from a ref every frame.
 */

// ── world scale ────────────────────────────────────────────────────────────
const DEPTH_H = 9;              // world units from surface (y=0) to target depth
const BLOCK_W = 6;              // x
const BLOCK_D = 3.6;            // z
const FRONT_Z = BLOCK_D / 2 + 0.02;
const yFor = (depth: number) => -(depth / TARGET_DEPTH) * DEPTH_H;

// Realistic geological palette, ordered to match MOCK_FORMATIONS (per the
// "3d well no rod" reference): dark topsoil → slate → warm tan → rusty red
// clay → pale limestone → charcoal shale.
const FORMATION_COLORS = ["#4c3e2d", "#5a616b", "#c7ac79", "#97493a", "#ada694", "#3a3c42"];

const clampCol = (v: number) => Math.max(0, Math.min(255, v | 0));
const idxAt = (depth: number) => {
  for (let s = 0; s < MOCK_FORMATIONS.length; s++)
    if (depth >= MOCK_FORMATIONS[s].from && depth < MOCK_FORMATIONS[s].to) return s;
  return MOCK_FORMATIONS.length - 1;
};

/** Realistic fractured-rock strata texture (generated once). */
function useStrataTexture() {
  return useMemo(() => {
    const W = 320, H = 1280;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d")!;

    // coarse smooth noise grid → natural patchy mottling per layer
    const GW = 40, GH = 160;
    const grid = new Float32Array(GW * GH);
    for (let i = 0; i < grid.length; i++) grid[i] = Math.random();
    const noise = (fx: number, fy: number) => {
      const gx = Math.max(0, Math.min(GW - 1.001, fx));
      const gy = Math.max(0, Math.min(GH - 1.001, fy));
      const x0 = gx | 0, y0 = gy | 0, tx = gx - x0, ty = gy - y0;
      const a = grid[y0 * GW + x0], b = grid[y0 * GW + x0 + 1];
      const c = grid[(y0 + 1) * GW + x0], d = grid[(y0 + 1) * GW + x0 + 1];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    };
    // wavy boundary offset (metres) — shared by the base fill and the seam lines
    const wob = (x: number, y: number) => Math.sin(x * 0.03) * 24 + Math.sin(x * 0.085 + y * 0.014) * 13;

    const img = ctx.createImageData(W, H);
    const data = img.data;
    for (let y = 0; y < H; y++) {
      const depthBase = (y / H) * TARGET_DEPTH;
      for (let x = 0; x < W; x++) {
        const depth = depthBase + wob(x, y);
        const idx = idxAt(depth);
        const f = MOCK_FORMATIONS[idx];
        const base = new THREE.Color(FORMATION_COLORS[idx]);
        const depthDark = 1 - (depth / TARGET_DEPTH) * 0.2;
        const n = noise((x / W) * GW, (y / H) * GH);          // 0..1 smooth mottle
        const grain = (Math.random() - 0.5) * 0.09;
        const seamDist = Math.min(depth - f.from, f.to - depth);
        const seam = seamDist < 35 ? -0.16 * (1 - seamDist / 35) : 0; // darken near boundaries
        const shade = depthDark * (0.82 + n * 0.34) + grain + seam;
        const i = (y * W + x) * 4;
        data[i] = clampCol(base.r * 255 * shade);
        data[i + 1] = clampCol(base.g * 255 * shade);
        data[i + 2] = clampCol(base.b * 255 * shade);
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // broken-rock facets: many small angular chips with an edge shadow
    for (let k = 0; k < 950; k++) {
      const cx = Math.random() * W, cy = Math.random() * H;
      const idx = idxAt((cy / H) * TARGET_DEPTH);
      const depthDark = 1 - (cy / H) * 0.2;
      const b = new THREE.Color(FORMATION_COLORS[idx]).multiplyScalar((0.72 + Math.random() * 0.5) * depthDark);
      ctx.fillStyle = `rgb(${clampCol(b.r * 255)},${clampCol(b.g * 255)},${clampCol(b.b * 255)})`;
      const s = 4 + Math.random() * 11;
      const pts = 3 + ((Math.random() * 3) | 0);
      ctx.beginPath();
      for (let p = 0; p < pts; p++) {
        const a = (p / pts) * Math.PI * 2 + Math.random() * 0.6;
        const rr = s * (0.6 + Math.random() * 0.6);
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.7;
        p ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(18,12,6,0.28)"; ctx.lineWidth = 0.6; ctx.stroke();
    }

    // jagged hairline cracks
    ctx.strokeStyle = "rgba(20,13,7,0.32)";
    for (let k = 0; k < 150; k++) {
      let x = Math.random() * W, y = Math.random() * H;
      ctx.lineWidth = 0.4 + Math.random() * 0.9;
      ctx.beginPath(); ctx.moveTo(x, y);
      const seg = 3 + ((Math.random() * 4) | 0);
      for (let sgi = 0; sgi < seg; sgi++) {
        x += (Math.random() - 0.5) * 16; y += (Math.random() - 0.3) * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // darker bedding seams along the formation boundaries
    ctx.strokeStyle = "rgba(15,10,5,0.42)";
    for (let s = 1; s < MOCK_FORMATIONS.length; s++) {
      const by = (MOCK_FORMATIONS[s].from / TARGET_DEPTH) * H;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 12) {
        const yy = by - (wob(x, by) / TARGET_DEPTH) * H;
        x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);
}

/** Soft sky → haze → sea backdrop (offshore setting). */
function useSkyTexture() {
  return useMemo(() => {
    const W = 512, H = 512;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#aecbe6");
    g.addColorStop(0.52, "#d8e6f1");
    g.addColorStop(0.62, "#cdd8dc");
    g.addColorStop(0.63, "#5f7d8c");
    g.addColorStop(1, "#33566a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // soft clouds
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let k = 0; k < 10; k++) {
      const x = Math.random() * W, y = Math.random() * H * 0.42, r = 20 + Math.random() * 44;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

// ── geological block ────────────────────────────────────────────────────────
const FormationBlock: React.FC = () => {
  const strata = useStrataTexture();
  return (
    <mesh position={[0, -DEPTH_H / 2, 0]} receiveShadow>
      <boxGeometry args={[BLOCK_W, DEPTH_H, BLOCK_D]} />
      {/* faces: +x -x +y(top) -y(bottom) +z(front) -z(back) */}
      <meshStandardMaterial attach="material-0" map={strata} roughness={1} />
      <meshStandardMaterial attach="material-1" map={strata} roughness={1} />
      <meshStandardMaterial attach="material-2" color="#6b7a54" roughness={1} />
      <meshStandardMaterial attach="material-3" color="#33291d" roughness={1} />
      <meshStandardMaterial attach="material-4" map={strata} roughness={1} />
      <meshStandardMaterial attach="material-5" map={strata} roughness={1} />
    </mesh>
  );
};

// ── sky / sea backdrop + surface terrain ────────────────────────────────────
const SurfaceEnvironment: React.FC = () => {
  const sky = useSkyTexture();
  return (
    <group>
      {/* large backdrop plane behind the whole scene */}
      <mesh position={[0, -1.5, -7]}>
        <planeGeometry args={[40, 26]} />
        <meshBasicMaterial map={sky} />
      </mesh>
      {/* terrain apron around the rig at the surface */}
      <mesh position={[0, 0.001, -1.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[BLOCK_W, 3.2]} />
        <meshStandardMaterial color="#6b7a54" roughness={1} />
      </mesh>
    </group>
  );
};

// ── surface drilling rig / derrick ──────────────────────────────────────────
const Rig: React.FC = () => {
  const steel = "#8a97a6";
  const dark = "#59606b";
  const legs = [[-0.42, 0.42], [0.42, 0.42], [-0.42, -0.42], [0.42, -0.42]] as const;
  return (
    <group position={[0, 0, FRONT_Z - 0.5]}>
      {/* substructure / platform */}
      <mesh position={[0, 0.14, 0]} castShadow>
        <boxGeometry args={[1.7, 0.28, 1.3]} />
        <meshStandardMaterial color={dark} roughness={0.7} metalness={0.3} />
      </mesh>
      {/* tapering mast legs */}
      {legs.map(([x, z], i) => (
        <mesh key={i} position={[x * 0.55, 1.45, z * 0.55]}>
          <cylinderGeometry args={[0.028, 0.05, 2.6, 6]} />
          <meshStandardMaterial color={steel} metalness={0.55} roughness={0.5} />
        </mesh>
      ))}
      {/* cross bracing */}
      {[0.55, 1.15, 1.75, 2.3].map((y, i) => (
        <mesh key={i} position={[0, y, 0]}>
          <torusGeometry args={[0.4 - i * 0.07, 0.012, 6, 18]} />
          <meshStandardMaterial color={steel} metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      {/* crown block */}
      <mesh position={[0, 2.75, 0]} castShadow>
        <boxGeometry args={[0.42, 0.2, 0.42]} />
        <meshStandardMaterial color={dark} metalness={0.4} roughness={0.6} />
      </mesh>
      {/* drawworks + doghouse */}
      <mesh position={[0.95, 0.42, 0.25]} castShadow>
        <boxGeometry args={[0.5, 0.34, 0.55]} />
        <meshStandardMaterial color="#c25b3a" roughness={0.8} />
      </mesh>
      {/* mud tanks */}
      <mesh position={[-1.0, 0.32, 0.2]} castShadow>
        <boxGeometry args={[0.44, 0.3, 0.7]} />
        <meshStandardMaterial color="#5f6b78" roughness={0.75} />
      </mesh>
    </group>
  );
};

// ── the wellbore (fixed dark cased hole the string drills through) ──────────
const Wellbore: React.FC = () => {
  return (
    <group position={[0, 0, FRONT_Z - 0.015]}>
      {/* dark borehole shaft, full planned depth */}
      <mesh position={[0, -DEPTH_H / 2, 0]}>
        <cylinderGeometry args={[0.13, 0.11, DEPTH_H, 20, 1, true]} />
        <meshStandardMaterial color="#160f07" roughness={1} side={THREE.BackSide} />
      </mesh>
      {/* surface conductor / casing rings near the top */}
      {[0, -0.28, -0.56].map((y, i) => (
        <mesh key={i} position={[0, y, 0.02]}>
          <torusGeometry args={[0.15, 0.02, 8, 24]} />
          <meshStandardMaterial color="#7d8894" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
};

// ── drill string + bit (length grows with depth) + tracking depth pill ──────
//    ⚠️  MOVEMENT LOGIC UNCHANGED — do not modify.
const DrillString: React.FC<{
  depthRef: React.MutableRefObject<number>;
  speedRef: React.MutableRefObject<number>;
  playing: boolean;
}> = ({ depthRef, speedRef, playing }) => {
  const stringRef = useRef<THREE.Mesh>(null);
  const bitGroup = useRef<THREE.Group>(null);
  const bit = useRef<THREE.Mesh>(null);
  const [pillDepth, setPillDepth] = useState(0);
  const lastPill = useRef(0);

  useFrame((_, delta) => {
    const depth = depthRef.current;
    const len = Math.max(0.001, (depth / TARGET_DEPTH) * DEPTH_H);
    if (stringRef.current) {
      stringRef.current.scale.y = len;           // geometry height is 1 → scale = length
      stringRef.current.position.y = -len / 2;   // top stays at surface (y = 0)
    }
    if (bitGroup.current) bitGroup.current.position.y = -len;
    if (bit.current && playing) bit.current.rotation.y += delta * speedRef.current * 6;
    // throttle the depth-pill React update
    const now = performance.now();
    if (now - lastPill.current > 120) { lastPill.current = now; setPillDepth(depth); }
  });

  return (
    <group position={[0, 0, FRONT_Z]}>
      {/* borehole shadow behind the string */}
      <mesh position={[0, -DEPTH_H / 2, -0.03]}>
        <boxGeometry args={[0.16, DEPTH_H, 0.02]} />
        <meshStandardMaterial color="#1c1408" roughness={1} transparent opacity={0.35} />
      </mesh>

      {/* drill string (unit height, scaled by depth) */}
      <mesh ref={stringRef} position={[0, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 1, 12]} />
        <meshStandardMaterial color="#cfd6dd" metalness={0.7} roughness={0.35} />
      </mesh>

      {/* bit assembly at the bottom */}
      <group ref={bitGroup}>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.11, 0.11, 0.12, 12]} />
          <meshStandardMaterial color="#b8863b" metalness={0.6} roughness={0.45} />
        </mesh>
        <mesh ref={bit} position={[0, -0.05, 0]}>
          <coneGeometry args={[0.12, 0.18, 8]} />
          <meshStandardMaterial color="#a06a24" metalness={0.7} roughness={0.4} />
        </mesh>
        {/* current-depth pill — tracks the bit */}
        <Html position={[-0.95, 0, 0]} center zIndexRange={[20, 10]} style={{ pointerEvents: "none" }}>
          <div style={{
            whiteSpace: "nowrap", background: "#1d4ed8", color: "#fff",
            padding: "4px 11px", borderRadius: 9, boxShadow: "0 4px 14px rgba(29,78,216,0.4)",
            fontVariantNumeric: "tabular-nums", textAlign: "center",
          }}>
            <div style={{ fontSize: 8.5, letterSpacing: 0.6, textTransform: "uppercase", opacity: 0.85 }}>Current Depth</div>
            <div style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.1 }}>{Math.round(pillDepth).toLocaleString()} m</div>
          </div>
        </Html>
      </group>
    </group>
  );
};

// ── historical risk marker (fixed at its depth; hover → info card) ──────────
const RiskMarker: React.FC<{
  risk: HistoricalRisk;
  addressed: boolean;
  hovered: boolean;
  onHover: (k: string | null) => void;
}> = ({ risk, addressed, hovered, onHover }) => {
  const color = riskColor(risk);
  const y = yFor(risk.depth);
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ref.current) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.12;
      ref.current.scale.setScalar(hovered ? 1.5 : s);
    }
  });
  return (
    <group position={[0, y, FRONT_Z + 0.04]}>
      {/* enlarged invisible hit area — makes the small marker easy to hover */}
      <mesh
        onPointerOver={(e) => { e.stopPropagation(); onHover(riskKey(risk)); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = "auto"; }}
      >
        <sphereGeometry args={[0.3, 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* glow */}
      <mesh>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      {/* marker bulb */}
      <mesh ref={ref}>
        <sphereGeometry args={[0.085, 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={addressed ? 0.15 : 0.7} />
      </mesh>

      {/* label to the right of the marker */}
      <Html position={[0.32, 0, 0]} zIndexRange={[15, 5]} style={{ pointerEvents: "none" }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap",
          background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 6,
          padding: "2px 8px", fontSize: 11, fontWeight: 600, color: "#0f2a4a",
          boxShadow: "0 2px 8px rgba(16,32,58,0.12)", opacity: addressed ? 0.6 : 1,
        }}>
          <span style={{ width: 7, height: 7, borderRadius: 99, background: color }} />
          {risk.label}
          <span style={{ color: "#94a3b8", fontWeight: 500 }}>({risk.wellId})</span>
        </div>
      </Html>

      {/* hover: Historical Well Information card */}
      {hovered && (
        <Html position={[0.32, -0.15, 0]} zIndexRange={[40, 30]} style={{ pointerEvents: "none" }}>
          <div style={{
            width: 230, background: "#0f2a4a", color: "#fff", borderRadius: 10,
            padding: "12px 14px", boxShadow: "0 16px 40px rgba(0,0,0,0.4)", fontSize: 12,
          }}>
            <div style={{ fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: "#93c5fd", fontWeight: 700, marginBottom: 8 }}>
              Historical Well Information
            </div>
            <Row k="Well Name" v={risk.wellId} />
            <Row k="Issue" v={risk.label} />
            <Row k="Depth" v={`${risk.depth.toLocaleString()} m`} />
            {risk.year && <Row k="Year" v={String(risk.year)} />}
            {risk.notes && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.12)", color: "#cbd5e1", lineHeight: 1.45 }}>
                {risk.notes}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
};

const Row: React.FC<{ k: string; v: string }> = ({ k, v }) => (
  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 4 }}>
    <span style={{ color: "#93a4bd" }}>{k}</span>
    <span style={{ fontWeight: 700 }}>{v}</span>
  </div>
);

// ── formation name labels on the left of the block ──────────────────────────
const FormationLabels: React.FC = () => (
  <group>
    {MOCK_FORMATIONS.map((f) => {
      const mid = (f.from + f.to) / 2;
      return (
        <Html key={`${f.name}-${f.from}`} position={[-BLOCK_W / 2 + 0.55, yFor(mid), FRONT_Z]} zIndexRange={[9, 3]} style={{ pointerEvents: "none" }}>
          <div style={{
            transform: "translateY(-50%)", whiteSpace: "nowrap",
            background: "rgba(255,255,255,0.9)", border: "1px solid rgba(15,42,74,0.1)",
            borderRadius: 6, padding: "3px 9px", fontSize: 11.5, fontWeight: 700,
            color: "#0f2a4a", boxShadow: "0 2px 8px rgba(16,32,58,0.14)", backdropFilter: "blur(2px)",
          }}>
            {f.name}
          </div>
        </Html>
      );
    })}
  </group>
);

// ── fixed depth ruler ───────────────────────────────────────────────────────
const DepthRuler: React.FC = () => {
  const ticks = [];
  for (let d = 0; d <= TARGET_DEPTH; d += 500) ticks.push(d);
  return (
    <group>
      <Html position={[-BLOCK_W / 2 - 0.45, 0.55, FRONT_Z]} zIndexRange={[8, 2]} style={{ pointerEvents: "none" }}>
        <div style={{ transform: "translate(-100%,-50%)", whiteSpace: "nowrap", fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: "#64748b" }}>Depth (m)</div>
      </Html>
      {ticks.map((d) => (
        <Html key={d} position={[-BLOCK_W / 2 - 0.35, yFor(d), FRONT_Z]} zIndexRange={[8, 2]} style={{ pointerEvents: "none" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, transform: "translate(-100%, -50%)", whiteSpace: "nowrap" }}>
            <span style={{ fontSize: 10.5, color: "#64748b", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{d.toLocaleString()}</span>
            <span style={{ width: 8, height: 1, background: "#cbd5e1", display: "inline-block" }} />
          </div>
        </Html>
      ))}
      {/* target depth label at the bottom */}
      <Html position={[0.55, -DEPTH_H, FRONT_Z]} zIndexRange={[8, 2]} style={{ pointerEvents: "none" }}>
        <div style={{
          whiteSpace: "nowrap", transform: "translateY(-50%)", background: "#0f2a4a", color: "#fff",
          padding: "4px 11px", borderRadius: 9, textAlign: "center", boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
        }}>
          <div style={{ fontSize: 8.5, letterSpacing: 0.8, textTransform: "uppercase", opacity: 0.7 }}>Target Depth</div>
          <div style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.1 }}>{TARGET_DEPTH.toLocaleString()} m</div>
        </div>
      </Html>
    </group>
  );
};

// ── scene wrapper ────────────────────────────────────────────────────────────
const Scene: React.FC<{
  depthRef: React.MutableRefObject<number>;
  speedRef: React.MutableRefObject<number>;
  playing: boolean;
  risks: HistoricalRisk[];
  addressedIds: Set<string>;
}> = ({ depthRef, speedRef, playing, risks, addressedIds }) => {
  const [hovered, setHovered] = useState<string | null>(null);
  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[5, 9, 7]} intensity={1.15} />
      <directionalLight position={[-4, 2, 4]} intensity={0.28} />
      <SurfaceEnvironment />
      <FormationBlock />
      <Wellbore />
      <Rig />
      <DrillString depthRef={depthRef} speedRef={speedRef} playing={playing} />
      <FormationLabels />
      <DepthRuler />
      {risks.map((r) => (
        <RiskMarker
          key={riskKey(r)}
          risk={r}
          addressed={addressedIds.has(riskKey(r))}
          hovered={hovered === riskKey(r)}
          onHover={setHovered}
        />
      ))}
    </>
  );
};

export const DrillWell3D: React.FC<{
  depthRef: React.MutableRefObject<number>;
  speedRef: React.MutableRefObject<number>;
  playing: boolean;
  risks: HistoricalRisk[];
  addressedIds: Set<string>;
}> = (props) => {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [3.6, -3.1, 25.5], fov: 34, near: 0.1, far: 100 }}
      gl={{ antialias: true }}
      style={{ width: "100%", height: "100%" }}
      onCreated={({ camera }) => camera.lookAt(0, -DEPTH_H / 2 + 0.4, 0)}
    >
      <color attach="background" args={["#dfe8f1"]} />
      <Scene {...props} />
    </Canvas>
  );
};
