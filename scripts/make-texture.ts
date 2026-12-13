/* Generates the canvas-cloth overlays: seamless 384 px RGBA tiles laid over every screen.
 * Each raised thread catches light on its upper-left and shadow on its lower-right, like coarse
 * cotton canvas. White canvas by day, black canvas by night.  Run: npx tsx scripts/make-texture.ts */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const N = 384;
const P = 6; // one thread crossing, in px (coarse canvas)
const C = N / P;

let seed = 11;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

// per-thread thickness and tone, so rows and columns are not perfectly even (seamless by construction)
const warpW = Array.from({ length: C }, () => 0.8 + rnd() * 0.35);
const weftW = Array.from({ length: C }, () => 0.8 + rnd() * 0.35);
const warpT = Array.from({ length: C }, () => rnd() * 2 - 1);
const weftT = Array.from({ length: C }, () => rnd() * 2 - 1);
const cellJ = Array.from({ length: C * C }, () => rnd() * 2 - 1);
// each nub sits a little off-centre and is a little fatter or thinner: hand-woven, not printed
const cellDx = Array.from({ length: C * C }, () => (rnd() - 0.5) * 0.3);
const cellDy = Array.from({ length: C * C }, () => (rnd() - 0.5) * 0.3);
const cellS = Array.from({ length: C * C }, () => 0.75 + rnd() * 0.5);
// low-frequency mottling (seamless: sums of whole-period sines)
const mott = (x: number, y: number) =>
  0.5 * Math.sin((2 * Math.PI * (x + 0.6 * y)) / N + 1.3) +
  0.35 * Math.sin((2 * Math.PI * 2 * (y - 0.3 * x)) / N + 0.4) +
  0.25 * Math.sin((2 * Math.PI * 3 * (x - y)) / N + 2.1);

/** Height of the canvas surface at (x, y), wrapped so the tile repeats without seams. */
function height(x: number, y: number): number {
  x = ((x % N) + N) % N;
  y = ((y % N) + N) % N;
  const i = Math.floor(x / P);
  const j = Math.floor(y / P);
  const k = j * C + i;
  const u = (x % P) / P - 0.5 - cellDx[k]!; // across the cell, nudged
  const v = (y % P) / P - 0.5 - cellDy[k]!;
  const warpUp = (i + j) % 2 === 0;
  // a nub: rounded across the thread, flattened along it
  const across = warpUp ? u / (0.5 * warpW[i]!) : v / (0.5 * weftW[j]!);
  const along = warpUp ? v : u;
  const nub = Math.max(0, 1 - across * across) * Math.max(0, Math.cos(along * Math.PI)) * cellS[k]!;
  const tone = (warpUp ? warpT[i]! : weftT[j]!) * 0.1 + cellJ[k]! * 0.08 + mott(x, y) * 0.06;
  return nub + tone;
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(rgba: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(N, 0);
  ihdr.writeUInt32BE(N, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((N * 4 + 1) * N);
  for (let y = 0; y < N; y++) Buffer.from(rgba.buffer, y * N * 4, N * 4).copy(raw, y * (N * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** light: how strong highlights are; dark: how strong shadows are (0..1 alpha). */
function texture(light: number, dark: number): Buffer {
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      // light from the upper left: slope toward the light = highlight, away = shadow
      const dx = (height(x + 1, y) - height(x - 1, y) + 0.5 * (height(x + 2, y) - height(x - 2, y))) / 2;
      const dy = (height(x, y + 1) - height(x, y - 1) + 0.5 * (height(x, y + 2) - height(x, y - 2))) / 2;
      let s = -(dx + dy) * 0.8; // + lit, - shaded
      const h = height(x, y);
      s += (h - 0.45) * 0.35; // tops of nubs a little brighter, gaps darker
      s += (rnd() - 0.5) * 0.35 + (rnd() < 0.015 ? 0.5 : 0); // cotton grain and stray fibres
      const o = (y * N + x) * 4;
      if (s >= 0) {
        out[o] = out[o + 1] = out[o + 2] = 255;
        out[o + 3] = Math.round(Math.min(1, s) * light * 255);
      } else {
        out[o] = out[o + 1] = out[o + 2] = 0;
        out[o + 3] = Math.round(Math.min(1, -s) * dark * 255);
      }
    }
  }
  return png(out);
}

const light = texture(0.32, 0.16); // white canvas
const dark = texture(0.1, 0.45); // black canvas
for (const [file, buf] of [
  // @2x: React Native shows it at half size, so a thread is ~3 dp on the phone
  ['assets/texture-light@2x.png', light],
  ['assets/texture-dark@2x.png', dark],
  ['web/public/texture-light.png', light],
  ['web/public/texture-dark.png', dark],
] as const) {
  writeFileSync(file, buf);
  console.log('wrote', file, buf.length);
}
