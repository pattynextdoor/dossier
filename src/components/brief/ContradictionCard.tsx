import type { BriefContradiction } from '@/pipeline/types';

interface ContradictionCardProps {
  contradiction: BriefContradiction;
}

const SEVERITY_COLORS: Record<string, string> = {
  high: '#ef4444',
  medium: 'var(--warning)',
  low: 'var(--ds-tertiary)',
};

export function ContradictionCard({ contradiction }: ContradictionCardProps) {
  const color = SEVERITY_COLORS[contradiction.severity] ?? 'var(--ds-tertiary)';

  return (
    <div
      className="rounded-md"
      style={{
        padding: '10px 12px',
        marginBottom: '6px',
        background: 'var(--card-bg)',
        border: '1px solid var(--ds-border)',
      }}
    >
      <div className="flex items-baseline gap-2" style={{ marginBottom: '8px' }}>
        <span
          style={{
            fontSize: '10px',
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            padding: '2px 6px',
            borderRadius: '3px',
            background: `${color}15`,
            color,
          }}
        >
          {contradiction.severity}
        </span>
        <span style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}>
          {contradiction.description}
        </span>
      </div>

      <div style={{ fontSize: '12px', color: 'var(--ds-secondary)', marginBottom: '4px', paddingLeft: '8px' }}>
        <span style={{ color: 'var(--ds-tertiary)' }}>{contradiction.factA.source}:</span>{' '}
        &ldquo;{contradiction.factA.claim}&rdquo;
      </div>

      <div style={{ fontSize: '12px', color: 'var(--ds-secondary)', marginBottom: contradiction.resolution ? '8px' : '0', paddingLeft: '8px' }}>
        <span style={{ color: 'var(--ds-tertiary)' }}>{contradiction.factB.source}:</span>{' '}
        &ldquo;{contradiction.factB.claim}&rdquo;
      </div>

      {contradiction.resolution && (
        <div style={{ fontSize: '12px', color: 'var(--ds-tertiary)', fontStyle: 'italic', paddingLeft: '8px' }}>
          Resolution: {contradiction.resolution}
        </div>
      )}
    </div>
  );
}
