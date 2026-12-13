import { memo } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { logoShapes } from '../core/logo';

/** The Idea Bucket mark (see src/core/logo.ts). `ink` colours the handle; `mono` draws it in one colour. */
export const Logo = memo(function Logo({ size, ink, mono }: { size: number; ink?: string; mono?: string }) {
  const shapes = logoShapes({ ink, mono });
  return (
    <Svg width={size} height={size} viewBox="150 150 724 724" accessibilityLabel="Idea Bucket">
      {shapes.map((s, i) =>
        s.kind === 'rect' ? (
          <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={s.fill} />
        ) : s.kind === 'circle' ? (
          <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill={s.fill} />
        ) : (
          <Path key={i} d={s.d} fill="none" stroke={s.stroke} strokeWidth={s.width} strokeLinecap="round" />
        ),
      )}
    </Svg>
  );
});
