/* Regenerates every icon from src/core/logo.ts.  Run: npx tsx scripts/make-icons.ts */
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { logoSvg } from '../src/core/logo';

const PAPER = '#e6e3dc';
const INK = '#161616';

function png(svg: string, width: number, file: string) {
  const out = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
  writeFileSync(file, out);
  console.log('wrote', file);
}

// app icon (legacy, full bleed)
png(logoSvg({ background: PAPER, scale: 1 }), 1024, 'assets/icon.png');
// adaptive icon: foreground must stay inside the central safe zone
png(logoSvg({ scale: 0.62 }), 1024, 'assets/android-icon-foreground.png');
png(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${PAPER}"/></svg>`, 1024, 'assets/android-icon-background.png');
png(logoSvg({ mono: '#ffffff', scale: 0.62 }), 1024, 'assets/android-icon-monochrome.png');
png(logoSvg({ scale: 0.9 }), 512, 'assets/splash-icon.png');
png(logoSvg({ background: PAPER, scale: 0.86 }), 48, 'assets/favicon.png');

// widget preview: dark pill with the mark and the label
png(
  `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="240" viewBox="0 0 720 240"><rect width="720" height="240" rx="24" fill="${PAPER}" stroke="#d5d5d1" stroke-width="2"/>` +
    `<svg x="40" y="40" width="160" height="160" viewBox="0 0 1024 1024">${logoSvg({ scale: 1 }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>` +
    `<rect x="236" y="82" width="440" height="76" rx="4" fill="#d4361e"/><text x="456" y="132" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="34" fill="#ffffff">Record a thought</text></svg>`,
  720,
  'assets/widget-preview.png',
);

// website
mkdirSync('web/public', { recursive: true });
writeFileSync('web/public/logo.svg', logoSvg({ scale: 1 }));
// tab icon: the mark fills the tile so it reads at 16 px; the paper tile keeps it visible on dark tab bars.
// The file name carries a version because browsers cache tab icons by address.
const tab = logoSvg({ scale: 1.4, size: 64 }).replace('<g ', `<rect width="1024" height="1024" rx="192" fill="${PAPER}"/><g `);
writeFileSync('web/public/favicon-2.svg', tab);
png(tab, 32, 'web/public/favicon-32.png');
png(tab, 180, 'web/public/apple-touch-icon.png');
png(logoSvg({ background: PAPER, scale: 0.8 }), 512, 'web/public/icon-512.png');
png(logoSvg({ background: PAPER, scale: 0.8 }), 192, 'web/public/icon-192.png');
console.log('done');
