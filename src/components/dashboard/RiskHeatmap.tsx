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
