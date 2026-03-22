# Particle Constellation Empty State — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an ambient Three.js particle constellation background to the empty state in BriefView, with source brand colors and mouse interaction.

**Architecture:** A single `ParticleConstellation` component wraps a `<Canvas>` with an instanced particle system and dynamic connection lines. It mounts behind the existing CTA text in BriefView's empty state branch. Noise-based animation runs at 30fps.

**Tech Stack:** three, @react-three/fiber, @react-three/drei, simplex-noise (for Perlin drift)

---

### Task 1: Install Three.js dependencies

**Files:**
- Modify: `package.json`

**Step 1: Install packages**

Run:
```bash
npm install three @react-three/fiber @react-three/drei
npm install -D @types/three
```

**Step 2: Verify install**

Run: `npm ls three @react-three/fiber @react-three/drei`
Expected: All three packages listed without errors.

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "➕ build: add three.js and react-three-fiber dependencies"
```

---

### Task 2: Create ParticleConstellation component — particle system

**Files:**
- Create: `src/components/ParticleConstellation.tsx`

**Step 1: Create the component with instanced particles**

Create `src/components/ParticleConstellation.tsx` with the following:

```tsx
import { useRef, useMemo, useCallback, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

// --- Constants ---
const PARTICLE_COUNT = 90;
const BOUNDS = { x: 16, y: 10, z: 6 };
const CONNECTION_DISTANCE = 2.8;
const CONNECTION_OPACITY = 0.1;
const MOUSE_RADIUS = 3;
const MOUSE_FORCE = 0.015;
const DRIFT_SPEED = 0.08;
const FPS_CAP = 30;
const FRAME_INTERVAL = 1 / FPS_CAP;

// Source brand colors + neutrals
const SOURCE_COLORS = [
  "#4c9aff", // Jira
  "#E01E5A", // Slack
  "#1868DB", // Confluence
  "#EDEDED", // GitHub
  "#F59E0B", // Granola
  "#5E6AD2", // Linear
];

const NEUTRAL_RANGE = { min: 0x55, max: 0x88 };

// --- Simple noise implementation (避免额外依赖) ---
// Permutation table for simplex-like noise
function createNoise() {
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  function fade(t: number) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function lerp(a: number, b: number, t: number) { return a + t * (b - a); }
  function grad(hash: number, x: number, y: number) {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  }

  return function noise2D(x: number, y: number): number {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = perm[perm[xi] + yi];
    const ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi];
    const bb = perm[perm[xi + 1] + yi + 1];
    return lerp(
      lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
      lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u),
      v
    );
  };
}

// --- Particle data initialization ---
interface ParticleData {
  positions: Float32Array;
  colors: THREE.Color[];
  sizes: number[];
  noiseOffsets: Float32Array; // 3 per particle (ox, oy, oz)
}

function initParticles(): ParticleData {
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors: THREE.Color[] = [];
  const sizes: number[] = [];
  const noiseOffsets = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    positions[i3] = (Math.random() - 0.5) * BOUNDS.x * 2;
    positions[i3 + 1] = (Math.random() - 0.5) * BOUNDS.y * 2;
    positions[i3 + 2] = (Math.random() - 0.5) * BOUNDS.z * 2;

    // ~40% get a source color, ~60% neutral
    if (Math.random() < 0.4) {
      const brandColor = SOURCE_COLORS[Math.floor(Math.random() * SOURCE_COLORS.length)];
      colors.push(new THREE.Color(brandColor));
    } else {
      const grey = THREE.MathUtils.randInt(NEUTRAL_RANGE.min, NEUTRAL_RANGE.max) / 255;
      colors.push(new THREE.Color(grey, grey, grey));
    }

    sizes.push(THREE.MathUtils.randFloat(0.03, 0.06));

    // Unique noise offsets so each particle drifts independently
    noiseOffsets[i3] = Math.random() * 100;
    noiseOffsets[i3 + 1] = Math.random() * 100;
    noiseOffsets[i3 + 2] = Math.random() * 100;
  }

  return { positions, colors, sizes, noiseOffsets };
}

// --- Wrap particle back into bounds ---
function wrap(val: number, bound: number): number {
  if (val > bound) return -bound + (val - bound);
  if (val < -bound) return bound + (val + bound);
  return val;
}

// --- Inner scene component (runs inside Canvas) ---
function ConstellationScene({ mousePos }: { mousePos: React.RefObject<{ x: number; y: number } | null> }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const linesRef = useRef<THREE.LineSegments>(null);
  const { viewport } = useThree();

  const noise = useMemo(() => createNoise(), []);
  const data = useMemo(() => initParticles(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const elapsed = useRef(0);
  const frameDelta = useRef(0);

  // Pre-allocate line geometry buffers
  const maxLines = (PARTICLE_COUNT * (PARTICLE_COUNT - 1)) / 2;
  const linePositions = useMemo(() => new Float32Array(maxLines * 6), [maxLines]);
  const lineColors = useMemo(() => new Float32Array(maxLines * 6), [maxLines]);

  // Check reduced motion preference
  const prefersReducedMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    []
  );

  // Set initial instance colors
  useEffect(() => {
    if (!meshRef.current) return;
    data.colors.forEach((color, i) => {
      meshRef.current!.setColorAt(i, color);
    });
    meshRef.current.instanceColor!.needsUpdate = true;
  }, [data.colors]);

  useFrame((_, delta) => {
    if (!meshRef.current || !linesRef.current) return;

    // 30fps cap
    frameDelta.current += delta;
    if (frameDelta.current < FRAME_INTERVAL) return;
    frameDelta.current = 0;

    if (!prefersReducedMotion) {
      elapsed.current += DRIFT_SPEED * delta * 60;
    }

    const t = elapsed.current;
    const pos = data.positions;

    // Convert mouse from screen to world-ish coordinates
    let mx = 0, my = 0;
    let hasMouse = false;
    if (mousePos.current) {
      mx = (mousePos.current.x / window.innerWidth) * 2 - 1;
      my = -(mousePos.current.y / window.innerHeight) * 2 + 1;
      mx *= viewport.width / 2;
      my *= viewport.height / 2;
      hasMouse = true;
    }

    // Update particle positions
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const ox = data.noiseOffsets[i3];
      const oy = data.noiseOffsets[i3 + 1];
      const oz = data.noiseOffsets[i3 + 2];

      if (!prefersReducedMotion) {
        pos[i3] += noise(ox + t * 0.01, oy) * DRIFT_SPEED * 0.5;
        pos[i3 + 1] += noise(oy + t * 0.01, oz) * DRIFT_SPEED * 0.5;
        pos[i3 + 2] += noise(oz + t * 0.01, ox) * DRIFT_SPEED * 0.3;

        // Mouse repulsion (in XY plane)
        if (hasMouse) {
          const dx = pos[i3] - mx;
          const dy = pos[i3 + 1] - my;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < MOUSE_RADIUS && dist > 0.01) {
            const force = (1 - dist / MOUSE_RADIUS) * MOUSE_FORCE;
            pos[i3] += (dx / dist) * force;
            pos[i3 + 1] += (dy / dist) * force;
          }
        }

        // Wrap around bounds
        pos[i3] = wrap(pos[i3], BOUNDS.x);
        pos[i3 + 1] = wrap(pos[i3 + 1], BOUNDS.y);
        pos[i3 + 2] = wrap(pos[i3 + 2], BOUNDS.z);
      }

      // Update instance matrix
      dummy.position.set(pos[i3], pos[i3 + 1], pos[i3 + 2]);
      dummy.scale.setScalar(data.sizes[i] * 20);
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;

    // Build connection lines
    let lineIdx = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      for (let j = i + 1; j < PARTICLE_COUNT; j++) {
        const j3 = j * 3;
        const dx = pos[i3] - pos[j3];
        const dy = pos[i3 + 1] - pos[j3 + 1];
        const dz = pos[i3 + 2] - pos[j3 + 2];
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < CONNECTION_DISTANCE * CONNECTION_DISTANCE) {
          const dist = Math.sqrt(distSq);
          const alpha = (1 - dist / CONNECTION_DISTANCE) * CONNECTION_OPACITY;
          const li = lineIdx * 6;

          linePositions[li] = pos[i3];
          linePositions[li + 1] = pos[i3 + 1];
          linePositions[li + 2] = pos[i3 + 2];
          linePositions[li + 3] = pos[j3];
          linePositions[li + 4] = pos[j3 + 1];
          linePositions[li + 5] = pos[j3 + 2];

          // Use brighter particle's color for the line
          const ci = data.colors[i];
          const cj = data.colors[j];
          const brighterColor = ci.getHSL({ h: 0, s: 0, l: 0 }).l >= cj.getHSL({ h: 0, s: 0, l: 0 }).l ? ci : cj;

          lineColors[li] = brighterColor.r * alpha;
          lineColors[li + 1] = brighterColor.g * alpha;
          lineColors[li + 2] = brighterColor.b * alpha;
          lineColors[li + 3] = brighterColor.r * alpha;
          lineColors[li + 4] = brighterColor.g * alpha;
          lineColors[li + 5] = brighterColor.b * alpha;

          lineIdx++;
        }
      }
    }

    // Update line geometry
    const lineGeo = linesRef.current.geometry as THREE.BufferGeometry;
    lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions.slice(0, lineIdx * 6), 3));
    lineGeo.setAttribute("color", new THREE.BufferAttribute(lineColors.slice(0, lineIdx * 6), 3));
    lineGeo.attributes.position.needsUpdate = true;
    lineGeo.attributes.color.needsUpdate = true;
    lineGeo.setDrawRange(0, lineIdx * 2);
  });

  return (
    <>
      {/* Particles */}
      <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial transparent opacity={0.8} blending={THREE.AdditiveBlending} />
      </instancedMesh>

      {/* Connection lines */}
      <lineSegments ref={linesRef}>
        <bufferGeometry />
        <lineBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} />
      </lineSegments>
    </>
  );
}

// --- Exported wrapper ---
export function ParticleConstellation() {
  const mousePos = useRef<{ x: number; y: number } | null>(null);
  const [visible, setVisible] = useState(false);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    mousePos.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleMouseLeave = useCallback(() => {
    mousePos.current = null;
  }, []);

  // Fade in on mount
  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        opacity: visible ? 1 : 0,
        transition: "opacity 1s ease-in",
        pointerEvents: "auto",
      }}
    >
      <Canvas
        camera={{ position: [0, 0, 15], fov: 50 }}
        dpr={[1, 1.5]}
        gl={{ antialias: false, alpha: true }}
        style={{ pointerEvents: "none" }}
      >
        <ConstellationScene mousePos={mousePos} />
      </Canvas>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors related to ParticleConstellation.

**Step 3: Commit**

```bash
git add src/components/ParticleConstellation.tsx
git commit -m "✨ feat(empty-state): add particle constellation Three.js component"
```

---

### Task 3: Integrate into BriefView empty state

**Files:**
- Modify: `src/components/BriefView.tsx`

**Step 1: Update BriefView to render constellation behind CTA**

In `BriefView.tsx`, add the import at the top:

```tsx
import { ParticleConstellation } from "./ParticleConstellation";
```

Replace the empty state return (lines 18-53) with:

```tsx
    return (
      <div className="relative h-screen">
        <ParticleConstellation />
        <div className="relative z-10 flex flex-col items-center justify-center h-full gap-3">
          <p className="text-sm" style={{ color: "var(--ds-secondary)", fontSize: "14px" }}>
            Enter a ticket ID to get started
          </p>
          <kbd
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded"
            style={{
              background: "#111318",
              border: "1px solid var(--ds-border)",
              borderRadius: "3px",
              fontSize: "11px",
              color: "var(--ds-tertiary)",
              fontFamily: "var(--font-mono)",
            }}
          >
            Cmd+K
          </kbd>
          <button
            onClick={() => navigate(`/brief/${DEMO_TICKET_ID}`)}
            className="mt-4 transition-opacity hover:opacity-80"
            style={{
              background: "none",
              border: "none",
              color: "var(--ds-tertiary)",
              fontSize: "12px",
              cursor: "pointer",
              padding: 0,
              textDecoration: "underline",
              textUnderlineOffset: "2px",
            }}
          >
            or try with sample data
          </button>
        </div>
      </div>
    );
```

The key changes:
- Outer `div` is `relative h-screen` to contain the absolute-positioned canvas
- `ParticleConstellation` renders behind everything at z-index 0
- CTA content gets `relative z-10` to float above the canvas
- `h-screen` changed to `h-full` on inner div since outer now owns the height

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors.

**Step 3: Verify dev server runs**

Run: `npm run dev`
Expected: Vite dev server starts without errors. Open browser to verify particles render behind CTA.

**Step 4: Commit**

```bash
git add src/components/BriefView.tsx
git commit -m "💄 feat(empty-state): integrate particle constellation into BriefView"
```

---

### Task 4: Visual tuning and polish

**Files:**
- Modify: `src/components/ParticleConstellation.tsx`

This task is for manual visual verification and adjustment. After seeing the constellation render in the browser:

**Step 1: Check visual balance**

Open the app and verify:
- Particles are visible but subtle against `#020617` background
- Colored particles are distinguishable but not garish
- Connection lines appear and disappear smoothly
- Mouse repulsion feels natural and responsive
- CTA text remains clearly readable

**Step 2: Tune constants if needed**

Likely adjustments:
- `PARTICLE_COUNT` — increase/decrease density
- `CONNECTION_DISTANCE` — wider/narrower connection threshold
- `CONNECTION_OPACITY` — line brightness
- `DRIFT_SPEED` — faster/slower movement
- `MOUSE_RADIUS` / `MOUSE_FORCE` — interaction sensitivity
- Particle `opacity` on the material — overall brightness

**Step 3: Test reduced motion**

Enable "Reduce motion" in macOS System Settings > Accessibility > Display.
Verify the constellation renders as a static image with no animation.

**Step 4: Commit any tuning changes**

```bash
git add src/components/ParticleConstellation.tsx
git commit -m "🎨 style(empty-state): tune particle constellation visual parameters"
```
