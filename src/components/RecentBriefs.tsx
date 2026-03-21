import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBriefs } from '@/lib/ipc';
import { timeAgo } from '@/lib/time';
import { getSourceColor } from './SourceBadge';
import type { BriefSummary } from '@/lib/ipc';

export function RecentBriefs() {
  const [briefs, setBriefs] = useState<BriefSummary[] | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    listBriefs(10)
      .then(setBriefs)
      .catch(() => setBriefs([]));
  }, []);

  if (!briefs || briefs.length === 0) return null;

  return (
    <div className="flex flex-col items-center mt-10 w-full" style={{ maxWidth: '360px' }}>
      <p
        className="font-mono text-center mb-3"
        style={{
          fontSize: '11px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
        }}
      >
        Recent
      </p>
      <div className="flex flex-col gap-1.5 w-full">
        {briefs.map((brief) => (
          <button
            key={brief.id}
            onClick={() => navigate(`/brief/${brief.ticketId}`)}
            className="flex items-center justify-between w-full px-4 py-3 rounded-md transition-colors"
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--ds-border)',
              cursor: 'pointer',
              textAlign: 'left',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--surface-hover)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--card-bg)';
            }}
          >
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                {(brief.sourcesUsed ?? []).map((source) => (
                  <span
                    key={source}
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: getSourceColor(source),
                      display: 'inline-block',
                    }}
                  />
                ))}
              </div>
              <span
                className="font-mono"
                style={{
                  fontSize: '13px',
                  color: 'var(--ds-primary)',
                }}
              >
                {brief.ticketId}
              </span>
            </div>
            <span
              style={{
                fontSize: '11px',
                color: 'var(--ds-tertiary)',
              }}
            >
              {timeAgo(brief.generatedAt)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
