// Converte una tessera grezza (<rawDir>/tile_r_c.json) in pezzi di chunk da 400 m in coordinate di gioco.
// Uso: node tools/convert-tile.mjs [--city <id>] <riga> <colonna>     (da 0 a GRID-1, GRID della città in cities.mjs)
// Gli elementi con o:1 (zona esterna, fuori dal rettangolo interno) vengono alleggeriti con le regole di lighten.mjs.
// Output: <partsDir>/tile_r_c/<cx>_<cz>.json  +  <partsDir>/tile_r_c/_stats.json
// (rawDir/partsDir: data/raw e data/parts per Milano, data/<id>/raw e data/<id>/parts per le altre città)
// Formato chunk:
//   b: [[altezza, quotaMin, id, x0,z0, x1,z1, ...]]           edifici (anello esterno)
//   r: [[classe, larghezza, flags, x0,z0, x1,z1, ...]]        strade (flags: 1 auto, 2 piedi, 4 senso unico, 8 senso unico inverso, 16 tram, 32 ponte, 64 passaggio sotto un edificio)
//   a: [[tipo, x0,z0, ...]]                                   aree
//   l: [[tipo, larghezza, x0,z0, ...]]                        linee (canali, binari, muri)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { project, chunkKey, CHUNK, roadInfo, buildingHeight, areaKind, lineKind, GRID, CITY } from './geo.mjs';
import { ARGS } from './cities.mjs';
import { OUTER, simplify, minAreaRect } from './lighten.mjs';

const [r, c] = ARGS.map(Number);
if (!(r >= 0 && r < GRID && c >= 0 && c < GRID)) { console.error(`Uso: node tools/convert-tile.mjs [--city <id>] <riga 0-${GRID - 1}> <colonna 0-${GRID - 1}>`); process.exit(2); }
const name = `tile_${r}_${c}`;
const raw = JSON.parse(readFileSync(join(CITY.rawDir, `${name}.json`), 'utf8'));
const outDir = join(CITY.partsDir, name);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const chunks = new Map();
const getChunk = (k) => { let ch = chunks.get(k); if (!ch) { ch = { b: [], r: [], a: [], l: [] }; chunks.set(k, ch); } return ch; };
const stats = { input: raw.elements.length, outerBuildings: 0, outerRoads: 0, outerAreas: 0, outerLines: 0, buildings: 0, buildingParts: 0, roads: 0, roadPieces: 0, areas: 0, lines: 0, skipped: 0, skippedReasons: {}, roadKm: 0, named: {} };
const skip = (why) => { stats.skipped++; stats.skippedReasons[why] = (stats.skippedReasons[why] || 0) + 1; };

function toXY(g) {
  const out = [];
  for (let i = 0; i < g.length; i += 2) {
    const [x, z] = project(g[i], g[i + 1]);
    const n = out.length;
    if (n >= 2 && Math.abs(out[n - 2] - x) < 0.05 && Math.abs(out[n - 1] - z) < 0.05) continue; // punti doppi
    out.push(x, z);
  }
  return out;
}
function centroid(p) { let x = 0, z = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / n, z / n]; }
function openRing(p) { const n = p.length; if (n >= 4 && p[0] === p[n - 2] && p[1] === p[n - 1]) return p.slice(0, n - 2); return p; }
function polyArea(p) { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; }

// Divide una polilinea in pezzi, uno per chunk attraversato (ogni segmento va nel chunk del suo punto medio)
function splitByChunk(p) {
  const pieces = []; let cur = null, curKey = null;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const k = chunkKey((p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    if (k !== curKey) { cur = [p[i], p[i + 1]]; curKey = k; pieces.push([k, cur]); }
    cur.push(p[i + 2], p[i + 3]);
  }
  return pieces;
}
// Densifica i segmenti lunghi così che nessun segmento attraversi più di un chunk senza punti intermedi
function densify(p, maxLen = CHUNK / 4) {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const x0 = out[out.length - 2], z0 = out[out.length - 1], x1 = p[i], z1 = p[i + 1];
    const d = Math.hypot(x1 - x0, z1 - z0); const n = Math.ceil(d / maxLen);
    for (let k = 1; k < n; k++) out.push(Math.round((x0 + (x1 - x0) * k / n) * 10) / 10, Math.round((z0 + (z1 - z0) * k / n) * 10) / 10);
    out.push(x1, z1);
  }
  return out;
}
// Restituisce true (aggiunto), false (forma degenere) oppure null (tolto dall'alleggerimento dell'hinterland)
function addPolygon(kind, ring, target, extra, outer = false) {
  let p = openRing(ring);
  if (p.length < 6) return false;
  if (Math.abs(polyArea(p)) < 1) return false;
  if (outer) {
    const area = Math.abs(polyArea(p));
    if (target === 'b') {
      if (area < OUTER.minBuilding) { skip(`hinterland: edificio sotto ${OUTER.minBuilding} m²`); return null; }
      if (p.length / 2 > OUTER.maxBuildingVerts) { const q = minAreaRect(p); if (q) p = q; }
    } else {
      if (!OUTER.areaKinds.has(kind)) { skip('hinterland: tipo di area non tenuto'); return null; }
      if (area < OUTER.minArea) { skip(`hinterland: area sotto ${OUTER.minArea} m²`); return null; }
      const s = simplify([...p, p[0], p[1]], OUTER.areaTol);
      if (s.length >= 8) p = s.slice(0, -2);
    }
  }
  const [cx, cz] = centroid(p);
  getChunk(chunkKey(cx, cz))[target].push([...extra, ...p]);
  if (outer) target === 'b' ? stats.outerBuildings++ : stats.outerAreas++;
  return true;
}
function noteName(t) { if (t.name && (t.building || t.leisure || t.tourism || t.historic || t.amenity === 'place_of_worship')) stats.named[t.name] = 1; }

for (const el of raw.elements) {
  const t = el.tags || {};
  const outer = el.o === 1; // hinterland: va alleggerito
  noteName(t);
  if (el.t === 'w') {
    const p = toXY(el.g);
    if (p.length < 4) { skip('troppo corta'); continue; }
    const isBuilding = t.building || t['building:part'];
    if (isBuilding && t.building !== 'no') {
      if (outer && !t.building) { skip('hinterland: building:part'); continue; }
      const [h, min] = buildingHeight(t, el.id);
      const res = addPolygon(0, p, 'b', [h, min, el.id], outer);
      if (res) { t['building:part'] && !t.building ? stats.buildingParts++ : stats.buildings++; } else if (res === false) skip('edificio degenere');
      continue;
    }
    if (t.highway) {
      const info = roadInfo(t);
      const ak = areaKind(t);
      if (t.area === 'yes' && ak) { const res = addPolygon(ak, p, 'a', [ak], outer); if (res) stats.areas++; else if (res === false) skip('area degenere'); continue; }
      if (!info) { skip(`strada esclusa (${t.highway}${t.tunnel ? ' tunnel' : ''})`); continue; }
      if (outer && info.cls > OUTER.maxRoadClass) { skip('hinterland: strada minore'); continue; }
      const flags = (info.car ? 1 : 0) | (info.foot ? 2 : 0) | (info.oneway === 1 ? 4 : 0) | (info.oneway === -1 ? 8 : 0) | (info.tram ? 16 : 0) | (info.bridge ? 32 : 0) | (info.passage ? 64 : 0);
      const d = densify(outer ? simplify(p, OUTER.roadTol) : p);
      for (let i = 2; i < d.length; i += 2) stats.roadKm += Math.hypot(d[i] - d[i - 2], d[i + 1] - d[i - 1]) / 1000;
      for (const [k, piece] of splitByChunk(d)) { getChunk(k).r.push([info.cls, info.w, flags, info.surf, ...piece]); stats.roadPieces++; }
      stats.roads++; if (outer) stats.outerRoads++;
      continue;
    }
    const lk = lineKind(t);
    if (lk) {
      if (outer && lk[0] > 4) { skip('hinterland: muro o recinzione'); continue; }
      // un naviglio può essere anche area chiusa: se è chiuso e ha natural=water lo tratta areaKind
      const d = densify(outer ? simplify(p, OUTER.lineTol) : p);
      for (const [k, piece] of splitByChunk(d)) getChunk(k).l.push([lk[0], lk[1], ...piece]);
      stats.lines++; if (outer) stats.outerLines++;
      continue;
    }
    const ak = areaKind(t);
    if (ak) { const res = addPolygon(ak, p, 'a', [ak], outer); if (res) stats.areas++; else if (res === false) skip('area degenere'); continue; }
    skip('tag non usati');
  } else if (el.t === 'r') {
    const outers = el.m.filter((m) => m.role === 'outer' || m.role === '');
    if (!outers.length) { skip('multipoligono senza outer'); continue; }
    // unisce i pezzi di anello esterno che si toccano
    const segs = outers.map((m) => toXY(m.g)).filter((s) => s.length >= 4);
    const rings = [];
    while (segs.length) {
      let ring = segs.shift();
      let grown = true;
      while (grown && !(ring[0] === ring[ring.length - 2] && ring[1] === ring[ring.length - 1])) {
        grown = false;
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i]; const ex = ring[ring.length - 2], ez = ring[ring.length - 1];
          const near = (a, b, cc, d) => Math.abs(a - cc) < 0.3 && Math.abs(b - d) < 0.3;
          if (near(ex, ez, s[0], s[1])) { ring = ring.concat(s.slice(2)); }
          else if (near(ex, ez, s[s.length - 2], s[s.length - 1])) { const rev = []; for (let j = s.length - 2; j >= 0; j -= 2) rev.push(s[j], s[j + 1]); ring = ring.concat(rev.slice(2)); }
          else continue;
          segs.splice(i, 1); grown = true; break;
        }
      }
      rings.push(ring);
    }
    let ok = 0, dropped = 0;
    const isBuilding = t.building || t['building:part'];
    if (outer && isBuilding && !t.building) { skip('hinterland: building:part'); continue; }
    for (const ring of rings) {
      let res = false;
      if (isBuilding) { const [h, min] = buildingHeight(t, el.id); res = addPolygon(0, ring, 'b', [h, min, el.id], outer); if (res) stats.buildings++; }
      else { const ak = areaKind(t); if (ak) { res = addPolygon(ak, ring, 'a', [ak], outer); if (res) stats.areas++; } }
      if (res) ok++; else if (res === null) dropped++;
    }
    if (!ok && !dropped) skip('multipoligono non ricostruito');
  }
}

let files = 0;
for (const [k, ch] of chunks) { writeFileSync(join(outDir, `${k}.json`), JSON.stringify(ch)); files++; }
stats.roadKm = Math.round(stats.roadKm * 10) / 10;
stats.chunkFiles = files;
const allNames = Object.keys(stats.named);
stats.namedCount = allNames.length;
stats.namedSample = allNames.slice(0, 40);
delete stats.named;
writeFileSync(join(outDir, '_stats.json'), JSON.stringify({ tile: name, ...stats, names: allNames }, null, 1));
console.log(`OK ${name}: input=${stats.input} edifici=${stats.buildings} (hinterland ${stats.outerBuildings}) parti=${stats.buildingParts} strade=${stats.roads} (hinterland ${stats.outerRoads}, ${stats.roadKm} km) aree=${stats.areas} linee=${stats.lines} scartati=${stats.skipped} chunk=${files}`);
console.log('Motivi scarto:', JSON.stringify(stats.skippedReasons));
