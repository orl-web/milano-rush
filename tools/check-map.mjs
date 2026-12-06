// Controlla i dati di una città già generati (in public/map per Milano, public/map/<id> per le altre).
// Uso: node --max-old-space-size=4096 tools/check-map.mjs [--city <id>]
// Controlla: peso dei file (< 90 MB ciascuno), graph.bin (stessa lettura di src/graph.js, header 0x4d494c31),
// riquadro in metri, che (0,0) sia vicino all'origine scelta, la componente principale per le auto,
// e conta edifici e strade nella zona interna e in quella esterna.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { project, CITY, INNER } from './geo.mjs';

const OUT = CITY.outDir;
const errors = [];
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'ERR '} ${msg}`); if (!cond) errors.push(msg); };
console.log(`Città: ${CITY.name} (${CITY.id}) in ${OUT}`);

// ---- file ----
let total = 0, biggest = ['', 0], nChunks = 0;
for (const f of ['graph.bin', 'tram.bin', 'signals.json', 'index.json']) {
  ok(existsSync(join(OUT, f)), `esiste ${f}`);
  const s = statSync(join(OUT, f)).size; total += s; if (s > biggest[1]) biggest = [f, s];
}
const chunkDir = join(OUT, 'chunks');
for (const f of readdirSync(chunkDir)) { const s = statSync(join(chunkDir, f)).size; total += s; nChunks++; if (s > biggest[1]) biggest = [`chunks/${f}`, s]; }
const graphMB = statSync(join(OUT, 'graph.bin')).size / 1e6;
console.log(`     chunk ${nChunks}, totale ${(total / 1e6).toFixed(1)} MB, graph.bin ${graphMB.toFixed(1)} MB, file più grande ${biggest[0]} ${(biggest[1] / 1e6).toFixed(2)} MB`);
ok(biggest[1] < 90e6, 'ogni file sotto 90 MB');

// ---- index.json ----
const index = JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf8'));
ok(index.origin.lat === CITY.origin.lat && index.origin.lon === CITY.origin.lon, `index.json: origine ${index.origin.lat}, ${index.origin.lon}`);
ok(index.keys.length === nChunks, `index.json: ${index.keys.length} chunk elencati, ${nChunks} file`);

// ---- graph.bin, letto come src/graph.js ----
const fileBuf = readFileSync(join(OUT, 'graph.bin'));
const buf = fileBuf.buffer.slice(fileBuf.byteOffset, fileBuf.byteOffset + fileBuf.length);
const head = new Int32Array(buf, 0, 4);
ok(head[0] === 0x4d494c31, 'graph.bin: header 0x4d494c31');
const [, nN, nE, nG] = head;
ok(buf.byteLength === 16 + nN * 8 + nE * 20 + nE * 4 + nG * 8, `graph.bin: dimensione coerente (${nN} nodi, ${nE} archi, ${nG} punti)`);
let o = 16;
const nodes = new Float32Array(buf, o, nN * 2); o += nN * 8;
const edges = new Int32Array(buf, o, nE * 5); o += nE * 20;
const len = new Float32Array(buf, o, nE); o += nE * 4;
const geom = new Float32Array(buf, o, nG * 2);
let badIdx = 0, minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, near0 = Infinity;
for (let i = 0; i < nN; i++) {
  const x = nodes[i * 2], z = nodes[i * 2 + 1];
  if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  near0 = Math.min(near0, Math.hypot(x, z));
}
for (let e = 0; e < nE; e++) {
  const a = edges[e * 5], b = edges[e * 5 + 1], g0 = edges[e * 5 + 3], gl = edges[e * 5 + 4];
  if (a < 0 || a >= nN || b < 0 || b >= nN || g0 < 0 || g0 + gl > nG || gl < 2 || !(len[e] > 0)) badIdx++;
}
ok(badIdx === 0, `graph.bin: archi con indici validi (${badIdx} sbagliati)`);
console.log(`     riquadro in metri: x ${minX.toFixed(0)}..${maxX.toFixed(0)}, z ${minZ.toFixed(0)}..${maxZ.toFixed(0)} (${((maxX - minX) / 1000).toFixed(1)} × ${((maxZ - minZ) / 1000).toFixed(1)} km)`);
ok(near0 < 150, `(0,0) è vicino all'origine: nodo stradale più vicino a ${near0.toFixed(0)} m`);
// il riquadro del grafo deve stare dentro la zona importata (con un margine per le strade che escono)
const [ax0, az1] = project(CITY.outer && CITY.outer.rect ? CITY.outer.rect.s : INNER.s, CITY.outer && CITY.outer.rect ? CITY.outer.rect.w : INNER.w);
const [ax1, az0] = project(CITY.outer && CITY.outer.rect ? CITY.outer.rect.n : INNER.n, CITY.outer && CITY.outer.rect ? CITY.outer.rect.e : INNER.e);
if (!(CITY.outer && CITY.outer.circle)) ok(minX >= ax0 - 50 && maxX <= ax1 + 50 && minZ >= az0 - 50 && maxZ <= az1 + 50, `grafo dentro la zona importata (x ${ax0.toFixed(0)}..${ax1.toFixed(0)}, z ${az0.toFixed(0)}..${az1.toFixed(0)})`);

// componente principale per le auto (come RoadGraph.fromBuffer)
const parent = new Int32Array(nN); for (let i = 0; i < nN; i++) parent[i] = i;
const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
let carKm = 0, footKm = 0;
for (let e = 0; e < nE; e++) {
  if (edges[e * 5 + 2] & 2) footKm += len[e] / 1000;
  if (!(edges[e * 5 + 2] & 1)) continue;
  carKm += len[e] / 1000;
  const ra = find(edges[e * 5]), rb = find(edges[e * 5 + 1]); if (ra !== rb) parent[ra] = rb;
}
const size = new Map();
for (let e = 0; e < nE; e++) if (edges[e * 5 + 2] & 1) { const r = find(edges[e * 5]); size.set(r, (size.get(r) || 0) + len[e]); }
let best = 0, nComp = size.size; for (const v of size.values()) if (v > best) best = v;
const share = best / 1000 / carKm;
console.log(`     strade per auto ${carKm.toFixed(0)} km, a piedi ${footKm.toFixed(0)} km; ${nComp} pezzi separati, il principale ${(best / 1000).toFixed(0)} km (${(share * 100).toFixed(1)}%)`);
ok(share > 0.85, 'la rete principale per le auto copre più dell\'85% dei km');
// la rete principale deve passare vicino all'origine
let mainNear = Infinity;
for (let e = 0; e < nE; e++) if ((edges[e * 5 + 2] & 1) && size.get(find(edges[e * 5])) === best) {
  const a = edges[e * 5]; mainNear = Math.min(mainNear, Math.hypot(nodes[a * 2], nodes[a * 2 + 1]));
}
ok(mainNear < 300, `la rete principale per le auto passa a ${mainNear.toFixed(0)} m dall'origine`);

// ---- edifici e strade per zona (dai chunk) ----
const [ix0, iz1] = project(INNER.s, INNER.w), [ix1, iz0] = project(INNER.n, INNER.e);
const inInner = (x, z) => x >= ix0 && x <= ix1 && z >= iz0 && z <= iz1;
const z = { inner: { b: 0, r: 0, km: 0, carKm: 0, a: 0 }, outer: { b: 0, r: 0, km: 0, carKm: 0, a: 0 } };
for (const k of index.keys) {
  const ch = JSON.parse(readFileSync(join(chunkDir, `${k}.json`), 'utf8'));
  for (const b of ch.b) {
    let x = 0, zz = 0; const n = (b.length - 3) / 2;
    for (let i = 3; i < b.length; i += 2) { x += b[i]; zz += b[i + 1]; }
    z[inInner(x / n, zz / n) ? 'inner' : 'outer'].b++;
  }
  for (const r of ch.r) {
    let km = 0; for (let i = 6; i < r.length; i += 2) km += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]) / 1000;
    const zone = z[inInner(r[4], r[5]) ? 'inner' : 'outer'];
    zone.r++; zone.km += km; if (r[2] & 1) zone.carKm += km;
  }
  for (const a of ch.a) z[inInner(a[1], a[2]) ? 'inner' : 'outer'].a++;
}
for (const [name, v] of Object.entries(z)) console.log(`     zona ${name === 'inner' ? 'interna' : 'esterna'}: edifici ${v.b}, pezzi di strada ${v.r} (${v.km.toFixed(0)} km, per auto ${v.carKm.toFixed(0)} km), aree ${v.a}`);
ok(z.inner.b > 1000 && z.inner.r > 1000, 'la zona interna ha edifici e strade');
if (CITY.outer) ok(z.outer.b > 0 && z.outer.r > 0, 'la zona esterna ha edifici e strade');

console.log(errors.length ? `\n${errors.length} CONTROLLI FALLITI` : '\nTutti i controlli sono passati.');
process.exit(errors.length ? 1 : 0);
