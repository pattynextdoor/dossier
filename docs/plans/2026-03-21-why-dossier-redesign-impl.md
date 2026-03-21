# Why Dossier Section Redesign — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the bento-grid "Why Dossier" features section with a scroll-controlled Three.js scene showing a wall of realistic UI fragments that dissolve away to reveal clean signal lines, making the weight of the problem tangible before erasing it.

**Architecture:** The section uses a sticky scroll container (~300vh outer, 100vh sticky inner) with three layers: a Three.js canvas (fragment wall), HTML text overlays (headline, subheadline, signal lines), and a feature list. Scroll progress (0-1) drives fragment opacity/scale/position via JS. Fragment textures are rendered from HTML onto CanvasTexture. Reuses the existing Three.js importmap already on the page.

**Tech Stack:** Three.js 0.170.0 (already loaded), CanvasTexture for fragment rendering, CSS sticky positioning, IntersectionObserver + scroll events, vanilla JS (no framework — this is a static HTML page).

---

### Task 1: Add CSS for the new scroll-controlled section

**Files:**
- Modify: `landing.html` — CSS section around line 1259-1345 (replace `.features-grid`, `.feature-card`, etc.)

**Context:** The existing features CSS (`.features-grid`, `.feature-card`, `.feature-icon`, `.feature-title`, `.feature-desc`, `.feature-card--hero`) needs to be replaced entirely. The new section needs a scroll container, sticky viewport, canvas, text overlays, signal lines, and feature list.

**Step 1: Replace the features CSS block**

Find the CSS block from `/* FEATURES — Bento grid */` through `.feature-card--hero::after` (lines 1259-1344) and replace with:

```css
/* ========================================
   WHY DOSSIER — Scroll-controlled scene
   ======================================== */
.why-scroll-outer {
  height: 300vh;
  position: relative;
}

.why-sticky {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.why-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}

.why-overlay {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1200px;
  padding: 0 clamp(24px, 5vw, 80px);
  pointer-events: none;
}

.why-label {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--text-tertiary);
  margin-bottom: 24px;
  opacity: 0;
  transition: opacity 0.6s var(--ease-quart-out);
}

.why-label.is-visible { opacity: 1; }

.why-headline {
  font-family: var(--font-display);
  font-size: clamp(32px, 5vw, 64px);
  font-weight: 400;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--text-primary);
  max-width: 600px;
  opacity: 0;
  transform: translateY(20px);
  transition: opacity 0.8s var(--ease-expo-out), transform 0.8s var(--ease-expo-out);
}

.why-headline.is-visible {
  opacity: 1;
  transform: translateY(0);
}

.why-subheadline {
  font-family: var(--font-display);
  font-size: clamp(24px, 3.5vw, 44px);
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: -0.01em;
  color: var(--text-primary);
  max-width: 560px;
  opacity: 0;
  transform: translateY(16px);
  transition: opacity 0.8s var(--ease-expo-out), transform 0.8s var(--ease-expo-out);
}

.why-subheadline.is-visible {
  opacity: 1;
  transform: translateY(0);
}

/* Signal lines — what remains after fragments dissolve */
.why-signals {
  margin-top: 40px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  opacity: 0;
  transform: translateY(12px);
  transition: opacity 0.8s var(--ease-expo-out) 0.2s, transform 0.8s var(--ease-expo-out) 0.2s;
}

.why-signals.is-visible {
  opacity: 1;
  transform: translateY(0);
}

.why-signal {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.why-signal-source {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-tertiary);
  min-width: 90px;
  flex-shrink: 0;
}

.why-signal-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.why-signal-text {
  color: var(--text-secondary);
}

/* Feature list — minimal typography, no cards */
.why-features {
  margin-top: 48px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px 40px;
  opacity: 0;
  transform: translateY(12px);
  transition: opacity 0.8s var(--ease-expo-out) 0.4s, transform 0.8s var(--ease-expo-out) 0.4s;
}

.why-features.is-visible {
  opacity: 1;
  transform: translateY(0);
}

.why-feature {
  font-size: 14px;
  line-height: 1.6;
}

.why-feature-name {
  color: var(--text-primary);
  font-weight: 500;
}

.why-feature-desc {
  color: var(--text-tertiary);
  margin-left: 4px;
}

/* Responsive */
@media (max-width: 768px) {
  .why-scroll-outer { height: 250vh; }
  .why-features { grid-template-columns: 1fr; }
  .why-signal-source { min-width: 70px; font-size: 10px; }
}
```

**Step 2: Verify no style conflicts**

Check that no other selectors reference `.feature-card`, `.features-grid`, etc. These classes only appear in the features section HTML which we'll replace in Task 2.

---

### Task 2: Replace the features section HTML

**Files:**
- Modify: `landing.html` — HTML around lines 1852-1907

**Context:** Replace the entire `<!-- FEATURES -->` section with the new scroll-controlled structure.

**Step 1: Replace the features section HTML**

Find the block from `<!-- ============ FEATURES ============ -->` through its closing `</section>` (lines 1852-1907) and replace with:

```html
<!-- ============ WHY DOSSIER — scroll-controlled scene ============ -->
<section class="section section--bordered" id="features">
  <div class="why-scroll-outer">
    <div class="why-sticky">
      <canvas class="why-canvas" id="why-canvas"></canvas>
      <div class="why-overlay">
        <div class="why-label" id="why-label">Why Dossier</div>
        <h2 class="why-headline" id="why-headline">Context shouldn't take this long.</h2>
        <h3 class="why-subheadline" id="why-subheadline">One ticket. Every signal. Nothing missing.</h3>
        <div class="why-signals" id="why-signals">
          <div class="why-signal">
            <span class="why-signal-dot" style="background: #4c9aff"></span>
            <span class="why-signal-source">Jira</span>
            <span class="why-signal-text">DASH-4812: In Review, Sprint 14</span>
          </div>
          <div class="why-signal">
            <span class="why-signal-dot" style="background: #E01E5A"></span>
            <span class="why-signal-source">Slack</span>
            <span class="why-signal-text">Team aligned on Postgres (Mar 14)</span>
          </div>
          <div class="why-signal">
            <span class="why-signal-dot" style="background: #1868DB"></span>
            <span class="why-signal-source">Confluence</span>
            <span class="why-signal-text">Spec outdated — still describes Redis approach</span>
          </div>
          <div class="why-signal">
            <span class="why-signal-dot" style="background: #b0b0b0"></span>
            <span class="why-signal-source">GitHub</span>
            <span class="why-signal-text">PR #482 implements Postgres migration</span>
          </div>
          <div class="why-signal">
            <span class="why-signal-dot" style="background: #F59E0B"></span>
            <span class="why-signal-source">Transcript</span>
            <span class="why-signal-text">Decision confirmed in Wed standup</span>
          </div>
        </div>
        <div class="why-features" id="why-features">
          <div class="why-feature"><span class="why-feature-name">Local-first</span><span class="why-feature-desc"> — data never leaves your machine</span></div>
          <div class="why-feature"><span class="why-feature-name">Cross-source synthesis</span><span class="why-feature-desc"> — not summaries, reconciliation</span></div>
          <div class="why-feature"><span class="why-feature-name">Contradictions flagged</span><span class="why-feature-desc"> — stale docs surfaced automatically</span></div>
          <div class="why-feature"><span class="why-feature-name">Structured briefs</span><span class="why-feature-desc"> — decisions, people, risks, all attributed</span></div>
          <div class="why-feature"><span class="why-feature-name">BYOK AI</span><span class="why-feature-desc"> — your key, your model, no lock-in</span></div>
          <div class="why-feature"><span class="why-feature-name">No admin required</span><span class="why-feature-desc"> — download, connect, go</span></div>
        </div>
      </div>
    </div>
  </div>
</section>
```

**Step 2: Verify structure**

The `id="features"` is kept so the nav link `href="#features"` still works. The `section--bordered` class keeps the top border consistent with other sections.

---

### Task 3: Add the Three.js fragment wall scene

**Files:**
- Modify: `landing.html` — add JS inside the existing `<script type="module">` block, after the hero animation code (after the closing of the hero animation loop, before `</script>`)

**Context:** This is the core visual. We render ~18 "UI fragment" planes as a dense wall using CanvasTexture. Each fragment is a 2D canvas painted to look like a Slack message, Jira sidebar, etc. Scroll progress drives their opacity and position.

**Character names:** Use generated names instead of the hero section's names (Diana Rogers, Earl Bennett). New names for fragments:
- **Nara Okafor** (replaces Diana Rogers — raises Redis concerns)
- **Tomás Herrera** (replaces Earl Bennett — "let's not add Redis")
- **Priya Vasquez** (assignee on ticket)
- **Jun Sato** (PR author)

**Step 1: Add the fragment texture rendering function**

Add this code inside the `<script type="module">` block, after all hero animation code. This function paints a single UI fragment onto a canvas and returns a `CanvasTexture`:

```javascript
// =========================================================
//  WHY DOSSIER — Fragment wall scene
// =========================================================
(() => {
  const whyCanvas = document.getElementById('why-canvas');
  if (!whyCanvas) return;

  const whySection = whyCanvas.closest('.why-scroll-outer');
  const whySticky = whyCanvas.closest('.why-sticky');
  const whyLabel = document.getElementById('why-label');
  const whyHeadline = document.getElementById('why-headline');
  const whySubheadline = document.getElementById('why-subheadline');
  const whySignals = document.getElementById('why-signals');
  const whyFeatures = document.getElementById('why-features');

  // --- Renderer (shares importmap, new renderer instance for this canvas) ---
  let whyRenderer;
  try {
    whyRenderer = new THREE.WebGLRenderer({
      canvas: whyCanvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (e) {
    console.warn('WebGL not available for why-dossier scene');
    return;
  }

  whyRenderer.setSize(whySticky.clientWidth, whySticky.clientHeight);
  whyRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  whyRenderer.setClearColor(0x020617, 1);

  const whyScene = new THREE.Scene();
  const whyCam = new THREE.PerspectiveCamera(
    50, whySticky.clientWidth / whySticky.clientHeight, 0.1, 100
  );
  whyCam.position.set(0, 0, 8);

  // --- Fragment texture painter ---
  function createFragmentTexture(type, content) {
    const w = 320, h = 200;
    const c = document.createElement('canvas');
    c.width = w * 2; c.height = h * 2; // retina
    const ctx = c.getContext('2d');
    ctx.scale(2, 2);

    // Background
    ctx.fillStyle = '#0a0c14';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 8);
    ctx.fill();

    // Border
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, w - 1, h - 1, 8);
    ctx.stroke();

    ctx.textBaseline = 'top';

    if (type === 'slack') {
      // Source indicator bar
      ctx.fillStyle = '#E01E5A';
      ctx.fillRect(0, 0, 3, h);

      // Avatar circle
      ctx.fillStyle = 'rgba(224, 30, 90, 0.15)';
      ctx.beginPath();
      ctx.arc(24, 28, 12, 0, Math.PI * 2);
      ctx.fill();

      // Name
      ctx.fillStyle = '#ccc';
      ctx.font = '600 12px Geist, sans-serif';
      ctx.fillText(content.name, 44, 18);

      // Timestamp
      ctx.fillStyle = '#555';
      ctx.font = '11px Geist, sans-serif';
      ctx.fillText(content.time, 44 + ctx.measureText(content.name).width + 8, 19);

      // Message text (wrap)
      ctx.fillStyle = '#888';
      ctx.font = '13px Geist, sans-serif';
      wrapText(ctx, content.text, 44, 38, w - 60, 18);

      // Channel
      ctx.fillStyle = '#555';
      ctx.font = '10px Geist Mono, monospace';
      ctx.fillText(content.channel, 12, h - 24);
    }

    else if (type === 'jira') {
      ctx.fillStyle = '#4c9aff';
      ctx.fillRect(0, 0, 3, h);

      // Ticket ID
      ctx.fillStyle = '#4c9aff';
      ctx.font = '500 12px Geist Mono, monospace';
      ctx.fillText(content.id, 16, 16);

      // Status badge
      const badgeX = 16 + ctx.measureText(content.id).width + 12;
      ctx.fillStyle = 'rgba(91,184,154,0.15)';
      ctx.beginPath();
      ctx.roundRect(badgeX, 13, 70, 18, 3);
      ctx.fill();
      ctx.fillStyle = '#5bb89a';
      ctx.font = '500 10px Geist Mono, monospace';
      ctx.fillText(content.status, badgeX + 8, 17);

      // Title
      ctx.fillStyle = '#ccc';
      ctx.font = '500 13px Geist, sans-serif';
      wrapText(ctx, content.title, 16, 44, w - 32, 18);

      // Fields
      ctx.fillStyle = '#555';
      ctx.font = '11px Geist, sans-serif';
      let fy = 90;
      for (const field of content.fields) {
        ctx.fillStyle = '#444';
        ctx.fillText(field.label, 16, fy);
        ctx.fillStyle = '#888';
        ctx.fillText(field.value, 90, fy);
        fy += 20;
      }
    }

    else if (type === 'confluence') {
      ctx.fillStyle = '#1868DB';
      ctx.fillRect(0, 0, 3, h);

      // Page icon
      ctx.fillStyle = 'rgba(24,104,219,0.2)';
      ctx.beginPath();
      ctx.roundRect(14, 14, 20, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#1868DB';
      ctx.font = '12px Geist, sans-serif';
      ctx.fillText('\u2263', 20, 18); // hamburger-ish icon

      // Title
      ctx.fillStyle = '#ccc';
      ctx.font = '600 13px Geist, sans-serif';
      ctx.fillText(content.title, 44, 20);

      // Last edited
      ctx.fillStyle = '#444';
      ctx.font = '10px Geist, sans-serif';
      ctx.fillText(content.edited, 44, 36);

      // Body paragraph
      ctx.fillStyle = '#666';
      ctx.font = '12px Geist, sans-serif';
      wrapText(ctx, content.body, 16, 60, w - 32, 17);
    }

    else if (type === 'github') {
      ctx.fillStyle = '#b0b0b0';
      ctx.fillRect(0, 0, 3, h);

      // PR icon
      ctx.fillStyle = 'rgba(176,176,176,0.15)';
      ctx.beginPath();
      ctx.roundRect(14, 14, 20, 20, 4);
      ctx.fill();

      // PR title
      ctx.fillStyle = '#ccc';
      ctx.font = '500 12px Geist, sans-serif';
      ctx.fillText(content.title, 44, 20);

      // PR number + author
      ctx.fillStyle = '#555';
      ctx.font = '11px Geist Mono, monospace';
      ctx.fillText(content.meta, 44, 36);

      // Diff lines
      let dy = 60;
      for (const line of content.diff) {
        if (line.startsWith('+')) {
          ctx.fillStyle = 'rgba(34,197,94,0.12)';
          ctx.fillRect(14, dy - 2, w - 28, 16);
          ctx.fillStyle = '#22c55e';
        } else if (line.startsWith('-')) {
          ctx.fillStyle = 'rgba(239,68,68,0.12)';
          ctx.fillRect(14, dy - 2, w - 28, 16);
          ctx.fillStyle = '#ef4444';
        } else {
          ctx.fillStyle = '#555';
        }
        ctx.font = '11px Geist Mono, monospace';
        ctx.fillText(line, 20, dy);
        dy += 18;
      }
    }

    else if (type === 'transcript') {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(0, 0, 3, h);

      // Meeting title
      ctx.fillStyle = '#F59E0B';
      ctx.font = '500 10px Geist Mono, monospace';
      ctx.fillText('MEETING TRANSCRIPT', 16, 16);

      ctx.fillStyle = '#555';
      ctx.font = '10px Geist, sans-serif';
      ctx.fillText(content.date, 160, 16);

      // Lines
      let ty = 40;
      for (const line of content.lines) {
        ctx.fillStyle = '#666';
        ctx.font = '600 11px Geist, sans-serif';
        ctx.fillText(line.speaker, 16, ty);
        ctx.fillStyle = '#555';
        ctx.font = '12px Geist, sans-serif';
        wrapText(ctx, line.text, 16, ty + 16, w - 32, 16);
        ty += 44;
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  function wrapText(ctx, text, x, y, maxW, lineH) {
    const words = text.split(' ');
    let line = '';
    let cy = y;
    for (const word of words) {
      const test = line + word + ' ';
      if (ctx.measureText(test).width > maxW && line !== '') {
        ctx.fillText(line.trim(), x, cy);
        line = word + ' ';
        cy += lineH;
      } else {
        line = test;
      }
    }
    ctx.fillText(line.trim(), x, cy);
  }

  // --- Fragment content data ---
  const fragmentData = [
    { type: 'slack', content: { name: 'Nara Okafor', time: '2:14 PM', text: 'honestly I thought we settled this in the retro — Postgres was the call', channel: '#eng-payments' }},
    { type: 'slack', content: { name: 'Tomás Herrera', time: '2:18 PM', text: "wait, are we still doing Redis? the doc says Redis", channel: '#eng-payments' }},
    { type: 'slack', content: { name: 'Tomás Herrera', time: '3:41 PM', text: "let's not add Redis as a dependency for this. Postgres SKIP LOCKED is the way.", channel: '#eng-payments' }},
    { type: 'slack', content: { name: 'Priya Vasquez', time: '3:45 PM', text: "@channel quick sync on the caching layer — who's owning this?", channel: '#eng-payments' }},
    { type: 'jira', content: { id: 'DASH-4812', status: 'In Review', title: 'Migrate session store from Redis to Postgres', fields: [
      { label: 'Assignee', value: 'Priya Vasquez' },
      { label: 'Sprint', value: 'Sprint 14' },
      { label: 'Points', value: '5' }
    ]}},
    { type: 'jira', content: { id: 'DASH-4812', status: 'In Review', title: 'Migrate session store from Redis to Postgres', fields: [
      { label: 'Reporter', value: 'Jun Sato' },
      { label: 'Labels', value: 'backend, migration' },
      { label: 'Priority', value: 'High' }
    ]}},
    { type: 'confluence', content: { title: 'DASH-4812: Caching Architecture', edited: 'Last edited Mar 9 by Nara Okafor', body: 'The proposed approach uses a Redis-backed cache with a TTL of 300s. Sessions will be stored as serialized JSON blobs with a per-user key prefix. Bull will handle queue processing for invalidation events.' }},
    { type: 'confluence', content: { title: 'Session Management RFC', edited: 'Last edited Feb 28 by Tomás Herrera', body: 'This RFC outlines the requirements for moving off the legacy session store. Key constraint: must support atomic read-modify-write for concurrent session updates across multiple app instances.' }},
    { type: 'github', content: { title: 'Replace Redis session store with Postgres', meta: '#482 by Jun Sato · 4 files changed', diff: [
      ' async function getSession(id) {',
      '-  return redis.get(`session:${id}`);',
      '+  const row = await db.query(',
      "+    'SELECT data FROM sessions',",
      '+  );',
      ' }'
    ]}},
    { type: 'github', content: { title: 'Add SKIP LOCKED job processor', meta: '#485 by Priya Vasquez · 2 files changed', diff: [
      '+async function acquireJob() {',
      '+  return db.query(`',
      '+    SELECT * FROM jobs',
      '+    FOR UPDATE SKIP LOCKED',
      '+    LIMIT 1',
      '+  `);',
      '}'
    ]}},
    { type: 'transcript', content: { date: 'Wed Mar 12', lines: [
      { speaker: 'Nara Okafor', text: 'Redis persistence guarantees are not great for payment-critical jobs' },
      { speaker: 'Jun Sato', text: 'I already have the Postgres PR up, should we just go with that?' },
    ]}},
    { type: 'transcript', content: { date: 'Wed Mar 14', lines: [
      { speaker: 'Tomás Herrera', text: 'OK so we are aligned — Postgres SKIP LOCKED, no Redis' },
      { speaker: 'Priya Vasquez', text: 'Someone needs to update the Confluence spec though' },
    ]}},
    // Duplicate/noise fragments to fill the wall
    { type: 'slack', content: { name: 'Jun Sato', time: '11:02 AM', text: "PR is up for the Postgres migration, can someone review?", channel: '#eng-payments' }},
    { type: 'slack', content: { name: 'Nara Okafor', time: '4:30 PM', text: "also we need to figure out the connection pooling story before this lands", channel: '#eng-payments' }},
    { type: 'jira', content: { id: 'DASH-4813', status: 'To Do', title: 'Update caching architecture spec post-migration', fields: [
      { label: 'Assignee', value: 'Unassigned' },
      { label: 'Sprint', value: 'Backlog' },
      { label: 'Priority', value: 'Medium' }
    ]}},
    { type: 'confluence', content: { title: 'Payment Webhooks Overview', edited: 'Last edited Jan 15', body: 'Payment webhooks are currently processed synchronously in the main request handler. This has led to increasing p99 latency as webhook volume grows. The team is exploring async alternatives.' }},
    { type: 'slack', content: { name: 'Priya Vasquez', time: '9:15 AM', text: "reminder: we still haven't updated the architecture doc. the spec and reality are diverging fast", channel: '#eng-payments' }},
    { type: 'transcript', content: { date: 'Mon Mar 10', lines: [
      { speaker: 'Nara Okafor', text: 'The spec says Redis but I think the consensus is shifting' },
      { speaker: 'Tomás Herrera', text: 'Yeah lets discuss in the next sync' },
    ]}},
  ];

  // --- Create meshes ---
  const FRAG_W = 1.6, FRAG_H = 1.0;
  const fragments = [];
  const group = new THREE.Group();

  // Arrange in a ~4x5 grid with slight randomization
  const COLS = 4, ROWS = 5;
  const GAP_X = 1.75, GAP_Y = 1.15;
  const OFFSET_X = -(COLS - 1) * GAP_X / 2;
  const OFFSET_Y = (ROWS - 1) * GAP_Y / 2;

  for (let i = 0; i < fragmentData.length && i < COLS * ROWS; i++) {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const { type, content } = fragmentData[i];

    const tex = createFragmentTexture(type, content);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const geo = new THREE.PlaneGeometry(FRAG_W, FRAG_H);
    const mesh = new THREE.Mesh(geo, mat);

    // Base position in grid
    const bx = OFFSET_X + col * GAP_X + (Math.random() - 0.5) * 0.3;
    const by = OFFSET_Y - row * GAP_Y + (Math.random() - 0.5) * 0.2;
    const bz = (Math.random() - 0.5) * 1.2;

    mesh.position.set(bx, by, bz);
    mesh.rotation.set(
      (Math.random() - 0.5) * 0.08,
      (Math.random() - 0.5) * 0.08,
      (Math.random() - 0.5) * 0.04
    );

    // Store animation data
    const dissolveOrder = getDissolveOrder(type, i);
    fragments.push({
      mesh,
      basePos: mesh.position.clone(),
      baseRot: mesh.rotation.clone(),
      phase: Math.random() * Math.PI * 2,
      dissolveStart: dissolveOrder, // 0-1 normalized: when this fragment starts dissolving
      type
    });

    group.add(mesh);
  }

  whyScene.add(group);

  // Noisiest fragments dissolve first (duplicate Slack, long transcripts)
  // Core signals dissolve last
  function getDissolveOrder(type, index) {
    // Stagger: noise first, signal last
    // Slack duplicates and extra transcripts are "noise"
    if (index >= 12) return 0.0 + Math.random() * 0.15; // duplicates: first to go
    if (type === 'transcript') return 0.1 + Math.random() * 0.15;
    if (type === 'slack') return 0.15 + Math.random() * 0.2;
    if (type === 'confluence') return 0.25 + Math.random() * 0.15;
    if (type === 'jira') return 0.3 + Math.random() * 0.15;
    if (type === 'github') return 0.35 + Math.random() * 0.15;
    return 0.2 + Math.random() * 0.2;
  }

  // --- Scroll tracking ---
  let scrollProgress = 0;

  function updateScrollProgress() {
    const rect = whySection.getBoundingClientRect();
    const total = whySection.offsetHeight - window.innerHeight;
    const raw = -rect.top / total;
    scrollProgress = Math.max(0, Math.min(1, raw));
  }

  window.addEventListener('scroll', updateScrollProgress, { passive: true });
  updateScrollProgress();

  // --- Text overlay visibility ---
  function updateOverlays(p) {
    // Label: visible 0-85%
    whyLabel.classList.toggle('is-visible', p > 0.02 && p < 0.85);

    // Headline: visible 0-55%
    whyHeadline.classList.toggle('is-visible', p > 0.02 && p < 0.55);

    // Subheadline: visible 55-85%
    whySubheadline.classList.toggle('is-visible', p > 0.55 && p < 0.85);

    // Signals: visible 60-85%
    whySignals.classList.toggle('is-visible', p > 0.60 && p < 0.85);

    // Features: visible 80%+
    whyFeatures.classList.toggle('is-visible', p > 0.80);
  }

  // --- Animation loop ---
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    const p = scrollProgress;

    updateOverlays(p);

    // Dissolve phase runs from 20% to 70% scroll
    const dissolveProgress = Math.max(0, Math.min(1, (p - 0.2) / 0.5));

    for (const frag of fragments) {
      const { mesh, basePos, baseRot, phase, dissolveStart } = frag;

      // Idle drift (sine wave, unique per fragment)
      const drift = prefersReducedMotion ? 0 : 1;
      mesh.position.x = basePos.x + Math.sin(t * 0.3 + phase) * 0.03 * drift;
      mesh.position.y = basePos.y + Math.cos(t * 0.25 + phase * 1.3) * 0.04 * drift;
      mesh.position.z = basePos.z + Math.sin(t * 0.2 + phase * 0.7) * 0.02 * drift;

      // Dissolve: each fragment fades based on its dissolveStart
      const fragDissolve = Math.max(0, Math.min(1,
        (dissolveProgress - dissolveStart) / 0.35
      ));

      mesh.material.opacity = 1 - fragDissolve;

      // As it dissolves: scale down slightly, drift upward
      const scale = 1 - fragDissolve * 0.15;
      mesh.scale.set(scale, scale, 1);
      mesh.position.y += fragDissolve * 0.3;
    }

    whyRenderer.render(whyScene, whyCam);
  }

  // Only start when section is near viewport
  const whyObserver = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting) {
      animate();
      whyObserver.disconnect();
    }
  }, { rootMargin: '200px' });

  whyObserver.observe(whySection);

  // --- Resize ---
  window.addEventListener('resize', () => {
    whyRenderer.setSize(whySticky.clientWidth, whySticky.clientHeight);
    whyCam.aspect = whySticky.clientWidth / whySticky.clientHeight;
    whyCam.updateProjectionMatrix();
  });

  // --- Reduced motion fallback ---
  if (prefersReducedMotion) {
    // Show everything static, no dissolve animation
    whyLabel.classList.add('is-visible');
    whyHeadline.classList.add('is-visible');
    whySubheadline.classList.add('is-visible');
    whySignals.classList.add('is-visible');
    whyFeatures.classList.add('is-visible');
  }
})();
```

**Step 2: Verify the Three.js import is shared**

The `THREE` object is already imported at the top of the module script. The new IIFE uses it directly — no additional imports needed.

---

### Task 4: Update responsive breakpoint for mobile

**Files:**
- Modify: `landing.html` — the responsive CSS section around line 1548-1574

**Step 1: Remove the old mobile features override**

Find the line `.features-grid { grid-template-columns: 1fr; }` and `.feature-card:nth-child(n) { grid-column: span 1; }` inside the `@media (max-width: 768px)` block and remove them. The new `.why-features` and `.why-scroll-outer` mobile rules are already included in the CSS from Task 1.

---

### Task 5: Update reduced motion media query

**Files:**
- Modify: `landing.html` — reduced motion CSS around line 1579-1591

**Step 1: Add reduced motion overrides for the new section**

Inside the `@media (prefers-reduced-motion: reduce)` block, add:

```css
.why-label, .why-headline, .why-subheadline, .why-signals, .why-features {
  opacity: 1;
  transform: none;
}
.why-scroll-outer { height: auto; }
.why-sticky { position: relative; height: auto; min-height: 100vh; }
```

---

### Task 6: Build verification and visual test

**Step 1: Open the landing page in a browser**

Use the /browse skill to open `landing.html` and scroll to the "Why Dossier" section. Verify:
- Fragment wall renders with ~18 visible UI cards
- Fragments have realistic Slack/Jira/Confluence/GitHub/Transcript styling
- Scroll control works: fragments dissolve as you scroll
- Text overlays appear/disappear at correct scroll milestones
- Signal lines and feature list appear at end
- Names are Nara Okafor, Tomás Herrera, Priya Vasquez, Jun Sato (not hero names)

**Step 2: Check for visual issues**

- Fragments should not overlap the text overlays excessively
- Text should be readable against the dark background
- No console errors

**Step 3: Commit**

```bash
git add landing.html
git commit -m "feat(landing): redesign Why Dossier section with scroll-controlled Three.js fragment wall"
```
