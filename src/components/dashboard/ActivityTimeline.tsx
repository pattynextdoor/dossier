import { useMemo, useState, useCallback } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface ActivityTimelineProps {
  result: PipelineResult;
}

interface HoveredDot {
  laneIdx: number;
  dotIdx: number;
  source: string;
  date: string;
  x: number;
  y: number;
}

/**
 * Compact activity timeline with staggered entrance animations,
 * hover-to-reveal tooltips, and glow effects on dots.
 */
export function ActivityTimeline({ result }: ActivityTimelineProps) {
  const [hovered, setHovered] = useState<HoveredDot | null>(null);

  const { lanes, startMs, endMs } = useMemo(() => {
    const laneMap = new Map<string, number[]>();

    for (const ext of result.extractions) {
      const times: number[] = [];
      for (const ev of ext.facts.timeline) {
        const t = new Date(ev.date).getTime();
        if (!isNaN(t)) times.push(t);
      }
      if (times.length > 0) {
        laneMap.set(ext.sourceType, times);
      }
    }

    for (const ev of result.reconciliation.unifiedTimeline) {
      const t = new Date(ev.date).getTime();
      if (isNaN(t)) continue;
      const src = ev.attribution.sourceType;
      const existing = laneMap.get(src) ?? [];
      existing.push(t);
      laneMap.set(src, existing);
    }

    const lanes = Array.from(laneMap.entries()).map(([source, times]) => ({
      source,
      times: [...new Set(times)].sort((a, b) => a - b),
    }));

    const allTimes = lanes.flatMap((l) => l.times);
    const startMs = allTimes.length > 0 ? Math.min(...allTimes) : 0;
    const endMs = allTimes.length > 0 ? Math.max(...allTimes) : 1;

    return { lanes, startMs, endMs };
  }, [result]);

  const handleDotHover = useCallback(
    (e: React.MouseEvent, laneIdx: number, dotIdx: number, source: string, time: number) => {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const parentRect = (e.currentTarget as HTMLElement).closest('[data-timeline-root]')?.getBoundingClientRect();
      if (!parentRect) return;
      setHovered({
        laneIdx,
        dotIdx,
        source,
        date: new Date(time).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        x: rect.left - parentRect.left + rect.width / 2,
        y: rect.top - parentRect.top,
      });
    },
    [],
  );

  if (lanes.length === 0) return null;

  const range = endMs - startMs || 1;
  const startLabel = new Date(startMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endLabel = new Date(endMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return (
    <div data-timeline-root style={{ display: 'flex', flexDirection: 'column', gap: '6px', position: 'relative' }}>
      <style>{`
        @keyframes dot-enter {
          from { transform: translateX(-50%) scale(0); opacity: 0; }
          to   { transform: translateX(-50%) scale(1); opacity: 0.9; }
        }
        @keyframes lane-enter {
          from { opacity: 0; transform: translateY(4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes tooltip-enter {
          from { opacity: 0; transform: translate(-50%, 2px); }
          to   { opacity: 1; transform: translate(-50%, 0); }
        }
        .tl-dot {
          transition: box-shadow 0.2s ease, transform 0.15s ease;
          cursor: default;
        }
        .tl-dot:hover {
          transform: translateX(-50%) scale(1.8) !important;
        }
        .tl-lane {
          transition: opacity 0.15s ease;
        }
        .tl-lane:hover .tl-lane-label {
          color: var(--ds-secondary) !important;
        }
        .tl-lane:hover .tl-lane-count {
          color: var(--ds-secondary) !important;
        }
        .tl-baseline {
          transition: opacity 0.2s ease;
        }
        .tl-lane:hover .tl-baseline {
          opacity: 0.6;
        }
      `}</style>

      {lanes.map((lane, laneIdx) => {
        const color = getSourceColor(lane.source);
        return (
          <div
            key={lane.source}
            className="tl-lane"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              animation: `lane-enter 0.3s ease both`,
              animationDelay: `${laneIdx * 80}ms`,
            }}
          >
            {/* Source label */}
            <span
              className="font-mono tl-lane-label"
              style={{
                fontSize: '10px',
                color: 'var(--ds-tertiary)',
                width: '64px',
                flexShrink: 0,
                textAlign: 'right',
                textTransform: 'capitalize',
                transition: 'color 0.15s ease',
              }}
            >
              {lane.source}
            </span>

            {/* Track */}
            <div
              style={{
                flex: 1,
                position: 'relative',
                height: '16px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {/* Thin baseline */}
              <div
                className="tl-baseline"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: '1px',
                  background: 'var(--ds-border)',
                }}
              />
              {/* Event dots */}
              {lane.times.map((t, dotIdx) => {
                const pct = ((t - startMs) / range) * 100;
                const isHovered = hovered?.laneIdx === laneIdx && hovered?.dotIdx === dotIdx;
                return (
                  <div
                    key={dotIdx}
                    className="tl-dot"
                    onMouseEnter={(e) => handleDotHover(e, laneIdx, dotIdx, lane.source, t)}
                    onMouseLeave={() => setHovered(null)}
                    style={{
                      position: 'absolute',
                      left: `${pct}%`,
                      width: '5px',
                      height: '5px',
                      borderRadius: '50%',
                      background: color,
                      transform: 'translateX(-50%) scale(1)',
                      opacity: 0.9,
                      animation: `dot-enter 0.35s ease both`,
                      animationDelay: `${laneIdx * 80 + dotIdx * 40}ms`,
                      boxShadow: isHovered ? `0 0 8px 2px ${color}` : 'none',
                    }}
                  />
                );
              })}
            </div>

            {/* Count */}
            <span
              className="font-mono tl-lane-count"
              style={{
                fontSize: '10px',
                color: 'var(--ds-tertiary)',
                width: '20px',
                flexShrink: 0,
                textAlign: 'right',
                transition: 'color 0.15s ease',
              }}
            >
              {lane.times.length}
            </span>
          </div>
        );
      })}

      {/* Tooltip */}
      {hovered && (
        <div
          style={{
            position: 'absolute',
            left: `${hovered.x}px`,
            top: `${hovered.y - 8}px`,
            transform: 'translate(-50%, -100%)',
            background: '#111318',
            border: '1px solid var(--ds-border)',
            borderRadius: '6px',
            padding: '4px 8px',
            pointerEvents: 'none',
            zIndex: 10,
            animation: 'tooltip-enter 0.15s ease both',
            whiteSpace: 'nowrap',
          }}
        >
          <span className="font-mono" style={{ fontSize: '10px', color: 'var(--ds-secondary)', textTransform: 'capitalize' }}>
            {hovered.source}
          </span>
          <span className="font-mono" style={{ fontSize: '10px', color: 'var(--ds-tertiary)', marginLeft: '6px' }}>
            {hovered.date}
          </span>
        </div>
      )}

      {/* Date range */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          paddingLeft: '72px',
          paddingRight: '28px',
          animation: `lane-enter 0.3s ease both`,
          animationDelay: `${lanes.length * 80}ms`,
        }}
      >
        <span className="font-mono" style={{ fontSize: '9px', color: 'var(--ds-tertiary)', opacity: 0.6 }}>
          {startLabel}
        </span>
        <span className="font-mono" style={{ fontSize: '9px', color: 'var(--ds-tertiary)', opacity: 0.6 }}>
          {endLabel}
        </span>
      </div>
    </div>
  );
}
