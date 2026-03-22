import { useRef, useMemo, useCallback, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

// --- Constants ---

// Nebula cloud: dense sphere positioned above the CTA text
const NEBULA_COUNT = 1500;
const NEBULA_RADIUS = 2.8;
const NEBULA_CENTER = { x: 0, y: 3.5, z: 0 };

// Ambient dust: scattered background particles across the full viewport
const DUST_COUNT = 60;
const DUST_BOUNDS = { x: 18, y: 12 };

const MOUSE_RADIUS = 4;
const MOUSE_FORCE = 0.02;
const DRIFT_SPEED = 0.03;
const FPS_CAP = 30;
const FRAME_INTERVAL = 1 / FPS_CAP;


// --- Simple 2D Perlin noise ---
function createNoise() {
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  function fade(t: number) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a: number, b: number, t: number) {
    return a + t * (b - a);
  }
  function grad(hash: number, x: number, y: number) {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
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
      v,
    );
  };
}

// --- Random point inside a sphere (uniform distribution) ---
function randomInSphere(radius: number): [number, number, number] {
  let x, y, z;
  do {
    x = (Math.random() * 2 - 1);
    y = (Math.random() * 2 - 1);
    z = (Math.random() * 2 - 1);
  } while (x * x + y * y + z * z > 1);
  return [x * radius, y * radius, z * radius];
}

// --- Data structures ---
const TOTAL_POINTS = NEBULA_COUNT + DUST_COUNT;

interface ParticleConstellationProps {
  mode?: 'idle' | 'loading';
  progress?: number;          // 0-1
  activeSources?: string[];   // source types whose color bands should activate
}

interface SceneData {
  positions: Float32Array;
  basePositions: Float32Array;
  colors: Float32Array;
  baseColors: Float32Array;  // original colors before depth dimming
  sizes: Float32Array;
  noiseOffsets: Float32Array;
  scatteredPositions: Float32Array;   // random viewport-wide positions
  nebulaPositions: Float32Array;      // target nebula sphere positions
  sourceBands: Uint8Array;            // which source band (0=neutral, 1=amber/granola, 2=blue/jira, 3=purple/linear, 4=pink/slack)
}

function initScene(): SceneData {
  const positions = new Float32Array(TOTAL_POINTS * 3);
  const basePositions = new Float32Array(TOTAL_POINTS * 3);
  const colors = new Float32Array(TOTAL_POINTS * 3);
  const sizes = new Float32Array(TOTAL_POINTS);
  const noiseOffsets = new Float32Array(TOTAL_POINTS * 3);
  const scatteredPositions = new Float32Array(TOTAL_POINTS * 3);
  const nebulaPositions = new Float32Array(TOTAL_POINTS * 3);
  const sourceBands = new Uint8Array(TOTAL_POINTS);

  let idx = 0;

  // --- Nebula particles: dense sphere with core concentration ---
  for (let i = 0; i < NEBULA_COUNT; i++, idx++) {
    const i3 = idx * 3;
    const [sx, sy, sz] = randomInSphere(NEBULA_RADIUS);
    const x = sx + NEBULA_CENTER.x;
    const y = sy + NEBULA_CENTER.y;
    const z = sz + NEBULA_CENTER.z;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;
    basePositions[i3] = x;
    basePositions[i3 + 1] = y;
    basePositions[i3 + 2] = z;

    // Store nebula target positions (where particles coalesce to)
    nebulaPositions[i3] = x;
    nebulaPositions[i3 + 1] = y;
    nebulaPositions[i3 + 2] = z;

    // Scattered positions: spread across viewport for loading start state
    scatteredPositions[i3] = (Math.random() - 0.5) * 36;
    scatteredPositions[i3 + 1] = (Math.random() - 0.5) * 24;
    scatteredPositions[i3 + 2] = (Math.random() - 0.5) * 8;

    const dist = Math.sqrt(sx * sx + sy * sy + sz * sz) / NEBULA_RADIUS;
    const intensity = THREE.MathUtils.lerp(0.7, 0.15, dist);

    // Colors layered by latitude (Y position within sphere, -1 to 1)
    // Top: neutral → amber → blue → purple → pink at bottom
    const latitude = sy / NEBULA_RADIUS; // -1 (bottom) to 1 (top)
    let brandColor: THREE.Color | null = null;
    let band = 0;

    if (latitude > 0.3 && Math.random() < 0.3) {
      // Upper band: amber (Granola)
      brandColor = new THREE.Color("#F59E0B");
      band = 1;
    } else if (latitude > -0.1 && latitude <= 0.3 && Math.random() < 0.35) {
      // Mid-upper: blue (Jira)
      brandColor = new THREE.Color(Math.random() < 0.5 ? "#4c9aff" : "#1868DB");
      band = 2;
    } else if (latitude > -0.5 && latitude <= -0.1 && Math.random() < 0.35) {
      // Mid-lower: purple (Linear)
      brandColor = new THREE.Color("#5E6AD2");
      band = 3;
    } else if (latitude <= -0.5 && Math.random() < 0.4) {
      // Bottom band: pink (Slack)
      brandColor = new THREE.Color("#E01E5A");
      band = 4;
    }

    sourceBands[idx] = band;

    if (brandColor) {
      colors[i3] = brandColor.r * intensity;
      colors[i3 + 1] = brandColor.g * intensity;
      colors[i3 + 2] = brandColor.b * intensity;
    } else {
      const brightness = THREE.MathUtils.lerp(0.4, 0.06, dist);
      colors[i3] = brightness;
      colors[i3 + 1] = brightness;
      colors[i3 + 2] = brightness;
    }

    // Core particles larger, edge particles tiny — creates density gradient
    sizes[idx] = THREE.MathUtils.lerp(2.5, 0.8, dist);

    noiseOffsets[i3] = Math.random() * 100;
    noiseOffsets[i3 + 1] = Math.random() * 100;
    noiseOffsets[i3 + 2] = Math.random() * 100;
  }

  // --- Ambient dust ---
  for (let i = 0; i < DUST_COUNT; i++, idx++) {
    const i3 = idx * 3;
    const x = (Math.random() - 0.5) * DUST_BOUNDS.x * 2;
    const y = (Math.random() - 0.5) * DUST_BOUNDS.y * 2;
    const z = (Math.random() - 0.5) * 4;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;
    basePositions[i3] = x;
    basePositions[i3 + 1] = y;
    basePositions[i3 + 2] = z;

    // Dust particles don't coalesce — same position for both states
    scatteredPositions[i3] = x;
    scatteredPositions[i3 + 1] = y;
    scatteredPositions[i3 + 2] = z;
    nebulaPositions[i3] = x;
    nebulaPositions[i3 + 1] = y;
    nebulaPositions[i3 + 2] = z;
    sourceBands[idx] = 0;

    const grey = THREE.MathUtils.randFloat(0.12, 0.25);
    colors[i3] = grey;
    colors[i3 + 1] = grey;
    colors[i3 + 2] = grey;
    sizes[idx] = THREE.MathUtils.randFloat(1.0, 1.5);

    noiseOffsets[i3] = Math.random() * 100;
    noiseOffsets[i3 + 1] = Math.random() * 100;
    noiseOffsets[i3 + 2] = Math.random() * 100;
  }

  // Copy colors as base reference for depth dimming
  const baseColors = new Float32Array(colors);

  return { positions, basePositions, colors, baseColors, sizes, noiseOffsets, scatteredPositions, nebulaPositions, sourceBands };
}

// --- Generate a circular particle texture ---
function createCircleTexture(): THREE.Texture {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.6, "rgba(255,255,255,0.8)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// --- Easing for smooth progress transitions ---
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// --- Map source bands to connector source types ---
const BAND_SOURCES: Record<number, string[]> = {
  1: ['granola'],
  2: ['jira', 'confluence'],
  3: ['linear', 'github'],
  4: ['slack'],
};

// --- Inner scene component ---
interface ConstellationSceneProps {
  mousePos: React.RefObject<{ x: number; y: number } | null>;
  mode: 'idle' | 'loading';
  progress: number;
  activeSources?: string[];
}

function ConstellationScene({
  mousePos,
  mode,
  progress,
  activeSources,
}: ConstellationSceneProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const { viewport } = useThree();

  const noise = useMemo(() => createNoise(), []);
  const data = useMemo(() => initScene(), []);
  const circleMap = useMemo(() => createCircleTexture(), []);

  // In loading mode, start particles at scattered positions
  const initialized = useRef(false);
  if (!initialized.current && mode === 'loading') {
    data.positions.set(data.scatteredPositions);
    data.basePositions.set(data.scatteredPositions);
    initialized.current = true;
  }
  const elapsed = useRef(0);
  const frameDelta = useRef(0);
  // Smooth progress chases the target so particles migrate gradually
  // instead of teleporting when pipeline stages jump
  const smoothProgress = useRef(0);

  const prefersReducedMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  useFrame((_state, delta) => {
    if (!pointsRef.current) return;

    frameDelta.current += delta;
    if (frameDelta.current < FRAME_INTERVAL) return;
    const accumulated = frameDelta.current;
    frameDelta.current = 0;

    if (!prefersReducedMotion) {
      elapsed.current += accumulated;
    }

    const t = elapsed.current;
    const pos = data.positions;
    const base = data.basePositions;
    const cols = data.colors;
    const baseCols = data.baseColors;

    // --- LOADING MODE ---
    if (mode === 'loading') {
      // Chase the target progress with damping — prevents teleporting
      // when pipeline stages jump (e.g., 0.15 → 0.7). The 0.02 factor
      // means ~50 frames to cover 63% of the gap, giving a smooth ~1.5s
      // migration at 30fps.
      const target = Math.min(progress, 1);
      smoothProgress.current += (target - smoothProgress.current) * 0.02;
      // Snap when very close to avoid asymptotic crawl
      if (Math.abs(target - smoothProgress.current) < 0.001) {
        smoothProgress.current = target;
      }
      const easedProgress = easeInOutCubic(smoothProgress.current);

      // Gentle rotation — nearly still when scattered, picks up as sphere forms
      const loadingRotSpeed = THREE.MathUtils.lerp(0.03, 0.15, easedProgress);
      const loadingRotAngle = loadingRotSpeed * accumulated;
      const loadingCosR = Math.cos(loadingRotAngle);
      const loadingSinR = Math.sin(loadingRotAngle);

      // Drift amplitude — visible wandering when scattered, settling as sphere forms
      const driftAmp = THREE.MathUtils.lerp(0.5, 0.08, easedProgress);

      for (let i = 0; i < NEBULA_COUNT; i++) {
        const i3 = i * 3;
        const ox = data.noiseOffsets[i3];
        const oy = data.noiseOffsets[i3 + 1];
        const oz = data.noiseOffsets[i3 + 2];

        // Lerp between scattered and nebula target positions
        const targetX = data.nebulaPositions[i3];
        const targetY = data.nebulaPositions[i3 + 1];
        const targetZ = data.nebulaPositions[i3 + 2];
        const scatX = data.scatteredPositions[i3];
        const scatY = data.scatteredPositions[i3 + 1];
        const scatZ = data.scatteredPositions[i3 + 2];

        let px = THREE.MathUtils.lerp(scatX, targetX, easedProgress);
        let py = THREE.MathUtils.lerp(scatY, targetY, easedProgress);
        let pz = THREE.MathUtils.lerp(scatZ, targetZ, easedProgress);

        // Smooth wandering offset — noise as position displacement, not per-frame delta.
        // Slow time factor (0.06) = gentle float, driftAmp = visible movement.
        px += noise(ox + t * 0.06, oy) * driftAmp;
        py += noise(oy + t * 0.06, oz) * driftAmp;
        pz += noise(oz + t * 0.06, ox) * driftAmp * 0.5;

        // Rotate around nebula center (only when partially formed)
        if (easedProgress > 0.3) {
          const lx = px - NEBULA_CENTER.x;
          const lz = pz - NEBULA_CENTER.z;
          px = lx * loadingCosR - lz * loadingSinR + NEBULA_CENTER.x;
          pz = lx * loadingSinR + lz * loadingCosR + NEBULA_CENTER.z;
        }

        pos[i3] = px;
        pos[i3 + 1] = py;
        pos[i3 + 2] = pz;

        // COLOR: smoothly chase from grey → brand as sources activate
        const band = data.sourceBands[i];
        const bandSources = BAND_SOURCES[band];
        const isActive = band === 0
          ? easedProgress > 0.85  // neutral particles activate late
          : bandSources?.some((s) => activeSources?.includes(s)) ?? false;

        // Compute target color, then chase it (smooth transition)
        const colorChase = 0.04; // ~25 frames to transition
        let targetR: number, targetG: number, targetB: number;
        if (isActive) {
          const colorProgress = Math.min(1, easedProgress * 1.5);
          targetR = THREE.MathUtils.lerp(0.15, baseCols[i3], colorProgress);
          targetG = THREE.MathUtils.lerp(0.15, baseCols[i3 + 1], colorProgress);
          targetB = THREE.MathUtils.lerp(0.15, baseCols[i3 + 2], colorProgress);
        } else {
          targetR = 0.12;
          targetG = 0.12;
          targetB = 0.12;
        }
        cols[i3] += (targetR - cols[i3]) * colorChase;
        cols[i3 + 1] += (targetG - cols[i3 + 1]) * colorChase;
        cols[i3 + 2] += (targetB - cols[i3 + 2]) * colorChase;
      }

      // Dust particles: same as idle (gentle drift)
      for (let i = 0; i < DUST_COUNT; i++) {
        const idx = NEBULA_COUNT + i;
        const i3 = idx * 3;
        const ox = data.noiseOffsets[i3];
        const oy = data.noiseOffsets[i3 + 1];
        const oz = data.noiseOffsets[i3 + 2];
        pos[i3] += noise(ox + t * 0.1, oy) * 0.008;
        pos[i3 + 1] += noise(oy + t * 0.1, oz) * 0.008;
        pos[i3] += (base[i3] - pos[i3]) * 0.001;
        pos[i3 + 1] += (base[i3 + 1] - pos[i3 + 1]) * 0.001;
      }

      pointsRef.current.geometry.attributes.position.needsUpdate = true;
      pointsRef.current.geometry.attributes.color.needsUpdate = true;
      return; // Skip idle animation
    }

    // Convert mouse to world coords
    let mx = 0, my = 0;
    let hasMouse = false;
    if (mousePos.current) {
      mx = (mousePos.current.x / window.innerWidth) * 2 - 1;
      my = -(mousePos.current.y / window.innerHeight) * 2 + 1;
      mx *= viewport.width / 2;
      my *= viewport.height / 2;
      hasMouse = true;
    }

    // Slow Y-axis rotation
    const rotSpeed = 0.15;
    const rotAngle = prefersReducedMotion ? 0 : rotSpeed * accumulated;
    const cosR = Math.cos(rotAngle);
    const sinR = Math.sin(rotAngle);

    if (!prefersReducedMotion) {
      // --- Animate nebula ---
      for (let i = 0; i < NEBULA_COUNT; i++) {
        const i3 = i * 3;
        const ox = data.noiseOffsets[i3];
        const oy = data.noiseOffsets[i3 + 1];
        const oz = data.noiseOffsets[i3 + 2];

        // Rotate around nebula center on Y axis
        const lx = pos[i3] - NEBULA_CENTER.x;
        const lz = pos[i3 + 2] - NEBULA_CENTER.z;
        pos[i3] = lx * cosR - lz * sinR + NEBULA_CENTER.x;
        pos[i3 + 2] = lx * sinR + lz * cosR + NEBULA_CENTER.z;

        // Noise drift
        pos[i3] += noise(ox + t * 0.15, oy) * DRIFT_SPEED * 0.3;
        pos[i3 + 1] += noise(oy + t * 0.15, oz) * DRIFT_SPEED * 0.3;
        pos[i3 + 2] += noise(oz + t * 0.15, ox) * DRIFT_SPEED * 0.15;

        // Rotate base positions in lockstep
        const blx = base[i3] - NEBULA_CENTER.x;
        const blz = base[i3 + 2] - NEBULA_CENTER.z;
        base[i3] = blx * cosR - blz * sinR + NEBULA_CENTER.x;
        base[i3 + 2] = blx * sinR + blz * cosR + NEBULA_CENTER.z;

        // Strong tether for tight sphere
        const tether = 0.04;
        pos[i3] += (base[i3] - pos[i3]) * tether;
        pos[i3 + 1] += (base[i3 + 1] - pos[i3 + 1]) * tether;
        pos[i3 + 2] += (base[i3 + 2] - pos[i3 + 2]) * tether;

        // Mouse repulsion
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
      }

      // --- Animate dust ---
      for (let i = 0; i < DUST_COUNT; i++) {
        const idx = NEBULA_COUNT + i;
        const i3 = idx * 3;
        const ox = data.noiseOffsets[i3];
        const oy = data.noiseOffsets[i3 + 1];
        const oz = data.noiseOffsets[i3 + 2];

        pos[i3] += noise(ox + t * 0.1, oy) * 0.008;
        pos[i3 + 1] += noise(oy + t * 0.1, oz) * 0.008;

        pos[i3] += (base[i3] - pos[i3]) * 0.001;
        pos[i3 + 1] += (base[i3 + 1] - pos[i3 + 1]) * 0.001;
      }
    }

    // Depth dimming: dim particles further from camera (higher Z = further back)
    // Nebula Z range is roughly NEBULA_CENTER.z ± NEBULA_RADIUS
    for (let i = 0; i < NEBULA_COUNT; i++) {
      const i3 = i * 3;
      // Local Z relative to nebula center, normalized to -1..1
      const localZ = (pos[i3 + 2] - NEBULA_CENTER.z) / NEBULA_RADIUS;
      // Front (localZ = -1) → full brightness, back (localZ = 1) → dimmed
      const depthFade = THREE.MathUtils.clamp(1.0 - localZ * 0.4, 0.3, 1.0);
      cols[i3] = baseCols[i3] * depthFade;
      cols[i3 + 1] = baseCols[i3 + 1] * depthFade;
      cols[i3 + 2] = baseCols[i3 + 2] * depthFade;
    }

    pointsRef.current.geometry.attributes.position.needsUpdate = true;
    pointsRef.current.geometry.attributes.color.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[data.positions, 3]}
        />
        <bufferAttribute
          attach="attributes-color"
          args={[data.colors, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        vertexColors
        transparent
        opacity={0.9}
        size={0.14}
        sizeAttenuation
        map={circleMap}
        alphaMap={circleMap}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

// --- Exported wrapper ---
export function ParticleConstellation({ mode = 'idle', progress = 1, activeSources }: ParticleConstellationProps) {
  const mousePos = useRef<{ x: number; y: number } | null>(null);
  const [visible, setVisible] = useState(false);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    mousePos.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleMouseLeave = useCallback(() => {
    mousePos.current = null;
  }, []);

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
        transition: "opacity 1.5s ease-in",
        pointerEvents: "auto",
      }}
    >
      <Canvas
        camera={{ position: [0, 0, 20], fov: 50 }}
        dpr={[1, 1.5]}
        gl={{ antialias: false, alpha: true }}
        style={{ pointerEvents: "none" }}
      >
        <ConstellationScene mousePos={mousePos} mode={mode} progress={progress} activeSources={activeSources} />
      </Canvas>
    </div>
  );
}
