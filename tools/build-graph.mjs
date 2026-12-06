// Costruisce il grafo stradale della città (incroci = nodi, tratti di strada = archi) dalle tessere grezze.
// Uso: node --max-old-space-size=4096 tools/build-graph.mjs [--city <id>]
// Output: <outDir>/graph.bin   (public/map per Milano, public/map/<id> per le altre città)
//   header Int32[4]: magic 0x4D494C31, nNodi, nArchi, nPuntiGeom
//   nodi   Float32[nNodi*2]       x,z
//   archi  Int32[nArchi*5]        a, b, flags | (classe<<8), offsetGeom, lunghezzaGeom (in punti)
//   lungh  Float32[nArchi]        lunghezza in metri
//   geom   Float32[nPunti*2]      polilinee degli archi (da a verso b)
// flags: 1 auto, 2 piedi, 4 senso unico (solo a->b), 16 tram, 32 ponte, 64 passaggio sotto un edificio
// Nella zona esterna (elementi con o:1) ci sono solo le strade delle classi 1-8 (già filtrate dall'estrazione)
// e la forma di ogni arco è semplificata a 1,5 m (gli incroci restano dove sono).
// Due passate sulle tessere, una alla volta, con array tipizzati: regge anche con poca memoria.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { project, roadInfo, CITY } from './geo.mjs';
import { OUTER, simplify } from './lighten.mjs';

const RAW = CITY.rawDir;
const OUT = CITY.outDir;
mkdirSync(OUT, { recursive: true });
const t0 = Date.now();

// array tipizzato che cresce da solo
class Grow {
  constructor(T, cap = 1 << 20) { this.T = T; this.a = new T(cap); this.n = 0; }
  push(v) { if (this.n === this.a.length) { const b = new this.T(Math.ceil(this.a.length * 1.6)); b.set(this.a); this.a = b; } this.a[this.n++] = v; }
  get(i) { return this.a[i]; }
  view() { return this.a.subarray(0, this.n); }
}

const tileFiles = readdirSync(RAW).filter((f) => /^tile_\d+_\d+\.json$/.test(f)).sort();
function forEachRoad(cb) {
  for (const f of tileFiles) {
    const tile = JSON.parse(readFileSync(join(RAW, f), 'utf8'));
    for (const el of tile.elements) {
      if (el.t !== 'w' || !el.tags.highway || !el.n) continue;
      const info = roadInfo(el.tags);
      if (!info) continue;
      if (!info.car && !info.foot) continue;
      if (el.o === 1 && info.cls > OUTER.maxRoadClass) continue;
      if (el.n.length * 2 !== el.g.length || el.n.length < 2) continue;
      cb(el, info);
    }
  }
}

// ---- passata 1: quante volte è usato ogni nodo OSM (gli estremi contano 2) ----
const refs = new Grow(Float64Array, 1 << 22);
let nWays = 0;
forEachRoad((el) => {
  nWays++;
  const n = el.n;
  for (let i = 0; i < n.length; i++) { refs.push(n[i]); if (i === 0 || i === n.length - 1) refs.push(n[i]); }
});
const sorted = refs.view().sort();
const ids = new Float64Array(sorted.length); const use = new Uint8Array(sorted.length); let nIds = 0;
for (let i = 0; i < sorted.length; i++) {
  if (nIds && ids[nIds - 1] === sorted[i]) { if (use[nIds - 1] < 255) use[nIds - 1]++; }
  else { ids[nIds] = sorted[i]; use[nIds] = 1; nIds++; }
}
refs.a = null;
function find(id) {
  let lo = 0, hi = nIds - 1;
  while (lo <= hi) { const m = (lo + hi) >>> 1; const x = ids[m]; if (x < id) lo = m + 1; else if (x > id) hi = m - 1; else return m; }
  return -1;
}
console.log(`Vie stradali: ${nWays}, nodi OSM usati: ${nIds} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);

// ---- passata 2: archi tra un incrocio e l'altro ----
const gid = new Int32Array(nIds).fill(-1);
const nodes = new Grow(Float32Array), edges = new Grow(Int32Array), lengths = new Grow(Float32Array), geom = new Grow(Float32Array, 1 << 23);
function graphNode(k, lat, lon) {
  if (gid[k] < 0) { gid[k] = nodes.n / 2; const [x, z] = project(lat, lon); nodes.push(x); nodes.push(z); }
  return gid[k];
}
let carKm = 0, footKm = 0, outerKm = 0;
forEachRoad((el, info) => {
  const { n, g } = el; const outer = el.o === 1;
  let start = 0, kStart = find(n[0]);
  for (let i = 1; i < n.length; i++) {
    const ki = find(n[i]);
    if (i < n.length - 1 && use[ki] < 2) continue;
    let pts = [];
    for (let k = start; k <= i; k++) pts.push(...project(g[2 * k], g[2 * k + 1]));
    if (outer) pts = simplify(pts, OUTER.roadTol);
    let a = graphNode(kStart, g[2 * start], g[2 * start + 1]);
    let b = graphNode(ki, g[2 * i], g[2 * i + 1]);
    if (info.oneway === -1) { const rev = []; for (let k = pts.length - 2; k >= 0; k -= 2) rev.push(pts[k], pts[k + 1]); pts = rev; [a, b] = [b, a]; }
    let len = 0; for (let k = 2; k < pts.length; k += 2) len += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
    if (a !== b && len > 0.2) {
      const flags = (info.car ? 1 : 0) | (info.foot ? 2 : 0) | (info.oneway ? 4 : 0) | (info.tram ? 16 : 0) | (info.bridge ? 32 : 0) | (info.passage ? 64 : 0);
      edges.push(a); edges.push(b); edges.push(flags | (info.cls << 8)); edges.push(geom.n / 2); edges.push(pts.length / 2);
      lengths.push(len);
      for (const v of pts) geom.push(v);
      if (flags & 1) carKm += len / 1000;
      if (flags & 2) footKm += len / 1000;
      if (outer) outerKm += len / 1000;
    }
    start = i; kStart = ki;
  }
});

const nN = nodes.n / 2, nE = lengths.n, nG = geom.n / 2;
const buf = Buffer.alloc(16 + nN * 8 + nE * 20 + nE * 4 + nG * 8);
const head = new Int32Array(buf.buffer, buf.byteOffset, 4);
head.set([0x4d494c31, nN, nE, nG]);
let o = 16;
for (const [arr, bytesPer] of [[nodes, 4], [edges, 4], [lengths, 4], [geom, 4]]) {
  const v = arr.view();
  Buffer.from(v.buffer, v.byteOffset, v.length * bytesPer).copy(buf, o); o += v.length * bytesPer;
}
writeFileSync(join(OUT, 'graph.bin'), buf);
console.log(`Grafo: ${nN} nodi, ${nE} archi, ${nG} punti, ${(buf.length / 1e6).toFixed(1)} MB. Km percorribili in auto ${carKm.toFixed(0)}, a piedi ${footKm.toFixed(0)}, di cui nell'hinterland ${outerKm.toFixed(0)}`);
console.log(`Tempo ${((Date.now() - t0) / 1000).toFixed(0)}s, memoria ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
