// Ritaglia una città da un estratto OSM in formato PBF (Geofabrik) e la divide in GRID×GRID tessere sul rettangolo AREA.
// La città si sceglie con --city (vedi tools/cities.mjs, default milano = Milano + hinterland in un cerchio di 40 km dal Duomo).
// Uso: node --max-old-space-size=4096 tools/extract-milano.mjs [--city <id>] [file.osm.pbf]
// Output: <rawDir>/tile_<r>_<c>.json  -> { bbox, elements: [...] }   (r, c da 0 a GRID-1; rawDir = data/raw per Milano, data/<id>/raw per le altre)
//   way:      { t:'w', id, tags, g:[lat,lon,...], n?:[nodeIds] (solo strade e tram), o?:1 }
//   relation: { t:'r', id, tags, m:[{ role, g:[lat,lon,...] }], o?:1 }   (multipoligoni)
//   o:1 = elemento della ZONA ESTERNA (nessun punto dentro il rettangolo interno): già filtrato con le
//         regole di tools/lighten.mjs, la semplificazione della forma la fanno convert-tile e build-graph.
// Ogni elemento finisce in UNA sola tessera (quella del suo primo punto utile).
// Due passate sul file per stare in poca memoria:
//   1) solo le relazioni: quali multipoligoni servono e quali vie li compongono
//   2) nodi (solo quelli nella zona importata, in array tipizzati ordinati per id), poi le vie, scritte subito su disco
import { openSync, readSync, closeSync, fstatSync, writeSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import Pbf from 'pbf';
import { MILANO, AREA, ORIGIN, KX, KZ, RADIUS, GRID, CITY } from './geo.mjs';
import { ARGS } from './cities.mjs';
import { outerKeepTags, ringAreaLL7, OUTER } from './lighten.mjs';

const SRC = ARGS[0] || CITY.pbfPath;
const OUT = CITY.rawDir;
console.log(`Città: ${CITY.name} (${CITY.id}), origine ${CITY.origin.lat}, ${CITY.origin.lon}, tessere ${GRID}x${GRID}, uscita ${OUT}`);
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (/^tile_\d+_\d+\.json$/.test(f)) rmSync(join(OUT, f));

// GRID arriva da geo.mjs

// ---- quali elementi tenere (zona interna: come prima) ----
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
  return t.type === 'multipolygon' && !!(t.building || t['building:part'] || (t.leisure && LEISURE.test(t.leisure)) ||
    (t.landuse && LANDUSE.test(t.landuse)) || (t.natural && NATURAL.test(t.natural)) || t.place === 'square' ||
    t.highway === 'pedestrian' || t.amenity === 'parking');
}

// coordinate in gradi interi da 1e-7
const M7 = { s: Math.round(MILANO.s * 1e7), n: Math.round(MILANO.n * 1e7), w: Math.round(MILANO.w * 1e7), e: Math.round(MILANO.e * 1e7) };
const inMilano7 = (la, lo) => la >= M7.s && la <= M7.n && lo >= M7.w && lo <= M7.e;
// dentro la zona importata: il cerchio (Milano) oppure il rettangolo AREA
const R2 = RADIUS * RADIUS;
const A7 = { s: Math.round(AREA.s * 1e7), n: Math.round(AREA.n * 1e7), w: Math.round(AREA.w * 1e7), e: Math.round(AREA.e * 1e7) };
function inCircle7(la, lo) {
  if (!RADIUS) return la >= A7.s && la <= A7.n && lo >= A7.w && lo <= A7.e;
  const dx = (lo * 1e-7 - ORIGIN.lon) * KX, dz = (la * 1e-7 - ORIGIN.lat) * KZ;
  return dx * dx + dz * dz <= R2;
}

// ---- lettura PBF, un blob alla volta ----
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
    else p.skip(tag);
  }, {});
  if (o.raw) return o.raw;
  if (o.zlib) return inflateSync(o.zlib);
  throw new Error('Formato di compressione del blob non supportato');
}
function forEachBlock(cb) {
  const fd = openSync(SRC, 'r'); const size = fstatSync(fd).size;
  let pos = 0, blocks = 0; const t0 = Date.now();
  const lenBuf = Buffer.alloc(4);
  while (pos < size) {
    readSync(fd, lenBuf, 0, 4, pos); pos += 4;
    const hlen = lenBuf.readUInt32BE(0);
    const hb = Buffer.alloc(hlen); readSync(fd, hb, 0, hlen, pos); pos += hlen;
    const header = readBlobHeader(new Pbf(hb), hlen);
    const blob = Buffer.alloc(header.datasize); readSync(fd, blob, 0, header.datasize, pos); pos += header.datasize;
    if (header.type !== 'OSMData') continue;
    cb(readBlob(blob));
    if (++blocks % 2000 === 0) console.log(`  blocchi ${blocks}, ${(pos / 1e6).toFixed(0)}/${(size / 1e6).toFixed(0)} MB, ${((Date.now() - t0) / 1000).toFixed(0)}s, RAM ${rss()} MB`);
  }
  closeSync(fd);
}
let peakRss = 0;
function rss() { const r = Math.round(process.memoryUsage().rss / 1e6); if (r > peakRss) peakRss = r; return r; }

// Legge l'intestazione di un PrimitiveBlock: tabella delle stringhe (letta solo se serve) e gruppi
function blockHead(data) {
  const pbf = new Pbf(data);
  let stPos = -1, stEnd = -1; const groups = [];
  let gran = 100, latOff = 0, lonOff = 0;
  pbf.readFields((tag, _, p) => {
    if (tag === 1) { const len = p.readVarint(); stPos = p.pos; stEnd = p.pos + len; p.pos = stEnd; }
    else if (tag === 2) { const len = p.readVarint(); groups.push([p.pos, p.pos + len]); p.pos += len; }
    else if (tag === 17) gran = p.readVarint();
    else if (tag === 19) latOff = p.readVarint(true);
    else if (tag === 20) lonOff = p.readVarint(true);
  }, null);
  let st = null;
  const strings = () => {
    if (st) return st;
    const keep = pbf.pos; // la lettura in corso continua da dove era
    st = []; pbf.pos = stPos;
    while (pbf.pos < stEnd) { const val = pbf.readVarint(); if ((val >> 3) === 1) st.push(pbf.readString()); else pbf.skip(val); }
    pbf.pos = keep;
    return st;
  };
  return { pbf, groups, gran, latOff, lonOff, strings };
}
function readPacked(p, kind) {
  const end = p.readVarint() + p.pos; const arr = [];
  while (p.pos < end) arr.push(kind === 's' ? p.readSVarint() : p.readVarint());
  return arr;
}
function tagsFrom(keys, vals, st) {
  const t = {};
  for (let i = 0; i < keys.length; i++) t[st[keys[i]]] = st[vals[i]];
  return t;
}
// elenco crescente di id (Float64Array ordinato) con ricerca binaria
function sortedUnique(arr, n) {
  const a = arr.subarray(0, n).sort(); let k = 0;
  for (let i = 0; i < a.length; i++) if (i === 0 || a[i] !== a[k - 1]) a[k++] = a[i];
  return a.slice(0, k);
}
function bsearch(a, n, v) {
  let lo = 0, hi = n - 1;
  if (n === 0 || v < a[0] || v > a[hi]) return -1;
  while (lo <= hi) { const m = (lo + hi) >>> 1; const x = a[m]; if (x < v) lo = m + 1; else if (x > v) hi = m - 1; else return m; }
  return -1;
}

const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(0);

// ================= PASSATA 1: relazioni =================
console.log(`Passata 1 (multipoligoni) su ${SRC} ...`);
const keptRelations = [];
let memIds = new Float64Array(1 << 20), memN = 0;
forEachBlock((data) => {
  const { pbf, groups, strings } = blockHead(data);
  for (const [gs, ge] of groups) {
    pbf.pos = gs;
    while (pbf.pos < ge) {
      const val = pbf.readVarint(); const tag = val >> 3;
      const len = pbf.readVarint(); const end = pbf.pos + len;
      if (tag !== 4) { pbf.pos = end; continue; }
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
      pbf.pos = end;
      if (!keys.length) continue;
      const st = strings();
      const tags = tagsFrom(keys, vals, st);
      if (!keepRelation(tags)) continue;
      let m = 0; const members = [];
      for (let i = 0; i < memids.length; i++) {
        m += memids[i];
        if (types[i] !== 1) continue;
        members.push({ id: m, role: st[roles[i]] || '' });
        if (memN === memIds.length) { const b = new Float64Array(memIds.length * 2); b.set(memIds); memIds = b; }
        memIds[memN++] = m;
      }
      if (members.length) keptRelations.push({ id, tags, members });
    }
  }
});
memIds = sortedUnique(memIds, memN); memN = memIds.length;
console.log(`Passata 1 finita in ${secs()}s: ${keptRelations.length} multipoligoni utili, ${memN} vie che li compongono.`);

// ================= PASSATA 2: nodi e vie =================
// nodi nella zona importata: id (ordinati, come nel file PBF) e coordinate in 1e-7 gradi
let nId = new Float64Array(1 << 24), nLat = new Int32Array(1 << 24), nLon = new Int32Array(1 << 24), nCount = 0;
let lastId = -Infinity;
function addNode(id, la, lo) {
  if (id <= lastId) throw new Error(`I nodi nel PBF non sono ordinati per id (${id} dopo ${lastId})`);
  lastId = id;
  if (!inCircle7(la, lo)) return;
  if (nCount === nId.length) {
    const cap = Math.ceil(nId.length * 1.5);
    let a = new Float64Array(cap); a.set(nId); nId = a;
    let b = new Int32Array(cap); b.set(nLat); nLat = b;
    let c = new Int32Array(cap); c.set(nLon); nLon = c;
  }
  nId[nCount] = id; nLat[nCount] = la; nLon[nCount] = lo; nCount++;
}

// tessere su disco, scritte man mano
const dLat = (AREA.n - AREA.s) / GRID, dLon = (AREA.e - AREA.w) / GRID;
const tiles = [];
for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
  const name = `${r}_${c}`;
  const fd = openSync(join(OUT, `tile_${name}.json`), 'w');
  const bbox = { s: AREA.s + r * dLat, n: AREA.s + (r + 1) * dLat, w: AREA.w + c * dLon, e: AREA.w + (c + 1) * dLon };
  writeSync(fd, `{"bbox":${JSON.stringify(bbox)},"elements":[\n`);
  tiles.push({ name, fd, buf: [], size: 0, count: 0 });
}
function tileIndex(la, lo) {
  const r = Math.min(GRID - 1, Math.max(0, Math.floor((la * 1e-7 - AREA.s) / dLat)));
  const c = Math.min(GRID - 1, Math.max(0, Math.floor((lo * 1e-7 - AREA.w) / dLon)));
  return r * GRID + c;
}
function emit(ti, el) {
  const t = tiles[ti];
  const s = (t.count ? ',\n' : '') + JSON.stringify(el);
  t.buf.push(s); t.size += s.length; t.count++;
  if (t.size > 1 << 20) { writeSync(t.fd, t.buf.join('')); t.buf = []; t.size = 0; }
}
const toDeg = (g7) => { const g = new Array(g7.length); for (let i = 0; i < g7.length; i++) g[i] = g7[i] / 1e7; return g; };

const signalNodes = [];
const memberGeom = new Map(); // id via -> Int32Array [lat7, lon7, ...] (solo punti nella zona importata)
const stats = { nodes: 0, ways: 0, inner: 0, outer: 0, outerDropped: 0, relInner: 0, relOuter: 0, relDropped: 0 };
let refs = new Float64Array(1 << 16), idx = new Int32Array(1 << 16);

console.log('Passata 2 (nodi e vie) ...');
forEachBlock((data) => {
  const { pbf, groups, gran, latOff, lonOff, strings } = blockHead(data);
  const to7 = (v, off) => Math.round((off + gran * v) / 100);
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
        const st = kv.length ? strings() : null;
        for (let i = 0; i < ids.length; i++) {
          id += ids[i]; la += lats[i]; lo += lons[i];
          const la7 = to7(la, latOff), lo7 = to7(lo, lonOff);
          addNode(id, la7, lo7);
          if (st) {
            let kind = null;
            while (q < kv.length && kv[q] !== 0) {
              const k = st[kv[q]], v = st[kv[q + 1]];
              if ((k === 'highway' && v === 'traffic_signals') || (k === 'crossing' && v === 'traffic_signals') || (k === 'railway' && v === 'tram_stop'))
                kind = k === 'railway' ? 'tram_stop' : k === 'crossing' ? 'crossing' : 'signals';
              if (kind) signalNodes.push({ id, lat: la7 / 1e7, lon: lo7 / 1e7, kind, keep: inCircle7(la7, lo7) });
              kind = null;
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
        addNode(id, to7(la, latOff), to7(lo, lonOff)); stats.nodes++;
      } else if (tag === 3) { // Way
        let id = 0, keys = null, vals = null, nr = 0;
        while (pbf.pos < end) {
          const v = pbf.readVarint(); const t = v >> 3;
          if (t === 1) id = pbf.readVarint(true);
          else if (t === 2) keys = readPacked(pbf, 'u');
          else if (t === 3) vals = readPacked(pbf, 'u');
          else if (t === 8) {
            const e2 = pbf.readVarint() + pbf.pos; let r = 0;
            while (pbf.pos < e2) {
              if (nr === refs.length) { const a = new Float64Array(refs.length * 2); a.set(refs); refs = a; idx = new Int32Array(refs.length); }
              r += pbf.readSVarint(); refs[nr++] = r;
            }
          } else pbf.skip(v);
        }
        pbf.pos = end;
        stats.ways++;
        let found = 0;
        for (let i = 0; i < nr; i++) { const k = bsearch(nId, nCount, refs[i]); idx[i] = k; if (k >= 0) found++; }
        if (!found) continue;
        const g7 = new Int32Array(found * 2); let inner = false;
        for (let i = 0, j = 0; i < nr; i++) {
          const k = idx[i]; if (k < 0) continue;
          g7[j++] = nLat[k]; g7[j++] = nLon[k];
          if (!inner && inMilano7(nLat[k], nLon[k])) inner = true;
        }
        if (bsearch(memIds, memN, id) >= 0) memberGeom.set(id, g7);
        if (!keys || !keys.length || found < 2) continue;
        const tags = tagsFrom(keys, vals, strings());
        if (!keepTags(tags)) continue;
        if (!inner) {
          // zona esterna: si scarta subito quello che non serve
          if (!outerKeepTags(tags)) { stats.outerDropped++; continue; }
          const closed = refs[0] === refs[nr - 1];
          if (tags.building && tags.building !== 'no') {
            if (ringAreaLL7(g7) < OUTER.minBuilding) { stats.outerDropped++; continue; }
          } else if (!tags.highway && closed && !tags.waterway && !tags.railway) {
            if (ringAreaLL7(g7) < OUTER.minArea) { stats.outerDropped++; continue; }
          }
        }
        const el = { t: 'w', id, tags, g: toDeg(g7) };
        if (tags.highway || tags.railway === 'tram') { const n = []; for (let i = 0; i < nr; i++) if (idx[i] >= 0) n.push(refs[i]); el.n = n; }
        if (!inner) el.o = 1;
        inner ? stats.inner++ : stats.outer++;
        emit(tileIndex(g7[0], g7[1]), el);
      } else pbf.pos = end;
      pbf.pos = end;
    }
  }
});
console.log(`Passata 2 finita in ${secs()}s: ${stats.nodes} nodi nel file, ${nCount} nella zona importata; ${stats.ways} vie nel file.`);
console.log(`Vie tenute: ${stats.inner} nella zona interna, ${stats.outer} nella zona esterna (scartate dall'alleggerimento ${stats.outerDropped}). RAM ${rss()} MB`);
nId = nLat = nLon = null;

// ---- multipoligoni ----
for (const rel of keptRelations) {
  const m = []; let innerIdx = -1;
  for (const mem of rel.members) {
    const g7 = memberGeom.get(mem.id);
    if (!g7 || g7.length < 4) continue;
    if (innerIdx < 0 && inMilano7(g7[0], g7[1])) innerIdx = m.length;
    m.push({ role: mem.role, g7 });
  }
  if (!m.length) { stats.relDropped++; continue; }
  const inner = innerIdx >= 0;
  if (!inner) {
    const t = rel.tags;
    const isB = t.building && t.building !== 'no';
    if (!isB && !(outerKeepTags(t) && !t.highway)) { stats.relDropped++; continue; }
  }
  const first = m[inner ? innerIdx : 0].g7;
  const el = { t: 'r', id: rel.id, tags: rel.tags, m: m.map((x) => ({ role: x.role, g: toDeg(x.g7) })) };
  if (!inner) el.o = 1;
  inner ? stats.relInner++ : stats.relOuter++;
  emit(tileIndex(first[0], first[1]), el);
}
console.log(`Multipoligoni: ${stats.relInner} nella zona interna, ${stats.relOuter} nella zona esterna, scartati ${stats.relDropped}.`);

for (const t of tiles) {
  t.buf.push('\n]}'); writeSync(t.fd, t.buf.join('')); closeSync(t.fd);
}
const counts = tiles.map((t) => t.count);
console.log(`Tessere ${GRID}x${GRID}: elementi per tessera min ${Math.min(...counts)}, max ${Math.max(...counts)}.`);

// semafori, attraversamenti e fermate del tram (nodi OSM) dentro la zona importata
const sigNodes = signalNodes.filter((s) => s.keep).map(({ id, lat, lon, kind }) => ({ id, lat, lon, kind, wayCount: 0 }));
writeFileSync(join(OUT, 'signals.json'), JSON.stringify(sigNodes));
console.log(`Semafori/attraversamenti/fermate tram: ${sigNodes.length}`);
console.log(`Fatto in ${secs()}s. Picco di memoria circa ${peakRss} MB.`);
