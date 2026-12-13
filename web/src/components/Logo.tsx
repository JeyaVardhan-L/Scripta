import { useMemo } from 'react';
import { logoShapes } from '@core/logo';

interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 28, className }: LogoProps) {
  const shapes = useMemo(() => logoShapes({ ink: 'var(--ink)' }), []);

  return (
    <svg width={size} height={size} viewBox="180 180 664 750" aria-hidden="true" className={className}>
      {shapes.map((sh, idx) => (
        <path key={idx} d={sh.d} fill={sh.fill} fillRule="evenodd" />
      ))}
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
