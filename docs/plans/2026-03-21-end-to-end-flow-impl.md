# End-to-End Flow Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Wire Dossier end-to-end: settings page credential input, loading experience with dossier assembly aesthetic, rendered brief display with copy actions.

**Architecture:** Settings page saves API tokens via IPC to SQLite. A `useBrief()` hook orchestrates connector fetching + pipeline execution. BriefView switches between loading animation, rendered brief, and error states. All state management via React hooks — no external library.

**Tech Stack:** React, TypeScript, react-markdown, remark-gfm, Tauri IPC, existing pipeline + connectors

---

### Task 1: Install new dependencies

**Files:**
- Modify: `package.json`

**Step 1: Install react-markdown and remark-gfm**

Run: `npm install react-markdown remark-gfm`

**Step 2: Verify build**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "➕ chore: add react-markdown and remark-gfm for brief rendering"
```

---

### Task 2: Settings page with expandable source cards

**Files:**
- Modify: `src/components/SettingsPage.tsx`

This is a full rewrite of the SettingsPage. The existing file has placeholder cards — replace with expandable config forms for Jira and GitHub. Other sources show "Coming soon."

**Step 1: Rewrite SettingsPage**

Replace `src/components/SettingsPage.tsx` with:

```tsx
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, Loader2, ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { getSetting, setSetting } from "@/lib/ipc";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type CardStatus = "disconnected" | "connected" | "checking" | "error";

interface SourceDef {
  id: string;
  name: string;
  color: string;
  configurable: boolean;
}

const SOURCES: SourceDef[] = [
  { id: "jira", name: "Jira", color: "var(--jira)", configurable: true },
  { id: "github", name: "GitHub", color: "var(--github)", configurable: true },
  { id: "linear", name: "Linear", color: "var(--linear)", configurable: false },
  { id: "slack", name: "Slack", color: "var(--slack)", configurable: false },
  { id: "confluence", name: "Confluence", color: "var(--confluence)", configurable: false },
  { id: "granola", name: "Granola", color: "var(--granola)", configurable: false },
];

// ---------------------------------------------------------------------------
// Jira config form
// ---------------------------------------------------------------------------

function JiraConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [baseUrl, setBaseUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load existing values
  useEffect(() => {
    Promise.all([
      getSetting<string>("jira_base_url"),
      getSetting<string>("jira_email"),
      getSetting<string>("jira_api_token"),
    ]).then(([url, em, tok]) => {
      if (url) setBaseUrl(url);
      if (em) setEmail(em);
      if (tok) setApiToken(tok);
    });
  }, []);

  const handleConnect = async () => {
    if (!baseUrl || !email || !apiToken) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      // Save credentials first
      await Promise.all([
        setSetting("jira_base_url", baseUrl.replace(/\/$/, "")),
        setSetting("jira_email", email),
        setSetting("jira_api_token", apiToken),
      ]);

      // Health check — try to fetch myself
      const cleanUrl = baseUrl.replace(/\/$/, "");
      const response = await fetch(`${cleanUrl}/rest/api/3/myself`, {
        headers: {
          Authorization: `Basic ${btoa(`${email}:${apiToken}`)}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Invalid email or API token"
            : `Jira returned ${response.status}`
        );
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="Base URL" placeholder="https://yourcompany.atlassian.net" value={baseUrl} onChange={setBaseUrl} />
      <ConfigInput label="Email" placeholder="you@company.com" value={email} onChange={setEmail} />
      <ConfigInput label="API Token" placeholder="Paste your Jira API token" value={apiToken} onChange={setApiToken} type="password" />
      <a
        href="https://id.atlassian.com/manage-profile/security/api-tokens"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 text-xs transition-opacity hover:opacity-80"
        style={{ color: "var(--jira)" }}
      >
        Get an API token <ExternalLink size={10} />
      </a>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!baseUrl || !email || !apiToken || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--jira)",
          color: "#020617",
        }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// GitHub config form
// ---------------------------------------------------------------------------

function GitHubConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [pat, setPat] = useState("");
  const [owner, setOwner] = useState("");
  const [repo, setRepo] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      getSetting<string>("github_pat"),
      getSetting<string>("github_owner"),
      getSetting<string>("github_repo"),
    ]).then(([p, o, r]) => {
      if (p) setPat(p);
      if (o) setOwner(o);
      if (r) setRepo(r);
    });
  }, []);

  const handleConnect = async () => {
    if (!pat || !owner || !repo) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      await Promise.all([
        setSetting("github_pat", pat),
        setSetting("github_owner", owner),
        setSetting("github_repo", repo),
      ]);

      const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: {
          Authorization: `Bearer ${pat}`,
          Accept: "application/vnd.github+json",
        },
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Invalid personal access token"
            : response.status === 404
              ? "Repository not found — check owner and repo name"
              : `GitHub returned ${response.status}`
        );
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="Personal Access Token" placeholder="ghp_..." value={pat} onChange={setPat} type="password" />
      <ConfigInput label="Owner" placeholder="org-name or username" value={owner} onChange={setOwner} />
      <ConfigInput label="Repository" placeholder="repo-name" value={repo} onChange={setRepo} />
      <a
        href="https://github.com/settings/tokens/new?scopes=repo"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 text-xs transition-opacity hover:opacity-80"
        style={{ color: "var(--github)" }}
      >
        Create a token <ExternalLink size={10} />
      </a>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!pat || !owner || !repo || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--github)",
          color: "#020617",
        }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared input component
// ---------------------------------------------------------------------------

function ConfigInput({
  label,
  placeholder,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs" style={{ color: "var(--ds-secondary)" }}>
        {label}
      </label>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md px-3 py-2 text-xs outline-none transition-colors"
        style={{
          background: "var(--surface-hover)",
          border: "1px solid var(--ds-border)",
          color: "var(--ds-primary)",
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Source card
// ---------------------------------------------------------------------------

function SourceCard({ source }: { source: SourceDef }) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<CardStatus>("disconnected");

  // Check initial connection status on mount
  useEffect(() => {
    if (!source.configurable) return;
    const checkStatus = async () => {
      if (source.id === "jira") {
        const [url, email, token] = await Promise.all([
          getSetting<string>("jira_base_url"),
          getSetting<string>("jira_email"),
          getSetting<string>("jira_api_token"),
        ]);
        if (url && email && token) setStatus("connected");
      } else if (source.id === "github") {
        const [pat, owner, repo] = await Promise.all([
          getSetting<string>("github_pat"),
          getSetting<string>("github_owner"),
          getSetting<string>("github_repo"),
        ]);
        if (pat && owner && repo) setStatus("connected");
      }
    };
    checkStatus();
  }, [source.id, source.configurable]);

  const statusDot = {
    disconnected: "var(--ds-tertiary)",
    connected: "var(--success)",
    checking: "var(--warning)",
    error: "var(--destructive)",
  }[status];

  const statusLabel = {
    disconnected: "Not connected",
    connected: "Connected",
    checking: "Checking...",
    error: "Connection error",
  }[status];

  return (
    <div
      className="flex flex-col gap-3"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
        borderRadius: "8px",
        padding: "16px",
      }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="inline-block rounded-full"
            style={{ width: "8px", height: "8px", backgroundColor: statusDot }}
          />
          <span style={{ fontSize: "14px", fontWeight: 500, color: "var(--ds-primary)" }}>
            {source.name}
          </span>
        </div>
        {source.configurable && (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="p-1 transition-opacity hover:opacity-80"
            style={{ color: "var(--ds-secondary)", background: "none", border: "none", cursor: "pointer" }}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        )}
      </div>

      <span style={{ fontSize: "12px", color: "var(--ds-tertiary)" }}>
        {source.configurable ? statusLabel : "Coming soon"}
      </span>

      {source.configurable && !expanded && (
        <button
          onClick={() => setExpanded(true)}
          className="mt-1 w-full rounded-md px-3 py-2 text-xs transition-colors hover:opacity-80"
          style={{
            background: "var(--surface-hover)",
            border: "1px solid var(--ds-border)",
            color: "var(--ds-secondary)",
            cursor: "pointer",
          }}
        >
          {status === "connected" ? "Edit credentials" : "Configure"}
        </button>
      )}

      {!source.configurable && (
        <button
          disabled
          className="mt-1 w-full rounded-md px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            background: "var(--surface-hover)",
            border: "1px solid var(--ds-border)",
            color: "var(--ds-secondary)",
          }}
        >
          Establish secure channel
        </button>
      )}

      {expanded && source.id === "jira" && <JiraConfigForm onStatusChange={setStatus} />}
      {expanded && source.id === "github" && <GitHubConfigForm onStatusChange={setStatus} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function SettingsPage() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto" style={{ maxWidth: "640px", padding: "64px 24px" }}>
      <button
        onClick={() => navigate("/")}
        className="flex items-center gap-1.5 mb-8 transition-opacity hover:opacity-80"
        style={{
          color: "var(--ds-secondary)",
          fontSize: "13px",
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: 0,
        }}
      >
        <ArrowLeft size={14} />
        <span>Back</span>
      </button>

      <h1 className="mb-6" style={{ fontSize: "18px", fontWeight: 600, color: "var(--ds-primary)" }}>
        Sources
      </h1>

      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
        {SOURCES.map((source) => (
          <SourceCard key={source.id} source={source} />
        ))}
      </div>
    </div>
  );
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/SettingsPage.tsx
git commit -m "✨ feat(settings): add expandable source cards with Jira and GitHub config forms"
```

---

### Task 3: Toast component

**Files:**
- Create: `src/components/Toast.tsx`

A minimal toast notification for "Copied!" feedback. Uses CSS animation, auto-dismisses.

**Step 1: Create Toast component**

Create `src/components/Toast.tsx`:

```tsx
import { useEffect, useState } from "react";

interface ToastProps {
  message: string;
  visible: boolean;
  onDone: () => void;
  duration?: number;
}

export function Toast({ message, visible, onDone, duration = 2000 }: ToastProps) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (visible) {
      setShow(true);
      const timer = setTimeout(() => {
        setShow(false);
        setTimeout(onDone, 200); // wait for fade-out
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [visible, duration, onDone]);

  if (!visible && !show) return null;

  return (
    <div
      className="fixed z-[100] flex items-center gap-2 px-4 py-2 rounded-md pointer-events-none"
      style={{
        bottom: "80px",
        left: "50%",
        transform: "translateX(-50%)",
        background: "#1a1c24",
        border: "1px solid var(--ds-border)",
        color: "var(--ds-primary)",
        fontSize: "13px",
        fontWeight: 500,
        opacity: show ? 1 : 0,
        transition: "opacity 200ms ease",
      }}
    >
      {message}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/components/Toast.tsx
git commit -m "✨ feat(ui): add Toast component for clipboard feedback"
```

---

### Task 4: Source badge component

**Files:**
- Create: `src/components/SourceBadge.tsx`

Small status badge used in both the loading screen and the brief header.

**Step 1: Create SourceBadge component**

Create `src/components/SourceBadge.tsx`:

```tsx
import { Loader2, Check, X } from "lucide-react";

type BadgeStatus = "pending" | "loading" | "done" | "error";

interface SourceBadgeProps {
  name: string;
  color: string;
  status: BadgeStatus;
  detail?: string; // e.g., "12 items"
}

const SOURCE_COLORS: Record<string, string> = {
  jira: "var(--jira)",
  github: "var(--github)",
  slack: "var(--slack)",
  confluence: "var(--confluence)",
  granola: "var(--granola)",
  linear: "var(--linear)",
};

export function getSourceColor(sourceId: string): string {
  return SOURCE_COLORS[sourceId] ?? "var(--ds-tertiary)";
}

export function SourceBadge({ name, color, status, detail }: SourceBadgeProps) {
  return (
    <div
      className="flex items-center gap-2 px-3 py-1.5 rounded-md"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
      }}
    >
      <span
        className="inline-block rounded-full"
        style={{ width: "6px", height: "6px", backgroundColor: color }}
      />
      <span style={{ fontSize: "12px", color: "var(--ds-secondary)" }}>{name}</span>
      {status === "loading" && (
        <Loader2 size={12} className="animate-spin" style={{ color: "var(--ds-tertiary)" }} />
      )}
      {status === "done" && (
        <Check size={12} style={{ color: "var(--success)" }} />
      )}
      {status === "error" && (
        <X size={12} style={{ color: "var(--destructive)" }} />
      )}
      {detail && (
        <span style={{ fontSize: "10px", color: "var(--ds-tertiary)" }}>{detail}</span>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add src/components/SourceBadge.tsx
git commit -m "✨ feat(ui): add SourceBadge component for source status display"
```

---

### Task 5: Brief loading component (dossier assembly)

**Files:**
- Create: `src/components/BriefLoading.tsx`

The intelligence-agency themed loading screen with animated dossier icon and source status row.

**Step 1: Create BriefLoading component**

Create `src/components/BriefLoading.tsx`:

```tsx
import { SourceBadge, getSourceColor } from "./SourceBadge";
import type { SourceType } from "@/types/sources";

interface SourceStatus {
  sourceType: SourceType;
  status: "pending" | "loading" | "done" | "error";
  detail?: string;
}

interface BriefLoadingProps {
  ticketId: string;
  stage: string;
  sources: SourceStatus[];
}

const SOURCE_NAMES: Record<string, string> = {
  jira: "Jira",
  github: "GitHub",
  slack: "Slack",
  confluence: "Confluence",
  granola: "Granola",
  linear: "Linear",
};

const STAGE_MESSAGES: Record<string, string> = {
  initializing: "Preparing intelligence briefing...",
  "fetching:jira": "Establishing contact with Jira...",
  "fetching:github": "Establishing contact with GitHub...",
  "fetching:slack": "Establishing contact with Slack...",
  preprocessing: "Sources acquired. Preparing extraction...",
  "extracting:jira": "Extracting key facts from Jira...",
  "extracting:github": "Extracting key facts from GitHub...",
  "extracting:slack": "Extracting key facts from Slack...",
  reconciling: "Cross-referencing sources...",
  generating: "Compiling your dossier...",
};

function getStageMessage(stage: string): string {
  return STAGE_MESSAGES[stage] ?? stage;
}

export function BriefLoading({ ticketId, stage, sources }: BriefLoadingProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-8" style={{ minHeight: "60vh" }}>
      {/* Dossier icon with pulse */}
      <div className="relative flex items-center justify-center">
        <div
          className="rounded-lg"
          style={{
            width: "64px",
            height: "80px",
            background: "var(--card-bg)",
            border: "2px solid var(--ds-border)",
            position: "relative",
            animation: "dossier-pulse 2s ease-in-out infinite",
          }}
        >
          {/* Folder tab */}
          <div
            style={{
              position: "absolute",
              top: "-8px",
              left: "8px",
              width: "24px",
              height: "8px",
              background: "var(--card-bg)",
              border: "2px solid var(--ds-border)",
              borderBottom: "none",
              borderRadius: "4px 4px 0 0",
            }}
          />
          {/* Lines inside the folder */}
          <div className="flex flex-col gap-1.5 p-3 pt-4">
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "100%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "75%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "85%" }} />
            <div style={{ height: "2px", background: "var(--ds-border)", borderRadius: "1px", width: "60%" }} />
          </div>
        </div>
      </div>

      {/* Ticket ID */}
      <div className="text-center">
        <p
          className="font-mono"
          style={{
            fontSize: "13px",
            color: "var(--ds-tertiary)",
            letterSpacing: "0.05em",
          }}
        >
          DOSSIER: {ticketId}
        </p>
      </div>

      {/* Status message */}
      <p
        style={{
          fontSize: "14px",
          color: "var(--ds-secondary)",
          transition: "opacity 300ms ease",
        }}
      >
        {getStageMessage(stage)}
      </p>

      {/* Source badges */}
      {sources.length > 0 && (
        <div className="flex items-center gap-2">
          {sources.map((src) => (
            <SourceBadge
              key={src.sourceType}
              name={SOURCE_NAMES[src.sourceType] ?? src.sourceType}
              color={getSourceColor(src.sourceType)}
              status={src.status}
              detail={src.detail}
            />
          ))}
        </div>
      )}
    </div>
  );
}
```

**Step 2: Add the CSS animation to index.css**

Append to `src/index.css` (before the closing of the file):

```css
/* Dossier loading animation */
@keyframes dossier-pulse {
  0%, 100% { opacity: 0.6; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.03); }
}
```

**Step 3: Commit**

```bash
git add src/components/BriefLoading.tsx src/index.css
git commit -m "✨ feat(ui): add BriefLoading component with dossier assembly animation"
```

---

### Task 6: Brief content component (rendered markdown)

**Files:**
- Create: `src/components/BriefContent.tsx`

Rendered markdown brief with header zone (ticket info, source badges, timestamp) and body zone.

**Step 1: Create BriefContent component**

Create `src/components/BriefContent.tsx`:

```tsx
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { SourceBadge, getSourceColor } from "./SourceBadge";
import type { PipelineResult } from "@/pipeline/types";
import type { SourceType } from "@/types/sources";

interface BriefContentProps {
  ticketId: string;
  result: PipelineResult;
}

const SOURCE_NAMES: Record<string, string> = {
  jira: "Jira",
  github: "GitHub",
  slack: "Slack",
  confluence: "Confluence",
  granola: "Granola",
  linear: "Linear",
};

function formatTimeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function BriefContent({ ticketId, result }: BriefContentProps) {
  const sourcesUsed = result.extractions.map((e) => e.sourceType);
  const generatedAt = new Date().toISOString(); // TODO: persist this in result

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <h1 style={{ fontSize: "20px", fontWeight: 600, color: "var(--ds-primary)" }}>
          {ticketId}
        </h1>

        {/* Source badges */}
        <div className="flex items-center gap-2 flex-wrap">
          {sourcesUsed.map((src: SourceType) => (
            <SourceBadge
              key={src}
              name={SOURCE_NAMES[src] ?? src}
              color={getSourceColor(src)}
              status="done"
            />
          ))}
        </div>

        {/* Meta line */}
        <div className="flex items-center gap-3" style={{ fontSize: "12px", color: "var(--ds-tertiary)" }}>
          <span>Generated {formatTimeAgo(generatedAt)}</span>
          <span>|</span>
          <span>{result.tokenUsage.total.toLocaleString()} tokens</span>
          <span>|</span>
          <span>{(result.generationTimeMs / 1000).toFixed(1)}s</span>
        </div>
      </div>

      {/* Brief body — rendered markdown */}
      <div className="brief-markdown">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => (
              <h1 style={{ fontSize: "18px", fontWeight: 600, color: "var(--ds-primary)", margin: "24px 0 8px" }}>
                {children}
              </h1>
            ),
            h2: ({ children }) => (
              <h2 style={{ fontSize: "16px", fontWeight: 600, color: "var(--ds-primary)", margin: "20px 0 8px" }}>
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 style={{ fontSize: "14px", fontWeight: 600, color: "var(--ds-primary)", margin: "16px 0 6px" }}>
                {children}
              </h3>
            ),
            p: ({ children }) => (
              <p style={{ fontSize: "14px", lineHeight: 1.6, color: "var(--body)", margin: "8px 0" }}>
                {children}
              </p>
            ),
            ul: ({ children }) => (
              <ul style={{ paddingLeft: "20px", margin: "8px 0", fontSize: "14px", lineHeight: 1.6, color: "var(--body)" }}>
                {children}
              </ul>
            ),
            ol: ({ children }) => (
              <ol style={{ paddingLeft: "20px", margin: "8px 0", fontSize: "14px", lineHeight: 1.6, color: "var(--body)" }}>
                {children}
              </ol>
            ),
            li: ({ children }) => (
              <li style={{ margin: "4px 0" }}>{children}</li>
            ),
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--jira)", textDecoration: "underline", textUnderlineOffset: "2px" }}
              >
                {children}
              </a>
            ),
            strong: ({ children }) => (
              <strong style={{ color: "var(--ds-primary)", fontWeight: 600 }}>{children}</strong>
            ),
            code: ({ children, className }) => {
              const isBlock = className?.includes("language-");
              if (isBlock) {
                return (
                  <code
                    className="block rounded-md p-3 my-2 overflow-x-auto"
                    style={{
                      background: "var(--card-bg)",
                      border: "1px solid var(--ds-border)",
                      fontSize: "13px",
                      fontFamily: "var(--font-mono)",
                      color: "var(--body)",
                    }}
                  >
                    {children}
                  </code>
                );
              }
              return (
                <code
                  className="rounded px-1 py-0.5"
                  style={{
                    background: "var(--card-bg)",
                    fontSize: "13px",
                    fontFamily: "var(--font-mono)",
                    color: "var(--ds-primary)",
                  }}
                >
                  {children}
                </code>
              );
            },
            table: ({ children }) => (
              <div className="overflow-x-auto my-3">
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "13px",
                    color: "var(--body)",
                  }}
                >
                  {children}
                </table>
              </div>
            ),
            th: ({ children }) => (
              <th
                style={{
                  textAlign: "left",
                  padding: "8px 12px",
                  borderBottom: "1px solid var(--ds-border)",
                  color: "var(--ds-primary)",
                  fontWeight: 600,
                  fontSize: "12px",
                }}
              >
                {children}
              </th>
            ),
            td: ({ children }) => (
              <td
                style={{
                  padding: "8px 12px",
                  borderBottom: "1px solid var(--ds-border)",
                }}
              >
                {children}
              </td>
            ),
            blockquote: ({ children }) => (
              <blockquote
                style={{
                  borderLeft: "3px solid var(--ds-border)",
                  paddingLeft: "16px",
                  margin: "12px 0",
                  color: "var(--ds-secondary)",
                  fontStyle: "italic",
                }}
              >
                {children}
              </blockquote>
            ),
            hr: () => (
              <hr style={{ border: "none", borderTop: "1px solid var(--ds-border)", margin: "16px 0" }} />
            ),
          }}
        >
          {result.brief.markdown}
        </ReactMarkdown>
      </div>
    </div>
  );
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/BriefContent.tsx
git commit -m "✨ feat(ui): add BriefContent component with styled markdown rendering"
```

---

### Task 7: Compile helper (connectors -> pipeline bridge)

**Files:**
- Create: `src/lib/compile.ts`
- Create: `src/lib/compile.test.ts`

Thin wrapper that checks which sources are configured, fetches from connected connectors in parallel, and calls `compileBrief()`.

**Step 1: Write the failing test**

Create `src/lib/compile.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { getConfiguredSources } from './compile';

// Mock the IPC getSetting to simulate configured/unconfigured sources
vi.mock('@/lib/ipc', () => ({
  getSetting: vi.fn().mockImplementation((key: string) => {
    const settings: Record<string, string> = {
      jira_api_token: 'tok',
      jira_email: 'a@b.com',
      jira_base_url: 'https://test.atlassian.net',
      // github NOT configured
    };
    return Promise.resolve(settings[key] ?? null);
  }),
}));

describe('getConfiguredSources', () => {
  it('returns only sources that have all required settings', async () => {
    const sources = await getConfiguredSources();
    expect(sources).toContain('jira');
    expect(sources).not.toContain('github');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/compile.test.ts`
Expected: FAIL — module not found

**Step 3: Implement compile helper**

Create `src/lib/compile.ts`:

```typescript
import { getSetting } from '@/lib/ipc';
import { jiraConnector, githubConnector } from '@/connectors';
import { compileBrief, createClaudeClient } from '@/pipeline';
import type { SourceType, SourcePayload, TicketRef } from '@/types/sources';
import type { PipelineResult } from '@/pipeline/types';

/**
 * Check which sources have all required credentials configured.
 */
export async function getConfiguredSources(): Promise<SourceType[]> {
  const configured: SourceType[] = [];

  const [jiraUrl, jiraEmail, jiraToken] = await Promise.all([
    getSetting<string>('jira_base_url'),
    getSetting<string>('jira_email'),
    getSetting<string>('jira_api_token'),
  ]);
  if (jiraUrl && jiraEmail && jiraToken) configured.push('jira');

  const [ghPat, ghOwner, ghRepo] = await Promise.all([
    getSetting<string>('github_pat'),
    getSetting<string>('github_owner'),
    getSetting<string>('github_repo'),
  ]);
  if (ghPat && ghOwner && ghRepo) configured.push('github');

  return configured;
}

/**
 * Fetch source data from all connected sources in parallel.
 * Returns only the payloads that succeeded.
 */
export async function fetchSources(
  ticketRef: TicketRef,
  sources: SourceType[],
  onProgress?: (stage: string) => void,
): Promise<SourcePayload[]> {
  const connectors = {
    jira: jiraConnector,
    github: githubConnector,
  };

  const results = await Promise.allSettled(
    sources.map(async (sourceType) => {
      onProgress?.(`fetching:${sourceType}`);
      const connector = connectors[sourceType as keyof typeof connectors];
      if (!connector) throw new Error(`No connector for ${sourceType}`);
      return connector.fetchContext(ticketRef);
    }),
  );

  return results
    .filter((r): r is PromiseFulfilledResult<SourcePayload> => r.status === 'fulfilled')
    .map((r) => r.value);
}

/**
 * Run the full compilation flow:
 * 1. Get API key
 * 2. Fetch sources in parallel
 * 3. Run synthesis pipeline
 */
export async function runCompilation(
  ticketId: string,
  onProgress?: (stage: string) => void,
): Promise<PipelineResult> {
  // Get LLM API key
  const apiKey = await getSetting<string>('anthropic_api_key');
  if (!apiKey) {
    throw new Error('No Anthropic API key configured. Add it in Settings.');
  }

  // Check configured sources
  const sources = await getConfiguredSources();
  if (sources.length === 0) {
    throw new Error('No sources connected. Configure at least one source in Settings.');
  }

  onProgress?.('initializing');

  // Create ticket ref (assume Jira-style for now)
  const ticketRef: TicketRef = {
    externalId: ticketId,
    sourceType: sources.includes('jira') ? 'jira' : 'linear',
  };

  // Fetch from all connected sources
  const payloads = await fetchSources(ticketRef, sources, onProgress);
  if (payloads.length === 0) {
    throw new Error('All source fetches failed. Check your credentials in Settings.');
  }

  // Run the synthesis pipeline
  const llm = createClaudeClient({ apiKey });
  return compileBrief(payloads, llm, ticketId, { onProgress });
}
```

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/compile.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/compile.ts src/lib/compile.test.ts
git commit -m "✨ feat(lib): add compile helper bridging connectors to pipeline"
```

---

### Task 8: useBrief hook

**Files:**
- Create: `src/hooks/use-brief.ts`

React hook that manages the full compilation lifecycle: loading, progress, success, error, retry.

**Step 1: Create the hook**

Create `src/hooks/use-brief.ts`:

```typescript
import { useState, useCallback, useEffect, useRef } from 'react';
import { runCompilation } from '@/lib/compile';
import type { PipelineResult } from '@/pipeline/types';
import type { SourceType } from '@/types/sources';
import { getConfiguredSources } from '@/lib/compile';

export type BriefStatus = 'idle' | 'loading' | 'complete' | 'error';

interface SourceStatus {
  sourceType: SourceType;
  status: 'pending' | 'loading' | 'done' | 'error';
}

interface UseBriefReturn {
  status: BriefStatus;
  result: PipelineResult | null;
  stage: string;
  sources: SourceStatus[];
  error: string | null;
  compile: () => void;
  retry: () => void;
}

export function useBrief(ticketId: string | undefined): UseBriefReturn {
  const [status, setStatus] = useState<BriefStatus>('idle');
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [stage, setStage] = useState('');
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef(false);

  const compile = useCallback(async () => {
    if (!ticketId) return;

    abortRef.current = false;
    setStatus('loading');
    setResult(null);
    setError(null);
    setStage('initializing');

    // Initialize source badges
    const configuredSources = await getConfiguredSources();
    setSources(
      configuredSources.map((s) => ({ sourceType: s, status: 'pending' as const })),
    );

    try {
      const pipelineResult = await runCompilation(ticketId, (progressStage) => {
        if (abortRef.current) return;
        setStage(progressStage);

        // Update source badge status based on progress stage
        if (progressStage.startsWith('fetching:')) {
          const src = progressStage.replace('fetching:', '') as SourceType;
          setSources((prev) =>
            prev.map((s) =>
              s.sourceType === src ? { ...s, status: 'loading' } : s,
            ),
          );
        } else if (progressStage.startsWith('extracting:')) {
          // When extraction starts, mark the corresponding fetch as done
          const src = progressStage.replace('extracting:', '') as SourceType;
          setSources((prev) =>
            prev.map((s) =>
              s.sourceType === src ? { ...s, status: 'done' } : s,
            ),
          );
        } else if (progressStage === 'preprocessing') {
          // All fetches done
          setSources((prev) =>
            prev.map((s) => (s.status === 'loading' ? { ...s, status: 'done' } : s)),
          );
        }
      });

      if (!abortRef.current) {
        setResult(pipelineResult);
        setStatus('complete');
      }
    } catch (err) {
      if (!abortRef.current) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
        setStatus('error');
      }
    }
  }, [ticketId]);

  const retry = useCallback(() => {
    compile();
  }, [compile]);

  // Auto-compile when ticketId changes
  useEffect(() => {
    if (ticketId) {
      compile();
    }
    return () => {
      abortRef.current = true;
    };
  }, [ticketId, compile]);

  return { status, result, stage, sources, error, compile, retry };
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/hooks/use-brief.ts
git commit -m "✨ feat(hooks): add useBrief hook for compilation lifecycle management"
```

---

### Task 9: Wire up BriefView

**Files:**
- Modify: `src/components/BriefView.tsx`

Replace the placeholder with the full experience: idle hint, loading animation, rendered brief, error state.

**Step 1: Rewrite BriefView**

Replace `src/components/BriefView.tsx` with:

```tsx
import { useParams } from "react-router-dom";
import { useBrief } from "@/hooks/use-brief";
import { BriefLoading } from "./BriefLoading";
import { BriefContent } from "./BriefContent";

export function BriefView() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const { status, result, stage, sources, error, retry } = useBrief(ticketId);

  // No ticket selected — show hint
  if (!ticketId) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-3">
        <p className="text-sm" style={{ color: "var(--ds-secondary)", fontSize: "14px" }}>
          Enter a ticket ID to get started
        </p>
        <kbd
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded"
          style={{
            background: "#111318",
            border: "1px solid var(--ds-border)",
            borderRadius: "3px",
            fontSize: "11px",
            color: "var(--ds-tertiary)",
            fontFamily: "var(--font-mono)",
          }}
        >
          Cmd+K
        </kbd>
      </div>
    );
  }

  // Loading state
  if (status === "loading") {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 140px" }}>
        <BriefLoading ticketId={ticketId} stage={stage} sources={sources} />
      </div>
    );
  }

  // Error state
  if (status === "error") {
    return (
      <div className="flex flex-col items-center justify-center gap-4" style={{ minHeight: "60vh" }}>
        <div
          className="rounded-lg p-6 text-center"
          style={{
            background: "var(--card-bg)",
            border: "1px solid var(--ds-border)",
            maxWidth: "400px",
          }}
        >
          <p style={{ fontSize: "14px", color: "var(--ds-primary)", fontWeight: 500, marginBottom: "8px" }}>
            Brief compilation failed
          </p>
          <p style={{ fontSize: "13px", color: "var(--ds-secondary)", marginBottom: "16px" }}>
            {error}
          </p>
          <button
            onClick={retry}
            className="rounded-md px-4 py-2 text-xs font-medium transition-opacity hover:opacity-80"
            style={{
              background: "var(--ds-primary)",
              color: "var(--bg)",
              cursor: "pointer",
              border: "none",
            }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  // Brief complete
  if (status === "complete" && result) {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 140px" }}>
        <BriefContent ticketId={ticketId} result={result} />
      </div>
    );
  }

  // Idle / initial (shouldn't normally reach here with ticketId)
  return null;
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/BriefView.tsx
git commit -m "✨ feat(ui): wire BriefView with loading, error, and rendered brief states"
```

---

### Task 10: Wire up ActionBar with copy actions and regenerate

**Files:**
- Modify: `src/components/ActionBar.tsx`
- Modify: `src/App.tsx`

Add copy-to-clipboard functionality, toast feedback, and pass brief data through.

**Step 1: Rewrite ActionBar**

Replace `src/components/ActionBar.tsx` with:

```tsx
import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Toast } from "./Toast";
import type { PipelineResult } from "@/pipeline/types";

interface ActionBarProps {
  onCompile: () => void;
  onRegenerate?: () => void;
  briefResult?: PipelineResult | null;
}

function ShortcutBadge({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="inline-flex"
      style={{
        padding: "1px 5px",
        background: "#111318",
        border: "1px solid var(--ds-border)",
        borderRadius: "3px",
        fontSize: "10px",
        color: "var(--ds-tertiary)",
        fontFamily: "var(--font-mono)",
      }}
    >
      {children}
    </span>
  );
}

export function ActionBar({ onCompile, onRegenerate, briefResult }: ActionBarProps) {
  const navigate = useNavigate();
  const [toast, setToast] = useState<string | null>(null);

  const copyMarkdown = useCallback(async () => {
    if (!briefResult) return;
    await navigator.clipboard.writeText(briefResult.brief.markdown);
    setToast("Markdown copied");
  }, [briefResult]);

  const copyAgent = useCallback(async () => {
    if (!briefResult) return;
    await navigator.clipboard.writeText(briefResult.brief.agentFormat);
    setToast("Agent format copied");
  }, [briefResult]);

  const buttonBaseClass =
    "flex items-center gap-2 px-4 py-2.5 cursor-pointer transition-opacity hover:opacity-80";
  const buttonTextStyle = {
    fontSize: "12px",
    fontWeight: 500,
  };
  const secondaryStyle = {
    ...buttonTextStyle,
    background: "#0c0e18",
    color: "var(--ds-secondary)",
  };

  return (
    <>
      <Toast
        message={toast ?? ""}
        visible={toast !== null}
        onDone={() => setToast(null)}
      />
      <div
        className="fixed z-50 flex overflow-hidden"
        style={{
          bottom: "20px",
          left: "50%",
          transform: "translateX(-50%)",
          gap: "1px",
          background: "var(--ds-border)",
          borderRadius: "8px",
          boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
        }}
      >
        {/* Compile Brief */}
        <button
          className={buttonBaseClass}
          style={{
            ...buttonTextStyle,
            background: "var(--ds-primary)",
            color: "var(--bg)",
          }}
          onClick={onCompile}
        >
          <span>Compile Brief</span>
          <ShortcutBadge>Cmd+K</ShortcutBadge>
        </button>

        {/* Copy Markdown */}
        <button
          className={buttonBaseClass}
          style={{
            ...secondaryStyle,
            opacity: briefResult ? 1 : 0.5,
            cursor: briefResult ? "pointer" : "not-allowed",
          }}
          onClick={copyMarkdown}
          disabled={!briefResult}
        >
          <span>Copy Markdown</span>
          <ShortcutBadge>Cmd+C</ShortcutBadge>
        </button>

        {/* Copy for Agent */}
        <button
          className={buttonBaseClass}
          style={{
            ...secondaryStyle,
            opacity: briefResult ? 1 : 0.5,
            cursor: briefResult ? "pointer" : "not-allowed",
          }}
          onClick={copyAgent}
          disabled={!briefResult}
        >
          <span>Copy for Agent</span>
          <ShortcutBadge>Cmd+Shift+C</ShortcutBadge>
        </button>

        {/* Regenerate (only if brief exists) */}
        {onRegenerate && (
          <button
            className={buttonBaseClass}
            style={secondaryStyle}
            onClick={onRegenerate}
          >
            <span>Regenerate</span>
          </button>
        )}

        {/* Sources */}
        <button
          className={buttonBaseClass}
          style={secondaryStyle}
          onClick={() => navigate("/settings")}
        >
          <span>Sources</span>
          <ShortcutBadge>Cmd+,</ShortcutBadge>
        </button>
      </div>
    </>
  );
}
```

**Step 2: Update App.tsx to pass brief data to ActionBar**

Replace `src/App.tsx` with:

```tsx
import { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { CommandPalette } from "./components/CommandPalette";
import { BriefView } from "./components/BriefView";
import { ActionBar } from "./components/ActionBar";
import { SettingsPage } from "./components/SettingsPage";

export function App() {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isSettingsPage = location.pathname === "/settings";

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Cmd+K toggles command palette
      if (e.metaKey && e.key === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
      // Cmd+, navigates to settings
      if (e.metaKey && e.key === ",") {
        e.preventDefault();
        navigate("/settings");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate]);

  return (
    <>
      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
      />
      <Routes>
        <Route path="/" element={<BriefView />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/brief/:ticketId" element={<BriefView />} />
      </Routes>
      {!isSettingsPage && (
        <ActionBar onCompile={() => setCommandPaletteOpen(true)} />
      )}
    </>
  );
}

export default App;
```

Note: The ActionBar no longer receives `briefResult` directly from App — this is because the brief state lives inside `useBrief()` which is called by `BriefView`. For MVP, this means copy buttons are disabled when no brief is loaded. To wire them fully, we need to either:
- Lift `useBrief` state to App (adds complexity)
- Or accept that copy only works from within BriefView

For MVP, keep it simple — the ActionBar gets `briefResult` from BriefView via a context or callback. But to avoid over-engineering, we'll use a simpler approach: BriefView renders its own ActionBar variant when it has a result.

**Actually — revised approach:** Have BriefView render the ActionBar with props when it has a brief. Modify BriefView to conditionally render ActionBar with brief data.

Update the BriefView from Task 9 — add ActionBar rendering inside the `complete` state:

In `src/components/BriefView.tsx`, in the "Brief complete" section, add the ActionBar import and render it alongside BriefContent. But the App-level ActionBar will conflict.

**Better approach:** Have App pass a render callback or use a simple context. But simplest for MVP: have App NOT render ActionBar on brief pages, and have BriefView render its own ActionBar.

Update `src/App.tsx` — hide ActionBar on brief routes too:

```tsx
const isBriefPage = location.pathname.startsWith("/brief/");
```

And change the condition:

```tsx
{!isSettingsPage && !isBriefPage && (
  <ActionBar onCompile={() => setCommandPaletteOpen(true)} />
)}
```

Then in BriefView, render ActionBar with the brief result in the complete state. Update the BriefView to import and render ActionBar:

In the "Brief complete" section of BriefView, add:

```tsx
import { ActionBar } from "./ActionBar";
```

And in the complete block:

```tsx
if (status === "complete" && result) {
  return (
    <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 140px" }}>
      <BriefContent ticketId={ticketId} result={result} />
      <ActionBar
        onCompile={onCompile}
        onRegenerate={retry}
        briefResult={result}
      />
    </div>
  );
}
```

This requires BriefView to receive `onCompile` as a prop. Update BriefView's interface:

```tsx
interface BriefViewProps {
  onCompile: () => void;
}
```

And in App.tsx, pass it:

```tsx
<Route path="/brief/:ticketId" element={<BriefView onCompile={() => setCommandPaletteOpen(true)} />} />
```

Also render a basic ActionBar on the home route (no brief):

```tsx
<Route path="/" element={
  <>
    <BriefView onCompile={() => setCommandPaletteOpen(true)} />
    <ActionBar onCompile={() => setCommandPaletteOpen(true)} />
  </>
} />
```

**Here's the final, clean approach:**

**App.tsx changes:**
- Home route `/` shows BriefView (idle hint) + basic ActionBar (no brief data)
- Brief route `/brief/:ticketId` shows BriefView which renders its own ActionBar when brief is ready
- Settings route shows SettingsPage with no ActionBar
- App renders ActionBar only on home route

**BriefView changes:**
- Receives `onCompile` prop
- In `loading` state: shows BriefLoading, basic ActionBar with onCompile only
- In `complete` state: shows BriefContent + full ActionBar with copy/regenerate
- In `error` state: shows error + basic ActionBar

**Step 3: Final BriefView implementation**

Replace `src/components/BriefView.tsx` with:

```tsx
import { useParams } from "react-router-dom";
import { useBrief } from "@/hooks/use-brief";
import { BriefLoading } from "./BriefLoading";
import { BriefContent } from "./BriefContent";
import { ActionBar } from "./ActionBar";

interface BriefViewProps {
  onCompile: () => void;
}

export function BriefView({ onCompile }: BriefViewProps) {
  const { ticketId } = useParams<{ ticketId: string }>();
  const { status, result, stage, sources, error, retry } = useBrief(ticketId);

  if (!ticketId) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-3">
        <p className="text-sm" style={{ color: "var(--ds-secondary)", fontSize: "14px" }}>
          Enter a ticket ID to get started
        </p>
        <kbd
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded"
          style={{
            background: "#111318",
            border: "1px solid var(--ds-border)",
            borderRadius: "3px",
            fontSize: "11px",
            color: "var(--ds-tertiary)",
            fontFamily: "var(--font-mono)",
          }}
        >
          Cmd+K
        </kbd>
      </div>
    );
  }

  if (status === "loading") {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 140px" }}>
        <BriefLoading ticketId={ticketId} stage={stage} sources={sources} />
        <ActionBar onCompile={onCompile} />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex flex-col items-center justify-center gap-4" style={{ minHeight: "60vh" }}>
        <div
          className="rounded-lg p-6 text-center"
          style={{
            background: "var(--card-bg)",
            border: "1px solid var(--ds-border)",
            maxWidth: "400px",
          }}
        >
          <p style={{ fontSize: "14px", color: "var(--ds-primary)", fontWeight: 500, marginBottom: "8px" }}>
            Brief compilation failed
          </p>
          <p style={{ fontSize: "13px", color: "var(--ds-secondary)", marginBottom: "16px" }}>
            {error}
          </p>
          <button
            onClick={retry}
            className="rounded-md px-4 py-2 text-xs font-medium transition-opacity hover:opacity-80"
            style={{
              background: "var(--ds-primary)",
              color: "var(--bg)",
              cursor: "pointer",
              border: "none",
            }}
          >
            Try again
          </button>
        </div>
        <ActionBar onCompile={onCompile} />
      </div>
    );
  }

  if (status === "complete" && result) {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 140px" }}>
        <BriefContent ticketId={ticketId} result={result} />
        <ActionBar onCompile={onCompile} onRegenerate={retry} briefResult={result} />
      </div>
    );
  }

  return null;
}
```

**Step 4: Final App.tsx implementation**

Replace `src/App.tsx` with:

```tsx
import { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { CommandPalette } from "./components/CommandPalette";
import { BriefView } from "./components/BriefView";
import { ActionBar } from "./components/ActionBar";
import { SettingsPage } from "./components/SettingsPage";

export function App() {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isSettingsPage = location.pathname === "/settings";
  const isBriefPage = location.pathname.startsWith("/brief/");

  const openPalette = () => setCommandPaletteOpen(true);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey && e.key === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
      if (e.metaKey && e.key === ",") {
        e.preventDefault();
        navigate("/settings");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [navigate]);

  return (
    <>
      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
      />
      <Routes>
        <Route path="/" element={<BriefView onCompile={openPalette} />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/brief/:ticketId" element={<BriefView onCompile={openPalette} />} />
      </Routes>
      {/* Home page gets a basic ActionBar; brief pages render their own with data */}
      {!isSettingsPage && !isBriefPage && (
        <ActionBar onCompile={openPalette} />
      )}
    </>
  );
}

export default App;
```

**Step 5: Verify everything compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 6: Commit**

```bash
git add src/components/BriefView.tsx src/components/ActionBar.tsx src/App.tsx
git commit -m "✨ feat(ui): wire BriefView, ActionBar, and App for end-to-end flow"
```

---

### Task 11: Settings page — add Anthropic API key field

**Files:**
- Modify: `src/components/SettingsPage.tsx`

The compilation flow needs an Anthropic API key. Add it as a separate section above the source cards on the settings page.

**Step 1: Add API key section to SettingsPage**

Add the following component and render it in the SettingsPage, above the sources grid. Insert after the `<h1>Sources</h1>` heading but before the grid:

Add this component above the `SettingsPage` function:

```tsx
function ApiKeySection() {
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getSetting<string>("anthropic_api_key").then((key) => {
      if (key) setApiKey(key);
    });
  }, []);

  const handleSave = async () => {
    await setSetting("anthropic_api_key", apiKey);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div
      className="mb-8 flex flex-col gap-3"
      style={{
        background: "var(--card-bg)",
        border: "1px solid var(--ds-border)",
        borderRadius: "8px",
        padding: "16px",
      }}
    >
      <h2 style={{ fontSize: "14px", fontWeight: 500, color: "var(--ds-primary)" }}>
        AI Model
      </h2>
      <ConfigInput
        label="Anthropic API Key"
        placeholder="sk-ant-..."
        value={apiKey}
        onChange={setApiKey}
        type="password"
      />
      <a
        href="https://console.anthropic.com/settings/keys"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 text-xs transition-opacity hover:opacity-80"
        style={{ color: "var(--insight)" }}
      >
        Get an API key <ExternalLink size={10} />
      </a>
      <button
        onClick={handleSave}
        disabled={!apiKey}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: "var(--insight)",
          color: "#020617",
        }}
      >
        {saved ? "Saved" : "Save API Key"}
      </button>
    </div>
  );
}
```

And in the SettingsPage JSX, add `<ApiKeySection />` right before the `<h1>Sources</h1>`:

```tsx
<ApiKeySection />

<h1 className="mb-6" style={{ fontSize: "18px", fontWeight: 600, color: "var(--ds-primary)" }}>
  Sources
</h1>
```

Note: The `ConfigInput`, `getSetting`, `setSetting`, and `ExternalLink` imports are already in the file from Task 2.

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/SettingsPage.tsx
git commit -m "✨ feat(settings): add Anthropic API key configuration section"
```

---

### Task 12: Full build verification

**Files:** None (verification only)

**Step 1: Run all tests**

Run: `npx vitest run`
Expected: All tests pass

**Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Run dev build**

Run: `npm run build`
Expected: Build succeeds

**Step 4: Fix any issues and commit if needed**

```bash
git add -A
git commit -m "🐛 fix: resolve build issues from end-to-end wiring"
```
