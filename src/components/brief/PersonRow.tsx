import type { BriefPerson } from '@/pipeline/types';

interface PersonRowProps {
  person: BriefPerson;
}

export function PersonRow({ person }: PersonRowProps) {
  return (
    <div
      className="flex items-start gap-2.5 rounded-md transition-colors"
      style={{
        padding: '10px 8px',
        margin: '0 -8px',
        cursor: 'default',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-hover)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      {/* Avatar */}
      <div
        className="flex items-center justify-center shrink-0"
        style={{
          width: '28px',
          height: '28px',
          borderRadius: '50%',
          fontSize: '11px',
          fontWeight: 600,
          background: '#111318',
          color: 'var(--ds-secondary)',
          marginTop: '1px',
        }}
      >
        {person.initials}
      </div>

      <div>
        <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--ds-primary)' }}>
          {person.name}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--ds-secondary)', marginTop: '1px' }}>
          {person.role}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--ds-tertiary)', marginTop: '2px' }}>
          {person.context}
        </div>
      </div>
    </div>
  );
}
