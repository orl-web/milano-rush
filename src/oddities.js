// Mezzi stravaganti ma costruiti davvero (proporzioni dalle misure reali, nomi generici):
// l'auto più stretta, la solare a goccia, l'auto più bassa, il divano a motore, la valigia cavalcabile,
// il furgone dei traslochi, il camion col rimorchio, la limousine, l'auto più piccola, l'auto-uovo con la porta davanti,
// la ruota gigante col pilota dentro. Il davanti è verso -Z.
import * as THREE from 'three';
import { mat, add, B, blob, side, roundLight, wheel, finish, DARK, GLASS, CHROME, LIGHT, WHITE, TAN, WOOD } from './classics.js';
import { makePerson } from './assets.js';

const tailMat = () => mat(0xff3030, { emissive: 0x801010 });
const PLASTIC = mat(0x2a2b2e);
const seated = (g, color, x, y, z, ry = 0) => { const p = makePerson(color, true, true); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; };

// l'auto più stretta: un metro di larghezza, due posti uno dietro l'altro, scatto da supercar
function makeStretta(color) {
  const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
  side(g, [[-1.28, 0.3], [-1.28, 0.75], [-1.05, 0.95], [1.2, 0.95], [1.28, 0.8], [1.28, 0.3]], 0.99, body);
  side(g, [[-0.95, 0.95], [-0.55, 1.5], [0.95, 1.52], [1.18, 0.95]], 0.93, GLASS);
  B(g, 0.97, 0.06, 1.45, body, 0, 1.53, 0.2);
  for (const k of [-1, 1]) {
    B(g, 0.02, 0.5, 0.06, body, k * 0.47, 1.25, 0.2); // montante tra le due porte
    wheel(g, 0.3, 0.17, k * 0.45, -0.85, wheels); wheel(g, 0.3, 0.17, k * 0.45, 0.85, wheels);
    B(g, 0.22, 0.08, 0.04, LIGHT, k * 0.3, 0.72, -1.29); B(g, 0.2, 0.08, 0.04, tail, k * 0.32, 0.8, 1.29);
  }
  B(g, 0.6, 0.08, 0.05, PLASTIC, 0, 0.5, -1.3);
  seated(g, 0x2a4a7a, 0, 0.05, -0.15); seated(g, 0xc8a040, 0, 0.08, 0.6);
  return finish(g, tail, wheels, 1.6);
}

// la solare a tre ruote a forma di goccia: ruote davanti su carenature a sbalzo, una ruota dietro nascosta
function makeGoccia(color) {
  const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
  blob(g, 0.72, 0.62, 2.2, body, 0, 0.82, 0.05, 16); // scocca a goccia
  blob(g, 0.6, 0.42, 1.1, GLASS, 0, 1.15, -0.3, 14);
  const tailCone = new THREE.ConeGeometry(0.5, 1.4, 12); tailCone.rotateX(Math.PI / 2); add(g, tailCone, body, 0, 0.78, 2.4);
  B(g, 1.1, 0.04, 0.06, tail, 0, 0.82, 2.25);
  for (const k of [-1, 1]) {
    blob(g, 0.2, 0.36, 0.62, body, k * 1.0, 0.42, -1.25, 12); // carenatura della ruota davanti
    const arm = B(g, 0.6, 0.08, 0.3, body, k * 0.62, 0.55, -1.25); arm.rotation.z = k * -0.15;
    wheel(g, 0.33, 0.16, k * 1.0, -1.25, wheels);
    B(g, 0.2, 0.05, 0.04, LIGHT, k * 0.38, 0.8, -2.12);
  }
  wheel(g, 0.33, 0.16, 0, 1.55, wheels); blob(g, 0.14, 0.34, 0.55, body, 0, 0.4, 1.55, 10);
  for (let i = 0; i < 5; i++) B(g, 1.0, 0.01, 0.25, mat(0x1a2a4a), 0, 1.44 - i * 0.005, 0.5 + i * 0.28).rotation.x = -0.18; // celle solari
  return finish(g, tail, wheels, 1.45);
}

// l'auto più bassa del mondo: 48 cm, si guida sdraiati sotto una bolla
function makeBassa(color) {
  const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
  side(g, [[-1.3, 0.12], [-1.3, 0.24], [-0.9, 0.34], [1.15, 0.36], [1.3, 0.3], [1.3, 0.12]], 1.4, body);
  blob(g, 0.36, 0.14, 0.55, GLASS, 0, 0.36, 0.25, 12, Math.PI / 2);
  for (const k of [-1, 1]) {
    wheel(g, 0.13, 0.16, k * 0.62, -0.95, wheels); wheel(g, 0.13, 0.16, k * 0.62, 0.95, wheels);
    B(g, 0.24, 0.05, 0.04, LIGHT, k * 0.4, 0.26, -1.31); B(g, 0.22, 0.05, 0.04, tail, k * 0.45, 0.28, 1.31);
  }
  for (let i = 0; i < 3; i++) B(g, 1.2, 0.012, 0.05, mat(0xffffff), 0, 0.345 + i * 0.002, -0.6 + i * 0.5); // strisce
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat(0xe0b48f)); head.position.set(0, 0.4, 0.15); g.add(head);
  return finish(g, tail, wheels, 0.5);
}

// il divano a motore: un sofà con volante, lampada e tavolino
function makeDivano(color) {
  const g = new THREE.Group(), fab = mat(color), tail = tailMat(), wheels = [];
  B(g, 1.6, 0.18, 2.2, DARK, 0, 0.35, 0); // telaio
  B(g, 1.5, 0.3, 1.0, fab, 0, 0.58, 0.55); // seduta
  for (const dx of [-0.37, 0.37]) B(g, 0.72, 0.14, 0.9, mat(new THREE.Color(color).multiplyScalar(1.15)), dx, 0.79, 0.55); // cuscini
  B(g, 1.5, 0.75, 0.25, fab, 0, 0.82, 1.12); for (const dx of [-0.37, 0.37]) blob(g, 0.34, 0.28, 0.1, fab, dx, 1.05, 0.98); // schienale
  for (const k of [-1, 1]) { B(g, 0.2, 0.45, 1.05, fab, k * 0.75, 0.72, 0.6); blob(g, 0.1, 0.1, 0.52, fab, k * 0.75, 0.95, 0.6); } // braccioli
  for (const k of [-1, 1]) for (const z of [0.12, 1.2]) B(g, 0.08, 0.12, 0.08, WOOD, k * 0.7, 0.38, z); // piedini
  B(g, 1.0, 0.06, 0.6, WOOD, 0, 0.62, -0.55); // tavolino col giornale e la tazza
  B(g, 0.3, 0.02, 0.22, WHITE, -0.2, 0.66, -0.55); add(g, new THREE.CylinderGeometry(0.05, 0.045, 0.1, 8), mat(0xd04040), 0.25, 0.7, -0.5);
  const col = B(g, 0.05, 0.5, 0.05, DARK, 0, 0.85, -0.05); col.rotation.x = 0.5; // piantone e volante
  const sw = new THREE.TorusGeometry(0.17, 0.025, 4, 12); add(g, sw, DARK, 0, 1.08, 0.08).rotation.x = -1.0;
  B(g, 0.03, 1.2, 0.03, CHROME, 0.62, 1.15, 1.2); // la lampada da salotto
  add(g, new THREE.CylinderGeometry(0.12, 0.22, 0.25, 10, 1, true), mat(0xf2e2b0, { emissive: 0x6a5a20, side: THREE.DoubleSide }), 0.62, 1.8, 1.2);
  for (const k of [-1, 1]) { wheel(g, 0.24, 0.14, k * 0.68, -0.85, wheels); wheel(g, 0.24, 0.14, k * 0.68, 0.85, wheels); }
  B(g, 0.3, 0.1, 0.04, LIGHT, 0, 0.42, -1.12); for (const k of [-1, 1]) B(g, 0.12, 0.08, 0.04, tail, k * 0.6, 0.42, 1.12);
  seated(g, 0x7a4a9a, 0, 0.45, 0.45);
  return finish(g, tail, wheels, 1.4);
}

// la valigia cavalcabile: ci si siede sopra e si va all'imbarco
function makeValigia(color) {
  const g = new THREE.Group(), shell = mat(color), tail = tailMat(), wheels = [];
  B(g, 0.38, 0.32, 0.6, shell, 0, 0.3, 0); // il trolley sdraiato
  for (let i = 0; i < 4; i++) B(g, 0.385, 0.3, 0.02, mat(new THREE.Color(color).multiplyScalar(0.8)), 0, 0.3, -0.24 + i * 0.16); // nervature
  B(g, 0.39, 0.02, 0.61, CHROME, 0, 0.3, 0); // cerniera
  B(g, 0.3, 0.05, 0.36, mat(0x2a2a2a), 0, 0.48, 0.08); // sellino
  for (const k of [-1, 1]) B(g, 0.03, 0.55, 0.03, CHROME, k * 0.12, 0.62, -0.32); B(g, 0.3, 0.04, 0.04, PLASTIC, 0, 0.9, -0.32); // manico come manubrio
  for (const k of [-1, 1]) { wheel(g, 0.08, 0.05, k * 0.15, -0.24, wheels); wheel(g, 0.08, 0.05, k * 0.15, 0.24, wheels); }
  B(g, 0.12, 0.06, 0.02, LIGHT, 0, 0.36, -0.31); B(g, 0.12, 0.04, 0.02, tail, 0, 0.4, 0.31);
  B(g, 0.12, 0.08, 0.005, mat(0xf2c21b), 0.19, 0.36, 0.1); // etichetta del bagaglio
  const p = seated(g, 0x3a6a9a, 0, -0.18, 0.12); p.scale.setScalar(0.95);
  return finish(g, tail, wheels, 1.2);
}

// furgone dei traslochi: cabina e cassone alto
function makeFurgone(color) {
  const g = new THREE.Group(), body = mat(color), box = mat(0xf2f0ea), tail = tailMat(), wheels = [];
  side(g, [[-3.0, 0.4], [-3.0, 1.15], [-2.75, 1.3], [-2.2, 2.2], [-1.6, 2.3], [-1.6, 0.4]], 2.0, body); // cabina
  side(g, [[-2.92, 1.3], [-2.25, 2.12], [-1.7, 2.2], [-1.7, 1.3]], 2.02, GLASS);
  B(g, 2.12, 2.5, 4.4, box, 0, 1.75, 0.8); B(g, 2.14, 0.3, 4.4, body, 0, 0.7, 0.8); // cassone con la fascia colorata
  for (const k of [-1, 1]) { B(g, 0.02, 0.5, 2.6, body, k * 1.065, 2.0, 0.8); B(g, 0.02, 0.18, 2.0, WHITE, k * 1.07, 2.0, 0.8); } // scritta
  B(g, 2.0, 2.3, 0.04, mat(0xdcdad2), 0, 1.75, 3.01); B(g, 0.03, 2.3, 0.05, DARK, 0, 1.75, 3.03); // porte dietro
  for (const k of [-1, 1]) {
    wheel(g, 0.4, 0.3, k * 0.88, -2.2, wheels); wheel(g, 0.4, 0.3, k * 0.88, 1.9, wheels);
    B(g, 0.32, 0.18, 0.05, LIGHT, k * 0.72, 0.95, -3.01); B(g, 0.12, 0.4, 0.05, tail, k * 0.95, 0.85, 3.02);
    B(g, 0.06, 0.3, 0.22, DARK, k * 1.07, 1.75, -2.25); // specchietti
  }
  B(g, 1.1, 0.3, 0.05, DARK, 0, 0.82, -3.02); B(g, 2.1, 0.18, 0.15, PLASTIC, 0, 0.45, -3.05);
  return finish(g, tail, wheels, 3.05);
}

// camion col semirimorchio (rimorchio rigido: niente snodo)
function makeCamion(color) {
  const g = new THREE.Group(), body = mat(color), trl = mat(0xe8e6e0), tail = tailMat(), wheels = [];
  const Z0 = -6.2; // muso
  B(g, 2.48, 2.4, 2.2, body, 0, 1.9, Z0 + 1.15); B(g, 2.5, 0.5, 1.4, body, 0, 3.3, Z0 + 1.35); // cabina e spoiler
  B(g, 2.2, 1.1, 0.05, GLASS, 0, 2.5, Z0 + 0.02); B(g, 1.6, 0.6, 0.05, DARK, 0, 1.4, Z0 + 0.02);
  for (let i = 0; i < 6; i++) B(g, 1.5, 0.04, 0.06, CHROME, 0, 1.15 + i * 0.1, Z0 - 0.01);
  for (const k of [-1, 1]) {
    B(g, 0.05, 1.0, 1.0, GLASS, k * 1.245, 2.55, Z0 + 0.9);
    B(g, 0.08, 0.5, 0.25, DARK, k * 1.35, 2.6, Z0 + 0.1); // specchi
    roundLight(g, 0.14, LIGHT, k * 0.95, 0.9, Z0 - 0.02);
    B(g, 0.5, 0.5, 1.2, mat(0x9a9a9a), k * 1.05, 0.85, Z0 + 2.6); // serbatoi
    add(g, new THREE.CylinderGeometry(0.1, 0.1, 1.6, 8), CHROME, k * 1.1, 3.0, Z0 + 2.35); // scarichi
    wheel(g, 0.52, 0.35, k * 1.0, Z0 + 1.0, wheels);
    for (const z of [Z0 + 3.4, Z0 + 4.7]) wheel(g, 0.52, 0.4, k * 0.98, z, wheels);
    for (const z of [3.6, 4.9, 6.2]) wheel(g, 0.52, 0.4, k * 0.98, z, wheels);
    B(g, 0.2, 0.25, 0.05, tail, k * 1.05, 0.9, 7.01);
  }
  B(g, 2.0, 0.3, 3.8, DARK, 0, 1.05, Z0 + 3.6); // telaio della motrice
  B(g, 2.55, 2.9, 9.4, trl, 0, 2.75, 2.3); // rimorchio
  B(g, 2.56, 0.25, 9.4, body, 0, 1.4, 2.3); for (const k of [-1, 1]) B(g, 0.02, 0.6, 4.0, body, k * 1.285, 3.0, 2.3); // fascia e marchio
  B(g, 2.3, 0.4, 0.1, PLASTIC, 0, 0.6, 7.0);
  return finish(g, tail, wheels, 4.2);
}

// limousine bianca allungata: sei finestrini e le bandierine
function makeLimousine(color) {
  const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
  side(g, [[-4.25, 0.32], [-4.25, 0.72], [-3.3, 0.84], [3.6, 0.86], [4.25, 0.8], [4.25, 0.32]], 1.95, body);
  side(g, [[-3.1, 0.84], [-2.5, 1.36], [2.9, 1.36], [3.5, 0.86]], 1.8, GLASS);
  B(g, 1.84, 0.07, 5.5, body, 0, 1.38, 0.2);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++) B(g, 0.02, 0.5, 0.08, body, k * 0.91, 1.1, -1.9 + i * 1.05); // montanti tra i finestrini
    B(g, 0.02, 0.04, 7.8, CHROME, k * 0.985, 0.62, 0);
    wheel(g, 0.34, 0.24, k * 0.86, -2.85, wheels); wheel(g, 0.34, 0.24, k * 0.86, 2.95, wheels);
    B(g, 0.4, 0.12, 0.05, LIGHT, k * 0.62, 0.7, -4.26); B(g, 0.35, 0.12, 0.05, tail, k * 0.65, 0.74, 4.26);
    B(g, 0.02, 0.3, 0.02, CHROME, k * 0.75, 0.95, -3.9); B(g, 0.02, 0.12, 0.2, mat(k < 0 ? 0x009246 : 0xce2b37), k * 0.75, 1.05, -3.8); // bandierine
  }
  B(g, 0.9, 0.3, 0.05, CHROME, 0, 0.62, -4.27); for (let i = 0; i < 4; i++) B(g, 0.9, 0.015, 0.06, DARK, 0, 0.52 + i * 0.07, -4.28);
  B(g, 2.0, 0.12, 0.12, CHROME, 0, 0.4, -4.3); B(g, 2.0, 0.12, 0.12, CHROME, 0, 0.4, 4.3);
  return finish(g, tail, wheels, 1.45);
}

// l'auto più piccola mai prodotta: una porta, un faro, tre ruote; la si sposta tirandola per una maniglia
function makeMicro(color) {
  const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
  side(g, [[-0.68, 0.18], [-0.68, 0.48], [-0.55, 0.6], [0.6, 0.62], [0.68, 0.5], [0.68, 0.18]], 0.99, body);
  side(g, [[-0.45, 0.6], [-0.3, 1.0], [0.45, 1.0], [0.58, 0.62]], 0.93, GLASS);
  B(g, 0.95, 0.05, 0.75, body, 0, 1.02, 0.07);
  roundLight(g, 0.09, CHROME, 0, 0.5, -0.69); roundLight(g, 0.07, LIGHT, 0, 0.5, -0.71); // un faro solo
  B(g, 0.02, 0.4, 0.55, mat(new THREE.Color(color).multiplyScalar(0.85)), 0.5, 0.55, 0.0); // l'unica porta
  B(g, 0.2, 0.05, 0.05, CHROME, 0, 0.7, 0.7); // la maniglia per trascinarla
  for (const k of [-1, 1]) { wheel(g, 0.17, 0.1, k * 0.42, -0.35, wheels); B(g, 0.08, 0.06, 0.03, tail, k * 0.32, 0.45, 0.69); }
  wheel(g, 0.17, 0.1, 0, 0.45, wheels);
  const p = seated(g, 0x2a2a2a, 0, -0.12, 0.05); p.scale.setScalar(0.82);
  return finish(g, tail, wheels, 1.05);
}

// l'auto a uovo: si entra dalla porta davanti, che si apre col volante attaccato
function makeUovo(color) {
  const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
  blob(g, 0.68, 0.55, 1.1, body, 0, 0.62, 0.05, 14);
  blob(g, 0.62, 0.42, 0.85, GLASS, 0, 0.92, -0.05, 14, Math.PI / 2);
  blob(g, 0.6, 0.1, 0.8, body, 0, 1.3, 0.05, 12, Math.PI / 2); // tetto
  B(g, 0.9, 0.55, 0.04, mat(new THREE.Color(color).multiplyScalar(0.9)), 0, 0.72, -1.05); // la porta davanti
  B(g, 0.4, 0.06, 0.05, CHROME, 0, 0.7, -1.08);
  for (const k of [-1, 1]) {
    roundLight(g, 0.08, CHROME, k * 0.55, 0.78, -0.88); roundLight(g, 0.06, LIGHT, k * 0.55, 0.78, -0.9);
    blob(g, 0.1, 0.06, 0.14, body, k * 0.55, 0.85, -0.85); // sopracciglia
    wheel(g, 0.24, 0.12, k * 0.6, -0.6, wheels); wheel(g, 0.24, 0.12, k * 0.26, 0.72, wheels); // dietro le ruote sono vicine
    B(g, 0.08, 0.1, 0.04, tail, k * 0.4, 0.6, 1.16);
  }
  B(g, 0.6, 0.18, 0.05, CHROME, 0, 0.75, 1.15); // griglia del motore
  B(g, 1.2, 0.06, 0.06, CHROME, 0, 0.3, -1.12);
  return finish(g, tail, wheels, 1.35);
}

// la ruota gigante: il pilota sta seduto dentro l'anello
function makeRuotone(color) {
  const g = new THREE.Group(), tail = tailMat(), wheels = [];
  const R = 1.5, hoop = new THREE.Group(); hoop.position.y = R;
  const t = new THREE.TorusGeometry(R, 0.09, 6, 28); t.rotateY(Math.PI / 2);
  hoop.add(new THREE.Mesh(t, mat(color)));
  const t2 = new THREE.TorusGeometry(R - 0.14, 0.04, 4, 28); t2.rotateY(Math.PI / 2);
  for (const x of [-0.2, 0.2]) { const m = new THREE.Mesh(t2, CHROME); m.position.x = x; hoop.add(m); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const s = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.05), DARK); s.position.set(0, Math.sin(a) * (R - 0.1), Math.cos(a) * (R - 0.1)); hoop.add(s); }
  hoop.children.forEach((m) => { m.castShadow = true; });
  g.add(hoop); wheels.push(hoop);
  B(g, 0.5, 0.12, 0.9, DARK, 0, 0.62, 0); // il telaio interno che resta giù
  B(g, 0.36, 0.5, 0.36, mat(0x555555), 0, 0.85, 0.25); // motore
  B(g, 0.6, 0.04, 0.04, CHROME, 0, 1.3, -0.45); // manubrio
  B(g, 0.12, 0.08, 0.04, LIGHT, 0, 1.0, -0.62); B(g, 0.1, 0.06, 0.04, tail, 0, 0.9, 0.55);
  seated(g, 0x9a3a2a, 0, 0.15, 0.05);
  return finish(g, tail, wheels, 3.1);
}

// la slitta di Babbo Natale: pattini al posto delle ruote, quattro renne (la prima col naso rosso che si illumina), il sacco dei regali
function makeSlitta(color) {
  const g = new THREE.Group(), red = mat(0xb81d24), gold = mat(0xd8a830), tail = tailMat(), wheels = [];
  side(g, [[-1.2, 0.55], [-1.35, 1.0], [-1.0, 1.05], [0.9, 0.95], [1.25, 1.55], [1.45, 1.6], [1.3, 0.55]], 1.3, red); // cassa a ricciolo
  B(g, 1.1, 0.08, 1.6, mat(0x3a1a12), 0, 1.0, 0.25); // sedile
  for (const k of [-1, 1]) {
    side(g, [[-1.7, 0.35], [-1.55, 0.12], [1.4, 0.08], [1.5, 0.12], [1.4, 0.16], [-1.5, 0.2], [-1.62, 0.38]], 0.07, gold, k * 0.6); // pattini
    for (const z of [-0.8, 0.0, 0.8]) B(g, 0.05, 0.45, 0.05, gold, k * 0.6, 0.35, z);
    B(g, 0.04, 0.06, 2.4, gold, k * 0.66, 1.02, 0.1); // filetto dorato
    B(g, 0.1, 0.08, 0.04, tail, k * 0.5, 0.75, 1.31);
  }
  blob(g, 0.48, 0.5, 0.45, mat(0x8a5a2a), 0, 1.45, 0.95, 10); // sacco dei regali
  for (const [x, z, c] of [[-0.25, 0.75, 0x2a8a3a], [0.3, 0.8, 0x2a5ab8], [0.05, 1.15, 0xe8c040]]) B(g, 0.3, 0.3, 0.3, mat(c), x, 1.95, z);
  // Babbo Natale
  const santa = makePerson(0xc8202a, true, true); santa.position.set(0, 0.5, 0.05); g.add(santa);
  blob(g, 0.2, 0.22, 0.1, mat(0xf4f4f4), 0, 1.6, -0.18, 8); // barba
  const hat = new THREE.ConeGeometry(0.18, 0.4, 8); add(g, hat, mat(0xc8202a), 0, 1.95, 0.02).rotation.x = 0.4;
  blob(g, 0.07, 0.07, 0.07, mat(0xffffff), 0, 2.1, 0.12, 6);
  // le renne, a coppie, legate con le redini
  const brown = mat(0x7a5232), light = mat(0xc8a07a), antler = mat(0x5a3a22);
  const reindeer = (x, z, rudolph) => {
    blob(g, 0.24, 0.26, 0.55, brown, x, 1.0, z, 8); // corpo
    for (const [dx, dz] of [[-0.12, -0.35], [0.12, -0.35], [-0.12, 0.35], [0.12, 0.35]]) B(g, 0.07, 0.75, 0.07, brown, x + dx, 0.4, z + dz);
    const neck = B(g, 0.14, 0.45, 0.14, brown, x, 1.35, z - 0.45); neck.rotation.x = 0.5;
    blob(g, 0.13, 0.13, 0.22, brown, x, 1.55, z - 0.65, 8); blob(g, 0.11, 0.08, 0.1, light, x, 1.0, z + 0.5, 6);
    for (const s of [-1, 1]) { const a = B(g, 0.03, 0.35, 0.03, antler, x + s * 0.09, 1.8, z - 0.62); a.rotation.z = s * 0.4; B(g, 0.15, 0.03, 0.03, antler, x + s * 0.17, 1.86, z - 0.62); }
    const nose = rudolph ? mat(0xff2020, { emissive: 0xff1010 }) : mat(0x222222);
    add(g, new THREE.SphereGeometry(0.06, 8, 6), nose, x, 1.52, z - 0.88);
    B(g, 0.3, 0.06, 0.1, red, x, 1.08, z - 0.15); // pettorale
    for (let i = 0; i < 3; i++) add(g, new THREE.SphereGeometry(0.035, 6, 4), gold, x + (i - 1) * 0.1, 1.15, z - 0.22); // campanelli
  };
  for (const [i, z] of [[0, -2.4], [1, -3.9]]) for (const s of [-1, 1]) reindeer(s * 0.38, z, i === 1 && s === 1);
  for (const s of [-1, 1]) { B(g, 0.03, 0.03, 3.4, mat(0x3a2a1a), s * 0.38, 1.05, -2.6); } // redini
  for (const c of g.children) c.position.z += 1.6; // centrata tra le renne davanti e la coda della slitta
  return finish(g, tail, wheels, 2.2);
}

export const ODD_BUILDERS = { slitta: makeSlitta, stretta: makeStretta, goccia: makeGoccia, bassa: makeBassa, divano: makeDivano, valigia: makeValigia, furgone: makeFurgone, camion: makeCamion, limousine: makeLimousine, micro: makeMicro, uovo: makeUovo, ruotone: makeRuotone };

// schede di gioco: classe (car/moto/onewheel) e statistiche
export const ODD_MODELS = {
  car: {
    stretta: { name: 'Auto più stretta del mondo', desc: 'Un metro di larghezza e due posti in fila: sguscia nel traffico e scatta come una supercar', price: 2600, level: 4, length: 2.57, width: 0.99, maxSpeed: 40, accel: 18, turn: 3.3, hp: 70, mass: 1400, grip: 7.6, mesh: { odd: 'stretta' } },
    goccia: { name: 'Solare a goccia', desc: 'Tre ruote, ricarica col sole e un’aerodinamica da aereo: velocissima e leggera', price: 3200, level: 5, length: 4.4, width: 2.2, maxSpeed: 44, accel: 14, turn: 2.5, hp: 70, mass: 800, mesh: { odd: 'goccia' } },
    bassa: { name: 'Auto più bassa del mondo', desc: 'Alta 48 centimetri: passa sotto le sbarre, ma ogni buca è un dramma', price: 1800, level: 3, length: 2.6, width: 1.4, maxSpeed: 33, accel: 15, turn: 3.2, grip: 9, hp: 55, mass: 500, rough: 1.4, mesh: { odd: 'bassa' } },
    divano: { name: 'Divano a motore', desc: 'Il sofà omologato per la strada, con lampada e tavolino: comodo, lento in curva', price: 900, level: 2, length: 2.25, width: 1.6, maxSpeed: 30, accel: 10, turn: 2.2, hp: 90, mass: 600, grip: 6.5, drift: 1.4, mesh: { odd: 'divano' } },
    micro: { name: 'Auto più piccola del mondo', desc: 'Una porta, un faro, tre ruote e niente retromarcia: si parcheggia ovunque', price: 300, level: 1, length: 1.37, width: 0.99, maxSpeed: 17, accel: 9, turn: 3.9, hp: 40, mass: 60, damageTaken: 1.3, mesh: { odd: 'micro' } },
    uovo: { name: 'Auto a uovo', desc: 'Si entra dalla porta davanti col volante attaccato: piccola, tonda e simpatica', price: 450, level: 1, length: 2.29, width: 1.37, maxSpeed: 24, accel: 9.5, turn: 3.3, hp: 55, mass: 360, mesh: { odd: 'uovo' } },
    furgone: { name: 'Furgone dei traslochi', desc: 'Alto, lungo e pesante: in curva si inclina, ma sposta tutto quello che tocca', price: 1100, level: 2, length: 6.1, width: 2.15, maxSpeed: 27, accel: 9, turn: 1.75, hp: 220, mass: 3500, damageTaken: 0.6, camDist: 11.5, camHeight: 4.8, mesh: { odd: 'furgone' } },
    camion: { name: 'Camion col rimorchio', desc: 'Diciotto ruote e tredici metri: lentissimo, ma niente lo ferma', price: 2200, level: 4, length: 13.2, width: 2.55, maxSpeed: 25, accel: 6, turn: 1.25, hp: 600, mass: 18000, damageTaken: 0.35, grip: 7, camDist: 19, camHeight: 7.5, mesh: { odd: 'camion' } },
    slitta: { name: 'Slitta di Natale', desc: 'Quattro renne, un sacco di regali e la renna col naso rosso davanti: scivola che è una meraviglia', price: 1225, level: 1, length: 6.2, width: 1.4, maxSpeed: 34, accel: 13, turn: 2.6, grip: 6.4, drift: 1.6, hp: 90, mass: 700, camDist: 10.5, camHeight: 4.2, mesh: { odd: 'slitta' } },
    limousine: { name: 'Limousine', desc: 'Otto metri e mezzo di lusso bianco: in rettilineo vola, agli incroci è un’impresa', price: 2400, level: 4, length: 8.5, width: 1.95, maxSpeed: 36, accel: 12, turn: 1.6, hp: 160, mass: 3200, camDist: 13, camHeight: 4.5, mesh: { odd: 'limousine' } },
  },
  moto: {
    ruotone: { name: 'Ruota gigante', desc: 'Il pilota siede dentro un anello di tre metri: rotola veloce, sterza malissimo', price: 1900, level: 4, length: 1.2, width: 0.6, maxSpeed: 33, accel: 12, turn: 1.9, grip: 6, hp: 70, mass: 300, mesh: { odd: 'ruotone' } },
  },
  onewheel: {
    valigia: { name: 'Valigia a motore', desc: 'Il trolley su cui ci si siede per correre all’imbarco: piccolo e agile', price: 700, level: 2, maxSpeed: 14, accel: 9, turn: 3.8, hp: 30, length: 0.65, width: 0.45, rough: 1.3, mesh: { odd: 'valigia' } },
  },
};
