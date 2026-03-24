interface SectionLabelProps {
  children: React.ReactNode;
  count?: string;
  id?: string;
}

export function SectionLabel({ children, count, id }: SectionLabelProps) {
  return (
    <div
      id={id}
      style={{
        fontSize: '13px',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.1em',
        color: 'var(--ds-secondary)',
        marginBottom: '16px',
      }}
    >
      {children}
      {count && (
        <span
          style={{
            fontWeight: 400,
            fontSize: '11px',
            letterSpacing: '0',
            textTransform: 'none',
            marginLeft: '8px',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {count}
        </span>
      )}
    </div>
  );
}
