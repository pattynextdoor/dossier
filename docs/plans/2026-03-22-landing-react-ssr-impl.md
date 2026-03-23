# Landing Page React + SSR Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Convert the monolithic `landing.html` (3,512 lines) into an Astro site with React islands, deployed via Vercel.

**Architecture:** Astro static-first site in `landing/` workspace. Static `.astro` components for all markup (zero JS). React islands (`client:load` / `client:visible`) only for Three.js canvases and scroll choreography. Shared design tokens in `shared/tokens.css`.

**Tech Stack:** Astro 5, React 19, Three.js 0.170, Lenis, TypeScript, Vercel adapter

---

### Task 1: Workspace + Astro Scaffold

**Files:**
- Create: `pnpm-workspace.yaml`
- Modify: `package.json` (add workspaces)
- Create: `shared/tokens.css`
- Create: `landing/package.json`
- Create: `landing/astro.config.mjs`
- Create: `landing/tsconfig.json`
- Create: `landing/src/layouts/Base.astro`
- Create: `landing/src/pages/index.astro`

**Step 1: Create shared tokens**

Extract the `:root` CSS custom properties from `landing.html` lines 15-33 into `shared/tokens.css`:

```css
:root {
  --bg: #020617;
  --surface: #0a0c14;
  --surface-hover: #111318;
  --border: #1a1a1a;
  --text-primary: #ededed;
  --text-secondary: #888888;
  --text-tertiary: #555555;
  --accent: #5bb89a;
  --accent-dim: rgba(91, 184, 154, 0.12);
  --accent-border: rgba(91, 184, 154, 0.2);

  --font-display: 'Instrument Serif', Georgia, serif;
  --font-body: 'Geist', -apple-system, system-ui, sans-serif;
  --font-mono: 'Geist Mono', ui-monospace, monospace;

  --ease-expo-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-quart-out: cubic-bezier(0.25, 1, 0.5, 1);
}
```

**Step 2: Create pnpm-workspace.yaml**

```yaml
packages:
  - 'landing'
  - 'shared'
```

**Step 3: Add workspaces to root package.json**

Add `"workspaces": ["landing", "shared"]` to the root `package.json`. Add convenience scripts:

```json
"dev:landing": "cd landing && npx astro dev",
"build:landing": "cd landing && npx astro build",
"preview:landing": "cd landing && npx astro preview"
```

**Step 4: Create shared/package.json**

```json
{
  "name": "@dossier/shared",
  "private": true,
  "version": "0.0.1"
}
```

**Step 5: Create landing/package.json**

```json
{
  "name": "@dossier/landing",
  "type": "module",
  "private": true,
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview"
  },
  "dependencies": {
    "astro": "^5.9.4",
    "@astrojs/react": "^4.4.1",
    "@astrojs/vercel": "^8.1.4",
    "react": "^19.1.0",
    "react-dom": "^19.1.0",
    "three": "^0.170.0",
    "lenis": "^1.1.18"
  },
  "devDependencies": {
    "@types/react": "^19.1.8",
    "@types/react-dom": "^19.1.6",
    "@types/three": "^0.170.0",
    "typescript": "~5.8.3"
  }
}
```

Note: We pin Three.js to 0.170.0 to match the landing page's importmap version and avoid shader incompatibilities.

**Step 6: Create landing/astro.config.mjs**

```js
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';

export default defineConfig({
  integrations: [react()],
  adapter: vercel(),
  vite: {
    css: {
      transformer: 'lightningcss',
    },
  },
});
```

**Step 7: Create landing/tsconfig.json**

```json
{
  "extends": "astro/tsconfigs/strict",
  "compilerOptions": {
    "jsx": "react-jsx"
  }
}
```

**Step 8: Create Base.astro layout**

`landing/src/layouts/Base.astro` — the `<html>`, `<head>`, font links, and global CSS imports. Copy the `<head>` content from `landing.html` lines 3-10 (meta tags, Google Fonts link). Import `../../shared/tokens.css` and a local `../styles/landing.css` (empty for now).

```astro
---
interface Props {
  title?: string;
  description?: string;
}

const {
  title = 'Dossier — Intelligence for every ticket',
  description = 'Enter a ticket ID. Get a compiled intelligence brief from Jira, Slack, Confluence, GitHub, and meeting transcripts. Local-first. No cloud. No telemetry.',
} = Astro.props;
---

<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet" />
</head>
<body>
  <slot />
</body>
</html>

<style is:global>
  @import '../../shared/tokens.css';
  @import '../styles/landing.css';
</style>
```

**Step 9: Create index.astro stub**

```astro
---
import Base from '../layouts/Base.astro';
---

<Base>
  <p style="color: var(--text-primary); padding: 40px;">Landing page scaffold works.</p>
</Base>
```

**Step 10: Install dependencies and verify**

```bash
cd landing && npm install
npx astro dev
```

Visit `http://localhost:4321` — should see the stub text on the dark background with correct font.

**Step 11: Commit**

```bash
git add landing/ shared/ pnpm-workspace.yaml package.json
git commit -m "🏗️ chore: scaffold Astro landing site with workspace structure"
```

---

### Task 2: Extract CSS into landing.css

**Files:**
- Create: `landing/src/styles/landing.css`
- Modify: `landing/src/layouts/Base.astro` (verify import)

**Step 1: Extract all non-token CSS**

Copy all CSS from `landing.html` lines 35-2213 (everything after the `:root` block) into `landing/src/styles/landing.css`. This is the reset, layout, navigation, hero, sections, steps, brief preview, Why Dossier, FAQ, CTA, footer, scroll reveal, keyframes, responsive, and reduced-motion styles.

Do NOT include the `:root` block (lines 15-33) — that lives in `shared/tokens.css`.

The file should start with the reset (`*, *::before, *::after { ... }`) and end with the `@media (prefers-reduced-motion: reduce)` block.

**Step 2: Verify CSS imports work**

```bash
cd landing && npx astro dev
```

Check the browser dev tools — tokens and landing styles should both be loaded.

**Step 3: Commit**

```bash
git add landing/src/styles/landing.css
git commit -m "🎨 style: extract landing page CSS into dedicated stylesheet"
```

---

### Task 3: Static Components — Nav + Footer

**Files:**
- Create: `landing/src/components/Nav.astro`
- Create: `landing/src/components/Footer.astro`
- Create: `landing/src/components/ShieldLogo.astro` (shared SVG)
- Modify: `landing/src/pages/index.astro`

**Step 1: Extract ShieldLogo**

The shield SVG is used in 3 places (nav, CTA, footer). Extract it as a reusable Astro component. Source: `landing.html` line 2222-2224 (the `<svg viewBox="0 0 1200 1200">` path).

```astro
---
interface Props {
  width?: number;
  height?: number;
  class?: string;
  fill?: string;
}

const { width = 28, height = 28, class: className, fill = 'currentColor' } = Astro.props;
---

<svg viewBox="0 0 1200 1200" xmlns="http://www.w3.org/2000/svg"
  width={width} height={height} class={className} fill={fill}>
  <path d="m612.1 846.89c-205.82-90.703..." fill-rule="evenodd"/>
</svg>
```

(Use the full path data from `landing.html` line 2223.)

**Step 2: Create Nav.astro**

Port `landing.html` lines 2219-2234 into Nav.astro. Static markup, zero JS.

```astro
---
import ShieldLogo from './ShieldLogo.astro';
---

<nav>
  <div class="container">
    <a href="#" class="nav-logo">
      <ShieldLogo width={28} height={28} fill="var(--text-primary)" />
      <span>Dossier</span>
    </a>
    <div class="nav-links">
      <a href="#how-it-works">How it works</a>
      <a href="#features">Why Dossier</a>
      <a href="https://github.com" target="_blank" rel="noopener">GitHub</a>
      <a href="#download" class="nav-cta">Download</a>
    </div>
  </div>
</nav>
```

**Step 3: Create Footer.astro**

Port `landing.html` lines 2664-2678.

```astro
---
import ShieldLogo from './ShieldLogo.astro';
---

<footer>
  <div class="container">
    <div style="display: flex; align-items: center; gap: 10px;">
      <ShieldLogo width={18} height={18} fill="var(--text-tertiary)" />
      <p>Dossier &mdash; Intelligence for every ticket.</p>
    </div>
    <div class="footer-links">
      <a href="https://github.com" target="_blank" rel="noopener">GitHub</a>
      <a href="#">Privacy</a>
      <a href="#">Docs</a>
    </div>
  </div>
</footer>
```

**Step 4: Wire into index.astro**

```astro
---
import Base from '../layouts/Base.astro';
import Nav from '../components/Nav.astro';
import Footer from '../components/Footer.astro';
---

<Base>
  <Nav />
  <main>
    <p style="color: var(--text-primary); padding: 120px 40px;">Sections coming soon.</p>
  </main>
  <Footer />
</Base>
```

**Step 5: Verify**

```bash
npx astro dev
```

Nav and footer should render with correct styles. View source should show zero `<script>` tags.

**Step 6: Commit**

```bash
git add landing/src/components/ landing/src/pages/index.astro
git commit -m "✨ feat(landing): add static Nav, Footer, and ShieldLogo components"
```

---

### Task 4: Static Sections — Hero Shell, How It Works, Brief Preview, FAQ, CTA

**Files:**
- Create: `landing/src/components/Hero.astro`
- Create: `landing/src/components/HowItWorks.astro`
- Create: `landing/src/components/BriefPreview.astro`
- Create: `landing/src/components/FAQ.astro`
- Create: `landing/src/components/Download.astro`
- Create: `landing/src/components/WhyDossier.astro`
- Create: `landing/src/components/Credibility.astro`
- Modify: `landing/src/pages/index.astro`

This task ports ALL HTML markup from `landing.html` into Astro components. No JavaScript yet — just static HTML.

**Step 1: Create Hero.astro**

Port `landing.html` lines 2237-2281. The hero wrapper, hero section, canvas placeholder (empty `<canvas>` element), morph text overlays, hero content (overline, title, subtitle, buttons), and progress bar.

The `<canvas>` elements stay in the markup — the React islands will target them by ID later.

```astro
<div class="hero-wrapper" id="hero-wrapper">
  <section class="hero">
    <canvas class="hero-canvas" id="hero-canvas"></canvas>

    <div class="hero-morph-text" id="hero-morph-text">
      <p class="morph-stat">30&ndash;60 minutes per ticket</p>
      <p class="morph-detail">Gathering context scattered across Jira, Slack, Confluence, GitHub, and meeting transcripts.</p>
    </div>
    <div class="hero-morph-text" id="hero-morph-text-2">
      <p class="morph-stat">Your context, compiled.</p>
      <p class="morph-detail">Decisions, contradictions, and open questions — surfaced from every source.</p>
    </div>

    <div class="container">
      <!-- overline, title, subtitle, buttons — copy verbatim from landing.html -->
    </div>

    <div class="hero-progress" id="hero-progress">
      <!-- progress bar — copy verbatim -->
    </div>
  </section>
</div>
```

**Step 2: Create WhyDossier.astro**

Port `landing.html` lines 2284-2387. The full Why Dossier section with scroll outer, sticky container, left column (noise lines, divider, resolution, features), right column (fragment cards, brief card), and progress indicator.

**Step 3: Create HowItWorks.astro**

Port `landing.html` lines 2390-2497. The steps section with trail canvas placeholder, and all three step cards (ticket card, extraction visual, dossier card).

**Step 4: Create BriefPreview.astro**

Port `landing.html` lines 2500-2583. The "What you get" section with the mock app window, sidebar, and brief content.

**Step 5: Create FAQ.astro**

Port `landing.html` lines 2586-2616. Six FAQ items in a 2-column grid.

**Step 6: Create Credibility.astro**

Port `landing.html` lines 2619-2625. The short credibility paragraph.

**Step 7: Create Download.astro**

Port `landing.html` lines 2628-2661. CTA section with topo SVG, shield, title, button, platform info.

**Step 8: Wire all sections into index.astro**

```astro
---
import Base from '../layouts/Base.astro';
import Nav from '../components/Nav.astro';
import Hero from '../components/Hero.astro';
import WhyDossier from '../components/WhyDossier.astro';
import HowItWorks from '../components/HowItWorks.astro';
import BriefPreview from '../components/BriefPreview.astro';
import FAQ from '../components/FAQ.astro';
import Credibility from '../components/Credibility.astro';
import Download from '../components/Download.astro';
import Footer from '../components/Footer.astro';
---

<Base>
  <Nav />
  <Hero />
  <WhyDossier />
  <HowItWorks />
  <BriefPreview />
  <FAQ />
  <Credibility />
  <Download />
  <Footer />
</Base>
```

**Step 9: Verify**

```bash
npx astro dev
```

All static content should render with correct styles. Canvases will be blank (no JS yet). Scroll animations won't work yet. Verify the page structure matches the original.

**Step 10: Commit**

```bash
git add landing/src/components/ landing/src/pages/index.astro
git commit -m "✨ feat(landing): add all static section components"
```

---

### Task 5: React Island — HeroCanvas

**Files:**
- Create: `landing/src/islands/HeroCanvas.tsx`
- Create: `landing/src/shaders/noise3d.glsl.ts`
- Modify: `landing/src/components/Hero.astro` (add island)

This is the biggest island — the 4,500-particle morphing pipeline with bloom postprocessing.

**Step 1: Create noise3d.glsl.ts**

Extract the simplex noise GLSL from `landing.html` lines 2777-2821 into a TypeScript file that exports it as a string.

```ts
/** 3D Simplex Noise — GLSL function for vertex shaders */
export const noise3D = `
  vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x,289.0);}
  // ... full noise function
`;
```

**Step 2: Create HeroCanvas.tsx**

Port `landing.html` lines 2738-3368 into a React component. This includes:

- Scene setup: WebGLRenderer, PerspectiveCamera, scene (lines 2756-2772)
- Particle system: 4500 particles, Fibonacci sphere (state A), disc layers (state B), source colors (lines 2829-2881)
- ShaderMaterial: vertex shader with 2-stage morph, fragment shader (lines 2883-2991)
- Gravity well discs: LatheGeometry wireframe meshes (lines 2996-3080)
- Atmospheric dust: 100 dust particles (lines 3082-3131)
- Bloom postprocessing: EffectComposer, RenderPass, UnrealBloomPass (lines 3133-3142)
- Mouse tracking + scroll handler (lines 3144-3204)
- Animation loop (lines 3206-3243)
- ResizeObserver + IntersectionObserver (lines 3248-3263)
- Why Dossier scroll choreography (lines 3268-3367)

Structure:
```tsx
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { noise3D } from '../shaders/noise3d.glsl';

export default function HeroCanvas() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    // --- copy animation logic verbatim from landing.html ---
    // Target existing canvas by ID (rendered by Hero.astro)
    const canvas = document.getElementById('hero-canvas') as HTMLCanvasElement;
    if (!canvas) return;

    // ... all setup, animation, cleanup
    return () => {
      // dispose renderer, geometry, materials, observers
    };
  }, []);

  return null; // canvas is rendered by Astro, this component just drives it
}
```

Key adaptation: The component returns `null` — the `<canvas>` element is already in the Astro markup. The React component targets it by ID and drives the animation. This avoids hydration mismatches.

**Step 3: Split out Why Dossier scroll choreography**

The IIFE at lines 3268-3367 (Why Dossier scroll-driven state machine) is part of the same `<script>` tag as the hero animation but logically separate. It references `prefersReducedMotion` from the hero scope. Move it into its own island (Task 7) or keep it here since it shares the reduced-motion variable. Decision: keep it in HeroCanvas for now since it's tightly coupled to the scroll handler and reduced-motion detection. Can be separated later.

**Step 4: Wire HeroCanvas into Hero.astro**

```astro
---
import HeroCanvas from '../islands/HeroCanvas';
---

<div class="hero-wrapper" id="hero-wrapper">
  <section class="hero">
    <canvas class="hero-canvas" id="hero-canvas"></canvas>
    <!-- ... all static content ... -->
  </section>
</div>

<HeroCanvas client:load />
```

**Step 5: Verify**

```bash
npx astro dev
```

Open the page and scroll through the hero. Verify:
- Particle sphere renders and rotates
- Scrolling morphs sphere → layers → wormhole
- Progress bar fills and changes colors
- Morph text fades in/out at correct scroll positions
- Why Dossier scroll choreography works (noise lines, fragments, brief card)
- Bloom effect visible during wormhole stage

Visual verification is needed since headless environments cannot render WebGL.

**Step 6: Commit**

```bash
git add landing/src/islands/HeroCanvas.tsx landing/src/shaders/ landing/src/components/Hero.astro
git commit -m "✨ feat(landing): add HeroCanvas React island with particle morphing pipeline"
```

---

### Task 6: React Island — TrailCanvas

**Files:**
- Create: `landing/src/islands/TrailCanvas.tsx`
- Modify: `landing/src/components/HowItWorks.astro` (add island)

**Step 1: Create TrailCanvas.tsx**

Port `landing.html` lines 3371-3508. The 40-particle trail animation with orthographic camera.

```tsx
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function TrailCanvas() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const trailCanvas = document.getElementById('trail-canvas') as HTMLCanvasElement;
    if (!trailCanvas) return;
    const stepsEl = trailCanvas.parentElement!;

    // ... copy trail animation logic verbatim from landing.html lines 3378-3507
    // Renderer, OrthographicCamera, particles, shader, animation loop,
    // IntersectionObserver, ResizeObserver

    return () => {
      // dispose renderer, geometry, materials, observers
    };
  }, []);

  return null;
}
```

Same pattern as HeroCanvas: returns `null`, targets existing `<canvas>` by ID.

**Step 2: Wire into HowItWorks.astro**

```astro
---
import TrailCanvas from '../islands/TrailCanvas';
---

<section class="section section--bordered" id="how-it-works">
  <div class="container">
    <div class="section-label reveal">How it works</div>
    <div class="steps reveal-stagger">
      <canvas class="trail-canvas" id="trail-canvas"></canvas>
      <!-- step cards -->
    </div>
  </div>
</section>

<TrailCanvas client:visible />
```

**Step 3: Verify**

Check the How It Works section — colored particles should flow down the spine between steps. Only activates when scrolled into view.

**Step 4: Commit**

```bash
git add landing/src/islands/TrailCanvas.tsx landing/src/components/HowItWorks.astro
git commit -m "✨ feat(landing): add TrailCanvas React island for How It Works section"
```

---

### Task 7: React Island — Lenis + Scroll Reveal

**Files:**
- Create: `landing/src/islands/SmoothScroll.tsx`
- Modify: `landing/src/components/Hero.astro` or `landing/src/pages/index.astro`

**Step 1: Create SmoothScroll.tsx**

Port `landing.html` lines 2685-2726: Lenis initialization, anchor link interception, and IntersectionObserver-based scroll reveal.

```tsx
import { useEffect, useRef } from 'react';
import Lenis from 'lenis';

export default function SmoothScroll() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    // Lenis smooth scroll
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      touchMultiplier: 2,
    });

    function raf(time: number) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    // Anchor links
    document.querySelectorAll('a[href^="#"]').forEach(a => {
      a.addEventListener('click', (e) => {
        const href = a.getAttribute('href');
        if (href === '#') return;
        const target = document.querySelector(href!);
        if (target) {
          e.preventDefault();
          lenis.scrollTo(target as HTMLElement);
        }
      });
    });

    // Scroll reveal
    const reveals = document.querySelectorAll('.reveal');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.15,
      rootMargin: '0px 0px -40px 0px'
    });
    reveals.forEach(el => observer.observe(el));

    return () => {
      lenis.destroy();
      observer.disconnect();
    };
  }, []);

  return null;
}
```

**Step 2: Wire into index.astro**

Add `<SmoothScroll client:load />` at the top of the body (after `<Nav />`).

**Step 3: Verify**

- Smooth scrolling works when clicking nav links
- `.reveal` elements fade in when scrolled into view
- Scroll behavior feels identical to the original

**Step 4: Commit**

```bash
git add landing/src/islands/SmoothScroll.tsx landing/src/pages/index.astro
git commit -m "✨ feat(landing): add SmoothScroll island with Lenis and scroll reveal"
```

---

### Task 8: Three.js Import Resolution

**Files:**
- Modify: `landing/astro.config.mjs` (Vite config for Three.js addons)

Three.js postprocessing imports (`three/addons/postprocessing/...`) use the examples/jsm path. Vite needs to resolve these correctly from the npm package.

**Step 1: Check if Three.js addons resolve**

The import `three/addons/postprocessing/EffectComposer.js` maps to `three/examples/jsm/postprocessing/EffectComposer.js` in npm. Check if Astro's Vite resolves this out of the box with the `three` package.

If not, add a Vite alias in `landing/astro.config.mjs`:

```js
vite: {
  resolve: {
    alias: {
      'three/addons/': 'three/examples/jsm/',
    },
  },
},
```

**Step 2: Verify by building**

```bash
cd landing && npx astro build
```

If the build succeeds, the imports resolve. If it fails on `three/addons/`, add the alias.

**Step 3: Commit if changes were needed**

```bash
git add landing/astro.config.mjs
git commit -m "🔧 chore(landing): configure Vite alias for Three.js addon imports"
```

---

### Task 9: Vercel Deployment Config

**Files:**
- Modify: `landing/astro.config.mjs` (confirm adapter)
- Create: `landing/vercel.json` (optional, for routing)

**Step 1: Verify Vercel adapter is configured**

The `@astrojs/vercel` adapter was added in Task 1. Verify the build output is correct:

```bash
cd landing && npx astro build
```

Check that `.vercel/output/` is generated.

**Step 2: Test locally**

```bash
npx astro preview
```

The preview server should serve the SSR output locally.

**Step 3: Commit**

```bash
git add landing/
git commit -m "🔧 chore(landing): verify Vercel deployment build"
```

---

### Task 10: Final Verification + Cleanup

**Step 1: Full build test**

```bash
# Landing site builds
cd landing && npx astro build

# Tauri app still builds (unchanged)
cd .. && npm run build
```

Both builds should succeed independently.

**Step 2: Visual parity check**

Open the Astro dev server and the original `landing.html` side by side. Check:
- [ ] Nav renders identically (logo, links, CTA button)
- [ ] Hero text animation plays on load (word reveals, overline, subtitle)
- [ ] Hero particle sphere renders and morphs on scroll
- [ ] Progress bar fills with gradient color shift
- [ ] Morph text overlays appear/disappear at correct scroll positions
- [ ] Why Dossier noise lines appear sequentially on scroll
- [ ] Fragment cards (Slack, Jira, GitHub) appear and float
- [ ] Brief card appears at resolution
- [ ] Callout highlight pulse fires at feature reveal
- [ ] How It Works particle trail animates
- [ ] Step cards render with correct visuals
- [ ] Brief Preview mock window renders with sidebar and content
- [ ] FAQ grid renders in 2 columns
- [ ] CTA section with topo lines and shield
- [ ] Footer renders correctly
- [ ] Mobile responsive breakpoints work
- [ ] Reduced motion preferences respected

**Step 3: Performance check**

View source in the browser. Verify:
- Static HTML is fully rendered (SSR working)
- Only Three.js + Lenis JS bundles are loaded (no unnecessary React hydration on static sections)
- No `<script>` tags on static components

**Step 4: Commit**

```bash
git add -A
git commit -m "✅ test(landing): verify visual parity and build integrity"
```

---

## Summary

| Task | What | Approx Complexity |
|------|------|-------------------|
| 1 | Workspace + Astro scaffold | Medium |
| 2 | CSS extraction | Simple (copy) |
| 3 | Nav + Footer components | Simple |
| 4 | All static section components | Large (most markup) |
| 5 | HeroCanvas React island | Large (complex Three.js) |
| 6 | TrailCanvas React island | Medium |
| 7 | Lenis + Scroll Reveal island | Simple |
| 8 | Three.js import resolution | Small |
| 9 | Vercel deployment config | Small |
| 10 | Verification + cleanup | Medium |
