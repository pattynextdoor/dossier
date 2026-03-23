import { useMemo, useState } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface SourceRadarProps {
  result: PipelineResult;
}

/**
 * Horizontal stacked bar with animated entrance and hover highlighting.
 * Hovering a legend item brightens its bar segment and dims the rest.
 */
export function SourceRadar({ result }: SourceRadarProps) {
  const [hoveredSource, setHoveredSource] = useState<string | null>(null);

  const { entries, total } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ext of result.extractions) {
      const count =
        ext.facts.timeline.length +
        ext.facts.decisionPoints.length +
        ext.facts.openQuestions.length +
        ext.facts.people.length;
      counts.set(ext.sourceType, Math.max(count, 1));
    }
    const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
    return { entries: Array.from(counts.entries()), total };
  }, [result]);

  if (total === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <style>{`
        @keyframes bar-enter {
          from { transform: scaleX(0); }
          to   { transform: scaleX(1); }
        }
        .src-segment {
          transition: opacity 0.2s ease, filter 0.2s ease;
          transform-origin: left center;
          animation: bar-enter 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .src-legend-item {
          cursor: default;
          transition: opacity 0.15s ease;
        }
        .src-legend-dot {
          transition: transform 0.15s ease, box-shadow 0.2s ease;
        }
        .src-legend-item:hover .src-legend-dot {
          transform: scale(1.5);
        }
      `}</style>

      {/* Stacked bar */}
      <div
        style={{
          display: 'flex',
          height: '4px',
          borderRadius: '2px',
          overflow: 'hidden',
          background: 'var(--ds-border)',
        }}
      >
        {entries.map(([source, count], i) => {
          const isHovered = hoveredSource === source;
          const isDimmed = hoveredSource !== null && !isHovered;
          return (
            <div
              key={source}
              className="src-segment"
              onMouseEnter={() => setHoveredSource(source)}
              onMouseLeave={() => setHoveredSource(null)}
              style={{
                width: `${(count / total) * 100}%`,
                background: getSourceColor(source),
                opacity: isDimmed ? 0.3 : 0.85,
                filter: isHovered ? 'brightness(1.3)' : 'none',
                animationDelay: `${i * 60}ms`,
                cursor: 'default',
              }}
            />
          );
        })}
      </div>

      {/* Inline legend */}
      <div style={{ display: 'flex', gap: '12px' }}>
        {entries.map(([source, count]) => {
          const isHovered = hoveredSource === source;
          const isDimmed = hoveredSource !== null && !isHovered;
          const color = getSourceColor(source);
          return (
            <div
              key={source}
              className="src-legend-item"
              onMouseEnter={() => setHoveredSource(source)}
              onMouseLeave={() => setHoveredSource(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                opacity: isDimmed ? 0.4 : 1,
              }}
            >
              <span
                className="src-legend-dot"
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: color,
                  flexShrink: 0,
                  boxShadow: isHovered ? `0 0 6px 1px ${color}` : 'none',
                }}
              />
              <span
                className="font-mono"
                style={{
                  fontSize: '10px',
                  color: isHovered ? 'var(--ds-secondary)' : 'var(--ds-tertiary)',
                  textTransform: 'capitalize',
                  transition: 'color 0.15s ease',
                }}
              >
                {source}
              </span>
              <span
                className="font-mono"
                style={{
                  fontSize: '10px',
                  color: isHovered ? 'var(--ds-primary)' : 'var(--ds-secondary)',
                  transition: 'color 0.15s ease',
                }}
              >
                {count}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
