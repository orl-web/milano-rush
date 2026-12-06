// Unisce i pezzi di chunk prodotti per ogni tessera in <outDir>/chunks/<cx>_<cz>.json e scrive <outDir>/index.json
// Uso: node tools/merge-chunks.mjs [--city <id>]      (outDir = public/map per Milano, public/map/<id> per le altre città)
// Lavora una fila di chunk alla volta (tenendo in memoria solo la fila sopra e quella sotto, che servono per i varchi),
// così regge anche la mappa grande con l'hinterland.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CHUNK, ORIGIN, KX, KZ, GRID, CITY } from './geo.mjs';

const PARTS = CITY.partsDir;
const OUT = join(CITY.outDir, 'chunks');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// quali tessere hanno un pezzo di ogni chunk
const tiles = readdirSync(PARTS).filter((d) => /^tile_\d+_\d+$/.test(d));
if (tiles.length !== GRID * GRID) console.warn(`ATTENZIONE: trovate ${tiles.length}/${GRID * GRID} tessere convertite`);
const where = new Map();
const tot = { buildings: 0, outerBuildings: 0, roads: 0, outerRoads: 0, areas: 0, outerAreas: 0, lines: 0, outerLines: 0 };
for (const t of tiles) {
  for (const f of readdirSync(join(PARTS, t))) {
    if (f === '_stats.json') { const s = JSON.parse(readFileSync(join(PARTS, t, f), 'utf8')); for (const k in tot) tot[k] += s[k] || 0; continue; }
    if (f.startsWith('_')) continue;
    const k = f.replace('.json', '');
    let l = where.get(k); if (!l) { l = []; where.set(k, l); } l.push(t);
  }
}
const keys = [...where.keys()].map((k) => k.split('_').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);

const cache = new Map(); // chunk uniti già letti (solo 3 file alla volta)
function load(k) {
  let m = cache.get(k);
  if (m) return m;
  const l = where.get(k); if (!l) return null;
  m = { b: [], r: [], a: [], l: [] };
  for (const t of l) {
    const part = JSON.parse(readFileSync(join(PARTS, t, `${k}.json`), 'utf8'));
    for (const key of ['b', 'r', 'a', 'l']) for (const e of part[key]) m[key].push(e);
  }
  m._z = Number(k.split('_')[1]);
  cache.set(k, m);
  return m;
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
function gates(cx, cz, m) {
  const segs = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const n = load(`${cx + i}_${cz + j}`); if (!n) continue;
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
  return [...g].map((s) => segs[s].slice(0, 5).map((v) => Math.round(v * 10) / 10));
}

let ng = 0, nb = 0, nr = 0, bytes = 0, biggest = ['', 0];
let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9;
let row = null;
for (const [cx, cz] of keys) {
  if (cz !== row) { // nuova fila: via dalla memoria le file che non servono più
    row = cz;
    for (const [k, m] of cache) if (m._z < cz - 1) cache.delete(k);
  }
  const k = `${cx}_${cz}`;
  const m = load(k);
  const out = { b: m.b, r: m.r, a: m.a, l: m.l, g: gates(cx, cz, m) };
  const s = JSON.stringify(out);
  writeFileSync(join(OUT, `${k}.json`), s);
  bytes += s.length; if (s.length > biggest[1]) biggest = [k, s.length];
  ng += out.g.length; nb += m.b.length; nr += m.r.length;
  minX = Math.min(minX, cx); maxX = Math.max(maxX, cx); minZ = Math.min(minZ, cz); maxZ = Math.max(maxZ, cz);
}
const index = { chunk: CHUNK, origin: ORIGIN, kx: KX, kz: KZ, min: [minX, minZ], max: [maxX, maxZ], keys: keys.map(([x, z]) => `${x}_${z}`) };
writeFileSync(join(CITY.outDir, 'index.json'), JSON.stringify(index));
console.log(`Varchi negli edifici: ${ng}`);
console.log(`Chunk: ${keys.length}, edifici ${nb}, pezzi di strada ${nr}, area chunk x ${minX}..${maxX} z ${minZ}..${maxZ}`);
console.log(`Peso dei chunk ${(bytes / 1e6).toFixed(1)} MB, il più grande ${biggest[0]} (${(biggest[1] / 1e3).toFixed(0)} kB)`);
console.log(`Dalle tessere: edifici ${tot.buildings} (hinterland ${tot.outerBuildings}), strade ${tot.roads} (hinterland ${tot.outerRoads}), aree ${tot.areas} (hinterland ${tot.outerAreas}), linee ${tot.lines} (hinterland ${tot.outerLines})`);
