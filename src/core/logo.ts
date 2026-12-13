/**
 * The app mark: one solid, faceted owl, front on and symmetric. Hexagon eyes and two chevron
 * feather cuts are holes (even-odd fill), and a red diamond beak is the only accent.
 * It does not depend on the app's name. Geometry is defined once here (viewBox 0 0 1024 1024) and
 * rendered by the app (react-native-svg), the website and the icon generator (scripts/make-icons.ts).
 */
export type LogoShape = { kind: 'path'; d: string; fill: string };

export interface LogoOptions {
  /** one colour for everything, the beak included (Android monochrome icon) */
  mono?: string;
  /** colour of the owl, default chalk */
  ink?: string;
  /** colour of the beak, default the red tally */
  accent?: string;
}

type Pt = readonly [number, number];
const ring = (p: readonly Pt[]) => 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L') + ' Z';
const mirror = (p: readonly Pt[]): Pt[] => p.map(([x, y]) => [1024 - x, y] as const);
/** left half from the top centre down to the bottom centre; returns the closed outline */
const symmetric = (left: readonly Pt[]): Pt[] => [...left, ...mirror(left).reverse().slice(1, -1)];
const hexagon = (cx: number, cy: number, r: number): Pt[] =>
  Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  });
const diamond = (cx: number, cy: number, hw: number, hh: number): Pt[] => [
  [cx, cy - hh],
  [cx + hw, cy],
  [cx, cy + hh],
  [cx - hw, cy],
];

export function logoShapes(o: LogoOptions = {}): LogoShape[] {
  const ink = o.mono ?? o.ink ?? '#f6f4f2';
  const accent = o.mono ?? o.accent ?? '#ff4b4b';
  const body = symmetric([
    [512, 340],
    [282, 214],
    [304, 396],
    [214, 520],
    [236, 700],
    [362, 846],
    [512, 914],
  ]);
  const eyeL = hexagon(406, 494, 76);
  const eyeR = mirror(eyeL);
  // chevron feather cuts across the chest
  const chevron = (y: number, x0: number, depth: number, t: number): Pt[] => [
    [x0, y],
    [512, y + depth],
    [1024 - x0, y],
    [1024 - x0, y + t],
    [512, y + depth + t],
    [x0, y + t],
  ];
  const cut1 = chevron(668, 292, 70, 24);
  const cut2 = chevron(756, 344, 56, 22);
  return [
    { kind: 'path', d: [body, eyeL, eyeR, cut1, cut2].map(ring).join(' '), fill: ink },
    { kind: 'path', d: ring(diamond(406, 500, 24, 24)) + ' ' + ring(diamond(618, 500, 24, 24)), fill: ink },
    { kind: 'path', d: ring(diamond(512, 566, 34, 64)), fill: accent },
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
