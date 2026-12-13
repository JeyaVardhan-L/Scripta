/**
 * The app mark: an owl's face built from circles and two smooth curves. One solid shape with
 * the eyes and beak cut out (even-odd fill), solid pupils inside the eyes, and the beak filled
 * with the red accent. It does not depend on the app's name. Geometry is defined once here
 * (viewBox 0 0 1024 1024) and rendered by the app (react-native-svg), the website and the icon
 * generator (scripts/make-icons.ts).
 */
export type LogoShape = { kind: 'path'; d: string; fill: string };

export interface LogoOptions {
  /** one colour for everything (Android monochrome icon); the beak stays a cut-out */
  mono?: string;
  /** colour of the owl, default chalk */
  ink?: string;
  /** colour of the beak, default the red tally */
  accent?: string;
}

const circle = (cx: number, cy: number, r: number) =>
  `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;

/** Tunable geometry, kept in one place. */
export const OWL = {
  eyeX: 150, // eye centre distance from the middle
  eyeY: 532,
  eyeR: 122,
  pupilR: 74,
  pupilIn: 0,
  beakTop: 594,
  beakBottom: 724,
  beakW: 30,
};

export function logoShapes(o: LogoOptions = {}): LogoShape[] {
  const ink = o.mono ?? o.ink ?? '#f6f4f2';
  const accent = o.accent ?? '#ff4b4b';
  const { eyeX, eyeY, eyeR, pupilR, pupilIn, beakTop, beakBottom, beakW } = OWL;
  // ear tufts, a V brow between them (a focused, serious face), full cheeks and a pointed chin
  const head =
    'M 214 176 C 300 250 410 322 512 388 C 614 322 724 250 810 176 ' +
    'C 852 274 868 380 868 488 C 868 690 726 846 512 900 C 298 846 156 690 156 488 ' +
    'C 156 380 172 274 214 176 Z';
  const beak =
    `M 512 ${beakTop} C ${512 + beakW} ${beakTop + 30} ${512 + beakW * 0.8} ${beakTop + 70} 512 ${beakBottom} ` +
    `C ${512 - beakW * 0.8} ${beakTop + 70} ${512 - beakW} ${beakTop + 30} 512 ${beakTop} Z`;
  const shapes: LogoShape[] = [
    { kind: 'path', d: [head, circle(512 - eyeX, eyeY, eyeR), circle(512 + eyeX, eyeY, eyeR), beak].join(' '), fill: ink },
    { kind: 'path', d: circle(512 - eyeX + pupilIn, eyeY, pupilR) + ' ' + circle(512 + eyeX - pupilIn, eyeY, pupilR), fill: ink },
  ];
  if (!o.mono) shapes.push({ kind: 'path', d: beak, fill: accent });
  return shapes;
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
