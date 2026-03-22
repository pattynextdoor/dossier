import { useMemo } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface ActivityTimelineProps {
  result: PipelineResult;
}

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

  const width = 100;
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
              <line
                x1={0}
                y1={y}
                x2={width}
                y2={y}
                stroke="var(--ds-border)"
                strokeWidth={0.5}
              />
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
