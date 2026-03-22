import type { PipelineResult } from '@/pipeline/types';

interface StatsStripProps {
  result: PipelineResult;
}

interface Stat {
  label: string;
  value: number;
  color?: string;
}

/**
 * Compact stats row with tabular numbers.
 * Vercel-style: value and label tightly paired, muted palette.
 */
export function StatsStrip({ result }: StatsStripProps) {
  const brief = result.brief;

  const stats: Stat[] = [
    { label: 'decisions', value: brief.timeline.length },
    { label: 'questions', value: brief.openQuestions.length, color: 'var(--warning)' },
    {
      label: 'contradictions',
      value: brief.contradictions.length,
      color: brief.contradictions.length > 0 ? 'var(--destructive)' : undefined,
    },
    {
      label: 'blockers',
      value: brief.blockers.length,
      color: brief.blockers.length > 0 ? 'var(--destructive)' : undefined,
    },
    { label: 'people', value: brief.keyPeople.length },
    { label: 'sources', value: result.extractions.length },
  ];

  return (
    <div
      style={{
        display: 'flex',
        gap: '16px',
        flexWrap: 'wrap',
      }}
    >
      {stats.map((stat) => (
        <div key={stat.label} style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
          <span
            className="font-mono"
            style={{
              fontSize: '13px',
              fontWeight: 500,
              color: stat.color ?? 'var(--ds-primary)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {stat.value}
          </span>
          <span
            className="font-mono"
            style={{ fontSize: '10px', color: 'var(--ds-tertiary)' }}
          >
            {stat.label}
          </span>
        </div>
      ))}
    </div>
  );
}
