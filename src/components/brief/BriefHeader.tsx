import { SourceBadge, getSourceColor } from '../SourceBadge';
import type { BriefMeta } from '@/pipeline/types';
import type { SourceType } from '@/types/sources';

const SOURCE_NAMES: Record<string, string> = {
  jira: 'Jira',
  github: 'GitHub',
  slack: 'Slack',
  confluence: 'Confluence',
  granola: 'Granola',
  linear: 'Linear',
};

interface BriefHeaderProps {
  ticketId: string;
  ticketTitle: string;
  meta: BriefMeta[];
  sourcesUsed: SourceType[];
  generatedAt: string;
  tokenCount: number;
  generationTimeSec: number;
}

function formatTimeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function BriefHeader({
  ticketId,
  ticketTitle,
  meta,
  sourcesUsed,
  generatedAt,
  tokenCount,
  generationTimeSec,
}: BriefHeaderProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* Generation bar */}
      <div
        className="flex items-center gap-2"
        style={{
          fontSize: '11px',
          fontFamily: 'var(--font-mono)',
          color: 'var(--ds-tertiary)',
          marginBottom: '12px',
        }}
      >
        <span
          className="brief-gen-dot"
          style={{
            width: '5px',
            height: '5px',
            borderRadius: '50%',
            background: 'var(--success)',
            display: 'inline-block',
          }}
        />
        <span>Generated {formatTimeAgo(generatedAt)}</span>
        <span style={{ margin: '0 2px' }}>&middot;</span>
        <span>{tokenCount.toLocaleString()} tokens</span>
        <span style={{ margin: '0 2px' }}>&middot;</span>
        <span>{generationTimeSec.toFixed(1)}s</span>
        <div className="ml-auto flex gap-2">
          {sourcesUsed.map((src) => (
            <span key={src} className="inline-flex items-center gap-1" style={{ color: getSourceColor(src), fontSize: '10px' }}>
              <span>&#x2713;</span>
              <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                {SOURCE_NAMES[src] ?? src}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Ticket badge */}
      <div
        className="inline-flex items-center gap-1.5"
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '13px',
          fontWeight: 500,
          color: 'var(--jira)',
        }}
      >
        <span
          style={{
            width: '7px',
            height: '7px',
            background: 'var(--jira)',
            borderRadius: '2px',
            opacity: 0.6,
          }}
        />
        {ticketId}
      </div>

      {/* Title */}
      <h1
        style={{
          fontSize: '28px',
          fontWeight: 600,
          letterSpacing: '-0.04em',
          lineHeight: 1.15,
          color: 'var(--ds-primary)',
          marginBottom: '4px',
        }}
      >
        {ticketTitle}
      </h1>

      {/* Meta chips */}
      {meta.length > 0 && (
        <div className="flex flex-wrap items-center" style={{ marginBottom: '4px', gap: '6px' }}>
          {meta.map((m, i) => (
            <span key={m.label} className="inline-flex items-center">
              {i > 0 && (
                <span style={{ color: 'var(--ds-border)', margin: '0 8px 0 2px', fontSize: '10px' }}>·</span>
              )}
              <span className="inline-flex items-center gap-1.5" style={{ fontSize: '12px', padding: '3px 0' }}>
                <span style={{ color: 'var(--ds-tertiary)' }}>{m.label}</span>
                {m.label === 'Status' ? (
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      padding: '2px 6px',
                      borderRadius: '3px',
                      background: 'rgba(76, 154, 255, 0.08)',
                      color: 'var(--jira)',
                    }}
                  >
                    {m.value}
                  </span>
                ) : (
                  <span style={{ color: 'var(--ds-secondary)' }}>{m.value}</span>
                )}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Source badges */}
      <div className="flex items-center gap-2 flex-wrap">
        {sourcesUsed.map((src) => (
          <SourceBadge
            key={src}
            name={SOURCE_NAMES[src] ?? src}
            color={getSourceColor(src)}
            status="done"
          />
        ))}
      </div>
    </div>
  );
}
