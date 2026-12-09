// Cinque mezzi "classici" stilizzati, ispirati a veicoli reali famosi (proporzioni prese dalle misure vere).
// Low-poly a facce piatte: poche forme ma i dettagli che li fanno riconoscere (fari tondi, parabrezza diviso, ruota di scorta…).
// Il davanti è verso -Z, come gli altri modelli.
import * as THREE from 'three';
import { makePerson, makeMoto } from './assets.js';

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const DARK = mat(0x1b1c1f), GLASS = mat(0x9fc4dd, { emissive: 0x0f1a24 }), CHROME = mat(0xd8dde3, { emissive: 0x202428 });
const LIGHT = mat(0xfff4c9, { emissive: 0xfff0b0 }), WHITE = mat(0xf4f1e8), TAN = mat(0xc9b48a), WOOD = mat(0x9a7448);

function add(g, geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; }
const B = (g, w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
// sfera schiacciata: le forme tonde (cofani, cupole) con pochi triangoli
function blob(g, sx, sy, sz, m, x, y, z, seg = 10, cap = Math.PI) { const o = add(g, new THREE.SphereGeometry(1, seg, Math.max(5, seg >> 1), 0, Math.PI * 2, 0, cap), m, x, y, z); o.scale.set(sx, sy, sz); return o; }
// faro tondo rivolto in avanti (o indietro con dir = 1)
function roundLight(g, r, m, x, y, z, dir = -1) { const geo = new THREE.CylinderGeometry(r, r, 0.06, 10); geo.rotateX(Math.PI / 2); add(g, geo, m, x, y, z + dir * 0.02); }
function wheel(g, r, w, x, z, list) {
  const geo = new THREE.CylinderGeometry(r, r, w, 12); geo.rotateZ(Math.PI / 2);
  const o = add(g, geo, DARK, x, r, z);
  const hub = new THREE.CylinderGeometry(r * 0.45, r * 0.45, w + 0.02, 8); hub.rotateZ(Math.PI / 2);
  o.add(new THREE.Mesh(hub, CHROME));
  list.push(o); return o;
}
function finish(g, tail, wheels, roof) {
  g.userData.wheels = wheels; g.userData.tail = tail; g.userData.roof = roof;
  return g;
}

// ---- Cinquecento classico (city car italiana anni '50-'70): 2,97 × 1,32 × 1,32 m, tutta curve ----
export function makeCinquino(color) {
  const g = new THREE.Group(), body = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  const L = 2.97, W = 1.32, wheels = [];
  B(g, W, 0.42, L * 0.62, body, 0, 0.42, 0.02); // fiancata
  blob(g, W / 2, 0.4, 0.78, body, 0, 0.45, -L * 0.22); // cofano tondo davanti
  blob(g, W / 2, 0.42, 0.76, body, 0, 0.47, L * 0.22); // coda tonda col motore
  blob(g, W * 0.45, 0.52, 0.8, GLASS, 0, 0.7, 0.1, 12); // abitacolo a cupola (vetri)
  blob(g, W * 0.465, 0.54, 0.83, body, 0, 0.7, 0.1, 12, 0.62); // tetto: la calotta sopra i vetri
  B(g, 0.44, 0.04, 0.7, TAN, 0, 1.23, 0.12); // tetto in tela apribile
  for (const s of [-1, 1]) {
    roundLight(g, 0.09, CHROME, s * 0.44, 0.66, -L / 2 + 0.17); roundLight(g, 0.07, LIGHT, s * 0.44, 0.66, -L / 2 + 0.15); // fari tondi
    B(g, 0.1, 0.12, 0.05, tail, s * 0.5, 0.62, L / 2 - 0.12);
    wheel(g, 0.26, 0.17, s * (W / 2 - 0.04), -0.92, wheels); wheel(g, 0.26, 0.17, s * (W / 2 - 0.04), 0.92, wheels);
  }
  B(g, 0.5, 0.05, 0.04, CHROME, 0, 0.72, -L / 2 + 0.08); // i "baffi" cromati sul muso
  B(g, 0.12, 0.12, 0.04, CHROME, 0, 0.78, -L / 2 + 0.07);
  B(g, W * 0.95, 0.07, 0.07, CHROME, 0, 0.3, -L / 2 + 0.04); B(g, W * 0.95, 0.07, 0.07, CHROME, 0, 0.3, L / 2 - 0.04); // paraurti
  for (let i = 0; i < 4; i++) B(g, 0.46, 0.025, 0.05, DARK, 0, 0.6 + i * 0.045, 1.3 - i * 0.04); // griglia del motore sul cofano dietro
  return finish(g, tail, wheels, 1.36);
}

// ---- Motocarro a tre ruote (l'"ape" da lavoro): 2,5 × 1,26 × 1,55 m, una ruota davanti e cassone di legno ----
export function makeMotocarro(color) {
  const g = new THREE.Group(), body = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  const wheels = [];
  B(g, 1.16, 1.0, 0.95, body, 0, 0.82, -0.72); // cabina
  blob(g, 0.58, 0.38, 0.32, body, 0, 0.55, -1.12); // musetto tondo sotto il parabrezza
  B(g, 1.0, 0.52, 0.04, GLASS, 0, 1.06, -1.2); // parabrezza
  for (const s of [-1, 1]) B(g, 0.03, 0.42, 0.55, GLASS, s * 0.59, 1.06, -0.75); // finestrini
  B(g, 1.2, 0.08, 1.0, WHITE, 0, 1.36, -0.72); // tetto
  roundLight(g, 0.1, CHROME, 0, 0.62, -1.43); roundLight(g, 0.08, LIGHT, 0, 0.62, -1.45); // faro unico al centro
  B(g, 0.06, 0.32, 0.2, body, 0, 0.3, -1.05); // forcella sopra la ruota davanti
  wheel(g, 0.24, 0.16, 0, -1.05, wheels);
  B(g, 1.26, 0.1, 1.35, DARK, 0, 0.5, 0.55); // telaio del cassone
  B(g, 1.26, 0.05, 1.35, WOOD, 0, 0.58, 0.55); // pianale
  for (const s of [-1, 1]) B(g, 0.05, 0.32, 1.35, WOOD, s * 0.61, 0.76, 0.55); // sponde
  B(g, 1.26, 0.32, 0.05, WOOD, 0, 0.76, 1.2);
  B(g, 0.5, 0.28, 0.4, mat(0x6e8b3d), -0.2, 0.75, 0.6); B(g, 0.4, 0.24, 0.35, mat(0xd96c2c), 0.3, 0.73, 0.45); // cassette di frutta
  for (const s of [-1, 1]) { B(g, 0.1, 0.1, 0.04, tail, s * 0.55, 0.52, 1.24); wheel(g, 0.24, 0.16, s * 0.56, 0.75, wheels); }
  return finish(g, tail, wheels, 1.4);
}

// ---- Pulmino anni '60 bicolore (il "bulli"): 4,28 × 1,72 × 1,94 m, muso a V e parabrezza diviso ----
export function makePulmino(color) {
  const g = new THREE.Group(), body = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  const L = 4.28, W = 1.72, wheels = [];
  B(g, W, 0.78, L, body, 0, 0.66, 0); // metà bassa colorata
  B(g, W, 0.62, L - 0.1, WHITE, 0, 1.36, 0.05); // metà alta bianca
  blob(g, W / 2 - 0.02, 0.18, L / 2 - 0.05, WHITE, 0, 1.66, 0.05, 12); // tetto arrotondato
  for (const s of [-1, 1]) { // la "V" colorata sul muso
    const v = B(g, 0.95, 0.12, 0.04, body, s * 0.42, 1.02, -L / 2 - 0.01); v.rotation.z = s * 0.42;
  }
  for (const s of [-1, 1]) B(g, 0.74, 0.42, 0.04, GLASS, s * 0.41, 1.4, -L / 2 - 0.02); // parabrezza diviso in due
  B(g, 0.08, 0.44, 0.05, WHITE, 0, 1.4, -L / 2 - 0.03); // montante centrale
  roundLight(g, 0.22, CHROME, 0, 0.92, -L / 2 - 0.02); roundLight(g, 0.16, WHITE, 0, 0.92, -L / 2 - 0.04); // grande stemma tondo
  for (const s of [-1, 1]) {
    roundLight(g, 0.12, CHROME, s * 0.62, 0.78, -L / 2 - 0.02); roundLight(g, 0.09, LIGHT, s * 0.62, 0.78, -L / 2 - 0.04);
    for (let i = 0; i < 4; i++) B(g, 0.03, 0.36, 0.62, GLASS, s * (W / 2 + 0.005), 1.4, -1.25 + i * 0.78); // finestrini laterali
    B(g, 0.08, 0.18, 0.05, tail, s * 0.72, 0.95, L / 2 + 0.01);
    wheel(g, 0.33, 0.22, s * (W / 2 - 0.08), -L * 0.29, wheels); wheel(g, 0.33, 0.22, s * (W / 2 - 0.08), L * 0.27, wheels);
  }
  B(g, W + 0.04, 0.1, 0.1, WHITE, 0, 0.36, -L / 2 - 0.04); B(g, W + 0.04, 0.1, 0.1, WHITE, 0, 0.36, L / 2 + 0.04); // paraurti
  for (let i = 0; i < 5; i++) B(g, 0.55, 0.03, 0.03, DARK, 0, 0.85 + i * 0.07, L / 2 + 0.01); // feritoie del motore dietro
  B(g, 1.2, 0.07, 1.6, DARK, 0, 1.78, 0.3); // portapacchi
  B(g, 0.9, 0.22, 0.6, mat(0xe8c66a), 0, 1.92, 0.25); // tavola e valigie sul tetto
  return finish(g, tail, wheels, 2.0);
}

// ---- Fuoristrada classico britannico (il "90" squadrato): 3,9 × 1,79 × 1,97 m, ruota di scorta sul portellone ----
export function makeFuoristrada(color) {
  const g = new THREE.Group(), body = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  const L = 3.9, W = 1.79, wheels = [];
  B(g, W - 0.24, 0.7, L, body, 0, 0.92, 0); // scocca
  for (const s of [-1, 1]) B(g, 0.2, 0.18, L * 0.96, body, s * (W / 2 - 0.1), 1.08, 0); // parafanghi piatti sporgenti
  B(g, W - 0.12, 0.72, L * 0.55, body, 0, 1.6, 0.6); // cabina
  B(g, W - 0.06, 0.08, L * 0.57, WHITE, 0, 2.0, 0.6); // tetto bianco
  for (const s of [-1, 1]) {
    B(g, 0.03, 0.4, L * 0.45, GLASS, s * (W / 2 - 0.045), 1.62, 0.65); // finestrini
    B(g, 0.03, 0.12, 0.5, GLASS, s * (W / 2 - 0.04), 1.93, 0.6); // finestrelle "alpine" sul tetto
    roundLight(g, 0.12, DARK, s * 0.72, 1.06, -L / 2 - 0.02); roundLight(g, 0.09, LIGHT, s * 0.72, 1.06, -L / 2 - 0.04); // fari tondi sui parafanghi
    B(g, 0.08, 0.28, 0.05, tail, s * 0.78, 1.0, L / 2 + 0.01);
    wheel(g, 0.4, 0.3, s * (W / 2 - 0.12), -L * 0.3, wheels); wheel(g, 0.4, 0.3, s * (W / 2 - 0.12), L * 0.3, wheels);
  }
  B(g, W - 0.6, 0.06, 0.7, GLASS, 0, 1.6, -L * 0.22).rotation.x = -0.15; // parabrezza piatto e verticale
  B(g, W - 0.5, 0.62, 0.05, GLASS, 0, 1.6, -L * 0.22 + 0.33);
  B(g, 0.8, 0.32, 0.05, DARK, 0, 1.0, -L / 2 - 0.01); // calandra scura
  B(g, W + 0.06, 0.16, 0.16, DARK, 0, 0.55, -L / 2 - 0.06); // paraurti a trave
  B(g, W - 0.3, 0.6, 0.05, GLASS, 0, 1.68, L / 2 + 0.0).scale.set(0.5, 0.6, 1);
  const spare = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 12); spare.rotateX(Math.PI / 2);
  add(g, spare, DARK, 0, 1.15, L / 2 + 0.14); // ruota di scorta sul portellone
  const snork = add(g, new THREE.BoxGeometry(0.1, 0.9, 0.1), DARK, W / 2 - 0.02, 1.55, -L * 0.2); snork.castShadow = false; // snorkel
  B(g, 1.3, 0.06, 1.6, DARK, 0, 2.08, 0.55); // portapacchi
  return finish(g, tail, wheels, 2.1);
}

// ---- Scooter italiano vintage (la "vespa"): scudo davanti, pedana e coda a goccia ----
export function makeScooterVintage(color) {
  const g = new THREE.Group(), body = mat(color), wheels = [];
  const tail = mat(0xff3030, { emissive: 0x801010 });
  B(g, 0.52, 0.72, 0.06, body, 0, 0.68, -0.52).rotation.x = 0.15; // scudo
  blob(g, 0.13, 0.12, 0.25, body, 0, 0.36, -0.66); // parafango tondo sulla ruota
  B(g, 0.38, 0.05, 0.55, DARK, 0, 0.27, -0.2); // pedana
  blob(g, 0.3, 0.3, 0.46, body, 0, 0.5, 0.4); // coda a goccia (le "guance")
  B(g, 0.26, 0.08, 0.6, DARK, 0, 0.82, 0.28); // sella
  B(g, 0.06, 0.55, 0.06, body, 0, 0.82, -0.6).rotation.x = 0.25; // piantone
  B(g, 0.6, 0.06, 0.08, body, 0, 1.1, -0.66); // manubrio
  roundLight(g, 0.09, CHROME, 0, 1.12, -0.72); roundLight(g, 0.07, LIGHT, 0, 1.12, -0.74); // faro sul manubrio
  B(g, 0.1, 0.06, 0.04, tail, 0, 0.62, 0.86);
  const sp = new THREE.CylinderGeometry(0.17, 0.17, 0.09, 10); sp.rotateZ(Math.PI / 2);
  add(g, sp, DARK, 0, 0.58, 0.86).rotation.x = 0; // ruota di scorta dietro
  wheel(g, 0.2, 0.1, 0, -0.66, wheels); wheel(g, 0.2, 0.1, 0, 0.5, wheels);
  const rider = makePerson(color, true); rider.position.set(0, 0.32, 0.25); rider.rotation.x = -0.05; g.add(rider);
  g.userData.rider = rider;
  return finish(g, tail, wheels, 1.6);
}

// sagoma laterale estrusa: punti [z, y] del profilo visto di fianco (davanti = z negativo), larga 'width'
function side(g, pts, width, m, x = 0) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width / 2); geo.rotateY(Math.PI / 2);
  return add(g, geo, m, x, 0, 0);
}
// gomma con fascia bianca (anni '50)
function whitewall(g, r, w, x, z, list) { const o = wheel(g, r, w, x, z, list); const ww = new THREE.CylinderGeometry(r * 0.72, r * 0.72, w + 0.01, 12); ww.rotateZ(Math.PI / 2); o.add(new THREE.Mesh(ww, WHITE)); return o; }

// ---- Taxi giallo newyorkese (la grande berlina americana): 5,4 × 2,0 × 1,47 m, insegna sul tetto e fascia a scacchi ----
export function makeTaxiNY(color) {
  const g = new THREE.Group(), body = mat(0xf2c21b), tail = mat(0xff3030, { emissive: 0x801010 });
  const L = 5.2, W = 1.95, wheels = [];
  side(g, [[-2.6, 0.3], [-2.6, 0.7], [-1.25, 0.8], [1.45, 0.82], [2.6, 0.78], [2.6, 0.3]], W, body); // tre volumi: cofano, abitacolo, baule
  side(g, [[-0.95, 0.8], [-0.35, 1.3], [0.85, 1.3], [1.45, 0.82]], W - 0.24, GLASS); // vetri
  B(g, W - 0.2, 0.05, 1.25, body, 0, 1.31, 0.25); // tetto
  B(g, 0.75, 0.26, 0.28, mat(0xffffff, { emissive: 0x777777 }), 0, 1.47, 0.2); // insegna TAXI
  B(g, 0.77, 0.06, 0.3, mat(color), 0, 1.62, 0.2);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) B(g, 0.02, 0.07, 0.22, i % 2 ? WHITE : DARK, s * (W / 2 + 0.005), 0.66, -1.5 + i * 0.22); // fascia a scacchi
    B(g, 0.32, 0.12, 0.05, LIGHT, s * 0.62, 0.62, -L / 2 - 0.01);
    B(g, 0.22, 0.2, 0.05, tail, s * 0.74, 0.62, L / 2 + 0.01);
    wheel(g, 0.34, 0.24, s * (W / 2 - 0.1), -1.55, wheels); wheel(g, 0.34, 0.24, s * (W / 2 - 0.1), 1.45, wheels);
  }
  B(g, 0.8, 0.16, 0.05, CHROME, 0, 0.62, -L / 2 - 0.01); // calandra
  B(g, W + 0.04, 0.14, 0.12, DARK, 0, 0.38, -L / 2 - 0.04); B(g, W + 0.04, 0.14, 0.12, DARK, 0, 0.38, L / 2 + 0.04); // paraurti neri
  B(g, 0.5, 0.12, 0.04, DARK, 0, 1.0, L / 2 + 0.02); // targa
  return finish(g, tail, wheels, 1.65);
}

// ---- Utilitaria inglese anni '60 (la "mini"): 3,05 × 1,41 × 1,35 m, ruote agli angoli, tetto bianco e strisce sul cofano ----
export function makeMiniInglese(color) {
  const g = new THREE.Group(), body = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  const L = 3.05, W = 1.41, wheels = [];
  side(g, [[-1.52, 0.25], [-1.52, 0.72], [-1.3, 0.82], [1.45, 0.84], [1.52, 0.78], [1.52, 0.25]], W, body); // scatola con muso appena tondo
  side(g, [[-0.72, 0.82], [-0.5, 1.24], [0.95, 1.24], [1.1, 0.84]], W - 0.14, GLASS); // vetri dritti
  B(g, W - 0.08, 0.07, 1.62, WHITE, 0, 1.27, 0.22); // tetto bianco
  for (const s of [-1, 1]) {
    B(g, 0.12, 0.02, 1.05, WHITE, s * 0.16, 0.84, -0.9); // strisce bianche sul cofano
    roundLight(g, 0.11, CHROME, s * 0.5, 0.68, -L / 2 - 0.01); roundLight(g, 0.085, LIGHT, s * 0.5, 0.68, -L / 2 - 0.03); // fari tondi grandi
    B(g, 0.08, 0.16, 0.04, tail, s * 0.62, 0.62, L / 2 + 0.01);
    for (const z of [-1.05, 1.05]) { wheel(g, 0.23, 0.18, s * (W / 2 - 0.02), z, wheels); B(g, 0.08, 0.12, 0.6, DARK, s * (W / 2 + 0.03), 0.48, z); } // ruote agli angoli e passaruota
  }
  B(g, 0.62, 0.24, 0.04, CHROME, 0, 0.56, -L / 2 - 0.01); // calandra a baffo
  for (let i = 0; i < 4; i++) B(g, 0.58, 0.02, 0.05, DARK, 0, 0.47 + i * 0.06, -L / 2 - 0.02);
  B(g, W + 0.04, 0.06, 0.08, CHROME, 0, 0.32, -L / 2 - 0.03); B(g, W + 0.04, 0.06, 0.08, CHROME, 0, 0.32, L / 2 + 0.03);
  return finish(g, tail, wheels, 1.3);
}

// ---- Cabriolet americana anni '50 (le pinne!): 5,7 × 2,05 × 1,38 m, cromature, gomme a fascia bianca, senza tetto ----
export function makeCabrio50(color) {
  const g = new THREE.Group(), body = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  const L = 5.6, W = 2.0, wheels = [];
  side(g, [[-2.8, 0.3], [-2.8, 0.7], [-1.3, 0.8], [1.6, 0.78], [2.8, 0.8], [2.8, 0.3]], W, body); // fiancata lunga e bassa
  for (const s of [-1, 1]) side(g, [[1.0, 0.78], [2.7, 1.28], [2.82, 1.22], [2.82, 0.78]], 0.12, body, s * (W / 2 - 0.08)); // pinne posteriori
  B(g, W - 0.25, 0.05, 2.0, mat(0x2a1a1a), 0, 0.8, 0.35); // abitacolo aperto
  B(g, W - 0.35, 0.3, 0.35, mat(0xf2ede4), 0, 0.95, 0.1); B(g, W - 0.35, 0.3, 0.35, mat(0xf2ede4), 0, 0.95, 1.05); // schienali bianchi
  B(g, W - 0.3, 0.38, 0.05, GLASS, 0, 1.0, -0.75).rotation.x = -0.35; // parabrezza avvolgente
  B(g, 0.38, 0.06, 0.06, DARK, -0.45, 0.98, -0.35); // volante
  for (const s of [-1, 1]) {
    B(g, 0.03, 0.05, L * 0.8, CHROME, s * (W / 2 + 0.005), 0.66, 0); // filetto cromato sulla fiancata
    roundLight(g, 0.1, CHROME, s * 0.72, 0.66, -L / 2 - 0.01); roundLight(g, 0.075, LIGHT, s * 0.72, 0.66, -L / 2 - 0.03);
    roundLight(g, 0.06, tail, s * (W / 2 - 0.08), 1.08, L / 2 + 0.03, 1); roundLight(g, 0.06, tail, s * (W / 2 - 0.08), 0.98, L / 2 + 0.03, 1); // fanali "a razzo" nelle pinne
    whitewall(g, 0.34, 0.25, s * (W / 2 - 0.1), -1.65, wheels); whitewall(g, 0.34, 0.25, s * (W / 2 - 0.1), 1.65, wheels);
  }
  B(g, W + 0.1, 0.16, 0.16, CHROME, 0, 0.4, -L / 2 - 0.05); B(g, W + 0.1, 0.16, 0.16, CHROME, 0, 0.4, L / 2 + 0.05); // paraurti cromati enormi
  B(g, 1.1, 0.16, 0.04, CHROME, 0, 0.6, -L / 2 - 0.01); // calandra
  return finish(g, tail, wheels, 1.2);
}

// ---- Supercar a cuneo anni '80: 4,14 × 1,89 × 1,03 m, tutta spigoli, fari a scomparsa e alettone ----
export function makeCuneo(color) {
  const g = new THREE.Group(), body = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  const L = 4.2, W = 1.95, wheels = [];
  side(g, [[-2.1, 0.3], [-2.1, 0.45], [-0.7, 0.72], [0.6, 0.78], [2.1, 0.82], [2.1, 0.3]], W, body); // cuneo
  side(g, [[-0.8, 0.72], [0.05, 1.05], [0.85, 1.05], [1.75, 0.8]], W - 0.4, GLASS); // abitacolo a goccia spigolosa
  side(g, [[0.02, 1.04], [0.1, 1.07], [0.8, 1.07], [0.9, 1.04]], W - 0.45, body); // tetto
  for (const s of [-1, 1]) {
    B(g, 0.4, 0.1, 0.24, body, s * 0.6, 0.66, -1.35).rotation.x = -0.2; // fari a scomparsa (alzati)
    B(g, 0.34, 0.05, 0.02, LIGHT, s * 0.6, 0.67, -1.48);
    B(g, 0.03, 0.22, 0.7, DARK, s * (W / 2 + 0.005), 0.66, 0.25); // prese d'aria laterali
    B(g, 0.22, 0.16, 0.45, body, s * (W / 2 - 0.12), 0.9, 1.0); // "scatole" delle prese d'aria dietro
    B(g, 0.05, 0.3, 0.08, DARK, s * 0.7, 0.95, 1.95); // supporti alettone
    B(g, 0.7, 0.1, 0.04, tail, s * 0.5, 0.65, L / 2 + 0.01); // fanali larghi
    wheel(g, 0.34, 0.3, s * (W / 2 - 0.12), -1.3, wheels); wheel(g, 0.36, 0.36, s * (W / 2 - 0.12), 1.3, wheels);
  }
  B(g, W - 0.05, 0.05, 0.42, body, 0, 1.12, 1.95); // alettone
  B(g, W * 0.8, 0.06, 0.04, DARK, 0, 0.4, -L / 2 - 0.01); // presa d'aria bassa
  for (let i = 0; i < 4; i++) B(g, 0.9, 0.02, 0.05, DARK, 0, 0.84, 1.3 + i * 0.16); // lamelle sul cofano motore
  return finish(g, tail, wheels, 1.1);
}

// ---- Moto con sidecar (la classica da campagna): circa 2,5 × 1,6 m, carrozzino a destra con passeggero ----
export function makeSidecar(color) {
  const g = makeMoto(color), wheels = g.userData.wheels;
  const tub = mat(color), tail = mat(0xff3030, { emissive: 0x801010 });
  blob(g, 0.34, 0.27, 0.8, tub, 0.82, 0.58, -0.05); // carrozzino a siluro
  B(g, 0.5, 0.06, 0.5, DARK, 0.82, 0.8, 0.15); // apertura
  B(g, 0.42, 0.22, 0.04, GLASS, 0.82, 0.95, -0.35).rotation.x = -0.4; // parabrezza piccolo
  B(g, 0.62, 0.05, 0.05, DARK, 0.42, 0.45, -0.35); B(g, 0.62, 0.05, 0.05, DARK, 0.42, 0.45, 0.35); // attacchi al telaio
  wheel(g, 0.28, 0.13, 1.02, 0.2, wheels); // terza ruota
  B(g, 0.1, 0.06, 0.04, tail, 0.95, 0.65, 0.76);
  const pass = makePerson(0x9a8a6a, true, true); pass.position.set(0.82, 0.28, 0.15); g.add(pass); // passeggero
  B(g, 0.32, 0.12, 0.34, mat(0x5a4632), 0.82, 0.84, 0.62); // bagaglio
  return finish(g, tail, wheels, 1.6);
}

export const CLASSIC_BUILDERS = { cinquino: makeCinquino, motocarro: makeMotocarro, pulmino: makePulmino, fuoristrada: makeFuoristrada, vespa: makeScooterVintage, taxiny: makeTaxiNY, mini: makeMiniInglese, cabrio50: makeCabrio50, cuneo: makeCuneo, sidecar: makeSidecar };
export { mat, add, B, blob, side, roundLight, wheel, whitewall, finish, DARK, GLASS, CHROME, LIGHT, WHITE, TAN, WOOD };
