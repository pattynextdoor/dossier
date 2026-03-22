import type { CachedBrief } from '@/lib/ipc';

interface PeopleHeatmapProps {
  briefs: CachedBrief[];
}

const ACTIVITY_OPACITY: Record<string, number> = {
  high: 1,
  medium: 0.5,
  low: 0.25,
};

export function PeopleHeatmap({ briefs }: PeopleHeatmapProps) {
  const peopleMap = new Map<string, Map<string, string>>();

  for (const brief of briefs) {
    for (const person of brief.people) {
      if (!peopleMap.has(person.name)) {
        peopleMap.set(person.name, new Map());
      }
      peopleMap.get(person.name)!.set(brief.ticketId, person.activityLevel ?? 'low');
    }
  }

  const multiTicketPeople = Array.from(peopleMap.entries())
    .filter(([, tickets]) => tickets.size >= 2)
    .sort((a, b) => b[1].size - a[1].size);

  if (multiTicketPeople.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-md font-mono"
        style={{
          fontSize: '11px',
          color: 'var(--ds-tertiary)',
          padding: '24px',
          border: '1px solid var(--ds-border)',
          background: 'var(--card-bg)',
        }}
      >
        Compile more briefs to see cross-ticket people patterns
      </div>
    );
  }

  const ticketIds = [...new Set(briefs.map((b) => b.ticketId))];

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th
              style={{
                fontSize: '10px',
                color: 'var(--ds-tertiary)',
                fontFamily: 'var(--font-mono)',
                padding: '6px 8px',
                textAlign: 'left',
                borderBottom: '1px solid var(--ds-border)',
              }}
            >
              Person
            </th>
            {ticketIds.map((tid) => (
              <th
                key={tid}
                style={{
                  fontSize: '9px',
                  color: 'var(--ds-tertiary)',
                  fontFamily: 'var(--font-mono)',
                  padding: '6px 4px',
                  textAlign: 'center',
                  borderBottom: '1px solid var(--ds-border)',
                  maxWidth: '60px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={tid}
              >
                {tid}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {multiTicketPeople.map(([name, tickets]) => (
            <tr key={name}>
              <td
                style={{
                  fontSize: '12px',
                  color: 'var(--ds-primary)',
                  padding: '6px 8px',
                  fontFamily: 'var(--font-mono)',
                  borderBottom: '1px solid var(--ds-border)',
                  whiteSpace: 'nowrap',
                }}
              >
                {name}
              </td>
              {ticketIds.map((tid) => {
                const activity = tickets.get(tid);
                return (
                  <td
                    key={tid}
                    style={{
                      padding: '6px 4px',
                      textAlign: 'center',
                      borderBottom: '1px solid var(--ds-border)',
                    }}
                  >
                    {activity && (
                      <div
                        style={{
                          width: '14px',
                          height: '14px',
                          borderRadius: '3px',
                          background: 'var(--insight)',
                          opacity: ACTIVITY_OPACITY[activity] ?? 0.25,
                          margin: '0 auto',
                        }}
                        title={`${name} - ${tid}: ${activity}`}
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
