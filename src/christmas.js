// Natale in città: luminarie colorate sopra le vie, mercatini di casette di legno nelle vie pedonali
// con l'albero addobbato all'inizio. Accese di sera, le lucine brillano a intermittenza.
// Si attiva da solo dal 1° dicembre al 6 gennaio (o sempre / mai, dalle opzioni).
import * as THREE from 'three';
import { F_CAR, F_FOOT } from './graph.js';
import { glowTexture, pointsAlong } from './citylights.js';

const BULB_COLORS = [0xff3b3b, 0xffd23b, 0x3bff6a, 0x3b9bff, 0xffffff, 0xff7be0];
export function christmasActive(mode) {
  if (mode === 'on') return true; if (mode === 'off') return false;
  const d = new Date(), m = d.getMonth(), day = d.getDate();
  return m === 11 || (m === 0 && day <= 6);
}

// geometrie unite con colore per vertice (come i monumenti)
function merged(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, color] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals(); c.setHex(color);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const at = (g, x, y, z, ry = 0) => { if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };

// casetta del mercatino: legno, tetto innevato, bancone con la merce, festone di luci sulla gronda (le luci sono a parte)
function hutGeometry() {
  const roof = new THREE.Shape(); roof.moveTo(-1.55, 0); roof.lineTo(1.55, 0); roof.lineTo(0, 1.0); roof.lineTo(-1.55, 0);
  const rg = new THREE.ExtrudeGeometry(roof, { depth: 2.4, bevelEnabled: false }); rg.translate(0, 2.2, -1.2);
  const snow = new THREE.ExtrudeGeometry(roof, { depth: 2.5, bevelEnabled: false }); snow.scale(1.0, 0.35, 1); snow.translate(0, 2.88, -1.25);
  return merged([
    [at(new THREE.BoxGeometry(2.8, 2.2, 2.2), 0, 1.1, 0), 0x8a5a32],
    [at(new THREE.BoxGeometry(2.4, 1.0, 0.06), 0, 1.6, -1.11), 0x2a1a10], // apertura
    [at(new THREE.BoxGeometry(2.6, 0.12, 0.6), 0, 1.0, -1.3), 0x6a4024], // bancone
    [at(new THREE.BoxGeometry(0.5, 0.25, 0.35), -0.8, 1.18, -1.3), 0xc83a2a], [at(new THREE.BoxGeometry(0.5, 0.3, 0.35), 0.0, 1.2, -1.3), 0xe8c060], [at(new THREE.BoxGeometry(0.5, 0.2, 0.35), 0.8, 1.16, -1.3), 0x3a7a3a],
    [rg, 0x7a2a22], [snow, 0xf4f6fa],
    [at(new THREE.BoxGeometry(1.6, 0.35, 0.05), 0, 2.45, -1.26), 0x2a5a2a], // insegna
  ]);
}
// albero di Natale a piani con la stella
function treeGeometry(h = 12) {
  const parts = [[at(new THREE.CylinderGeometry(0.4, 0.5, h * 0.12, 8), 0, h * 0.06, 0), 0x5a3a22]];
  for (let i = 0; i < 4; i++) { const r = h * (0.36 - i * 0.07), y = h * (0.12 + i * 0.19); parts.push([at(new THREE.ConeGeometry(r, h * 0.32, 10), 0, y + h * 0.16, 0), i % 2 ? 0x1f6a34 : 0x24763a]); }
  parts.push([at(new THREE.OctahedronGeometry(h * 0.06, 0), 0, h * 0.98, 0), 0xffd23b]);
  return merged(parts);
}
// luci dell'albero: spirale di lampadine
function treeBulbs(x, z, h, out) {
  for (let i = 0; i < 70; i++) { const t = i / 70, a = t * Math.PI * 13, r = h * 0.36 * (1 - t) + 0.3, y = h * 0.14 + t * h * 0.8; out.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); }
}

export class Christmas {
  constructor(scene) { this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.night = 0; this.t = 0; this.on = false; }
  init(graph, world, active) {
    this.group.clear(); this.on = active; this.group.visible = active;
    if (!active) return;
    const E = graph.edges, bulbs = [];
    // 1) luminarie: archi di lucine sopra le vie del centro (entro 1 km), una ogni 36 m
    const lum = pointsAlong(graph, 36, (e) => (graph.main[e] & 1) || ((graph.main[e] & 2) && !(E[e * 5 + 2] & F_CAR)));
    for (let i = 0; i < lum.length; i += 3) {
      const x = lum[i], z = lum[i + 1], a = lum[i + 2];
      if (x * x + z * z > 1000 * 1000) continue;
      const nx = -Math.sin(a), nz = Math.cos(a); // di traverso alla strada
      for (let k = 0; k <= 10; k++) { const u = k / 10 - 0.5, sag = 0.9 * (1 - 4 * u * u); bulbs.push(x + nx * u * 12, 6.4 - sag, z + nz * u * 12); }
    }
    // 2) mercatini: nelle vie pedonali lunghe più vicine al centro, casette sui due lati
    const cand = [];
    for (let e = 0; e < graph.nE; e++) {
      if (!(graph.main[e] & 2) || (E[e * 5 + 2] & F_CAR) || !(E[e * 5 + 2] & F_FOOT) || graph.len[e] < 45) continue;
      const p = graph.edgePoints(e), mx = (p[0] + p[p.length - 2]) / 2, mz = (p[1] + p[p.length - 1]) / 2;
      cand.push({ e, d: Math.hypot(mx, mz), mx, mz });
    }
    cand.sort((a, b) => a.d - b.d);
    const chosen = [];
    for (const c of cand) { if (chosen.length >= 10) break; if (chosen.every((o) => Math.hypot(o.mx - c.mx, o.mz - c.mz) > 220)) chosen.push(c); }
    const hutGeo = hutGeometry(), trGeo = treeGeometry(12), huts = [], trees = [];
    for (const c of chosen) {
      const p = graph.edgePoints(c.e); let placed = 0, first = true;
      for (let i = 0; i + 3 < p.length && placed < 14; i += 2) {
        const x0 = p[i], z0 = p[i + 1], dx = p[i + 2] - x0, dz = p[i + 3] - z0, len = Math.hypot(dx, dz);
        if (len < 4) continue;
        const a = Math.atan2(dz, dx), nx = -dz / len, nz = dx / len;
        if (first) { trees.push([x0 + dx / len * 2, z0 + dz / len * 2]); first = false; }
        for (let s = 6; s < len - 2 && placed < 14; s += 3.4) for (const side of [-1, 1]) {
          const hx = x0 + (dx / len) * s + nx * side * 3.6, hz = z0 + (dz / len) * s + nz * side * 3.6;
          huts.push([hx, hz, -a + (side > 0 ? 0 : Math.PI)]); placed += 0.5;
          // festone sulla gronda
          for (let k = 0; k < 6; k++) { const u = (k / 5 - 0.5) * 2.8; bulbs.push(hx + (dx / len) * u, 2.25, hz + (dz / len) * u); }
        }
      }
    }
    const mat = (this.hutMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 }));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    if (huts.length) {
      const im = new THREE.InstancedMesh(hutGeo, mat, huts.length);
      huts.forEach(([x, z, r], i) => { q.setFromAxisAngle(up, r); im.setMatrixAt(i, m.compose(v.set(x, 0, z), q, one)); });
      im.castShadow = true; this.group.add(im);
    }
    if (trees.length) {
      const im = new THREE.InstancedMesh(trGeo, mat, trees.length);
      trees.forEach(([x, z], i) => { im.setMatrixAt(i, m.compose(v.set(x, 0, z), q.identity(), one)); treeBulbs(x, z, 12, bulbs); });
      im.castShadow = true; this.group.add(im);
    }
    // 3) tutte le lucine in un solo Points: colori a caso, brillano a turno
    const n = bulbs.length / 3;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3));
    this.base = new Float32Array(n * 3); this.col = new Float32Array(n * 3); const c = new THREE.Color();
    for (let i = 0; i < n; i++) { c.setHex(BULB_COLORS[(i * 7 + ((i / 13) | 0)) % BULB_COLORS.length]); this.base.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.bulbMat = new THREE.PointsMaterial({ map: glowTexture(0), size: 0.9, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.points = new THREE.Points(geo, this.bulbMat); this.points.frustumCulled = false; this.group.add(this.points);
    this.markets = chosen.map((c) => ({ x: c.mx, z: c.mz }));
    this.phase = 0; this.twinkle(0);
  }
  twinkle(phase) {
    const n = this.base.length / 3, k = 0.35 + 0.65 * this.night;
    for (let i = 0; i < n; i++) { const on = ((i + phase) % 3) !== 0 ? 1 : 0.25; const f = k * on; this.col[i * 3] = this.base[i * 3] * f; this.col[i * 3 + 1] = this.base[i * 3 + 1] * f; this.col[i * 3 + 2] = this.base[i * 3 + 2] * f; }
    this.points.geometry.attributes.color.needsUpdate = true;
  }
  // di sera le casette e l'albero si scaldano un po' (lucine e lanterne)
  setNight(n) { this.night = n; if (this.bulbMat) this.bulbMat.size = 0.6 + 0.9 * n; if (this.hutMat) this.hutMat.emissive.setRGB(0.22 * n, 0.13 * n, 0.05 * n); }
  update(dt) {
    if (!this.on || !this.points) return;
    this.t -= dt; if (this.t > 0) return;
    this.t = 0.6; this.phase = (this.phase + 1) % 3; this.twinkle(this.phase);
  }
}
