// Finds where the trunk meets the ground in every tree picture and writes
// lib/treeFeet.ts. Run it after changing or adding a tree picture:
//   node scripts/measure-tree-feet.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Which pixels of a PNG are solid. */
function solid(file) {
  const b = fs.readFileSync(file);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), depth = b[24], type = b[25];
  const parts = []; let clear = null;
  for (let at = 8; at < b.length;) {
    const size = b.readUInt32BE(at), name = b.toString('latin1', at + 4, at + 8), data = b.subarray(at + 8, at + 8 + size);
    if (name === 'IDAT') parts.push(data);
    if (name === 'tRNS') clear = data;
    at += size + 12;
  }
  const per = { 6: 4, 4: 2, 3: 1 }[type];
  if (!per || b[28] || (type !== 3 && depth !== 8)) throw new Error(`Cannot read ${file}: kind ${type}, depth ${depth}`);
  const line = Math.ceil((w * per * depth) / 8), raw = zlib.inflateSync(Buffer.concat(parts)), out = Buffer.alloc(line * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (line + 1)];
    for (let x = 0; x < line; x++) {
      const a = x >= per ? out[y * line + x - per] : 0, up = y ? out[(y - 1) * line + x] : 0, c = x >= per && y ? out[(y - 1) * line + x - per] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      const guess = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][filter];
      out[y * line + x] = raw[y * (line + 1) + 1 + x] + guess;
    }
  }
  const at = type === 3
    ? (x, y) => { const v = out[y * line + ((x * depth) >> 3)] >> (8 - depth - ((x * depth) & 7)) & ((1 << depth) - 1); return (clear?.[v] ?? 255) > 128; }
    : (x, y) => out[y * line + x * per + per - 1] > 128;
  return { w, h, at };
}

/** [trunk's middle, bottom, width of the base, top of the tree], as shares of the picture. */
export function measure(file) {
  const { w, h, at } = solid(file);
  let top = -1, bottom = 0;
  const rows = [];
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++) if (at(x, y)) { if (l < 0) l = x; r = x + 1; }
    rows.push([l, r]);
    if (l >= 0) { if (top < 0) top = y; bottom = y + 1; }
  }
  const base = rows.slice(bottom - Math.max(3, Math.round((bottom - top) * 0.09)), bottom).filter(([l]) => l >= 0);
  const left = Math.min(...base.map(([l]) => l)), right = Math.max(...base.map(([, r]) => r));
  return [(left + right) / 2 / w, bottom / h, (right - left) / w, top / h].map((v) => +v.toFixed(4));
}

/** Every tree picture the garden uses, by the name it has there. */
export function treePictures(scene = fs.readFileSync(path.join(ROOT, 'components/GardenScene.tsx'), 'utf8')) {
  return [...scene.matchAll(/^\s+(\w+):\s+require\('\.\.\/(assets\/Garden Assets\/Tree Types\/[^']+)'\)/gm)].map((m) => [m[1], path.join(ROOT, m[2])]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = path.join(ROOT, 'lib/treeFeet.ts');
  const text = fs.readFileSync(target, 'utf8');
  const rows = treePictures().map(([name, file]) => `  ${name}: [${measure(file).join(', ')}],`).join('\n');
  fs.writeFileSync(target, text.replace(/(\/\/ measured:start\n)[\s\S]*?(\/\/ measured:end)/, (_, a, z) => `${a}${rows}\n  ${z}`));
  console.log(`Measured ${rows.split('\n').length} pictures`);
}
