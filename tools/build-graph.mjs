// Costruisce il grafo stradale di tutta Milano (incroci = nodi, tratti di strada = archi) dalle tessere grezze.
// Uso: node tools/build-graph.mjs
// Output: public/map/graph.bin
//   header Int32[4]: magic 0x4D494C31, nNodi, nArchi, nPuntiGeom
//   nodi   Float32[nNodi*2]       x,z
//   archi  Int32[nArchi*5]        a, b, flags | (classe<<8), offsetGeom, lunghezzaGeom (in punti)
//   lungh  Float32[nArchi]        lunghezza in metri
//   geom   Float32[nPunti*2]      polilinee degli archi (da a verso b)
// flags: 1 auto, 2 piedi, 4 senso unico (solo a->b), 16 tram, 32 ponte, 64 passaggio sotto un edificio
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { project, roadInfo } from './geo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data', 'raw');
const OUT = join(ROOT, 'public', 'map');
mkdirSync(OUT, { recursive: true });

const ways = [];
for (const f of readdirSync(RAW).filter((f) => /^tile_\d_\d\.json$/.test(f))) {
  const tile = JSON.parse(readFileSync(join(RAW, f), 'utf8'));
  for (const el of tile.elements) {
    if (el.t !== 'w' || !el.tags.highway || !el.n) continue;
    const info = roadInfo(el.tags);
    if (!info) continue;
    if (!info.car && !info.foot) continue;
    if (el.n.length * 2 !== el.g.length || el.n.length < 2) continue;
    ways.push({ n: el.n, g: el.g, info });
  }
}
console.log(`Vie stradali: ${ways.length}`);

const use = new Map();
for (const w of ways) {
  for (let i = 0; i < w.n.length; i++) {
    const end = i === 0 || i === w.n.length - 1;
    use.set(w.n[i], (use.get(w.n[i]) || 0) + (end ? 2 : 1));
  }
}
const nodeId = new Map(); const nodes = [];
function graphNode(osmId, lat, lon) {
  let id = nodeId.get(osmId);
  if (id === undefined) { id = nodes.length / 2; nodeId.set(osmId, id); const [x, z] = project(lat, lon); nodes.push(x, z); }
  return id;
}
const edges = []; const lengths = []; const geom = [];
for (const w of ways) {
  const { n, g, info } = w;
  let start = 0;
  for (let i = 1; i < n.length; i++) {
    if (i < n.length - 1 && use.get(n[i]) < 2) continue;
    let pts = [];
    for (let k = start; k <= i; k++) pts.push(...project(g[2 * k], g[2 * k + 1]));
    let a = graphNode(n[start], g[2 * start], g[2 * start + 1]);
    let b = graphNode(n[i], g[2 * i], g[2 * i + 1]);
    if (info.oneway === -1) { const rev = []; for (let k = pts.length - 2; k >= 0; k -= 2) rev.push(pts[k], pts[k + 1]); pts = rev; [a, b] = [b, a]; }
    let len = 0; for (let k = 2; k < pts.length; k += 2) len += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
    if (a !== b && len > 0.2) {
      const flags = (info.car ? 1 : 0) | (info.foot ? 2 : 0) | (info.oneway ? 4 : 0) | (info.tram ? 16 : 0) | (info.bridge ? 32 : 0) | (info.passage ? 64 : 0);
      edges.push(a, b, flags | (info.cls << 8), geom.length / 2, pts.length / 2);
      lengths.push(len);
      geom.push(...pts);
    }
    start = i;
  }
}
const nN = nodes.length / 2, nE = lengths.length, nG = geom.length / 2;
const buf = Buffer.alloc(16 + nN * 8 + nE * 20 + nE * 4 + nG * 8);
let o = 0;
for (const v of [0x4d494c31, nN, nE, nG]) { buf.writeInt32LE(v, o); o += 4; }
for (const v of nodes) { buf.writeFloatLE(v, o); o += 4; }
for (const v of edges) { buf.writeInt32LE(v, o); o += 4; }
for (const v of lengths) { buf.writeFloatLE(v, o); o += 4; }
for (const v of geom) { buf.writeFloatLE(v, o); o += 4; }
writeFileSync(join(OUT, 'graph.bin'), buf);
let carKm = 0, footKm = 0;
for (let i = 0; i < nE; i++) { const f = edges[i * 5 + 2] & 255; if (f & 1) carKm += lengths[i] / 1000; if (f & 2) footKm += lengths[i] / 1000; }
console.log(`Grafo: ${nN} nodi, ${nE} archi, ${(buf.length / 1e6).toFixed(1)} MB. Km percorribili in auto ${carKm.toFixed(0)}, a piedi ${footKm.toFixed(0)}`);
