# Brief History Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Show recent compiled briefs on the empty state so users can revisit past work with one click.

**Architecture:** Extract `timeAgo` to a shared utility, create a `RecentBriefs` component that calls `listBriefs` on mount, and add it to the BriefView empty state. No new IPC commands needed.

**Tech Stack:** React, TypeScript, existing `listBriefs` IPC

---

### Task 1: Extract timeAgo to shared utility

**Files:**
- Create: `src/lib/time.ts`
- Modify: `src/components/BriefContent.tsx`

**Step 1: Create the shared utility**

Create `src/lib/time.ts`:

```typescript
/**
 * Converts an ISO 8601 date string to a human-readable relative time.
 * Keeps it simple: "just now", "Xm ago", "Xh ago", "Xd ago".
 */
export function timeAgo(isoDate: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
```

**Step 2: Update BriefContent to import from shared utility**

In `src/components/BriefContent.tsx`:
- Delete the local `timeAgo` function (lines 55-64)
- Add import at the top: `import { timeAgo } from '@/lib/time';`

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add src/lib/time.ts src/components/BriefContent.tsx
git commit -m "♻️ refactor: extract timeAgo to shared utility"
```

---

### Task 2: Create RecentBriefs component

**Files:**
- Create: `src/components/RecentBriefs.tsx`

**Step 1: Create the component**

Create `src/components/RecentBriefs.tsx`:

```tsx
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBriefs } from '@/lib/ipc';
import { timeAgo } from '@/lib/time';
import { getSourceColor } from './SourceBadge';
import type { BriefSummary } from '@/lib/ipc';

export function RecentBriefs() {
  const [briefs, setBriefs] = useState<BriefSummary[] | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    listBriefs(10)
      .then(setBriefs)
      .catch(() => setBriefs([]));
  }, []);

  // Don't render anything while loading or if no history
  if (!briefs || briefs.length === 0) return null;

  return (
    <div className="flex flex-col items-center mt-10 w-full" style={{ maxWidth: '360px' }}>
      <p
        className="font-mono text-center mb-3"
        style={{
          fontSize: '11px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
        }}
      >
        Recent
      </p>
      <div className="flex flex-col gap-1.5 w-full">
        {briefs.map((brief) => (
          <button
            key={brief.id}
            onClick={() => navigate(`/brief/${brief.ticketId}`)}
            className="flex items-center justify-between w-full px-4 py-3 rounded-md transition-colors"
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--ds-border)',
              cursor: 'pointer',
              textAlign: 'left',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--surface-hover)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--card-bg)';
            }}
          >
            <div className="flex items-center gap-3">
              {/* Source dots */}
              <div className="flex items-center gap-1">
                {(brief.sourcesUsed ?? []).map((source) => (
                  <span
                    key={source}
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: getSourceColor(source),
                      display: 'inline-block',
                    }}
                  />
                ))}
              </div>
              {/* Ticket ID */}
              <span
                className="font-mono"
                style={{
                  fontSize: '13px',
                  color: 'var(--ds-primary)',
                }}
              >
                {brief.ticketId}
              </span>
            </div>
            {/* Timestamp */}
            <span
              style={{
                fontSize: '11px',
                color: 'var(--ds-tertiary)',
              }}
            >
              {timeAgo(brief.generatedAt)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/components/RecentBriefs.tsx
git commit -m "✨ feat(history): add RecentBriefs component"
```

---

### Task 3: Integrate RecentBriefs into BriefView empty state

**Files:**
- Modify: `src/components/BriefView.tsx`

**Step 1: Add the import and component**

In `src/components/BriefView.tsx`:
- Add import: `import { RecentBriefs } from './RecentBriefs';`
- In the `!ticketId` empty state block, add `<RecentBriefs />` after the "or try with sample data" button, inside the `z-10` div (before its closing `</div>`):

```tsx
          </button>
          <RecentBriefs />
        </div>
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Manual test**

Run: `npm run dev`
- If you have cached briefs (from previous demo runs), the home screen should show them under "Recent"
- Click a recent brief — it should navigate and load instantly from cache
- If no cached briefs, the empty state should look unchanged (RecentBriefs renders nothing)

**Step 4: Commit**

```bash
git add src/components/BriefView.tsx
git commit -m "✨ feat(history): show recent briefs on empty state"
```
