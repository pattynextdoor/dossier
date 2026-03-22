# Landing Page Polish — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Elevate the landing page from 6.8 to 8+ by adding social proof, fixing compositional monotony, unifying the narrative ticket, adding hover sophistication, and implementing smooth scroll.

**Architecture:** All changes are to a single static HTML file with inline CSS and JS. No build step, no framework. Lenis smooth scroll loaded from CDN.

**Tech Stack:** HTML/CSS/JS, Lenis (CDN)

---

### Task 1: Unify the narrative ticket across all sections

**Files:**
- Modify: `landing.html`

**What:** Every section currently uses different ticket IDs (ENG-4521 in How it Works, DOSSIER-42 in Brief Preview, DASH-4812 in Why Dossier references). Unify everything to **DASH-4812** with the Redis-to-Postgres migration story. This makes the page tell one coherent story end to end.

**Step 1: Replace all ticket references**

Find and replace:
- `ENG-4521` → `DASH-4812` (How it Works section + titlebar)
- "Migrate payment webhooks to async processing" → "Migrate session store from Redis to Postgres" (How it Works step 3 dossier card, brief header)
- Update the How it Works Step 1 ticket card content to match DASH-4812
- Update the How it Works extraction visual to reference DASH-4812 content
- Update the brief preview titlebar text
- Keep the Brief Preview mockup content as DOSSIER-42 with the WebSocket story (this is a DIFFERENT brief showing the app works for any ticket)

Actually — on reflection, the Brief Preview should stay as DOSSIER-42 to show the app works across different tickets. But How it Works steps 1-3 should use DASH-4812 consistently since that's the story the Why Dossier section references.

Changes:
- How it Works Step 1 ticket card: already uses `ENG-4521` — change to `DASH-4812`, title to "Migrate session store from Redis to Postgres", sprint to "Sprint 14"
- How it Works Step 2 extraction items: already reference Redis/Postgres — keep as-is
- How it Works Step 3 dossier card: change `ENG-4521` to `DASH-4812`, update subject line
- The hero sub-copy: change "30 minutes of archaeology" to "30 minutes of context-gathering" (user asked to avoid "archaeology")

**Step 2: Commit**

---

### Task 2: Add hover sophistication

**Files:**
- Modify: `landing.html` (CSS section)

**What:** Add polished hover interactions throughout: nav link underline animations, CTA button magnetic-style glow, link hover weight shifts, and card hover effects.

**Step 1: Add nav link hover underlines**

Add CSS after the existing `.nav-links a:hover` rule:

```css
.nav-links a:not(.nav-cta) {
  position: relative;
}

.nav-links a:not(.nav-cta)::after {
  content: "";
  position: absolute;
  bottom: -2px;
  left: 0;
  width: 0;
  height: 1px;
  background: var(--text-primary);
  transition: width 0.3s var(--ease-expo-out);
}

.nav-links a:not(.nav-cta):hover::after {
  width: 100%;
}
```

**Step 2: Add CTA button glow on hover**

Update `.btn-primary:hover` and add `.nav-cta:hover`:

```css
.btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 0 20px rgba(237, 237, 237, 0.15), 0 4px 12px rgba(0, 0, 0, 0.3);
}

.nav-cta:hover {
  opacity: 1 !important;
  box-shadow: 0 0 16px rgba(237, 237, 237, 0.12);
}
```

**Step 3: Add section label hover effect**

```css
.section-label {
  transition: color 0.3s var(--ease-quart-out);
}

.section-label:hover {
  color: var(--text-secondary);
}
```

**Step 4: Add footer link hover underlines**

```css
footer a {
  position: relative;
}

footer a::after {
  content: "";
  position: absolute;
  bottom: -1px;
  left: 0;
  width: 0;
  height: 1px;
  background: var(--text-tertiary);
  transition: width 0.3s var(--ease-expo-out);
}

footer a:hover::after {
  width: 100%;
}
```

**Step 5: Add brief window hover lift**

```css
.brief-window {
  transition: transform 0.4s var(--ease-expo-out), box-shadow 0.4s var(--ease-expo-out);
}

.brief-window:hover {
  transform: translateY(-4px);
  box-shadow:
    0 0 100px rgba(76, 154, 255, 0.12),
    0 0 200px rgba(24, 104, 219, 0.08),
    0 0 50px rgba(91, 184, 154, 0.10),
    0 12px 80px rgba(0, 0, 0, 0.6);
}
```

**Step 6: Commit**

---

### Task 3: Add smooth scroll with Lenis

**Files:**
- Modify: `landing.html` (add script tag + initialization)

**What:** Add Lenis smooth scroll from CDN for weighted, physical scroll feel. This makes the sticky sections (hero, Why Dossier) feel cinematic instead of mechanical.

**Step 1: Add Lenis CDN script**

Before the closing `</body>` tag (but before the existing scripts), add:

```html
<script src="https://cdn.jsdelivr.net/npm/lenis@1.1.18/dist/lenis.min.js"></script>
```

**Step 2: Initialize Lenis**

In the first `<script>` block (the DOMContentLoaded scroll reveal script), add Lenis initialization:

```javascript
// Smooth scroll with Lenis
const lenis = new Lenis({
  duration: 1.2,
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  touchMultiplier: 2,
});

function raf(time) {
  lenis.raf(time);
  requestAnimationFrame(raf);
}
requestAnimationFrame(raf);

// Make anchor links work with Lenis
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', (e) => {
    const target = document.querySelector(a.getAttribute('href'));
    if (target) {
      e.preventDefault();
      lenis.scrollTo(target);
    }
  });
});
```

Also remove `scroll-behavior: smooth` from the `html` CSS rule since Lenis handles this now.

**Step 3: Commit**

---

### Task 4: Fix compositional monotony

**Files:**
- Modify: `landing.html` (CSS + HTML)

**What:** Break the left-aligned column monotony. Key changes:
1. Make the brief preview mockup bleed wider (beyond container)
2. Center the CTA section's heading for contrast with left-aligned sections
3. Add a full-width accent divider between major sections
4. Offset the "How it Works" step visuals to the right

**Step 1: Make the brief mockup wider**

Update `.brief-scene` to overflow the container:

```css
.brief-scene {
  position: relative;
  margin-left: -3vw;
  margin-right: -3vw;
}
```

**Step 2: Offset step visuals to the right**

Add to existing step visual styles:

```css
.step .ticket-card,
.step .dossier-card,
.step .step-visual {
  margin-left: auto;
  margin-right: 0;
}
```

This pushes the ticket card, dossier card, and extraction visual to the right side of their step containers, creating asymmetric tension with the left-aligned text.

**Step 3: Add accent dividers between major sections**

Add a subtle gradient line between sections by updating `.section--bordered`:

```css
.section--bordered {
  border-top: none;
  position: relative;
}

.section--bordered::before {
  content: "";
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: min(200px, 30vw);
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--accent-border), transparent);
}
```

**Step 4: Commit**

---

### Task 5: Add social proof / credibility section

**Files:**
- Modify: `landing.html` (CSS + HTML)

**What:** Add a credibility section between the CTA and the Why Dossier section. Since this is pre-launch, we can't use testimonials. Instead, add an "early access" counter near the CTA and beef up the source integrations display with labeled logos.

**Step 1: Add early access line to CTA section**

After the "Apple Silicon & Intel" line in the CTA section, add:

```html
<p style="margin-top: 24px; font-size: 13px; color: var(--text-secondary);" class="reveal">
  <span style="color: var(--accent);">200+</span> engineers in early access
</p>
```

**Step 2: Add a "Built for individual engineers" credibility block**

Before the CTA section, add a new minimal section:

```html
<!-- ============ CREDIBILITY ============ -->
<section class="section section--bordered" style="padding: 80px 0;">
  <div class="container" style="text-align: center;">
    <p class="reveal" style="font-size: 15px; color: var(--text-secondary); max-width: 500px; margin: 0 auto; line-height: 1.7;">
      No vendor sales call. No org-wide deployment. No admin permissions needed. Download it, connect your accounts, run your first brief in under a minute.
    </p>
  </div>
</section>
```

**Step 3: Commit**

---

### Task 6: Visual verification

**Step 1:** Open landing.html in browser, scroll through the full page
**Step 2:** Verify:
- Ticket IDs are consistent (DASH-4812 in How it Works, DOSSIER-42 in Brief Preview)
- No "archaeology" in hero copy
- Nav links have underline hover animation
- CTA buttons glow on hover
- Brief mockup bleeds slightly wider than container
- Step visuals are right-aligned
- Smooth scroll feels weighted and cinematic
- Lenis doesn't break the sticky hero or Why Dossier sections
- Section dividers are subtle accent gradients
- Early access count appears near download CTA

**Step 3: Final commit with all cleanup**
