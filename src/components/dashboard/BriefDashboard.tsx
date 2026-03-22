import { ActivityTimeline } from './ActivityTimeline';
import { RiskHeatmap } from './RiskHeatmap';
import { SourceRadar } from './SourceRadar';
import { StatsStrip } from './StatsStrip';
import type { PipelineResult } from '@/pipeline/types';

interface BriefDashboardProps {
  result: PipelineResult;
}

export function BriefDashboard({ result }: BriefDashboardProps) {
  return (
    <div
      className="flex flex-col gap-4 rounded-lg"
      style={{
        background: 'var(--card-bg)',
        border: '1px solid var(--ds-border)',
        padding: '16px',
        marginBottom: '24px',
      }}
    >
      <p
        className="font-mono"
        style={{
          fontSize: '10px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
        }}
      >
        Intelligence Summary
      </p>

      {/* Row 1: Activity Timeline */}
      <ActivityTimeline result={result} />

      {/* Row 2: Risk Heatmap + Source Radar */}
      <div className="flex gap-4" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <RiskHeatmap result={result} />
        </div>
        <div style={{ flexShrink: 0 }}>
          <SourceRadar result={result} />
        </div>
      </div>

      {/* Row 3: Stats Strip */}
      <StatsStrip result={result} />
    </div>
  );
}
