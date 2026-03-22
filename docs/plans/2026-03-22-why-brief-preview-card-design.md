# Why Dossier — Brief Preview Card Design

## Concept

Add a brief preview card to the right side of the "Why Dossier" scroll section. During the noise phase (stats stacking up), three floating source fragments drift on the right. When "1 brief" resolves on the left, the fragments collapse and a structured brief card fades in — chaos to clarity mirrored on both sides.

## Layout

`.why-inner` becomes a two-column layout:

- **Left column (55%)** — existing content unchanged (label, noise lines, divider, resolution, features)
- **Right column (45%)** — `position: relative`, vertically centered. Fragments and brief card overlap via `position: absolute`

Mobile (`max-width: 768px`): right column hidden entirely (`display: none`). Progressive enhancement only.

Tablet (769–1024px): right column shrinks, fragments `scale(0.85)`, brief card max-width 280px, rotations reduced to +/-1deg.

## Fragment Phase (scroll 0.05–0.55)

Three small, slightly rotated card snippets float in the right column. Semi-transparent (`opacity: 0.85`), `--surface` background, 1px `--border`.

### Fragment 1 — Slack message (appears at scroll 0.05, with noise line 1)
- ~200px wide, rotated -2deg
- Avatar circle, "marcus.chen", timestamp
- "honestly I thought we settled this in the retro — Postgres was the call"
- Left border accent in Slack purple-ish tone

### Fragment 2 — Jira sidebar (appears at scroll 0.25, with noise line 3)
- ~180px wide, rotated 1.5deg
- Status badge "In Review", Assignee, Sprint 14
- Field labels in tertiary color, values in primary

### Fragment 3 — GitHub PR diff (appears at scroll 0.35, with noise line 4)
- ~220px wide, rotated -1deg
- PR #482 header with green/red diff lines
- 2-3 lines of code-style content with +/- indicators

Each fragment fades in with translateY (matching noise line animation style). Subtle idle float via CSS animation — `translateY(3px)` on different durations (3s, 4s, 3.5s) so they drift gently out of sync.

Fragments staggered across lines 1, 3, 4 — gaps at lines 2 and 5 let the left side breathe without feeling mechanical.

## Brief Card (scroll 0.60+)

At scroll 0.55: fragments slide inward and fade out (`is-collapsed` class).
At scroll 0.60: brief card fades in with `translateY(20px) -> 0` (when "1 brief" appears on left).

### Card structure

```
+-------------------------------+
| * In Review    DASH-4812      |  <- header: status dot + badge, ticket ID
| Redis -> Postgres Migration   |  <- title in display font
+-------------------------------+
| Summary                       |  <- section label, mono, tertiary
| Team aligned on Postgres      |  <- 2 lines body text, truncated
| migration. Spec still...      |     with fade-out gradient at bottom
+-------------------------------+
| # Timeline         4 items    |  <- section rows: icon + label + count
| # Key People       3          |
| # Contradictions   1  !       |  <- accent-colored warning indicator
+-------------------------------+
| ! Contradiction detected      |  <- callout box, accent border-left
| Confluence spec describes     |     ties back to "1 stale spec"
| Redis -- team decided Postgres|     from the left side
+-------------------------------+
```

- Max-width ~320px
- `--surface` background, 1px `--border`
- `box-shadow: 0 8px 32px rgba(0,0,0,0.3)`
- Section dividers: 1px `--border` lines
- Summary text fades out with gradient mask (suggests more content beneath)
- Contradiction callout: left border in `--accent` color — payoff connecting to "1 stale spec (no one updated it)"

## Scroll Choreography

| Scroll | Left side (existing)          | Right side (new)                        |
|--------|-------------------------------|-----------------------------------------|
| 0.05   | "6 Slack threads"             | Fragment 1 (Slack) fades in             |
| 0.15   | "3 Confluence pages"          | —                                       |
| 0.25   | "2 open PRs"                  | Fragment 2 (Jira) fades in              |
| 0.35   | "47 Jira comments"            | Fragment 3 (GitHub PR) fades in         |
| 0.45   | "1 stale spec"                | —                                       |
| 0.55   | Divider appears               | Fragments slide inward + fade out       |
| 0.60   | "1 brief." appears            | Brief card fades in                     |
| 0.72   | Feature list appears          | Contradiction callout highlights (pulse) |

At 0.72: contradiction callout gets a one-time subtle brightness pulse (border brightens then settles). Draws eye to connection between "Contradictions flagged" feature and the live example in the card.

All transitions are CSS class toggles — JS scroll handler adds `is-visible` and `is-collapsed` classes, same pattern as existing noise lines.

## Visual Treatment

- Brief card: `--surface` background, 1px `--border`, subtle box-shadow. Looks like a real UI element from the app.
- Fragments: slightly rotated, semi-transparent, idle float. Signals "loose, unorganized" in contrast to the clean grounded card.
- Consistent with existing landing page animation vocabulary (slide + fade via translateY + opacity).

## Reduced Motion

- All elements visible immediately, no transitions
- Fragments positioned without rotation, static (no idle float)
- No collapse animation — fragments at reduced opacity, card at full opacity
- Follows existing pattern: reduced-motion block forces `opacity: 1; transform: none`

## Content (DASH-4812 scenario)

Uses same ticket scenario as hero section for narrative continuity — visitor sees ticket entered, then sees the brief that comes out.

### Summary text
"Team aligned on Postgres migration. Spec still references Redis approach..."

### Contradiction callout
"Confluence spec describes Redis — team decided Postgres" — directly echoes "1 stale spec (no one updated it)" from the left side.
