/* Renders the README header (light and dark) from the app's own mark, fonts and cloth texture.
   Run: npx tsx scripts/make-readme-header.ts   → docs/header-light.png, docs/header-dark.png */
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
import { logoShapes } from '../src/core/logo';
import { SLOGAN } from '../src/core/brand';

const W = 1600;
const H = 600;
const fonts = [
  'node_modules/@expo-google-fonts/source-serif-4/400Regular/SourceSerif4_400Regular.ttf',
  'node_modules/@expo-google-fonts/source-serif-4/400Regular_Italic/SourceSerif4_400Regular_Italic.ttf',
  'node_modules/@expo-google-fonts/source-serif-4/500Medium/SourceSerif4_500Medium.ttf',
  'node_modules/@expo-google-fonts/hanken-grotesk/400Regular/HankenGrotesk_400Regular.ttf',
];

interface Theme {
  file: string;
  bg: string;
  ink: string;
  muted: string;
  faint: string;
  line: string;
  accent: string;
  texture: string;
}

const themes: Theme[] = [
  { file: 'docs/header-light.png', bg: '#e6e3dc', ink: '#161616', muted: '#58585a', faint: '#848482', line: '#b0aca1', accent: '#d4361e', texture: 'web/public/texture-light.png' },
  { file: 'docs/header-dark.png', bg: '#121212', ink: '#efefed', muted: '#a3a3a0', faint: '#77777a', line: '#3a3a3a', accent: '#ff4b4b', texture: 'web/public/texture-dark.png' },
];

function svg(t: Theme): string {
  const tex = readFileSync(t.texture).toString('base64');
  const mark = logoShapes({ ink: t.ink, accent: t.accent })
    .map((s) => `<path d="${s.d}" fill="${s.fill}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><pattern id="cloth" width="320" height="320" patternUnits="userSpaceOnUse"><image width="320" height="320" href="data:image/png;base64,${tex}"/></pattern></defs>
  <rect width="${W}" height="${H}" fill="${t.bg}"/>
  <svg x="${W / 2 - 62}" y="78" width="124" height="124" viewBox="172 172 680 680">${mark}</svg>
  <text x="${W / 2}" y="372" text-anchor="middle" font-family="Source Serif 4" font-weight="500" font-size="138" letter-spacing="-3" fill="${t.ink}">Scripta</text>
  <text x="${W / 2}" y="444" text-anchor="middle" font-family="Source Serif 4" font-style="italic" font-size="42" fill="${t.muted}">${SLOGAN}</text>
  <rect x="${W / 2 - 40}" y="496" width="80" height="2" fill="${t.accent}"/>
  <text x="${W / 2}" y="548" text-anchor="middle" font-family="Hanken Grotesk" font-size="22" letter-spacing="1.2" fill="${t.faint}">VOICE NOTES FOR ANDROID  ·  TRANSCRIBED ON YOUR PHONE  ·  SYNCED ENCRYPTED</text>
  <rect width="${W}" height="${H}" fill="url(#cloth)"/>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${t.line}"/>
</svg>`;
}

for (const t of themes) {
  const out = new Resvg(svg(t), { font: { fontFiles: fonts, loadSystemFonts: false }, fitTo: { mode: 'width', value: W } }).render().asPng();
  writeFileSync(t.file, out);
  console.log('wrote', t.file);
}
