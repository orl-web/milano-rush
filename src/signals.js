// Semafori veri (da OpenStreetMap): incroci con due fasi, pali visibili vicino al giocatore.
import { SIGNAL_CYCLE } from './config.js';
import { makeTrafficLight, LAMP } from './assets.js';

const CELL = 100;
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export class Signals {
  constructor(scene, graph) {
    this.scene = scene; this.graph = graph;
    this.junctions = new Map(); // nodo del grafo -> incrocio
    this.list = []; this.grid = new Map(); this.stops = []; this.stopGrid = new Map();
    this.pool = []; this.active = new Map(); this.time = 0; this.scan = 0;
  }
  async load(url) {
    const data = await (await fetch(url)).json();
    const g = this.graph, C = SIGNAL_CYCLE;
    this.cycle = 2 * (C.green + C.yellow + C.allRed);
    for (let i = 0; i < data.s.length; i += 2) {
      const x = data.s[i], z = data.s[i + 1];
      const n = g.nearest(x, z, 'car', 25);
      if (!n) continue;
      const a = g.edges[n.e * 5], b = g.edges[n.e * 5 + 1];
      const da = Math.hypot(g.nodes[a * 2] - x, g.nodes[a * 2 + 1] - z), db = Math.hypot(g.nodes[b * 2] - x, g.nodes[b * 2 + 1] - z);
      const node = da < db ? a : b;
      let j = this.junctions.get(node);
      if (!j) {
        // asse principale: direzione della prima strada che esce dall'incrocio
        let axis = 0;
        for (let k = g.adjStart[node]; k < g.adjStart[node + 1]; k++) {
          const e = g.adj[k] >> 1; if (!g.allowed(e, 'car')) continue;
          const p = g.edgePoints(e); const back = g.adj[k] & 1;
          const i0 = back ? p.length - 2 : 0, i1 = back ? p.length - 4 : 2;
          axis = Math.atan2(p[i1] - p[i0], -(p[i1 + 1] - p[i0 + 1])); break;
        }
        j = { node, x: g.nodes[node * 2], z: g.nodes[node * 2 + 1], axis, offset: this.waveOffset(g.nodes[node * 2], g.nodes[node * 2 + 1]) };
        this.junctions.set(node, j);
      }
      // direzione di chi arriva al semaforo (verso l'incrocio)
      const p = g.edgePoints(n.e), k = n.k;
      let dx = p[k * 2 + 2] - p[k * 2], dz = p[k * 2 + 3] - p[k * 2 + 1];
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      if ((j.x - x) * dx + (j.z - z) * dz < 0) { dx = -dx; dz = -dz; }
      const w = 3 + (g.cls(n.e) <= 5 ? 3 : 1.5);
      // il palo va sul lato destro di chi arriva
      const sig = { x: n.x - dz * w, z: n.z + dx * w, dx, dz, j, angle: Math.atan2(dx, -dz) };
      const key = Math.floor(sig.x / CELL) * 100000 + Math.floor(sig.z / CELL);
      (this.grid.get(key) || this.grid.set(key, []).get(key)).push(sig);
      this.list.push(sig);
    }
    for (let i = 0; i < data.t.length; i += 2) {
      const s = { x: data.t[i], z: data.t[i + 1] };
      const key = Math.floor(s.x / CELL) * 100000 + Math.floor(s.z / CELL);
      (this.stopGrid.get(key) || this.stopGrid.set(key, []).get(key)).push(s);
      this.stops.push(s);
    }
    return this;
  }
  // incroci vicini hanno la stessa fase (onda verde), così nessuno resta chiuso tra due rossi
  waveOffset(x, z) { const h = (Math.round(x / 260) * 73856093) ^ (Math.round(z / 260) * 19349663); return ((h >>> 0) % 1000) / 1000 * this.cycle; }
  // stato del semaforo per chi viaggia con direzione 'angle' verso l'incrocio j
  state(j, angle) {
    const C = SIGNAL_CYCLE, half = C.green + C.yellow + C.allRed;
    const d = Math.abs(wrap(angle - j.axis));
    const phase = d < Math.PI / 4 || d > (3 * Math.PI) / 4 ? 0 : 1;
    let tt = (this.time + j.offset - phase * half) % this.cycle; if (tt < 0) tt += this.cycle;
    return tt < C.green ? 'green' : tt < C.green + C.yellow ? 'yellow' : 'red';
  }
  near(grid, x, z, r) {
    const out = [];
    const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), d0 = Math.floor((z - r) / CELL), d1 = Math.floor((z + r) / CELL);
    for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) { const l = grid.get(a * 100000 + b); if (l) for (const s of l) if (Math.hypot(s.x - x, s.z - z) < r) out.push(s); }
    return out;
  }
  // c'è un semaforo rosso davanti a chi si muove da (x,z) con direzione (dx,dz)? restituisce la distanza o Infinity
  redAhead(x, z, dx, dz, look) {
    let best = Infinity;
    for (const s of this.near(this.grid, x + dx * look / 2, z + dz * look / 2, look / 2 + 10)) {
      if (s.dx * dx + s.dz * dz < 0.8) continue;
      const ahead = (s.j.x - x) * dx + (s.j.z - z) * dz;
      if (ahead < 4 || ahead > look) continue;
      const lat = Math.abs((s.j.x - x) * dz - (s.j.z - z) * dx);
      if (lat > 14) continue;
      const st = this.state(s.j, s.angle);
      if (st === 'red' || (st === 'yellow' && ahead > 14)) best = Math.min(best, ahead);
    }
    return best;
  }
  update(dt, px, pz, scene) {
    this.time += dt;
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.4;
      const want = new Set(); for (const a of this.anchors && this.anchors.length ? this.anchors : [{ x: px, z: pz }]) for (const s of this.near(this.grid, a.x, a.z, 230)) want.add(s);
      for (const [s, m] of this.active) if (!want.has(s)) { m.visible = false; this.pool.push(m); this.active.delete(s); }
      for (const s of want) {
        if (this.active.has(s)) continue;
        let m = this.pool.pop();
        if (!m) { if (this.active.size > 160 * (this.anchors ? this.anchors.length : 1)) break; m = makeTrafficLight(); this.scene.add(m); }
        m.visible = true; m.position.set(s.x, 0, s.z); m.rotation.y = -Math.atan2(-s.dx, s.dz);
        this.active.set(s, m);
      }
    }
    for (const [s, m] of this.active) {
      const st = this.state(s.j, s.angle), L = m.userData.lamps;
      L.red.material = st === 'red' ? LAMP.red : LAMP.off;
      L.yellow.material = st === 'yellow' ? LAMP.yellow : LAMP.off;
      L.green.material = st === 'green' ? LAMP.green : LAMP.off;
    }
  }
  clearVisuals() { for (const [, m] of this.active) { m.visible = false; this.pool.push(m); } this.active.clear(); }
}
