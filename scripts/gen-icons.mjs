// Genera los íconos PNG de la PWA sin dependencias (rasterizador simple + zlib).
// Uso: npm run icons
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [0, 0, 0];
// Iridiscente: menta, azul, violeta, rosa (los mismos colores que el aro de la app)
const IRIS = [[134, 230, 196], [140, 200, 255], [183, 156, 255], [249, 181, 226]];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const iris = (k) => {
  const p = Math.min(0.9999, Math.max(0, k)) * 3;
  return mix(IRIS[Math.floor(p)], IRIS[Math.floor(p) + 1], p % 1);
};

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function encodePng(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

// Devuelve el color [r,g,b,a] de un punto en coordenadas normalizadas.
function shade(px, py, { roundedBg, scale }) {
  const inBg = roundedBg ? inRoundRect(px, py, 0, 0, 1, 1, 0.22) : true;
  if (!inBg) return [0, 0, 0, 0];
  const x = (px - 0.5) / scale + 0.5;
  const y = (py - 0.5) / scale + 0.5;
  // Aro de luz con halo
  const d = Math.hypot(x - 0.5, y - 0.5);
  const color = iris((x + y - 0.4) / 1.2);
  if (Math.abs(d - 0.33) < 0.021) return [...color, 255];
  // Mancuerna
  const dumbbell =
    inRoundRect(x, y, 0.40, 0.478, 0.60, 0.522, 0.01) ||
    inRoundRect(x, y, 0.355, 0.405, 0.405, 0.595, 0.02) ||
    inRoundRect(x, y, 0.595, 0.405, 0.645, 0.595, 0.02) ||
    inRoundRect(x, y, 0.31, 0.44, 0.347, 0.56, 0.015) ||
    inRoundRect(x, y, 0.653, 0.44, 0.69, 0.56, 0.015);
  if (dumbbell) return [255, 255, 255, 255];
  const halo = 0.34 * Math.exp(-(((d - 0.33) / 0.05) ** 2));
  return [...mix(BG, color, halo), 255];
}

function render(size, opts) {
  const ss = 4;
  const buf = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const [cr, cg, cb, ca] = shade((i + (sx + 0.5) / ss) / size, (j + (sy + 0.5) / ss) / size, opts);
          r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
        }
      }
      const o = (j * size + i) * 4;
      buf[o] = a ? Math.round(r / a) : 0;
      buf[o + 1] = a ? Math.round(g / a) : 0;
      buf[o + 2] = a ? Math.round(b / a) : 0;
      buf[o + 3] = Math.round(a / (ss * ss));
    }
  }
  return encodePng(size, buf);
}

mkdirSync('public/icons', { recursive: true });
const out = [
  ['icon-192.png', 192, { roundedBg: true, scale: 1 }],
  ['icon-512.png', 512, { roundedBg: true, scale: 1 }],
  ['icon-maskable-512.png', 512, { roundedBg: false, scale: 0.72 }],
  ['apple-touch-icon.png', 180, { roundedBg: false, scale: 0.85 }],
];
for (const [name, size, opts] of out) {
  writeFileSync(`public/icons/${name}`, render(size, opts));
  console.log('✓', name);
}
