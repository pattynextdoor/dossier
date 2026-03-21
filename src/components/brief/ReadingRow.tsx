import type { BriefReadingItem } from '@/pipeline/types';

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

interface ReadingRowProps {
  item: BriefReadingItem;
  index: number;
}

export function ReadingRow({ item, index }: ReadingRowProps) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-start gap-2.5 rounded-md no-underline transition-colors"
      style={{
        padding: '10px 8px',
        margin: '0 -8px',
        textDecoration: 'none',
        cursor: 'pointer',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-hover)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      <span
        className="shrink-0 flex items-center justify-center"
        style={{
          width: '18px',
          height: '18px',
          fontSize: '14px',
          marginTop: '1px',
          color: getSourceIconColor(item.sourceType),
        }}
      >
        {SOURCE_ICONS[item.sourceType] ?? '\u2022'}
      </span>

      <div className="min-w-0">
        <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--ds-primary)' }}>
          {index + 1}. {item.title}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--ds-secondary)', marginTop: '2px' }}>
          {item.why}
        </div>
      </div>
    </a>
  );
}
