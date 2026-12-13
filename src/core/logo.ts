/**
 * The Idea Bucket mark: a bucket built from stacked signal segments (red at the bottom, rising
 * through the spectrum), a thin handle, and a red "drop" (a new thought) falling in.
 * Geometry is defined once here (viewBox 0 0 1024 1024) and rendered by the app (react-native-svg),
 * the website and the icon generator (scripts/make-icons.ts).
 */
export type LogoShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; fill: string }
  | { kind: 'path'; d: string; stroke: string; width: number }
  | { kind: 'circle'; cx: number; cy: number; r: number; fill: string };

const BAR_COLORS = ['#ff4b4b', '#ffa828', '#ffe22a', '#8dff55', '#26f2d5', '#4d9cff'];

export interface LogoOptions {
  /** single colour (Android monochrome icon, favicons on busy backgrounds) */
  mono?: string;
  /** handle colour, default chalk */
  ink?: string;
}

export function logoShapes(o: LogoOptions = {}): LogoShape[] {
  const ink = o.mono ?? o.ink ?? '#f6f4f2';
  const top = 430;
  const bottom = 830;
  const topHalf = 300;
  const bottomHalf = 200;
  const n = BAR_COLORS.length;
  const gap = 16;
  const h = (bottom - top - gap * (n - 1)) / n;
  const shapes: LogoShape[] = [];
  // handle
  shapes.push({ kind: 'path', d: `M ${512 - topHalf + 40} ${top + 6} C ${512 - topHalf + 40} 170, ${512 + topHalf - 40} 170, ${512 + topHalf - 40} ${top + 6}`, stroke: ink, width: 26 });
  for (let i = 0; i < n; i++) {
    const y = bottom - (i + 1) * h - i * gap;
    const mid = y + h / 2;
    const t = (bottom - mid) / (bottom - top);
    const half = bottomHalf + (topHalf - bottomHalf) * t;
    shapes.push({ kind: 'rect', x: 512 - half, y, w: half * 2, h, r: 14, fill: o.mono ?? BAR_COLORS[i]! });
  }
  // the drop
  shapes.push({ kind: 'circle', cx: 512, cy: 318, r: 46, fill: o.mono ?? '#ff4b4b' });
  return shapes;
}

export function logoSvg(o: LogoOptions & { background?: string; size?: number; scale?: number } = {}): string {
  const size = o.size ?? 1024;
  const s = o.scale ?? 1;
  const tx = (1024 - 1024 * s) / 2;
  const body = logoShapes(o)
    .map((sh) =>
      sh.kind === 'rect'
        ? `<rect x="${sh.x.toFixed(1)}" y="${sh.y.toFixed(1)}" width="${sh.w.toFixed(1)}" height="${sh.h.toFixed(1)}" rx="${sh.r}" fill="${sh.fill}"/>`
        : sh.kind === 'circle'
          ? `<circle cx="${sh.cx}" cy="${sh.cy}" r="${sh.r}" fill="${sh.fill}"/>`
          : `<path d="${sh.d}" fill="none" stroke="${sh.stroke}" stroke-width="${sh.width}" stroke-linecap="round"/>`,
    )
    .join('');
  const bg = o.background ? `<rect width="1024" height="1024" fill="${o.background}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${bg}<g transform="translate(${tx} ${tx}) scale(${s})">${body}</g></svg>`;
}
