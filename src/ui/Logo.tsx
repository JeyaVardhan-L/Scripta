import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { logoShapes } from '../core/logo';

/** The app mark (see src/core/logo.ts). `ink` colours the owl; `mono` draws it in one colour. */
export const Logo = memo(function Logo({ size, ink, mono }: { size: number; ink?: string; mono?: string }) {
  const shapes = logoShapes({ ink, mono });
  return (
    <Svg width={size} height={size} viewBox="140 160 744 760" accessibilityLabel="App logo">
      {shapes.map((s, i) => (
        <Path key={i} d={s.d} fill={s.fill} fillRule="evenodd" />
      ))}
    </Svg>
  );
});
