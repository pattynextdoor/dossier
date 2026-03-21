# Context Engine: A Local-First Developer Context Tool

## Comprehensive Product Proposal

*Prepared March 19, 2026*

---

## 1. Market Research

### 1.1 Competitive Landscape

The "developer knowledge synthesis" space is fragmented across enterprise search, AI coding assistants, and documentation tools. No one is doing exactly what we're proposing: a **personal, local-first desktop app** that takes a ticket ID and builds a full context brief from multiple work sources. Here's who's adjacent:

#### Enterprise Search / Knowledge Platforms

| Product | What It Does | Pricing | Gap vs Us |
|---------|-------------|---------|-----------|
| **Glean** | Enterprise AI search across all company apps (Slack, Confluence, Drive, etc.). Powerful but requires org-wide deployment. | ~$45-50/user/month, 100-user minimums, enterprise sales only | Requires admin buy-in, org-wide rollout, expensive. Not a personal tool. |
| **Atlassian Rovo** | AI search + agents across Atlassian suite. Can search Jira, Confluence, Slack (via connectors). | $20-24/user/month, per-user billing | Locked to Atlassian ecosystem. Requires admin to enable. Team-level, not personal. |
| **Notion AI** | AI features within Notion: Q&A across workspace, summaries, writing assistance. Enterprise Search connects external sources. | $8-10/user/month add-on, or included in Business ($20/user/month) | Only works inside Notion. Not developer-focused. Doesn't synthesize across Jira/GitHub/Slack. |
| **eesel AI** | AI chatbot trained on company knowledge. Primarily for support teams (Intercom, Zendesk). Can connect Confluence, Notion, Slack. | $239-639/month flat (interaction-based tiers) | Customer support focused, not developer context. Chatbot interface, not context briefs. |

#### Developer-Specific Tools

| Product | What It Does | Pricing | Gap vs Us |
|---------|-------------|---------|-----------|
| **Sourcegraph Cody** | AI coding assistant with deep codebase understanding. Code search across repos. Autocomplete, chat, commands. | Free tier → Pro (was $9/mo, currently transitioning) → Enterprise (custom) | Code-only. Doesn't pull from Slack, Confluence, Jira, meeting notes. Great at code context, zero for business context. |
| **Greptile** | AI code review + codebase chat via API. Understands entire repos for PR review. | $30/dev/month for code review, API pricing varies | Code-only again. No cross-source synthesis. API-first, not end-user desktop app. |
| **Swimm** | AI-powered code documentation. Auto-generates docs, keeps them synced with code changes. Application understanding platform. | Freemium, paid from ~$18/seat/month | Documentation-focused, not context gathering. Helps you write docs, not find existing scattered context. |
| **Stepsize** | AI sprint/agile reporting from Jira/Linear data. Generates sprint summaries, velocity reports. | Free tier → Team $19/user/month | Reporting tool, not context builder. Works with project management data only, not Slack/Confluence/GitHub. |

#### Adjacent / Emerging

| Product | What It Does | Gap vs Us |
|---------|-------------|-----------|
| **Granola** | AI meeting notepad. Beautiful design, local-first approach, enhances your own notes with transcript context. | Meeting-only. Doesn't connect to Jira/Slack/GitHub. Incredible design inspiration though. |
| **Raycast** | Launcher/productivity tool with AI, extensions for Jira/GitHub/Slack. Quick actions. | Extension-based, not purpose-built for context synthesis. You'd need to manually search each source. |
| **Linear** | Project management with tight GitHub integration. Good internal search. | Only its own data. Not a cross-source tool. |

### 1.2 Pricing Models in the Space

The market clusters into three pricing approaches:

1. **Enterprise sales (Glean, Rovo):** $20-50/user/month, annual contracts, 100+ user minimums, requires procurement/admin
2. **Per-seat SaaS (Swimm, Stepsize, Sourcegraph):** $9-30/user/month, team-oriented, usually requires some admin setup
3. **Individual developer tools (Raycast, Granola):** Free/$8-12/month, self-serve install, BYOK options emerging

**Our sweet spot is #3** — the individual developer tool model. No procurement. No admin. Download, connect your OAuth tokens, go.

### 1.3 The Gap: What's Missing

**Nobody is building a personal, local-first, cross-source context engine for individual developers.**

The gap breaks down into:

- **Enterprise tools require org buy-in.** Glean needs your CTO to sign a contract. Rovo needs your Atlassian admin. A junior dev who wants to understand their ticket faster can't just install these.
- **Code tools ignore business context.** Cody and Greptile are brilliant at code, but the problem isn't "what does this function do" — it's "why are we building this, what did the PM decide in that Slack thread 3 weeks ago, and what did the design review conclude."
- **No tool generates a structured context brief.** Everything is chat/search. You ask questions, you get answers. Nobody takes a ticket and proactively assembles: here's the decision trail, here's the related code, here's who to talk to, here's what's still unresolved.
- **Privacy/local-first is underserved.** Developers (especially at security-conscious companies) don't want another cloud service indexing all their Slack/Confluence/GitHub data. Local-first means your data stays on your machine.

### 1.4 TAM/SAM Estimates

- **Global software developers:** ~30 million (2026 estimate)
- **Developers using Jira/Linear + Slack + GitHub combo:** ~8-12 million (the modern product engineering stack)
- **Software development tools market:** $7.5B (2025), growing at 17% CAGR → projected $19.5B by 2032
- **Developer productivity tools segment:** ~$2-3B and growing fast

**TAM (Total Addressable Market):**
- 30M developers × $10/month × 12 = **$3.6B/year** (all developers who could theoretically use a context tool)

**SAM (Serviceable Addressable Market):**
- 10M developers in Jira/Slack/GitHub ecosystems × $10/month × 12 = **$1.2B/year**

**SOM (Serviceable Obtainable Market - realistic year 1-3):**
- Target: 5,000-50,000 individual developers
- 10,000 users × $10/month × 12 = **$1.2M ARR** (realistic 18-month target)

---

## 2. Product Vision

### 2.1 Core Loop

```
Ticket ID → Connect Sources → Gather Context → Synthesize → Context Brief
```

The magic moment: Developer gets assigned JIRA-1234. They hit a hotkey (or paste the ticket ID). 15-30 seconds later, they have a full brief:

- What this ticket is actually about (beyond the 2-sentence description)
- The decision trail: who asked for this, what alternatives were discussed, why this approach was chosen
- Related Slack threads with key quotes
- Relevant Confluence/Notion docs
- Related PRs, commits, and code changes
- Key people involved (who to ask if stuck)
- Open questions and gaps (what's NOT documented)

### 2.2 Expansion Path

```
Phase 1: Personal Tool        → Individual dev installs, connects their own accounts
Phase 2: Team Awareness       → Share context briefs with teammates, team knowledge graph
Phase 3: Proactive Context    → "You opened auth.ts — here's what you should know about the auth refactor"
Phase 4: Organizational Memory → Becomes the company's institutional knowledge layer
```

### 2.3 Key Differentiators

1. **Individual-first, no admin needed.** Download → OAuth your accounts → go. Like Raycast or Granola, not like Glean.
2. **Local-first architecture.** Data indexed on your machine. No cloud database of your company's Slack messages. Privacy by default.
3. **Structured output, not chat.** You don't ask questions — you get a brief. The tool does the searching for you.
4. **Cross-source synthesis.** The only tool that connects Jira + Slack + Confluence + GitHub + meeting transcripts into a single coherent narrative.
5. **BYOK AI.** Bring your own Claude/OpenAI key, or run local models (Ollama/llama.cpp). No lock-in, no per-query fees from us.
6. **Developer-native UX.** Command palette, hotkey-first, dark mode, keyboard-driven. Not a web dashboard.

### 2.4 BYOK AI Model

- **Default/recommended:** Claude API (best at synthesis and long-context understanding)
- **Supported:** OpenAI (GPT-4o/4.1), Anthropic (Claude), Google (Gemini)
- **Local models:** Ollama integration for privacy-maximalist users (quality trade-off acknowledged)
- **Architecture:** Model-agnostic prompt layer. Context gathering is deterministic (API calls); only synthesis uses LLM.

### 2.5 Local-First Architecture

- All source data cached in local SQLite database
- Vector embeddings stored locally (using `sqlite-vss` or `hnswlib`)
- OAuth tokens stored in system keychain (macOS Keychain, Windows Credential Manager, libsecret on Linux)
- No telemetry by default (opt-in analytics only)
- Optional: encrypted sync via user's own cloud storage for multi-device

---

## 3. Feature Set

### 3.1 MVP (v0.1 → v1.0)

**Integrations:**
- Jira Cloud (OAuth 2.0)
- Slack (OAuth 2.0, user token for search)
- Confluence Cloud (OAuth 2.0)
- GitHub (OAuth, PAT)

**Core Features:**
- Paste ticket ID → get context brief (15-30 second generation)
- Global hotkey overlay (⌘+Shift+K or similar) — command palette pops up, paste ticket
- Context brief view with sections (see 3.3 below)
- Local search across cached data
- Source linking — every piece of info links back to its source
- BYOK API key setup (Claude/OpenAI)
- Settings: manage connected accounts, choose AI model, configure hotkey

**Brief Generation Flow:**
1. Parse ticket ID → fetch ticket from Jira/Linear
2. Extract keywords, people, dates, linked issues
3. Search Slack for related threads (by ticket ID mention, keywords, participants)
4. Search Confluence for related docs (linked pages, keyword match, recently edited by same people)
5. Search GitHub for related PRs/commits (branch names matching ticket ID, linked PRs, relevant file changes)
6. Send gathered context to LLM for synthesis into structured brief
7. Display brief with source attribution

### 3.2 V2 Features

- **Meeting transcript ingestion:** Import from Granola, Otter.ai, Google Meet transcripts, Zoom. Search for ticket-relevant discussions.
- **Proactive context:** Monitor which files you open in your IDE (VS Code extension). Surface relevant context automatically ("You opened `payment-service.ts` — here's the ongoing refactor context").
- **Google Docs integration:** Search and surface relevant design docs, PRFs, specs.
- **Linear support:** Alternative to Jira for teams using Linear.
- **Team sharing:** Generate a shareable context brief (markdown export, or shared link if team opts in).
- **Knowledge graph visualization:** See how tickets, docs, people, and code relate to each other. Interactive node graph.
- **Saved briefs:** Keep historical briefs for reference. Track how context evolved over time.
- **Smart notifications:** "A Slack thread about your ticket just got active" or "The Confluence doc linked to your ticket was updated."
- **Brief templates:** Customize what sections appear and in what order. Different templates for bug investigation vs. feature work.

### 3.3 Context Brief Structure

```markdown
# Context Brief: JIRA-1234
## "Add retry logic to payment webhook handler"

### 📋 Ticket Summary
- **Status:** In Progress | **Sprint:** Sprint 24 | **Assignee:** You
- **Reporter:** Sarah Chen (PM) | **Created:** March 3, 2026
- **Epic:** Payment Reliability Improvements
- Full description + acceptance criteria (enriched from ticket + linked docs)

### 🧭 Decision Trail (Timeline)
- Mar 1: Sarah raised payment failures in #payments-team Slack → [link]
- Mar 2: Design discussion in Confluence "Payment Retry Strategy" → [link]  
- Mar 3: Ticket created, assigned to you. Sarah commented: "Let's start with exponential backoff, max 3 retries" → [link]
- Mar 5: PR #892 by Alex added webhook endpoint (related foundation work) → [link]
- Mar 7: Meeting: "Sprint planning" — discussed priority, agreed on 5-point estimate → [transcript link]

### 💻 Related Code & PRs
- PR #892: "Add webhook endpoint for payments" (merged) — sets up the handler you'll modify
- PR #847: "Payment service error handling" (merged) — existing error patterns to follow
- Files likely relevant: `src/services/payment/webhook-handler.ts`, `src/lib/retry.ts`

### 👥 Key People
- **Sarah Chen** (PM) — requested the feature, has context on requirements
- **Alex Kim** (Eng) — built the webhook endpoint, good person to review your PR
- **Jordan Lee** (Eng Lead) — approved the retry strategy in design review

### ❓ Open Questions & Gaps
- ⚠️ No decision found on: What happens after max retries exhausted? Dead letter queue? Alert?
- ⚠️ Acceptance criteria don't mention monitoring/metrics — worth clarifying
- 💡 The Confluence doc mentions "idempotency keys" but the ticket doesn't — may be out of scope?
```

---

## 4. Tech Stack Proposals

### Option A: Tauri v2 + React + TypeScript ⭐ RECOMMENDED

**Pros:**
- Patty already knows this stack from Conclave — fastest path to MVP
- Tauri v2 is production-ready (stable since late 2024, positive community reports)
- Tiny binary size (~5-10MB vs Electron's 100MB+)
- Native OS integration (system tray, global hotkeys, keychain access)
- Rust backend = secure, fast, great for local data processing
- Memory usage ~50-80MB vs Electron's 200-500MB
- Built-in auto-updater, OS dialog support, deep links

**Cons:**
- Smaller ecosystem than Electron (fewer ready-made libraries)
- Platform rendering differences (uses OS webview, not bundled Chromium) — need to test on Windows/Linux
- Rust learning curve for backend logic (though Patty can keep most logic in TypeScript)
- Debugging Rust↔JS bridge can be painful

**Feasibility:** HIGH. Tauri v2 is mature enough. The app is mostly UI + API calls + local DB, which plays to Tauri's strengths. Rust backend handles SQLite, OAuth token storage, and heavy lifting.

### Option B: Electron + React + TypeScript

**Pros:**
- Largest desktop app ecosystem. Proven at scale (VS Code, Slack, Discord, Linear)
- Consistent rendering across platforms (bundled Chromium)
- Massive library ecosystem. Every problem has an npm package.
- Easier debugging (Chrome DevTools everything)
- electron-builder for distribution is well-documented

**Cons:**
- 100-200MB app size minimum
- 200-500MB RAM baseline
- "Yet another Electron app" perception in developer community
- Security surface area (Chromium vulnerabilities)
- Slower startup time

**Feasibility:** HIGH but less exciting. Safe choice, but Tauri is the more compelling story for a developer-focused indie tool.

### Option C: Go + Charm Stack (CLI-first + Optional GUI)

**Pros:**
- Patty is learning Go — this doubles as a learning project
- CLI-first is very developer-native (pipe output, script it, use in CI)
- Charm's Bubble Tea + Lip Gloss = beautiful terminal UIs
- Single binary distribution, tiny footprint
- Could add a web UI later (Go HTTP server + React frontend)

**Cons:**
- CLI-only limits market to power users
- No global hotkey overlay (the "magic moment" is harder without a GUI)
- Charm stack is great for TUI but limited for rich content display (timelines, graphs, linked cards)
- Would need a separate GUI solution eventually — creates two codebases
- Go's ecosystem for desktop GUI is weak

**Feasibility:** MEDIUM. Great as a v0 prototype or power-user companion, but the command-palette overlay UX that makes this product special requires a desktop GUI. Could be a supplementary CLI (`ctx brief JIRA-1234`) alongside the Tauri app.

### Recommended Approach

**Tauri v2 + React + TypeScript** for the desktop app, with a supplementary **Go CLI** for terminal users. Best of both worlds.

### Backend Architecture

```
┌─────────────────────────────────┐
│         Tauri v2 App            │
│  ┌───────────────────────────┐  │
│  │   React + TypeScript UI   │  │
│  │  (command palette, briefs)│  │
│  └─────────┬─────────────────┘  │
│            │ IPC                 │
│  ┌─────────▼─────────────────┐  │
│  │     Rust Backend          │  │
│  │  ┌─────────────────────┐  │  │
│  │  │ SQLite + sqlite-vss │  │  │
│  │  │ (structured data +  │  │  │
│  │  │  vector embeddings) │  │  │
│  │  └─────────────────────┘  │  │
│  │  ┌─────────────────────┐  │  │
│  │  │  OAuth Manager      │  │  │
│  │  │  (system keychain)  │  │  │
│  │  └─────────────────────┘  │  │
│  │  ┌─────────────────────┐  │  │
│  │  │  Source Connectors  │  │  │
│  │  │  Jira│Slack│GH│Conf │  │  │
│  │  └─────────────────────┘  │  │
│  │  ┌─────────────────────┐  │  │
│  │  │  LLM Client         │  │  │
│  │  │  (Claude/OpenAI/    │  │  │
│  │  │   Ollama)           │  │  │
│  │  └─────────────────────┘  │  │
│  └───────────────────────────┘  │
└─────────────────────────────────┘
```

### Key Technical Decisions

- **SQLite + vector extensions** for local storage and semantic search. No external database.
- **OAuth 2.0** for all integrations. User authorizes via browser redirect → app captures token → stores in keychain.
- **Incremental sync:** Background sync every 15-30 min to keep local cache fresh. Delta-based (only fetch new/modified items).
- **Embedding model:** Use a small local embedding model (e.g., `all-MiniLM-L6-v2` via ONNX runtime) for vector search. No cloud dependency for embeddings.
- **LLM calls:** Only for final synthesis. Context gathering is deterministic API queries. Keeps costs predictable.

---

## 5. Design Direction

### 5.1 Aesthetic Inspiration

| # | Product | URL | What to Take |
|---|---------|-----|-------------|
| 1 | **Granola** | <https://granola.ai> | Local-first meeting notes. Beautiful card-based UI, warm color palette, source attribution with grey tint + links. The gold standard for "premium indie tool." |
| 2 | **Raycast** | <https://raycast.com> | Command-palette-first UX. Global hotkey → instant action. Dark mode, keyboard-driven, smooth animations. The interaction model to emulate. |
| 3 | **Linear** | <https://linear.app> | Clean, fast, opinionated. Dark UI with subtle gradients. Shows how to make a "tool for developers" feel premium, not enterprise. Keyboard shortcuts everywhere. |
| 4 | **Arc Browser** | <https://arc.net> | Bold design choices. Sidebar-first, space organization. Shows that developer tools can be beautiful without sacrificing function. |
| 5 | **Warp Terminal** | <https://warp.dev> | Terminal reimagined. Block-based output, modern typography, AI integration feels native not bolted-on. Command blocks as a UI concept. |
| 6 | **Caret** | <https://caret.so> | Markdown editor with personality. Has a mascot character. Shows indie charm + quality. Clean, focused interface. |
| 7 | **Ami** | <https://ami.dev> | AI coding tool with character. Mascot-driven branding. Proves a dev tool can have personality. |
| 8 | **Obsidian** | <https://obsidian.md> | Local-first knowledge. Graph visualization. Dark mode done right. Plugin ecosystem. How to build for power users. |
| 9 | **Vercel Dashboard** | <https://vercel.com/dashboard> | Minimal, black & white, functional beauty. Typography-driven design. Developer-trusted aesthetic. |
| 10 | **Loom** | <https://loom.com> | Overlay/widget UX. Shows how to be present without being intrusive. The overlay interaction model. |

### 5.2 Design Principles

1. **Command-palette-first:** The primary interaction is ⌘K → type ticket ID → get brief. Everything else is secondary.
2. **Timeline/card-based brief view:** The context brief displays as a vertical timeline with expandable cards. Each card = one source/event. Color-coded by source (blue=Jira, purple=Slack, green=GitHub, orange=Confluence).
3. **Dark mode default, light mode available:** Developer tools should default dark.
4. **Typography-driven:** Let the content breathe. Good font choices (Inter, JetBrains Mono for code). No visual clutter.
5. **Source attribution everywhere:** Every piece of info shows where it came from, with a click to open the source. Like Granola's grey tint approach.
6. **Keyboard-driven with mouse fallback:** Everything has a shortcut. Tab through sections, Enter to expand, Esc to close.

### 5.3 Mascot / Brand Character

Mascot potential is HIGH for this product. A mascot creates emotional connection, helps with marketing, and differentiates from enterprise tools.

**Concepts:**
- 🦉 **Owl** — wisdom, sees in the dark (finds hidden context), nocturnal (developers)
- 🔍 **Detective character** — magnifying glass, trench coat, "investigating your ticket"
- 📋 **Clipboard character** — a sentient briefing document (playful, meta)
- 🧭 **Compass creature** — navigating you through scattered knowledge

Recommend: Something small, geometric, slightly abstract (like Linear's mark or Caret's character). Not too cute, not too corporate. Could be a simple geometric owl or compass icon that has subtle personality.

---

## 6. Naming Candidates

### Top Tier (Strong Metaphor + Domain Potential)

| Name | Domain | Metaphor | Notes |
|------|--------|----------|-------|
| **Briefer** | briefer.dev | Briefing/debriefing | "Get briefed on your ticket." Clean, descriptive, memorable. |
| **Recon** | recon.dev | Reconnaissance | Military/intel vibe. "Run recon on JIRA-1234." Strong verb energy. |
| **Dossier** | dossier.dev | Intelligence dossier | "Your ticket dossier is ready." Premium feel. |
| **Primer** | primer.dev / getprimer.dev | Primer/briefing | "Get primed on your ticket." Educational connotation. |
| **Scour** | scour.dev | Searching thoroughly | "Scour your sources for context." Active verb. |
| **Folio** | folio.dev | Portfolio/dossier | Short, clean, design-forward. |
| **Gist** | getgist.dev | The gist/summary | "Get the gist of JIRA-1234." Natural language. (gist.dev likely taken by GitHub) |

### Strong Contenders

| Name | Domain | Notes |
|------|--------|-------|
| **Aperture** | aperture.dev | Camera lens metaphor — focusing on what matters |
| **Precis** | precis.dev | A summary/abstract. Sophisticated. |
| **Runbook** | runbook.dev | Developer-familiar term. Slightly different meaning though. |
| **Synopsis** | synopsis.dev | Summary. Clean but maybe generic. |
| **Beacon** | beacon.dev | Guiding light through the noise |
| **Nexus** | nexus.dev | Connection point between sources |
| **Thread** | thread.so | Following the thread of context. (likely taken) |
| **Mosaic** | mosaic.dev | Assembling pieces into a picture |

### Wild Cards

| Name | Domain | Notes |
|------|--------|-------|
| **ctx** | ctx.dev | Developer shorthand for "context." Ultra-minimal. |
| **Debrief** | debrief.dev | "Debrief me on this ticket." Strong verb. |
| **Stitch** | stitch.dev | Stitching context together from multiple sources |
| **Gather** | gather.dev | Gathering context. Simple, clear. |
| **Sitrep** | sitrep.dev | Situation report. Military metaphor, fun to say. |

### Recommendation

**Top 3:** `Recon`, `Briefer`, `Dossier`

- **Recon** is punchy, developer-friendly, works as a verb ("run recon"), and the `.dev` is likely available. It has the right energy — fast, tactical, no-nonsense.
- **Briefer** is the most descriptive and natural. "Get briefed." Easy to understand at first glance.
- **Dossier** is the most premium-feeling. Evokes thoroughness, intelligence, completeness.

---

## 7. Go-to-Market Strategy

### 7.1 Distribution Model

**Individual-first, bottom-up adoption.**

The entire GTM hinges on one principle: **a single developer can install this in 5 minutes and get value immediately, without asking anyone's permission.**

- Direct download from website (macOS .dmg, Windows .exe, Linux .AppImage)
- Homebrew (`brew install --cask recon`)
- No sign-up required for BYOK users (just paste your API key)
- Optional account for pro features (brief history sync, etc.)

### 7.2 Pricing Model

| Tier | Price | What You Get |
|------|-------|-------------|
| **Free** | $0 | Connect 2 sources, 10 briefs/month, BYOK AI only |
| **Pro** | $10/month or $96/year | Unlimited sources, unlimited briefs, BYOK AI, brief history, proactive context, priority support |
| **Team** (V2) | $8/user/month | Everything in Pro + shared briefs, team knowledge graph, admin dashboard |

**BYOK-only pricing option:** Let users who bring their own API key use Pro features for $5/month (we're not paying for AI compute, so pass savings to user). This is a strong differentiator vs tools that charge $20+/month and use their own AI backend.

### 7.3 Launch Strategy

**Phase 1: Private Beta (Month 1-2)**
- 50-100 developers from personal network + dev Twitter/Bluesky
- Focus on Jira + Slack users (biggest pain point)
- Collect feedback, iterate on brief quality
- Build 5-10 case study testimonials

**Phase 2: Public Launch (Month 3)**
- **Product Hunt launch** — "Get briefed on any Jira ticket in 30 seconds"
- **Hacker News** — "Show HN: I built a local-first context engine for developers"
- **Reddit:** r/programming, r/ExperiencedDevs, r/webdev, r/devops
- **Dev Twitter/Bluesky** — demo video showing the magic moment
- **Dev YouTube** — Theo, Fireship, or similar creator review

**Phase 3: Content Flywheel (Month 3+)**
- Blog posts: "I spent 30 minutes gathering context for every ticket. Here's how I got it to 30 seconds."
- "The hidden cost of context switching" (thought leadership)
- "Why enterprise knowledge tools fail individual developers" (contrarian take)
- Video demos: screen recordings of the brief generation (satisfying, shareable)
- Open source the connector framework (Jira/Slack/GitHub adapters) — community builds more connectors

### 7.4 Content Marketing Angles

1. **The problem story:** "Every developer wastes 30-60 minutes per ticket just understanding what to build. That's 5-10 hours per week. That's $25K-50K/year per developer in lost productivity." (Use real numbers, cite studies)
2. **The privacy angle:** "Your Slack messages and Confluence docs don't belong in another company's cloud. That's why we built local-first."
3. **The individual empowerment angle:** "You shouldn't need your CTO to approve a tool that makes you better at your job."
4. **The BYOK angle:** "We don't mark up AI costs 10x. Bring your own key, pay what Claude/OpenAI charges."
5. **The demo is the marketing:** Record a 60-second video of going from "assigned ticket" to "full context brief." This is inherently shareable.

### 7.5 Key Metrics to Track

- **Time to first brief:** How fast from install → first useful brief generated
- **Brief quality score:** User ratings on brief usefulness (thumbs up/down per section)
- **Daily active users / briefs generated per day**
- **Source connection count:** Average sources connected per user
- **Conversion:** Free → Pro, trial → paid
- **NPS / word of mouth:** Track referral source

---

## 8. Summary & Recommendation

### Why This Should Exist

The developer knowledge synthesis space is dominated by enterprise tools ($20-50/user/month, admin buy-in required) and code-only tools (Cody, Greptile). There is a clear gap for a **personal, local-first, cross-source context engine** that an individual developer can install and use immediately.

The problem is real and universal — every developer who's groaned at a 2-sentence Jira ticket knows this pain. The solution is technically feasible with today's APIs and AI models.

### Why Now

- LLM quality is good enough for reliable synthesis (Claude 3.5/4 class models)
- OAuth APIs for Jira/Slack/GitHub/Confluence are mature and well-documented
- Tauri v2 makes native desktop apps accessible to web developers
- BYOK AI pricing makes the unit economics work at $10/month
- Developer willingness to pay for productivity tools is at an all-time high (Raycast, Warp, Linear all proved this)
- No one is doing this specific thing yet

### Recommended Next Steps

1. **Validate the problem:** Post the problem statement on Twitter/HN, gauge interest
2. **Build MVP in 4-6 weeks:** Tauri v2 + React, Jira + Slack only, hardcoded brief template
3. **Private beta with 20 developers:** Friends, colleagues, Twitter followers
4. **Iterate on brief quality:** This is the make-or-break — the brief has to be genuinely useful
5. **Add Confluence + GitHub:** Round out the MVP integrations
6. **Launch publicly:** Product Hunt + Hacker News + Reddit

**Total estimated time to public launch: 3-4 months of focused effort.**

---

*This proposal is a living document. Update as research continues and decisions are made.*
