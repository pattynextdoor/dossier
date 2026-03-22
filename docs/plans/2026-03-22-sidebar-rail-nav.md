# Sidebar Rail Navigation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the bottom ActionBar with a 48px icon rail sidebar for persistent navigation, elevating "New Brief" to the primary always-visible action.

**Architecture:** A new `AppShell` component wraps the entire app with a fixed left rail + content area. The rail has 5 icons: New Brief (+), Briefs (home), Analytics, Search, Settings. Brief-specific actions (copy, regenerate) move to a sticky inline toolbar inside BriefContent. The bottom ActionBar is deleted entirely.

**Tech Stack:** React, TypeScript, Lucide icons, existing CSS custom properties

---

### Task 1: Create the AppRail component

**Files:**
- Create: `src/components/AppRail.tsx`

**Step 1: Create the rail component**

This is a 48px-wide fixed sidebar on the left edge. It has two icon groups: top (New Brief, Briefs, Analytics) and bottom (Search, Settings). The active route gets a 2px left border highlight. New Brief opens the command palette.

```tsx
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus, FileText, BarChart3, Search, Settings } from 'lucide-react';

interface AppRailProps {
  onNewBrief: () => void;
}

interface RailItem {
  icon: React.ElementType;
  label: string;
  action: 'navigate' | 'callback';
  path?: string;
  matchPrefix?: string;
  callback?: () => void;
  shortcut?: string;
}

export function AppRail({ onNewBrief }: AppRailProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (item: RailItem) => {
    if (!item.path) return false;
    if (item.matchPrefix) return location.pathname.startsWith(item.matchPrefix);
    return location.pathname === item.path;
  };

  const topItems: RailItem[] = [
    {
      icon: Plus,
      label: 'New Brief',
      action: 'callback',
      callback: onNewBrief,
      shortcut: 'Cmd+K',
    },
    {
      icon: FileText,
      label: 'Briefs',
      action: 'navigate',
      path: '/',
      matchPrefix: '/brief',
    },
    {
      icon: BarChart3,
      label: 'Analytics',
      action: 'navigate',
      path: '/analytics',
    },
  ];

  const bottomItems: RailItem[] = [
    {
      icon: Search,
      label: 'Search',
      action: 'callback',
      callback: onNewBrief,
      shortcut: 'Cmd+K',
    },
    {
      icon: Settings,
      label: 'Settings',
      action: 'navigate',
      path: '/settings',
      shortcut: 'Cmd+,',
    },
  ];

  const handleClick = (item: RailItem) => {
    if (item.action === 'callback' && item.callback) {
      item.callback();
    } else if (item.action === 'navigate' && item.path) {
      navigate(item.path);
    }
  };

  const renderItem = (item: RailItem, isPrimary = false) => {
    const active = isActive(item);
    const Icon = item.icon;

    return (
      <button
        key={item.label}
        onClick={() => handleClick(item)}
        className="rail-btn"
        data-active={active}
        data-primary={isPrimary}
        title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '48px',
          height: '40px',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: isPrimary
            ? 'var(--ds-primary)'
            : active
              ? 'var(--ds-primary)'
              : 'var(--ds-tertiary)',
          borderLeft: active ? '2px solid var(--ds-primary)' : '2px solid transparent',
        }}
      >
        <Icon size={isPrimary ? 20 : 18} strokeWidth={isPrimary ? 2.5 : 1.5} />
      </button>
    );
  };

  return (
    <nav
      className="app-rail"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        bottom: 0,
        width: '48px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: 'var(--bg)',
        borderRight: '1px solid var(--ds-border)',
        zIndex: 50,
        paddingTop: '12px',
        paddingBottom: '12px',
      }}
    >
      <div className="flex flex-col items-center gap-1">
        {renderItem(topItems[0], true)}
        <div style={{ width: '20px', height: '1px', background: 'var(--ds-border)', margin: '4px 0' }} />
        {topItems.slice(1).map((item) => renderItem(item))}
      </div>
      <div className="flex flex-col items-center gap-1">
        {bottomItems.map((item) => renderItem(item))}
      </div>
    </nav>
  );
}
```

**Step 2: Add rail hover styles to index.css**

Add after the `.brief-action-btn` styles in `src/index.css`:

```css
/* Rail icon buttons */
.rail-btn {
  transition: color 0.15s ease, background 0.15s ease;
  border-radius: 6px;
}
.rail-btn:hover {
  color: var(--ds-primary) !important;
  background: var(--surface-hover);
}
.rail-btn[data-primary="true"]:hover {
  background: rgba(237, 237, 237, 0.08);
}
```

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add src/components/AppRail.tsx src/index.css
git commit -m "✨ feat(nav): add AppRail sidebar component"
```

---

### Task 2: Create the BriefToolbar component

**Files:**
- Create: `src/components/BriefToolbar.tsx`

**Step 1: Create the toolbar**

This is a sticky inline bar that replaces the brief-specific buttons from ActionBar. It only renders when a completed brief is being viewed. It sits at the top of the brief content area.

```tsx
import { useState, useCallback } from 'react';
import { Copy, ClipboardPaste, RefreshCw } from 'lucide-react';
import { Toast } from './Toast';
import { briefToMarkdown } from '@/lib/brief-markdown';
import type { PipelineResult } from '@/pipeline/types';

interface BriefToolbarProps {
  result: PipelineResult;
  ticketId: string;
  onRegenerate?: () => void;
}

export function BriefToolbar({ result, ticketId, onRegenerate }: BriefToolbarProps) {
  const [toast, setToast] = useState<string | null>(null);

  const copyMarkdown = useCallback(async () => {
    const md = briefToMarkdown(result.brief, ticketId);
    await navigator.clipboard.writeText(md);
    setToast('Markdown copied');
  }, [result, ticketId]);

  const copyAgent = useCallback(async () => {
    await navigator.clipboard.writeText(result.brief.agentFormat);
    setToast('Agent format copied');
  }, [result]);

  const btnStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '6px 10px',
    borderRadius: '5px',
    fontSize: '12px',
    color: 'var(--ds-tertiary)',
    fontFamily: 'var(--font-mono)',
    transition: 'color 0.15s ease, background 0.15s ease',
  };

  return (
    <>
      <Toast
        message={toast ?? ''}
        visible={toast !== null}
        onDone={() => setToast(null)}
      />
      <div
        className="flex items-center gap-1"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: 'var(--bg)',
          paddingBottom: '8px',
          marginBottom: '16px',
          borderBottom: '1px solid var(--ds-border)',
        }}
      >
        <button
          style={btnStyle}
          onClick={copyMarkdown}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ds-primary)'; e.currentTarget.style.background = 'var(--surface-hover)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ds-tertiary)'; e.currentTarget.style.background = 'none'; }}
        >
          <Copy size={13} />
          <span>Copy Markdown</span>
        </button>

        <button
          style={btnStyle}
          onClick={copyAgent}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ds-primary)'; e.currentTarget.style.background = 'var(--surface-hover)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ds-tertiary)'; e.currentTarget.style.background = 'none'; }}
        >
          <ClipboardPaste size={13} />
          <span>Copy for Agent</span>
        </button>

        {onRegenerate && (
          <button
            style={btnStyle}
            onClick={onRegenerate}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ds-primary)'; e.currentTarget.style.background = 'var(--surface-hover)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ds-tertiary)'; e.currentTarget.style.background = 'none'; }}
          >
            <RefreshCw size={13} />
            <span>Recompile</span>
          </button>
        )}
      </div>
    </>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/BriefToolbar.tsx
git commit -m "✨ feat(nav): add BriefToolbar for inline brief actions"
```

---

### Task 3: Integrate AppRail into App.tsx and create AppShell layout

**Files:**
- Modify: `src/App.tsx`

**Step 1: Add the rail and content layout**

Replace the current App.tsx to wrap all routes in an AppShell layout. The rail sits on the left, and the content area fills the remaining space with `margin-left: 48px`.

The key changes:
1. Import and render `AppRail`
2. Wrap `<Routes>` in a content div with `marginLeft: 48px`
3. Remove the conditional ActionBar at the bottom (the `{!isSettingsPage && !isBriefPage && ...}` block)
4. Remove the `isSettingsPage` and `isBriefPage` checks since they were only used for the ActionBar

Current App.tsx:
```tsx
import { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { CommandPalette } from "./components/CommandPalette";
import { BriefView } from "./components/BriefView";
import { ActionBar } from "./components/ActionBar";
import { SettingsPage } from "./components/SettingsPage";
import { AnalyticsPage } from "./components/analytics";
```

Replace with:
```tsx
import { useState, useEffect } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { CommandPalette } from "./components/CommandPalette";
import { BriefView } from "./components/BriefView";
import { SettingsPage } from "./components/SettingsPage";
import { AnalyticsPage } from "./components/analytics";
import { AppRail } from "./components/AppRail";
```

Replace the `App` function body:
```tsx
export function App() {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const navigate = useNavigate();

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
      if (e.metaKey && e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        navigate("/analytics");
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
      <AppRail onNewBrief={openPalette} />
      <div style={{ marginLeft: '48px', minHeight: '100vh' }}>
        <Routes>
          <Route path="/" element={<BriefView />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/brief/:ticketId" element={<BriefView />} />
        </Routes>
      </div>
    </>
  );
}
```

Note: `BriefView` no longer receives `onCompile` prop — we'll fix that in Task 4.

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: Errors about BriefView `onCompile` prop — that's fine, we fix it in the next task.

**Step 3: Commit (even with type errors — we fix them immediately in Task 4)**

Do NOT commit yet — continue to Task 4 first since they're coupled.

---

### Task 4: Remove ActionBar from BriefView and add BriefToolbar

**Files:**
- Modify: `src/components/BriefView.tsx`

**Step 1: Update BriefView**

BriefView currently receives `onCompile` and renders `ActionBar` in three places (loading, error, complete). We need to:
1. Remove the `onCompile` prop and `ActionBarProps` interface
2. Remove all `ActionBar` imports and usages
3. Remove the `ActionBar` import
4. Add `BriefToolbar` to the complete state
5. Reduce the 140px bottom padding to 24px since the floating bar is gone

Current BriefView starts with:
```tsx
import { useParams, useNavigate } from "react-router-dom";
import { useBrief } from "@/hooks/use-brief";
import { DEMO_TICKET_ID } from "@/lib/demo-scenario";
import { BriefLoading } from "./BriefLoading";
import { BriefContent } from "./BriefContent";
import { ActionBar } from "./ActionBar";
import { ParticleConstellation } from "./ParticleConstellation";
import { RecentBriefs } from "./RecentBriefs";

interface BriefViewProps {
  onCompile: () => void;
}
```

Replace with:
```tsx
import { useParams, useNavigate } from "react-router-dom";
import { useBrief } from "@/hooks/use-brief";
import { DEMO_TICKET_ID } from "@/lib/demo-scenario";
import { BriefLoading } from "./BriefLoading";
import { BriefContent } from "./BriefContent";
import { BriefToolbar } from "./BriefToolbar";
import { ParticleConstellation } from "./ParticleConstellation";
import { RecentBriefs } from "./RecentBriefs";
```

Remove the `BriefViewProps` interface entirely. Change the function signature:
```tsx
export function BriefView() {
```

Update the three render states:

**Loading state** — remove `ActionBar`, change padding:
```tsx
  if (status === "loading") {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 24px" }}>
        <BriefLoading ticketId={ticketId} stage={stage} sources={sources} />
      </div>
    );
  }
```

**Error state** — remove `ActionBar`:
```tsx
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
```

**Complete state** — replace `ActionBar` with `BriefToolbar`, change padding:
```tsx
  if (status === "complete" && result) {
    return (
      <div className="mx-auto" style={{ maxWidth: "720px", padding: "64px 24px 24px" }}>
        <BriefToolbar result={result} ticketId={ticketId} onRegenerate={retry} />
        <BriefContent ticketId={ticketId} result={result} />
      </div>
    );
  }
```

**Step 2: Update AnalyticsPage padding**

In `src/components/analytics/AnalyticsPage.tsx`, change the bottom padding from `140px` to `24px`:

Find: `padding: '48px 24px 140px'`
Replace: `padding: '48px 24px 24px'`

**Step 3: Remove back button from SettingsPage**

In `src/components/SettingsPage.tsx`, find the back button block that uses `ArrowLeft` and remove it. The rail provides navigation now, so the back button is redundant.

Find and delete:
```tsx
        <button
          onClick={() => navigate("/")}
          ...
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </button>
```

Keep the rest of the settings page intact. The `useNavigate` import can stay since it might be used elsewhere in the file.

**Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 5: Commit Tasks 3 + 4 together**

```bash
git add src/App.tsx src/components/BriefView.tsx src/components/BriefToolbar.tsx src/components/AppRail.tsx src/components/analytics/AnalyticsPage.tsx src/components/SettingsPage.tsx
git commit -m "🏗️ refactor(nav): replace bottom ActionBar with sidebar rail + inline toolbar"
```

---

### Task 5: Update SectionNav positioning for sidebar offset

**Files:**
- Modify: `src/components/brief/SectionNav.tsx`

**Step 1: Adjust left position**

The SectionNav is positioned with `left: 'max(16px, calc(50% - 480px))'`. With the 48px rail, we need to account for the content area shift. The content area's center is now offset by 24px (half of 48px).

Change:
```tsx
left: 'max(16px, calc(50% - 480px))',
```

To:
```tsx
left: 'max(64px, calc(50% + 24px - 480px))',
```

The `64px` minimum ensures the nav doesn't overlap the 48px rail (48 + 16px gap).

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/brief/SectionNav.tsx
git commit -m "💄 style(nav): adjust SectionNav position for sidebar rail offset"
```

---

### Task 6: Delete the ActionBar component

**Files:**
- Delete: `src/components/ActionBar.tsx`

**Step 1: Verify no remaining imports**

Run: `grep -r "ActionBar" src/ --include="*.tsx" --include="*.ts"`

Expected: No results (all references were removed in Tasks 3-4).

If any references remain, remove them.

**Step 2: Delete the file**

```bash
rm src/components/ActionBar.tsx
```

**Step 3: Remove ActionBar CSS**

In `src/index.css`, find and delete these CSS rules:

```css
/* Action bar button — glow underneath on hover. */
.brief-action-btn {
  transition: background 0.15s ease, box-shadow 0.2s ease;
}
.brief-action-btn:hover {
  box-shadow: 0 0 14px -4px rgba(237, 237, 237, 0.15);
}
.brief-action-btn-primary:hover {
  box-shadow: 0 0 20px -4px rgba(237, 237, 237, 0.3);
}
```

**Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 5: Commit**

```bash
git add -A
git commit -m "🔥 refactor(nav): remove deprecated ActionBar component"
```

---

### Task 7: Visual verification and cleanup

**Step 1: Run the dev server**

Run: `npm run dev`

**Step 2: Verify all views**

Check each route:
- `/` (home) — rail visible, + icon prominent, Briefs icon active, recent briefs show, particle constellation renders normally
- `/brief/DOSSIER-42` (demo brief) — rail visible, Briefs icon active (matchPrefix), BriefToolbar shows with Copy/Recompile buttons, dashboard renders, content has correct padding
- `/analytics` — rail visible, Analytics icon active
- `/settings` — rail visible, Settings icon active, no back button
- Cmd+K opens command palette from any view
- Cmd+, navigates to settings
- Cmd+Shift+A navigates to analytics

**Step 3: Fix any visual issues found**

Address spacing, alignment, or color issues discovered during manual testing.

**Step 4: Final commit if needed**

```bash
git add -A
git commit -m "💄 style(nav): polish rail navigation layout"
```
