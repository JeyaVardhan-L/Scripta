/* Generates the cloth texture overlays (seamless 256 px tiles, alpha only).  Run: npx tsx scripts/make-texture.ts
 * Light theme: dark threads over grey-white linen. Dark theme: light threads over black cloth. */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const N = 256;
const T = 2; // thread width in px

// small deterministic PRNG so the texture never changes between runs
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

const warp = Array.from({ length: N / T }, () => rnd() * 2 - 1);
const weft = Array.from({ length: N / T }, () => rnd() * 2 - 1);
// slubs: a few threads that are slightly thicker/darker along their length
const slub = (a: number[]) => a.map((v) => (rnd() < 0.08 ? v + 0.9 : v));
const warpS = slub(warp);
const weftS = slub(weft);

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
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((N * 4 + 1) * N);
  for (let y = 0; y < N; y++) {
    raw[y * (N * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * N * 4, N * 4).copy(raw, y * (N * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function texture(rgb: [number, number, number], base: number, amp: number): Buffer {
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = Math.floor(x / T);
      const j = Math.floor(y / T);
      const warpOnTop = (i + j) % 2 === 0;
      // tone of the thread on top, plus a soft edge where it dips under its neighbour
      const along = warpOnTop ? (y % T) / (T - 1) : (x % T) / (T - 1);
      const tone = warpOnTop ? warpS[i]! : weftS[j]!;
      const edge = Math.abs(along - 0.5) * 0.6;
      const v = tone * 0.5 + edge + (rnd() - 0.5) * 0.5;
      const a = Math.max(0, Math.min(255, Math.round((base + amp * v) * 255)));
      const o = (y * N + x) * 4;
      out[o] = rgb[0];
      out[o + 1] = rgb[1];
      out[o + 2] = rgb[2];
      out[o + 3] = a;
    }
  }
  return png(out);
}

const light = texture([0, 0, 0], 0.035, 0.035);
const dark = texture([255, 255, 255], 0.03, 0.03);
for (const [file, buf] of [
  ['assets/texture-light.png', light],
  ['assets/texture-dark.png', dark],
  ['web/public/texture-light.png', light],
  ['web/public/texture-dark.png', dark],
] as const) {
  writeFileSync(file, buf);
  console.log('wrote', file, buf.length);
}
