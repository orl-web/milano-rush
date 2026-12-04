// Ritaglia il Comune di Milano da un estratto OSM in formato PBF (Geofabrik) e lo divide in 16 tessere.
// Uso: node --max-old-space-size=6144 tools/extract-milano.mjs [data/nord-ovest.osm.pbf]
// Output: data/raw/tile_<r>_<c>.json  -> { bbox, elements: [...] }
//   way:      { t:'w', id, tags, g:[lat,lon,...], n?:[nodeIds] (solo strade) }
//   relation: { t:'r', id, tags, m:[{ role, g:[lat,lon,...] }] }   (multipoligoni)
// Ogni elemento finisce in UNA sola tessera (quella del suo primo punto).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Pbf from 'pbf';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.argv[2] || join(ROOT, 'data', 'nord-ovest.osm.pbf');
const OUT = join(ROOT, 'data', 'raw');
mkdirSync(OUT, { recursive: true });

export const MILANO = { s: 45.3860, w: 9.0400, n: 45.5370, e: 9.2790 };
const GRID = 4;
const M = 0.006; // margine per non troncare le vie sul bordo
const NB = { s: MILANO.s - M, w: MILANO.w - M, n: MILANO.n + M, e: MILANO.e + M };

// ---- quali elementi tenere ----
const LEISURE = /^(park|garden|pitch|playground|stadium|sports_centre|track)$/;
const LANDUSE = /^(grass|forest|recreation_ground|meadow|village_green|cemetery|railway|construction|flowerbed)$/;
const NATURAL = /^(water|wood|scrub|grassland)$/;
const WATERWAY = /^(canal|river|stream)$/;
const RAILWAY = /^(tram|rail|light_rail|subway|narrow_gauge)$/;
const BARRIER = /^(wall|fence|retaining_wall|city_wall)$/;
function keepTags(t) {
  return !!(t.highway || t.building || t['building:part'] || (t.leisure && LEISURE.test(t.leisure)) ||
    (t.landuse && LANDUSE.test(t.landuse)) || (t.natural && NATURAL.test(t.natural)) ||
    (t.waterway && WATERWAY.test(t.waterway)) || (t.railway && RAILWAY.test(t.railway)) ||
    (t.barrier && BARRIER.test(t.barrier)) || t.amenity === 'parking' || t.place === 'square' || t.man_made === 'bridge');
}
function keepRelation(t) {
  return t.type === 'multipolygon' && (t.building || t['building:part'] || (t.leisure && LEISURE.test(t.leisure)) ||
    (t.landuse && LANDUSE.test(t.landuse)) || (t.natural && NATURAL.test(t.natural)) || t.place === 'square' ||
    t.highway === 'pedestrian' || t.amenity === 'parking');
}

// ---- lettura PBF ----
function readBlobHeader(pbf, end) {
  return pbf.readFields((tag, obj, p) => {
    if (tag === 1) obj.type = p.readString();
    else if (tag === 3) obj.datasize = p.readVarint();
  }, { type: '', datasize: 0 }, end);
}
function readBlob(buf) {
  const pbf = new Pbf(buf);
  const o = pbf.readFields((tag, obj, p) => {
    if (tag === 1) obj.raw = p.readBytes();
    else if (tag === 2) obj.rawSize = p.readVarint();
    else if (tag === 3) obj.zlib = p.readBytes();
    else p.skip ? p.skip(tag) : null;
  }, {});
  if (o.raw) return o.raw;
  if (o.zlib) return inflateSync(o.zlib);
  throw new Error('Formato di compressione del blob non supportato');
}

const nodeIndex = new Map(); // id -> indice in lat/lon
let nLat = new Float64Array(1 << 22), nLon = new Float64Array(1 << 22), nCount = 0;
function addNode(id, lat, lon) {
  if (lat < NB.s || lat > NB.n || lon < NB.w || lon > NB.e) return;
  if (nCount === nLat.length) {
    const a = new Float64Array(nLat.length * 2); a.set(nLat); nLat = a;
    const b = new Float64Array(nLon.length * 2); b.set(nLon); nLon = b;
  }
  nodeIndex.set(id, nCount); nLat[nCount] = lat; nLon[nCount] = lon; nCount++;
}

const signalNodes = [];          // semafori e fermate del tram
const keptWays = [];             // vie con tag utili
const untaggedWays = new Map();  // id -> refs (servono per i multipoligoni)
const keptRelations = [];
const stats = { blocks: 0, nodes: 0, ways: 0, relations: 0 };

function tagsFrom(keys, vals, st) {
  const t = {};
  for (let i = 0; i < keys.length; i++) t[st[keys[i]]] = st[vals[i]];
  return t;
}
function readPacked(p, kind) {
  const end = p.readVarint() + p.pos; const arr = [];
  while (p.pos < end) arr.push(kind === 's' ? p.readSVarint() : p.readVarint());
  return arr;
}

function processPrimitiveBlock(data) {
  const pbf = new Pbf(data);
  const st = []; const groups = [];
  let gran = 100, latOff = 0, lonOff = 0;
  pbf.readFields((tag, _, p) => {
    if (tag === 1) {
      const end = p.readVarint() + p.pos;
      while (p.pos < end) {
        const val = p.readVarint();
        if ((val >> 3) === 1) st.push(p.readString()); else p.skip(val);
      }
    } else if (tag === 2) {
      const len = p.readVarint(); groups.push([p.pos, p.pos + len]); p.pos += len;
    } else if (tag === 17) gran = p.readVarint();
    else if (tag === 19) latOff = p.readVarint(true);
    else if (tag === 20) lonOff = p.readVarint(true);
  }, null);
  const toDeg = (v, off) => 1e-9 * (off + gran * v);

  for (const [gs, ge] of groups) {
    pbf.pos = gs;
    while (pbf.pos < ge) {
      const val = pbf.readVarint(); const tag = val >> 3;
      const len = pbf.readVarint(); const end = pbf.pos + len;
      if (tag === 2) { // DenseNodes
        let ids = [], lats = [], lons = [], kv = [];
        while (pbf.pos < end) {
          const v = pbf.readVarint(); const t = v >> 3;
          if (t === 1) ids = readPacked(pbf, 's');
          else if (t === 8) lats = readPacked(pbf, 's');
          else if (t === 9) lons = readPacked(pbf, 's');
          else if (t === 10) kv = readPacked(pbf, 'u');
          else pbf.skip(v);
        }
        let id = 0, la = 0, lo = 0, q = 0;
        for (let i = 0; i < ids.length; i++) {
          id += ids[i]; la += lats[i]; lo += lons[i];
          const lat = toDeg(la, latOff), lon = toDeg(lo, lonOff);
          addNode(id, lat, lon);
          // tag del nodo: cerchiamo i semafori
          if (kv.length) {
            while (q < kv.length && kv[q] !== 0) {
              const k = st[kv[q]], val = st[kv[q + 1]];
              if (((k === 'highway' && val === 'traffic_signals') || (k === 'crossing' && val === 'traffic_signals') || (k === 'railway' && val === 'tram_stop')) &&
                lat >= MILANO.s && lat <= MILANO.n && lon >= MILANO.w && lon <= MILANO.e) signalNodes.push({ id, lat, lon, kind: k === 'railway' ? 'tram_stop' : k === 'crossing' ? 'crossing' : 'signals' });
              q += 2;
            }
            q++;
          }
        }
        stats.nodes += ids.length;
      } else if (tag === 1) { // Node non denso
        let id = 0, la = 0, lo = 0;
        while (pbf.pos < end) {
          const v = pbf.readVarint(); const t = v >> 3;
          if (t === 1) id = pbf.readSVarint(); else if (t === 8) la = pbf.readSVarint(); else if (t === 9) lo = pbf.readSVarint(); else pbf.skip(v);
        }
        addNode(id, toDeg(la, latOff), toDeg(lo, lonOff)); stats.nodes++;
      } else if (tag === 3) { // Way
        let id = 0, keys = [], vals = [], refs = [];
        while (pbf.pos < end) {
          const v = pbf.readVarint(); const t = v >> 3;
          if (t === 1) id = pbf.readVarint(true);
          else if (t === 2) keys = readPacked(pbf, 'u');
          else if (t === 3) vals = readPacked(pbf, 'u');
          else if (t === 8) refs = readPacked(pbf, 's');
          else pbf.skip(v);
        }
        stats.ways++;
        let r = 0; const abs = new Array(refs.length);
        let inside = false;
        for (let i = 0; i < refs.length; i++) { r += refs[i]; abs[i] = r; if (!inside && nodeIndex.has(r)) inside = true; }
        if (!inside) continue;
        if (keys.length) {
          const tags = tagsFrom(keys, vals, st);
          if (keepTags(tags)) { keptWays.push({ id, tags, refs: abs }); continue; }
        }
        untaggedWays.set(id, abs);
      } else if (tag === 4) { // Relation
        let id = 0, keys = [], vals = [], roles = [], memids = [], types = [];
        while (pbf.pos < end) {
          const v = pbf.readVarint(); const t = v >> 3;
          if (t === 1) id = pbf.readVarint(true);
          else if (t === 2) keys = readPacked(pbf, 'u');
          else if (t === 3) vals = readPacked(pbf, 'u');
          else if (t === 8) roles = readPacked(pbf, 'u');
          else if (t === 9) memids = readPacked(pbf, 's');
          else if (t === 10) types = readPacked(pbf, 'u');
          else pbf.skip(v);
        }
        stats.relations++;
        if (!keys.length) continue;
        const tags = tagsFrom(keys, vals, st);
        if (!keepRelation(tags)) continue;
        let m = 0; const members = [];
        for (let i = 0; i < memids.length; i++) { m += memids[i]; if (types[i] === 1) members.push({ id: m, role: st[roles[i]] || '' }); }
        keptRelations.push({ id, tags, members });
      } else pbf.pos = end;
      pbf.pos = end;
    }
  }
}

function geomOf(refs) {
  const g = [];
  for (const r of refs) { const i = nodeIndex.get(r); if (i !== undefined) g.push(+nLat[i].toFixed(7), +nLon[i].toFixed(7)); }
  return g;
}
function tileOf(lat, lon) {
  const r = Math.min(GRID - 1, Math.max(0, Math.floor((lat - MILANO.s) / ((MILANO.n - MILANO.s) / GRID))));
  const c = Math.min(GRID - 1, Math.max(0, Math.floor((lon - MILANO.w) / ((MILANO.e - MILANO.w) / GRID))));
  return `${r}_${c}`;
}
function insideCity(lat, lon) { return lat >= MILANO.s && lat <= MILANO.n && lon >= MILANO.w && lon <= MILANO.e; }

// ---- main ----
const t0 = Date.now();
console.log(`Leggo ${SRC} ...`);
const file = readFileSync(SRC);
let pos = 0;
while (pos < file.length) {
  const hlen = file.readUInt32BE(pos); pos += 4;
  const hp = new Pbf(file.subarray(pos, pos + hlen));
  const header = readBlobHeader(hp, hlen); pos += hlen;
  const blob = file.subarray(pos, pos + header.datasize); pos += header.datasize;
  if (header.type !== 'OSMData') continue;
  processPrimitiveBlock(readBlob(blob));
  if (++stats.blocks % 2000 === 0) console.log(`  blocchi ${stats.blocks}, nodi Milano ${nCount}, vie tenute ${keptWays.length}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
console.log(`Lettura finita: ${stats.nodes} nodi, ${stats.ways} vie, ${stats.relations} relazioni totali nel file.`);
console.log(`Nella zona di Milano: ${nCount} nodi, ${keptWays.length} vie utili, ${keptRelations.length} multipoligoni.`);

const tiles = {};
for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
  const dLat = (MILANO.n - MILANO.s) / GRID, dLon = (MILANO.e - MILANO.w) / GRID;
  tiles[`${r}_${c}`] = { bbox: { s: MILANO.s + r * dLat, n: MILANO.s + (r + 1) * dLat, w: MILANO.w + c * dLon, e: MILANO.w + (c + 1) * dLon }, elements: [] };
}
let dropped = 0;
for (const w of keptWays) {
  const g = geomOf(w.refs);
  if (g.length < 4) { dropped++; continue; }
  // primo punto dentro la città
  let k = -1;
  for (let i = 0; i < g.length; i += 2) if (insideCity(g[i], g[i + 1])) { k = i; break; }
  if (k < 0) { dropped++; continue; }
  const el = { t: 'w', id: w.id, tags: w.tags, g };
  if (w.tags.highway || w.tags.railway === 'tram') el.n = w.refs.filter((r) => nodeIndex.has(r));
  tiles[tileOf(g[k], g[k + 1])].elements.push(el);
}
const keptById = new Map(keptWays.map((w) => [w.id, w]));
for (const rel of keptRelations) {
  const m = [];
  for (const mem of rel.members) {
    let refs = untaggedWays.get(mem.id);
    if (!refs) { const kw = keptById.get(mem.id); if (kw) refs = kw.refs; }
    if (!refs) continue;
    const g = geomOf(refs);
    if (g.length >= 4) m.push({ role: mem.role, g });
  }
  if (!m.length) { dropped++; continue; }
  const first = m.find((x) => insideCity(x.g[0], x.g[1]));
  if (!first) { dropped++; continue; }
  tiles[tileOf(first.g[0], first.g[1])].elements.push({ t: 'r', id: rel.id, tags: rel.tags, m });
}
for (const [k, tile] of Object.entries(tiles)) {
  writeFileSync(join(OUT, `tile_${k}.json`), JSON.stringify(tile));
  console.log(`tile_${k}: ${tile.elements.length} elementi`);
}
console.log(`Scartati (fuori città o senza geometria): ${dropped}. Tempo totale ${((Date.now() - t0) / 1000).toFixed(0)}s`);
// semafori (nodi OSM): servono al gioco per i semafori veri agli incroci
const sigNodes = signalNodes.map((s) => ({ ...s, wayCount: 0 }));
writeFileSync(join(OUT, 'signals.json'), JSON.stringify(sigNodes));
console.log(`Semafori/attraversamenti/fermate tram: ${sigNodes.length}`);
