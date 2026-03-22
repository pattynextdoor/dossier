import { useMemo } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface ActivityTimelineProps {
  result: PipelineResult;
}

/**
 * Compact activity timeline inspired by Linear's progress charts.
 * Shows one thin row per source with small dots for events,
 * all within a fixed, compact height.
 */
export function ActivityTimeline({ result }: ActivityTimelineProps) {
  const { lanes, startMs, endMs } = useMemo(() => {
    const laneMap = new Map<string, number[]>();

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

    for (const ev of result.reconciliation.unifiedTimeline) {
      const t = new Date(ev.date).getTime();
      if (isNaN(t)) continue;
      const src = ev.attribution.sourceType;
      const existing = laneMap.get(src) ?? [];
      existing.push(t);
      laneMap.set(src, existing);
    }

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

  const range = endMs - startMs || 1;
  const startLabel = new Date(startMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endLabel = new Date(endMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {lanes.map((lane) => {
        const color = getSourceColor(lane.source);
        return (
          <div key={lane.source} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Source label */}
            <span
              className="font-mono"
              style={{
                fontSize: '10px',
                color: 'var(--ds-tertiary)',
                width: '64px',
                flexShrink: 0,
                textAlign: 'right',
                textTransform: 'capitalize',
              }}
            >
              {lane.source}
            </span>

            {/* Track */}
            <div
              style={{
                flex: 1,
                position: 'relative',
                height: '16px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {/* Thin baseline */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: '1px',
                  background: 'var(--ds-border)',
                }}
              />
              {/* Event dots */}
              {lane.times.map((t, j) => {
                const pct = ((t - startMs) / range) * 100;
                return (
                  <div
                    key={j}
                    title={`${lane.source} - ${new Date(t).toLocaleDateString()}`}
                    style={{
                      position: 'absolute',
                      left: `${pct}%`,
                      width: '5px',
                      height: '5px',
                      borderRadius: '50%',
                      background: color,
                      transform: 'translateX(-50%)',
                      opacity: 0.9,
                    }}
                  />
                );
              })}
            </div>

            {/* Count */}
            <span
              className="font-mono"
              style={{
                fontSize: '10px',
                color: 'var(--ds-tertiary)',
                width: '20px',
                flexShrink: 0,
                textAlign: 'right',
              }}
            >
              {lane.times.length}
            </span>
          </div>
        );
      })}

      {/* Date range */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          paddingLeft: '72px',
          paddingRight: '28px',
        }}
      >
        <span className="font-mono" style={{ fontSize: '9px', color: 'var(--ds-tertiary)', opacity: 0.6 }}>
          {startLabel}
        </span>
        <span className="font-mono" style={{ fontSize: '9px', color: 'var(--ds-tertiary)', opacity: 0.6 }}>
          {endLabel}
        </span>
      </div>
    </div>
  );
}
