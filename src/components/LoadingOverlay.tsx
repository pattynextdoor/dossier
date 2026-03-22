interface LoadingOverlayProps {
  ticketId: string;
  stage: string;
}

const STAGE_LABELS: Record<string, string> = {
  initializing: 'Initializing...',
  'fetching:jira': 'Fetching from Jira...',
  'fetching:github': 'Fetching from GitHub...',
  'fetching:slack': 'Fetching from Slack...',
  'fetching:confluence': 'Fetching from Confluence...',
  'fetching:linear': 'Fetching from Linear...',
  'fetching:granola': 'Fetching from Granola...',
  preprocessing: 'Preparing extraction...',
  'extracting:jira': 'Extracting from Jira...',
  'extracting:github': 'Extracting from GitHub...',
  'extracting:slack': 'Extracting from Slack...',
  'extracting:confluence': 'Extracting from Confluence...',
  'extracting:linear': 'Extracting from Linear...',
  'extracting:granola': 'Extracting from Granola...',
  reconciling: 'Cross-referencing intelligence...',
  generating: 'Compiling dossier...',
  completing: 'Complete.',
};

export function LoadingOverlay({ ticketId, stage }: LoadingOverlayProps) {
  const label = STAGE_LABELS[stage] ?? stage;

  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center z-10"
      style={{ pointerEvents: 'none' }}
    >
      <p
        className="font-mono"
        style={{
          fontSize: '13px',
          color: 'var(--ds-tertiary)',
          letterSpacing: '0.05em',
          marginBottom: '12px',
        }}
      >
        DOSSIER: {ticketId}
      </p>
      <p
        className="font-mono"
        style={{
          fontSize: '11px',
          color: 'var(--ds-tertiary)',
          transition: 'opacity 300ms ease',
        }}
      >
        {label}
      </p>
    </div>
  );
}
