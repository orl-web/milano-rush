// Misura i monumenti delle capitali sull'impronta vera dell'edificio in OpenStreetMap (dati scaricati in data/<città>/raw)
// e scrive src/capitalmarks.pos.js: centro, angolo del lato lungo e misure (rettangolo minimo attorno all'impronta).
// Uso: node tools/measure-landmarks.mjs [città...]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { CAPITAL_MARKS } = await import(pathToFileURL(join(ROOT, 'src/capitalmarks.js')));
const { CAPITALS } = await import(pathToFileURL(join(ROOT, 'src/capitals.js')));
const posFile = join(ROOT, 'src/capitalmarks.pos.js');
const old = await import(pathToFileURL(posFile) + '?t=' + Date.now());
const POS = JSON.parse(JSON.stringify(old.POS));

const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; a += x1 * z2 - x2 * z1; } return Math.abs(a / 2); };
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const distTo = (p, x, z) => { if (inside(p, x, z)) return 0; let best = Infinity; for (let i = 0; i < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z)); } return best; };
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function minRect(pts) {
  const h = hull(pts); let best = null;
  for (let i = 0; i < h.length; i++) {
    const [ax, az] = h[i], [bx, bz] = h[(i + 1) % h.length], a = Math.atan2(bz - az, bx - ax), c = Math.cos(a), s = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of h) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const ar = (u1 - u0) * (v1 - v0);
    if (!best || ar < best.ar) { const um = (u0 + u1) / 2, vm = (v0 + v1) / 2; best = { ar, x: um * c - vm * s, z: um * s + vm * c, a, w: u1 - u0, d: v1 - v0 }; }
  }
  if (best.d > best.w) { [best.w, best.d] = [best.d, best.w]; best.a += Math.PI / 2; }
  let ang = (best.a * 180) / Math.PI; ang = ((ang % 180) + 180) % 180; if (ang > 90) ang -= 180;
  return { x: +best.x.toFixed(1), z: +best.z.toFixed(1), ang: +ang.toFixed(1), w: +best.w.toFixed(1), d: +best.d.toFixed(1) };
}

const want = process.argv.slice(2);
for (const [city, marks] of Object.entries(CAPITAL_MARKS)) {
  if (want.length && !want.includes(city)) continue;
  const raw = join(ROOT, 'data', city, 'raw');
  if (!existsSync(raw) || !readdirSync(raw).some((f) => /^tile_/.test(f))) { console.log(`${city}: dati non ancora scaricati`); continue; }
  const [lat0, lon0] = CAPITALS[city].origin, KX = 111320 * Math.cos((lat0 * Math.PI) / 180), KZ = 111132;
  const prj = (la, lo) => [(lo - lon0) * KX, -(la - lat0) * KZ];
  const shapes = [], seen = new Set();
  for (const f of readdirSync(raw).filter((f) => /^tile_/.test(f))) {
    for (const e of JSON.parse(readFileSync(join(raw, f), 'utf8')).elements) {
      if (!e.tags || seen.has(e.t + e.id)) continue;
      if (!e.tags.building && !e.tags['building:part'] && !e.tags.name) continue;
      seen.add(e.t + e.id);
      let g = null;
      if (e.t === 'w' && e.g && e.g.length >= 8) g = e.g;
      else if (e.t === 'r' && e.m) g = e.m.filter((m) => m.role !== 'inner' && m.g).sort((a, b) => b.g.length - a.g.length)[0]?.g;
      if (!g) continue;
      const p = []; for (let i = 0; i < g.length; i += 2) p.push(prj(g[i], g[i + 1]));
      shapes.push({ p, tags: e.tags, a: area(p) });
    }
  }
  POS[city] = POS[city] || {};
  for (const [id, , ll, re, , dims, , fit = true] of marks) {
    if (fit === false) continue;
    const [x, z] = prj(ll[0], ll[1]);
    const near = shapes.filter((s) => s.a > 150 && Math.abs(s.p[0][0] - x) < 600 && Math.abs(s.p[0][1] - z) < 600).map((s) => ({ ...s, dist: distTo(s.p, x, z) }));
    const named = near.filter((s) => re.test(s.tags.name || '') && s.dist < 200 && (s.tags.building || s.tags['building:part']) && s.a < 80000).sort((a, b) => a.dist - b.dist || b.a - a.a);
    const cont = near.filter((s) => s.dist === 0 && s.tags.building).sort((a, b) => a.a - b.a);
    const pick = named[0] || cont[0];
    if (!pick) { console.log(`${city}/${id}: impronta non trovata`); continue; }
    const r = minRect(pick.p);
    const ok = !dims || (r.w > dims[0] * 0.4 && r.w < dims[0] * 2.2);
    console.log(`${city}/${id}: ${pick.tags.name || '(senza nome)'} ${r.w}×${r.d} m, ${r.ang}°, a ${Math.round(Math.hypot(r.x - x, r.z - z))} m dal punto${ok ? '' : '  -> scartata (misure strane)'}`);
    if (ok) POS[city][id] = r;
  }
}
writeFileSync(posFile, `// generato da tools/measure-landmarks.mjs: posizione, angolo e misure dei monumenti presi dalle impronte di OpenStreetMap\nexport const POS = ${JSON.stringify(POS, null, 1)};\n`);
