// Auto parcheggiate a bordo strada: file di auto ferme lungo i marciapiedi, a cavallo del cordolo come a Milano.
// Sono ostacoli fermi (in auto ci sbatti, a piedi le scavalchi), compaiono vicino al giocatore e spariscono quando si allontana.
// Per le prestazioni sono disegnate con due InstancedMesh (carrozzeria colorata + vetri e ruote), non una mesh per auto.
import * as THREE from 'three';
import { TRAFFIC_COLORS } from './assets.js';

// auto parcheggiate al massimo (meno sui telefoni)
const MAX = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 ? 200 : 320;
const NEAR = 260, FAR = 420; // raggio in cui si generano / oltre cui spariscono
const GAP = 5.6;          // distanza tra due auto della fila
const LEN = 4.2, WID = 1.8;
const HW = { 3: 6, 4: 5, 5: 4.5, 6: 3.5, 7: 3.5, 8: 3 }; // metà larghezza della strada per classe (come i dati della mappa)

function geo(parts) {
  // unisce più box in una sola geometria con colori per vertice
  const P = [], N = [], C = [];
  const col = new THREE.Color();
  for (const [w, h, d, x, y, z, hex] of parts) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z);
    col.setHex(hex);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) C.push(col.r, col.g, col.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return out;
}

export class ParkedRows {
  constructor(scene, world, graph) {
    Object.assign(this, { scene, world, graph });
    const H = 0.6, CB = 0.3;
    const body = geo([[WID, H, LEN, 0, CB + H / 2, 0, 0xffffff], [WID * 0.88, 0.08, LEN * 0.46, 0, CB + H + 0.52, 0.25, 0xffffff]]);
    const rest = geo([
      [WID * 0.86, 0.5, LEN * 0.48, 0, CB + H + 0.25, 0.25, 0x9fc4dd],
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [0.26, 0.62, 0.62, sx * WID / 2, 0.31, sz * LEN * 0.32, 0x1b1c1f]),
    ]);
    this.body = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial({ vertexColors: true }), MAX);
    this.rest = new THREE.InstancedMesh(rest, new THREE.MeshLambertMaterial({ vertexColors: true }), MAX);
    for (const m of [this.body, this.rest]) { m.castShadow = true; m.count = 0; m.frustumCulled = false; scene.add(m); }
    this.cars = []; this.done = new Set(); this.t = 0; this.seed = 7;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.one = new THREE.Vector3(1, 1, 1); this.pos = new THREE.Vector3(); this.col = new THREE.Color();
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  clear() {
    this.world.dynamic = this.world.dynamic.filter((d) => !d.parkedRow);
    this.cars = []; this.done.clear(); this.body.count = this.rest.count = 0;
  }
  // schermo diviso: punti di riferimento (tutti i giocatori umani). Senza, vale solo il giocatore 1
  pts(px, pz) { return this.anchors && this.anchors.length ? this.anchors : [{ x: px, z: pz }]; }
  dist(x, z, px = this.px, pz = this.pz) { let d = Infinity; for (const a of this.pts(px, pz)) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d; }
  pick(px, pz) { const l = this.pts(px, pz); this.turn = ((this.turn || 0) + 1) % l.length; return l[this.turn]; }
  // genera le file sugli archi stradali vicini al punto (px, pz)
  // quota: quante auto al massimo intorno a questo punto (schermo diviso: i posti si dividono tra i giocatori)
  fillAround(px, pz, quota = MAX) {
    const g = this.graph;
    const seen = new Set();
    const n0 = this.cars.length; let local = 0; for (const c of this.cars) if (Math.hypot(c.x - px, c.z - pz) < FAR) local++;
    for (let a = 0; a < 24 && this.cars.length < MAX - 12 && local + this.cars.length - n0 < quota - 12; a++) {
      const r = 30 + this.rnd() * NEAR, ang = this.rnd() * Math.PI * 2;
      const n = g.nearest(px + Math.cos(ang) * r, pz + Math.sin(ang) * r, 'car', 60);
      if (!n || seen.has(n.e) || this.done.has(n.e)) continue;
      seen.add(n.e); this.done.add(n.e);
      const cls = g.cls(n.e), L = g.len[n.e];
      if (cls < 3 || cls > 8 || L < 34 || (g.flags(n.e) & 32)) continue; // niente sui ponti e sulle stradine corte
      if (this.rnd() < 0.3) continue; // non tutte le strade hanno parcheggi
      this.row(n.e, HW[cls] || 3.5);
    }
  }
  row(e, hw) {
    const pts = this.graph.edgePoints(e);
    // lunghezza cumulata
    const cum = [0];
    for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    const L = cum[cum.length - 1];
    const sides = this.rnd() < 0.55 ? [1, -1] : [this.rnd() < 0.5 ? 1 : -1];
    for (const side of sides) {
      for (let s = 12 + this.rnd() * 3; s < L - 12 && this.cars.length < MAX; s += GAP) {
        if (this.rnd() < 0.22) continue; // posti liberi
        let i = 0; while (i < cum.length - 2 && cum[i + 1] < s) i++;
        const segL = (cum[i + 1] - cum[i]) || 1, t = (s - cum[i]) / segL;
        const dx = (pts[i * 2 + 2] - pts[i * 2]) / segL, dz = (pts[i * 2 + 3] - pts[i * 2 + 1]) / segL;
        const off = hw + 0.1; // a cavallo del cordolo
        const x = pts[i * 2] + dx * segL * t - dz * off * side, z = pts[i * 2 + 1] + dz * segL * t + dx * off * side;
        // posto libero da palazzi, muri, alberi e altre strade (non dentro gli incroci), lontano dalla griglia di partenza
        if (this.keep && this.keep.some((k) => Math.hypot(k.x - x, k.z - z) < 45)) continue;
        if (!this.world.clearSpot(x, z, 1.0)) continue;
        if (this.avoid && this.avoid.some((r) => Math.hypot(r.x - x, r.z - z) < 8)) continue;
        const sf = this.world.surface(x - dz * side * 0.9, z + dx * side * 0.9);
        if (sf.road && sf.cls !== this.graph.cls(e)) continue;
        const h = Math.atan2(dx, -dz) + (this.rnd() < 0.5 ? 0 : Math.PI);
        const color = TRAFFIC_COLORS[(this.rnd() * TRAFFIC_COLORS.length) | 0];
        const car = { x, z, h, color, e };
        // ostacolo: due cerchi lungo l'auto (a piedi si scavalcano)
        const fx = Math.sin(h), fz = -Math.cos(h);
        car.obs = [-1.15, 1.15].map((o) => ({ x: x + fx * o, z: z + fz * o, r: 0.95, parkedRow: true }));
        this.world.dynamic.push(...car.obs);
        this.cars.push(car);
      }
    }
    this.dirty = true;
  }
  update(dt, px, pz) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1;
    // toglie le auto lontane
    const keep = [];
    let removed = false;
    for (const c of this.cars) {
      if (this.dist(c.x, c.z, px, pz) < (this.pts(px, pz).length > 1 ? NEAR + 40 : FAR)) keep.push(c);
      else { removed = true; this.done.delete(c.e); }
    }
    if (removed) {
      this.cars = keep;
      const live = new Set(); for (const c of keep) for (const o of c.obs) live.add(o);
      this.world.dynamic = this.world.dynamic.filter((d) => !d.parkedRow || live.has(d));
      this.dirty = true;
    }
    const anc = this.pts(px, pz); for (const a of anc) this.fillAround(a.x, a.z, MAX / anc.length);
    if (this.done.size > 20000) this.done = new Set(this.cars.map((c) => c.e));
    if (this.dirty) this.rebuild();
  }
  // all'inizio di una gara: riempie subito i dintorni
  // keep: punti (griglia di partenza) intorno ai quali non si parcheggia, entro 45 m
  start(px, pz, seed, keep = []) {
    this.clear(); this.seed = seed || 7; this.keep = keep;
    for (let i = 0; i < 10; i++) this.fillAround(px, pz);
    this.rebuild(); this.t = 1;
  }
  rebuild() {
    this.dirty = false;
    const n = this.cars.length;
    for (let i = 0; i < n; i++) {
      const c = this.cars[i];
      this.q.setFromAxisAngle(this.up, -c.h); this.pos.set(c.x, 0, c.z);
      this.m4.compose(this.pos, this.q, this.one);
      this.body.setMatrixAt(i, this.m4); this.rest.setMatrixAt(i, this.m4);
      this.body.setColorAt(i, this.col.setHex(c.color));
    }
    this.body.count = this.rest.count = n;
    this.body.instanceMatrix.needsUpdate = this.rest.instanceMatrix.needsUpdate = true;
    if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true;
  }
}
