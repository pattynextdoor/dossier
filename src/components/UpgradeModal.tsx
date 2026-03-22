import { openUrl } from '@tauri-apps/plugin-opener';

interface UpgradeModalProps {
  used: number;
  limit: number;
  resetsAt: string;
  onDismiss: () => void;
}

export function UpgradeModal({ used, limit, resetsAt, onDismiss }: UpgradeModalProps) {
  const resetDate = new Date(resetsAt);
  const now = new Date();
  const daysUntilReset = Math.max(
    1,
    Math.ceil((resetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  );

  const handleUpgrade = () => {
    openUrl('https://usedossier.io/pro');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgba(2, 6, 23, 0.8)' }}
    >
      <div
        className="flex flex-col gap-4"
        style={{
          background: 'var(--card-bg)',
          border: '1px solid var(--ds-border)',
          borderRadius: '12px',
          padding: '32px',
          maxWidth: '400px',
          width: '100%',
        }}
      >
        <h2
          style={{
            fontSize: '16px',
            fontWeight: 600,
            color: 'var(--ds-primary)',
          }}
        >
          Monthly limit reached
        </h2>

        <p style={{ fontSize: '13px', color: 'var(--ds-secondary)', lineHeight: 1.6 }}>
          You've used {used} of {limit} briefs this month. Upgrade to Pro for
          unlimited briefs — $12/month.
        </p>

        <p style={{ fontSize: '12px', color: 'var(--ds-tertiary)' }}>
          Resets in {daysUntilReset} day{daysUntilReset !== 1 ? 's' : ''}.
        </p>

        <div className="flex gap-3 mt-2">
          <button
            onClick={handleUpgrade}
            className="flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors"
            style={{
              background: 'var(--insight)',
              color: '#020617',
            }}
          >
            Upgrade to Pro
          </button>
          <button
            onClick={onDismiss}
            className="flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors"
            style={{
              background: 'var(--surface-hover)',
              border: '1px solid var(--ds-border)',
              color: 'var(--ds-secondary)',
            }}
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
