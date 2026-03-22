import { useState, useEffect } from 'react';
import { listBriefs, getBrief } from '@/lib/ipc';
import type { CachedBrief, BriefSummary } from '@/lib/ipc';
import { HealthTable } from './HealthTable';
import { PeopleHeatmap } from './PeopleHeatmap';
import { SourceCoverage } from './SourceCoverage';

export function AnalyticsPage() {
  const [briefs, setBriefs] = useState<CachedBrief[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadBriefs() {
      try {
        const summaries: BriefSummary[] = await listBriefs(50);
        const fullBriefs = await Promise.all(
          summaries.map((s) => getBrief(s.ticketId)),
        );
        setBriefs(fullBriefs.filter((b): b is CachedBrief => b !== null));
      } catch {
        setBriefs([]);
      } finally {
        setLoading(false);
      }
    }
    loadBriefs();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
        <p className="font-mono" style={{ fontSize: '13px', color: 'var(--ds-tertiary)' }}>
          Loading analytics...
        </p>
      </div>
    );
  }

  if (!briefs || briefs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ minHeight: '60vh' }}>
        <p className="font-mono" style={{ fontSize: '13px', color: 'var(--ds-tertiary)', letterSpacing: '0.05em' }}>
          No cached briefs yet
        </p>
        <p style={{ fontSize: '12px', color: 'var(--ds-tertiary)' }}>
          Compile a brief to start seeing analytics
        </p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '48px 24px 140px' }}>
      <p
        className="font-mono"
        style={{
          fontSize: '13px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: '32px',
        }}
      >
        Analytics
      </p>

      <div
        className="rounded-lg"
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
            marginBottom: '12px',
          }}
        >
          Ticket Health
        </p>
        <HealthTable briefs={briefs} />
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div
          className="rounded-lg"
          style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--ds-border)',
            padding: '16px',
          }}
        >
          <p
            className="font-mono"
            style={{
              fontSize: '10px',
              color: 'var(--ds-tertiary)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            People Across Tickets
          </p>
          <PeopleHeatmap briefs={briefs} />
        </div>

        <div
          className="rounded-lg"
          style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--ds-border)',
            padding: '16px',
          }}
        >
          <p
            className="font-mono"
            style={{
              fontSize: '10px',
              color: 'var(--ds-tertiary)',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '12px',
            }}
          >
            Source Coverage
          </p>
          <SourceCoverage briefs={briefs} />
        </div>
      </div>
    </div>
  );
}
