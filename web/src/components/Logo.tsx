import { useMemo } from 'react';
import { logoShapes } from '@core/logo';

interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 28, className }: LogoProps) {
  const shapes = useMemo(() => logoShapes({ ink: 'var(--ink)' }), []);

  return (
    <svg width={size} height={size} viewBox="172 172 680 680" aria-hidden="true" className={className}>
      {shapes.map((sh, idx) => (
        <path key={idx} d={sh.d} fill={sh.fill} fillRule="evenodd" />
      ))}
    </svg>
  );
}
