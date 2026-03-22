# Dossier — Design System

> Intelligence for every ticket.

---

## Foundation

### Color Tokens

| Token | Hex | Usage |
|---|---|---|
| `--bg` | `#020617` | App background |
| `--surface-hover` | `#111111` | Hover state for interactive rows |
| `--card-bg` | `#0a0c14` | Cards, inputs, elevated surfaces |
| `--primary` | `#EDEDED` | Headings, strong text, interactive labels |
| `--body` | `#B4B4BD` | Body copy, descriptions, timeline text |
| `--secondary` | `#888888` | Supporting text, meta labels, source hints |
| `--tertiary` | `#555555` | Disabled, tertiary info, section labels |
| `--border` | `#1A1A1A` | Dividers, card borders, input borders |

### Source Brand Colors (used sparingly — icons/badges only)

| Token | Hex | Source |
|---|---|---|
| `--jira` | `#4c9aff` | Jira |
| `--slack` | `#E01E5A` | Slack |
| `--confluence` | `#1868DB` | Confluence |
| `--github` | `#EDEDED` | GitHub |
| `--granola` | `#F59E0B` | Granola / Meeting transcripts |

### Semantic Colors

| Token | Hex | Usage |
|---|---|---|
| `--warning` | `#FBBF24` | Open questions, unresolved items |
| `--insight` | `#A78BFA` | AI-surfaced insights, inferences |
| `--success` | `#22c55e` | Connected, merged, active status |

---

## Typography

### Font Stack

```css
--font-sans: 'Geist Sans', 'geist-sans', -apple-system, system-ui, sans-serif;
--font-mono: 'Geist Mono', 'geist-mono', ui-monospace, monospace;
```

**Loaded via `@font-face` in `src/index.css`** using variable font files from `public/fonts/` (sourced from the `geist` npm package).

### Type Scale

| Element | Font | Size | Weight | Color | Extra |
|---|---|---|---|---|---|
| Brief title | Sans | 28px | 600 | `--primary` | letter-spacing: -0.04em |
| Section label | Sans | 13px | 600 | `--tertiary` | uppercase, letter-spacing: 0.1em |
| Body / Summary | Sans | 14px | 400 | `--body` | line-height: 1.75 |
| Timeline text | Sans | 13px | 400 | `--body` | line-height: 1.55 |
| Timeline date | Mono | 11px | 400 | `--tertiary` | — |
| Ticket badge | Mono | 13px | 500 | `--jira` | — |
| Meta chip label | Sans | 12px | 400 | `--secondary` | — |
| Meta tag | Sans | 10px | 600 | `--jira` | uppercase, 0.05em spacing |
| File chip | Mono | 11px | 400 | `--secondary` | — |
| Code row name | Sans | 14px | 500 | `--primary` | — |
| Code row detail | Sans | 13px | 400 | `--secondary` | — |
| Person name | Sans | 14px | 500 | `--primary` | — |
| Person role | Sans | 13px | 400 | `--secondary` | — |
| Person context | Sans | 12px | 400 | `--tertiary` | — |
| Action bar button | Sans | 12px | 500 | `--secondary` | — |
| Keyboard shortcut | Mono | 9-10px | 400 | `--tertiary` | — |
| Generation bar | Mono | 11px | 400 | `--tertiary` | — |

### Text Rendering

```css
-webkit-font-smoothing: antialiased;
-moz-osx-font-smoothing: grayscale;
```

---

## Layout

### Brief Container

```css
max-width: 640px;
margin: 0 auto;
padding: 64px 24px 140px;
```

The 640px column is inherited from patricktumbucon.com. All brief content flows within this column. The bottom padding accounts for the fixed action bar.

### Dividers

```css
width: 100%;
height: 1px;
background: var(--border);
margin: 28px 0;
```

### Spacing Pattern

- Between sections: 28px (via divider)
- Section label to content: 16px
- Between timeline items: 24px padding-bottom
- Between list rows: 0 (rows define their own padding)
- Card internal padding: 8-12px

---

## Components

### Section Label

```css
font-size: 13px;
font-weight: 600;
text-transform: uppercase;
letter-spacing: 0.1em;
color: var(--tertiary);
margin-bottom: 16px;
```

Optional count suffix:
```css
.section-label-count {
    font-weight: 400;
    font-size: 11px;
    letter-spacing: 0;
    text-transform: none;
    margin-left: 8px;
    font-family: var(--font-mono);
}
```

### Timeline

Vertical 1px line on left. Each item has:
- Source icon (15×15, colored by source type, positioned absolute left)
- Date in mono (11px, --tertiary)
- Text body (13px, --body, strong elements in --primary)
- Optional quote card (left border, --card-bg background, italic)
- Source attribution link (11px, --tertiary, hover → --secondary)

```css
.timeline::before {
    content: '';
    position: absolute;
    left: 7px;
    top: 8px;
    bottom: 8px;
    width: 1px;
    background: var(--border);
}

.tl-item {
    position: relative;
    padding-left: 32px;
    padding-bottom: 24px;
}
```

### Interactive Row (code rows, person rows)

Follows patricktumbucon.com's row pattern: icon + name + detail + right-aligned meta.

```css
display: flex;
align-items: start;
gap: 10px;
padding: 10px 8px;
margin: 0 -8px;
border-radius: 6px;
cursor: pointer;
transition: background 0.1s;

&:hover { background: var(--surface-hover); }
```

### File Chips

```css
font-family: var(--font-mono);
font-size: 11px;
color: var(--secondary);
padding: 3px 8px;
background: var(--card-bg);
border: 1px solid var(--border);
border-radius: 4px;
```

### Person Avatar

```css
width: 28px;
height: 28px;
border-radius: 50%;
display: flex;
align-items: center;
justify-content: center;
font-size: 11px;
font-weight: 600;
background: #111318;
color: var(--secondary);
```

### Open Question Cards

Two variants:

**Warning** (unresolved items):
```css
background: rgba(251, 191, 36, 0.03);
border: 1px solid rgba(251, 191, 36, 0.08);
```

**Insight** (AI-surfaced):
```css
background: rgba(167, 139, 250, 0.03);
border: 1px solid rgba(167, 139, 250, 0.08);
```

### Action Bar

Fixed bottom center. Dark pills separated by 1px gap.

```css
position: fixed;
bottom: 20px;
left: 50%;
transform: translateX(-50%);
display: flex;
gap: 1px;
background: var(--border);
border-radius: 8px;
overflow: hidden;
box-shadow: 0 8px 32px rgba(0,0,0,0.5);
```

Primary action: `background: var(--primary); color: var(--bg);`
Secondary actions: `background: #0c0e18; color: var(--secondary);`

### Command Palette

Triggered by ⌘K. Centered at 22vh from top, 520px wide.

```css
background: #0c0e18;
border: 1px solid var(--border);
border-radius: 10px;
box-shadow: 0 24px 64px rgba(0,0,0,0.5);
```

Input: no border, no background, 15px font, --primary color.
Footer: 1px top border, hint text in mono 11px.

### Keyboard Shortcut Badge

```css
display: inline-flex;
align-items: center;
padding: 1px 5px;
background: #111318;
border: 1px solid var(--border);
border-radius: 3px;
font-size: 10px;
color: var(--tertiary);
font-family: var(--font-mono);
```

---

## Effects

### Film Grain

SVG noise filter overlay, fixed position, covers viewport.

```css
body::before {
    content: "";
    position: fixed;
    inset: 0;
    background-image: url("data:image/svg+xml,..."); /* fractalNoise filter */
    opacity: 0.012;
    pointer-events: none;
    z-index: 9999;
}
```

### Redacted Content (onboarding)

Content blur applied to children, not the container (so overlay prompts remain clickable):

```css
.redacted > *:not(.reveal-prompt) {
    filter: blur(6px);
    transition: filter 0.5s ease-out;
}

.redacted.revealed > *:not(.reveal-prompt) {
    filter: blur(0);
}
```

### Status Pulse

```css
@keyframes pulse {
    0%, 100% { opacity: 0.3; }
    50% { opacity: 1; }
}
```

Used on the green dot in the generation bar.

### Selection

```css
::selection { background: rgba(237, 237, 237, 0.12); }
```

### Scrollbar

```css
::-webkit-scrollbar { width: 8px; }
::-webkit-scrollbar-track { background: var(--bg); }
::-webkit-scrollbar-thumb { background: var(--border); border-radius: 9999px; }
::-webkit-scrollbar-thumb:hover { background: var(--tertiary); }
```

---

## Interaction Patterns

### Hover States
- Rows: `background: var(--surface-hover)` on hover
- Text links: color transition from `--tertiary` to `--secondary`
- Buttons: background shift, 0.1s ease
- File chips: border-color shift to `--tertiary`

### Transitions
- Background/color changes: `0.1s ease`
- Border changes: `0.2s ease`
- Blur reveals: `0.5s ease-out`
- Overlay fades: `0.12s ease`

### Keyboard Shortcuts (implemented)
- `⌘K` — Command palette (new brief / ticket search)
- `⌘C` — Copy markdown
- `⌘Shift+C` — Copy for agent (agent-optimized format)
- `⌘Shift+A` — Analytics page
- `⌘,` — Sources (settings)
- `Esc` — Close palette

### Keyboard Shortcuts (planned, not yet wired)
- `⌘/` — Toggle sidebar (sidebar not yet built)
- `⌘R` — Regenerate brief
- `⌘S` — Save brief

---

## Voice & Microcopy

### Register
Intelligence-adjacent. Understated, not cosplay. The product handles sensitive information and the language should reflect that without being theatrical.

### Patterns

| Instead of | Use |
|---|---|
| Connect your account | Establish secure channel |
| Data missing | Intelligence unavailable |
| Connected successfully | Secure channel established |
| Loading... | Compiling brief... |
| Error | Intelligence interrupted |
| No results | No intelligence gathered |
| Settings | Sources |
| Dashboard | — (no dashboard; the brief is the product) |

### Tone
- Professional, not playful
- Sparse, not verbose
- Confident, not hedging
- Technical where appropriate (developers are the audience)

---

## Brand

### Name
**Dossier** — a file of documents about a particular person, event, or subject.

### Tagline
Intelligence for every ticket.

### Logo
Shield with laurel branches. Monochrome. SVG at `assets/dossier-placeholder-logo.svg`.
Used at `fill="#EDEDED"` on dark backgrounds.

### Accent Color
TBD — exploring muted amber/copper for intelligence warmth. Currently the design is monochrome with source brand colors as the only color.

---

## Component Framework: shadcn/ui

Dossier uses [shadcn/ui](https://ui.shadcn.com) as its component foundation — copy-paste components built on Radix UI primitives + Tailwind CSS.

### Theme Config (globals.css)

```css
@layer base {
  :root {
    --background: 222 80% 4%;        /* #020617 */
    --foreground: 0 0% 93%;          /* #EDEDED */
    --card: 225 33% 4%;              /* #0a0c14 */
    --card-foreground: 0 0% 93%;     /* #EDEDED */
    --popover: 228 25% 5%;           /* #0c0e18 */
    --popover-foreground: 0 0% 93%;  /* #EDEDED */
    --primary: 0 0% 93%;             /* #EDEDED */
    --primary-foreground: 222 80% 4%; /* #020617 */
    --secondary: 0 0% 7%;            /* #111111 */
    --secondary-foreground: 0 0% 53%; /* #888888 */
    --muted: 0 0% 7%;                /* #111111 */
    --muted-foreground: 0 0% 53%;    /* #888888 */
    --accent: 0 0% 7%;               /* #111111 */
    --accent-foreground: 0 0% 93%;   /* #EDEDED */
    --destructive: 0 84% 60%;
    --destructive-foreground: 0 0% 93%;
    --border: 0 0% 10%;              /* #1A1A1A */
    --input: 0 0% 10%;               /* #1A1A1A */
    --ring: 0 0% 20%;                /* subtle focus ring */
    --radius: 0.5rem;
  }
}
```

### shadcn Components Used

| shadcn Component | Dossier Usage |
|---|---|
| `Command` | ⌘K ticket search / command palette |
| `Dialog` | Source connection OAuth flows |
| `Input` | Ticket entry field |
| `Button` | Action bar, CTAs |
| `Badge` | Status tags, source indicators |
| `Tooltip` | Keyboard shortcut hints |
| `Separator` | Section dividers |
| `ScrollArea` | Sidebar, long briefs |
| `Popover` | Source attribution details |
| `Skeleton` | Loading states for brief sections |

### Custom Components (not in shadcn)

These are Dossier-specific and built from scratch:
- **Timeline** — vertical decision trail with source-colored icons
- **Interactive Row** — code rows, person rows (the patricktumbucon.com row pattern)
- **Open Question Card** — warning/insight variants with tinted borders
- **Action Bar** — fixed bottom pill group
- **Redacted Section** — blur overlay with reveal prompt
- **File Chip** — monospace bordered tag
- **Person Avatar** — circle with initials
- **Generation Bar** — top status with pulse dot

---

## shadcn/ui Component Plan

### MVP (install on scaffold)

```bash
npx shadcn@latest add command dialog input button button-group badge separator tooltip scroll-area skeleton kbd avatar tabs
```

| Component | Dossier Usage |
|---|---|
| `command` | ⌘K ticket search / command palette |
| `dialog` | OAuth source connection modals |
| `input` | Ticket entry field |
| `button` | Action bar, CTAs |
| `button-group` | Action bar pill group |
| `badge` | Status tags, source indicators |
| `separator` | Section dividers |
| `tooltip` | Keyboard shortcut hints on hover |
| `scroll-area` | Sidebar, long briefs |
| `skeleton` | Loading states while brief compiles |
| `kbd` | Keyboard shortcut badges |
| `avatar` | Key People section |
| `tabs` | Brief view / raw data / agent format toggle |

### Later (add when needed)

| Component | Usage |
|---|---|
| `sheet` | Sidebar slide-out panel |
| `popover` | Source attribution details |
| `dropdown-menu` | Brief actions, export options |
| `collapsible` | Collapsed timeline sections |
| `sonner` | Toast notifications ("Secure channel established") |
| `progress` | Brief generation progress |
| `spinner` | Loading indicator |
| `resizable` | Split-pane view |
| `hover-card` | Person/PR details on hover |
| `empty` | Empty state when no briefs |

### MCP Server Config

Add to `.mcp.json` in the Dossier repo:

```json
{
  "mcpServers": {
    "shadcn": {
      "command": "npx",
      "args": ["shadcn@latest", "mcp"]
    }
  }
}
```

---

## Source Files

| File | Description |
|---|---|
| `prototypes/context-brief-v2.html` | Reference brief design (the gold standard) |
| `prototypes/onboarding-final.html` | Combined onboarding flow |
| `prototypes/onboarding-a-minimal.html` | Design A: single-page minimal |
| `prototypes/onboarding-b-conversational.html` | Design B: value-first conversational |
| `prototypes/onboarding-c-classified.html` | Design C: classified dossier |
| `assets/dossier-placeholder-logo.svg` | Placeholder logo (shield + laurels) |
