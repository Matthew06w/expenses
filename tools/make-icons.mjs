// Draws the app icon (a receipt on navy) as PNGs with no dependencies.
// Run: node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const NAVY_TOP = [0x1b, 0x31, 0x72];
const NAVY_BOTTOM = [0x10, 0x20, 0x4a];
const WHITE = [255, 255, 255];
const BLUE = [0x24, 0x57, 0xdb];

function roundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

// Colour of the point (x, y) in 0..1 space.
function shade(x, y) {
  // Receipt body with a zig-zag bottom edge.
  const L = 0.27, R = 0.73, T = 0.17, B = 0.83, tooth = 0.0767;
  const phase = ((x - L) / tooth) % 1;
  const zig = Math.abs(phase - 0.5) * 2; // 1 at tooth edges, 0 at middle
  const bottom = B - 0.05 * (1 - zig);
  const inBody = x >= L && x <= R && y >= T && y <= bottom && roundedRect(x, Math.min(y, 0.5), L, T, R, 0.9, 0.035);
  if (inBody) {
    const line = (y0, x1) => roundedRect(x, y, 0.35, y0, x1, y0 + 0.045, 0.0225);
    if (line(0.30, 0.65) || line(0.42, 0.65) || line(0.54, 0.52)) return BLUE;
    return WHITE;
  }
  const t = y;
  return NAVY_TOP.map((c, i) => Math.round(c + (NAVY_BOTTOM[i] - c) * t));
}

function png(size) {
  const SS = 4; // supersampling for smooth edges
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size);
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
      const o = py * (size * 3 + 1) + 1 + px * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(acc[i] / (SS * SS));
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../icons/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const s of [180, 192, 512]) writeFileSync(new URL(`icon-${s}.png`, out), png(s));

writeFileSync(new URL('icon.svg', out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b3172"/><stop offset="1" stop-color="#10204a"/></linearGradient></defs>
<rect width="100" height="100" rx="22" fill="url(#g)"/>
<path d="M30.5 17h39a3.5 3.5 0 0 1 3.5 3.5V83l-3.8-5-3.9 5-3.8-5-3.9 5-3.8-5-3.8 5-3.9-5-3.8 5-3.9-5L27 83V20.5a3.5 3.5 0 0 1 3.5-3.5Z" fill="#fff"/>
<g stroke="#2457db" stroke-width="4.5" stroke-linecap="round"><path d="M37.3 32.3h25.4M37.3 44.3h25.4M37.3 56.3h12.4"/></g>
</svg>
`);
console.log('icons written');
