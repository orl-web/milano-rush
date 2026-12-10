// Monumenti simbolo delle capitali UE: modelli low-poly originali e stilizzati, come quelli di Milano (landmarks.js).
// Posizione, orientamento e misure vengono dall'impronta vera dell'edificio in OpenStreetMap
// (tools/measure-landmarks.mjs -> capitalmarks.pos.js); se manca, si usano le coordinate scritte qui.
// Coordinate locali di ogni modello: x lungo il lato lungo, z di traverso, y in alto (metri).
import * as THREE from 'three';
import { POS } from './capitalmarks.pos.js';

const D = Math.PI / 180;
const STONE = 0xd8ccb4, STONE2 = 0xc4b79c, MARBLE = 0xf2ede4, MARBLE2 = 0xe0d8ca, BRICK = 0xa8553a, BRICK2 = 0x8e4630, ROOFG = 0x5b8f7a, ROOFG2 = 0x4c7a68, GOLD = 0xe0b030,
  SLATE = 0x4e5560, ROOFR = 0xa8442c, DARK = 0x3a3a3a, IRON = 0x6b5a44, IRON2 = 0x5a4b39, WHITE = 0xf6f4ef, SAND = 0xd9c29a, GLASSC = 0x8fb0c4, CREAM = 0xeadfc6,
  YELLOW = 0xe8cf7a, PINK = 0xd98a7a, CONC = 0xbdb9b0, GREY = 0x9a9a9a, ROCK = 0x9a8a72, GREEN = 0x4d8a3a;

// ---- pezzi ricorrenti ----
const onion = (k, x, y, z, r, color, tip = GOLD) => { // cupola a cipolla con croce
  const g = new THREE.SphereGeometry(r, 10, 7); g.scale(1, 1.15, 1); k.put(g, color, x, y + r * 0.9, z);
  k.cone(x, y + r * 1.75, z, r * 0.55, r * 1.3, 8, color); k.cyl(x, y + r * 3, z, 0.25, 0.25, r * 0.9, 4, tip); k.box(x, y + r * 3.5, z, r * 0.5, 0.3, 0.3, tip);
};
const spire = (k, x, y, z, w, h, color, top = GOLD) => { k.cone(x, y, z, w, h, 4, color, Math.PI / 4); k.cyl(x, y + h, z, 0.2, 0.2, h * 0.08, 4, top); };
const columns = (k, x0, x1, z, y0, h, n, r, color) => { for (let i = 0; i < n; i++) k.cyl(x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y0, z, r, r * 1.1, h, 8, color); };
const colsZ = (k, x, z0, z1, y0, h, n, r, color) => { for (let i = 0; i < n; i++) k.cyl(x, y0, z0 + ((z1 - z0) * i) / Math.max(1, n - 1), r, r * 1.1, h, 8, color); };
const pediment = (k, x, y, z, w, h, depth, color) => k.gable(x, y, z, depth, w, h, color, Math.PI / 2); // timpano sul fronte (lato x)
const ring = (k, a, b, y0, h, n, pw, color, fill = false, skip = null) => { // anello ellittico di pilastri (o muro pieno)
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2; if (skip && skip(t)) continue;
    const x = a * Math.cos(t), z = b * Math.sin(t), seg = (2 * Math.PI * Math.sqrt((a * a + b * b) / 2)) / n;
    k.box(x, y0, z, fill ? seg * 1.05 : pw, typeof h === 'function' ? h(t) : h, pw, color, -Math.atan2(b * Math.cos(t), -a * Math.sin(t)));
  }
};
const clockTower = (k, x, z, w, h, color, roof, roofH, top = GOLD) => { k.box(x, 0, z, w, h, w, color); k.box(x, h - w * 0.9, z, w * 1.04, w * 0.5, w * 1.04, WHITE); spire(k, x, h, z, w * 0.72, roofH, roof, top); };
const tower = (k, x, z, w, h, color) => k.box(x, 0, z, w, h, w, color);
const window4 = (k, x, y, z, w, d) => { k.box(x, y, z, w + 0.2, 1, d + 0.2, DARK); };

// ---- modelli (L = lato lungo, W = lato corto, misurati dall'impronta) ----
const M = {
  // Parigi
  eiffel(k) {
    const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const strut = (a, b, w, color) => { // trave da a a b
      const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = v.length();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
      k.put(new THREE.BoxGeometry(w, len, w), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, e.y, false, e.x, e.z);
    };
    // quattro piloni curvi (tre tratti ciascuno) fino al primo piano, poi fino al secondo e su fino alla cima
    const P = [[62, 0], [44, 30], [33, 57], [22, 115], [12, 180], [5, 276]];
    for (const [sx, sz] of legs) for (let i = 0; i < P.length - 1; i++) {
      const w = [16, 13, 10, 7, 5][i];
      strut([sx * P[i][0], P[i][1], sz * P[i][0]], [sx * P[i + 1][0], P[i + 1][1], sz * P[i + 1][0]], w, IRON);
    }
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { // archi decorativi tra i piloni
      const g = new THREE.TorusGeometry(40, 1.4, 4, 16, Math.PI); const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      k.put(g, IRON2, mx * 50, 0, mz * 50, mx ? Math.PI / 2 : 0, false, 0, 0);
      strut([ax * 40, 46, az * 40], [bx * 40, 46, bz * 40], 2, IRON2);
    }
    k.box(0, 54, 0, 74, 6, 74, IRON2); k.box(0, 60, 0, 70, 2, 70, IRON);
    for (const y of [86]) for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) strut([ax * 28, y, az * 28], [bx * 28, y, bz * 28], 1.5, IRON2);
    k.box(0, 113, 0, 40, 4, 40, IRON2);
    for (const y of [150, 210, 250]) { const s = y < 180 ? 17 : y < 240 ? 10 : 7; k.box(0, y, 0, s, 2, s, IRON2); }
    k.box(0, 275, 0, 9, 6, 9, IRON2); k.cyl(0, 281, 0, 0.6, 1, 22, 6, 0xd8d8d8);
    return { rects: legs.map(([sx, sz]) => [sx * 58, sz * 58, 22, 22]) };
  },
  arcoTrionfo(k, L = 45, W = 22) {
    const H = 50, aw = 14.6;
    for (const s of [-1, 1]) k.box(s * (L / 2 - (L - aw) / 4), 0, 0, (L - aw) / 2, 30, W, STONE);
    k.box(0, 30, 0, L, H - 30 - 6, W, STONE); k.box(0, H - 6, 0, L + 1, 2, W + 1, STONE2); k.box(0, H - 4, 0, L - 2, 4, W - 2, STONE);
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * (L / 2 - 6), 4, t * (W / 2 + 0.3), 7, 14, 0.8, STONE2); // rilievi
    return { rects: [-1, 1].map((s) => [s * (L / 2 - (L - aw) / 4), 0, (L - aw) / 2, W]) };
  },
  notreDame(k, L = 128, W = 48) {
    const H = 33;
    k.box(10, 0, 0, L - 40, H, W * 0.75, STONE); k.gable(10, H, 0, L - 40, W * 0.6, 12, SLATE);
    k.box(10, 0, 0, 14, H, W, STONE); k.gable(10, H, 0, W, 14, 10, SLATE, Math.PI / 2); // transetto
    k.cyl(L / 2 - 18, 0, 0, W * 0.37, W * 0.37, H, 8, STONE); k.cone(L / 2 - 18, H, 0, W * 0.38, 12, 8, SLATE);
    for (let x = -L / 2 + 34; x < L / 2 - 20; x += 9) for (const s of [-1, 1]) { const b = k.box(x, 6, s * W * 0.45, 1.5, 18, 8, STONE2, 0); } // archi rampanti
    // facciata e torri quadre (69 m)
    k.box(-L / 2 + 12, 0, 0, 22, 44, W * 0.95, STONE);
    for (const s of [-1, 1]) { k.box(-L / 2 + 12, 44, s * W * 0.3, 20, 25, 14, STONE); k.box(-L / 2 + 12, 69, s * W * 0.3, 21, 1.5, 15, STONE2); }
    k.cyl(-L / 2 + 0.8, 24, 0, 6.5, 6.5, 0.8, 16, 0x4a5a8a, 0); // rosone
    for (const z of [-11, 0, 11]) k.box(-L / 2 + 0.8, 0, z, 1, 12, 7, 0x5a4a3a);
    k.cyl(18, H + 10, 0, 0.6, 2.2, 6, 8, SLATE); spire(k, 18, H + 16, 0, 2.6, 40, SLATE); // guglia
    return { rects: [[10, 0, L - 40, W * 0.75], [-L / 2 + 12, 0, 22, W * 0.95], [L / 2 - 18, 0, W * 0.74, W * 0.74]] };
  },
  piramideLouvre(k) {
    k.put(new THREE.ConeGeometry(25.5, 21.6, 4, 1), 0xb8d4e4, 0, 10.8, 0, Math.PI / 4, true);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { // spigoli
      const v = new THREE.Vector3(-sx * 18, 21.6, -sz * 18), len = v.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
      k.put(new THREE.BoxGeometry(0.5, len, 0.5), 0x5a6068, sx * 9, 10.8, sz * 9, e.y, false, e.x, e.z);
    }
    for (let i = 1; i < 6; i++) { const s = 36 * (1 - i / 6); k.box(0, (21.6 * i) / 6, 0, s, 0.3, s, 0x5a6068); }
    for (const [x, z] of [[-45, 0], [45, 0], [0, -45]]) k.put(new THREE.ConeGeometry(6, 5, 4), GLASSC, x, 2.5, z, Math.PI / 4, true);
    k.box(0, 0, 0, 70, 0.3, 70, 0xc8c0b0);
    return { rects: [[0, 0, 34, 34]] };
  },
  sacreCoeur(k, L = 85, W = 50) {
    k.box(0, 0, 0, L * 0.7, 30, W * 0.7, WHITE); k.box(0, 0, 0, W * 0.6, 30, W, WHITE);
    k.cyl(0, 30, 0, 12, 13, 18, 12, WHITE); k.dome(0, 48, 0, 13, 12, WHITE, 1.5); k.cyl(0, 67, 0, 2.5, 3, 8, 8, WHITE); k.cone(0, 75, 0, 3, 6, 8, WHITE);
    for (const [x, z] of [[-18, -16], [-18, 16], [16, -14], [16, 14]]) { k.cyl(x, 30, z, 4.5, 4.5, 8, 10, WHITE); k.dome(x, 38, z, 4.6, 10, WHITE, 1.5); }
    k.box(-L * 0.38, 0, 0, 12, 30, 34, WHITE); colsZ(k, -L * 0.44, -12, 12, 0, 14, 3, 1.6, WHITE); // portico
    k.box(L * 0.42, 0, 0, 12, 56, 12, WHITE); k.dome(L * 0.42, 56, 0, 6, 8, WHITE, 1.6); // campanile
    k.box(-L * 0.7, 0, 0, 30, 2, 50, 0xc9c3b4); // gradinate
    return { rects: [[0, 0, L * 0.7, W * 0.7], [0, 0, W * 0.6, W]] };
  },
  // Berlino
  brandeburgo(k) {
    const L = 62.5, W = 11, H = 20;
    for (let i = 0; i < 6; i++) { const z = -L / 2 + 4 + i * ((L - 8) / 5); for (const x of [-4, 4]) k.cyl(x, 0, z, 0.9, 0.9, 14, 10, STONE); k.box(0, 0, z, 9, 14, 2.4, STONE2); }
    k.box(0, 14, 0, W, 3, L, STONE); k.box(0, 17, 0, W - 2, 3.5, L * 0.4, STONE);
    k.box(0, 20.5, 0, 4, 1.5, 6, 0x3e6a58); for (const dz of [-2, -0.7, 0.7, 2]) k.box(0.6, 22, dz, 3, 2.2, 0.7, 0x3e6a58); k.box(-1.3, 22, 0, 1, 5, 1, 0x3e6a58); // quadriga
    return { rects: Array.from({ length: 6 }, (_, i) => [0, -L / 2 + 4 + i * ((L - 8) / 5), 10, 2.4]) };
  },
  fernsehturm(k) {
    k.box(0, 0, 0, 40, 6, 40, CONC); k.cyl(0, 0, 0, 5.5, 8, 30, 12, CONC); k.cyl(0, 30, 0, 4.6, 5.5, 170, 12, CONC);
    const s = new THREE.SphereGeometry(16, 16, 12); k.put(s, 0x8a9aa8, 0, 212, 0); k.cyl(0, 212, 0, 16.4, 16.4, 1.2, 16, 0x6a7a88);
    k.cyl(0, 228, 0, 2.6, 3.6, 12, 10, CONC); k.cyl(0, 240, 0, 1.4, 2, 128, 8, 0xd84040); for (let i = 0; i < 5; i++) k.cyl(0, 250 + i * 22, 0, 1.6, 1.6, 8, 8, WHITE);
    return { rects: [[0, 0, 16, 16]] };
  },
  reichstag(k, L = 137, W = 94) {
    const H = 30;
    k.box(0, 0, 0, L, H, W, STONE);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.box(sx * (L / 2 - 12), 0, sz * (W / 2 - 12), 24, H + 12, 24, STONE2); k.box(sx * (L / 2 - 12), H + 12, sz * (W / 2 - 12), 26, 1.5, 26, STONE); }
    colsZ(k, -L / 2 - 2, -18, 18, 6, 18, 6, 1.4, STONE); k.box(-L / 2 - 2, 24, 0, 6, 3, 44, STONE2); pediment(k, -L / 2 - 2, 27, 0, 44, 8, 6, STONE);
    k.box(-L / 2 - 6, 0, 0, 8, 6, 46, STONE2);
    k.put(new THREE.SphereGeometry(20, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, 1), GLASSC, 0, H, 0, 0, true); k.cyl(0, H, 0, 20, 20, 1.2, 16, 0x9aa3a8);
    return { rects: [[0, 0, L, W]] };
  },
  siegessaule(k) {
    k.cyl(0, 0, 0, 12, 13, 8, 16, 0x9a3a2a); k.cyl(0, 8, 0, 7, 8, 12, 12, 0x8a8a8a); colsZ(k, 0, -5, 5, 8, 10, 0, 1, STONE);
    k.cyl(0, 20, 0, 3.2, 3.6, 40, 12, 0xcfa86a); for (const y of [28, 38, 48]) k.cyl(0, y, 0, 3.7, 3.7, 2, 12, GOLD);
    k.cyl(0, 60, 0, 3.4, 3.4, 3, 10, STONE); k.cyl(0, 63, 0, 1.2, 1.8, 6, 8, GOLD); k.box(0, 66, 0, 7, 1.4, 1, GOLD); k.cone(0, 69, 0, 0.8, 2, 6, GOLD);
    return { rects: [[0, 0, 20, 20]] };
  },
  // Roma
  colosseo(k, L = 188, W = 156) {
    const a = L / 2, b = W / 2, broken = (t) => Math.sin(t) > 0.25 && Math.cos(t) < 0.55; // lato sud crollato
    ring(k, a, b, 0, (t) => (broken(t) ? 37 : 48), 72, 3.4, 0xc9a77a);
    for (const y of [10.5, 22, 33]) ring(k, a, b, y, 1.6, 72, 2, 0xb8966a, true);
    ring(k, a, b, 45, 3, 72, 2, 0xb8966a, true, broken);
    ring(k, a * 0.9, b * 0.88, 0, 37, 60, 4, 0xa98a62, true); // anello interno
    ring(k, a * 0.78, b * 0.74, 0, 26, 54, 4, 0xb3956d, true);
    ring(k, a * 0.66, b * 0.6, 0, 15, 48, 5, 0xbfa17a, true);
    k.put(new THREE.CylinderGeometry(1, 1, 1.2, 24).scale(a * 0.48, 1, b * 0.36), 0xc8b08a, 0, 0.6, 0); // arena con i sotterranei
    for (let i = -3; i <= 3; i++) k.box(i * 10, 1.2, 0, 1.2, 1.6, b * 0.6, 0x9a8062);
    return { rects: [[0, 0, L * 0.82, W * 0.8], [0, 0, L * 0.6, W * 0.96], [0, 0, L * 0.98, W * 0.5]] };
  },
  sanPietro(k, L = 210, W = 150) {
    const H = 45;
    k.box(0, 0, 0, L * 0.75, H, W * 0.42, MARBLE); k.box(L * 0.13, 0, 0, W * 0.42, H, W * 0.95, MARBLE);
    for (const s of [-1, 1]) k.cyl(L * 0.13, 0, s * W * 0.47, W * 0.2, W * 0.2, H, 10, MARBLE);
    k.cyl(L * 0.38, 0, 0, W * 0.2, W * 0.2, H, 10, MARBLE);
    k.box(-L * 0.38, 0, 0, 14, 46, 116, MARBLE); colsZ(k, -L * 0.38 - 7.5, -40, 40, 0, 28, 8, 1.6, MARBLE2); k.box(-L * 0.38 - 7.5, 28, 0, 3, 4, 90, MARBLE2);
    for (let i = -6; i <= 6; i++) k.box(-L * 0.38 - 6, 46, i * 8.5, 1.2, 5, 1.2, MARBLE2); // statue
    const tx = L * 0.13; k.cyl(tx, H, 0, 22, 22, 22, 16, MARBLE); colsZ(k, tx, 0, 0, H, 0, 0, 0, MARBLE);
    for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; k.box(tx + Math.cos(t) * 22.5, H, Math.sin(t) * 22.5, 2.2, 22, 2.2, MARBLE2); }
    k.dome(tx, H + 22, 0, 21, 16, 0x8fa3a0, 1.45); k.cyl(tx, H + 52, 0, 4, 4.5, 8, 10, MARBLE); k.cone(tx, H + 60, 0, 4.2, 6, 10, 0x8fa3a0); k.box(tx, H + 66, 0, 0.6, 5, 0.6, GOLD); k.box(tx, H + 69, 0, 0.6, 0.6, 2.8, GOLD);
    for (const s of [-1, 1]) { k.cyl(tx - 30, H, s * 30, 6, 6, 8, 10, MARBLE); k.dome(tx - 30, H + 8, s * 30, 6.2, 10, 0x8fa3a0, 1.4); }
    return { rects: [[0, 0, L * 0.75, W * 0.42], [L * 0.13, 0, W * 0.42, W * 0.95], [-L * 0.38, 0, 14, 116]] };
  },
  pantheon(k, L = 84, W = 58) {
    const cx = L * 0.15, R = W * 0.5;
    k.cyl(cx, 0, 0, R, R, 30, 20, 0xc9b9a0); k.dome(cx, 30, 0, R, 20, 0x9aa0a4, 0.5); k.cyl(cx, 30 + R * 0.5 - 1, 0, 4.5, 4.5, 1.5, 12, 0x555555);
    k.box(cx - R - 4, 0, 0, 10, 30, 36, 0xc9b9a0);
    const px = -L / 2 + 8; for (const x of [px - 6, px, px + 6]) colsZ(k, x, -15, 15, 0, 14, x === px - 6 ? 8 : 2, 1.2, 0xd8cdb8);
    k.box(px, 14, 0, 16, 3, 34, 0xd8cdb8); pediment(k, px, 17, 0, 34, 7, 16, 0xd8cdb8);
    return { rects: [[cx, 0, W, W], [px, 0, 16, 34]] };
  },
  vittoriano(k, L = 135, W = 130) {
    for (let i = 0; i < 4; i++) k.box(-W * 0.3 + i * 8, 0, 0, W * 0.5 - i * 8, 6 + i * 6, L * 0.9 - i * 10, MARBLE); // terrazze e scalinate
    k.box(W * 0.15, 0, 0, 22, 38, L * 0.85, MARBLE); colsZ(k, W * 0.15 - 11, -L * 0.38, L * 0.38, 24, 15, 16, 1.2, MARBLE);
    k.box(W * 0.15, 39, 0, 24, 3, L * 0.86, MARBLE2);
    for (const s of [-1, 1]) { k.box(W * 0.15, 0, s * L * 0.42, 24, 50, 18, MARBLE); colsZ(k, W * 0.15 - 12, s * L * 0.42 - 6, s * L * 0.42 + 6, 30, 16, 3, 1.2, MARBLE); k.box(W * 0.15, 50, s * L * 0.42, 8, 3, 10, 0x3e6a58); k.box(W * 0.15 - 2, 53, s * L * 0.42, 3, 6, 4, 0x3e6a58); }
    k.box(-W * 0.18, 24, 0, 8, 10, 10, MARBLE); k.box(-W * 0.18, 34, 0, 5, 6, 3, 0x3e6a58); // la statua equestre
    return { rects: [[0, 0, W * 0.9, L * 0.9]] };
  },
  // Vienna
  stephansdom(k, L = 107, W = 70) {
    const H = 28;
    k.box(0, 0, 0, L - 10, H, W * 0.6, STONE2); k.cyl(L / 2 - 8, 0, 0, W * 0.3, W * 0.3, H, 8, STONE2);
    const roof = new THREE.Shape(); roof.moveTo(-W * 0.32, 0); roof.lineTo(W * 0.32, 0); roof.lineTo(0, 38); roof.lineTo(-W * 0.32, 0);
    for (let i = 0; i < 10; i++) { const g = new THREE.ExtrudeGeometry(roof, { depth: (L - 12) / 10, bevelEnabled: false }); g.rotateY(Math.PI / 2); k.put(g, i % 2 ? 0x2f7a6a : 0xd8b030, -L / 2 + 6 + i * ((L - 12) / 10), H, 0); } // tetto a scacchi
    const tx = 0; k.box(tx, 0, W * 0.38, 16, 60, 16, STONE2); for (let i = 0; i < 4; i++) k.box(tx, 60 + i * 12, W * 0.38, 14 - i * 2.6, 12, 14 - i * 2.6, STONE); spire(k, tx, 108, W * 0.38, 4.5, 28, STONE, GOLD); // torre sud 136 m
    k.box(tx, 0, -W * 0.38, 14, 50, 14, STONE2); k.cyl(tx, 50, -W * 0.38, 5, 6, 6, 8, STONE); k.dome(tx, 56, -W * 0.38, 5, 8, ROOFG, 1.3);
    k.box(-L / 2 + 4, 0, 0, 10, 40, W * 0.45, STONE); for (const s of [-1, 1]) { k.cyl(-L / 2 + 4, 40, s * 10, 3, 3, 22, 8, STONE); k.cone(-L / 2 + 4, 62, s * 10, 3.4, 9, 8, ROOFG); }
    return { rects: [[0, 0, L - 10, W * 0.6], [tx, W * 0.38, 16, 16], [tx, -W * 0.38, 14, 14]] };
  },
  riesenrad(k) {
    const R = 30.5, cy = 34.5;
    for (const z of [-2.6, 2.6]) { const t = new THREE.TorusGeometry(R, 0.6, 5, 48); k.put(t, 0x5a3a32, 0, cy, z); k.put(new THREE.TorusGeometry(R * 0.82, 0.35, 4, 40), 0x5a3a32, 0, cy, z); }
    for (let i = 0; i < 30; i++) { const t = (i / 30) * Math.PI * 2; k.put(new THREE.BoxGeometry(R, 0.25, 0.25), 0x6a4a40, Math.cos(t) * R / 2, cy + Math.sin(t) * R / 2, 0, 0, false, 0, t); }
    for (let i = 0; i < 15; i++) { const t = (i / 15) * Math.PI * 2; k.box(Math.cos(t) * R, cy + Math.sin(t) * R - 3.2, 0, 5, 2.8, 2.6, 0xc8352c); k.box(Math.cos(t) * R, cy + Math.sin(t) * R - 0.6, 0, 5.4, 0.4, 3, 0xe8e0d0); }
    for (const z of [-5, 5]) for (const s of [-1, 1]) k.put(new THREE.BoxGeometry(1.2, 38, 1.2), 0x5a3a32, s * 9, 17, z, 0, false, 0, s * 0.27);
    k.cyl(0, cy - 1.5, 0, 1.6, 1.6, 3, 8, 0x5a3a32); k.box(0, 0, 0, 30, 4, 14, 0xb0503c);
    return { rects: [[0, 0, 30, 14]] };
  },
  // Bruxelles
  cinquantenaire(k) {
    const L = 60, W = 15;
    for (const z of [-20, 0, 20]) for (const s of [-1, 1]) k.box(0, 0, z + s * 7.5, W, 26, 3.5, STONE);
    for (const s of [-1, 1]) k.box(0, 0, s * 28, W, 26, 4, STONE);
    k.box(0, 26, 0, W, 8, L, STONE); k.box(0, 34, 0, W - 2, 3, L * 0.6, STONE2);
    k.box(0, 37, 0, 5, 1.5, 9, 0x3e6a58); for (const dz of [-3, -1, 1, 3]) k.box(0.6, 38.5, dz, 3.4, 2.6, 0.8, 0x3e6a58); k.box(-1.2, 38.5, 0, 1.2, 6, 1.2, 0x3e6a58);
    for (const s of [-1, 1]) { colsZ(k, 0, s * 34, s * 70, 0, 12, 8, 0.9, STONE); k.box(0, 12, s * 52, 8, 2, 38, STONE2); } // colonnati a semicerchio (dritti)
    return { rects: [...[-20, 0, 20].flatMap((z) => [-1, 1].map((s) => [0, z + s * 7.5, W, 3.5])), [0, -28, W, 4], [0, 28, W, 4]] };
  },
  palaisJustice(k, L = 160, W = 150) {
    k.box(0, 0, 0, L * 0.9, 32, W * 0.9, 0xb8ad98); k.box(0, 32, 0, L * 0.4, 18, W * 0.4, 0xb8ad98);
    k.box(-L * 0.42, 0, 0, 14, 46, 60, 0xc4b9a4); colsZ(k, -L * 0.42 - 7.5, -24, 24, 0, 30, 8, 1.6, 0xc4b9a4); pediment(k, -L * 0.42, 46, 0, 60, 10, 14, 0xb8ad98);
    k.cyl(0, 50, 0, 18, 20, 18, 16, 0xb8ad98); colsZ(k, 0, 0, 0, 0, 0, 0, 0, 0); for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; k.cyl(Math.cos(t) * 19.5, 50, Math.sin(t) * 19.5, 1, 1, 16, 6, 0xc4b9a4); }
    k.dome(0, 68, 0, 15, 14, 0x6a8a6a, 1.4); k.cyl(0, 88, 0, 3, 3.5, 6, 8, 0xb8ad98); k.dome(0, 94, 0, 3.4, 8, GOLD, 1.5);
    return { rects: [[0, 0, L * 0.9, W * 0.9]] };
  },
  koekelberg(k, L = 160, W = 110) {
    k.box(0, 0, 0, L * 0.85, 30, W * 0.35, 0xc9a77a); k.box(0, 0, 0, W * 0.35, 30, W * 0.9, 0xc9a77a);
    k.cyl(0, 30, 0, 18, 20, 30, 12, 0xc9a77a); k.dome(0, 60, 0, 18, 14, ROOFG, 1.2); k.cyl(0, 81, 0, 3, 4, 8, 8, ROOFG); k.box(0, 89, 0, 0.8, 6, 0.8, GOLD);
    for (const s of [-1, 1]) { k.box(-L * 0.36, 0, s * 18, 12, 50, 12, 0xc9a77a); k.cone(-L * 0.36, 50, s * 18, 7, 10, 4, ROOFG, Math.PI / 4); }
    return { rects: [[0, 0, L * 0.85, W * 0.35], [0, 0, W * 0.35, W * 0.9]] };
  },
  // Sofia
  nevskij(k, L = 72, W = 55) {
    const H = 18, C = 0xe8e0cc;
    k.box(0, 0, 0, L * 0.8, H, W * 0.5, C); k.box(0, 0, 0, W * 0.45, H, W * 0.95, C);
    k.cyl(0, H, 0, 11, 12, 14, 12, C); k.dome(0, H + 14, 0, 11.5, 14, GOLD, 1.2); k.cyl(0, H + 27, 0, 2, 2.5, 5, 8, GOLD); k.box(0, H + 32, 0, 0.6, 5, 0.6, GOLD); k.box(0, H + 34, 0, 0.6, 0.6, 2.6, GOLD);
    for (const [x, z] of [[-14, -14], [-14, 14], [14, -14], [14, 14], [24, 0]]) { k.cyl(x, H, z, 5, 5, 6, 10, C); k.dome(x, H + 6, z, 5.2, 10, x === 24 ? GOLD : ROOFG, 1.2); }
    for (const s of [-1, 1]) { k.gable(0, H, s * (W * 0.32), W * 0.25, 14, 6, ROOFG, Math.PI / 2); }
    const bx = -L * 0.45; k.box(bx, 0, 0, 12, 34, 12, C); k.box(bx, 34, 0, 9, 10, 9, C); k.dome(bx, 44, 0, 5, 10, GOLD, 1.3); k.box(bx, 50, 0, 0.5, 4, 0.5, GOLD);
    return { rects: [[0, 0, L * 0.8, W * 0.5], [0, 0, W * 0.45, W * 0.95], [bx, 0, 12, 12]] };
  },
  // Zagabria
  sanMarco(k, L = 40, W = 20) {
    k.box(0, 0, 0, L * 0.8, 12, W, CREAM); k.cyl(L * 0.4, 0, 0, W * 0.4, W * 0.4, 12, 8, CREAM);
    const colors = [0xc8352c, 0xf0f0f0, 0x2a4a9a, 0xe8c040, 0x2f7a4a];
    // tetto di tegole colorate: due falde a scacchi con i due stemmi (Croazia e Zagabria)
    const rh = 10, half = W / 2 + 0.6, slope = Math.hypot(half, rh), tilt = Math.atan2(rh, half), nx = 10, nz = 4;
    for (const s of [-1, 1]) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const u = (j + 0.5) / nz, x = -L * 0.4 + (i + 0.5) * (L * 0.8 / nx), z = s * half * (1 - u), y = 12 + rh * u;
      const emblem = Math.abs(i - nx / 2 + 0.5) < 2 && j >= 1 && j <= 2;
      const c = emblem ? (s < 0 ? ((i + j) % 2 ? 0xc8352c : 0xf0f0f0) : (j === 1 ? 0x2a4a9a : 0xf0f0f0)) : [0x8a3a2a, 0x2f6a4a, 0xd8c8a8][(i + j) % 3];
      k.put(new THREE.BoxGeometry(L * 0.8 / nx, 0.5, slope / nz), c, x, y, z, 0, false, s * tilt, 0);
    }
    k.gable(0, 12, 0, L * 0.8, W - 0.6, 9.4, 0x6a3a2a);
    const tx = -L * 0.32; k.box(tx, 0, W * 0.35, 6, 30, 6, CREAM); k.cone(tx, 30, W * 0.35, 4.5, 12, 4, ROOFG, Math.PI / 4);
    return { rects: [[0, 0, L * 0.8, W]] };
  },
  // Nicosia (Selimiye, l'antica cattedrale di Santa Sofia con due minareti)
  selimiye(k, L = 66, W = 38) {
    k.box(0, 0, 0, L, 22, W, 0xd9c49a); k.gable(0, 22, 0, L, W * 0.7, 6, 0xc8b28a);
    k.box(-L / 2 + 4, 0, 0, 8, 26, W, 0xd9c49a);
    for (const s of [-1, 1]) { k.box(-L / 2 + 4, 26, s * 10, 7, 6, 7, 0xd9c49a); k.cyl(-L / 2 + 4, 32, s * 10, 1.8, 2, 24, 10, 0xeadfc0); k.cyl(-L / 2 + 4, 50, s * 10, 2.6, 2.6, 1, 10, 0xeadfc0); k.cone(-L / 2 + 4, 56, s * 10, 1.8, 7, 10, 0x8a8a8a); }
    return { rects: [[0, 0, L, W]] };
  },
  // Praga
  tyn(k, L = 52, W = 28) {
    k.box(0, 0, 0, L, 26, W, STONE2); k.gable(0, 26, 0, L, W, 20, 0x4a4a4a);
    const tx = -L / 2 + 6;
    for (const s of [-1, 1]) { k.box(tx, 0, s * 8, 10, 54, 10, STONE2); k.cone(tx, 54, s * 8, 7, 26, 4, 0x333333, Math.PI / 4); for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) k.cone(tx + dx, 56, s * 8 + dz, 1.4, 9, 4, 0x333333); k.cyl(tx, 80, s * 8, 0.6, 0.6, 3, 4, GOLD); }
    k.box(tx - 5, 0, 0, 2, 24, 6, CREAM);
    return { rects: [[0, 0, L, W]] };
  },
  sanVito(k, L = 124, W = 60) {
    k.box(0, 0, 0, L - 10, 33, W * 0.6, 0x8a8478); k.gable(0, 33, 0, L - 10, W * 0.5, 12, 0x3e3e40);
    k.cyl(L / 2 - 10, 0, 0, W * 0.3, W * 0.3, 33, 8, 0x8a8478);
    for (let x = -L / 2 + 20; x < L / 2 - 20; x += 9) for (const s of [-1, 1]) { k.box(x, 6, s * W * 0.42, 1.6, 24, 8, 0x7a7468); k.cone(x, 30, s * W * 0.46, 0.9, 8, 4, 0x7a7468); }
    for (const s of [-1, 1]) { k.box(-L / 2 + 6, 0, s * 9, 10, 72, 10, 0x8a8478); spire(k, -L / 2 + 6, 72, s * 9, 5.5, 14, 0x7a7468, 0x7a7468); }
    k.box(10, 0, W * 0.32, 16, 70, 16, 0x8a8478); k.cyl(10, 70, W * 0.32, 6, 7, 8, 8, ROOFG); k.dome(10, 78, W * 0.32, 6, 8, ROOFG, 2); k.box(10, 90, W * 0.32, 0.5, 6, 0.5, GOLD);
    return { rects: [[0, 0, L - 10, W * 0.6], [10, W * 0.32, 16, 16]] };
  },
  // Copenaghen
  sirenetta(k) {
    for (const [x, z, r, h] of [[0, 0, 4, 1.6], [0.8, 0.5, 2.6, 2.4], [-1.5, -0.6, 2, 1.2]]) k.put(new THREE.DodecahedronGeometry(r, 0).scale(1, h / r, 1), ROCK, x, h / 2, z);
    k.put(new THREE.CapsuleGeometry(0.28, 0.6, 3, 8), 0x3e7a62, 0.8, 3.0, 0.4, 0, false, 0.3, 0); k.put(new THREE.SphereGeometry(0.22, 8, 6), 0x3e7a62, 0.85, 3.8, 0.3);
    k.put(new THREE.CapsuleGeometry(0.22, 0.9, 3, 8), 0x3e7a62, 0.3, 2.7, 0.6, 0, false, 0, 1.3);
    return { rects: [[0, 0, 7, 6]] };
  },
  marmorkirken(k, L = 50, W = 50) {
    k.cyl(0, 0, 0, W * 0.45, W * 0.45, 22, 20, 0xe8e2d4); k.dome(0, 22, 0, W * 0.35, 18, 0x4a8a7a, 1.1); k.cyl(0, 22 + W * 0.38, 0, 3, 3, 6, 10, 0x4a8a7a); k.cone(0, 28 + W * 0.38, 0, 2, 5, 10, GOLD);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; k.cyl(Math.cos(t) * W * 0.36, 22, Math.sin(t) * W * 0.36, 0.8, 0.8, 4, 6, 0xe8e2d4); }
    k.box(-W * 0.48, 0, 0, 8, 18, 20, 0xe8e2d4); colsZ(k, -W * 0.52, -7, 7, 0, 14, 4, 1, 0xe8e2d4); pediment(k, -W * 0.48, 18, 0, 20, 5, 8, 0xe8e2d4);
    return { rects: [[0, 0, W * 0.9, W * 0.9]] };
  },
  // Tallinn
  raekoda(k, L = 40, W = 18) {
    k.box(0, 0, 0, L, 18, W, 0xb8b0a0); for (let i = 0; i < 9; i++) k.box(-L / 2 + 2 + i * ((L - 4) / 8), 18, W / 2 - 0.8, 2, 3, 1.6, 0xb8b0a0); k.gable(0, 18, 0, L, W - 2, 8, 0x4a4a4a);
    colsZ(k, -L / 2 + 1, -6, 6, 0, 6, 0, 0, 0); for (let i = 0; i < 6; i++) k.box(-L / 2 + 5 + i * 6, 0, -W / 2 - 0.4, 3, 5, 0.8, 0x6a5a4a);
    const tx = L / 2 - 4; k.box(tx, 0, 0, 7, 34, 7, 0xb8b0a0); k.cyl(tx, 34, 0, 2.6, 3.2, 4, 8, 0x3a4a3a); k.cyl(tx, 38, 0, 1.6, 2.4, 6, 8, 0x3a4a3a); k.cone(tx, 44, 0, 1.4, 14, 8, 0x3a4a3a); k.box(tx, 58, 0, 0.4, 3, 1.4, 0x3a4a3a); // il Vecchio Thomas
    return { rects: [[0, 0, L, W]] };
  },
  nevskijTallinn(k, L = 46, W = 30) {
    const C = 0xd88a7a;
    k.box(0, 0, 0, L, 14, W * 0.6, C); k.box(0, 0, 0, W * 0.5, 14, W, C);
    k.cyl(0, 14, 0, 6, 6, 10, 10, C); onion(k, 0, 24, 0, 5, 0x2a2a2a);
    for (const [x, z] of [[-8, -8], [-8, 8], [8, -8], [8, 8]]) { k.cyl(x, 14, z, 2.6, 2.6, 6, 8, C); onion(k, x, 20, z, 2.4, 0x2a2a2a); }
    k.box(-L / 2 + 4, 0, 0, 8, 26, 8, C); onion(k, -L / 2 + 4, 26, 0, 3, 0x2a2a2a);
    return { rects: [[0, 0, L, W * 0.6], [0, 0, W * 0.5, W]] };
  },
  // Helsinki
  tuomiokirkko(k, L = 60, W = 60) {
    k.box(0, -10, 0, 70, 10, 90, 0xd8d4cc); // la scalinata (il terreno è piatto: zoccolo)
    k.box(0, 0, 0, W * 0.45, 22, W * 0.9, WHITE); k.box(0, 0, 0, W * 0.9, 22, W * 0.45, WHITE);
    for (const [x, z] of [[-W * 0.45, 0], [W * 0.45, 0], [0, -W * 0.45], [0, W * 0.45]]) { const xx = x * 0.9, zz = z * 0.9; if (x) { colsZ(k, xx, -9, 9, 0, 16, 6, 1, WHITE); pediment(k, xx, 16, 0, 22, 5, 3, WHITE); } else { colsZ(k, 0, zz, zz, 0, 0, 0, 0, 0); } }
    k.cyl(0, 22, 0, 9, 9, 14, 16, WHITE); for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; k.cyl(Math.cos(t) * 9.4, 22, Math.sin(t) * 9.4, 0.5, 0.5, 12, 6, WHITE); }
    k.dome(0, 36, 0, 9.2, 14, ROOFG, 1.5); k.cyl(0, 49, 0, 1.6, 2, 5, 8, ROOFG); k.box(0, 54, 0, 0.4, 4, 0.4, GOLD);
    for (const [x, z] of [[-14, -14], [-14, 14], [14, -14], [14, 14]]) { k.cyl(x, 22, z, 3, 3, 5, 10, WHITE); k.dome(x, 27, z, 3.1, 10, ROOFG, 1.5); }
    return { rects: [[0, 0, 70, 90]] };
  },
  uspenski(k, L = 60, W = 32) {
    k.box(0, 0, 0, L * 0.75, 20, W * 0.7, BRICK); k.box(0, 0, 0, W * 0.5, 20, W, BRICK); k.gable(0, 20, 0, L * 0.75, W * 0.7, 6, ROOFG);
    k.cyl(0, 20, 0, 6.5, 7, 12, 10, BRICK); onion(k, 0, 32, 0, 6, GOLD);
    for (const [x, z] of [[-10, -9], [-10, 9], [10, -9], [10, 9]]) { k.cyl(x, 20, z, 2.6, 2.6, 7, 8, BRICK); onion(k, x, 27, z, 2.6, GOLD); }
    for (const [x, z] of [[-20, 0], [-16, -5], [-16, 5], [18, 0]]) { k.cyl(x, 20, z, 1.6, 1.6, 4, 8, BRICK); onion(k, x, 24, z, 1.6, GOLD); }
    k.box(-L * 0.42, 0, 0, 9, 36, 9, BRICK); k.box(-L * 0.42, 36, 0, 6, 6, 6, BRICK); onion(k, -L * 0.42, 42, 0, 3, GOLD);
    return { rects: [[0, 0, L * 0.75, W * 0.7], [0, 0, W * 0.5, W]] };
  },
  // Atene
  acropoli(k, L = 300, W = 150) {
    k.put(new THREE.CylinderGeometry(1, 1.15, 22, 9).scale(L * 0.47, 1, W * 0.47), ROCK, 0, 11, 0, 0); // la rocca
    k.box(0, 22, 0, L * 0.85, 0.5, W * 0.8, 0xc2b294);
    const px = 25, pl = 69.5, pw = 30.9, y = 22.5; // il Partenone
    for (let i = 0; i < 3; i++) k.box(px, y + i * 0.6, 0, pl + 3 - i, 0.6, pw + 3 - i, 0xe8dcc4);
    columns(k, px - pl / 2 + 1, px + pl / 2 - 1, -pw / 2 + 1, y + 1.8, 10.4, 17, 0.95, 0xe8dcc4); columns(k, px - pl / 2 + 1, px + pl / 2 - 1, pw / 2 - 1, y + 1.8, 10.4, 17, 0.95, 0xe8dcc4);
    colsZ(k, px - pl / 2 + 1, -pw / 2 + 4, pw / 2 - 4, y + 1.8, 10.4, 6, 0.95, 0xe8dcc4); colsZ(k, px + pl / 2 - 1, -pw / 2 + 4, pw / 2 - 4, y + 1.8, 10.4, 6, 0.95, 0xe8dcc4);
    k.box(px, y + 12.2, 0, pl, 2.6, pw, 0xe0d2b8); k.box(px + 8, y + 1.8, 0, pl * 0.55, 9, pw * 0.6, 0xd8ccb2);
    k.gable(px - pl / 4 - 2, y + 14.8, 0, pl / 2 - 6, pw, 4.5, 0xe0d2b8); // il tetto è crollato: resta solo il fronte ovest
    const ex = -L * 0.3; for (let i = 0; i < 6; i++) k.cyl(ex, y, -10 + i * 4, 0.7, 0.8, 8, 8, 0xe8dcc4); k.box(ex, y + 8, 0, 6, 1.5, 24, 0xe0d2b8); // propilei
    k.box(-30, y, -W * 0.3, 22, 9, 12, 0xe0d2b8); for (let i = 0; i < 6; i++) k.box(-36 + i * 2.4, y, -W * 0.3 + 6.5, 1.2, 8, 1.2, 0xeadfc8); // Eretteo e le cariatidi
    return { rects: [[0, 0, L * 0.88, W * 0.7], [0, 0, L * 0.6, W * 0.9]] };
  },
  panatenaico(k, L = 260, W = 100) {
    const a = L * 0.42, inner = W * 0.18;
    for (let r = 0; r < 6; r++) { const off = inner + 4 + r * 6; for (const s of [-1, 1]) k.box(L * 0.04, r * 2, s * off, L * 0.8, 2 + 0.4, 6, MARBLE); }
    for (let r = 0; r < 6; r++) { const rr = inner + 4 + r * 6; for (let i = 0; i <= 10; i++) { const t = -Math.PI / 2 + (i / 10) * Math.PI; k.box(L * 0.44 + Math.cos(t) * rr, r * 2, Math.sin(t) * rr, 6, 2.4, 7, MARBLE, -t); } }
    k.box(L * 0.04, 0, 0, L * 0.8, 0.3, inner * 2, 0xc89a6a);
    return { rects: [-1, 1].map((s) => [L * 0.04, s * (inner + 20), L * 0.8, 36]).concat([[L * 0.44 + inner + 18, 0, 36, W * 0.7]]) };
  },
  // Budapest
  parlamento(k, L = 268, W = 120) {
    const C = 0xe6dcc6, H = 26;
    k.box(0, 0, 0, L, H, W * 0.45, C); k.gable(0, H, 0, L, W * 0.45, 12, ROOFR);
    for (const s of [-1, 1]) { k.box(s * L * 0.28, 0, 0, 40, H, W, C); k.gable(s * L * 0.28, H, 0, W, 40, 10, ROOFR, Math.PI / 2); }
    for (let x = -L / 2 + 6; x <= L / 2 - 6; x += 12) for (const s of [-1, 1]) spire(k, x, H, s * W * 0.22, 1, 9, C, C);
    for (const s of [-1, 1]) for (const t of [-1, 1]) { k.box(s * L * 0.28 + t * 14, H, 0, 5, 30, 5, C); spire(k, s * L * 0.28 + t * 14, H + 30, 0, 3.2, 16, C, GOLD); }
    k.cyl(0, H, 0, 18, 18, 22, 16, C); for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; spire(k, Math.cos(t) * 18, H + 22, Math.sin(t) * 18, 1, 8, C, C); }
    k.dome(0, H + 22, 0, 18, 16, ROOFR, 1.5); k.cyl(0, H + 49, 0, 3.4, 4.5, 6, 10, C); spire(k, 0, H + 55, 0, 3.4, 17, ROOFR, GOLD); // cupola (96 m)
    return { rects: [[0, 0, L, W * 0.45], [-L * 0.28, 0, 40, W], [L * 0.28, 0, 40, W]] };
  },
  bastione(k, L = 140, W = 30) {
    k.box(0, 0, 0, L, 8, W * 0.35, WHITE); for (let i = 0; i < 14; i++) k.box(-L / 2 + 5 + i * (L - 10) / 13, 8, -W * 0.15, 4, 3, 2, WHITE);
    for (const [x, h, r] of [[-L * 0.45, 14, 3.5], [-L * 0.25, 18, 4], [0, 26, 5.5], [L * 0.25, 18, 4], [L * 0.45, 14, 3.5], [-L * 0.1, 15, 3], [L * 0.12, 15, 3]]) {
      k.cyl(x, 0, 0, r, r, h, 8, WHITE); k.cone(x, h, 0, r * 1.15, r * 2.4, 8, 0x6a6a6a); k.cyl(x, h - 4, 0, r + 0.3, r + 0.3, 1.2, 8, CREAM);
    }
    return { rects: [[0, 0, L, W * 0.35]] };
  },
  // Dublino
  spire(k) {
    k.cyl(0, 0, 0, 0.08, 1.5, 120, 10, 0xc8ccd0); k.cyl(0, 0, 0, 2.6, 2.6, 0.5, 12, 0x6a6a6a);
    return { rects: [[0, 0, 3.4, 3.4]] };
  },
  // Riga
  libertas(k) {
    k.box(0, 0, 0, 22, 1.2, 22, 0xb0a898); k.box(0, 1.2, 0, 13, 8, 10, 0x9a8a72); for (const s of [-1, 1]) k.box(s * 7, 1.2, 0, 3, 6, 8, 0xa89880);
    k.box(0, 9, 0, 3.6, 19, 2.6, 0xe0d8c4); k.box(0, 28, 0, 1.2, 4, 1, 0x4a7a6a); k.box(0, 31.5, 0, 0.9, 6, 0.7, 0x4a7a6a);
    for (const dx of [-1.3, 0, 1.3]) k.put(new THREE.OctahedronGeometry(0.7, 0), GOLD, dx, 38, 0);
    return { rects: [[0, 0, 14, 11]] };
  },
  sanPietroRiga(k, L = 70, W = 30) {
    k.box(0, 0, 0, L, 22, W, BRICK); k.gable(0, 22, 0, L, W, 14, ROOFR);
    const tx = -L / 2 + 6; k.box(tx, 0, 0, 12, 60, 12, BRICK); k.cyl(tx, 60, 0, 3.6, 5, 8, 8, ROOFG); k.cyl(tx, 68, 0, 2.6, 2.6, 6, 8, ROOFG); k.cyl(tx, 74, 0, 1.8, 1.8, 6, 8, ROOFG); k.cone(tx, 80, 0, 1.6, 40, 8, ROOFG); k.box(tx, 120, 0, 1.2, 1, 0.3, GOLD); // la guglia (123 m) col gallo
    return { rects: [[0, 0, L, W], [tx, 0, 12, 12]] };
  },
  // Vilnius
  gediminas(k) {
    k.put(new THREE.CylinderGeometry(30, 55, 40, 10), 0x6a8a4a, 0, 20, 0); // la collina
    k.cyl(0, 40, 0, 6, 6.5, 20, 8, BRICK); k.cyl(0, 60, 0, 6.6, 6.6, 1.2, 8, BRICK2); for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; k.box(Math.cos(t) * 6, 61, Math.sin(t) * 6, 1.6, 1.6, 1.6, BRICK); }
    k.box(0, 61, 0, 0.2, 7, 0.2, 0x555555); k.box(0, 66, 1.2, 0.1, 1.5, 2.4, 0xfdb913); k.box(0, 64.5, 1.2, 0.1, 1.5, 2.4, 0x006a44); k.box(0, 63, 1.2, 0.1, 1.5, 2.4, 0xc1272d);
    return { rects: [[0, 0, 80, 80]] };
  },
  cattedraleVilnius(k, L = 90, W = 40) {
    k.box(0, 0, 0, L, 24, W, WHITE); k.gable(0, 24, 0, L, W, 8, 0x9a9a9a);
    k.box(-L / 2 - 4, 0, 0, 8, 24, W * 0.8, WHITE); colsZ(k, -L / 2 - 8, -13, 13, 0, 20, 6, 1.4, WHITE); pediment(k, -L / 2 - 6, 24, 0, W * 0.8, 9, 12, WHITE);
    for (const z of [-8, 0, 8]) k.box(-L / 2 - 6, 33 + (z ? 0 : 3), z, 1.4, 4, 1.4, WHITE); // tre santi
    const bx = -L / 2 - 30, bz = -W * 0.6; k.box(bx, 0, bz, 10, 26, 10, WHITE); k.cyl(bx, 26, bz, 4, 4.5, 14, 8, WHITE); k.cyl(bx, 40, bz, 3, 3, 8, 8, WHITE); k.cone(bx, 48, bz, 2.5, 6, 8, 0x4a4a4a);
    return { rects: [[0, 0, L, W], [-L / 2 - 4, 0, 8, W * 0.8], [bx, bz, 10, 10]] };
  },
  // Lussemburgo
  notreDameLux(k, L = 80, W = 34) {
    k.box(0, 0, 0, L, 20, W, YELLOW); k.gable(0, 20, 0, L, W, 10, SLATE);
    for (const [x, z, h] of [[-L / 2 + 5, -W / 2 + 4, 32], [-L / 2 + 5, W / 2 - 4, 32], [L / 2 - 6, 0, 26]]) { k.box(x, 0, z, 7, h, 7, YELLOW); k.cone(x, h, z, 4, 34, 8, SLATE); k.box(x, h + 34, z, 0.4, 3, 0.4, GOLD); }
    return { rects: [[0, 0, L, W]] };
  },
  // La Valletta
  sanGiovanni(k, L = 75, W = 40) {
    k.box(0, 0, 0, L, 20, W, 0xe0c890); k.vault(0, 20, 0, L - 6, W * 0.35, 0xd8c088, false);
    for (const s of [-1, 1]) { k.box(-L / 2 + 4, 0, s * (W / 2 - 4), 8, 30, 8, 0xe0c890); k.cone(-L / 2 + 4, 30, s * (W / 2 - 4), 4.2, 8, 8, 0x8a7a5a); k.box(-L / 2 + 4, 38, s * (W / 2 - 4), 0.6, 3, 0.6, GOLD); }
    colsZ(k, -L / 2 - 1, -4, 4, 0, 10, 2, 0.8, 0xe0c890); k.box(-L / 2 - 1, 10, 0, 2, 2, 10, 0xe0c890);
    return { rects: [[0, 0, L, W]] };
  },
  carmelitani(k, L = 50, W = 40) {
    k.box(0, 0, 0, L, 18, W, 0xe0c890); k.cyl(0, 18, 0, 10, 10.5, 12, 12, 0xe0c890); k.dome(0, 30, 0, 10.4, 14, 0x9aa0a4, 1.5); k.cyl(0, 45, 0, 2, 2.4, 6, 8, 0xe0c890); k.cone(0, 51, 0, 2, 4, 8, 0x9aa0a4); k.box(0, 55, 0, 0.4, 3, 0.4, GOLD);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; k.box(Math.cos(t) * 10.3, 20, Math.sin(t) * 10.3, 1, 8, 1, 0xd0b880); }
    return { rects: [[0, 0, L, W]] };
  },
  // Amsterdam
  rijksmuseum(k, L = 140, W = 70) {
    k.box(0, 0, 0, L, 22, W, BRICK); k.gable(0, 22, 0, L, W * 0.5, 12, SLATE);
    for (const s of [-1, 1]) { k.box(-W * 0.45, 0, s * 20, 12, 40, 12, BRICK); k.cone(-W * 0.45, 40, s * 20, 8, 16, 4, SLATE, Math.PI / 4); k.box(-W * 0.45, 56, s * 20, 0.5, 4, 0.5, GOLD); }
    for (const s of [-1, 1]) { k.box(s * L * 0.42, 0, 0, 14, 30, W, BRICK); k.cone(s * L * 0.42, 30, 0, 8, 12, 4, SLATE, Math.PI / 4); }
    for (const z of [-6, 6]) k.box(-W * 0.5, 0, z, 1, 9, 6, 0x2a2a2a); // il passaggio delle biciclette sotto il museo
    for (let x = -L / 2 + 6; x < L / 2 - 6; x += 7) for (const y of [6, 14]) k.box(x, y, -W / 2 - 0.1, 2.2, 3.4, 0.4, 0xd8c8a0);
    return { rects: [[-L * 0.27, 0, L * 0.45, W], [L * 0.27, 0, L * 0.45, W]] };
  },
  centraal(k, L = 300, W = 50) {
    k.box(0, 0, 0, L, 18, W * 0.5, BRICK); k.gable(0, 18, 0, L, W * 0.5, 7, SLATE);
    for (const s of [-1, 1]) { k.box(s * 32, 0, 0, 12, 42, 12, BRICK); k.box(s * 32, 42, 0, 8, 6, 8, 0xd8c8a0); k.dome(s * 32, 48, 0, 4.6, 8, GOLD, 1.6); }
    k.box(0, 0, 0, 30, 26, W * 0.55, BRICK); pediment(k, 0, 26, -W * 0.25, 30, 8, 2, BRICK);
    k.vault(L * 0.05, 4, W * 0.55, L * 0.9, 18, GLASSC, true); // tettoia dei binari
    return { rects: [[0, 0, L, W * 0.5]] };
  },
  westerkerk(k, L = 58, W = 28) {
    k.box(0, 0, 0, L, 18, W, BRICK); k.gable(0, 18, 0, L, W, 10, SLATE);
    const tx = -L / 2 - 4; k.box(tx, 0, 0, 10, 40, 10, BRICK); for (const [y, w, h, c] of [[40, 8, 10, 0xd8c8a0], [50, 6, 9, 0x6a5a40], [59, 4.4, 8, 0x6a5a40]]) k.box(tx, y, 0, w, h, w, c);
    k.cone(tx, 67, 0, 2.4, 10, 8, 0x6a5a40); k.box(tx, 77, 0, 1.6, 2.4, 0.4, 0x2a4a9a); k.box(tx, 79.4, 0, 0.4, 2, 0.4, GOLD); // la corona imperiale
    return { rects: [[0, 0, L, W], [tx, 0, 10, 10]] };
  },
  // Varsavia
  palazzoCultura(k, L = 140, W = 110) {
    const C = 0xd8cfbf;
    k.box(0, 0, 0, L, 18, W, C); k.box(0, 18, 0, L * 0.6, 22, W * 0.65, C);
    for (const [y, s, h] of [[40, 0.42, 30], [70, 0.32, 40], [110, 0.24, 30], [140, 0.17, 20], [160, 0.12, 14]]) { k.box(0, y, 0, L * s, h, L * s, C); for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) spire(k, dx * L * s / 2, y + h, dz * L * s / 2, 1.2, 6, C, C); }
    k.cyl(0, 174, 0, 4, 6, 12, 8, C); k.cone(0, 186, 0, 3.4, 26, 8, C); k.cyl(0, 212, 0, 0.6, 0.9, 25, 6, 0xc8c8c8); // guglia (237 m)
    for (let i = 0; i < 4; i++) k.box(0, 104, 0, L * 0.325, 3, 0.4, 0xffffff, (i * Math.PI) / 2); // orologio
    return { rects: [[0, 0, L, W]] };
  },
  // Lisbona
  arcoAugusta(k, L = 40, W = 12) {
    for (const s of [-1, 1]) { k.box(s * 12, 0, 0, 12, 22, W, 0xe8dcc0); columns(k, s * 8, s * 16, -W / 2 - 0.8, 0, 14, 2, 0.9, 0xe8dcc0); }
    k.box(0, 22, 0, L, 6, W, 0xe8dcc0); k.box(0, 28, 0, 18, 6, W - 2, 0xe8dcc0); k.box(0, 34, 0, 6, 3, 4, 0x3e6a58); k.box(0, 37, 0, 1.5, 4, 1.5, 0x3e6a58);
    for (const s of [-1, 1]) k.box(s * 7, 28, 0, 2, 4, 2, 0x3e6a58);
    return { rects: [-1, 1].map((s) => [s * 12, 0, 12, W]) };
  },
  santaJusta(k) {
    k.box(0, 0, 0, 8, 32, 8, IRON2); for (let i = 0; i < 8; i++) k.box(0, 2 + i * 4, 0, 8.4, 0.5, 8.4, IRON); for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(dx * 4, 0, dz * 4, 0.8, 34, 0.8, IRON);
    k.box(0, 32, 0, 9, 4, 9, IRON); k.box(0, 36, 0, 6, 4, 6, IRON2); k.cone(0, 40, 0, 4, 4, 4, IRON2, Math.PI / 4);
    k.box(18, 30, 0, 26, 1.6, 3, IRON); // passerella verso il Carmo
    return { rects: [[0, 0, 9, 9]] };
  },
  // Bucarest
  palatulParlamentului(k, L = 270, W = 240) {
    const C = 0xe4dccb;
    k.box(0, 0, 0, L, 30, W, C); k.box(0, 30, 0, L * 0.75, 20, W * 0.75, C); k.box(0, 50, 0, L * 0.45, 18, W * 0.45, C); k.box(0, 68, 0, L * 0.22, 14, W * 0.22, C);
    for (const [y, s] of [[0, 1], [30, 0.75], [50, 0.45]]) colsZ(k, -L * s / 2 - 0.8, -W * s * 0.4, W * s * 0.4, y + 2, y ? 16 : 26, Math.round(16 * s), 1.4, C);
    k.box(0, 82, 0, 12, 8, 12, C); k.box(0, 90, 0, 0.3, 6, 0.3, 0x888888); k.box(0, 95, 1.6, 0.1, 2, 1.2, 0x002b7f); k.box(0, 95, 2.8, 0.1, 2, 1.2, 0xfcd116); k.box(0, 95, 4, 0.1, 2, 1.2, 0xce1126);
    return { rects: [[0, 0, L, W]] };
  },
  // Bratislava
  castelloBratislava(k, L = 85, W = 64) {
    k.box(0, 0, 0, L, 26, W, WHITE); k.box(0, 0, 0, L * 0.55, 26.2, W * 0.45, 0xd8d0c0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.box(sx * (L / 2 - 5), 0, sz * (W / 2 - 5), 12, 36, 12, WHITE); k.cone(sx * (L / 2 - 5), 36, sz * (W / 2 - 5), 8.5, 8, 4, ROOFR, Math.PI / 4); }
    for (const s of [-1, 1]) k.gable(0, 26, s * (W / 2 - 5), L - 20, 10, 6, ROOFR);
    for (const s of [-1, 1]) k.gable(s * (L / 2 - 5), 26, 0, W - 20, 10, 6, ROOFR, Math.PI / 2);
    return { rects: [[0, 0, L, W]] };
  },
  ufo(k) {
    for (const s of [-1, 1]) k.put(new THREE.BoxGeometry(2.4, 85, 2.4), 0x8a9298, s * 6, 41, 0, 0, false, 0, s * 0.08);
    k.put(new THREE.CylinderGeometry(20, 8, 6, 20), 0x7a8288, 0, 87, 0); k.put(new THREE.CylinderGeometry(12, 20, 3, 20), 0x9aa2a8, 0, 91.5, 0); k.cyl(0, 86, 0, 19.6, 19.6, 1.6, 20, 0x8fb0c4);
    return { rects: [] };
  },
  // Lubiana
  castelloLubiana(k) {
    k.put(new THREE.CylinderGeometry(70, 140, 60, 10), 0x5e8a44, 0, 30, 0);
    k.box(0, 60, 0, 70, 12, 40, 0xe0d8c4); k.gable(0, 72, 0, 70, 40, 7, ROOFR); k.box(30, 60, 20, 10, 22, 10, 0xe0d8c4);
    const tx = -36, tz = -20; k.box(tx, 60, tz, 9, 24, 9, 0xe0d8c4); for (let i = 0; i < 4; i++) k.box(tx - 3.5 + i * 2.33, 84, tz - 4, 1.2, 1.6, 1, 0xe0d8c4); k.box(tx, 84, tz, 0.2, 6, 0.2, 0x555555); k.box(tx, 88, tz + 1.1, 0.1, 1.6, 2.2, 0x005ce5);
    return { rects: [[0, 0, 200, 150]] };
  },
  francescani(k, L = 50, W = 26) {
    k.box(0, 0, 0, L, 16, W, PINK); k.gable(0, 16, 0, L, W, 9, ROOFR);
    k.box(-L / 2 - 1, 0, 0, 3, 26, W, PINK); pediment(k, -L / 2 - 1, 26, 0, W, 6, 3, PINK); colsZ(k, -L / 2 - 2.6, -8, 8, 0, 18, 4, 0.7, WHITE); k.box(-L / 2 - 1.8, 32, 0, 1, 3, 1, WHITE);
    k.box(L / 2 - 4, 0, W / 2 - 3, 6, 32, 6, PINK); k.dome(L / 2 - 4, 32, W / 2 - 3, 3.2, 8, 0x5a6a6a, 1.6);
    return { rects: [[0, 0, L, W]] };
  },
  // Madrid
  palacioReal(k, L = 150, W = 140) {
    const C = 0xe8e0d0;
    k.box(0, 0, 0, L, 28, W, C); k.box(0, 0, 0, L * 0.6, 28.2, W * 0.55, 0xd8cfbd); k.box(0, 28, 0, L, 3, W, 0xddd4c2);
    for (const s of [-1, 1]) { colsZ(k, s * (L / 2 + 0.5), -W * 0.4, W * 0.4, 10, 16, 14, 0.9, C); columns(k, -L * 0.4, L * 0.4, s * (W / 2 + 0.5), 10, 16, 14, 0.9, C); }
    for (let i = 0; i < 18; i++) for (const s of [-1, 1]) k.box(-L / 2 + 4 + i * (L - 8) / 17, 31, s * (W / 2 - 1), 1, 3, 1, C); // statue sulla balaustra
    k.box(-L * 0.5, 0, 0, 6, 24, 40, 0xc8c0b0); k.box(0, 0, -W * 0.5 - 1, 40, 14, 2, 0x8a8a8a);
    return { rects: [[0, 0, L, W]] };
  },
  puertaAlcala(k) {
    const L = 41, W = 10;
    for (const x of [-16.5, -8.2, 0, 8.2, 16.5]) k.box(x, 0, 0, 3.2, 16, W, 0xe0d4bc);
    for (const x of [-12.4, -4.1, 4.1, 12.4]) k.box(x, 11, 0, 5.2, 5, W, 0xe0d4bc);
    k.box(0, 16, 0, L, 3, W + 0.6, 0xd4c8ae); k.box(0, 19, 0, 16, 5, W - 2, 0xe0d4bc); pediment(k, 0, 24, 0, 16, 3, W - 2, 0xe0d4bc);
    return { rects: [-16.5, -8.2, 0, 8.2, 16.5].map((x) => [x, 0, 3.2, W]) };
  },
  // Stoccolma
  stadshuset(k, L = 120, W = 75) {
    k.box(0, 0, 0, L, 22, W, BRICK); k.box(0, 0, 0, L * 0.6, 22.2, W * 0.5, 0x6a8a6a); // il cortile
    for (const s of [-1, 1]) k.gable(0, 22, s * (W / 2 - 6), L, 12, 6, ROOFG);
    const tx = L / 2 - 8, tz = W / 2 - 8; k.box(tx, 0, tz, 15, 76, 15, BRICK); k.box(tx, 76, tz, 13, 6, 13, ROOFG);
    k.cyl(tx, 82, tz, 2.6, 3, 12, 8, ROOFG); k.cone(tx, 94, tz, 2.2, 6, 8, ROOFG);
    for (const [dx, dz] of [[-1.2, 0], [1.2, 0], [0, 1.6]]) { k.box(tx + dx, 100, tz + dz, 1.6, 1.2, 1.6, GOLD); for (let i = 0; i < 4; i++) k.box(tx + dx + (i - 1.5) * 0.4, 101.2, tz + dz, 0.3, 0.7, 0.3, GOLD); } // le tre corone
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) spire(k, tx + dx * 6, 82, tz + dz * 6, 0.8, 5, ROOFG, GOLD);
    return { rects: [[0, 0, L, W], [tx, tz, 15, 15]] };
  },
  riddarholmen(k, L = 60, W = 28) {
    k.box(0, 0, 0, L, 18, W, BRICK); k.gable(0, 18, 0, L, W, 9, ROOFG);
    const tx = -L / 2 - 4; k.box(tx, 0, 0, 10, 40, 10, BRICK); k.cyl(tx, 40, 0, 4, 5, 4, 8, IRON2); for (let i = 0; i < 6; i++) k.put(new THREE.CylinderGeometry(0.3, 0.3, 44 - i * 6, 4), IRON2, tx + Math.cos(i) * 2.5, 44 + (44 - i * 6) / 2, Math.sin(i) * 2.5, 0, false, Math.cos(i) * 0.05, Math.sin(i) * 0.05);
    k.cone(tx, 44, 0, 3.5, 46, 8, IRON2); // la guglia di ghisa traforata
    return { rects: [[0, 0, L, W], [tx, 0, 10, 10]] };
  },
};

// ---- elenco per città: id, nome, punto [lat, lon], parole per riconoscerlo in OSM, modello, misure tipiche [L, W], angolo di riserva ----
// fit: false = non è un edificio (statue, torri a traliccio): si usa il punto e l'angolo scritti qui
export const CAPITAL_MARKS = {
  parigi: [
    ['eiffel', 'Torre Eiffel', [48.85826, 2.29450], /eiffel/i, 'eiffel', null, 46, false],
    ['arcotrionfo', 'Arco di Trionfo', [48.87378, 2.29504], /triomphe/i, 'arcoTrionfo', [45, 22], 0],
    ['notredame', 'Notre-Dame', [48.85297, 2.34995], /notre-dame/i, 'notreDame', [128, 48], 20],
    ['louvre', 'Piramide del Louvre', [48.86098, 2.33580], /pyramide/i, 'piramideLouvre', null, 30, false],
    ['sacrecoeur', 'Sacré-Cœur', [48.88671, 2.34310], /sacr/i, 'sacreCoeur', [85, 50], 90],
  ],
  berlino: [
    ['brandeburgo', 'Porta di Brandeburgo', [52.51627, 13.37770], /brandenburger/i, 'brandeburgo', null, 0, false],
    ['fernsehturm', 'Torre della TV', [52.52082, 13.40942], /fernsehturm/i, 'fernsehturm', null, 0, false],
    ['reichstag', 'Reichstag', [52.51862, 13.37618], /reichstag/i, 'reichstag', [137, 94], 0],
    ['siegessaule', 'Colonna della Vittoria', [52.51452, 13.35010], /sieges/i, 'siegessaule', null, 0, false],
  ],
  roma: [
    ['colosseo', 'Colosseo', [41.89021, 12.49223], /colosse|anfiteatro/i, 'colosseo', [188, 156], 21.5, false],
    ['sanpietro', 'San Pietro', [41.90219, 12.45332], /pietro/i, 'sanPietro', [210, 150], 0, true, { rot: 180 }],
    ['pantheon', 'Pantheon', [41.89861, 12.47687], /pantheon/i, 'pantheon', [84, 58], -90],
    ['vittoriano', 'Altare della Patria', [41.89461, 12.48310], /vittoriano|altare|vittorio emanuele/i, 'vittoriano', [135, 130], 0, true, { rot: 90 }],
  ],
  vienna: [
    ['stephansdom', 'Duomo di Santo Stefano', [48.20849, 16.37321], /stephan/i, 'stephansdom', [107, 70], 0],
    ['riesenrad', 'Ruota panoramica del Prater', [48.21667, 16.39583], /riesenrad/i, 'riesenrad', null, 60, false],
  ],
  bruxelles: [
    ['cinquantenaire', 'Arcate del Cinquantenario', [50.83990, 4.39160], /arcade|cinquantenaire|jubel/i, 'cinquantenaire', null, 0, false],
    ['palaisjustice', 'Palazzo di Giustizia', [50.83660, 4.35180], /justice|justitie/i, 'palaisJustice', [160, 150], 0, true, { rot: 180 }],
    ['koekelberg', 'Basilica di Koekelberg', [50.86680, 4.31720], /basili|koekelberg/i, 'koekelberg', [160, 110], 0, true, { rot: 180 }],
  ],
  sofia: [['nevskij', 'Cattedrale Aleksandr Nevskij', [42.69590, 23.33280], /невски|nevsk/i, 'nevskij', [72, 55], 0]],
  zagabria: [['sanmarco', 'Chiesa di San Marco', [45.81630, 15.97340], /marka|marko/i, 'sanMarco', [40, 20], 0]],
  nicosia: [['selimiye', 'Moschea Selimiye', [35.17640, 33.36400], /selimiye|sophia|sofya/i, 'selimiye', [66, 38], 0]],
  praga: [
    ['tyn', 'Chiesa di Týn', [50.08751, 14.42241], /týn|tyn/i, 'tyn', [52, 28], 0],
    ['sanvito', 'Cattedrale di San Vito', [50.09089, 14.40051], /víta|vita/i, 'sanVito', [124, 60], 0],
  ],
  copenaghen: [
    ['sirenetta', 'La Sirenetta', [55.69286, 12.59927], /havfrue/i, 'sirenetta', null, 0, false],
    ['marmorkirken', 'Chiesa di Marmo', [55.68502, 12.58933], /frederiks kirke|marmorkirken/i, 'marmorkirken', [50, 50], 0],
  ],
  tallinn: [
    ['raekoda', 'Municipio', [59.43730, 24.74510], /raekoda/i, 'raekoda', [40, 18], 0],
    ['nevskijtallinn', 'Cattedrale Aleksandr Nevskij', [59.43590, 24.73920], /nevski/i, 'nevskijTallinn', [46, 30], 0],
  ],
  helsinki: [
    ['tuomiokirkko', 'Cattedrale', [60.17040, 24.95220], /tuomiokirkko|cathedral/i, 'tuomiokirkko', [60, 60], 0],
    ['uspenski', 'Cattedrale Uspenski', [60.16850, 24.96010], /uspenski/i, 'uspenski', [60, 32], 0, true, { rot: -90, swap: true }],
  ],
  atene: [
    ['acropoli', 'Acropoli e Partenone', [37.97150, 23.72570], /acropol|ακρόπολη|parthenon|παρθεν/i, 'acropoli', null, 2, false],
    ['panatenaico', 'Stadio Panatenaico', [37.96830, 23.74110], /panath|παναθ/i, 'panatenaico', null, 157, false],
  ],
  budapest: [
    ['parlamento', 'Parlamento', [47.50710, 19.04570], /országház|parliament/i, 'parlamento', [268, 120], 72],
    ['bastione', 'Bastione dei Pescatori', [47.50220, 19.03480], /halászbástya/i, 'bastione', [140, 30], 75],
  ],
  dublino: [['spire', 'The Spire', [53.34980, -6.26031], /spire/i, 'spire', null, 0, false]],
  riga: [
    ['libertas', 'Monumento alla Libertà', [56.95139, 24.11333], /brīvības/i, 'libertas', null, 30, false],
    ['sanpietroriga', 'Chiesa di San Pietro', [56.94750, 24.10920], /pētera/i, 'sanPietroRiga', [70, 30], 0],
  ],
  vilnius: [
    ['gediminas', 'Torre di Gediminas', [54.68670, 25.29060], /gedimin/i, 'gediminas', null, 0, false],
    ['cattedralevilnius', 'Cattedrale', [54.68570, 25.28770], /arkikatedra|cathedral/i, 'cattedraleVilnius', [90, 40], 0],
  ],
  lussemburgo: [['notredamelux', 'Cattedrale di Notre-Dame', [49.60970, 6.13140], /notre-dame|cathédrale/i, 'notreDameLux', [80, 34], 0]],
  lavalletta: [
    ['sangiovanni', 'Concattedrale di San Giovanni', [35.89770, 14.51260], /john|ġwann/i, 'sanGiovanni', [75, 40], 0],
    ['carmelitani', 'Basilica dei Carmelitani', [35.89900, 14.51180], /carmel/i, 'carmelitani', [50, 40], 0],
  ],
  amsterdam: [
    ['rijksmuseum', 'Rijksmuseum', [52.35997, 4.88524], /rijksmuseum/i, 'rijksmuseum', [140, 70], 0],
    ['centraal', 'Stazione Centrale', [52.37900, 4.90030], /centraal/i, 'centraal', [300, 50], 0],
    ['westerkerk', 'Westerkerk', [52.37460, 4.88390], /westerkerk/i, 'westerkerk', [58, 28], 0],
  ],
  varsavia: [['palazzocultura', 'Palazzo della Cultura', [52.23176, 21.00598], /pałac kultury/i, 'palazzoCultura', [140, 110], 0]],
  lisbona: [
    ['arcoaugusta', 'Arco della Rua Augusta', [38.70860, -9.13660], /arco da rua augusta/i, 'arcoAugusta', null, 0, false],
    ['santajusta', 'Elevador de Santa Justa', [38.71210, -9.13940], /santa justa/i, 'santaJusta', null, 0, false],
  ],
  bucarest: [['parlamentobuc', 'Palazzo del Parlamento', [44.42750, 26.08750], /palatul parlamentului|casa poporului/i, 'palatulParlamentului', [270, 240], 0, true, { rot: 180 }]],
  bratislava: [
    ['castellobratislava', 'Castello', [48.14210, 17.10000], /bratislavsk. hrad/i, 'castelloBratislava', [85, 64], 0],
    ['ufo', 'Torre UFO', [48.13780, 17.10480], /ufo/i, 'ufo', null, 0, false],
  ],
  lubiana: [
    ['castellolubiana', 'Castello di Lubiana', [46.04900, 14.50850], /grad/i, 'castelloLubiana', null, 0, false],
    ['francescani', 'Chiesa dei Francescani', [46.05140, 14.50610], /frančišk|marijinega oznanjenja/i, 'francescani', [50, 26], 0],
  ],
  madrid: [
    ['palacioreal', 'Palazzo Reale', [40.41800, -3.71430], /palacio real/i, 'palacioReal', [150, 140], 0],
    ['puertaalcala', 'Puerta de Alcalá', [40.41998, -3.68876], /alcalá/i, 'puertaAlcala', null, 0, false],
  ],
  stoccolma: [
    ['stadshuset', 'Municipio', [59.32750, 18.05430], /stadshus/i, 'stadshuset', [120, 75], 0],
    ['riddarholmen', 'Chiesa di Riddarholmen', [59.32480, 18.06450], /riddarholm/i, 'riddarholmen', [60, 28], 0],
  ],
};

// trasforma l'elenco di una città nel formato di landmarks.js (x, z, ang, make, ex)
export function capitalLandmarks(city, project) {
  const list = CAPITAL_MARKS[city] || [], pos = POS[city] || {};
  return list.map(([id, name, ll, , model, dims, ang0, fit = true, opt = {}]) => {
    const p = pos[id];
    let [x, z] = project(ll[0], ll[1]), ang = ang0 || 0, L = dims?.[0], W = dims?.[1];
    if (p && fit !== false) {
      x = p.x; z = p.z; ang = p.ang;
      // misure dall'impronta, ma non troppo lontane da quelle vere (un'impronta sbagliata non deve deformare il monumento)
      let [pw, pd] = opt.swap ? [p.d, p.w] : [p.w, p.d];
      if (dims) { L = Math.min(dims[0] * 1.5, Math.max(dims[0] * 0.65, pw)); W = Math.min(dims[1] * 1.5, Math.max(dims[1] * 0.65, pd)); }
      ang += opt.rot || 0; // l'impronta non dice da che parte è la facciata
    }
    const make = (k) => M[model](k, L, W);
    // zone dove togliere gli edifici generici: le impronte del modello (un kit finto che non costruisce niente)
    const dummy = new Proxy({}, { get: () => () => {} });
    const ex = M[model](dummy, L, W).rects.map(([cx, cz, w, d]) => [cx, cz, w + 6, d + 6]);
    return { id, name, x, z, ang, make, ex };
  });
}
