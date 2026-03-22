import { ActivityTimeline } from './ActivityTimeline';
import { RiskHeatmap } from './RiskHeatmap';
import { SourceRadar } from './SourceRadar';
import { StatsStrip } from './StatsStrip';
import type { PipelineResult } from '@/pipeline/types';

interface BriefDashboardProps {
  result: PipelineResult;
}

/**
 * Intelligence summary card — compact dashboard inspired by Linear/Vercel.
 * Three rows: stats, activity timeline, source bar + risk.
 */
export function BriefDashboard({ result }: BriefDashboardProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        background: 'var(--card-bg)',
        border: '1px solid var(--ds-border)',
        borderRadius: '8px',
        padding: '14px 16px',
        marginBottom: '24px',
      }}
    >
      {/* Header + Stats */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          className="font-mono"
          style={{
            fontSize: '10px',
            color: 'var(--ds-tertiary)',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
          }}
        >
          Intelligence Summary
        </span>
      </div>

      {/* Stats */}
      <StatsStrip result={result} />

      {/* Divider */}
      <div style={{ height: '1px', background: 'var(--ds-border)' }} />

      {/* Activity Timeline */}
      <ActivityTimeline result={result} />

      {/* Divider */}
      <div style={{ height: '1px', background: 'var(--ds-border)' }} />

      {/* Bottom row: Source distribution + Contradictions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
        <div style={{ flex: 1 }}>
          <SourceRadar result={result} />
        </div>
        <RiskHeatmap result={result} />
      </div>
    </div>
  );
}
