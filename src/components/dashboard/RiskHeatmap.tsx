import type { PipelineResult } from '@/pipeline/types';

interface RiskHeatmapProps {
  result: PipelineResult;
}

const SEVERITY_COLORS: Record<string, string> = {
  high: 'var(--destructive)',
  medium: 'var(--warning)',
  low: 'var(--ds-tertiary)',
};

/**
 * Compact contradiction indicator.
 * Clean inline display instead of a heatmap grid.
 */
export function RiskHeatmap({ result }: RiskHeatmapProps) {
  const contradictions = result.brief.contradictions ?? [];

  if (contradictions.length === 0) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: 'var(--success)',
            flexShrink: 0,
          }}
        />
        <span className="font-mono" style={{ fontSize: '10px', color: 'var(--ds-tertiary)' }}>
          No contradictions
        </span>
      </div>
    );
  }

  const groups = { high: 0, medium: 0, low: 0 };
  for (const c of contradictions) {
    if (c.severity in groups) {
      groups[c.severity as keyof typeof groups]++;
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      {/* Severity dots */}
      <div style={{ display: 'flex', gap: '3px' }}>
        {contradictions.map((c, i) => (
          <div
            key={i}
            title={c.description}
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: SEVERITY_COLORS[c.severity] ?? SEVERITY_COLORS.low,
            }}
          />
        ))}
      </div>

      {/* Counts */}
      <div className="flex gap-2 font-mono" style={{ fontSize: '10px', color: 'var(--ds-tertiary)' }}>
        {groups.high > 0 && (
          <span style={{ color: 'var(--destructive)' }}>{groups.high} high</span>
        )}
        {groups.medium > 0 && (
          <span style={{ color: 'var(--warning)' }}>{groups.medium} med</span>
        )}
        {groups.low > 0 && <span>{groups.low} low</span>}
      </div>
    </div>
  );
}
