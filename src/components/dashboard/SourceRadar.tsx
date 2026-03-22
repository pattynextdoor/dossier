import { useMemo } from 'react';
import { getSourceColor } from '../SourceBadge';
import type { PipelineResult } from '@/pipeline/types';

interface SourceRadarProps {
  result: PipelineResult;
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const start = {
    x: cx + r * Math.cos(startAngle),
    y: cy + r * Math.sin(startAngle),
  };
  const end = {
    x: cx + r * Math.cos(endAngle),
    y: cy + r * Math.sin(endAngle),
  };
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

export function SourceRadar({ result }: SourceRadarProps) {
  const slices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ext of result.extractions) {
      counts.set(ext.sourceType, ext.facts.timeline.length + ext.facts.decisions.length + ext.facts.openQuestions.length + ext.facts.people.length);
    }
    for (const ext of result.extractions) {
      if ((counts.get(ext.sourceType) ?? 0) === 0) {
        counts.set(ext.sourceType, 1);
      }
    }
    const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
    return { counts, total };
  }, [result]);

  if (slices.total === 0) return null;

  const size = 64;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 28;
  const innerR = 18;
  const entries = Array.from(slices.counts.entries());

  let currentAngle = -Math.PI / 2;

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {entries.map(([source, count]) => {
          const sliceAngle = (count / slices.total) * Math.PI * 2;
          const startAngle = currentAngle;
          const endAngle = currentAngle + sliceAngle - 0.02;
          currentAngle += sliceAngle;

          if (entries.length === 1) {
            return (
              <g key={source}>
                <circle cx={cx} cy={cy} r={outerR} fill={getSourceColor(source)} opacity={0.8} />
                <circle cx={cx} cy={cy} r={innerR} fill="var(--card-bg)" />
              </g>
            );
          }

          const outerArc = describeArc(cx, cy, outerR, startAngle, endAngle);
          const innerArc = describeArc(cx, cy, innerR, endAngle, startAngle);

          const innerStart = {
            x: cx + innerR * Math.cos(endAngle),
            y: cy + innerR * Math.sin(endAngle),
          };

          const path = `${outerArc} L ${innerStart.x} ${innerStart.y} ${innerArc} L ${cx + outerR * Math.cos(startAngle)} ${cy + outerR * Math.sin(startAngle)} Z`;

          return (
            <path
              key={source}
              d={path}
              fill={getSourceColor(source)}
              opacity={0.8}
            >
              <title>{source}: {count} items</title>
            </path>
          );
        })}
        <text
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--ds-tertiary)"
          fontSize={10}
          fontFamily="var(--font-mono)"
        >
          {slices.total}
        </text>
      </svg>
      <div className="flex gap-2 mt-1">
        {entries.map(([source]) => (
          <div key={source} className="flex items-center gap-1">
            <span
              style={{
                width: '5px',
                height: '5px',
                borderRadius: '50%',
                background: getSourceColor(source),
                display: 'inline-block',
              }}
            />
            <span className="font-mono" style={{ fontSize: '9px', color: 'var(--ds-tertiary)' }}>
              {source}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
