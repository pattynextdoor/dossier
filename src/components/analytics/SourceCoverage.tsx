import { getSourceColor } from '../SourceBadge';
import type { CachedBrief } from '@/lib/ipc';

interface SourceCoverageProps {
  briefs: CachedBrief[];
}

export function SourceCoverage({ briefs }: SourceCoverageProps) {
  if (briefs.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {briefs.map((brief) => {
        const sources = brief.sourcesUsed ?? [];
        const total = sources.length || 1;

        return (
          <div key={brief.id} className="flex items-center gap-3">
            <span
              className="font-mono"
              style={{
                fontSize: '11px',
                color: 'var(--ds-tertiary)',
                width: '80px',
                flexShrink: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={brief.ticketId}
            >
              {brief.ticketId}
            </span>
            <div
              className="flex"
              style={{
                flex: 1,
                height: '12px',
                borderRadius: '2px',
                overflow: 'hidden',
              }}
            >
              {sources.map((source, i) => (
                <div
                  key={`${source}-${i}`}
                  style={{
                    flex: 1 / total,
                    background: getSourceColor(String(source)),
                    opacity: 0.8,
                  }}
                  title={String(source)}
                />
              ))}
              {sources.length === 0 && (
                <div
                  style={{
                    flex: 1,
                    background: 'var(--ds-border)',
                  }}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
