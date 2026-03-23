# Why Dossier — Brief Preview Card Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a scroll-driven brief preview card to the right side of the "Why Dossier" section — three floating source fragments during the noise phase that collapse into a structured brief card when "1 brief" resolves.

**Architecture:** Pure CSS + vanilla JS in the existing `landing.html` single-file page. The `.why-inner` container becomes a two-column flex layout. Fragments and brief card share a positioned container on the right. Scroll progress thresholds (already calculated) toggle CSS classes to drive all animations.

**Tech Stack:** HTML, CSS (custom properties, transitions, keyframe animations), vanilla JS (scroll handler)

**Design doc:** `docs/plans/2026-03-22-why-brief-preview-card-design.md`

---

### Task 1: Two-Column Layout for `.why-inner`

Convert `.why-inner` from single-column to two-column flex layout. Left side keeps all existing content, right side is a new positioned container.

**Files:**
- Modify: `landing.html:1424-1429` (CSS for `.why-inner`)
- Modify: `landing.html:1556-1566` (CSS for `.why-features` — adjust grid to single column since left side is narrower)
- Modify: `landing.html:1834-1846` (responsive breakpoints)
- Modify: `landing.html:1876-1882` (reduced motion)
- Modify: `landing.html:1954-1982` (HTML structure)

**Step 1: Update `.why-inner` CSS**

Change `.why-inner` from a simple centered container to a flex two-column layout. Find the existing `.why-inner` rule (around line 1424) and replace it:

```css
.why-inner {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 clamp(24px, 5vw, 80px);
  display: flex;
  align-items: center;
  gap: 60px;
}
```

**Step 2: Add CSS for left and right columns**

Insert after `.why-inner`:

```css
.why-left {
  flex: 1 1 55%;
  min-width: 0;
}

.why-right {
  flex: 1 1 45%;
  min-width: 0;
  position: relative;
  height: 420px;
  display: none;
}

@media (min-width: 769px) {
  .why-right { display: block; }
}
```

**Step 3: Update `.why-features` grid**

The features list is now inside the narrower left column. Change from 2-column to 1-column grid since the column is ~55% width:

```css
.why-features {
  /* ... keep existing styles ... */
  grid-template-columns: 1fr;
  gap: 12px;
}
```

**Step 4: Wrap existing HTML content in `.why-left`, add `.why-right`**

In the HTML section (around line 1956), wrap the existing children of `.why-inner` in a `.why-left` div and add an empty `.why-right` div:

```html
<div class="why-inner">
  <div class="why-left">
    <div class="why-label" id="why-label">Why Dossier</div>
    <div class="why-noise" id="why-noise">
      <!-- ... existing noise lines ... -->
    </div>
    <hr class="why-divider" id="why-divider">
    <div class="why-resolution" id="why-resolution"><span class="accent">1 brief.</span></div>
    <div class="why-features" id="why-features">
      <!-- ... existing features ... -->
    </div>
  </div>
  <div class="why-right" id="why-right">
    <!-- fragments and brief card go here in Task 2 & 3 -->
  </div>
  <div class="why-progress" id="why-progress">
    <div class="why-progress-track">
      <div class="why-progress-fill" id="why-progress-fill"></div>
    </div>
  </div>
</div>
```

Note: `.why-progress` stays outside both columns (it's absolutely positioned to bottom center).

**Step 5: Update responsive styles**

In the `@media (max-width: 768px)` block, the `.why-right` is already hidden via the min-width media query above. Update `.why-features` mobile override:

```css
@media (max-width: 768px) {
  /* ... existing rules ... */
  /* Remove: .why-features { grid-template-columns: 1fr; } — it's now always 1fr */
}
```

**Step 6: Update reduced motion styles**

In `@media (prefers-reduced-motion: reduce)`, add `.why-right` visibility:

```css
.why-right { opacity: 1; }
```

**Step 7: Visual verification**

Open `landing.html` in browser, scroll to Why Dossier section. Left side content should look identical to before, right side should be empty but taking up space. All scroll animations should still work.

**Step 8: Commit**

```
git add landing.html
git commit -m "💄 style(landing): convert Why Dossier to two-column layout"
```

---

### Task 2: Source Fragment Cards (HTML + CSS)

Add three static fragment cards in the right column — Slack message, Jira sidebar, GitHub PR diff. Style them as slightly rotated, semi-transparent cards. No animation yet.

**Files:**
- Modify: `landing.html` — CSS section (add fragment styles after `.why-right`)
- Modify: `landing.html` — HTML section (add fragment markup inside `.why-right`)

**Step 1: Add fragment CSS**

Insert after the `.why-right` media query rule:

```css
/* Why — source fragments (floating cards) */
.why-fragment {
  position: absolute;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px 16px;
  font-family: var(--font-body);
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-secondary);
  opacity: 0;
  transform: translateY(16px);
  transition: opacity 0.5s var(--ease-expo-out), transform 0.5s var(--ease-expo-out);
  pointer-events: none;
}

.why-fragment.is-visible {
  opacity: 0.85;
}

/* Idle float — different durations for organic feel */
@keyframes why-float-1 { 0%, 100% { transform: rotate(-2deg) translateY(0); } 50% { transform: rotate(-2deg) translateY(-3px); } }
@keyframes why-float-2 { 0%, 100% { transform: rotate(1.5deg) translateY(0); } 50% { transform: rotate(1.5deg) translateY(-3px); } }
@keyframes why-float-3 { 0%, 100% { transform: rotate(-1deg) translateY(0); } 50% { transform: rotate(-1deg) translateY(-3px); } }

.why-fragment.is-visible.why-frag-slack {
  transform: rotate(-2deg);
  animation: why-float-1 3s ease-in-out infinite;
}
.why-fragment.is-visible.why-frag-jira {
  transform: rotate(1.5deg);
  animation: why-float-2 4s ease-in-out infinite;
}
.why-fragment.is-visible.why-frag-github {
  transform: rotate(-1deg);
  animation: why-float-3 3.5s ease-in-out infinite;
}

/* Collapse state — fragments slide inward and fade */
.why-fragment.is-collapsed {
  opacity: 0;
  transform: translateY(-10px) scale(0.95) rotate(0deg);
  animation: none;
  transition: opacity 0.4s var(--ease-expo-out), transform 0.4s var(--ease-expo-out);
}

/* Fragment positions */
.why-frag-slack  { top: 20px; left: 10%; width: 200px; }
.why-frag-jira   { top: 140px; right: 5%; width: 180px; }
.why-frag-github { top: 260px; left: 15%; width: 220px; }

/* Fragment inner elements */
.frag-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  font-size: 11px;
}

.frag-avatar {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  background: var(--border);
}

.frag-name {
  color: var(--text-primary);
  font-weight: 500;
}

.frag-time {
  color: var(--text-tertiary);
  margin-left: auto;
  font-size: 10px;
}

.frag-body {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.frag-border-left {
  border-left: 3px solid #7c3aed;
  padding-left: 10px;
}

.frag-badge {
  display: inline-block;
  font-size: 10px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 4px;
  line-height: 1.4;
}

.frag-badge-blue {
  background: rgba(59, 130, 246, 0.15);
  color: #60a5fa;
}

.frag-field {
  display: flex;
  justify-content: space-between;
  padding: 3px 0;
  font-size: 11px;
}

.frag-field-label { color: var(--text-tertiary); }
.frag-field-value { color: var(--text-primary); font-weight: 500; }

.frag-diff-line {
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.6;
  padding: 1px 6px;
  border-radius: 2px;
}

.frag-diff-add {
  background: rgba(34, 197, 94, 0.08);
  color: #4ade80;
}

.frag-diff-del {
  background: rgba(239, 68, 68, 0.08);
  color: #f87171;
}

.frag-diff-ctx {
  color: var(--text-tertiary);
}

/* Tablet adjustments */
@media (min-width: 769px) and (max-width: 1024px) {
  .why-fragment { transform: scale(0.85); }
  .why-frag-slack  { width: 180px; }
  .why-frag-jira   { width: 160px; }
  .why-frag-github { width: 190px; }
}
```

**Step 2: Add fragment HTML**

Inside `.why-right`, add the three fragment cards:

```html
<div class="why-right" id="why-right">
  <!-- Fragment 1: Slack message -->
  <div class="why-fragment why-frag-slack" id="why-frag-1">
    <div class="frag-border-left">
      <div class="frag-header">
        <div class="frag-avatar"></div>
        <span class="frag-name">marcus.chen</span>
        <span class="frag-time">2:47 PM</span>
      </div>
      <div class="frag-body">honestly I thought we settled this in the retro — Postgres was the call</div>
    </div>
  </div>

  <!-- Fragment 2: Jira sidebar -->
  <div class="why-fragment why-frag-jira" id="why-frag-2">
    <div class="frag-header">
      <span class="frag-badge frag-badge-blue">In Review</span>
      <span class="frag-time">DASH-4812</span>
    </div>
    <div class="frag-field"><span class="frag-field-label">Assignee</span><span class="frag-field-value">P. Fernandez</span></div>
    <div class="frag-field"><span class="frag-field-label">Sprint</span><span class="frag-field-value">Sprint 14</span></div>
    <div class="frag-field"><span class="frag-field-label">Points</span><span class="frag-field-value">5</span></div>
  </div>

  <!-- Fragment 3: GitHub PR diff -->
  <div class="why-fragment why-frag-github" id="why-frag-3">
    <div class="frag-header">
      <span class="frag-name">PR #482</span>
      <span class="frag-time">Replace Redis session store</span>
    </div>
    <div class="frag-diff-line frag-diff-ctx"> const store = createStore({</div>
    <div class="frag-diff-line frag-diff-del">-  adapter: redisAdapter(client),</div>
    <div class="frag-diff-line frag-diff-add">+  adapter: pgAdapter(pool),</div>
    <div class="frag-diff-line frag-diff-ctx"> });</div>
  </div>
</div>
```

**Step 3: Visual verification**

Open in browser — fragments should be invisible (opacity: 0). Temporarily add `is-visible` class to one fragment in DevTools to verify styling, rotation, and positioning.

**Step 4: Commit**

```
git add landing.html
git commit -m "✨ feat(landing): add source fragment cards to Why Dossier right column"
```

---

### Task 3: Brief Card (HTML + CSS)

Add the structured brief card that appears when "1 brief" resolves. Positioned in the same `.why-right` container, hidden by default.

**Files:**
- Modify: `landing.html` — CSS section (add brief card styles)
- Modify: `landing.html` — HTML section (add brief card markup inside `.why-right`, after fragments)

**Step 1: Add brief card CSS**

Insert after the fragment tablet media query:

```css
/* Why — brief card (appears on resolution) */
.why-brief-card {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) translateY(20px);
  width: 320px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  overflow: hidden;
  opacity: 0;
  transition: opacity 0.8s var(--ease-expo-out), transform 0.8s var(--ease-expo-out);
  pointer-events: none;
}

.why-brief-card.is-visible {
  opacity: 1;
  transform: translate(-50%, -50%) translateY(0);
}

.brief-card-header {
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--border);
}

.brief-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.brief-card-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 500;
}

.brief-card-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #60a5fa;
}

.brief-card-status-text {
  color: #60a5fa;
}

.brief-card-id {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-tertiary);
}

.brief-card-title {
  font-family: var(--font-display);
  font-size: 16px;
  color: var(--text-primary);
  line-height: 1.3;
}

/* Summary section */
.brief-card-section {
  padding: 12px 18px;
  border-bottom: 1px solid var(--border);
}

.brief-card-section:last-child {
  border-bottom: none;
}

.brief-card-section-label {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-tertiary);
  margin-bottom: 6px;
}

.brief-card-summary {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary);
  position: relative;
  max-height: 42px;
  overflow: hidden;
}

.brief-card-summary::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 20px;
  background: linear-gradient(transparent, var(--surface));
}

/* Section rows (Timeline, People, Contradictions) */
.brief-card-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 18px;
  font-size: 12px;
}

.brief-card-row + .brief-card-row {
  border-top: 1px solid rgba(255, 255, 255, 0.03);
}

.brief-card-row-label {
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
}

.brief-card-row-marker {
  width: 4px;
  height: 4px;
  border-radius: 1px;
  background: var(--text-tertiary);
  transform: rotate(45deg);
}

.brief-card-row-count {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-tertiary);
}

.brief-card-row-warn {
  color: var(--accent);
  font-weight: 500;
}

/* Contradiction callout */
.brief-card-callout {
  margin: 0 12px 12px;
  padding: 10px 12px;
  border-left: 2px solid var(--accent);
  background: var(--accent-dim);
  border-radius: 0 6px 6px 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-secondary);
  transition: border-color 0.3s ease, box-shadow 0.3s ease;
}

.brief-card-callout-title {
  color: var(--accent);
  font-weight: 500;
  margin-bottom: 2px;
}

.brief-card-callout.is-highlighted {
  border-color: #82d4b4;
  box-shadow: 0 0 12px rgba(91, 184, 154, 0.15);
}

/* Tablet */
@media (min-width: 769px) and (max-width: 1024px) {
  .why-brief-card { width: 280px; }
}
```

**Step 2: Add brief card HTML**

Inside `.why-right`, after the three fragments:

```html
<!-- Brief card (appears on resolution) -->
<div class="why-brief-card" id="why-brief-card">
  <div class="brief-card-header">
    <div class="brief-card-top">
      <div class="brief-card-status">
        <div class="brief-card-status-dot"></div>
        <span class="brief-card-status-text">In Review</span>
      </div>
      <span class="brief-card-id">DASH-4812</span>
    </div>
    <div class="brief-card-title">Redis to Postgres Migration</div>
  </div>
  <div class="brief-card-section">
    <div class="brief-card-section-label">Summary</div>
    <div class="brief-card-summary">Team aligned on Postgres migration for session storage. Confluence spec still references the original Redis approach and needs updating.</div>
  </div>
  <div class="brief-card-section" style="padding: 6px 0;">
    <div class="brief-card-row">
      <span class="brief-card-row-label"><span class="brief-card-row-marker"></span> Timeline</span>
      <span class="brief-card-row-count">4 items</span>
    </div>
    <div class="brief-card-row">
      <span class="brief-card-row-label"><span class="brief-card-row-marker"></span> Key People</span>
      <span class="brief-card-row-count">3</span>
    </div>
    <div class="brief-card-row">
      <span class="brief-card-row-label"><span class="brief-card-row-marker"></span> Contradictions</span>
      <span class="brief-card-row-count brief-card-row-warn">1</span>
    </div>
  </div>
  <div class="brief-card-callout" id="why-callout">
    <div class="brief-card-callout-title">Contradiction detected</div>
    Confluence spec describes Redis — team decided Postgres
  </div>
</div>
```

**Step 3: Visual verification**

In DevTools, add `is-visible` class to `.why-brief-card` to verify layout, typography, shadow, and the contradiction callout styling.

**Step 4: Commit**

```
git add landing.html
git commit -m "✨ feat(landing): add structured brief card to Why Dossier section"
```

---

### Task 4: Scroll Choreography (JS)

Wire fragments and brief card into the existing scroll handler so they appear/collapse at the right thresholds.

**Files:**
- Modify: `landing.html:2864-2921` (the why-scroll JS IIFE)

**Step 1: Add element references**

Inside the IIFE, after the existing `getElementById` calls (around line 2873), add:

```js
const frag1 = document.getElementById('why-frag-1');
const frag2 = document.getElementById('why-frag-2');
const frag3 = document.getElementById('why-frag-3');
const briefCard = document.getElementById('why-brief-card');
const callout = document.getElementById('why-callout');
let calloutPulsed = false;
```

**Step 2: Add fragment and card toggles in the `update()` function**

After the existing feature toggle (`whyFeatures.classList.toggle(...)` around line 2903), add:

```js
// Right column: fragments appear with noise lines, collapse at divider
if (frag1) {
  frag1.classList.toggle('is-visible', p >= 0.05 && p < 0.55);
  frag1.classList.toggle('is-collapsed', p >= 0.55);
}
if (frag2) {
  frag2.classList.toggle('is-visible', p >= 0.25 && p < 0.55);
  frag2.classList.toggle('is-collapsed', p >= 0.55);
}
if (frag3) {
  frag3.classList.toggle('is-visible', p >= 0.35 && p < 0.55);
  frag3.classList.toggle('is-collapsed', p >= 0.55);
}

// Brief card appears with resolution
if (briefCard) {
  briefCard.classList.toggle('is-visible', p >= 0.60);
}

// Contradiction callout highlight pulse at feature reveal
if (callout && p >= 0.72 && !calloutPulsed) {
  calloutPulsed = true;
  callout.classList.add('is-highlighted');
  setTimeout(() => callout.classList.remove('is-highlighted'), 1200);
}
if (p < 0.72) calloutPulsed = false;
```

**Step 3: Update reduced motion fallback**

In the `if (prefersReducedMotion)` block (around line 2914), add:

```js
if (frag1) frag1.classList.add('is-collapsed');
if (frag2) frag2.classList.add('is-collapsed');
if (frag3) frag3.classList.add('is-collapsed');
if (briefCard) briefCard.classList.add('is-visible');
```

This shows the brief card immediately and hides fragments (since their purpose is animation).

**Step 4: Visual verification**

Open in browser, scroll through the Why Dossier section:
- Scroll 0.05: Slack fragment fades in on right
- Scroll 0.25: Jira fragment fades in
- Scroll 0.35: GitHub fragment fades in
- Scroll 0.55: All fragments slide inward and fade
- Scroll 0.60: Brief card fades in
- Scroll 0.72: Contradiction callout pulses briefly

Verify scrolling backwards reverses all states correctly.

**Step 5: Commit**

```
git add landing.html
git commit -m "✨ feat(landing): wire scroll choreography for fragments and brief card"
```

---

### Task 5: Polish and Final Verification

Fine-tune positioning, timing, and edge cases.

**Files:**
- Modify: `landing.html` — CSS and JS sections as needed

**Step 1: Test scroll direction reversal**

Scroll forward through the full sequence, then scroll backward. Verify:
- Fragments reappear when scrolling back above 0.55
- Brief card disappears when scrolling back above 0.60
- Callout pulse can re-trigger on subsequent forward scrolls (already handled by resetting `calloutPulsed` when p < 0.72)

**Step 2: Test responsive behavior**

Resize browser to < 768px. Verify:
- Right column is hidden
- Left side looks identical to the current production version
- No horizontal overflow

Resize to 769–1024px. Verify:
- Fragments are slightly smaller
- Brief card is 280px
- Layout doesn't overflow

**Step 3: Test reduced motion**

Enable `prefers-reduced-motion: reduce` in DevTools (Rendering panel). Verify:
- No animations
- Brief card visible immediately
- Fragments hidden
- No layout issues

**Step 4: Final commit**

```
git add landing.html
git commit -m "💄 style(landing): polish brief preview card positioning and transitions"
```
