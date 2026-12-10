// Illuminazione notturna della città: lampioni sospesi sopra le strade (come i lampioni a fune di Milano),
// aloni attorno alle lampade, pozze di luce sull'asfalto e finestre accese nei palazzi.
// Pochi draw call: le lampade vicine alla telecamera stanno in un InstancedMesh e in un Points, aggiornati ogni mezzo secondo.
import * as THREE from 'three';
import { F_CAR, F_FOOT } from './graph.js';

const STEP = 34, CELL = 120, RADIUS = 420, CAP = 1800, H = 7.2;

// alone tondo morbido (per le lampade e per le pozze di luce)
export function glowTexture(inner = 0.0, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = size / 2, grd = g.createRadialGradient(r, r, r * inner, r, r, r);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// punti a passo fisso lungo gli archi del grafo che rispettano il filtro: [x, z, angolo della strada]
export function pointsAlong(graph, step, keep) {
  const out = [];
  for (let e = 0; e < graph.nE; e++) {
    if (!keep(e)) continue;
    const p = graph.edgePoints(e);
    let acc = step * 0.5;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const x0 = p[i], z0 = p[i + 1], dx = p[i + 2] - x0, dz = p[i + 3] - z0, len = Math.hypot(dx, dz);
      while (acc < len) { const t = acc / len; out.push(x0 + dx * t, z0 + dz * t, Math.atan2(dz, dx)); acc += step; }
      acc -= len;
    }
  }
  return out;
}

export class CityLights {
  constructor(scene) {
    this.scene = scene; this.night = 0; this.t = 0; this.cx = 1e9; this.cz = 1e9;
    // lampada sospesa: paralume scuro, cavi che attraversano la strada
    const shade = new THREE.CylinderGeometry(0.25, 0.6, 0.35, 8); shade.translate(0, H, 0);
    const wire = new THREE.BoxGeometry(0.04, 0.04, 14); wire.translate(0, H + 0.35, 0);
    const parts = [shade, wire].map((g) => g.toNonIndexed());
    const merged = new THREE.BufferGeometry();
    const pos = []; for (const g of parts) pos.push(...g.attributes.position.array);
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); merged.computeVertexNormals();
    this.lamps = new THREE.InstancedMesh(merged, new THREE.MeshLambertMaterial({ color: 0x2c2f33 }), CAP);
    this.lamps.count = 0; this.lamps.frustumCulled = false;
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0x8a8a80 });
    const bulb = new THREE.CircleGeometry(0.45, 10); bulb.rotateX(Math.PI / 2); bulb.translate(0, H - 0.19, 0);
    this.bulbs = new THREE.InstancedMesh(bulb, this.bulbMat, CAP); this.bulbs.count = 0; this.bulbs.frustumCulled = false;
    // pozze di luce sulla strada
    const pool = new THREE.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
    this.poolMat = new THREE.MeshBasicMaterial({ map: glowTexture(0, 128), color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.pools = new THREE.InstancedMesh(pool, this.poolMat, CAP); this.pools.count = 0; this.pools.frustumCulled = false; this.pools.renderOrder = 2;
    // aloni attorno alle lampade (si vedono anche da lontano)
    this.haloGeo = new THREE.BufferGeometry(); this.haloPos = new Float32Array(CAP * 3);
    this.haloGeo.setAttribute('position', new THREE.BufferAttribute(this.haloPos, 3)); this.haloGeo.setDrawRange(0, 0);
    this.haloMat = new THREE.PointsMaterial({ map: glowTexture(0), color: 0xffd39a, size: 4.5, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.halos = new THREE.Points(this.haloGeo, this.haloMat); this.halos.frustumCulled = false;
    scene.add(this.lamps, this.bulbs, this.pools, this.halos);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0);
  }
  // posti dei lampioni: sopra le strade per le auto e le vie pedonali principali
  init(graph) {
    const E = graph.edges;
    this.p = pointsAlong(graph, STEP, (e) => (graph.main[e] & 1) || ((graph.main[e] & 2) && !(E[e * 5 + 2] & F_CAR) && (E[e * 5 + 2] & F_FOOT) && graph.len[e] > 40));
    this.grid = new Map();
    for (let i = 0; i < this.p.length; i += 3) { const k = Math.floor(this.p[i] / CELL) + ',' + Math.floor(this.p[i + 1] / CELL); let l = this.grid.get(k); if (!l) this.grid.set(k, (l = [])); l.push(i); }
    this.cx = 1e9;
  }
  setNight(n) {
    this.night = n;
    this.bulbMat.color.setRGB(0.54 + 0.46 * n, 0.54 + 0.4 * n, 0.5 + 0.2 * n);
    this.poolMat.opacity = 0.42 * n; this.haloMat.opacity = 0.85 * n;
    this.pools.visible = this.halos.visible = n > 0.02;
  }
  update(dt, x, z) {
    if (!this.p) return;
    this.t -= dt;
    if (this.t > 0 && Math.hypot(x - this.cx, z - this.cz) < 60) return;
    this.t = 0.5; this.cx = x; this.cz = z;
    const c0 = Math.floor((x - RADIUS) / CELL), c1 = Math.floor((x + RADIUS) / CELL), r0 = Math.floor((z - RADIUS) / CELL), r1 = Math.floor((z + RADIUS) / CELL);
    let n = 0;
    for (let a = c0; a <= c1 && n < CAP; a++) for (let b = r0; b <= r1 && n < CAP; b++) {
      const l = this.grid.get(a + ',' + b); if (!l) continue;
      for (const i of l) {
        const px = this.p[i], pz = this.p[i + 1];
        if ((px - x) ** 2 + (pz - z) ** 2 > RADIUS * RADIUS) continue;
        // il cavo attraversa la strada: perpendicolare alla direzione dell'arco
        this.q.setFromAxisAngle(this.up, -this.p[i + 2]);
        this.m.compose(this.v.set(px, 0, pz), this.q, this.s);
        this.lamps.setMatrixAt(n, this.m); this.bulbs.setMatrixAt(n, this.m);
        this.m.compose(this.v.set(px, 0.12, pz), this.q, this.v2 || (this.v2 = new THREE.Vector3(13, 1, 13)));
        this.pools.setMatrixAt(n, this.m);
        this.haloPos[n * 3] = px; this.haloPos[n * 3 + 1] = H - 0.3; this.haloPos[n * 3 + 2] = pz;
        if (++n >= CAP) break;
      }
    }
    for (const im of [this.lamps, this.bulbs, this.pools]) { im.count = n; im.instanceMatrix.needsUpdate = true; }
    this.haloGeo.setDrawRange(0, n); this.haloGeo.attributes.position.needsUpdate = true;
  }
}

// finestre accese di sera: una texture 4×4 finestre con alcune luci accese a caso, sopra la texture dei muri
export function litWindowsTexture() {
  const T = 64, N = 4, c = document.createElement('canvas'); c.width = c.height = T * N;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, T * N, T * N);
  const warm = ['#ffd68a', '#ffe2a8', '#fff0c8', '#ffc870', '#cfe0ff'];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (rnd() > 0.42) continue;
    g.fillStyle = warm[(rnd() * warm.length) | 0]; g.fillRect(i * T + 18, j * T + 14, 28, 34);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / N, 1 / N);
  return t;
}
