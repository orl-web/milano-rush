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
