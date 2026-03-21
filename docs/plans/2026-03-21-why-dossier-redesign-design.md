# Why Dossier Section Redesign — Design

## Concept

Replace the current bento-grid feature cards with a scroll-controlled Three.js scene that makes the **weight of the problem** tangible, then dissolves it down to signal.

Distinction from hero: The hero shows *what* Dossier does (input/output). This section shows *why that matters* — the sheer volume of context work that disappears.

## Visual Design

### The Wall of Fragments

~18 Three.js planes arranged as a dense, slightly overlapping wall (~4x5 loose grid). Each plane is textured via HTML-to-canvas with realistic UI snippets:

- Slack messages (avatar, username, timestamp, 2-3 lines)
- Jira ticket sidebar (status, assignee, sprint fields)
- Confluence page header + paragraph
- GitHub PR diff (green/red lines)
- Meeting transcript blocks (speaker names + timestamps)
- Duplicates of noisier types to fill the wall

Layout: slight random rotation (2-5 deg), depth offset (z spread ~1.5 units). Subtle idle drift per fragment (sine-wave, different phases) — alive but not chaotic.

### Scroll Behavior (sticky container, ~300vh scroll distance)

| Scroll % | Visual | Copy |
|-----------|--------|------|
| 0-20% | Wall fully visible, gentle idle drift | Headline fades in: *"Context shouldn't take this long."* |
| 20-60% | Fragments dissolve in staggered groups — opacity drops, slight scale-down, gentle upward drift. Noisiest go first (duplicate Slack msgs, long transcripts) | |
| 60-85% | Most fragments gone. ~5 clean HTML text lines remain — one extracted signal per source | Subheadline: *"One ticket. Every signal. Nothing missing."* |
| 85-100% | Text lines settle | Six feature statements fade in as a clean list (no cards, no icons) |

### Lighting & Mood

- Dark, consistent with #020617 base
- Fragments have faint edge glow (accent color #5bb89a, very subtle)
- No bloom — grounded feel
- Film grain overlay from page carries through

## Content

Same scenario as hero (DASH-4812, Redis-to-Postgres migration) but with different character names (generated, not from hero). This keeps the page telling one coherent story while avoiding obvious repetition.

### Fragment Content Examples

**Slack messages:**
- "honestly I thought we settled this in the retro — Postgres was the call"
- "wait, are we still doing Redis? the doc says Redis"
- "@channel quick sync on the caching layer — who's owning this?"

**Jira sidebar:**
- Status: In Review, Assignee, Sprint 14, Story Points, Labels

**Confluence:**
- Page title "DASH-4812: Caching Architecture" with a paragraph about the Redis approach

**GitHub PR:**
- PR #482: "Replace Redis session store with Postgres" — diff snippets

**Meeting transcript:**
- Speaker timestamps with discussion about the migration decision

### Extracted Signal Lines (post-dissolve)

These are HTML overlays, not 3D:
- **Jira** — "DASH-4812: In Review, Sprint 14"
- **Slack** — "Team aligned on Postgres (Mar 14)"
- **Confluence** — "Spec outdated — still describes Redis approach"
- **GitHub** — "PR #482 implements Postgres migration"
- **Transcript** — "Decision confirmed in Wed standup"

## Copy

- Section label: "Why Dossier"
- Headline: "Context shouldn't take this long."
- Subheadline: "One ticket. Every signal. Nothing missing."
- Features (minimal list format):
  1. Local-first — data never leaves your machine
  2. Cross-source synthesis — not summaries, reconciliation
  3. Contradictions flagged — stale docs surfaced automatically
  4. Structured briefs — decisions, people, risks, all attributed
  5. BYOK AI — your key, your model, no lock-in
  6. No admin required — download, connect, go

## Technical Approach

- Three.js scene with CanvasTexture for fragment rendering
- CSS `position: sticky` container with IntersectionObserver + scroll progress
- Scroll progress drives fragment opacity, scale, and position via lerp
- HTML overlay for extracted signal lines and copy (not rendered in Three.js)
- Reuses existing Three.js importmap already on the page
- Respects `prefers-reduced-motion` — falls back to static before/after with crossfade

## Features Kept

All six features remain but presented as a clean typographic list instead of bento cards. They appear at the end of the scroll sequence as the payoff after the visual argument.
