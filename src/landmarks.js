// Monumenti e punti di riferimento di Milano: modelli low-poly originali e stilizzati, nella posizione vera
// (ricavata dalle impronte degli edifici di OpenStreetMap). Prendono il posto dell'edificio generico.
// Ogni monumento è una sola mesh (geometrie unite con colori per vertice) + eventuale vetro: pochi draw call, adatto ai telefoni.
// Sono sempre in scena (non dipendono dai chunk), così si vedono da lontano come punti di riferimento.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CITY, project } from './config.js';
import { capitalLandmarks } from './capitalmarks.js';

const D = Math.PI / 180;
const MARBLE = 0xf0e6dc, MARBLE2 = 0xe2d6c8, BRICK = 0xb0603c, BRICK2 = 0x9a5233, STONE = 0xcfc2ab, ROOF = 0x7c6a5c, DARK = 0x3a3a3a, BRONZE = 0x4f6b55, CREAM = 0xeadfc6;

// ---- kit di costruzione: raccoglie pezzi e li unisce in una mesh ----
export class Kit {
  constructor() { this.parts = []; this.glass = []; this.m = new THREE.Matrix4(); this.e = new THREE.Euler(); this.q = new THREE.Quaternion(); this.c = new THREE.Color(); }
  put(geo, color, x, y, z, ry = 0, glass = false, rx = 0, rz = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    this.q.setFromEuler(this.e.set(rx, ry, rz)); this.m.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(this.m);
    g.deleteAttribute('uv');
    this.c.setHex(color);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = this.c.r; col[i * 3 + 1] = this.c.g; col[i * 3 + 2] = this.c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (glass ? this.glass : this.parts).push(g);
  }
  // box con la base a quota y0
  box(x, y0, z, w, h, d, color, ry = 0) { this.put(new THREE.BoxGeometry(w, h, d), color, x, y0 + h / 2, z, ry); }
  cyl(x, y0, z, rt, rb, h, seg, color, ry = 0) { this.put(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y0 + h / 2, z, ry); }
  cone(x, y0, z, r, h, seg, color, ry = 0) { this.put(new THREE.ConeGeometry(r, h, seg), color, x, y0 + h / 2, z, ry); }
  dome(x, y0, z, r, seg, color, sy = 1) { const g = new THREE.SphereGeometry(r, seg, Math.max(3, seg >> 1), 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, sy, 1); this.put(g, color, x, y0, z); }
  // tetto a due falde lungo x (larghezza w lungo z)
  gable(x, y0, z, len, w, h, color, ry = 0) {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); g.rotateY(Math.PI / 2);
    this.put(g, color, x, y0, z, ry);
  }
  // mezza botte (volta a vetri) lungo x
  vault(x, y0, z, len, r, color, glass = true, ry = 0) {
    const g = new THREE.CylinderGeometry(r, r, len, 10, 1, true, 0, Math.PI); g.rotateZ(Math.PI / 2);
    this.put(g, color, x, y0, z, ry, glass);
  }
  build() {
    const out = new THREE.Group();
    if (this.parts.length) { const m = new THREE.Mesh(mergeGeometries(this.parts), new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; m.receiveShadow = true; out.add(m); }
    if (this.glass.length) { const m = new THREE.Mesh(mergeGeometries(this.glass), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); out.add(m); }
    return out;
  }
}

// ---- modelli (coordinate locali: x lungo l'asse principale, z di traverso, y in alto) ----
function duomo(k) {
  // facciata a -x (ovest), abside a +x; navata 67 m, transetto 89 m
  const L = 156, W = 62, H = 30;
  k.box(0, 0, 0, L - 20, H, W, MARBLE);
  k.box(16, 0, 0, 30, H, 89, MARBLE); // transetto
  k.cyl(L / 2 - 12, 0, 0, 22, 24, H, 10, MARBLE, 0); // abside
  k.gable(-4, H, 0, L - 26, W * 0.55, 13, MARBLE2); // tetto della navata centrale
  k.gable(16, H, 0, 89, 26, 12, MARBLE2, Math.PI / 2);
  // facciata a capanna con le guglie
  k.box(-L / 2 + 8, 0, 0, 4, 44, W, MARBLE);
  for (let i = -3; i <= 3; i++) { const zz = i * (W / 6.2); const hh = 44 + (3 - Math.abs(i)) * 6; k.box(-L / 2 + 7, 0, zz, 4.5, hh, 3, MARBLE2); k.cone(-L / 2 + 7, hh, zz, 1.6, 10, 5, MARBLE); }
  for (const zz of [-9, 0, 9]) k.box(-L / 2 + 5.8, 0, zz, 1.2, zz ? 12 : 16, zz ? 5 : 7, 0x6b5a4a); // portali
  // guglie lungo i fianchi (due file) e sull'abside
  for (let x = -L / 2 + 14; x <= L / 2 - 16; x += 7.5) for (const s of [-1, 1]) for (const r of [0.5, 0.78]) {
    const zz = s * W * r / 2 + (r > 0.6 ? s * 2 : 0); const y = r > 0.6 ? H : H + 4;
    k.box(x, y, zz, 1.4, 6, 1.4, MARBLE2); k.cone(x, y + 6, zz, 0.9, 7, 4, MARBLE);
  }
  for (let a = -80; a <= 80; a += 20) { const rr = 22, xx = L / 2 - 12 + Math.cos(a * D) * rr, zz = Math.sin(a * D) * rr; k.box(xx, H, zz, 1.4, 6, 1.4, MARBLE2); k.cone(xx, H + 6, zz, 0.9, 7, 4, MARBLE); }
  // tiburio e guglia maggiore con la Madonnina dorata (108 m)
  const tx = 16;
  k.cyl(tx, H, 0, 10, 11, 22, 8, MARBLE);
  k.cyl(tx, H + 22, 0, 6, 8, 16, 8, MARBLE2);
  k.cone(tx, H + 38, 0, 5, 34, 8, MARBLE);
  k.cyl(tx, H + 70, 0, 0.6, 0.9, 3, 6, 0xd9a520);
  k.box(tx, H + 73, 0, 1.2, 4, 0.9, 0xffc531);
  for (const [dx, dz] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) { k.box(tx + dx, H + 12, dz, 1.6, 10, 1.6, MARBLE2); k.cone(tx + dx, H + 22, dz, 1.1, 10, 4, MARBLE); }
  return { rects: [[0, 0, L - 20, W], [16, 0, 30, 89], [L / 2 - 12, 0, 46, 46]] };
}
function galleria(k) {
  // braccio lungo (Duomo ↔ Scala) lungo x, braccio corto lungo z; volte di vetro e ottagono con cupola (47 m)
  const LA = 196, LB = 105, Y = 29, R = 7.2;
  k.vault(0, Y, 0, LA - 2 * R, R, 0xbfd7e6, true);
  k.vault(0, Y, 0, LB - 2 * R, R, 0xbfd7e6, true, Math.PI / 2);
  for (let x = -LA / 2 + 8; x < LA / 2 - 4; x += 8) for (const s of [-1, 1]) k.box(x, Y - 1, s * R, 0.5, 1.2, 0.5, DARK); // nervature
  k.cyl(0, Y - 6, 0, 18, 18, 10, 8, CREAM, Math.PI / 8); // tamburo ottagonale
  k.dome(0, Y + 4, 0, 17.5, 8, 0xbfd7e6, 1.05);
  k.put(new THREE.SphereGeometry(17.4, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.05, 1), 0xbfd7e6, 0, Y + 4, 0, 0, true);
  k.cyl(0, Y + 22, 0, 1.2, 2, 3, 8, DARK);
  // arco trionfale d'ingresso verso piazza del Duomo (+x)
  const ex = LA / 2;
  k.box(ex, 0, -12, 4, 32, 8, CREAM); k.box(ex, 0, 12, 4, 32, 8, CREAM);
  k.box(ex, 22, 0, 4, 10, 16, CREAM); k.box(ex, 32, 0, 4.5, 3, 34, MARBLE2);
  for (const z of [-17, -9, 9, 17]) k.box(ex + 2.2, 0, z, 1.2, 22, 1.2, MARBLE2);
  // archi alle altre tre uscite
  for (const [x, z, alongZ] of [[-LA / 2, 0, false], [0, LB / 2, true], [0, -LB / 2, true]]) {
    if (alongZ) { k.box(0, 21, z, 18, 8, 3, CREAM); k.box(-8, 0, z, 2.5, 21, 3, CREAM); k.box(8, 0, z, 2.5, 21, 3, CREAM); }
    else { k.box(x, 21, 0, 3, 8, 18, CREAM); k.box(x, 0, -8, 3, 21, 2.5, CREAM); k.box(x, 0, 8, 3, 21, 2.5, CREAM); }
  }
  return { rects: [[ex, -12, 4, 8], [ex, 12, 4, 8]] };
}
function castello(k) {
  // quadrilatero di mattoni 200 m; davanti (+x) la Torre del Filarete con il portone, torri tonde agli angoli anteriori
  const S = 200, T = 14, H = 20, G = 10;
  const half = S / 2;
  const wallX = (x, z0, z1) => { const len = z1 - z0; k.box(x, 0, (z0 + z1) / 2, T, H, len, BRICK); for (let z = z0 + 2; z < z1 - 1; z += 4) k.box(x + (x > 0 ? 1 : -1) * (T / 2 - 0.6), H, z, 1.2, 1.6, 2, BRICK2); };
  const wallZ = (z, x0, x1) => { const len = x1 - x0; k.box((x0 + x1) / 2, 0, z, len, H, T, BRICK); for (let x = x0 + 2; x < x1 - 1; x += 4) k.box(x, H, z + (z > 0 ? 1 : -1) * (T / 2 - 0.6), 2, 1.6, 1.2, BRICK2); };
  wallX(half - T / 2, -half, -G / 2); wallX(half - T / 2, G / 2, half);   // fronte con portone
  wallX(-half + T / 2, -half, -G / 2); wallX(-half + T / 2, G / 2, half); // retro (verso il parco)
  wallZ(-half + T / 2, -half + T, half - T); wallZ(half - T / 2, -half + T, half - T);
  k.box(half - T / 2, H - 6, 0, T, 6, G, BRICK); k.box(-half + T / 2, H - 6, 0, T, 6, G, BRICK); // architravi dei portoni
  // Torre del Filarete (70 m)
  const fx = half - 4;
  k.box(fx, 0, -9, 16, 34, 6, BRICK); k.box(fx, 0, 9, 16, 34, 6, BRICK); k.box(fx, 14, 0, 16, 20, 12, BRICK);
  k.box(fx, 34, 0, 13, 12, 13, BRICK); k.box(fx, 46, 0, 10, 8, 10, CREAM); k.cyl(fx, 54, 0, 4.5, 5, 7, 8, CREAM);
  k.dome(fx, 61, 0, 4.5, 8, ROOF, 1.1); k.cone(fx, 65.5, 0, 0.6, 5, 6, 0xd9a520);
  k.put(new THREE.CircleGeometry(2.4, 16), 0xf4f0e6, fx + 6.6, 40, 0, Math.PI / 2); // orologio
  // torri tonde (davanti) e quadrate (dietro)
  for (const s of [-1, 1]) {
    k.cyl(half - 6, 0, s * (half - 6), 13, 14, 32, 14, STONE); k.cyl(half - 6, 32, s * (half - 6), 14, 13, 3, 14, STONE);
    for (let a = 0; a < 360; a += 24) k.box(half - 6 + Math.cos(a * D) * 13.4, 35, s * (half - 6) + Math.sin(a * D) * 13.4, 1.6, 1.8, 1.6, STONE);
    k.box(-half + 8, 0, s * (half - 8), 18, 30, 18, BRICK); k.box(-half + 8, 30, s * (half - 8), 20, 2, 20, BRICK2);
  }
  // Rocchetta e corte ducale (corpi interni sul retro)
  k.box(-half + 40, 0, -half + 40, 50, 18, 14, BRICK); k.box(-half + 40, 0, half - 40, 50, 18, 14, BRICK);
  k.box(-half + 22, 18, 0, 8, 22, 8, BRICK); // torre di Bona
  const rects = [
    [half - T / 2, -(half + G / 2) / 2, T, half - G / 2], [half - T / 2, (half + G / 2) / 2, T, half - G / 2],
    [-half + T / 2, -(half + G / 2) / 2, T, half - G / 2], [-half + T / 2, (half + G / 2) / 2, T, half - G / 2],
    [0, -half + T / 2, S - 2 * T, T], [0, half - T / 2, S - 2 * T, T],
    [fx, -9, 16, 6], [fx, 9, 16, 6], [-half + 40, -half + 40, 50, 14], [-half + 40, half - 40, 50, 14],
  ];
  for (const s of [-1, 1]) rects.push([half - 6, s * (half - 6), 26, 26], [-half + 8, s * (half - 8), 18, 18]);
  return { rects };
}
function arcoPace(k) {
  // arco a tre fornici (x = larghezza 24 m, z = profondità), con la sestiga di bronzo in cima
  const W = 24, Dp = 12;
  for (const x of [-10.5, -5, 5, 10.5]) k.box(x, 0, 0, x === -10.5 || x === 10.5 ? 3 : 3.2, 15, Dp, MARBLE);
  k.box(-7.75, 8, 0, 2.5, 7, Dp, MARBLE); k.box(7.75, 8, 0, 2.5, 7, Dp, MARBLE); // sopra i fornici laterali
  k.box(0, 13.5, 0, 6.8, 1.5, Dp, MARBLE);
  k.box(0, 15, 0, W, 2, Dp + 1, MARBLE2); // trabeazione
  k.box(0, 17, 0, W - 2, 4.5, Dp - 1, MARBLE); // attico
  for (const s of [-1, 1]) for (const x of [-10.5, -5, 5, 10.5]) k.cyl(x, 0, s * (Dp / 2 + 0.6), 0.6, 0.65, 15, 8, MARBLE2); // colonne
  // gruppi in bronzo: sestiga al centro e cavalieri agli angoli
  k.box(0, 21.5, 0, 6, 1.5, 4, BRONZE);
  for (let i = 0; i < 6; i++) k.box(-2.5 + i, 23, 0.8, 0.6, 2.2, 2.6, BRONZE);
  k.box(0, 23, -1.6, 2.2, 3.5, 1.5, BRONZE); k.box(0, 26.5, -1.6, 0.8, 2.4, 0.8, BRONZE);
  for (const x of [-10.5, 10.5]) { k.box(x, 21.5, 0, 2, 2.6, 3, BRONZE); k.box(x, 24.1, 0, 0.6, 1.6, 0.6, BRONZE); }
  return { rects: [[-10.5, 0, 3, Dp], [-5, 0, 3.2, Dp], [5, 0, 3.2, Dp], [10.5, 0, 3, Dp]] };
}
function scala(k) {
  // facciata neoclassica verso la piazza (+x) con avancorpo a tre arcate; torre scenica sul retro
  const L = 100, W = 74;
  k.box(0, 0, 0, L, 20, W, CREAM);
  k.box(-L / 2 + 22, 0, 0, 40, 38, 48, 0xd8cdb6); k.gable(-L / 2 + 22, 38, 0, 40, 48, 5, ROOF);
  k.box(L / 2 - 2, 20, 0, 4, 6, 40, CREAM); // attico centrale
  k.gable(L / 2 - 2, 26, 0, 4, 40, 4, CREAM, Math.PI / 2); // timpano
  // avancorpo (portico per le carrozze)
  k.box(L / 2 + 4, 9, 0, 8, 1.6, 30, CREAM);
  for (const z of [-15, -5, 5, 15]) k.box(L / 2 + 7, 0, z, 2, 9, 2, MARBLE2);
  k.box(L / 2 + 4, 10.6, 0, 8, 1, 30, MARBLE2);
  for (let z = -18; z <= 18; z += 6) k.box(L / 2 + 0.8, 11, z, 1, 9, 1.2, MARBLE2); // lesene
  for (let z = -30; z <= 30; z += 6) k.box(L / 2 + 0.4, 3, z, 0.6, 3.4, 2, 0x50606a); // finestre basse
  k.box(0, 20, 0, L - 6, 1.2, W - 6, ROOF);
  return { rects: [[0, 0, L, W], [L / 2 + 4, 0, 8, 30]] };
}
function velasca(k) {
  // fusto fino a 72 m, poi il «fungo» sporgente con i contrafforti, tetto a falde (106 m)
  const C = 0xc4a184, C2 = 0xb08d70;
  k.box(0, 0, 0, 40, 72, 23, C);
  for (let y = 4; y < 72; y += 3.4) k.box(0, y, 0, 40.3, 0.5, 23.3, C2); // fasce dei piani
  for (const s of [-1, 1]) for (const x of [-18, -6, 6, 18]) k.box(x, 0, s * 11.8, 1.6, 72, 1.2, C2); // pilastri in facciata
  for (const s of [-1, 1]) for (const x of [-18, 18]) { k.put(new THREE.BoxGeometry(1.4, 14, 1.4), C2, x * 1.08, 66, s * 13, 0, false, s * 0.32, 0); } // contrafforti obliqui
  k.box(0, 72, 0, 46, 26, 30, C);
  for (let y = 75; y < 98; y += 3.4) k.box(0, y, 0, 46.3, 0.5, 30.3, C2);
  k.box(0, 98, 0, 47, 1.2, 31, C2);
  k.gable(0, 99, 0, 46, 30, 6, 0x8a6a55);
  k.box(8, 103, 0, 3, 5, 3, C2); k.box(-8, 103, 0, 3, 5, 3, C2);
  return { rects: [[0, 0, 40, 23]] };
}
function sanLorenzo(k) {
  // basilica a pianta centrale con la cupola e quattro torri; le colonne sono un monumento a parte (sotto)
  k.box(0, 0, 0, 44, 22, 44, STONE);
  for (const [x, z] of [[-22, -22], [22, -22], [-22, 22], [22, 22]]) { k.box(x, 0, z, 7, 32, 7, STONE); k.cone(x, 32, z, 5, 5, 4, ROOF, Math.PI / 4); }
  k.cyl(0, 22, 0, 17, 19, 12, 8, STONE, Math.PI / 8);
  k.dome(0, 34, 0, 16, 8, ROOF, 0.8);
  k.cyl(0, 46.8, 0, 2, 2.4, 4, 8, STONE); k.cone(0, 50.8, 0, 2.2, 3, 8, ROOF);
  for (const [x, z] of [[24, 0], [-24, 0], [0, 24], [0, -24]]) k.cyl(x, 0, z, 9, 9, 16, 8, STONE); // esedre
  return { rects: [[0, 0, 44, 44], [24, 0, 12, 18], [-24, 0, 12, 18], [0, 24, 18, 12], [0, -24, 18, 12]] };
}
function colonne(k) {
  // sedici colonne romane in fila, con un tratto di trabeazione
  for (let i = 0; i < 16; i++) {
    const x = -24 + i * 3.2;
    k.cyl(x, 0, 0, 0.55, 0.62, 8.5, 8, STONE); k.box(x, 0, 0, 1.6, 0.7, 1.6, STONE); k.box(x, 8.5, 0, 1.5, 0.7, 1.5, MARBLE2);
  }
  k.box(-14.4, 9.2, 0, 22, 1.4, 1.6, STONE); k.box(14.4, 9.2, 0, 16, 1.4, 1.6, STONE);
  const rects = []; for (let i = 0; i < 16; i++) rects.push([-24 + i * 3.2, 0, 1.4, 1.4]);
  return { rects };
}
function santAmbrogio(k) {
  // romanico di mattoni: atrio porticato (+x), facciata a capanna con loggia, due campanili, tiburio e abside (-x)
  const B = BRICK, B2 = BRICK2;
  // atrio
  k.box(38, 0, -17, 54, 8, 6, B); k.box(38, 0, 17, 54, 8, 6, B); k.box(64, 0, -12, 4, 8, 10, B); k.box(64, 0, 12, 4, 8, 10, B);
  k.box(64, 6, 0, 4, 2, 14, B); k.gable(38, 8, -17, 54, 6, 2, ROOF); k.gable(38, 8, 17, 54, 6, 2, ROOF);
  // chiesa
  k.box(-20, 0, 0, 60, 16, 32, B); k.gable(-20, 16, 0, 60, 32, 9, ROOF);
  k.box(10.5, 0, 0, 3, 18, 32, B); k.gable(10.5, 18, 0, 3, 32, 8, B, 0);
  for (const z of [-10, 0, 10]) k.box(12.3, 6, z, 0.8, 7, 6, 0x5a3a2a); // loggia
  k.cyl(-52, 0, 0, 14, 14, 14, 10, B); // abside
  k.cyl(-28, 16, 0, 9, 10, 12, 8, B2, Math.PI / 8); k.cone(-28, 28, 0, 9.5, 4, 8, ROOF, Math.PI / 8); // tiburio
  // campanili: dei monaci (più basso) e dei canonici (più alto)
  k.box(6, 0, -22, 7, 28, 7, B); k.cone(6, 28, -22, 5.2, 4, 4, ROOF, Math.PI / 4);
  k.box(6, 0, 22, 8, 44, 8, B); k.box(6, 44, 22, 9, 1.2, 9, B2); k.cone(6, 45.2, 22, 6, 5, 4, ROOF, Math.PI / 4);
  for (const y of [18, 26, 34]) for (const s of [-1, 1]) k.box(6 + s * 4.05, y, 22, 0.3, 3, 2, 0x3d2a20);
  return { rects: [[38, -17, 54, 6], [38, 17, 54, 6], [64, -12, 4, 10], [64, 12, 4, 10], [-20, 0, 60, 32], [10.5, 0, 3, 32], [-52, 0, 26, 26], [6, -22, 7, 7], [6, 22, 8, 8]] };
}

// ---- skyline e altri riferimenti ----
const GLASS = 0x8fb0c4, GLASS2 = 0x7896aa, STEEL = 0x9aa3a8, GREEN = 0x4d8a3a, GREEN2 = 0x3d7230, RED = 0xc8352c, CONCRETE = 0xbdb9b0;
function pirelli(k) {
  // lastra affusolata alle estremità (127 m), tetto sospeso
  const H = 124;
  k.box(0, 0, 0, 46, H, 19, 0x9fb2ad);
  for (const s of [-1, 1]) { k.put(new THREE.CylinderGeometry(9.5, 9.5, H, 3), 0x9fb2ad, s * 26, H / 2, 0, s > 0 ? 0 : Math.PI); }
  for (let x = -30; x <= 30; x += 6) for (const s of [-1, 1]) k.box(x, 0, s * 9.6, 0.5, H, 0.4, 0x6f7f7b); // montanti
  for (const s of [-1, 1]) k.box(s * 14, 0, 0, 3, H, 19.6, 0xd8dcd6); // i due grandi setti
  k.box(0, H, 0, 64, 1.6, 20, 0xe0e2dc); k.box(0, H + 1.6, 0, 50, 2.2, 14, 0x9fb2ad);
  return { rects: [[0, 0, 60, 19]] };
}
function unicredit(k) {
  // tre corpi di vetro disposti ad arco, corona a spirale e guglia (231 m)
  k.cyl(0, 0, 0, 17, 18, 146, 10, GLASS, 0);
  k.box(-24, 0, -10, 30, 100, 20, GLASS2, 0.5);
  k.box(-46, 0, -28, 24, 60, 18, GLASS2, 0.9);
  for (let y = 6; y < 146; y += 8) k.cyl(0, y, 0, 18.2, 18.2, 0.6, 10, 0xd6e2ea);
  k.cyl(0, 146, 0, 10, 17, 10, 10, 0xd6e2ea);
  k.cyl(0, 156, 0, 0.5, 2.6, 74, 8, 0xe8eef2); // guglia
  k.box(0, 229, 0, 0.6, 2, 0.6, 0xff4040);
  return { rects: [[0, 0, 32, 32], [-24, -10, 30, 20]] };
}
function boscoTower(k, h, w, d) {
  k.box(0, 0, 0, w, h, d, 0x8d8a85);
  for (let y = 3.5; y < h; y += 3.5) k.box(0, y, 0, w + 3, 0.4, d + 3, 0xd0ccc4); // terrazzi sporgenti
  // il verde sui terrazzi (alberi e cespugli sfalsati)
  let i = 0;
  for (let y = 4; y < h - 1; y += 3.5) {
    for (let t = 0; t < 6; t++, i++) {
      const side = (i + Math.floor(y)) % 4, along = ((t * 37 + Math.floor(y) * 13) % 100) / 100 - 0.5;
      const x = side < 2 ? along * w : (side === 2 ? -1 : 1) * (w / 2 + 1.2);
      const z = side < 2 ? (side === 0 ? -1 : 1) * (d / 2 + 1.2) : along * d;
      k.put(new THREE.IcosahedronGeometry(1.2 + (i % 3) * 0.4, 0), i % 2 ? GREEN : GREEN2, x, y + 1.2, z);
    }
  }
  return { rects: [[0, 0, w, d]] };
}
function bosco(k) {
  const a = boscoTower(k, 111, 30, 18);
  // seconda torre (più bassa), spostata come nella realtà
  const k2 = new Kit(); boscoTower(k2, 78, 24, 18);
  for (const g of k2.parts) { g.translate(-46, 0, -28); k.parts.push(g); }
  return { rects: [...a.rects, [-46, -28, 24, 18]] };
}
function allianz(k) {
  // lastra dritta e altissima (209 m) con i puntoni dorati alla base
  k.box(0, 0, 0, 70, 207, 22, 0xb9c7d0);
  for (let x = -32; x <= 32; x += 8) for (const s of [-1, 1]) k.box(x, 0, s * 11.1, 0.6, 207, 0.4, 0x8899a4);
  for (let y = 0; y < 207; y += 25) for (const s of [-1, 1]) k.box(0, y, s * 11.2, 70.4, 0.8, 0.4, 0x8899a4);
  for (const x of [-30, 30]) for (const s of [-1, 1]) k.put(new THREE.BoxGeometry(1.4, 26, 1.4), 0xc9a23a, x, 11, s * 15, 0, false, s * 0.35, 0);
  return { rects: [[0, 0, 70, 22]] };
}
function generali(k) {
  // torre che si avvita salendo (177 m) con la corona
  for (let i = 0; i < 30; i++) { const y = i * 5.9; k.box(0, y, 0, 38, 5.6, 32, i % 2 ? GLASS : GLASS2, i * 1.6 * D); }
  k.box(0, 177, 0, 30, 1, 24, 0xd6e2ea, 48 * D);
  for (let i = 0; i < 6; i++) k.box(0, 178, -10 + i * 4, 30, 12, 0.5, 0xd6e2ea, 48 * D);
  return { rects: [[0, 0, 40, 40]] };
}
function pwc(k) {
  // torre curva (175 m): le lastre si spostano salendo, in cima la corona incurvata
  for (let i = 0; i < 28; i++) { const y = i * 6, off = (i / 27) ** 2 * 10; k.box(0, y, off, 50, 5.8, 26, i % 2 ? GLASS : GLASS2); }
  k.box(0, 168, 10, 46, 7, 22, 0xd6e2ea);
  return { rects: [[0, 0, 50, 28]] };
}
function centrale(k) {
  // facciata monumentale (+z) con il corpo centrale alto, galleria delle carrozze, cavalli alati; tettoie dei binari dietro
  const S1 = 0xcfc3ad, S2 = 0xb7ab94;
  k.box(0, 0, 0, 210, 30, 24, S1);
  k.box(0, 0, -56, 200, 26, 88, S2);
  k.box(0, 0, 2, 64, 46, 22, S1); k.box(0, 46, 2, 54, 3, 18, S2);
  for (const s of [-1, 1]) { k.box(s * 80, 0, 4, 22, 38, 20, S1); k.box(s * 80, 38, 4, 18, 3, 16, S2); k.box(s * 80, 41, 4, 4, 4, 6, 0x7a6a50); k.put(new THREE.BoxGeometry(5, 1, 1.6), 0x7a6a50, s * 80, 46, 4, 0, false, 0, s * 0.4); }
  for (let x = -27; x <= 27; x += 9) k.box(x, 0, 13.2, 6, 18, 1, 0x5a5248); // fornici
  for (let x = -100; x <= 100; x += 10) if (Math.abs(x) > 34) k.box(x, 4, 12.2, 3, 10, 0.6, 0x6b6357); // finestre alte
  k.box(0, 0, 18, 110, 14, 10, S2); // galleria delle carrozze
  for (let x = -50; x <= 50; x += 10) k.box(x, 0, 23, 4, 14, 1.2, S1);
  // tettoie dei binari: volte di ferro e vetro
  for (const [x, r] of [[-72, 14], [-36, 18], [0, 22], [36, 18], [72, 14]]) {
    const g = new THREE.CylinderGeometry(r, r, 200, 12, 1, true, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2);
    k.put(g, 0x9aa0a4, x, 18, -200, 0, true);
    for (let z = -295; z <= -105; z += 19) { const rib = new THREE.TorusGeometry(r, 0.4, 4, 12, Math.PI); k.put(rib, 0x50575c, x, 18, z, 0); }
  }
  return { rects: [[0, 0, 210, 24], [0, -56, 200, 88]] };
}
function sanSiro(k) {
  // stadio: anello di tribune (ellisse 260×200), 11 torri cilindriche delle rampe, tetto con le travi rosse
  const A = 130, B = 100;
  const ring = (rt, rb, y0, h, color, open = true) => { const g = new THREE.CylinderGeometry(rt, rb, h, 28, 1, open); g.scale(1, 1, B / A); k.put(g, color, 0, y0 + h / 2, 0); };
  ring(A, A, 0, 50, CONCRETE);
  ring(A - 2, A - 2, 0, 50, 0x8d8a83);
  ring(A - 4, A - 40, 2, 46, 0x9b968c); // gradinate
  const field = new THREE.CircleGeometry(A - 42, 28); field.rotateX(-Math.PI / 2); field.scale(1, 1, B / A); k.put(field, 0x3f8a3a, 0, 0.2, 0);
  const roof = new THREE.RingGeometry(A - 40, A + 2, 28, 1); roof.rotateX(-Math.PI / 2); roof.scale(1, 1, B / A); k.put(roof, 0xd8d6d0, 0, 56, 0);
  for (const s of [-1, 1]) k.box(s * 70, 58, 0, 6, 6, 2 * B + 30, RED); // travi rosse
  for (const zz of [-1, 1]) k.box(0, 58, zz * 62, 2 * A + 30, 6, 6, RED);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + 0.2; k.cyl(Math.cos(a) * (A + 8), 0, Math.sin(a) * (B + 8), 7, 7, 52, 12, CONCRETE); for (let y = 4; y < 50; y += 6) k.cyl(Math.cos(a) * (A + 8), y, Math.sin(a) * (B + 8), 7.3, 7.3, 0.8, 12, 0x8d8a83); }
  return { rects: [[0, 0, 2 * A * 0.82, 2 * B * 0.82], [0, 0, 2 * A * 0.62, 2 * B * 0.98], [0, 0, 2 * A * 0.98, 2 * B * 0.6]] };
}
function arena(k) {
  // anfiteatro neoclassico basso ed ellittico, con la porta trionfale
  const A = 118, B = 58;
  const g = new THREE.CylinderGeometry(A, A, 6, 32, 1, true); g.scale(1, 1, B / A); k.put(g, 0xc9b79a, 0, 3, 0);
  const st = new THREE.CylinderGeometry(A - 2, A - 22, 5, 32, 1, true); st.scale(1, 1, (B - 2) / (A - 2)); k.put(st, 0xa3967f, 0, 2.5, 0);
  const f = new THREE.CircleGeometry(A - 22, 32); f.rotateX(-Math.PI / 2); f.scale(1, 1, (B - 20) / (A - 22)); k.put(f, 0x5f9a48, 0, 0.15, 0);
  // porta trionfale sul lato lungo
  k.box(0, 0, B + 2, 20, 13, 6, 0xe6dcc8); k.box(0, 0, B + 5.5, 14, 11, 1, 0xd8ccb4);
  for (const x of [-6, -2, 2, 6]) k.cyl(x, 0, B + 5.5, 0.6, 0.6, 10, 8, 0xf2ece0);
  return { rects: [] };
}
function portaTicinese(k) {
  // arco neoclassico con quattro colonne ioniche e timpano
  const C = 0xe8e0d0;
  k.box(-8, 0, 0, 5, 12, 9, C); k.box(8, 0, 0, 5, 12, 9, C); k.box(0, 9, 0, 11, 3, 9, C);
  for (const s of [-1, 1]) for (const x of [-9.5, -6.5, 6.5, 9.5]) k.cyl(x, 0, s * 5, 0.5, 0.55, 10, 8, 0xf4efe4);
  k.box(0, 12, 0, 22, 1.4, 11, C);
  k.gable(0, 13.4, 0, 22, 11, 3, C, 0);
  return { rects: [[-8, 0, 5, 9], [8, 0, 5, 9]] };
}
function darsena(k) {
  // barche ormeggiate e la passerella sull'acqua
  for (const [x, z, r, c] of [[-18, -8, 0.1, 0x7a4b2a], [8, 6, -0.2, 0x2a5d7a], [30, -6, 0.05, 0x8a2f2f], [-40, 6, 0.3, 0xe0d8c8]]) {
    k.box(x, 0.2, z, 9, 0.9, 2.6, c, r); k.box(x - 1, 1.1, z, 3, 1.2, 2, 0xf0ece0, r);
  }
  return { rects: [] };
}

// centro (x, z), angolo dell'asse x locale (gradi, come atan2(dz, dx) sulla mappa), costruttore, zona dove togliere gli edifici generici
const LIST = [
  { id: 'duomo', name: 'Duomo', x: 126, z: 2, ang: 0, make: duomo, ex: [[0, 0, 170, 95]] },
  { id: 'galleria', name: 'Galleria Vittorio Emanuele II', x: -4, z: -187, ang: 87, make: galleria, ex: [[0, 0, 196, 16], [0, 0, 16, 105]] },
  { id: 'castello', name: 'Castello Sforzesco', x: -810, z: -681, ang: 47, make: castello, ex: [[0, 0, 214, 214]] },
  { id: 'arco', name: 'Arco della Pace', x: -1372, z: -1277, ang: 137, make: arcoPace, ex: [[0, 0, 30, 20]] },
  { id: 'scala', name: 'Teatro alla Scala', x: -75, z: -371, ang: 43, make: scala, ex: [[0, 0, 110, 80]] },
  { id: 'velasca', name: 'Torre Velasca', x: 54, z: 480, ang: -46, make: velasca, ex: [[0, 0, 50, 34]] },
  { id: 'sanlorenzo', name: 'San Lorenzo Maggiore', x: -750, z: 680, ang: 95, make: sanLorenzo, ex: [[0, 0, 60, 60]] },
  { id: 'colonne', name: 'Colonne di San Lorenzo', x: -695, z: 678, ang: 95, make: colonne, ex: [[0, 0, 54, 4]] },
  { id: 'santambrogio', name: "Sant'Ambrogio", x: -1116, z: 205, ang: 149, make: santAmbrogio, ex: [[2, 0, 140, 50]] },
  { id: 'pirelli', name: 'Grattacielo Pirelli', x: 872, z: -2288, ang: -55, make: pirelli, ex: [[0, 0, 74, 24]] },
  { id: 'unicredit', name: 'Torre Unicredit (Porta Nuova)', x: 5, z: -2158, ang: 49, make: unicredit, ex: [[-20, -10, 90, 50]] },
  { id: 'bosco', name: 'Bosco Verticale', x: 42, z: -2390, ang: 171, make: bosco, ex: [[0, 0, 36, 24], [-46, -28, 30, 24]] },
  { id: 'allianz', name: 'Torre Allianz (CityLife)', x: -2548, z: -1489, ang: 137, make: allianz, ex: [[0, 0, 76, 28]] },
  { id: 'generali', name: 'Torre Generali (CityLife)', x: -2717, z: -1518, ang: 15, make: generali, ex: [[0, 0, 50, 50]] },
  { id: 'pwc', name: 'Torre PwC (CityLife)', x: -2600, z: -1626, ang: 25, make: pwc, ex: [[0, 0, 56, 34]] },
  { id: 'centrale', name: 'Stazione Centrale', x: 1089, z: -2352, ang: 35, make: centrale, ex: [[0, -50, 230, 140]] },
  { id: 'sansiro', name: 'Stadio di San Siro', x: -5163, z: -1546, ang: 112, make: sanSiro, ex: [[0, 0, 290, 230]] },
  { id: 'arena', name: 'Arena Civica', x: -850, z: -1297, ang: 51, make: arena, ex: [[0, 0, 240, 124]] },
  { id: 'portaticinese', name: 'Porta Ticinese', x: -757, z: 1278, ang: 5, make: portaTicinese, ex: [[0, 0, 24, 12]] },
  { id: 'darsena', name: 'Darsena', x: -1043, z: 1216, ang: 0, make: darsena, ex: [] },
];

function cross(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
// da coordinate locali di un monumento a coordinate della mappa
function toWorld(L, lx, lz) { const c = Math.cos(L.ang * D), s = Math.sin(L.ang * D); return [L.x + lx * c - lz * s, L.z + lx * s + lz * c]; }

export class Landmarks {
  constructor(scene, world, graph) { this.scene = scene; this.world = world; this.graph = graph; this.list = LANDMARKS; }
  // tratti di strada e vialetti (della rete principale) vicini a un monumento
  pathsNear(L, R) {
    const g = this.graph, out = [];
    if (!g || !g.nE) return out;
    for (let e = 0; e < g.nE; e++) {
      if (!(g.main[e] & 3)) continue;
      const p = g.edgePoints(e);
      if (Math.abs(p[0] - L.x) > R + 300 || Math.abs(p[1] - L.z) > R + 300) continue;
      for (let i = 0; i + 3 < p.length; i += 2) out.push([p[i], p[i + 1], p[i + 2], p[i + 3]]);
    }
    return out;
  }
  // registra le zone da liberare (prima di costruire i chunk) e crea i modelli
  init() {
    const ex = [];
    for (const L of LANDMARKS) for (const [cx, cz, w, d] of L.ex) { const [x, z] = toWorld(L, cx, cz); ex.push({ x, z, c: Math.cos(L.ang * D), s: Math.sin(L.ang * D), hw: w / 2, hd: d / 2 }); }
    this.world.excludeZones = ex;
    for (const L of LANDMARKS) {
      const k = new Kit();
      const info = L.make(k);
      const g = k.build();
      g.position.set(L.x, 0, L.z); g.rotation.y = -L.ang * D;
      g.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; } });
      g.updateMatrixWorld(true);
      this.scene.add(g);
      L.group = g;
      // collisioni: i rettangoli diventano segmenti fissi; le impronte servono per non far comparire niente dentro
      // dove una strada o un vialetto della mappa attraversa un muro si lascia un varco di 8 m (porte, passaggi),
      // così nessun percorso resta chiuso
      const R = Math.max(...info.rects.map(([cx, cz, w, d]) => Math.hypot(cx, cz) + Math.hypot(w, d) / 2));
      const paths = this.pathsNear(L, R);
      const segs = [], polys = [];
      for (const [cx, cz, w, d] of info.rects) {
        const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => toWorld(L, cx + a, cz + b));
        for (let i = 0; i < 4; i++) {
          const p = pts[i], q = pts[(i + 1) % 4], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const cuts = [];
          for (const s of paths) { const t = cross(p[0], p[1], q[0], q[1], s[0], s[1], s[2], s[3]); if (t !== null) cuts.push(t); }
          cuts.sort((a, b) => a - b);
          let t0 = 0; const gap = 4 / len;
          for (const t of cuts) { if (t - gap > t0) segs.push([p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0, p[0] + (q[0] - p[0]) * (t - gap), p[1] + (q[1] - p[1]) * (t - gap)]); t0 = Math.max(t0, t + gap); }
          if (t0 < 1) segs.push([p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0, q[0], q[1]]);
        }
        polys.push(pts.flat());
      }
      this.world.addStatic(segs, polys);
    }
  }
}
// Milano ha i suoi monumenti; le capitali UE i loro (capitalmarks.js); le altre città per ora nessuno
export const LANDMARKS = CITY === 'milano' ? LIST : capitalLandmarks(CITY, project);
