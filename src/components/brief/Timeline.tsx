import ReactMarkdown from 'react-markdown';
import type { BriefTimelineEvent } from '@/pipeline/types';

const SOURCE_ICONS: Record<string, string> = {
  jira: '\u25C6',
  github: '\u2442',
  slack: '#',
  confluence: '\u25C7',
  granola: '\u25CF',
  linear: '\u25C6',
};

function getSourceIconColor(sourceType: string): string {
  const colors: Record<string, string> = {
    jira: 'var(--jira)',
    github: 'var(--github)',
    slack: 'var(--slack)',
    confluence: 'var(--confluence)',
    granola: 'var(--granola)',
    linear: 'var(--linear)',
  };
  return colors[sourceType] ?? 'var(--ds-secondary)';
}

function formatDate(isoDate: string): string {
  const d = new Date(isoDate);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface TimelineProps {
  events: BriefTimelineEvent[];
}

export function Timeline({ events }: TimelineProps) {
  return (
    <div className="relative">
      {/* Vertical line */}
      <div
        style={{
          position: 'absolute',
          left: '7px',
          top: '8px',
          bottom: '8px',
          width: '1px',
          background: 'var(--ds-border)',
        }}
      />

      {events.map((event, i) => (
        <div
          key={i}
          className="brief-tl-item relative"
          style={{
            '--tl-color': getSourceIconColor(event.sourceType),
            paddingBottom: i === events.length - 1 ? '6px' : '24px',
          } as React.CSSProperties}
        >
          {/* Source icon */}
          <div
            style={{
              position: 'absolute',
              left: '8px',
              top: '8px',
              width: '15px',
              height: '15px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '9px',
              background: 'var(--bg)',
              zIndex: 1,
              borderRadius: '3px',
              color: getSourceIconColor(event.sourceType),
            }}
          >
            {SOURCE_ICONS[event.sourceType] ?? '\u2022'}
          </div>

          <div>
            {/* Date */}
            <div
              style={{
                fontSize: '11px',
                color: 'var(--ds-tertiary)',
                fontFamily: 'var(--font-mono)',
                marginBottom: '4px',
              }}
            >
              {formatDate(event.date)}
            </div>

            {/* Description */}
            <div style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}>
              <ReactMarkdown
                components={{
                  p: ({ children }) => <span>{children}</span>,
                  strong: ({ children }) => (
                    <strong style={{ color: 'var(--ds-primary)', fontWeight: 500 }}>
                      {children}
                    </strong>
                  ),
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: 'var(--jira)', textDecoration: 'underline', textUnderlineOffset: '2px' }}
                    >
                      {children}
                    </a>
                  ),
                }}
              >
                {event.description}
              </ReactMarkdown>
            </div>

            {/* Quote */}
            {event.quote && (
              <div
                style={{
                  marginTop: '8px',
                  padding: '8px 12px',
                  background: 'var(--card-bg)',
                  borderLeft: '2px solid var(--ds-border)',
                  borderRadius: '0 4px 4px 0',
                  fontSize: '13px',
                  color: 'var(--ds-secondary)',
                  fontStyle: 'italic',
                  lineHeight: 1.5,
                }}
              >
                &ldquo;{event.quote}&rdquo;
              </div>
            )}

            {/* Source attribution */}
            {event.sourceLabel && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '11px',
                  color: 'var(--ds-tertiary)',
                  marginTop: '6px',
                }}
              >
                {event.url ? (
                  <a
                    href={event.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-[var(--ds-secondary)]"
                    style={{ color: 'var(--ds-tertiary)', textDecoration: 'none' }}
                  >
                    {event.sourceLabel} &rarr;
                  </a>
                ) : (
                  <span>{event.sourceLabel}</span>
                )}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
