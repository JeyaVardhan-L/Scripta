/**
 * The app mark: a record dot with its top-right edge peeling back like paper. The spoken
 * moment (the dot) turning into a note (the page underneath). It does not depend on the app's
 * name. Geometry is defined once here (viewBox 0 0 1024 1024) and rendered by the app
 * (react-native-svg), the website and the icon generator (scripts/make-icons.ts).
 */
export type LogoShape = { kind: 'path'; d: string; fill: string };

export interface LogoOptions {
  /** one colour for everything (Android monochrome icon): the peel becomes a cut-out */
  mono?: string;
  /** colour of the dot, default ink */
  ink?: string;
  /** colour of the peel's underside, default the signal yellow */
  accent?: string;
}

const R = 320;
const C = 512;
const at = (deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [+(C + R * Math.cos(a)).toFixed(1), +(C + R * Math.sin(a)).toFixed(1)] as const;
};

export function logoShapes(o: LogoOptions = {}): LogoShape[] {
  const ink = o.mono ?? o.ink ?? '#141413';
  const accent = o.accent ?? '#ffc500';
  const [x1, y1] = at(-90); // top
  const [x2, y2] = at(0); // right
  // the dot with its top-right cap lifted off, closed along the fold line
  const body = `M ${x2} ${y2} A ${R} ${R} 0 1 1 ${x1} ${y1} Z`;
  // the lifted cap, folded over the line: the same arc, bowing inward
  const peel = `M ${x1} ${y1} A ${R} ${R} 0 0 0 ${x2} ${y2} Z`;
  if (o.mono) return [{ kind: 'path', d: `${body} ${peel}`, fill: o.mono }];
  return [
    { kind: 'path', d: body, fill: ink },
    { kind: 'path', d: peel, fill: accent },
  ];
}

export function logoSvg(o: LogoOptions & { background?: string; size?: number; scale?: number } = {}): string {
  const size = o.size ?? 1024;
  const s = o.scale ?? 1;
  const tx = (1024 - 1024 * s) / 2;
  const body = logoShapes(o)
    .map((sh) => `<path d="${sh.d}" fill="${sh.fill}" fill-rule="evenodd"/>`)
    .join('');
  const bg = o.background ? `<rect width="1024" height="1024" fill="${o.background}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${bg}<g transform="translate(${tx} ${tx}) scale(${s})">${body}</g></svg>`;
}
