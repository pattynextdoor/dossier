# Particle Constellation Empty State — Design

## Visual Concept

A full-viewport Three.js particle constellation behind the empty state CTA. ~80-100 small spheres drift slowly through 3D space using Perlin noise. When two particles are within a threshold distance, a thin line connects them — opacity fading with distance. ~60% of particles are neutral gray; ~40% carry faint source brand colors (Jira blue, Slack pink, Confluence blue, GitHub white, Granola amber, Linear purple) with additive blending for glow. Mouse proximity gently repels nearby particles. The canvas fades in on mount and fades out when navigating away.

## Colors

| Source     | Hex       |
|------------|-----------|
| Jira       | `#4c9aff` |
| Slack      | `#E01E5A` |
| Confluence | `#1868DB` |
| GitHub     | `#EDEDED` |
| Granola    | `#F59E0B` |
| Linear     | `#5E6AD2` |
| Neutral    | `#555555` to `#888888` |

## Motion

- Perlin noise-based drift, ~0.1-0.3 units/sec per particle
- Each particle has its own noise offset for organic, non-uniform movement
- Particles wrap seamlessly when leaving bounds
- Mouse repulsion: gentle outward force within ~2-3 unit radius
- `prefers-reduced-motion`: static constellation, no animation

## Technical Approach

- `@react-three/fiber` + `@react-three/drei` for React integration
- `InstancedMesh` for particles (single draw call)
- `LineSegments` with dynamic `BufferGeometry` for connections
- Connection line opacity: 0.08-0.12, inherits brighter endpoint color
- 30fps cap via delta accumulator
- Canvas: `position: absolute, inset: 0, pointer-events: none`
- CTA text: `position: relative, z-index: 10`
