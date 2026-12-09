// Modelli 3D procedurali low-poly (originali): auto, moto, persona, traffico, rottami, freccia.
import * as THREE from 'three';
// sui telefoni texture in formato normale (con sRGB + mipmap alcuni le mostrano nere)
const SAFE_TEX = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 0 || /[?&]touch/.test(location.search));
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLASSIC_BUILDERS } from './classics.js';
import { buildWorldCar } from './worldcars.js';
import { ODD_BUILDERS } from './oddities.js';

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; return m; };
const darkMat = lambert(0x1b1c1f), glassMat = lambert(0x9fc4dd, { emissive: 0x0f1a24 }), lightMat = lambert(0xfff4c9, { emissive: 0xfff0b0 }), tailMat = lambert(0xff3030, { emissive: 0x801010 });

function wheel(r, w) {
  const g = new THREE.CylinderGeometry(r, r, w, 10); g.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(g, darkMat); m.castShadow = true; return m;
}

// Il davanti dei modelli è verso -Z.
const CB = 0.3, CAR_H = 0.8; // altezza del fondo della carrozzeria e riduzione dell'altezza della carrozzeria
export function makeCar(color, opts = {}) {
  const g = new THREE.Group();
  const body = lambert(color);
  // proporzioni reali: un'auto è alta circa 1,5 m (più bassa di una persona), un furgone circa 2,3 m
  const L = opts.length || 4.4, W = opts.width || 1.9, H = (opts.height || 0.75) * CAR_H;
  const cabH = opts.van ? 1.0 : 0.5, R = CB + H + cabH + 0.06;
  g.add(box(W, H, L, body, 0, CB + H / 2, 0));
  const cabinL = L * (opts.van ? 0.8 : 0.48);
  g.add(box(W * 0.86, cabH, cabinL, glassMat, 0, CB + H + cabH / 2, opts.van ? 0.2 : 0.25));
  g.add(box(W * 0.88, 0.08, cabinL * 0.95, body, 0, CB + H + cabH + 0.02, opts.van ? 0.2 : 0.25));
  if (opts.stripe) g.add(box(0.35, 0.02, L * 1.001, lambert(opts.stripe), 0, CB + H + 0.01, 0));
  const ly = CB + H * 0.55;
  g.add(box(0.35, 0.14, 0.06, lightMat, -W * 0.32, ly, -L / 2));
  g.add(box(0.35, 0.14, 0.06, lightMat, W * 0.32, ly, -L / 2));
  g.add(box(0.35, 0.12, 0.06, tailMat, -W * 0.32, ly + 0.04, L / 2));
  g.add(box(0.35, 0.12, 0.06, tailMat, W * 0.32, ly + 0.04, L / 2));
  if (opts.taxi) g.add(box(0.5, 0.18, 0.25, lambert(0xffffff, { emissive: 0x666666 }), 0, R + 0.09, 0.25));
  g.userData.roof = R; g.userData.hood = CB + H;
  const wheels = [];
  for (const [x, z] of [[-W / 2, -L * 0.32], [W / 2, -L * 0.32], [-W / 2, L * 0.32], [W / 2, L * 0.32]]) {
    const wl = wheel(0.33, 0.26); wl.position.set(x, 0.33, z); g.add(wl); wheels.push(wl);
  }
  g.userData.wheels = wheels;
  return g;
}

export function makeBus(color) {
  const g = makeCar(color, { length: 11, width: 2.5, height: 2.0, van: true });
  return g;
}

export function makeMoto(color) {
  const g = new THREE.Group();
  const body = lambert(color);
  g.add(box(0.35, 0.35, 1.3, body, 0, 0.75, 0));
  g.add(box(0.45, 0.25, 0.5, body, 0, 0.95, -0.35));
  g.add(box(0.06, 0.5, 0.06, darkMat, 0, 1.0, -0.75));
  g.add(box(0.7, 0.05, 0.05, darkMat, 0, 1.25, -0.72));
  g.add(box(0.2, 0.14, 0.05, lightMat, 0, 1.0, -0.82));
  const wheels = [];
  for (const z of [-0.7, 0.7]) { const w = wheel(0.34, 0.14); w.position.set(0, 0.34, z); g.add(w); wheels.push(w); }
  const rider = makePerson(color, true);
  rider.position.set(0, 0.55, 0.15); rider.rotation.x = -0.35;
  g.add(rider);
  g.userData.wheels = wheels;
  return g;
}

export function makePerson(color, seated = false, noGun = false) {
  const g = new THREE.Group();
  const shirt = lambert(color), skin = lambert(0xe0b48f), pants = lambert(0x2b2f3a);
  const torso = box(0.46, 0.6, 0.26, shirt, 0, seated ? 0.75 : 1.2, 0); g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), skin); head.position.set(0, seated ? 1.2 : 1.66, 0); head.castShadow = true; g.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), shirt); helmet.position.copy(head.position); g.add(helmet);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0.12 * s, seated ? 0.45 : 0.9, 0);
    const lm = box(0.16, 0.85, 0.18, pants, 0, -0.42, 0); leg.add(lm);
    if (seated) leg.rotation.x = -1.2;
    g.add(leg); legs.push(leg);
    const arm = new THREE.Group(); arm.position.set(0.31 * s, seated ? 1.0 : 1.45, 0);
    arm.add(box(0.12, 0.6, 0.14, shirt, 0, -0.28, 0));
    if (seated) arm.rotation.x = -1.0;
    g.add(arm); arms.push(arm);
  }
  if (!seated && !noGun) {
    const gun = box(0.08, 0.1, 0.4, darkMat, 0, -0.55, -0.15); arms[1].add(gun);
  }
  g.userData.legs = legs; g.userData.arms = arms;
  return g;
}

export function makeWreck(kind, color) {
  const g = kind === 'moto' ? makeMoto(0x2a2a2a) : makeCar(0x2a2a2a);
  g.traverse((o) => { if (o.isMesh && o.material !== darkMat) { o.material = lambert(new THREE.Color(color).multiplyScalar(0.25)); } });
  g.rotation.z = kind === 'moto' ? Math.PI / 2 : 0.08;
  if (kind === 'moto') g.children.forEach((c) => { if (c.userData.legs) c.visible = false; });
  // fumo
  const smoke = new THREE.Mesh(new THREE.SphereGeometry(0.8, 6, 5), lambert(0x333333, { transparent: true, opacity: 0.45 }));
  smoke.position.y = 2.2; g.add(smoke); g.userData.smoke = smoke;
  return g;
}

export function makeArrow() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x38e07b, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 1.4), mat); shaft.position.z = 0.5;
  const headGeo = new THREE.ConeGeometry(0.8, 1.3, 4); headGeo.rotateX(-Math.PI / 2); headGeo.rotateZ(Math.PI / 4);
  const head = new THREE.Mesh(headGeo, mat); head.position.z = -0.8; head.scale.y = 0.45;
  g.rotation.order = 'YXZ';
  g.add(shaft, head);
  g.renderOrder = 999;
  g.userData.mat = mat;
  return g;
}

export function makeFinishBeacon() {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 400, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x38e07b, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 200; g.add(beam);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(8, 0.5, 6, 32), new THREE.MeshBasicMaterial({ color: 0x38e07b }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; g.add(ring);
  // arco a scacchi
  const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 4, j * 4, 4, 4); }
  const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(14, 1.6, 0.3), new THREE.MeshBasicMaterial({ map: tex }));
  banner.position.y = 6; g.add(banner);
  for (const s of [-1, 1]) g.add(box(0.4, 6.8, 0.4, lambert(0xdddddd), 7 * s, 3.4, 0));
  return g;
}

export function makeBullet() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), new THREE.MeshBasicMaterial({ color: 0xffe66d }));
  return m;
}

export function makeSpark() {
  return new THREE.Mesh(new THREE.SphereGeometry(0.25, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true }));
}

export const TRAFFIC_COLORS = [0xf0f0f0, 0x1f1f1f, 0x8a8f96, 0xb8bcc2, 0x2a4d7a, 0x7a1f1f, 0x2f5d3a, 0xc9b27a, 0x5a4a8a];
export function makeTrafficVehicle(seed) {
  const r = seed % 20;
  if (r === 0) return { mesh: makeBus(0xf2a900), radius: 2.6, length: 11, kind: 'bus' };
  if (r < 3) { const m = makeCar(0xf4f4f0, { taxi: true }); m.userData.hazards = addHazards(m, 4.4, 1.9, false); return { mesh: m, radius: 2.1, length: 4.4, kind: 'taxi' }; }
  if (r < 5) return { mesh: makeCar(TRAFFIC_COLORS[seed % TRAFFIC_COLORS.length], { van: true, length: 5, width: 2.0, height: 0.9 }), radius: 2.3, length: 5, kind: 'van' };
  return { mesh: makeCar(TRAFFIC_COLORS[seed % TRAFFIC_COLORS.length], { length: 3.9 + (seed % 5) * 0.15 }), radius: 2.0, length: 4.2, kind: 'car' };
}

// ---- nuovi modelli ----
export function makeOnewheel(color) {
  const g = new THREE.Group();
  const board = box(0.32, 0.06, 1.05, lambert(0x2b2b2b), 0, 0.3, 0); g.add(board);
  const grip = box(0.3, 0.02, 0.4, lambert(color), 0, 0.34, -0.3); g.add(grip);
  const grip2 = box(0.3, 0.02, 0.4, lambert(color), 0, 0.34, 0.3); g.add(grip2);
  const w = wheel(0.28, 0.26); w.position.set(0, 0.28, 0); g.add(w);
  const fender = box(0.34, 0.08, 0.5, lambert(color), 0, 0.58, 0); g.add(fender);
  const rider = makePerson(color, false, true);
  rider.position.y = 0.34; rider.rotation.y = Math.PI / 2.4;
  g.add(rider);
  g.userData.wheels = [w];
  g.userData.rider = rider;
  return g;
}

// lampeggianti (le 4 frecce): materiale condiviso, acceso/spento da blinkHazards()
const hazardOn = new THREE.MeshBasicMaterial({ color: 0xffa21a });
const hazardOff = lambert(0x6a4a10);
const hazardMeshes = new Set();
export function blinkHazards(t) {
  const on = Math.floor(t * 2.4) % 2 === 0;
  for (const m of hazardMeshes) m.material = on ? hazardOn : hazardOff;
  // lampeggianti delle volanti: rosso e blu alternati, veloci
  const ph = Math.floor(t * 7) % 2 === 0;
  sirenA.color.setHex(ph ? 0xff2a2a : 0x2a1010); sirenB.color.setHex(ph ? 0x10142a : 0x2a5cff);
  haloMat.color.setHex(ph ? 0xff3a3a : 0x3a5cff);
}
const sirenA = new THREE.MeshBasicMaterial({ color: 0xff2a2a }), sirenB = new THREE.MeshBasicMaterial({ color: 0x2a5cff });
const haloMat = new THREE.MeshBasicMaterial({ color: 0x6a7cff, transparent: true, opacity: 0.22, depthWrite: false });
// volante delle forze dell'ordine (modello originale, senza scritte né stemmi): blu scuro con fascia bianca e barra di lampeggianti
export function makePoliceCar() {
  const g = makeCar(0x16315e, { length: 4.6, width: 1.9 });
  const R = g.userData.roof, H = g.userData.hood;
  for (const s of [-1, 1]) g.add(box(0.02, 0.22, 4.6 * 0.96, lambert(0xf2f2f2), s * 0.96, H - 0.18, 0));
  g.add(box(1.5, 0.08, 0.4, darkMat, 0, R + 0.02, 0.25));
  const a = box(0.7, 0.24, 0.36, sirenA, -0.37, R + 0.17, 0.25), b = box(0.7, 0.24, 0.36, sirenB, 0.37, R + 0.17, 0.25);
  a.castShadow = b.castShadow = false; g.add(a, b);
  // luce che illumina la strada intorno (alone a terra, rosso/blu)
  const halo = new THREE.Mesh(new THREE.CircleGeometry(4, 16), haloMat);
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.16; g.add(halo); g.userData.halo = halo;
  return g;
}
export function forgetHazards(group) { group.traverse((o) => hazardMeshes.delete(o)); }
// 4 frecce su un veicolo qualsiasi (visible=false: spente finché non servono)
export function addHazards(g, L, W, visible = true) {
  const out = [];
  for (const [x, z] of [[-W / 2, -L / 2], [W / 2, -L / 2], [-W / 2, L / 2], [W / 2, L / 2]]) {
    const l = box(0.22, 0.14, 0.12, hazardOn, x * 0.92, 0.72, z * 1.005); l.castShadow = false; l.visible = visible; g.add(l); hazardMeshes.add(l); out.push(l);
  }
  return out;
}
export function makeDoubleParked(seed) {
  const van = seed % 3 !== 0;
  const colors = [0xf2f2f2, 0xf2c200, 0x1d5fa8, 0xd2482e, 0x2e8b57, 0x3a3a3a];
  const g = van ? makeCar(colors[seed % colors.length], { van: true, length: 5.4, width: 2.05, height: 1.0 }) : makeCar(TRAFFIC_COLORS[seed % TRAFFIC_COLORS.length], { length: 4.2 });
  const L = van ? 5.4 : 4.2, W = van ? 2.05 : 1.9;
  addHazards(g, L, W, true);
  if (van) { // portellone aperto e pacchi
    const door = box(W * 0.9, 1.3, 0.06, lambert(0xdddddd), 0, 1.6, L / 2 + 0.65); door.rotation.x = -1.2; g.add(door);
    for (let i = 0; i < 3; i++) g.add(box(0.5, 0.4, 0.5, lambert(0xb08a5a), (i - 1) * 0.6, 0.2, L / 2 + 0.9 + (i % 2) * 0.3));
  }
  return { mesh: g, length: L, width: W };
}

export function makeRider(seed) {
  const g = new THREE.Group();
  const frame = lambert(0x222222);
  const bagColors = [0x00b2a9, 0xff6b1a, 0xffcc00, 0xe2231a, 0x2bb673];
  for (const z of [-0.55, 0.55]) { const w = wheel(0.33, 0.06); w.position.set(0, 0.33, z); g.add(w); }
  g.add(box(0.06, 0.06, 1.0, frame, 0, 0.65, 0));
  g.add(box(0.06, 0.5, 0.06, frame, 0, 0.75, -0.5));
  g.add(box(0.5, 0.04, 0.04, frame, 0, 1.0, -0.5));
  const rider = makePerson(0x2f3640, true);
  rider.position.set(0, 0.25, 0.1); rider.rotation.x = -0.25; g.add(rider);
  const bag = box(0.5, 0.5, 0.45, lambert(bagColors[seed % bagColors.length]), 0, 1.45, 0.35); g.add(bag);
  g.userData.wheels = g.children.filter((c) => c.geometry && c.geometry.type === 'CylinderGeometry');
  return g;
}

// tram articolato: tre casse che seguono i binari
export function makeTramCar(front) {
  const g = new THREE.Group();
  const body = lambert(0xf28c00), white = lambert(0xf1efe6);
  g.add(box(2.35, 2.4, 9.2, body, 0, 1.8, 0));
  g.add(box(2.38, 0.9, 9.0, glassMat, 0, 2.3, 0));
  g.add(box(2.36, 0.25, 9.2, white, 0, 3.1, 0));
  g.add(box(2.36, 0.25, 9.2, white, 0, 0.75, 0));
  if (front) {
    g.add(box(2.0, 0.6, 0.06, lightMat, 0, 1.2, -4.62));
    const panto = box(0.1, 1.2, 1.2, darkMat, 0, 3.7, 1); panto.rotation.x = 0.6; g.add(panto);
  }
  return g;
}

const lampOff = lambert(0x222222);
export const LAMP = { red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }), yellow: new THREE.MeshBasicMaterial({ color: 0xffc21a }), green: new THREE.MeshBasicMaterial({ color: 0x2aff6a }), off: lampOff };
export function makeTrafficLight() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 6), darkMat); pole.position.y = 1.7; g.add(pole);
  g.add(box(0.36, 1.0, 0.3, darkMat, 0, 3.6, 0));
  const lamps = {};
  for (const [name, y] of [['red', 3.92], ['yellow', 3.6], ['green', 3.28]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), lampOff); l.position.set(0, y, -0.17); g.add(l); lamps[name] = l;
  }
  g.userData.lamps = lamps;
  return g;
}

// pedone (anche di corsa), colori casuali
export function makePedestrian(seed) {
  const shirts = [0x2f4858, 0x8e3b46, 0xd9a441, 0x3d5a80, 0x6a994e, 0x9a8c98, 0x222222, 0xe07a5f, 0xf2f2f2];
  const g = makePerson(shirts[seed % shirts.length], false, true);
  g.scale.setScalar(0.92 + (seed % 7) * 0.025);
  return g;
}

// ---- alleggerimento: un modello fatto di tanti pezzi diventa una sola mesh (colori per vertice) ----
// Così la scheda grafica disegna un veicolo del traffico con 1 chiamata invece di 10-15.
// Restano separati i pezzi animati: lampeggianti, luci delle volanti, gambe e braccia dei pedoni.
const bakedMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const tmpCol = new THREE.Color();
export function bake(g) {
  const keepSet = new Set([...(g.userData.legs || []), ...(g.userData.arms || [])]);
  const keep = (o) => keepSet.has(o) || hazardMeshes.has(o) || o.material === sirenA || o.material === sirenB || o.material === haloMat || (o.material && o.material.transparent);
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), m = new THREE.Matrix4();
  const geos = [], parts = [];
  g.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== g; p = p.parent) if (keep(p)) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
    tmpCol.copy(o.material.color || tmpCol.setHex(0x888888));
    if (o.material.emissive) tmpCol.add(o.material.emissive);
    const n = geo.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = tmpCol.r; c[i * 3 + 1] = tmpCol.g; c[i * 3 + 2] = tmpCol.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geos.push(geo); parts.push(o);
  });
  if (geos.length < 2) { geos.forEach((x) => x.dispose()); return g; }
  for (const o of parts) { o.parent.remove(o); o.geometry.dispose(); }
  const mesh = new THREE.Mesh(mergeGeometries(geos), bakedMat);
  geos.forEach((x) => x.dispose());
  mesh.castShadow = true; g.add(mesh);
  g.userData.wheels = []; g.userData.baked = mesh;
  return g;
}
// libera la memoria della scheda grafica quando un oggetto sparisce per sempre
export function disposeModel(g) { g.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); }

// selettore di veicolo: piattaforma luminosa con un ologramma che fa girare i mezzi
function iconTexture(txt, bg) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
  x.font = '72px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = SAFE_TEX ? THREE.NoColorSpace : THREE.SRGBColorSpace; return t;
}
let padTex = null;
export function padTextures() {
  if (!padTex) padTex = { car: iconTexture('🚗', 'rgba(20,40,60,.75)'), moto: iconTexture('🏍️', 'rgba(20,40,60,.75)'), onewheel: iconTexture('🛹', 'rgba(20,40,60,.75)'), wait: iconTexture('⏳', 'rgba(40,40,40,.6)') };
  return padTex;
}
export function makeVehiclePad() {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x29d3ff, transparent: true, opacity: 0.85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 6, 32), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.15; g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.0, 32), new THREE.MeshBasicMaterial({ color: 0x29d3ff, transparent: true, opacity: 0.22, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.16; g.add(disc);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.0, 5, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x29d3ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 2.5; g.add(beam);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: padTextures().car, depthWrite: false }));
  sprite.scale.set(2.2, 2.2, 1); sprite.position.y = 3.2; g.add(sprite);
  g.userData = { ring, ringMat, sprite, beam };
  return g;
}

// ---- cantieri ----
const RW = { red: new THREE.MeshLambertMaterial({ color: 0xd62828 }), white: new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), orange: new THREE.MeshLambertMaterial({ color: 0xff7b00 }), yellow: new THREE.MeshLambertMaterial({ color: 0xf6c90e }), dirt: new THREE.MeshLambertMaterial({ color: 0x8a6a46 }), grey: new THREE.MeshLambertMaterial({ color: 0x777777 }) };
const signTex = {};
function textSign(lines, bg, fg, w = 256, h = 128) {
  const key = lines.join('|') + bg;
  if (signTex[key]) return signTex[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => { x.font = `bold ${i === 0 ? 34 : 30}px system-ui`; x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 40); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = SAFE_TEX ? THREE.NoColorSpace : THREE.SRGBColorSpace; signTex[key] = t; return t;
}
// fila di barriere new jersey bianche e rosse larga 'width', con cartelli
export function makeRoadBlock(width, detourLeft) {
  const g = new THREE.Group();
  const n = Math.max(2, Math.round(width / 1.3));
  for (let i = 0; i < n; i++) {
    const b = box(1.2, 0.85, 0.5, i % 2 ? RW.white : RW.red, -width / 2 + (i + 0.5) * (width / n), 0.42, 0); g.add(b);
    const lamp = box(0.12, 0.12, 0.12, hazardOn, -width / 2 + (i + 0.5) * (width / n), 0.95, 0); lamp.castShadow = false; g.add(lamp); hazardMeshes.add(lamp);
  }
  const mk = (tex, x, y) => {
    const pole = box(0.08, 2.2, 0.08, darkMat, x, 1.1, 0.1); g.add(pole);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.85), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    s.position.set(x, y, 0.15); s.rotation.y = Math.PI; g.add(s);
  };
  mk(textSign(['LAVORI', 'IN CORSO'], '#f6c90e', '#111'), -width / 2 + 1, 2.0);
  mk(textSign(['DEVIAZIONE', detourLeft ? '◀◀◀' : '▶▶▶'], '#f6c90e', '#111'), width / 2 - 1, 2.0);
  return g;
}
export function makeCone() {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 8), RW.orange); c.position.y = 0.35; g.add(c);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 8), RW.white); s.position.y = 0.42; g.add(s);
  return g;
}
export function makeExcavator() {
  const g = new THREE.Group();
  g.add(box(2.4, 0.7, 3.4, darkMat, 0, 0.35, 0));
  g.add(box(2.2, 1.0, 2.4, RW.yellow, 0, 1.2, 0.2));
  g.add(box(1.1, 1.0, 1.1, glassMat, 0.45, 2.2, 0.4));
  const arm = box(0.35, 0.35, 3.6, RW.yellow, -0.5, 2.4, -1.8); arm.rotation.x = 0.45; g.add(arm);
  const bucket = box(0.9, 0.7, 0.7, RW.grey, -0.5, 1.0, -3.4); g.add(bucket);
  return g;
}
export function makeDirtPatch(len, width) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, len), RW.dirt); m.position.y = 0.06; m.receiveShadow = true; return m;
}
// segnaposto di partenza di una gara in modalità Esplora
export function makeStartMarker(num, discovered) {
  const g = new THREE.Group();
  const col = discovered ? 0xffd166 : 0x38e07b;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.4, 6, 40), new THREE.MeshBasicMaterial({ color: col })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 160, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 80; g.add(beam);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textSign([`GARA ${num}`], '#111', discovered ? '#ffd166' : '#38e07b', 256, 96), depthWrite: false }));
  sp.scale.set(6, 2.25, 1); sp.position.y = 6; g.add(sp);
  g.userData = { ring, sp };
  return g;
}

// ---- modelli dei mezzi del giocatore e dei concorrenti (vedi progression.MODELS) ----
export function makeVehicleMesh(mode, desc = {}, color) {
  if (mode === 'foot') return makePerson(color);
  if (desc.classic && CLASSIC_BUILDERS[desc.classic]) return CLASSIC_BUILDERS[desc.classic](color); // mezzi classici ispirati a veicoli reali
  if (desc.world) { const w = buildWorldCar(desc.world, color); if (w) return w; } // auto famose dei paesi europei
  if (desc.odd && ODD_BUILDERS[desc.odd]) return ODD_BUILDERS[desc.odd](color); // mezzi stravaganti
  const k = desc.kind || mode;
  if (k === 'car') {
    const g = makeCar(color, { length: desc.length, width: desc.width, height: desc.height, van: desc.van, stripe: desc.stripe || desc.sport ? 0xffffff : undefined });
    const L = desc.length || 4.4, W = desc.width || 1.9, H = (desc.height || 0.75) * CAR_H, R = g.userData.roof;
    if (desc.suv) { // assetto rialzato, barre sul tetto, paraurti
      g.children.forEach((c) => { if (!(g.userData.wheels || []).includes(c)) c.position.y += 0.25; });
      g.userData.wheels.forEach((w) => w.scale.set(1.25, 1.25, 1.25));
      for (const s of [-1, 1]) g.add(box(0.06, 0.06, L * 0.5, darkMat, s * W * 0.35, R + 0.32, 0.2));
      g.add(box(W * 0.95, 0.25, 0.2, darkMat, 0, 0.6, -L / 2 - 0.05));
    }
    if (desc.sport) { // alettone e prese d'aria
      g.add(box(W * 0.9, 0.06, 0.4, darkMat, 0, CB + H + 0.45, L / 2 - 0.25));
      for (const s of [-1, 1]) g.add(box(0.06, 0.4, 0.06, darkMat, s * W * 0.35, CB + H + 0.22, L / 2 - 0.25));
      g.add(box(W * 0.5, 0.05, 0.6, darkMat, 0, CB + H + 0.01, -L * 0.3));
    }
    if (desc.muscle) { // presa d'aria sul cofano, doppia striscia, scarichi
      g.add(box(W * 0.35, 0.16, 0.8, darkMat, 0, CB + H + 0.07, -L * 0.28));
      for (const s of [-1, 1]) g.add(box(0.18, 0.02, L * 1.002, lambert(0x111111), s * 0.2, CB + H + 0.015, 0));
      for (const s of [-1, 1]) { const ex = wheel(0.07, 0.3); ex.rotation.set(Math.PI / 2, 0, 0); ex.position.set(s * W * 0.3, 0.5, L / 2 + 0.05); g.add(ex); }
    }
    if (desc.rally) { // barra di fari sul tetto, paraspruzzi, numero di gara
      for (let i = 0; i < 4; i++) g.add(box(0.22, 0.16, 0.1, lightMat, (i - 1.5) * 0.3, R + 0.1, -0.25));
      g.add(box(1.3, 0.05, 0.12, darkMat, 0, R + 0.01, -0.25));
      for (const s of [-1, 1]) g.add(box(0.35, 0.3, 0.03, darkMat, s * W * 0.4, 0.35, L * 0.42));
      for (const s of [-1, 1]) g.add(box(0.02, 0.45, 0.7, lambert(0xffffff), s * (W / 2 + 0.01), CB + H / 2, 0));
      g.add(box(W * 0.2, 0.25, 0.25, darkMat, 0, R + 0.12, L * 0.45 - 0.2));
    }
    if (desc.micro) { g.children.forEach((c) => { if (c.material === glassMat) c.scale.y = 1.35; }); }
    if (desc.pickup) { // cabina avanti, cassone aperto dietro, assetto alto
      const roofY = g.userData.roof - 0.04;
      g.children.forEach((c) => { if (c.material === glassMat || Math.abs(c.position.y - roofY) < 0.02) { c.position.z -= L * 0.2; c.scale.z = 0.75; } });
      g.children.forEach((c) => { if (!(g.userData.wheels || []).includes(c)) c.position.y += 0.15; });
      g.userData.wheels.forEach((w) => w.scale.set(1.15, 1.15, 1.15));
      const bodyC = lambert(color);
      for (const s of [-1, 1]) g.add(box(0.1, 0.35, L * 0.42, bodyC, s * (W / 2 - 0.05), CB + H + 0.33, L * 0.27));
      g.add(box(W, 0.35, 0.1, bodyC, 0, CB + H + 0.33, L / 2 - 0.05));
      g.add(box(W * 0.9, 0.05, L * 0.4, darkMat, 0, CB + H + 0.17, L * 0.27));
      g.add(box(W * 0.5, 0.3, 0.6, lambert(0x8a6a44), 0.2, CB + H + 0.3, L * 0.3));
    }
    if (desc.gt) { // muso lungo e basso, coda tronca, fari sottili, tetto di vetro
      g.children.forEach((c) => { if (c.material === glassMat) { c.position.z += 0.35; c.scale.set(0.95, 0.85, 1.25); } });
      g.add(box(W * 0.96, 0.06, 0.08, lightMat, 0, CB + H * 0.7, -L / 2 - 0.02));
      g.add(box(W * 0.96, 0.06, 0.08, tailMat, 0, CB + H * 0.8, L / 2 + 0.02));
      g.add(box(W * 0.7, 0.04, L * 0.25, glassMat, 0, CB + H + 0.03, -L * 0.25));
      g.userData.wheels.forEach((w) => w.scale.set(1.0, 1.12, 1.12));
    }
    // luci dei freni per mezzo (materiale proprio, si accendono frenando)
    const tail = tailMat.clone();
    g.traverse((o) => { if (o.material === tailMat) o.material = tail; });
    g.userData.tail = tail;
    return g;
  }
  if (k === 'eskate') {
    const g = new THREE.Group();
    g.add(box(0.26, 0.04, 0.95, lambert(0x222222), 0, 0.14, 0));
    g.add(box(0.2, 0.05, 0.3, lambert(color), 0, 0.1, 0.1));
    const ws = [];
    for (const z of [-0.33, 0.33]) for (const x of [-0.12, 0.12]) { const w = wheel(0.05, 0.05); w.position.set(x, 0.05, z); g.add(w); ws.push(w); }
    const rider = makePerson(color, false, true); rider.position.y = 0.16; rider.rotation.y = Math.PI / 2.4; g.add(rider);
    g.userData.wheels = ws; g.userData.rider = rider;
    return g;
  }
  if (k === 'moto') {
    const g = makeMoto(color);
    if (desc.maxi) { // carenatura grande, parabrezza alto, bauletto
      g.add(box(0.62, 0.5, 1.4, lambert(color), 0, 0.8, 0));
      g.add(box(0.5, 0.45, 0.05, glassMat, 0, 1.45, -0.72));
      g.add(box(0.42, 0.32, 0.42, darkMat, 0, 1.25, 0.75));
    }
    if (desc.scooter) {
      g.add(box(0.5, 0.6, 0.08, lambert(color), 0, 0.85, -0.6)); // scudo anteriore
      g.add(box(0.45, 0.06, 0.6, darkMat, 0, 0.55, -0.15)); // pedana
      g.userData.wheels.forEach((w) => w.scale.set(0.8, 0.8, 0.8));
    }
    if (desc.sport) {
      g.add(box(0.5, 0.45, 0.9, lambert(color), 0, 0.95, -0.45)); // carena
      g.add(box(0.36, 0.2, 0.06, glassMat, 0, 1.25, -0.85));
    }
    if (desc.enduro) { // ruote alte e tassellate, parafango alto, tabella col numero
      g.children.forEach((c) => { if (!g.userData.wheels.includes(c)) c.position.y += 0.18; });
      g.userData.wheels.forEach((w) => { w.scale.set(1.25, 1.2, 1.2); w.position.y = 0.41; });
      g.add(box(0.2, 0.05, 0.5, lambert(0xffffff), 0, 1.0, -0.75));
      g.add(box(0.35, 0.3, 0.04, lambert(0xffffff), 0, 1.15, -0.86));
    }
    if (desc.motard) { // ruote da strada più larghe, fianchetti col numero
      g.userData.wheels.forEach((w) => { w.scale.set(1.6, 1.05, 1.05); w.position.y = 0.36; });
      for (const s of [-1, 1]) g.add(box(0.04, 0.3, 0.35, lambert(0xffd23a), s * 0.24, 1.05, 0.25));
    }
    if (desc.chopper) { // forcella lunga, sella bassa, manubrio alto
      const [fw] = g.userData.wheels; fw.position.z = -1.05;
      g.add(box(0.06, 0.06, 0.75, lambert(0xcccccc), 0, 0.75, -0.75));
      g.add(box(0.9, 0.05, 0.05, lambert(0xcccccc), 0, 1.45, -0.6));
      g.add(box(0.45, 0.3, 0.5, lambert(color), 0, 0.95, -0.1));
      g.add(box(0.4, 0.12, 0.5, darkMat, 0, 0.82, 0.4));
    }
    return g;
  }
  if (k === 'onewheel') return makeOnewheel(color);
  if (k === 'euc') { // monociclo elettrico: ruota grande con carena e pedane, chi guida sta in piedi
    const g = new THREE.Group();
    const w = wheel(0.36, 0.14); w.position.set(0, 0.36, 0); g.add(w);
    g.add(box(0.22, 0.6, 0.6, lambert(color), 0, 0.45, 0));
    for (const s of [-1, 1]) g.add(box(0.12, 0.03, 0.22, darkMat, s * 0.16, 0.16, 0));
    const rider = makePerson(color, false, true); rider.position.y = 0.18; g.add(rider);
    g.userData.wheels = [w]; g.userData.rider = rider;
    return g;
  }
  if (k === 'kickscooter') {
    const g = new THREE.Group();
    g.add(box(0.18, 0.06, 0.85, darkMat, 0, 0.15, 0));
    g.add(box(0.05, 1.0, 0.05, lambert(color), 0, 0.65, -0.4));
    g.add(box(0.5, 0.04, 0.04, darkMat, 0, 1.15, -0.4));
    const ws = [];
    for (const z of [-0.42, 0.42]) { const w = wheel(0.1, 0.05); w.position.set(0, 0.1, z); g.add(w); ws.push(w); }
    const rider = makePerson(color, false, true); rider.position.y = 0.18; g.add(rider);
    g.userData.wheels = ws; g.userData.rider = rider;
    return g;
  }
  if (k === 'bike') {
    const g = new THREE.Group();
    const frame = lambert(color);
    const ws = [];
    for (const z of [-0.55, 0.55]) { const w = wheel(0.34, 0.05); w.position.set(0, 0.34, z); g.add(w); ws.push(w); }
    g.add(box(0.05, 0.05, 0.95, frame, 0, 0.62, 0));
    g.add(box(0.05, 0.5, 0.05, frame, 0, 0.75, -0.5));
    g.add(box(0.05, 0.45, 0.05, frame, 0, 0.6, 0.2));
    g.add(box(0.5, 0.04, 0.04, darkMat, 0, 1.0, -0.5));
    if (desc.electric) g.add(box(0.12, 0.14, 0.4, darkMat, 0, 0.55, 0.0));
    if (desc.road) { // manubrio da corsa basso e ruote sottili
      ws.forEach((w) => w.scale.set(0.6, 1, 1));
      g.add(box(0.06, 0.18, 0.12, darkMat, -0.2, 0.92, -0.56)); g.add(box(0.06, 0.18, 0.12, darkMat, 0.2, 0.92, -0.56));
    }
    if (desc.cargo) { // cassone davanti tra manubrio e ruota anteriore
      ws[0].position.z = -1.05; ws[0].scale.set(0.7, 0.7, 0.7); ws[0].position.y = 0.24;
      g.add(box(0.75, 0.45, 0.7, lambert(0x8a6a44), 0, 0.55, -0.85));
      g.add(box(0.05, 0.05, 0.6, frame, 0, 0.3, -0.75));
    }
    const rider = makePerson(color, true); rider.position.set(0, 0.3, 0.1); rider.rotation.x = -0.2; g.add(rider);
    g.userData.wheels = ws;
    return g;
  }
  return makeCar(color);
}
