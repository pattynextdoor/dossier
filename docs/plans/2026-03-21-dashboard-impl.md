# Dashboard Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add per-ticket inline visualizations and a cross-ticket analytics page to surface patterns in compiled brief data.

**Architecture:** Per-ticket visualizations are pure SVG components receiving PipelineResult props, embedded in BriefContent. The analytics page is a new route that loads all cached briefs and renders interactive charts with Recharts. No backend changes.

**Tech Stack:** React, TypeScript, inline SVG, Recharts (analytics page only)

---

### Task 1: Install Recharts and create dashboard directory

**Files:**
- Create: `src/components/dashboard/` directory

**Step 1: Install Recharts**

Run: `npm install recharts`

**Step 2: Create the directory**

Run: `mkdir -p src/components/dashboard`

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "➕ build: add recharts for analytics dashboard"
```

---

### Task 2: Activity Timeline component

**Files:**
- Create: `src/components/dashboard/ActivityTimeline.tsx`

**Step 1: Create the component**

This is a horizontal SVG chart. Each source gets a lane (row). Dots are placed at timestamps from the brief's timeline events plus extraction chunk timestamps. The chart spans the full width of its container.

```tsx
import { useMemo } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface ActivityTimelineProps {
  result: PipelineResult;
}

export function ActivityTimeline({ result }: ActivityTimelineProps) {
  const { lanes, startMs, endMs } = useMemo(() => {
    const laneMap = new Map<string, number[]>();

    // Collect timestamps per source from extractions
    for (const ext of result.extractions) {
      const times: number[] = [];
      for (const ev of ext.facts.timeline) {
        const t = new Date(ev.date).getTime();
        if (!isNaN(t)) times.push(t);
      }
      if (times.length > 0) {
        laneMap.set(ext.sourceType, times);
      }
    }

    // Also use the brief's unified timeline
    for (const ev of result.reconciliation.unifiedTimeline) {
      const t = new Date(ev.date).getTime();
      if (isNaN(t)) continue;
      const src = ev.attribution.sourceType;
      const existing = laneMap.get(src) ?? [];
      existing.push(t);
      laneMap.set(src, existing);
    }

    // Deduplicate timestamps per lane
    const lanes = Array.from(laneMap.entries()).map(([source, times]) => ({
      source,
      times: [...new Set(times)].sort((a, b) => a - b),
    }));

    const allTimes = lanes.flatMap((l) => l.times);
    const startMs = allTimes.length > 0 ? Math.min(...allTimes) : 0;
    const endMs = allTimes.length > 0 ? Math.max(...allTimes) : 1;

    return { lanes, startMs, endMs };
  }, [result]);

  if (lanes.length === 0) return null;

  const width = 100; // percentage-based via viewBox
  const laneHeight = 20;
  const padding = 4;
  const height = lanes.length * laneHeight + padding * 2;
  const range = endMs - startMs || 1;

  const startLabel = new Date(startMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endLabel = new Date(endMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return (
    <div style={{ width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        preserveAspectRatio="none"
        style={{ display: 'block' }}
      >
        {lanes.map((lane, i) => {
          const y = padding + i * laneHeight + laneHeight / 2;
          const color = getSourceColor(lane.source);
          return (
            <g key={lane.source}>
              {/* Lane line */}
              <line
                x1={0}
                y1={y}
                x2={width}
                y2={y}
                stroke="var(--ds-border)"
                strokeWidth={0.5}
              />
              {/* Event dots */}
              {lane.times.map((t, j) => {
                const x = ((t - startMs) / range) * width;
                return (
                  <circle
                    key={j}
                    cx={x}
                    cy={y}
                    r={1.5}
                    fill={color}
                    opacity={0.9}
                  >
                    <title>
                      {lane.source} - {new Date(t).toLocaleDateString()}
                    </title>
                  </circle>
                );
              })}
              {/* Source label */}
              <text
                x={1}
                y={y - 4}
                fill="var(--ds-tertiary)"
                fontSize={3}
                fontFamily="var(--font-mono)"
              >
                {lane.source}
              </text>
            </g>
          );
        })}
      </svg>
      <div
        className="flex justify-between font-mono"
        style={{ fontSize: '10px', color: 'var(--ds-tertiary)', marginTop: '4px' }}
      >
        <span>{startLabel}</span>
        <span>{endLabel}</span>
      </div>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 3: Commit**

```bash
git add src/components/dashboard/ActivityTimeline.tsx
git commit -m "✨ feat(dashboard): add ActivityTimeline SVG component"
```

---

### Task 3: Risk Heatmap component

**Files:**
- Create: `src/components/dashboard/RiskHeatmap.tsx`

**Step 1: Create the component**

Renders colored blocks for contradictions and risks grouped by severity. Each block is a small rounded rectangle.

```tsx
import type { PipelineResult } from '@/pipeline/types';

interface RiskHeatmapProps {
  result: PipelineResult;
}

const SEVERITY_COLORS: Record<string, string> = {
  high: 'var(--destructive)',
  medium: 'var(--warning)',
  low: 'var(--ds-tertiary)',
};

export function RiskHeatmap({ result }: RiskHeatmapProps) {
  const contradictions = result.brief.contradictions ?? [];
  const hasItems = contradictions.length > 0;

  if (!hasItems) {
    return (
      <div
        className="flex items-center justify-center rounded-md"
        style={{
          background: 'rgba(34, 197, 94, 0.08)',
          border: '1px solid rgba(34, 197, 94, 0.2)',
          padding: '12px 16px',
          height: '100%',
          minHeight: '60px',
        }}
      >
        <span className="font-mono" style={{ fontSize: '11px', color: 'var(--success)' }}>
          No contradictions detected
        </span>
      </div>
    );
  }

  // Group by severity
  const groups = { high: 0, medium: 0, low: 0 };
  for (const c of contradictions) {
    if (c.severity in groups) {
      groups[c.severity as keyof typeof groups]++;
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" style={{ marginBottom: '8px' }}>
        {contradictions.map((c, i) => (
          <div
            key={i}
            style={{
              width: '14px',
              height: '14px',
              borderRadius: '3px',
              background: SEVERITY_COLORS[c.severity] ?? SEVERITY_COLORS.low,
              opacity: 0.85,
            }}
            title={c.description}
          />
        ))}
      </div>
      <div className="flex gap-3 font-mono" style={{ fontSize: '10px', color: 'var(--ds-tertiary)' }}>
        {groups.high > 0 && (
          <span style={{ color: 'var(--destructive)' }}>{groups.high} high</span>
        )}
        {groups.medium > 0 && (
          <span style={{ color: 'var(--warning)' }}>{groups.medium} med</span>
        )}
        {groups.low > 0 && (
          <span>{groups.low} low</span>
        )}
      </div>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 3: Commit**

```bash
git add src/components/dashboard/RiskHeatmap.tsx
git commit -m "✨ feat(dashboard): add RiskHeatmap component"
```

---

### Task 4: Source Radar donut component

**Files:**
- Create: `src/components/dashboard/SourceRadar.tsx`

**Step 1: Create the component**

A small donut chart showing chunk count per source. Pure SVG with arc paths.

```tsx
import { useMemo } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface SourceRadarProps {
  result: PipelineResult;
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = {
    x: cx + r * Math.cos(startAngle),
    y: cy + r * Math.sin(startAngle),
  };
  const end = {
    x: cx + r * Math.cos(endAngle),
    y: cy + r * Math.sin(endAngle),
  };
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

export function SourceRadar({ result }: SourceRadarProps) {
  const slices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ext of result.extractions) {
      counts.set(ext.sourceType, ext.facts.timeline.length + ext.facts.decisions.length + ext.facts.openQuestions.length + ext.facts.people.length);
    }
    // Fallback: use at least 1 per source so empty extractions still show
    for (const ext of result.extractions) {
      if ((counts.get(ext.sourceType) ?? 0) === 0) {
        counts.set(ext.sourceType, 1);
      }
    }
    const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
    return { counts, total };
  }, [result]);

  if (slices.total === 0) return null;

  const size = 64;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 28;
  const innerR = 18;
  const entries = Array.from(slices.counts.entries());

  let currentAngle = -Math.PI / 2;

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {entries.map(([source, count]) => {
          const sliceAngle = (count / slices.total) * Math.PI * 2;
          const startAngle = currentAngle;
          const endAngle = currentAngle + sliceAngle - 0.02; // small gap
          currentAngle += sliceAngle;

          if (entries.length === 1) {
            // Full circle for single source
            return (
              <g key={source}>
                <circle cx={cx} cy={cy} r={outerR} fill={getSourceColor(source)} opacity={0.8} />
                <circle cx={cx} cy={cy} r={innerR} fill="var(--card-bg)" />
              </g>
            );
          }

          const outerArc = describeArc(cx, cy, outerR, startAngle, endAngle);
          const innerArc = describeArc(cx, cy, innerR, endAngle, startAngle);

          const outerEnd = {
            x: cx + outerR * Math.cos(endAngle),
            y: cy + outerR * Math.sin(endAngle),
          };
          const innerStart = {
            x: cx + innerR * Math.cos(endAngle),
            y: cy + innerR * Math.sin(endAngle),
          };
          const innerEnd = {
            x: cx + innerR * Math.cos(startAngle),
            y: cy + innerR * Math.sin(startAngle),
          };

          const path = `${outerArc} L ${innerStart.x} ${innerStart.y} ${innerArc} L ${cx + outerR * Math.cos(startAngle)} ${cy + outerR * Math.sin(startAngle)} Z`;

          return (
            <path
              key={source}
              d={path}
              fill={getSourceColor(source)}
              opacity={0.8}
            >
              <title>{source}: {count} items</title>
            </path>
          );
        })}
        {/* Center count */}
        <text
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--ds-tertiary)"
          fontSize={10}
          fontFamily="var(--font-mono)"
        >
          {slices.total}
        </text>
      </svg>
      {/* Legend */}
      <div className="flex gap-2 mt-1">
        {entries.map(([source]) => (
          <div key={source} className="flex items-center gap-1">
            <span
              style={{
                width: '5px',
                height: '5px',
                borderRadius: '50%',
                background: getSourceColor(source),
                display: 'inline-block',
              }}
            />
            <span className="font-mono" style={{ fontSize: '9px', color: 'var(--ds-tertiary)' }}>
              {source}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 3: Commit**

```bash
git add src/components/dashboard/SourceRadar.tsx
git commit -m "✨ feat(dashboard): add SourceRadar donut chart component"
```

---

### Task 5: Stats Strip component

**Files:**
- Create: `src/components/dashboard/StatsStrip.tsx`

**Step 1: Create the component**

A horizontal row of key counts extracted from the structured brief.

```tsx
import type { PipelineResult } from '@/pipeline/types';

interface StatsStripProps {
  result: PipelineResult;
}

interface Stat {
  label: string;
  value: number;
  color?: string;
}

export function StatsStrip({ result }: StatsStripProps) {
  const brief = result.brief;

  const stats: Stat[] = [
    { label: 'decisions', value: brief.timeline.length },
    { label: 'questions', value: brief.openQuestions.length, color: 'var(--warning)' },
    { label: 'contradictions', value: brief.contradictions.length, color: brief.contradictions.length > 0 ? 'var(--destructive)' : undefined },
    { label: 'blockers', value: brief.blockers.length, color: brief.blockers.length > 0 ? 'var(--destructive)' : undefined },
    { label: 'people', value: brief.keyPeople.length },
    { label: 'sources', value: result.extractions.length },
  ];

  return (
    <div
      className="flex items-center justify-between font-mono"
      style={{ fontSize: '11px', color: 'var(--ds-tertiary)' }}
    >
      {stats.map((stat) => (
        <div key={stat.label} className="flex items-center gap-1.5">
          <span style={{ color: stat.color ?? 'var(--ds-primary)', fontSize: '14px', fontWeight: 500 }}>
            {stat.value}
          </span>
          <span>{stat.label}</span>
        </div>
      ))}
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 3: Commit**

```bash
git add src/components/dashboard/StatsStrip.tsx
git commit -m "✨ feat(dashboard): add StatsStrip counts component"
```

---

### Task 6: BriefDashboard wrapper and integration into BriefContent

**Files:**
- Create: `src/components/dashboard/BriefDashboard.tsx`
- Create: `src/components/dashboard/index.ts`
- Modify: `src/components/BriefContent.tsx`

**Step 1: Create the wrapper**

```tsx
import { ActivityTimeline } from './ActivityTimeline';
import { RiskHeatmap } from './RiskHeatmap';
import { SourceRadar } from './SourceRadar';
import { StatsStrip } from './StatsStrip';
import type { PipelineResult } from '@/pipeline/types';

interface BriefDashboardProps {
  result: PipelineResult;
}

export function BriefDashboard({ result }: BriefDashboardProps) {
  return (
    <div
      className="flex flex-col gap-4 rounded-lg"
      style={{
        background: 'var(--card-bg)',
        border: '1px solid var(--ds-border)',
        padding: '16px',
        marginBottom: '24px',
      }}
    >
      {/* Section label */}
      <p
        className="font-mono"
        style={{
          fontSize: '10px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
        }}
      >
        Intelligence Summary
      </p>

      {/* Row 1: Activity Timeline */}
      <ActivityTimeline result={result} />

      {/* Row 2: Risk Heatmap + Source Radar */}
      <div className="flex gap-4" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <RiskHeatmap result={result} />
        </div>
        <div style={{ flexShrink: 0 }}>
          <SourceRadar result={result} />
        </div>
      </div>

      {/* Row 3: Stats Strip */}
      <StatsStrip result={result} />
    </div>
  );
}
```

**Step 2: Create barrel export**

Create `src/components/dashboard/index.ts`:

```typescript
export { BriefDashboard } from './BriefDashboard';
```

**Step 3: Integrate into BriefContent**

In `src/components/BriefContent.tsx`, add `import { BriefDashboard } from './dashboard';` and render `<BriefDashboard result={result} />` between the header/generatedAt section and the Divider/Summary. Place it after the "Compiled X ago" span and before the `<Divider />`.

**Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 5: Commit**

```bash
git add src/components/dashboard/ src/components/BriefContent.tsx
git commit -m "✨ feat(dashboard): integrate per-ticket intelligence summary into brief"
```

---

### Task 7: Analytics page — HealthTable component

**Files:**
- Create: `src/components/analytics/HealthTable.tsx`

**Step 1: Create the component**

A sortable table of all cached briefs. Each row shows ticket ID, timestamp, sources, contradiction/question/blocker counts. Click to navigate.

```tsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { timeAgo } from '@/lib/time';
import { getSourceColor } from '../SourceBadge';
import type { CachedBrief } from '@/lib/ipc';

interface HealthTableProps {
  briefs: CachedBrief[];
}

type SortKey = 'ticketId' | 'generatedAt' | 'contradictions' | 'questions' | 'blockers';
type SortDir = 'asc' | 'desc';

function getContradictionCount(brief: CachedBrief): number {
  return brief.contradictions.length;
}

function getHighCount(brief: CachedBrief): number {
  return brief.contradictions.filter((c) => c.severity === 'high').length;
}

export function HealthTable({ briefs }: HealthTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('generatedAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const navigate = useNavigate();

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const sorted = [...briefs].sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    switch (sortKey) {
      case 'ticketId':
        return dir * a.ticketId.localeCompare(b.ticketId);
      case 'generatedAt':
        return dir * (new Date(a.generatedAt).getTime() - new Date(b.generatedAt).getTime());
      case 'contradictions':
        return dir * (getContradictionCount(a) - getContradictionCount(b));
      default:
        return 0;
    }
  });

  const headerStyle: React.CSSProperties = {
    fontSize: '10px',
    color: 'var(--ds-tertiary)',
    fontFamily: 'var(--font-mono)',
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    padding: '8px 12px',
    textAlign: 'left',
    cursor: 'pointer',
    userSelect: 'none',
    borderBottom: '1px solid var(--ds-border)',
  };

  const cellStyle: React.CSSProperties = {
    padding: '10px 12px',
    fontSize: '13px',
    borderBottom: '1px solid var(--ds-border)',
  };

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={headerStyle} onClick={() => toggleSort('ticketId')}>
              Ticket {sortKey === 'ticketId' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
            </th>
            <th style={headerStyle} onClick={() => toggleSort('generatedAt')}>
              Compiled {sortKey === 'generatedAt' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
            </th>
            <th style={headerStyle}>Sources</th>
            <th style={headerStyle} onClick={() => toggleSort('contradictions')}>
              Contradictions {sortKey === 'contradictions' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((brief) => (
            <tr
              key={brief.id}
              onClick={() => navigate(`/brief/${brief.ticketId}`)}
              style={{ cursor: 'pointer' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--surface-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              <td style={{ ...cellStyle, fontFamily: 'var(--font-mono)', color: 'var(--ds-primary)' }}>
                {brief.ticketId}
              </td>
              <td style={{ ...cellStyle, color: 'var(--ds-tertiary)', fontSize: '12px' }}>
                {timeAgo(brief.generatedAt)}
              </td>
              <td style={cellStyle}>
                <div className="flex gap-1">
                  {(brief.sourcesUsed ?? []).map((s) => (
                    <span
                      key={s}
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: getSourceColor(String(s)),
                        display: 'inline-block',
                      }}
                    />
                  ))}
                </div>
              </td>
              <td style={cellStyle}>
                <div className="flex gap-1">
                  {getHighCount(brief) > 0 && (
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '11px',
                        color: 'var(--destructive)',
                        background: 'rgba(239, 68, 68, 0.1)',
                        padding: '1px 6px',
                        borderRadius: '3px',
                      }}
                    >
                      {getHighCount(brief)} high
                    </span>
                  )}
                  {getContradictionCount(brief) - getHighCount(brief) > 0 && (
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '11px',
                        color: 'var(--warning)',
                        background: 'rgba(251, 191, 36, 0.1)',
                        padding: '1px 6px',
                        borderRadius: '3px',
                      }}
                    >
                      {getContradictionCount(brief) - getHighCount(brief)} other
                    </span>
                  )}
                  {getContradictionCount(brief) === 0 && (
                    <span className="font-mono" style={{ fontSize: '11px', color: 'var(--ds-tertiary)' }}>
                      --
                    </span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 3: Commit**

```bash
git add src/components/analytics/HealthTable.tsx
git commit -m "✨ feat(analytics): add sortable HealthTable component"
```

---

### Task 8: Analytics page — PeopleHeatmap component

**Files:**
- Create: `src/components/analytics/PeopleHeatmap.tsx`

**Step 1: Create the component**

Uses Recharts to render a grid of people x tickets. Cell color intensity maps to activity level.

```tsx
import type { CachedBrief } from '@/lib/ipc';

interface PeopleHeatmapProps {
  briefs: CachedBrief[];
}

const ACTIVITY_OPACITY: Record<string, number> = {
  high: 1,
  medium: 0.5,
  low: 0.25,
};

export function PeopleHeatmap({ briefs }: PeopleHeatmapProps) {
  // Build people -> ticket -> activity map
  const peopleMap = new Map<string, Map<string, string>>();

  for (const brief of briefs) {
    for (const person of brief.people) {
      if (!peopleMap.has(person.name)) {
        peopleMap.set(person.name, new Map());
      }
      peopleMap.get(person.name)!.set(brief.ticketId, person.activityLevel ?? 'low');
    }
  }

  // Only show people in 2+ briefs
  const multiTicketPeople = Array.from(peopleMap.entries())
    .filter(([, tickets]) => tickets.size >= 2)
    .sort((a, b) => b[1].size - a[1].size);

  if (multiTicketPeople.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-md font-mono"
        style={{
          fontSize: '11px',
          color: 'var(--ds-tertiary)',
          padding: '24px',
          border: '1px solid var(--ds-border)',
          background: 'var(--card-bg)',
        }}
      >
        Compile more briefs to see cross-ticket people patterns
      </div>
    );
  }

  const ticketIds = [...new Set(briefs.map((b) => b.ticketId))];

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th
              style={{
                fontSize: '10px',
                color: 'var(--ds-tertiary)',
                fontFamily: 'var(--font-mono)',
                padding: '6px 8px',
                textAlign: 'left',
                borderBottom: '1px solid var(--ds-border)',
              }}
            >
              Person
            </th>
            {ticketIds.map((tid) => (
              <th
                key={tid}
                style={{
                  fontSize: '9px',
                  color: 'var(--ds-tertiary)',
                  fontFamily: 'var(--font-mono)',
                  padding: '6px 4px',
                  textAlign: 'center',
                  borderBottom: '1px solid var(--ds-border)',
                  maxWidth: '60px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={tid}
              >
                {tid}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {multiTicketPeople.map(([name, tickets]) => (
            <tr key={name}>
              <td
                style={{
                  fontSize: '12px',
                  color: 'var(--ds-primary)',
                  padding: '6px 8px',
                  fontFamily: 'var(--font-mono)',
                  borderBottom: '1px solid var(--ds-border)',
                  whiteSpace: 'nowrap',
                }}
              >
                {name}
              </td>
              {ticketIds.map((tid) => {
                const activity = tickets.get(tid);
                return (
                  <td
                    key={tid}
                    style={{
                      padding: '6px 4px',
                      textAlign: 'center',
                      borderBottom: '1px solid var(--ds-border)',
                    }}
                  >
                    {activity && (
                      <div
                        style={{
                          width: '14px',
                          height: '14px',
                          borderRadius: '3px',
                          background: 'var(--insight)',
                          opacity: ACTIVITY_OPACITY[activity] ?? 0.25,
                          margin: '0 auto',
                        }}
                        title={`${name} - ${tid}: ${activity}`}
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 3: Commit**

```bash
git add src/components/analytics/PeopleHeatmap.tsx
git commit -m "✨ feat(analytics): add PeopleHeatmap cross-ticket component"
```

---

### Task 9: Analytics page — SourceCoverage component

**Files:**
- Create: `src/components/analytics/SourceCoverage.tsx`

**Step 1: Create the component**

Stacked horizontal bars showing source mix per ticket.

```tsx
import { getSourceColor } from '../SourceBadge';
import type { CachedBrief } from '@/lib/ipc';

interface SourceCoverageProps {
  briefs: CachedBrief[];
}

export function SourceCoverage({ briefs }: SourceCoverageProps) {
  if (briefs.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {briefs.map((brief) => {
        const sources = brief.sourcesUsed ?? [];
        const total = sources.length || 1;

        return (
          <div key={brief.id} className="flex items-center gap-3">
            <span
              className="font-mono"
              style={{
                fontSize: '11px',
                color: 'var(--ds-tertiary)',
                width: '80px',
                flexShrink: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={brief.ticketId}
            >
              {brief.ticketId}
            </span>
            <div
              className="flex"
              style={{
                flex: 1,
                height: '12px',
                borderRadius: '2px',
                overflow: 'hidden',
              }}
            >
              {sources.map((source, i) => (
                <div
                  key={`${source}-${i}`}
                  style={{
                    flex: 1 / total,
                    background: getSourceColor(String(source)),
                    opacity: 0.8,
                  }}
                  title={String(source)}
                />
              ))}
              {sources.length === 0 && (
                <div
                  style={{
                    flex: 1,
                    background: 'var(--ds-border)',
                  }}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 3: Commit**

```bash
git add src/components/analytics/SourceCoverage.tsx
git commit -m "✨ feat(analytics): add SourceCoverage stacked bars component"
```

---

### Task 10: Analytics page assembly and routing

**Files:**
- Create: `src/components/analytics/AnalyticsPage.tsx`
- Create: `src/components/analytics/index.ts`
- Modify: `src/App.tsx`

**Step 1: Create the analytics page**

```tsx
import { useState, useEffect } from 'react';
import { listBriefs, getBrief } from '@/lib/ipc';
import type { CachedBrief, BriefSummary } from '@/lib/ipc';
import { HealthTable } from './HealthTable';
import { PeopleHeatmap } from './PeopleHeatmap';
import { SourceCoverage } from './SourceCoverage';

export function AnalyticsPage() {
  const [briefs, setBriefs] = useState<CachedBrief[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadBriefs() {
      try {
        const summaries: BriefSummary[] = await listBriefs(50);
        const fullBriefs = await Promise.all(
          summaries.map((s) => getBrief(s.ticketId)),
        );
        setBriefs(fullBriefs.filter((b): b is CachedBrief => b !== null));
      } catch {
        setBriefs([]);
      } finally {
        setLoading(false);
      }
    }
    loadBriefs();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
        <p className="font-mono" style={{ fontSize: '13px', color: 'var(--ds-tertiary)' }}>
          Loading analytics...
        </p>
      </div>
    );
  }

  if (!briefs || briefs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '60vh' }}>
        <p className="font-mono" style={{ fontSize: '13px', color: 'var(--ds-tertiary)', letterSpacing: '0.05em' }}>
          No cached briefs yet
        </p>
        <p style={{ fontSize: '12px', color: 'var(--ds-tertiary)' }}>
          Compile a brief to start seeing analytics
        </p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '48px 24px 140px' }}>
      {/* Page header */}
      <p
        className="font-mono"
        style={{
          fontSize: '13px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: '32px',
        }}
      >
        Analytics
      </p>

      {/* Health table */}
      <div
        className="rounded-lg"
        style={{
          background: 'var(--card-bg)',
          border: '1px solid var(--ds-border)',
          padding: '16px',
          marginBottom: '24px',
        }}
      >
        <p
          className="font-mono"
          style={{
            fontSize: '10px',
            color: 'var(--ds-tertiary)',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            marginBottom: '12px',
          }}
        >
          Ticket Health
        </p>
        <HealthTable briefs={briefs} />
      </div>

      {/* Bottom row: People heatmap + Source coverage */}
      <div className="grid gap-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div
          className="rounded-lg"
          style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--ds-border)',
            padding: '16px',
          }}
        >
          <p
            className="font-mono"
            style={{
              fontSize: '10px',
              color: 'var(--ds-tertiary)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            People Across Tickets
          </p>
          <PeopleHeatmap briefs={briefs} />
        </div>

        <div
          className="rounded-lg"
          style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--ds-border)',
            padding: '16px',
          }}
        >
          <p
            className="font-mono"
            style={{
              fontSize: '10px',
              color: 'var(--ds-tertiary)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            Source Coverage
          </p>
          <SourceCoverage briefs={briefs} />
        </div>
      </div>
    </div>
  );
}
```

**Step 2: Create barrel export**

Create `src/components/analytics/index.ts`:

```typescript
export { AnalyticsPage } from './AnalyticsPage';
```

**Step 3: Add route and navigation**

In `src/App.tsx`:
- Import: `import { AnalyticsPage } from './components/analytics';`
- Add route: `<Route path="/analytics" element={<AnalyticsPage />} />`
- Add keyboard shortcut in the `useEffect` handler: Cmd+Shift+A navigates to `/analytics`

**Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

**Step 5: Commit**

```bash
git add src/components/analytics/ src/App.tsx
git commit -m "✨ feat(analytics): add cross-ticket analytics page with routing"
```
