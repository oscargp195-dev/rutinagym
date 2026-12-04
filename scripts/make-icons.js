'use strict';
// Genera los iconos PNG de la PWA a partir del sprite del personaje.
// Uso: node scripts/make-icons.js [carpeta_preview]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const S = require('../public/js/sprites.js');

function crc32(buf) {
  let c;
  const table = (crc32.t ||= Array.from({ length: 256 }, (_, n) => {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  }));
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function hex(c) {
  const h = (S.PAL[c] || c).replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
// Pinta una rejilla en un PNG size x size con fondo bg
function png(grids, size, bg, scale) {
  const px = Buffer.alloc(size * size * 4);
  const [br, bgc, bb] = hex(bg);
  for (let i = 0; i < size * size; i++) px.set([br, bgc, bb, 255], i * 4);
  for (const { g, ox, oy } of grids)
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        const c = g.get(x, y);
        if (!c) continue;
        const rgb = hex(c);
        for (let j = 0; j < scale; j++)
          for (let i = 0; i < scale; i++) {
            const X = ox + x * scale + i;
            const Y = oy + y * scale + j;
            if (X >= 0 && Y >= 0 && X < size && Y < size) px.set([...rgb, 255], (Y * size + X) * 4);
          }
      }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(out, { recursive: true });
for (const size of [192, 512]) {
  const g = S.heroGrid(4, 0.3, 'flex');
  const scale = Math.floor((size * 0.86) / S.HERO_H);
  const ox = Math.floor((size - g.w * scale) / 2);
  const oy = Math.floor((size - g.h * scale) / 2);
  fs.writeFileSync(path.join(out, `icon-${size}.png`), png([{ g, ox, oy }], size, '#1a1c2c', scale));
}
console.log('Iconos generados en', out);

// Vista previa opcional de todos los sprites
const prev = process.argv[2];
if (prev) {
  fs.mkdirSync(prev, { recursive: true });
  const heroes = [];
  for (let s = 0; s < 5; s++) {
    heroes.push({ g: S.heroGrid(s, 0, 'idle'), ox: s * 112, oy: 0 });
    heroes.push({ g: S.heroGrid(s, 0, 'flex'), ox: s * 112, oy: 124 });
  }
  fs.writeFileSync(path.join(prev, 'heroes.png'), png(heroes, 560, '#1a1c2c', 2));
  const keys = Object.keys(S.EXERCISES);
  for (const [t, name] of [
    [0, 'ex-A.png'],
    [1.1, 'ex-B.png'],
  ]) {
    const gs = keys.map((k, i) => ({ g: S.exerciseGrid(k, t), ox: (i % 5) * 200 + 4, oy: Math.floor(i / 5) * 150 + 4 }));
    fs.writeFileSync(path.join(prev, name), png(gs, 1000, '#1a1c2c', 4));
  }
  console.log('Previews en', prev, keys.join(', '));
}
