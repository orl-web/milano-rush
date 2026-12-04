// Cantieri: tratti di strada chiusi con barriere, coni, ruspa e cartelli di deviazione.
// Auto, moto e onewheel devono fare il giro; a piedi si scavalcano le barriere.
import { Group as THREE_GROUP } from 'three';
import { makeRoadBlock, makeCone, makeExcavator, makeDirtPatch, forgetHazards } from './assets.js';

const ROAD_W = { 1: 14, 2: 12, 3: 12, 4: 10, 5: 9, 6: 7, 7: 7, 8: 6, 9: 5 };

export class RoadWorks {
  constructor(scene, world, graph) {
    Object.assign(this, { scene, world, graph });
    this.list = []; this.seed = 5;
    graph.closed = new Set();
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  clear() {
    for (const w of this.list) this.remove(w, false);
    this.list = []; this.graph.closed.clear();
  }
  remove(w, splice = true) {
    this.scene.remove(w.group); forgetHazards(w.group);
    this.world.dynamic = this.world.dynamic.filter((d) => d.works !== w);
    this.graph.closed.delete(w.e);
    if (splice) this.list.splice(this.list.indexOf(w), 1);
  }
  // un tratto è adatto se è una strada normale, abbastanza lunga e non vicina ai punti da evitare
  suitable(e, avoid) {
    const g = this.graph, cls = g.cls(e), L = g.len[e];
    if (cls < 3 || cls > 8 || L < 35 || L > 320 || g.closed.has(e) || !g.allowed(e, 'car')) return false;
    const p = g.edgePoints(e), mx = p[Math.floor(p.length / 4) * 2], mz = p[Math.floor(p.length / 4) * 2 + 1];
    if (avoid && avoid.some((q) => Math.hypot(q.x - mx, q.z - mz) < q.r)) return false;
    if (this.list.some((w) => Math.hypot(w.x - mx, w.z - mz) < 120)) return false;
    return true;
  }
  close(e) {
    const g = this.graph, p = g.edgePoints(e), cls = g.cls(e), w = ROAD_W[cls] || 7, L = g.len[e];
    const group = new THREE_GROUP();
    const works = { e, group, x: 0, z: 0 };
    // punto e direzione a distanza s dall'inizio dell'arco
    const at = (s) => {
      let acc = 0;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const sl = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
        if (acc + sl >= s || i + 4 >= p.length) { const t = Math.min(1, (s - acc) / (sl || 1)); const dx = (p[i + 2] - p[i]) / (sl || 1), dz = (p[i + 3] - p[i + 1]) / (sl || 1); return [p[i] + (p[i + 2] - p[i]) * t, p[i + 1] + (p[i + 3] - p[i + 1]) * t, dx, dz]; }
        acc += sl;
      }
      return [p[0], p[1], 1, 0];
    };
    const [cx, cz] = at(L / 2); works.x = cx; works.z = cz;
    // barriere ai due capi, girate verso chi arriva
    for (const [s, flip] of [[Math.min(6, L * 0.15), false], [Math.max(L - 6, L * 0.85), true]]) {
      const [x, z, dx, dz] = at(s);
      const blk = makeRoadBlock(w, this.rnd() < 0.5);
      blk.position.set(x, 0, z);
      blk.rotation.y = -Math.atan2(flip ? -dx : dx, -(flip ? -dz : dz)) + Math.PI;
      group.add(blk);
      // ostacoli fisici: una fila di cerchi da parte a parte della strada
      const n = Math.ceil(w / 0.9);
      for (let i = 0; i <= n; i++) {
        const o = -w / 2 + (i * w) / n;
        this.world.dynamic.push({ x: x - dz * o, z: z + dx * o, r: 0.55, works });
      }
    }
    // scavo, ruspa e coni lungo il tratto
    const [ex, ez, edx, edz] = at(L / 2);
    const len = Math.max(8, L - 20);
    const dirt = makeDirtPatch(len, w * 0.6); dirt.position.x = ex; dirt.position.z = ez; dirt.rotation.y = -Math.atan2(edx, -edz); group.add(dirt);
    const exc = makeExcavator(); exc.position.set(ex + edz * 1.0, 0, ez - edx * 1.0); exc.rotation.y = -Math.atan2(edx, -edz) + (this.rnd() < 0.5 ? 0.6 : -0.6); group.add(exc);
    this.world.dynamic.push({ x: exc.position.x, z: exc.position.z, r: 2.0, works });
    for (let s = 10; s < L - 10 && s < 120; s += 5) {
      const [x, z, dx, dz] = at(s);
      for (const side of [-1, 1]) { const c = makeCone(); c.position.set(x - dz * side * w * 0.32, 0, z + dx * side * w * 0.32); group.add(c); }
    }
    this.scene.add(group);
    this.graph.closed.add(e);
    this.list.push(works);
    return works;
  }
  // per una gara: chiude 2-3 tratti lungo il percorso più corto in auto, così serve una deviazione
  forRace(sx, sz, fx, fz) {
    const g = this.graph;
    const avoid = [{ x: sx, z: sz, r: 260 }, { x: fx, z: fz, r: 220 }];
    const route = g.route(sx, sz, fx, fz, 'car');
    if (route && g.lastEdges) {
      const edges = g.lastEdges.slice(Math.floor(g.lastEdges.length * 0.15), Math.floor(g.lastEdges.length * 0.85));
      // la deviazione deve allungare il giro in auto al massimo del 20% (le gare restano equilibrate)
      const len = (p) => { if (!p) return Infinity; let L = 0; for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return L; };
      const base = len(route);
      let closed = 0;
      for (let tries = 0; tries < 30 && closed < 2; tries++) {
        const e = edges[Math.floor(this.rnd() * edges.length)];
        if (e === undefined || !this.suitable(e, avoid)) continue;
        const w = this.close(e);
        if (len(g.route(sx, sz, fx, fz, 'car')) > base * 1.2) this.remove(w); else closed++;
      }
    }
    // altri cantieri in giro, ma non sul percorso più corto rimasto
    const keep = g.route(sx, sz, fx, fz, 'car') ? new Set(g.lastEdges) : new Set();
    const before = this.list.length;
    this.around((sx + fx) / 2, (sz + fz) / 2, 4, avoid, 1400);
    for (const w of this.list.slice(before)) if (keep.has(w.e)) this.remove(w);
  }
  // cantieri sparsi attorno a un punto (modalità Esplora)
  around(px, pz, count, avoid, radius = 900) {
    const g = this.graph;
    const target = this.list.length + count;
    for (let tries = 0; tries < count * 15 && this.list.length < target; tries++) {
      const a = this.rnd() * Math.PI * 2, r = 150 + this.rnd() * radius;
      const n = g.nearest(px + Math.cos(a) * r, pz + Math.sin(a) * r, 'car', 80);
      if (n && this.suitable(n.e, avoid)) this.close(n.e);
    }
  }
  update(px, pz, free) {
    if (!free) return;
    for (const w of [...this.list]) if (Math.hypot(w.x - px, w.z - pz) > 1500) this.remove(w);
    if (this.list.length < 7 && Math.random() < 0.02) this.around(px, pz, 1, [{ x: px, z: pz, r: 120 }]);
  }
}

