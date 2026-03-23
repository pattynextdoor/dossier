import { useState, useEffect, useRef } from 'react';
import type { PipelineResult } from '@/pipeline/types';

interface StatsStripProps {
  result: PipelineResult;
}

interface Stat {
  label: string;
  value: number;
  color?: string;
}

/**
 * Animated count-up on mount, subtle hover highlight per stat.
 */
function useCountUp(target: number, duration = 400): number {
  const [current, setCurrent] = useState(0);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (target === 0) return;

    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(Math.round(eased * target));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [target, duration]);

  return current;
}

function AnimatedStat({ stat }: { stat: Stat }) {
  const displayed = useCountUp(stat.value);
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: '4px',
        padding: '2px 6px',
        borderRadius: '4px',
        background: isHovered ? 'rgba(255, 255, 255, 0.03)' : 'transparent',
        transition: 'background 0.15s ease',
        cursor: 'default',
      }}
    >
      <span
        className="font-mono"
        style={{
          fontSize: '13px',
          fontWeight: 500,
          color: stat.color ?? 'var(--ds-primary)',
          fontVariantNumeric: 'tabular-nums',
          transition: 'color 0.15s ease',
        }}
      >
        {displayed}
      </span>
      <span
        className="font-mono"
        style={{
          fontSize: '10px',
          color: isHovered ? 'var(--ds-secondary)' : 'var(--ds-tertiary)',
          transition: 'color 0.15s ease',
        }}
      >
        {stat.label}
      </span>
    </div>
  );
}

export function StatsStrip({ result }: StatsStripProps) {
  const brief = result.brief;

  const stats: Stat[] = [
    { label: 'decisions', value: brief.timeline.length },
    { label: 'questions', value: brief.openQuestions.length, color: 'var(--warning)' },
    {
      label: 'contradictions',
      value: brief.contradictions.length,
      color: brief.contradictions.length > 0 ? 'var(--destructive)' : undefined,
    },
    {
      label: 'blockers',
      value: brief.blockers.length,
      color: brief.blockers.length > 0 ? 'var(--destructive)' : undefined,
    },
    { label: 'people', value: brief.keyPeople.length },
    { label: 'sources', value: result.extractions.length },
  ];

  return (
    <div
      style={{
        display: 'flex',
        gap: '8px',
        flexWrap: 'wrap',
        margin: '0 -6px',
      }}
    >
      {stats.map((stat) => (
        <AnimatedStat key={stat.label} stat={stat} />
      ))}
    </div>
  );
}
