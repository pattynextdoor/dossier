import { useRef, useMemo, useCallback, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

// --- Constants ---
const PARTICLE_COUNT = 90;
const BOUNDS = { x: 16, y: 10, z: 6 };
const CONNECTION_DISTANCE = 2.8;
const CONNECTION_DISTANCE_SQ = CONNECTION_DISTANCE * CONNECTION_DISTANCE;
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

// --- Simple 2D Perlin noise (no external dependency) ---
// Uses a permutation table and gradient-based interpolation.
function createNoise() {
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) perm[i] = i;
  // Fisher-Yates shuffle the first 256 entries
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  // Mirror to avoid index wrapping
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

// --- Particle data initialization ---
interface ParticleData {
  positions: Float32Array;
  colors: THREE.Color[];
  luminances: number[]; // pre-computed for connection line brightness comparison
  sizes: number[];
  noiseOffsets: Float32Array; // 3 per particle (ox, oy, oz)
}

function initParticles(): ParticleData {
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors: THREE.Color[] = [];
  const luminances: number[] = [];
  const sizes: number[] = [];
  const noiseOffsets = new Float32Array(PARTICLE_COUNT * 3);

  const hslTemp = { h: 0, s: 0, l: 0 };

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    // Scatter particles randomly within bounds
    positions[i3] = (Math.random() - 0.5) * BOUNDS.x * 2;
    positions[i3 + 1] = (Math.random() - 0.5) * BOUNDS.y * 2;
    positions[i3 + 2] = (Math.random() - 0.5) * BOUNDS.z * 2;

    // ~40% source brand color, ~60% neutral gray
    let color: THREE.Color;
    if (Math.random() < 0.4) {
      const brandColor =
        SOURCE_COLORS[Math.floor(Math.random() * SOURCE_COLORS.length)];
      color = new THREE.Color(brandColor);
    } else {
      const grey =
        THREE.MathUtils.randInt(NEUTRAL_RANGE.min, NEUTRAL_RANGE.max) / 255;
      color = new THREE.Color(grey, grey, grey);
    }
    colors.push(color);
    color.getHSL(hslTemp);
    luminances.push(hslTemp.l);

    // Randomized sphere radius (scaled up later via instance matrix)
    sizes.push(THREE.MathUtils.randFloat(0.03, 0.06));

    // Unique noise offsets so each particle drifts independently
    noiseOffsets[i3] = Math.random() * 100;
    noiseOffsets[i3 + 1] = Math.random() * 100;
    noiseOffsets[i3 + 2] = Math.random() * 100;
  }

  return { positions, colors, luminances, sizes, noiseOffsets };
}

// --- Wrap particle back into bounds seamlessly ---
function wrap(val: number, bound: number): number {
  if (val > bound) return -bound + (val - bound);
  if (val < -bound) return bound + (val + bound);
  return val;
}

// --- Inner scene component (runs inside R3F Canvas) ---
// Receives the mouse position ref from the outer wrapper so we can convert
// screen coords to world-space for the repulsion effect.
function ConstellationScene({
  mousePos,
}: {
  mousePos: React.RefObject<{ x: number; y: number } | null>;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const linesRef = useRef<THREE.LineSegments>(null);
  const { viewport } = useThree();

  const noise = useMemo(() => createNoise(), []);
  const data = useMemo(() => initParticles(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const elapsed = useRef(0);
  const frameDelta = useRef(0);

  // Pre-allocate line geometry buffers (worst case: every pair connected)
  const maxLines = (PARTICLE_COUNT * (PARTICLE_COUNT - 1)) / 2;
  const linePositions = useMemo(() => new Float32Array(maxLines * 6), [maxLines]);
  const lineColors = useMemo(() => new Float32Array(maxLines * 6), [maxLines]);

  // Create stable BufferAttributes once — reused every frame via needsUpdate
  const linePosAttr = useMemo(() => new THREE.BufferAttribute(linePositions, 3), [linePositions]);
  const lineColorAttr = useMemo(() => new THREE.BufferAttribute(lineColors, 3), [lineColors]);

  // Check reduced motion preference once on mount
  const prefersReducedMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  // Set initial instance colors and attach line geometry attributes on mount
  useEffect(() => {
    if (!meshRef.current) return;
    data.colors.forEach((color, i) => {
      meshRef.current!.setColorAt(i, color);
    });
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  }, [data.colors]);

  useEffect(() => {
    if (!linesRef.current) return;
    const geo = linesRef.current.geometry;
    geo.setAttribute("position", linePosAttr);
    geo.setAttribute("color", lineColorAttr);
  }, [linePosAttr, lineColorAttr]);

  useFrame((_state, delta) => {
    if (!meshRef.current || !linesRef.current) return;

    // 30fps cap — accumulate delta and skip frames until we hit the interval.
    // This saves GPU on high-refresh-rate displays.
    frameDelta.current += delta;
    if (frameDelta.current < FRAME_INTERVAL) return;
    // Use accumulated time for consistent drift speed across all refresh rates
    const accumulated = frameDelta.current;
    frameDelta.current = 0;

    if (!prefersReducedMotion) {
      elapsed.current += DRIFT_SPEED * accumulated * 60;
    }

    const t = elapsed.current;
    const pos = data.positions;

    // Convert mouse screen coords to approximate world coords
    let mx = 0;
    let my = 0;
    let hasMouse = false;
    if (mousePos.current) {
      mx = (mousePos.current.x / window.innerWidth) * 2 - 1;
      my = -(mousePos.current.y / window.innerHeight) * 2 + 1;
      mx *= viewport.width / 2;
      my *= viewport.height / 2;
      hasMouse = true;
    }

    // Update particle positions via noise drift + mouse repulsion
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const ox = data.noiseOffsets[i3];
      const oy = data.noiseOffsets[i3 + 1];
      const oz = data.noiseOffsets[i3 + 2];

      if (!prefersReducedMotion) {
        // Noise-based drift: each axis samples a different pair of noise offsets
        pos[i3] += noise(ox + t * 0.01, oy) * DRIFT_SPEED * 0.5;
        pos[i3 + 1] += noise(oy + t * 0.01, oz) * DRIFT_SPEED * 0.5;
        pos[i3 + 2] += noise(oz + t * 0.01, ox) * DRIFT_SPEED * 0.3;

        // Mouse repulsion in XY plane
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

        // Seamless bounds wrapping
        pos[i3] = wrap(pos[i3], BOUNDS.x);
        pos[i3 + 1] = wrap(pos[i3 + 1], BOUNDS.y);
        pos[i3 + 2] = wrap(pos[i3 + 2], BOUNDS.z);
      }

      // Write updated position + scale into the instance matrix
      dummy.position.set(pos[i3], pos[i3 + 1], pos[i3 + 2]);
      dummy.scale.setScalar(data.sizes[i] * 20);
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;

    // Build connection lines between nearby particles
    let lineIdx = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      for (let j = i + 1; j < PARTICLE_COUNT; j++) {
        const j3 = j * 3;
        const dx = pos[i3] - pos[j3];
        const dy = pos[i3 + 1] - pos[j3 + 1];
        const dz = pos[i3 + 2] - pos[j3 + 2];
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < CONNECTION_DISTANCE_SQ) {
          const dist = Math.sqrt(distSq);
          // Opacity fades linearly to 0 at the connection threshold
          const alpha = (1 - dist / CONNECTION_DISTANCE) * CONNECTION_OPACITY;
          const li = lineIdx * 6;

          linePositions[li] = pos[i3];
          linePositions[li + 1] = pos[i3 + 1];
          linePositions[li + 2] = pos[i3 + 2];
          linePositions[li + 3] = pos[j3];
          linePositions[li + 4] = pos[j3 + 1];
          linePositions[li + 5] = pos[j3 + 2];

          // Line inherits the brighter endpoint's color (pre-computed luminance)
          const brighterColor =
            data.luminances[i] >= data.luminances[j]
              ? data.colors[i]
              : data.colors[j];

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

    // Mark pre-allocated attributes as needing GPU upload; setDrawRange limits
    // how much of the buffer is actually rendered (tail data is harmless).
    linePosAttr.needsUpdate = true;
    lineColorAttr.needsUpdate = true;
    linesRef.current.geometry.setDrawRange(0, lineIdx * 2);
  });

  return (
    <>
      {/* Particles rendered as a single instanced draw call */}
      <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial
          transparent
          opacity={0.8}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>

      {/* Dynamic connection lines between nearby particles */}
      <lineSegments ref={linesRef}>
        <bufferGeometry />
        <lineBasicMaterial
          vertexColors
          transparent
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
    </>
  );
}

// --- Exported wrapper ---
// The outer div captures mouse events (pointer-events: auto) while the Canvas
// itself is pointer-events: none so it doesn't block clicks on UI above it.
export function ParticleConstellation() {
  const mousePos = useRef<{ x: number; y: number } | null>(null);
  const [visible, setVisible] = useState(false);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    mousePos.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleMouseLeave = useCallback(() => {
    mousePos.current = null;
  }, []);

  // Trigger fade-in on mount by flipping opacity on the next frame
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
