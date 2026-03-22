# Nebula Loading State Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the flat 2D loading animation with the particle nebula acting as a progress indicator — particles start scattered and coalesce into formation as the pipeline progresses.

**Architecture:** The existing `ParticleConstellation` component gains a `mode` prop (`'idle'` | `'loading'`). In loading mode, `initScene()` places particles in scattered positions. The `useFrame` loop lerps particles from scattered → nebula positions using an eased progress value. Colors transition from grey → brand colors as sources activate. `BriefLoading` is replaced with a thin status line overlay on top of the constellation. @ threejs-fundamentals for scene/buffer setup, @ threejs-animation for procedural lerp/easing patterns.

**Tech Stack:** React, TypeScript, Three.js, @react-three/fiber, existing Perlin noise + particle system

---

### Task 1: Add loading mode props and scattered initial positions to ParticleConstellation

**Files:**
- Modify: `src/components/ParticleConstellation.tsx`

**Step 1: Add props interface**

Currently `ParticleConstellation` takes no props. Add an interface:

```tsx
interface ParticleConstellationProps {
  mode?: 'idle' | 'loading';
  progress?: number;          // 0-1
  activeSources?: string[];   // source types whose color bands should activate
}
```

Update the exported component signature:
```tsx
export function ParticleConstellation({
  mode = 'idle',
  progress = 1,
  activeSources,
}: ParticleConstellationProps) {
```

Pass `mode`, `progress`, and `activeSources` down to `ConstellationScene` as props (add them to its props interface too).

**Step 2: Add scattered positions to SceneData**

In the `SceneData` interface, add two new arrays:

```typescript
interface SceneData {
  positions: Float32Array;
  basePositions: Float32Array;
  colors: Float32Array;
  baseColors: Float32Array;
  sizes: Float32Array;
  noiseOffsets: Float32Array;
  scatteredPositions: Float32Array;   // NEW: random viewport-wide positions
  nebulaPositions: Float32Array;      // NEW: target nebula sphere positions
  sourceBands: Uint8Array;            // NEW: which source band each particle belongs to (0=neutral, 1=amber/granola, 2=blue/jira, 3=purple/linear, 4=pink/slack)
}
```

**Step 3: Generate scattered positions and source bands in initScene()**

After the existing nebula particle loop in `initScene()`, store the nebula positions as targets and generate scattered positions. Add this logic:

For nebula particles (indices 0 to NEBULA_COUNT-1):
```typescript
// Store nebula positions as targets
nebulaPositions[i3] = x;
nebulaPositions[i3 + 1] = y;
nebulaPositions[i3 + 2] = z;

// Generate scattered positions (wide viewport spread)
scatteredPositions[i3] = (Math.random() - 0.5) * 36;     // wide X spread
scatteredPositions[i3 + 1] = (Math.random() - 0.5) * 24; // wide Y spread
scatteredPositions[i3 + 2] = (Math.random() - 0.5) * 8;  // moderate Z spread

// Assign source band based on latitude (same logic as color assignment)
// 0=neutral (grey), 1=amber (granola), 2=blue (jira/confluence), 3=purple (linear/github), 4=pink (slack)
const latitude = sy / NEBULA_RADIUS;
let band = 0;
if (latitude > 0.3 && brandColor && /* amber check */) band = 1;
else if (latitude > -0.1 && latitude <= 0.3 && brandColor && /* blue check */) band = 2;
else if (latitude > -0.5 && latitude <= -0.1 && brandColor && /* purple check */) band = 3;
else if (latitude <= -0.5 && brandColor && /* pink check */) band = 4;
sourceBands[idx] = band;
```

The source band assignment must happen inside the existing color assignment `if/else if` chain. When `brandColor` is set to amber, `band = 1`. When blue, `band = 2`. When purple, `band = 3`. When pink, `band = 4`. When no brandColor (grey), `band = 0`.

For dust particles (NEBULA_COUNT to TOTAL_POINTS-1):
```typescript
// Dust uses its normal position as both scattered and nebula target
scatteredPositions[i3] = x;
scatteredPositions[i3 + 1] = y;
scatteredPositions[i3 + 2] = z;
nebulaPositions[i3] = x;
nebulaPositions[i3 + 1] = y;
nebulaPositions[i3 + 2] = z;
sourceBands[idx] = 0; // neutral
```

**Step 4: Set initial positions based on mode**

After `initScene()` returns, if `mode === 'loading'`, copy `scatteredPositions` into `positions` (and `basePositions`) so particles start scattered:

In `ConstellationScene`, after `const data = useMemo(() => initScene(), []);`, add:

```typescript
// On first render in loading mode, start from scattered positions
const initialized = useRef(false);
if (!initialized.current && mode === 'loading') {
  data.positions.set(data.scatteredPositions);
  data.basePositions.set(data.scatteredPositions);
  initialized.current = true;
}
```

**Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors (props are optional with defaults, so existing usages still work)

**Step 6: Commit**

```bash
git add src/components/ParticleConstellation.tsx
git commit -m "✨ feat(loading): add loading mode props and scattered positions to particle system"
```

---

### Task 2: Implement progress-driven particle migration in useFrame

**Files:**
- Modify: `src/components/ParticleConstellation.tsx`

**Step 1: Add easing function**

Add this utility function before `ConstellationScene`:

```typescript
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
```

**Step 2: Add source band to source type mapping**

Add this constant:

```typescript
const BAND_SOURCES: Record<number, string[]> = {
  1: ['granola'],
  2: ['jira', 'confluence'],
  3: ['linear', 'github'],
  4: ['slack'],
};
```

**Step 3: Modify the useFrame loop for loading mode**

Inside `useFrame`, before the existing nebula animation block, add a loading-mode branch. The key idea: in loading mode, we lerp positions from scattered → nebula targets using eased progress, and we lerp colors from grey → brand colors based on source activation.

```typescript
// --- LOADING MODE ---
if (mode === 'loading') {
  const easedProgress = easeInOutCubic(Math.min(progress, 1));

  // Dynamic rotation speed: fast when scattered, calm when formed
  const loadingRotSpeed = THREE.MathUtils.lerp(0.6, 0.15, easedProgress);
  const loadingRotAngle = loadingRotSpeed * accumulated;
  const loadingCosR = Math.cos(loadingRotAngle);
  const loadingSinR = Math.sin(loadingRotAngle);

  // Noise dampening: turbulent when scattered, calm when formed
  const noiseScale = THREE.MathUtils.lerp(1.5, 0.3, easedProgress);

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

    // Apply noise drift (dampened by progress)
    px += noise(ox + t * 0.15, oy) * DRIFT_SPEED * noiseScale;
    py += noise(oy + t * 0.15, oz) * DRIFT_SPEED * noiseScale;
    pz += noise(oz + t * 0.15, ox) * DRIFT_SPEED * noiseScale * 0.5;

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

    // COLOR: grey → brand, activated per source band
    const band = data.sourceBands[i];
    const bandSources = BAND_SOURCES[band];
    const isActive = band === 0
      ? easedProgress > 0.85  // neutral particles activate late
      : bandSources?.some((s) => activeSources?.includes(s)) ?? false;

    if (isActive) {
      // Lerp from grey to brand color
      const colorProgress = Math.min(1, easedProgress * 1.5);
      cols[i3] = THREE.MathUtils.lerp(0.15, baseCols[i3], colorProgress);
      cols[i3 + 1] = THREE.MathUtils.lerp(0.15, baseCols[i3 + 1], colorProgress);
      cols[i3 + 2] = THREE.MathUtils.lerp(0.15, baseCols[i3 + 2], colorProgress);
    } else {
      // Dim grey
      cols[i3] = 0.12;
      cols[i3 + 1] = 0.12;
      cols[i3 + 2] = 0.12;
    }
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
```

The `return` at the end skips the existing idle-mode animation. When `mode === 'idle'`, the existing code runs unchanged.

**Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 5: Commit**

```bash
git add src/components/ParticleConstellation.tsx
git commit -m "✨ feat(loading): implement progress-driven particle migration and color activation"
```

---

### Task 3: Create LoadingOverlay status line component

**Files:**
- Create: `src/components/LoadingOverlay.tsx`

**Step 1: Create the component**

This is a minimal overlay that shows the ticket ID and a single status line on top of the particle canvas. No typewriter effect — just a direct status update per stage.

```tsx
interface LoadingOverlayProps {
  ticketId: string;
  stage: string;
}

const STAGE_LABELS: Record<string, string> = {
  initializing: 'Initializing...',
  'fetching:jira': 'Fetching from Jira...',
  'fetching:github': 'Fetching from GitHub...',
  'fetching:slack': 'Fetching from Slack...',
  'fetching:confluence': 'Fetching from Confluence...',
  'fetching:linear': 'Fetching from Linear...',
  'fetching:granola': 'Fetching from Granola...',
  preprocessing: 'Preparing extraction...',
  'extracting:jira': 'Extracting from Jira...',
  'extracting:github': 'Extracting from GitHub...',
  'extracting:slack': 'Extracting from Slack...',
  'extracting:confluence': 'Extracting from Confluence...',
  'extracting:linear': 'Extracting from Linear...',
  'extracting:granola': 'Extracting from Granola...',
  reconciling: 'Cross-referencing intelligence...',
  generating: 'Compiling dossier...',
  completing: 'Complete.',
};

export function LoadingOverlay({ ticketId, stage }: LoadingOverlayProps) {
  const label = STAGE_LABELS[stage] ?? stage;

  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center z-10"
      style={{ pointerEvents: 'none' }}
    >
      <p
        className="font-mono"
        style={{
          fontSize: '13px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.05em',
          marginBottom: '12px',
        }}
      >
        DOSSIER: {ticketId}
      </p>
      <p
        className="font-mono"
        style={{
          fontSize: '11px',
          color: 'var(--ds-tertiary)',
          transition: 'opacity 300ms ease',
        }}
      >
        {label}
      </p>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/LoadingOverlay.tsx
git commit -m "✨ feat(loading): add minimal LoadingOverlay status line component"
```

---

### Task 4: Wire up BriefView to use nebula loading + crossfade transition

**Files:**
- Modify: `src/components/BriefView.tsx`

**Step 1: Rewrite the loading state in BriefView**

Currently when `status === "loading"`, BriefView renders `<BriefLoading>`. Replace this with the `ParticleConstellation` in loading mode + the `LoadingOverlay`.

The loading state also needs to track `progress` and `activeSources` derived from the `stage` prop. Import the progress function from BriefLoading (we'll extract it in Task 5), or inline a simplified version.

Add these imports:
```tsx
import { LoadingOverlay } from "./LoadingOverlay";
```

Add state for crossfade transition:
```tsx
const [showBrief, setShowBrief] = useState(false);
const [fadeOutNebula, setFadeOutNebula] = useState(false);
```

Add a helper to compute progress and active sources from stage history:
```tsx
const stageHistoryRef = useRef<string[]>([]);
const [progress, setProgress] = useState(0);
const [activeSources, setActiveSources] = useState<string[]>([]);

useEffect(() => {
  if (!stage) return;
  if (stageHistoryRef.current[stageHistoryRef.current.length - 1] === stage) return;

  stageHistoryRef.current.push(stage);
  const history = stageHistoryRef.current;

  // Compute progress (0-1)
  const fetchCount = history.filter((s) => s.startsWith('fetching:')).length;
  const extractCount = history.filter((s) => s.startsWith('extracting:')).length;
  let p = 0;
  if (stage === 'completing') p = 1;
  else if (stage === 'generating') p = 0.9;
  else if (stage === 'reconciling') p = 0.7;
  else if (stage.startsWith('extracting:')) p = 0.3 + Math.min(0.3, extractCount * 0.15);
  else if (stage === 'preprocessing') p = 0.25;
  else if (stage.startsWith('fetching:')) p = 0.1 + Math.min(0.1, fetchCount * 0.05);
  else if (stage === 'initializing') p = 0.05;
  setProgress((prev) => Math.max(prev, p));

  // Track active sources
  const fetchMatch = stage.match(/^fetching:(.+)$/);
  if (fetchMatch) {
    setActiveSources((prev) =>
      prev.includes(fetchMatch[1]) ? prev : [...prev, fetchMatch[1]],
    );
  }
}, [stage]);
```

**Step 2: Update the loading render**

Replace the loading block:

```tsx
if (status === "loading") {
  return (
    <div className="relative h-screen">
      <ParticleConstellation
        mode="loading"
        progress={progress}
        activeSources={activeSources}
      />
      <LoadingOverlay ticketId={ticketId} stage={stage} />
    </div>
  );
}
```

**Step 3: Add crossfade for completion**

When `status` transitions from `"loading"` to `"complete"`, we need a crossfade. Add an effect:

```tsx
useEffect(() => {
  if (status === 'complete' && result) {
    setFadeOutNebula(true);
    const timer = setTimeout(() => setShowBrief(true), 800);
    return () => clearTimeout(timer);
  }
}, [status, result]);
```

Update the complete render to account for crossfade:

```tsx
// Show nebula fading out during transition
if (fadeOutNebula && !showBrief) {
  return (
    <div className="relative h-screen">
      <div style={{ opacity: 0, transition: 'opacity 800ms ease' }}>
        <ParticleConstellation mode="loading" progress={1} activeSources={activeSources} />
      </div>
    </div>
  );
}

if ((status === "complete" && result && showBrief) || (status === "complete" && result && !fadeOutNebula)) {
  return (
    <div
      className="mx-auto"
      style={{
        maxWidth: "720px",
        padding: "64px 24px 24px",
        opacity: showBrief ? 1 : 0,
        transition: 'opacity 500ms ease',
      }}
    >
      <BriefToolbar result={result} ticketId={ticketId} onRegenerate={retry} />
      <BriefContent ticketId={ticketId} result={result} />
    </div>
  );
}
```

Note: The crossfade logic above is intentionally simplified. The exact approach may need adjustment based on how the `completing` stage interacts with the `useBrief` hook's status transitions. The key principle: nebula fades out over 800ms, then brief fades in over 500ms.

**Step 4: Remove BriefLoading import**

Remove: `import { BriefLoading } from "./BriefLoading";`

The `BriefLoading` component is no longer used.

**Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 6: Commit**

```bash
git add src/components/BriefView.tsx
git commit -m "✨ feat(loading): wire nebula loading mode into BriefView with crossfade"
```

---

### Task 5: Handle cached brief loading (no nebula for instant loads)

**Files:**
- Modify: `src/components/BriefView.tsx`

**Step 1: Skip nebula for cached briefs**

When a brief loads from cache, the status goes directly to `"complete"` without passing through `"loading"`. In this case, we should NOT show the nebula or crossfade — just render the brief immediately.

The `fadeOutNebula` and `showBrief` state should only activate when we actually went through the loading flow. Add a ref to track this:

```tsx
const wasLoading = useRef(false);

// Track if we went through loading
useEffect(() => {
  if (status === 'loading') wasLoading.current = true;
}, [status]);

// Only crossfade if we were loading
useEffect(() => {
  if (status === 'complete' && result && wasLoading.current) {
    setFadeOutNebula(true);
    const timer = setTimeout(() => setShowBrief(true), 800);
    return () => clearTimeout(timer);
  }
}, [status, result]);
```

Update the complete render:
```tsx
if (status === "complete" && result) {
  // If we came from loading, handle crossfade
  if (wasLoading.current && !showBrief) {
    return (
      <div className="relative h-screen" style={{ opacity: 0, transition: 'opacity 800ms ease' }}>
        <ParticleConstellation mode="loading" progress={1} activeSources={activeSources} />
      </div>
    );
  }

  // Normal brief display (instant for cache, post-crossfade for fresh)
  return (
    <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 24px" }}>
      <BriefToolbar result={result} ticketId={ticketId} onRegenerate={retry} />
      <BriefContent ticketId={ticketId} result={result} />
    </div>
  );
}
```

**Step 2: Reset state on ticket change**

When the user navigates to a different ticket, reset all loading state:

```tsx
useEffect(() => {
  setShowBrief(false);
  setFadeOutNebula(false);
  setProgress(0);
  setActiveSources([]);
  stageHistoryRef.current = [];
  wasLoading.current = false;
}, [ticketId]);
```

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add src/components/BriefView.tsx
git commit -m "🐛 fix(loading): skip nebula crossfade for cached brief loads"
```

---

### Task 6: Remove old BriefLoading component

**Files:**
- Delete: `src/components/BriefLoading.tsx`

**Step 1: Verify no remaining imports**

Run: `grep -r "BriefLoading" src/ --include="*.tsx" --include="*.ts"`

Expected: No results (removed in Task 4).

If any references remain, remove them.

**Step 2: Delete the file**

```bash
rm src/components/BriefLoading.tsx
```

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add -A
git commit -m "🔥 refactor(loading): remove deprecated BriefLoading component"
```

---

### Task 7: Visual verification and polish

**Step 1: Run the dev server**

Run: `npm run dev`

**Step 2: Test the demo flow**

Navigate to `/brief/DOSSIER-42` (the demo ticket). Verify:

- Particles start scattered across the viewport as dim grey dust
- As sources are "fetched", their color bands activate in the scattered field (blues for Jira, pinks for Slack, etc.)
- Particles begin migrating toward center during extraction stages
- The nebula forms progressively, settling into its calm rotation
- Status line updates per stage ("Fetching from Jira...", "Extracting from GitHub...", etc.)
- On completion, the nebula fades out and the brief fades in
- The ticket ID is visible throughout

**Step 3: Test cached brief**

Navigate to a previously compiled brief (or revisit DOSSIER-42 after first run). Verify:
- Brief loads instantly with no nebula animation
- No flash of particles or crossfade

**Step 4: Test the empty state**

Navigate to `/` (home). Verify:
- The particle constellation renders in idle mode (normal nebula, no scattered state)
- Mouse interaction still works

**Step 5: Fix visual issues**

Common things to adjust:
- **Scattered spread too wide/narrow:** Adjust the `36`/`24` multipliers in scattered position generation
- **Migration too fast/slow:** Adjust the easing curve or progress mapping
- **Colors too dim/bright in grey state:** Adjust the `0.12` grey value
- **Rotation too fast early:** Adjust the `0.6` max rotation speed
- **Crossfade timing:** Adjust the 800ms/500ms durations

**Step 6: Commit any polish**

```bash
git add -A
git commit -m "💄 style(loading): polish nebula loading animation timing and visuals"
```
