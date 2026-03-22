import { useState, useEffect } from 'react';

interface NavSection {
  id: string;
  label: string;
}

interface SectionNavProps {
  sections: NavSection[];
}

export function SectionNav({ sections }: SectionNavProps) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? '');

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: '-80px 0px -60% 0px', threshold: 0 },
    );

    for (const section of sections) {
      const el = document.getElementById(section.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sections]);

  const handleClick = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      className="hidden xl:flex flex-col gap-1 fixed"
      style={{
        top: '80px',
        left: 'max(64px, calc(50% + 24px - 480px))',
        width: '120px',
      }}
    >
      {sections.map((section) => (
        <button
          key={section.id}
          onClick={() => handleClick(section.id)}
          className="brief-nav-item text-left"
          data-active={activeId === section.id}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px 8px',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: activeId === section.id ? 500 : 400,
            color: activeId === section.id ? 'var(--ds-primary)' : 'var(--ds-tertiary)',
          }}
        >
          {section.label}
        </button>
      ))}
    </nav>
  );
}
