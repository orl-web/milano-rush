// Tram articolati sui binari veri di Milano: si fermano ai semafori, alle fermate e davanti agli ostacoli.
import { TRAFFIC, hitCircles } from './config.js';
import { makeTramCar } from './assets.js';

const SEG = 9.2, GAP = 0.5, NSEG = 3;
const HC = hitCircles(SEG, 2.4);

export class Trams {
  constructor(scene, graph, signals) {
    Object.assign(this, { scene, graph, signals });
    this.list = []; this.seed = 7; this.cum = new Map();
  }
  get bodies() { const out = []; for (const t of this.list) for (const b of t.segs) out.push(b); return out; }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  clear() { for (const t of this.list) for (const b of t.segs) this.scene.remove(b.mesh); this.list = []; }
  cumOf(e) {
    let c = this.cum.get(e);
    if (!c) { const p = this.graph.edgePoints(e); c = new Float32Array(p.length / 2); for (let i = 1; i < c.length; i++) c[i] = c[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); this.cum.set(e, c); }
    return c;
  }
  sample(e, dir, s) {
    const p = this.graph.edgePoints(e), c = this.cumOf(e), L = c[c.length - 1];
    const d = dir ? L - s : s;
    let i = 0; while (i < c.length - 2 && c[i + 1] < d) i++;
    const segL = (c[i + 1] - c[i]) || 1, t = Math.min(1, Math.max(0, (d - c[i]) / segL));
    let dx = (p[i * 2 + 2] - p[i * 2]) / segL, dz = (p[i * 2 + 3] - p[i * 2 + 1]) / segL;
    if (dir) { dx = -dx; dz = -dz; }
    return { x: p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, z: p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t, dx, dz };
  }
  // schermo diviso: punti di riferimento (tutti i giocatori umani). Senza, vale solo il giocatore 1
  pts(px, pz) { return this.anchors && this.anchors.length ? this.anchors : [{ x: px, z: pz }]; }
  dist(x, z, px = this.px, pz = this.pz) { let d = Infinity; for (const a of this.pts(px, pz)) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d; }
  pick(px, pz) { const l = this.pts(px, pz); this.turn = ((this.turn || 0) + 1) % l.length; return l[this.turn]; }
  spawn(px, pz, minR, maxR) {
    if (!this.graph.nE) return;
    for (let tries = 0; tries < 8; tries++) {
      const a = this.rnd() * Math.PI * 2, r = minR + this.rnd() * (maxR - minR);
      const n = this.graph.nearest(px + Math.cos(a) * r, pz + Math.sin(a) * r, 'car', 250);
      if (!n) continue;
      if (Math.hypot(n.x - px, n.z - pz) < minR * 0.7) continue;
      if (this.list.some((t) => Math.hypot(t.segs[0].x - n.x, t.segs[0].z - n.z) < 80)) continue;
      const e = n.e, L = this.graph.len[e];
      const tram = { e, dir: this.rnd() < 0.5 ? 0 : 1, s: Math.min(L, 2 + this.rnd() * L), speed: 8, cruise: 10 + this.rnd() * 2, dwell: 0, lastStop: null, trail: [], segs: [] };
      for (let i = 0; i < NSEG; i++) {
        const mesh = makeTramCar(i === 0); this.scene.add(mesh);
        tram.segs.push({ tram: true, kinematic: true, x: n.x, z: n.z, h: 0, vx: 0, vz: 0, radius: SEG / 2, hitR: HC.r, hitOffs: HC.offs, length: SEG, mass: 30000, mesh });
      }
      this.list.push(tram);
      // fa avanzare il tram di qualche decina di metri così le tre casse sono già in fila sui binari
      for (let k = 0; k < 50; k++) this.move(tram, 0.1, [], true);
      return;
    }
  }
  nextEdge(t) {
    const g = this.graph, e = t.e, node = t.dir ? g.edges[e * 5] : g.edges[e * 5 + 1];
    const end = this.sample(e, t.dir, g.len[e] - 0.01);
    let best = null, bestDot = -2;
    for (let i = g.adjStart[node]; i < g.adjStart[node + 1]; i++) {
      const de = g.adj[i], ne = de >> 1, back = de & 1;
      if (ne === e) continue;
      if (back && (g.flags(ne) & 4)) continue;
      const s = this.sample(ne, back, 0.5);
      const dot = end.dx * s.dx + end.dz * s.dz + this.rnd() * 0.3;
      if (dot > bestDot) { bestDot = dot; best = { ne, back }; }
    }
    return bestDot > -0.2 ? best : null;
  }
  update(dt, px, pz, others) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i], head = t.segs[0];
      if (this.dist(head.x, head.z, px, pz) > 750) { for (const b of t.segs) this.scene.remove(b.mesh); this.list.splice(i, 1); continue; }
      this.move(t, dt, others);
    }
    if (this.list.length < TRAFFIC.trams * (this.pts(px, pz).length > 1 ? 1.5 : 1)) { const a = this.pick(px, pz); this.spawn(a.x, a.z, 200, 550); }
  }
  move(t, dt, others, warm = false) {
    const head = t.segs[0];
    const fx = Math.sin(head.h), fz = -Math.cos(head.h);
    let target = t.cruise;
    // fermata del tram
    if (t.dwell > 0) { t.dwell -= dt; target = 0; }
    else if (this.signals && !warm) {
      for (const st of this.signals.near(this.signals.stopGrid, head.x + fx * 8, head.z + fz * 8, 10)) {
        if (st === t.lastStop) continue;
        const ahead = (st.x - head.x) * fx + (st.z - head.z) * fz;
        if (ahead < 9 && ahead > -2) { if (t.speed < 0.5) { t.dwell = 5 + this.rnd() * 3; t.lastStop = st; } else target = Math.min(target, Math.max(0, ahead) * 0.5); }
      }
      const red = this.signals.redAhead(head.x, head.z, fx, fz, 35);
      if (red < Infinity) target = Math.min(target, Math.max(0, red - 10) * 0.45);
    }
    // ostacoli sui binari (il tram frena ma non sterza)
    for (const o of others) {
      if (o.tram) continue;
      const dx = o.x - head.x, dz = o.z - head.z, ahead = dx * fx + dz * fz;
      if (ahead < 0 || ahead > 26) continue;
      if (Math.abs(dx * fz - dz * fx) > 2.2 + (o.hitR || 1)) continue;
      target = Math.min(target, Math.max(0, ahead - SEG / 2 - 4) * 0.5);
    }
    const acc = target > t.speed ? 1.2 : 3.5;
    t.speed += Math.max(-acc * dt, Math.min(acc * dt, target - t.speed));
    t.s += t.speed * dt;
    let L = this.graph.len[t.e], guard = 0;
    while (t.s >= L && guard++ < 4) {
      const nx = this.nextEdge(t);
      if (!nx) { t.dir = 1 - t.dir; t.s = 0; t.trail = []; break; } // capolinea: inverte
      t.s -= L; t.e = nx.ne; t.dir = nx.back; L = this.graph.len[t.e];
    }
    const s = this.sample(t.e, t.dir, Math.min(t.s, L));
    // scia di posizioni della testa: le casse dietro la seguono sui binari
    const tr = t.trail, last = tr[tr.length - 1];
    const step = last ? Math.hypot(s.x - last.x, s.z - last.z) : 0;
    if (!last || step > 0.4) tr.push({ x: s.x, z: s.z, d: (last ? last.d : 0) + step });
    if (tr.length > 400) tr.splice(0, tr.length - 400);
    const dHead = tr[tr.length - 1].d;
    for (let i = 0; i < NSEG; i++) {
      const b = t.segs[i];
      const front = this.along(tr, dHead - i * (SEG + GAP));
      const back = this.along(tr, dHead - i * (SEG + GAP) - SEG);
      const ox = b.x, oz = b.z;
      b.x = (front.x + back.x) / 2; b.z = (front.z + back.z) / 2;
      if (i === 0) { b.x = s.x - s.dx * SEG / 2; b.z = s.z - s.dz * SEG / 2; }
      const hx = front.x - back.x, hz = front.z - back.z;
      b.h = Math.hypot(hx, hz) > 0.5 ? Math.atan2(hx, -hz) : Math.atan2(s.dx, -s.dz);
      b.vx = (b.x - ox) / Math.max(dt, 1e-3); b.vz = (b.z - oz) / Math.max(dt, 1e-3);
      if (Math.hypot(b.vx, b.vz) > 30) { b.vx = 0; b.vz = 0; }
      b.mesh.position.set(b.x, 0, b.z); b.mesh.rotation.y = -b.h;
    }
  }
  along(tr, d) {
    if (!tr.length) return { x: 0, z: 0 };
    if (d <= tr[0].d) return tr[0];
    for (let i = tr.length - 1; i > 0; i--) {
      if (tr[i - 1].d <= d) { const a = tr[i - 1], b = tr[i], t = (d - a.d) / ((b.d - a.d) || 1); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; }
    }
    return tr[0];
  }
}
