/* Regenerates every icon from src/core/logo.ts.  Run: npx tsx scripts/make-icons.ts */
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { logoSvg } from '../src/core/logo';

const CARBON = '#121211';

function png(svg: string, width: number, file: string) {
  const out = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
  writeFileSync(file, out);
  console.log('wrote', file);
}

// app icon (legacy, full bleed)
png(logoSvg({ background: CARBON, scale: 0.95 }), 1024, 'assets/icon.png');
// adaptive icon: foreground must stay inside the central safe zone
png(logoSvg({ scale: 0.7 }), 1024, 'assets/android-icon-foreground.png');
png(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${CARBON}"/></svg>`, 1024, 'assets/android-icon-background.png');
png(logoSvg({ mono: '#ffffff', scale: 0.7 }), 1024, 'assets/android-icon-monochrome.png');
png(logoSvg({ scale: 0.9 }), 512, 'assets/splash-icon.png');
png(logoSvg({ background: CARBON, scale: 0.92 }), 48, 'assets/favicon.png');

// widget preview: dark pill with the mark and the label
png(
  `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="240" viewBox="0 0 720 240"><rect width="720" height="240" rx="48" fill="${CARBON}"/>` +
    `<svg x="40" y="40" width="160" height="160" viewBox="0 0 1024 1024">${logoSvg({ scale: 1 }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>` +
    `<rect x="236" y="82" width="440" height="76" rx="38" fill="#ff4b4b"/><text x="456" y="132" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="34" fill="#fff">Record a thought</text></svg>`,
  720,
  'assets/widget-preview.png',
);

// website
mkdirSync('web/public', { recursive: true });
writeFileSync('web/public/logo.svg', logoSvg({ scale: 1 }));
writeFileSync('web/public/favicon.svg', logoSvg({ background: CARBON, scale: 0.92, size: 64 }));
png(logoSvg({ background: CARBON, scale: 0.95 }), 512, 'web/public/icon-512.png');
png(logoSvg({ background: CARBON, scale: 0.95 }), 192, 'web/public/icon-192.png');
console.log('done');
