import { useState } from 'react';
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
 * Compact contradiction indicator with staggered dot entrance,
 * hover-to-reveal description tooltip, and glow on hover.
 */
export function RiskHeatmap({ result }: RiskHeatmapProps) {
  const contradictions = result.brief.contradictions ?? [];
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (contradictions.length === 0) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <style>{`
          @keyframes success-pulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.4); }
            50%      { box-shadow: 0 0 6px 2px rgba(34, 197, 94, 0.15); }
          }
        `}</style>
        <span
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: 'var(--success)',
            flexShrink: 0,
            animation: 'success-pulse 2s ease-in-out infinite',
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
    <div style={{ position: 'relative' }}>
      <style>{`
        @keyframes risk-dot-enter {
          from { transform: scale(0); opacity: 0; }
          to   { transform: scale(1); opacity: 1; }
        }
        @keyframes risk-tooltip-enter {
          from { opacity: 0; transform: translateY(2px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .risk-dot {
          transition: transform 0.15s ease, box-shadow 0.2s ease;
          cursor: default;
        }
        .risk-dot:hover {
          transform: scale(1.6) !important;
        }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {/* Severity dots */}
        <div style={{ display: 'flex', gap: '3px' }}>
          {contradictions.map((c, i) => {
            const color = SEVERITY_COLORS[c.severity] ?? SEVERITY_COLORS.low;
            const isHovered = hoveredIdx === i;
            return (
              <div
                key={i}
                className="risk-dot"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: color,
                  animation: `risk-dot-enter 0.3s ease both`,
                  animationDelay: `${i * 50}ms`,
                  boxShadow: isHovered ? `0 0 8px 2px ${color === 'var(--destructive)' ? 'rgba(239, 68, 68, 0.5)' : color === 'var(--warning)' ? 'rgba(251, 191, 36, 0.5)' : 'rgba(85, 85, 85, 0.5)'}` : 'none',
                }}
              />
            );
          })}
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

      {/* Tooltip */}
      {hoveredIdx !== null && contradictions[hoveredIdx] && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            right: 0,
            marginBottom: '8px',
            background: '#111318',
            border: '1px solid var(--ds-border)',
            borderRadius: '6px',
            padding: '6px 10px',
            pointerEvents: 'none',
            zIndex: 10,
            maxWidth: '240px',
            animation: 'risk-tooltip-enter 0.15s ease both',
          }}
        >
          <span className="font-mono" style={{ fontSize: '10px', color: 'var(--ds-body)', lineHeight: 1.4 }}>
            {contradictions[hoveredIdx].description}
          </span>
        </div>
      )}
    </div>
  );
}
