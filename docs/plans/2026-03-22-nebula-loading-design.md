# Nebula Loading State Design

## Goal

Replace the flat 2D loading animation (dossier icon + progress bar + typewriter log) with the particle nebula itself acting as the loading indicator. Particles start scattered and coalesce into the nebula formation as the pipeline progresses.

## Behavior

The `ParticleConstellation` component gains a `mode` prop: `'idle'` (current behavior) or `'loading'`.

### Loading Mode Stages

- **Initializing (0-5%):** All 1500 particles scattered across viewport as dim grey dust. Slow drift.
- **Fetching (5-20%):** Source color bands activate in the scattered field as each source is fetched. Jira blue, Slack pink, etc. Particles still scattered.
- **Extracting (25-60%):** Particles begin migrating toward nebula center. Active-colored particles move first. Sphere forms loosely.
- **Reconciling (70%):** Migration accelerates. Sphere mostly formed but turbulent — particles oscillate more than calm state.
- **Generating (90%):** Sphere tight. Motion settles toward calm drift. Colors at full intensity.
- **Complete (100%):** Nebula fully formed, indistinguishable from idle state. Brief fades in as nebula fades out.

### Visual Parameters Driven by Progress

- **Position:** `lerp(scatteredPos, nebulaPos, eased(progress))`
- **Color:** Grey → brand color, activated per source
- **Noise amplitude:** High (turbulent) → low (calm), scales with `1 - progress`
- **Rotation speed:** Fast (0.8) → calm (0.15), scales with progress
- **Particle size:** Slightly larger when scattered, settling to normal

### Status Text

One monospace status line below center, updating per stage. Ticket ID above it. No typewriter effect, no log history — just current state.

### Completion Transition

Crossfade: nebula opacity → 0 over 800ms while brief content fades in. The nebula is already in its final idle formation at progress=1.0, so the crossfade is seamless.

## Data Flow

```
BriefView
  → ParticleConstellation
      mode="loading"
      progress={0.65}         // 0-1, from getStageProgress / 100
      activeSources={['jira','github']}
      stage="extracting:github"
  → Status line overlay (simple div)
```

## Props Added to ParticleConstellation

```typescript
interface ParticleConstellationProps {
  mode?: 'idle' | 'loading';
  progress?: number;          // 0-1
  activeSources?: string[];   // source types with fetched data
  stage?: string;             // current pipeline stage
}
```

## Source-to-Color-Band Mapping

Particles are assigned color bands by latitude in the nebula sphere:
- Top band (latitude > 0.3): amber → Granola
- Upper-mid (0.3 to -0.1): blue → Jira, Confluence
- Lower-mid (-0.1 to -0.5): purple → Linear, GitHub
- Bottom band (< -0.5): pink → Slack

Neutral grey particles (no brand color) activate last during the generating phase.

## Tech

- Three.js via @react-three/fiber (existing)
- Pure buffer geometry animation in useFrame (existing pattern)
- No new dependencies
- Reuses existing Perlin noise, particle texture, depth dimming
