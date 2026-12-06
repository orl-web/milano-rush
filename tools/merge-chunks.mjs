// Unisce i pezzi di chunk prodotti per ogni tessera in public/map/chunks/<cx>_<cz>.json
// Uso: node tools/merge-chunks.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHUNK, ORIGIN, KX, KZ } from './geo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PARTS = join(ROOT, 'data', 'parts');
const OUT = join(ROOT, 'public', 'map', 'chunks');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const merged = new Map();
const tiles = readdirSync(PARTS).filter((d) => /^tile_\d_\d$/.test(d));
if (tiles.length !== 16) console.warn(`ATTENZIONE: trovate ${tiles.length}/16 tessere convertite`);
for (const t of tiles) {
  for (const f of readdirSync(join(PARTS, t))) {
    if (f.startsWith('_')) continue;
    const k = f.replace('.json', '');
    const part = JSON.parse(readFileSync(join(PARTS, t, f), 'utf8'));
    let m = merged.get(k);
    if (!m) { m = { b: [], r: [], a: [], l: [] }; merged.set(k, m); }
    for (const key of ['b', 'r', 'a', 'l']) for (const e of part[key]) m[key].push(e);
  }
}
// Varchi: tratti di strada o vialetto che attraversano il muro di un edificio (androni, gallerie, portici).
// Si cercano anche nei chunk vicini, perché un edificio e la strada che ci passa sotto possono stare in chunk diversi.
// Ogni chunk riceve g: [[x0,z0,x1,z1,metà larghezza], ...] e il gioco apre lì il muro.
function segCross(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return Math.abs(den) / (Math.hypot(rx, rz) * Math.hypot(sx, sz)); // seno dell'angolo tra muro e strada
}
let ng = 0;
for (const [k, m] of merged) {
  const [cx, cz] = k.split('_').map(Number);
  const segs = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const n = merged.get(`${cx + i}_${cz + j}`); if (!n) continue;
    for (const r of n.r) {
      const cls = r[0], w = r[1], fl = r[2];
      if (cls < 3 || fl & 32) continue; // niente autostrade e ponti
      const p = r.slice(4);
      for (let q = 0; q + 3 < p.length; q += 2) segs.push([p[q], p[q + 1], p[q + 2], p[q + 3], w / 2 + 0.7, !!(fl & 64)]);
    }
  }
  const g = new Set();
  for (const b of m.b) {
    if (b[1] >= 2) continue;
    const p = b.slice(3);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let q = 0; q < p.length; q += 2) { x0 = Math.min(x0, p[q]); x1 = Math.max(x1, p[q]); z0 = Math.min(z0, p[q + 1]); z1 = Math.max(z1, p[q + 1]); }
    for (let s = 0; s < segs.length; s++) {
      const sg = segs[s];
      if (Math.max(sg[0], sg[2]) < x0 || Math.min(sg[0], sg[2]) > x1 || Math.max(sg[1], sg[3]) < z0 || Math.min(sg[1], sg[3]) > z1) continue;
      for (let q = 0; q < p.length; q += 2) {
        const r2 = (q + 2) % p.length;
        const sin = segCross(p[q], p[q + 1], p[r2], p[r2 + 1], sg[0], sg[1], sg[2], sg[3]);
        // le strade che sfiorano un muro di sbieco (marciapiedi disegnati lungo la facciata) non aprono varchi
        if (sin !== null && (sg[5] || sin > 0.4)) { g.add(s); break; }
      }
    }
  }
  m.g = [...g].map((s) => segs[s].slice(0, 5).map((v) => Math.round(v * 10) / 10));
  ng += m.g.length;
}
console.log(`Varchi negli edifici: ${ng}`);
let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9, nb = 0, nr = 0;
for (const [k, m] of merged) {
  writeFileSync(join(OUT, `${k}.json`), JSON.stringify(m));
  const [cx, cz] = k.split('_').map(Number);
  minX = Math.min(minX, cx); maxX = Math.max(maxX, cx); minZ = Math.min(minZ, cz); maxZ = Math.max(maxZ, cz);
  nb += m.b.length; nr += m.r.length;
}
const index = { chunk: CHUNK, origin: ORIGIN, kx: KX, kz: KZ, min: [minX, minZ], max: [maxX, maxZ], keys: [...merged.keys()] };
writeFileSync(join(ROOT, 'public', 'map', 'index.json'), JSON.stringify(index));
console.log(`Chunk: ${merged.size}, edifici ${nb}, pezzi di strada ${nr}, area chunk x ${minX}..${maxX} z ${minZ}..${maxZ}`);
