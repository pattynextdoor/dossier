# Enhanced Loading UX Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the static loading stage message with a progress bar and typewriter-style log that keeps users engaged during the 60+ second LLM pipeline.

**Architecture:** All changes are in `BriefLoading.tsx` and `index.css`. The existing `stage` prop drives both a progress bar (mapped to percentages per pipeline stage) and a typewriter log (stage-driven lines + timed flavor filler). No changes to hooks, pipeline, or props.

**Tech Stack:** React, TypeScript, CSS animations, Tailwind

---

### Task 1: Add progress bar CSS and shimmer animation

**Files:**
- Modify: `src/index.css:118-122` (add after existing dossier-pulse keyframe)

**Step 1: Add the CSS keyframes and styles**

Add these keyframes after the existing `dossier-pulse` keyframe at the bottom of `src/index.css`:

```css
/* Progress bar shimmer */
@keyframes progress-shimmer {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(100%); }
}

/* Typewriter cursor blink */
@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}
```

**Step 2: Verify no syntax errors**

Run: `npx tsc --noEmit 2>&1 | head -5`
Expected: No CSS-related errors

**Step 3: Commit**

```bash
git add src/index.css
git commit -m "💄 style(loading): add progress bar shimmer and cursor blink keyframes"
```

---

### Task 2: Extract progress mapping and flavor lines into constants

**Files:**
- Modify: `src/components/BriefLoading.tsx`

**Step 1: Add progress mapping and flavor lines constants**

Add these constants after the existing `STAGE_MESSAGES` object in `BriefLoading.tsx` (around line 36):

```typescript
/** Maps pipeline stage strings to progress bar percentage (0-100). */
function getStageProgress(stage: string, sourceCount: number): number {
  if (stage === 'initializing') return 5;

  if (stage.startsWith('fetching:')) {
    // Split 10-20% range evenly across sources
    return 10 + Math.min(10, 10 / Math.max(sourceCount, 1));
  }

  if (stage === 'preprocessing') return 25;

  if (stage.startsWith('extracting:')) {
    // Split 30-60% range evenly across sources
    return 30 + Math.min(30, 30 / Math.max(sourceCount, 1));
  }

  if (stage === 'reconciling') return 70;
  if (stage === 'generating') return 90;

  return 0;
}

/** Stage-driven log lines triggered by stage prop changes. */
const STAGE_LOG_LINES: Record<string, string> = {
  initializing: '> INITIALIZING SECURE BRIEFING PROTOCOL...',
  'fetching:jira': '> ESTABLISHING CONTACT... Jira',
  'fetching:github': '> ESTABLISHING CONTACT... GitHub',
  'fetching:slack': '> ESTABLISHING CONTACT... Slack',
  preprocessing: '> ALL SOURCES ACQUIRED. Preparing extraction...',
  'extracting:jira': '> RUNNING EXTRACTION PROTOCOL... Jira',
  'extracting:github': '> RUNNING EXTRACTION PROTOCOL... GitHub',
  'extracting:slack': '> RUNNING EXTRACTION PROTOCOL... Slack',
  reconciling: '> CROSS-REFERENCING INTELLIGENCE...',
  generating: '> COMPILING FINAL DOSSIER...',
};

/** Flavor filler lines shown between stage changes to keep things alive. */
const FLAVOR_LINES = [
  '> Scanning commit history for anomalies...',
  '> Checking for contradictions in the record...',
  '> Correlating timestamps across sources...',
  '> Verifying personnel identities...',
  '> Analyzing discussion sentiment...',
  '> Cross-checking review approvals...',
  '> Mapping stakeholder connections...',
  '> Evaluating priority signals...',
  '> Parsing technical specifications...',
  '> Reviewing decision audit trail...',
  '> Indexing related discussions...',
  '> Assessing implementation risk factors...',
  '> Triangulating status reports...',
  '> Decoding architectural decisions...',
  '> Cataloging open questions...',
];
```

**Step 2: Remove the old `getStageMessage` function and `STAGE_MESSAGES` constant**

Delete lines 25-40 (the `STAGE_MESSAGES` record and `getStageMessage` function). These are replaced by the new constants above.

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit 2>&1 | head -10`
Expected: Errors about the removed `getStageMessage` call in the JSX (that's fine, we'll fix in Task 3)

**Step 4: Commit**

```bash
git add src/components/BriefLoading.tsx
git commit -m "♻️ refactor(loading): replace stage messages with progress mapping and log line constants"
```

---

### Task 3: Implement progress bar and typewriter log in BriefLoading

This is the main task. Replace the static stage message with the progress bar and typewriter log.

**Files:**
- Modify: `src/components/BriefLoading.tsx`

**Step 1: Add React imports and internal state**

At the top of `BriefLoading.tsx`, update the React import:

```typescript
import { useState, useEffect, useRef } from 'react';
```

**Step 2: Rewrite the BriefLoading component body**

Replace the entire `BriefLoading` function with:

```tsx
export function BriefLoading({ ticketId, stage, sources }: BriefLoadingProps) {
  const [logLines, setLogLines] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [typingLine, setTypingLine] = useState('');
  const [typingIndex, setTypingIndex] = useState(0);
  const flavorIndexRef = useRef(0);
  const flavorOrderRef = useRef<number[]>([]);
  const lastStageRef = useRef('');

  // Initialize shuffled flavor order once
  useEffect(() => {
    const indices = Array.from({ length: FLAVOR_LINES.length }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    flavorOrderRef.current = indices;
  }, []);

  // Update progress when stage changes
  useEffect(() => {
    setProgress(getStageProgress(stage, sources.length));
  }, [stage, sources.length]);

  // Add stage-driven log line when stage changes
  useEffect(() => {
    if (stage && stage !== lastStageRef.current) {
      lastStageRef.current = stage;
      const line = STAGE_LOG_LINES[stage];
      if (line) {
        setTypingLine(line);
        setTypingIndex(0);
      }
    }
  }, [stage]);

  // Typewriter effect: type out current line character by character
  useEffect(() => {
    if (!typingLine || typingIndex >= typingLine.length) {
      if (typingLine && typingIndex >= typingLine.length) {
        // Line is fully typed — commit it to the log
        setLogLines((prev) => [...prev.slice(-4), typingLine]);
        setTypingLine('');
        setTypingIndex(0);
      }
      return;
    }

    const timer = setTimeout(() => {
      setTypingIndex((i) => i + 1);
    }, 25);

    return () => clearTimeout(timer);
  }, [typingLine, typingIndex]);

  // Flavor line interval — add filler lines every 3-4s during long waits
  useEffect(() => {
    const interval = setInterval(() => {
      // Only add flavor if we're not currently typing something
      if (typingLine) return;

      const order = flavorOrderRef.current;
      if (flavorIndexRef.current >= order.length) return; // exhausted

      const nextFlavor = FLAVOR_LINES[order[flavorIndexRef.current]];
      flavorIndexRef.current += 1;

      setTypingLine(nextFlavor);
      setTypingIndex(0);
    }, 3500);

    return () => clearInterval(interval);
  }, [typingLine]);

  const visibleTyping = typingLine.slice(0, typingIndex);

  return (
    <div className="flex flex-col items-center justify-center gap-6" style={{ minHeight: "60vh" }}>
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
      <p
        className="font-mono text-center"
        style={{
          fontSize: "13px",
          color: "var(--ds-tertiary)",
          letterSpacing: "0.05em",
        }}
      >
        DOSSIER: {ticketId}
      </p>

      {/* Progress bar */}
      <div
        style={{
          width: "320px",
          maxWidth: "100%",
          height: "2px",
          background: "var(--ds-border)",
          borderRadius: "1px",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progress}%`,
            background: "var(--ds-secondary)",
            borderRadius: "1px",
            transition: "width 500ms ease",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {/* Shimmer overlay */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)",
              animation: "progress-shimmer 2s ease-in-out infinite",
            }}
          />
        </div>
      </div>

      {/* Typewriter log */}
      <div
        className="font-mono"
        style={{
          width: "380px",
          maxWidth: "100%",
          minHeight: "100px",
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          fontSize: "11px",
          color: "var(--ds-tertiary)",
          lineHeight: 1.6,
        }}
      >
        {logLines.map((line, i) => (
          <div
            key={`${i}-${line}`}
            style={{
              opacity: Math.max(0.3, (i + 1) / logLines.length),
              transition: "opacity 300ms ease",
            }}
          >
            {line}
          </div>
        ))}
        {visibleTyping && (
          <div style={{ opacity: 1 }}>
            {visibleTyping}
            <span style={{ animation: "cursor-blink 1s step-end infinite" }}>_</span>
          </div>
        )}
      </div>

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

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 4: Manual test**

Run: `npm run dev`
Navigate to the app, click "or try with sample data" to trigger the demo mode pipeline. Verify:
- Progress bar appears and fills across stages
- Typewriter lines appear with character-by-character typing
- Flavor lines appear during long LLM waits
- Source badges still show below
- Blinking cursor appears on the currently-typing line

**Step 5: Commit**

```bash
git add src/components/BriefLoading.tsx
git commit -m "✨ feat(loading): add progress bar and typewriter log to BriefLoading"
```

---

### Task 4: Improve progress tracking for multiple sources

The `getStageProgress` function in Task 2 doesn't track _which_ sources have been processed. We need cumulative progress as each source completes.

**Files:**
- Modify: `src/components/BriefLoading.tsx`

**Step 1: Replace `getStageProgress` with a smarter version**

Replace the `getStageProgress` function with one that accepts a `completedStages` set so it can track cumulative progress through multiple fetching/extraction stages:

```typescript
/** Derive progress percentage from the full history of stages seen. */
function getStageProgress(stage: string, stageHistory: string[]): number {
  // Count sources in each phase
  const fetchCount = stageHistory.filter((s) => s.startsWith('fetching:')).length;
  const extractCount = stageHistory.filter((s) => s.startsWith('extracting:')).length;

  if (stage === 'generating') return 90;
  if (stage === 'reconciling') return 70;
  if (stage.startsWith('extracting:')) return 30 + Math.min(30, extractCount * 15);
  if (stage === 'preprocessing') return 25;
  if (stage.startsWith('fetching:')) return 10 + Math.min(10, fetchCount * 5);
  if (stage === 'initializing') return 5;

  return 0;
}
```

**Step 2: Track stage history in component state**

Add a `stageHistory` state and update the progress effect:

```typescript
const [stageHistory, setStageHistory] = useState<string[]>([]);

// In the stage change effect:
useEffect(() => {
  if (stage && stage !== lastStageRef.current) {
    lastStageRef.current = stage;
    setStageHistory((prev) => [...prev, stage]);
    setProgress(getStageProgress(stage, [...stageHistory, stage]));

    const line = STAGE_LOG_LINES[stage];
    if (line) {
      setTypingLine(line);
      setTypingIndex(0);
    }
  }
}, [stage]);
```

Remove the separate `setProgress` effect from Task 3 (the one that only watches `stage` and `sources.length`).

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add src/components/BriefLoading.tsx
git commit -m "✨ feat(loading): improve progress tracking with cumulative stage history"
```
