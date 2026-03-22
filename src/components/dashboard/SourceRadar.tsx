import { useMemo } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface SourceRadarProps {
  result: PipelineResult;
}

/**
 * Horizontal stacked bar showing source distribution.
 * Linear-style: clean, minimal, with inline legend.
 */
export function SourceRadar({ result }: SourceRadarProps) {
  const { entries, total } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ext of result.extractions) {
      const count =
        ext.facts.timeline.length +
        ext.facts.decisions.length +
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
        {entries.map(([source, count]) => (
          <div
            key={source}
            style={{
              width: `${(count / total) * 100}%`,
              background: getSourceColor(source),
              opacity: 0.85,
            }}
          />
        ))}
      </div>

      {/* Inline legend */}
      <div style={{ display: 'flex', gap: '12px' }}>
        {entries.map(([source, count]) => (
          <div key={source} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: getSourceColor(source),
                flexShrink: 0,
              }}
            />
            <span className="font-mono" style={{ fontSize: '10px', color: 'var(--ds-tertiary)', textTransform: 'capitalize' }}>
              {source}
            </span>
            <span className="font-mono" style={{ fontSize: '10px', color: 'var(--ds-secondary)' }}>
              {count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
