import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { timeAgo } from '@/lib/time';
import { getSourceColor } from '../SourceBadge';
import type { CachedBrief } from '@/lib/ipc';

interface HealthTableProps {
  briefs: CachedBrief[];
}

type SortKey = 'ticketId' | 'generatedAt' | 'contradictions';
type SortDir = 'asc' | 'desc';

function getContradictionCount(brief: CachedBrief): number {
  return brief.contradictions.length;
}

function getHighCount(brief: CachedBrief): number {
  return brief.contradictions.filter((c) => c.severity === 'high').length;
}

export function HealthTable({ briefs }: HealthTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('generatedAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const navigate = useNavigate();

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const sorted = [...briefs].sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    switch (sortKey) {
      case 'ticketId':
        return dir * a.ticketId.localeCompare(b.ticketId);
      case 'generatedAt':
        return dir * (new Date(a.generatedAt).getTime() - new Date(b.generatedAt).getTime());
      case 'contradictions':
        return dir * (getContradictionCount(a) - getContradictionCount(b));
      default:
        return 0;
    }
  });

  const headerStyle: React.CSSProperties = {
    fontSize: '10px',
    color: 'var(--ds-tertiary)',
    fontFamily: 'var(--font-mono)',
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    padding: '8px 12px',
    textAlign: 'left',
    cursor: 'pointer',
    userSelect: 'none',
    borderBottom: '1px solid var(--ds-border)',
  };

  const cellStyle: React.CSSProperties = {
    padding: '10px 12px',
    fontSize: '13px',
    borderBottom: '1px solid var(--ds-border)',
  };

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={headerStyle} onClick={() => toggleSort('ticketId')}>
              Ticket {sortKey === 'ticketId' ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
            </th>
            <th style={headerStyle} onClick={() => toggleSort('generatedAt')}>
              Compiled {sortKey === 'generatedAt' ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
            </th>
            <th style={headerStyle}>Sources</th>
            <th style={headerStyle} onClick={() => toggleSort('contradictions')}>
              Contradictions {sortKey === 'contradictions' ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((brief) => (
            <tr
              key={brief.id}
              onClick={() => navigate(`/brief/${brief.ticketId}`)}
              style={{ cursor: 'pointer' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--surface-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
            >
              <td style={{ ...cellStyle, fontFamily: 'var(--font-mono)', color: 'var(--ds-primary)' }}>
                {brief.ticketId}
              </td>
              <td style={{ ...cellStyle, color: 'var(--ds-tertiary)', fontSize: '12px' }}>
                {timeAgo(brief.generatedAt)}
              </td>
              <td style={cellStyle}>
                <div className="flex gap-1">
                  {(brief.sourcesUsed ?? []).map((s) => (
                    <span
                      key={s}
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: getSourceColor(String(s)),
                        display: 'inline-block',
                      }}
                    />
                  ))}
                </div>
              </td>
              <td style={cellStyle}>
                <div className="flex gap-1">
                  {getHighCount(brief) > 0 && (
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '11px',
                        color: 'var(--destructive)',
                        background: 'rgba(239, 68, 68, 0.1)',
                        padding: '1px 6px',
                        borderRadius: '3px',
                      }}
                    >
                      {getHighCount(brief)} high
                    </span>
                  )}
                  {getContradictionCount(brief) - getHighCount(brief) > 0 && (
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '11px',
                        color: 'var(--warning)',
                        background: 'rgba(251, 191, 36, 0.1)',
                        padding: '1px 6px',
                        borderRadius: '3px',
                      }}
                    >
                      {getContradictionCount(brief) - getHighCount(brief)} other
                    </span>
                  )}
                  {getContradictionCount(brief) === 0 && (
                    <span className="font-mono" style={{ fontSize: '11px', color: 'var(--ds-tertiary)' }}>
                      --
                    </span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
