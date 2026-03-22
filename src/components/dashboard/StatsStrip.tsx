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
