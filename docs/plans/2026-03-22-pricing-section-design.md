# Pricing Section Design — Landing Page

**Date:** 2026-03-22
**Goal:** Add a pricing section to the landing page with Free/Pro tier cards, monthly/annual toggle, and a Three.js holographic mesh gradient effect behind the Pro card.

---

## Placement

Between Credibility and Download sections in the page flow:
Hero → Why Dossier → How It Works → Brief Preview → FAQ → Credibility → **Pricing** → Download → Footer

---

## Layout Structure

```
<section id="pricing">
  <span class="pricing-label">Pricing</span>
  <h2>Start free. Scale when you're ready.</h2>

  <toggle: Monthly | Annual>
  <save badge: "Save $24/year" — visible when annual selected>

  <cards container>
    [Free card]    [Pro card + Three.js gradient]
  </cards>
</section>
```

- Section label in small mono style (consistent with "Why Dossier" etc.)
- Display headline in Instrument Serif
- Pill-style toggle switcher, accent color on active side
- Cards side-by-side, centered, equal height

---

## Card Content

### Free Card
- Tier name: "Free"
- Price: $0/month
- Features: 5 briefs/month, All source connectors, BYOK required
- CTA: "Download" — anchor link to #download section

### Pro Card
- Tier name: "Pro"
- Badge: "Recommended" top-right
- Price: $12/month (monthly) / $10/month billed annually (annual toggle)
- Annual note: "$120/year" small text when annual is active
- Features: Unlimited briefs, All source connectors, BYOK required, Priority support
- CTA: "Get Started" — anchor link to #download section (swap to Stripe when infrastructure is live)
- Three.js mesh gradient behind card content

---

## Visual Treatment

- Free card: `--surface` bg, `--border` border, muted styling
- Pro card: `--surface` bg, `--accent-border` glow, accent-colored "Recommended" badge
- Three.js canvas renders behind Pro card content only, contained to card bounds
- Card content sits above gradient via z-index layering

---

## Three.js Mesh Gradient Effect

React island: `<PricingGradient client:visible />` mounted inside Pro card container.

### Effect Description
A PlaneGeometry filling the card bounds with a custom ShaderMaterial. Fragment shader blends 3-4 color stops through layered simplex noise at different frequencies. Vertex shader adds subtle z-displacement for a liquid/undulating feel — like light refracting through water.

### Colors
- Primary: `#5bb89a` (accent green)
- Secondary: `#1a3a4a` (deep teal)
- Tertiary: `#2a1a4a` (subtle purple)
- Creates a holographic feel within the dark palette

### Technical Details
- `PlaneGeometry` rendered to canvas with `alpha: true`
- Custom `ShaderMaterial` with uniforms: `uTime`, `uResolution`, color stops
- Animation speed: ~0.3 time multiplier (ambient, not distracting)
- Canvas positioned `absolute; inset: 0; z-index: 0` inside Pro card
- `border-radius` on canvas matches card to prevent bleed
- `requestAnimationFrame` loop pauses off-screen via IntersectionObserver
- Respects `prefers-reduced-motion`: freezes on first frame

### Shaders
Exported as TS string constants from `landing/src/shaders/pricingGradient.ts` (matches existing shader pattern in the project).

---

## Toggle Behavior

Pure CSS + vanilla JS in a `<script>` tag inside the Astro component (no React needed).

- Toggle sets `data-annual` attribute on the section element
- CSS swaps price text visibility based on attribute
- "Save $24/year" badge fades in when annual is active
- Smooth transition on price text swap

---

## Responsive

- Desktop (>768px): cards side-by-side, equal height
- Tablet (~768px): cards side-by-side, narrower
- Mobile (<480px): cards stack vertically, Pro card on top

---

## File Changes

### New Files
| File | Purpose |
|------|---------|
| `landing/src/components/Pricing.astro` | Static section shell — label, headline, toggle, card markup |
| `landing/src/islands/PricingGradient.tsx` | React island — Three.js mesh gradient canvas |
| `landing/src/shaders/pricingGradient.ts` | Vertex + fragment shader source as TS string exports |

### Modified Files
| File | Change |
|------|--------|
| `landing/src/pages/index.astro` | Import and place `<Pricing />` between Credibility and Download |
| `landing/src/styles/landing.css` | Add pricing section styles |

---

## Not In Scope

- Stripe checkout link (infrastructure not live yet)
- Annual plan toggle in the app itself (deferred per monetization design)
- Team tier card (Phase 3)
- Pricing FAQ (covered by existing FAQ section if needed)
