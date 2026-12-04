// Rete del tram e semafori.
// Uso: node tools/build-extras.mjs
// Output: public/map/tram.bin (stesso formato di graph.bin) e public/map/signals.json { s:[x,z,...] semafori, t:[x,z,...] fermate tram }
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { project } from './geo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data', 'raw');
const OUT = join(ROOT, 'public', 'map');
mkdirSync(OUT, { recursive: true });

const ways = [];
for (const f of readdirSync(RAW).filter((f) => /^tile_\d_\d\.json$/.test(f))) {
  for (const el of JSON.parse(readFileSync(join(RAW, f), 'utf8')).elements) {
    const t = el.tags || {};
    if (el.t !== 'w' || t.railway !== 'tram' || !el.n) continue;
    if (t.tunnel && t.tunnel !== 'no') continue;
    if (t.service === 'yard' || t.service === 'siding') continue;
    if (el.n.length * 2 !== el.g.length) continue;
    ways.push(el);
  }
}
const use = new Map();
for (const w of ways) w.n.forEach((id, i) => use.set(id, (use.get(id) || 0) + (i === 0 || i === w.n.length - 1 ? 2 : 1)));
const nodeId = new Map(), nodes = [], edges = [], lengths = [], geom = [];
const gn = (id, lat, lon) => { let k = nodeId.get(id); if (k === undefined) { k = nodes.length / 2; nodeId.set(id, k); nodes.push(...project(lat, lon)); } return k; };
for (const w of ways) {
  let s = 0;
  for (let i = 1; i < w.n.length; i++) {
    if (i < w.n.length - 1 && use.get(w.n[i]) < 2) continue;
    const pts = []; for (let k = s; k <= i; k++) pts.push(...project(w.g[2 * k], w.g[2 * k + 1]));
    let len = 0; for (let k = 2; k < pts.length; k += 2) len += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
    const a = gn(w.n[s], w.g[2 * s], w.g[2 * s + 1]), b = gn(w.n[i], w.g[2 * i], w.g[2 * i + 1]);
    const oneway = w.tags.oneway === 'yes' ? 4 : 0;
    if (a !== b && len > 0.2) { edges.push(a, b, 1 | 2 | oneway | (7 << 8), geom.length / 2, pts.length / 2); lengths.push(len); geom.push(...pts); }
    s = i;
  }
}
const nN = nodes.length / 2, nE = lengths.length, nG = geom.length / 2;
const buf = Buffer.alloc(16 + nN * 8 + nE * 24 + nG * 8);
let o = 0;
for (const v of [0x4d494c31, nN, nE, nG]) { buf.writeInt32LE(v, o); o += 4; }
for (const v of nodes) { buf.writeFloatLE(v, o); o += 4; }
for (const v of edges) { buf.writeInt32LE(v, o); o += 4; }
for (const v of lengths) { buf.writeFloatLE(v, o); o += 4; }
for (const v of geom) { buf.writeFloatLE(v, o); o += 4; }
writeFileSync(join(OUT, 'tram.bin'), buf);
console.log(`Tram: ${ways.length} vie, ${nN} nodi, ${nE} archi, ${(lengths.reduce((a, b) => a + b, 0) / 1000).toFixed(0)} km di binari`);

const sig = JSON.parse(readFileSync(join(RAW, 'signals.json'), 'utf8'));
const s = [], t = [];
for (const n of sig) { const [x, z] = project(n.lat, n.lon); (n.kind === 'tram_stop' ? t : s).push(Math.round(x * 10) / 10, Math.round(z * 10) / 10); }
writeFileSync(join(OUT, 'signals.json'), JSON.stringify({ s, t }));
console.log(`Semafori: ${s.length / 2}, fermate tram: ${t.length / 2}`);
