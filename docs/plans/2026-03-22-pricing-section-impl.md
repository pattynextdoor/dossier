# Pricing Section Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a pricing section to the landing page with Free/Pro tier cards, monthly/annual toggle, and a Three.js holographic mesh gradient effect behind the Pro card.

**Architecture:** Static Astro component for section markup + vanilla JS toggle. React island (`client:visible`) for Three.js mesh gradient on Pro card only. CSS handles layout, responsiveness, and toggle state via `data-annual` attribute.

**Tech Stack:** Astro, Three.js (ShaderMaterial, PlaneGeometry), GLSL (simplex noise), CSS custom properties, vanilla JS for toggle.

**Design doc:** `docs/plans/2026-03-22-pricing-section-design.md`

---

### Task 1: Pricing Gradient Shaders

Create the GLSL shader source for the mesh gradient effect.

**Files:**
- Create: `landing/src/shaders/pricingGradient.ts`

**Step 1: Create shader file**

Following the existing pattern in `landing/src/shaders/noise3d.glsl.ts`, export vertex and fragment shaders as string constants.

```typescript
/**
 * Pricing card holographic mesh gradient shaders.
 *
 * Vertex shader: subtle z-displacement via simplex noise for liquid undulation.
 * Fragment shader: blends 3 color stops (accent green, deep teal, subtle purple)
 * through layered 2D simplex noise at different frequencies.
 */

// 2D simplex noise (self-contained, no import needed since fragment-only)
const simplex2D = `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                       -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v -   i + dot(i, C.xx);
    vec2 i1;
    i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
           + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
                            dot(x12.zw,x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }
`;

export const vertexShader = `
  ${simplex2D}

  uniform float uTime;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Subtle z-displacement for liquid undulation
    float displacement = snoise(vec2(pos.x * 1.5 + uTime * 0.15, pos.y * 1.5 + uTime * 0.1)) * 0.08;
    pos.z += displacement;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const fragmentShader = `
  ${simplex2D}

  uniform float uTime;
  uniform vec2 uResolution;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;

    // Layer 1: large slow-moving noise
    float n1 = snoise(uv * 2.0 + uTime * 0.08) * 0.5 + 0.5;
    // Layer 2: medium noise, different direction
    float n2 = snoise(uv * 3.5 - uTime * 0.12 + 50.0) * 0.5 + 0.5;
    // Layer 3: fine detail
    float n3 = snoise(uv * 6.0 + uTime * 0.05 + 100.0) * 0.5 + 0.5;

    // Combine noise layers
    float blend = n1 * 0.5 + n2 * 0.35 + n3 * 0.15;

    // Color stops
    vec3 green = vec3(0.357, 0.722, 0.604);  // #5bb89a
    vec3 teal  = vec3(0.102, 0.227, 0.290);  // #1a3a4a
    vec3 purple = vec3(0.165, 0.102, 0.290);  // #2a1a4a

    // Blend between colors using noise
    vec3 color = mix(teal, green, smoothstep(0.3, 0.7, blend));
    color = mix(color, purple, smoothstep(0.5, 0.9, n2));

    // Vignette: fade edges to transparent
    float vignette = smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.7, uv.x)
                   * smoothstep(0.0, 0.3, uv.y) * smoothstep(1.0, 0.7, uv.y);

    // Overall opacity: keep it subtle so card text remains readable
    float alpha = vignette * 0.35;

    gl_FragColor = vec4(color, alpha);
  }
`;
```

**Step 2: Commit**

```bash
git add landing/src/shaders/pricingGradient.ts
git commit -m "✨ feat(landing): add pricing gradient GLSL shaders"
```

---

### Task 2: PricingGradient React Island

Create the Three.js React island that renders the mesh gradient behind the Pro card.

**Files:**
- Create: `landing/src/islands/PricingGradient.tsx`

**Step 1: Create the island component**

Follow the exact pattern from HeroCanvas.tsx: single `useEffect` with `initialized.current` guard, WebGL fallback, IntersectionObserver for off-screen pausing, ResizeObserver for responsive sizing, full cleanup on unmount.

```tsx
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { vertexShader, fragmentShader } from '../shaders/pricingGradient';

export default function PricingGradient() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const canvas = document.getElementById('pricing-gradient-canvas') as HTMLCanvasElement;
    if (!canvas) return;

    const container = canvas.parentElement!;

    // Respect reduced motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Renderer
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      });
    } catch {
      canvas.style.display = 'none';
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    // Scene + Camera
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
    camera.position.z = 1;

    // Mesh
    const geometry = new THREE.PlaneGeometry(1, 1, 32, 32);
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2() },
      },
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    // Sizing
    function resize() {
      const { width, height } = container.getBoundingClientRect();
      renderer.setSize(width, height);
      material.uniforms.uResolution.value.set(width, height);
    }
    resize();

    // Animation
    const clock = new THREE.Clock();
    let animId: number | null = null;

    function animate() {
      animId = requestAnimationFrame(animate);
      material.uniforms.uTime.value = clock.getElapsedTime() * 0.3;
      renderer.render(scene, camera);
    }

    if (prefersReducedMotion) {
      // Render single frame
      material.uniforms.uTime.value = 0;
      renderer.render(scene, camera);
    } else {
      animate();
    }

    // Observers
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io = new IntersectionObserver(
      ([entry]) => {
        if (prefersReducedMotion) return;
        if (entry.isIntersecting) {
          if (!animId) animate();
        } else {
          if (animId) {
            cancelAnimationFrame(animId);
            animId = null;
          }
        }
      },
      { threshold: 0 }
    );
    io.observe(container);

    // Cleanup
    return () => {
      if (animId) cancelAnimationFrame(animId);
      ro.disconnect();
      io.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return null;
}
```

**Step 2: Verify it type-checks**

Run: `npx tsc --noEmit`
Expected: no errors

**Step 3: Commit**

```bash
git add landing/src/islands/PricingGradient.tsx
git commit -m "✨ feat(landing): add PricingGradient Three.js island"
```

---

### Task 3: Pricing Astro Component

Create the static Astro component with section markup, cards, and toggle.

**Files:**
- Create: `landing/src/components/Pricing.astro`

**Step 1: Create the component**

Follow existing patterns: `section.section--bordered`, `.container`, `.reveal` classes for scroll animation, inline `<script>` for toggle behavior.

```astro
---
import PricingGradient from '../islands/PricingGradient';
---

<section class="section section--bordered pricing-section" id="pricing">
  <div class="container">
    <div class="pricing-header reveal">
      <span class="section-label">Pricing</span>
      <h2 class="pricing-headline">Start free. Scale when you're ready.</h2>
    </div>

    <div class="pricing-toggle reveal" role="radiogroup" aria-label="Billing period">
      <button
        class="pricing-toggle-btn is-active"
        data-period="monthly"
        role="radio"
        aria-checked="true"
      >Monthly</button>
      <button
        class="pricing-toggle-btn"
        data-period="annual"
        role="radio"
        aria-checked="false"
      >Annual</button>
      <div class="pricing-toggle-indicator"></div>
      <span class="pricing-save">Save $24/year</span>
    </div>

    <div class="pricing-cards reveal">
      <!-- Free Card -->
      <div class="pricing-card pricing-card--free">
        <div class="pricing-card-header">
          <span class="pricing-tier">Free</span>
        </div>
        <div class="pricing-price">
          <span class="pricing-amount">$0</span>
          <span class="pricing-period">/month</span>
        </div>
        <ul class="pricing-features">
          <li>5 briefs per month</li>
          <li>All source connectors</li>
          <li>BYOK — bring your own key</li>
        </ul>
        <a href="#download" class="pricing-cta pricing-cta--free">Download</a>
      </div>

      <!-- Pro Card -->
      <div class="pricing-card pricing-card--pro">
        <div class="pricing-card-gradient">
          <canvas id="pricing-gradient-canvas"></canvas>
          <PricingGradient client:visible />
        </div>
        <div class="pricing-card-content">
          <div class="pricing-card-header">
            <span class="pricing-tier">Pro</span>
            <span class="pricing-badge">Recommended</span>
          </div>
          <div class="pricing-price">
            <span class="pricing-amount" data-monthly="$12" data-annual="$10">$12</span>
            <span class="pricing-period">/month</span>
          </div>
          <div class="pricing-annual-note">Billed annually at $120/year</div>
          <ul class="pricing-features">
            <li>Unlimited briefs</li>
            <li>All source connectors</li>
            <li>BYOK — bring your own key</li>
            <li>Priority support</li>
          </ul>
          <a href="#download" class="pricing-cta pricing-cta--pro">Get Started</a>
        </div>
      </div>
    </div>
  </div>
</section>

<script>
  const section = document.getElementById('pricing');
  if (section) {
    const buttons = section.querySelectorAll<HTMLButtonElement>('.pricing-toggle-btn');
    const amount = section.querySelector<HTMLSpanElement>('.pricing-amount[data-monthly]');
    const annualNote = section.querySelector<HTMLElement>('.pricing-annual-note');
    const saveBadge = section.querySelector<HTMLElement>('.pricing-save');

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const period = btn.dataset.period as 'monthly' | 'annual';
        const isAnnual = period === 'annual';

        // Update toggle state
        buttons.forEach((b) => {
          b.classList.toggle('is-active', b === btn);
          b.setAttribute('aria-checked', String(b === btn));
        });

        // Update section attribute for CSS
        section.setAttribute('data-period', period);

        // Update price
        if (amount) {
          amount.textContent = isAnnual ? amount.dataset.annual! : amount.dataset.monthly!;
        }

        // Show/hide annual note and save badge
        if (annualNote) annualNote.style.display = isAnnual ? 'block' : 'none';
        if (saveBadge) saveBadge.classList.toggle('is-visible', isAnnual);
      });
    });
  }
</script>
```

**Step 2: Verify it type-checks**

Run: `npx tsc --noEmit`
Expected: no errors

**Step 3: Commit**

```bash
git add landing/src/components/Pricing.astro
git commit -m "✨ feat(landing): add Pricing section Astro component"
```

---

### Task 4: CSS Styles

Add all pricing section styles to the landing CSS.

**Files:**
- Modify: `landing/src/styles/landing.css` — append pricing section styles before the CTA section styles

**Step 1: Add pricing styles**

Add the following CSS block before the `/* CTA */` section comment (around line 1978). Key design decisions:

- Cards use CSS Grid for side-by-side layout
- Pro card has relative positioning for the gradient canvas
- Toggle is a pill with sliding indicator
- Responsive breakpoints at 768px and 480px
- All animations use existing `--ease-expo-out` easing

```css
/* ========================================
   PRICING
   ======================================== */
.pricing-section {
  text-align: center;
  padding: 120px 0;
}

.pricing-headline {
  font-family: var(--font-display);
  font-size: clamp(32px, 5vw, 56px);
  font-weight: 400;
  letter-spacing: -0.02em;
  line-height: 1.1;
  margin-bottom: 48px;
}

/* Toggle */
.pricing-toggle {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  position: relative;
  margin-bottom: 56px;
}

.pricing-toggle-btn {
  position: relative;
  z-index: 1;
  padding: 8px 20px;
  border: none;
  background: none;
  font-family: var(--font-body);
  font-size: 14px;
  color: var(--text-tertiary);
  cursor: pointer;
  transition: color 0.3s var(--ease-expo-out);
}

.pricing-toggle-btn.is-active {
  color: var(--text-primary);
}

.pricing-toggle-indicator {
  position: absolute;
  left: 0;
  top: 0;
  width: 50%;
  height: 100%;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  transition: transform 0.3s var(--ease-expo-out);
  pointer-events: none;
}

[data-period="annual"] .pricing-toggle-indicator {
  transform: translateX(100%);
}

.pricing-save {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--accent);
  opacity: 0;
  transform: translateX(-8px);
  transition: opacity 0.3s var(--ease-expo-out), transform 0.3s var(--ease-expo-out);
}

.pricing-save.is-visible {
  opacity: 1;
  transform: translateX(0);
}

/* Cards container */
.pricing-cards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  max-width: 720px;
  margin: 0 auto;
}

/* Card base */
.pricing-card {
  text-align: left;
  padding: 40px 36px;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
}

/* Free card */
.pricing-card--free {
  background: var(--surface);
  border: 1px solid var(--border);
}

/* Pro card */
.pricing-card--pro {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--accent-border);
  box-shadow: 0 0 40px rgba(91, 184, 154, 0.06), 0 0 80px rgba(91, 184, 154, 0.03);
}

.pricing-card-gradient {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: 16px;
  overflow: hidden;
}

.pricing-card-gradient canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.pricing-card-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* Card header */
.pricing-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.pricing-tier {
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 500;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.pricing-badge {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--accent);
  background: var(--accent-dim);
  border: 1px solid var(--accent-border);
  padding: 4px 10px;
  border-radius: 100px;
  letter-spacing: 0.02em;
}

/* Price */
.pricing-price {
  margin-bottom: 8px;
}

.pricing-amount {
  font-family: var(--font-display);
  font-size: 48px;
  font-weight: 400;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.pricing-period {
  font-family: var(--font-body);
  font-size: 16px;
  color: var(--text-tertiary);
}

.pricing-annual-note {
  font-size: 13px;
  color: var(--text-tertiary);
  margin-bottom: 8px;
  display: none;
}

/* Features */
.pricing-features {
  list-style: none;
  padding: 0;
  margin: 24px 0;
  flex: 1;
}

.pricing-features li {
  font-size: 14px;
  color: var(--text-secondary);
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
}

.pricing-features li:last-child {
  border-bottom: none;
}

/* CTA buttons */
.pricing-cta {
  display: block;
  text-align: center;
  padding: 14px 24px;
  border-radius: 10px;
  font-family: var(--font-body);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition: all 0.2s var(--ease-expo-out);
  margin-top: auto;
}

.pricing-cta--free {
  background: var(--surface-hover);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.pricing-cta--free:hover {
  background: var(--border);
  color: var(--text-primary);
}

.pricing-cta--pro {
  background: var(--accent);
  border: 1px solid var(--accent);
  color: var(--bg);
}

.pricing-cta--pro:hover {
  filter: brightness(1.1);
}

/* Responsive */
@media (max-width: 768px) {
  .pricing-cards {
    max-width: 400px;
  }
}

@media (max-width: 480px) {
  .pricing-section {
    padding: 80px 0;
  }

  .pricing-cards {
    grid-template-columns: 1fr;
  }

  .pricing-card--pro {
    order: -1;
  }

  .pricing-card {
    padding: 32px 28px;
  }

  .pricing-amount {
    font-size: 40px;
  }
}
```

**Step 2: Verify the landing site builds**

Run: `cd landing && npx astro build`
Expected: build succeeds (we haven't wired it into the page yet, but CSS should parse)

**Step 3: Commit**

```bash
git add landing/src/styles/landing.css
git commit -m "💄 style(landing): add pricing section CSS"
```

---

### Task 5: Wire Into Page

Import the Pricing component and add it between Credibility and Download in index.astro.

**Files:**
- Modify: `landing/src/pages/index.astro`

**Step 1: Add import and component**

Add `import Pricing from '../components/Pricing.astro';` to the frontmatter imports.

Place `<Pricing />` between `<Credibility />` and `<Download />` in the template.

The final order should be:
```
<Nav />
<Hero />
<WhyDossier />
<HowItWorks />
<BriefPreview />
<FAQ />
<Credibility />
<Pricing />
<Download />
<Footer />
<SmoothScroll client:load />
```

**Step 2: Verify the landing site builds**

Run: `cd landing && npx astro build`
Expected: build succeeds with no errors

**Step 3: Verify dev server renders**

Run: `cd landing && npx astro dev` — open http://localhost:4321, scroll to pricing section. Verify:
- Section appears between Credibility and Download
- Both cards render side-by-side
- Toggle switches between monthly/annual
- Three.js gradient animates behind Pro card
- Scroll reveal animations fire
- Mobile layout stacks cards (resize browser)

**Step 4: Commit**

```bash
git add landing/src/pages/index.astro
git commit -m "✨ feat(landing): wire Pricing section into page"
```

---

### Task 6: Visual Polish & Review

Final pass on the rendered section.

**Step 1: Dev server review**

Run `npm run dev:landing` and check:
- [ ] Gradient effect is visible but doesn't overpower card text
- [ ] Toggle indicator slides smoothly
- [ ] "Save $24/year" badge appears/disappears on toggle
- [ ] Price swaps from $12 to $10 on annual toggle
- [ ] "Billed annually at $120/year" note appears on annual
- [ ] Both CTA buttons link to #download
- [ ] Cards are equal height
- [ ] Section border gradient matches other sections
- [ ] Responsive: stacks on mobile with Pro on top
- [ ] Reduced motion: gradient frozen on first frame

**Step 2: Adjust as needed**

Common tweaks that may be needed:
- Gradient opacity (adjust `alpha` in fragment shader, currently 0.35)
- Card padding or spacing
- Font sizes for different viewports
- Toggle indicator width calculation

**Step 3: Final commit if adjustments made**

```bash
git add -A
git commit -m "💄 style(landing): polish pricing section"
```
