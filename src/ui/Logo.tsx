import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { logoShapes } from '../core/logo';
import { usePalette } from './theme';

/** The app mark (see src/core/logo.ts). The dot follows the theme's ink so it never sinks into a dark background. */
export const Logo = memo(function Logo({ size, ink, mono }: { size: number; ink?: string; mono?: string }) {
  const p = usePalette();
  const shapes = logoShapes({ ink: ink ?? p.ink, accent: p.tally, mono });
  return (
    <Svg width={size} height={size} viewBox="172 172 680 680" accessibilityLabel="App logo">
      {shapes.map((s, i) => (
        <Path key={i} d={s.d} fill={s.fill} fillRule="evenodd" />
      ))}
    </Svg>
  );
});
