// Regole per alleggerire la ZONA ESTERNA (per Milano l'hinterland: fuori dal rettangolo del Comune, dentro il cerchio di 40 km).
// Dentro la zona interna non si tocca niente. Una città può cambiare alcune regole con "lighten" in tools/cities.mjs.
//   edifici: niente building:part, niente edifici sotto 50 m², oltre 8 vertici diventano il loro rettangolo più piccolo
//   strade:  solo classi 1-8 (autostrade ... zone residenziali), geometria semplificata a 1,5 m
//   aree:    solo parchi/prati, acqua e boschi sopra 2000 m², semplificate a 3 m
//   linee:   solo canali, fiumi e binari (anche tram), semplificati a 1,5 m
import { ROAD_CLASS, areaKind, lineKind, KX, KZ, CITY } from './geo.mjs';

export const OUTER = {
  minBuilding: 50,      // m²
  maxBuildingVerts: 8,
  maxRoadClass: 8,
  roadTol: 1.5,         // m
  minArea: 2000,        // m²
  areaTol: 3,           // m
  lineTol: 1.5,         // m
  areaKinds: new Set([1, 2, 4]), // verde/parco/prato, acqua, bosco
  ...(CITY.lighten || {}),
};

const isBuilding = (t) => !!(t.building && t.building !== 'no');

// Filtro sui tag per gli elementi della zona esterna (vale sia per le vie sia per i multipoligoni)
export function outerKeepTags(t) {
  if (isBuilding(t)) return true; // le sole building:part (senza building) cadono più sotto
  if (t.highway) { const c = ROAD_CLASS[t.highway]; return !!c && c <= OUTER.maxRoadClass && t.area !== 'yes'; }
  const lk = lineKind(t);
  if (lk) return lk[0] <= 4;
  return OUTER.areaKinds.has(areaKind(t));
}

// Area (m²) di un anello dato in gradi interi da 1e-7 [lat7, lon7, ...]
export function ringAreaLL7(g7) {
  let a = 0; const n = g7.length;
  if (n < 6) return 0;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    a += g7[i + 1] * g7[j] - g7[j + 1] * g7[i];
  }
  return Math.abs(a / 2) * 1e-14 * KX * KZ;
}

// Area con segno di un poligono in metri [x0,z0, x1,z1, ...]
export function polyArea(p) { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; }

// Douglas-Peucker su una polilinea piatta [x0,z0, ...]; tiene sempre il primo e l'ultimo punto
export function simplify(p, tol) {
  const n = p.length / 2;
  if (n <= 2) return p;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack = [0, n - 1]; const t2 = tol * tol;
  while (stack.length) {
    const b = stack.pop(), a = stack.pop();
    const ax = p[a * 2], az = p[a * 2 + 1], dx = p[b * 2] - ax, dz = p[b * 2 + 1] - az, L2 = dx * dx + dz * dz;
    let best = -1, bestD = t2;
    for (let i = a + 1; i < b; i++) {
      const px = p[i * 2] - ax, pz = p[i * 2 + 1] - az;
      let d;
      if (L2 < 1e-9) d = px * px + pz * pz; // anello chiuso: primo e ultimo punto coincidono
      else { const c = px * dz - pz * dx; d = c * c / L2; }
      if (d > bestD) { bestD = d; best = i; }
    }
    if (best >= 0) { keep[best] = 1; stack.push(a, best, best, b); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
  return out;
}

// Rettangolo orientato di area minima che contiene il poligono (4 vertici, arrotondati a 0,1 m)
export function minAreaRect(p) {
  const pts = [];
  for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  const hull = lo.slice(0, -1).concat(hi.slice(0, -1));
  if (hull.length < 3) return null;
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; // direzione del lato, normale = (-uz, ux)
    let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18;
    for (const q of hull) {
      const u = q[0] * ux + q[1] * uz, v = -q[0] * uz + q[1] * ux;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ux, uz, u0, u1, v0, v1 };
  }
  if (!best) return null;
  const { ux, uz, u0, u1, v0, v1 } = best;
  const at = (u, v) => [Math.round((u * ux - v * uz) * 10) / 10, Math.round((u * uz + v * ux) * 10) / 10];
  return [...at(u0, v0), ...at(u1, v0), ...at(u1, v1), ...at(u0, v1)];
}
