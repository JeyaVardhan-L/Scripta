import { useMemo } from 'react';
import { logoShapes } from '@core/logo';

interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 28, className }: LogoProps) {
  const shapes = useMemo(() => logoShapes({ ink: 'var(--ink)' }), []);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {shapes.map((sh, idx) => {
        if (sh.kind === 'rect') {
          return (
            <rect
              key={idx}
              x={sh.x}
              y={sh.y}
              width={sh.w}
              height={sh.h}
              rx={sh.r}
              fill={sh.fill}
            />
          );
        }
        if (sh.kind === 'circle') {
          return <circle key={idx} cx={sh.cx} cy={sh.cy} r={sh.r} fill={sh.fill} />;
        }
        return (
          <path
            key={idx}
            d={sh.d}
            fill="none"
            stroke={sh.stroke}
            strokeWidth={sh.width}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

/** Stacked yellow / green / cyan signal stripe accent (4px bars, offset by 6px). */
export function StripeAccent({ className }: { className?: string }) {
  return (
    <span className={className ? `ib-stripe-accent ${className}` : 'ib-stripe-accent'} aria-hidden="true">
      <span className="ib-stripe-bar ib-stripe-1" />
      <span className="ib-stripe-bar ib-stripe-2" />
      <span className="ib-stripe-bar ib-stripe-3" />
    </span>
  );
}
