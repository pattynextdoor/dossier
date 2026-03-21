import type { BriefBlocker } from '@/pipeline/types';

interface BlockerRowProps {
  blocker: BriefBlocker;
}

export function BlockerRow({ blocker }: BlockerRowProps) {
  return (
    <div
      className="brief-row flex items-start gap-2 rounded-md"
      style={{ padding: '8px', margin: '0 -8px' }}
    >
      <span style={{ color: '#ef4444', fontSize: '12px', marginTop: '2px', flexShrink: 0 }}>{'\u25CF'}</span>
      <div>
        <div style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}>
          {blocker.description}
        </div>
        {blocker.owner && (
          <div style={{ fontSize: '12px', color: 'var(--ds-tertiary)', marginTop: '2px' }}>
            Owner: {blocker.owner}
          </div>
        )}
      </div>
    </div>
  );
}
