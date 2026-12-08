// Traffico cittadino: auto che seguono le strade vere (sensi unici, semafori), auto e furgoni in doppia fila
// con le 4 frecce, rider delivery in bici che vanno anche contromano e attraversano a caso.
import { TRAFFIC, hitCircles } from './config.js';
import { F_ONEWAY } from './graph.js';
import { makeTrafficVehicle, makeDoubleParked, makeRider, makePedestrian, forgetHazards, makePoliceCar, bake, disposeModel, makeWreck } from './assets.js';
import { spawnBreak } from './breakfx.js';

const LANE_WIDTH = { 1: 14, 2: 12, 3: 12, 4: 10, 5: 9, 6: 7, 7: 7, 8: 6, 9: 5 };
const CRUISE = { 1: 22, 2: 18, 3: 14, 4: 13, 5: 12, 6: 10, 7: 9, 8: 6, 9: 6 };
const WIDTH = { bus: 2.5, taxi: 1.85, van: 2.0, car: 1.8 };

export class Traffic {
  constructor(scene, world, graph) {
    Object.assign(this, { scene, world, graph });
    this.cars = []; this.parked = []; this.riders = []; this.peds = [];
    this.cum = new Map();
    this.seed = 1;
    this.density = 1;
    this.signals = null;
  }
  get all() { return [...this.cars, ...this.parked, ...this.riders, ...this.peds]; }
  clear() {
    for (const c of this.all) { this.scene.remove(c.mesh); forgetHazards(c.mesh); disposeModel(c.mesh); }
    this.cars = []; this.parked = []; this.riders = []; this.peds = [];
  }
  // schermo diviso: punti di riferimento (tutti i giocatori umani). Senza, vale solo il giocatore 1
  pts(px, pz) { return this.anchors && this.anchors.length ? this.anchors : [{ x: px, z: pz }]; }
  dist(x, z, px = this.px, pz = this.pz) { let d = Infinity; for (const a of this.pts(px, pz)) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d; }
  pick(px, pz) { const l = this.pts(px, pz); this.turn = ((this.turn || 0) + 1) % l.length; return l[this.turn]; }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  cumOf(e) {
    let c = this.cum.get(e);
    if (!c) {
      const p = this.graph.edgePoints(e); c = new Float32Array(p.length / 2);
      for (let i = 1; i < c.length; i++) c[i] = c[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
      this.cum.set(e, c);
      if (this.cum.size > 20000) this.cum.clear();
    }
    return c;
  }
  // posizione e direzione lungo un arco (dir 0: a->b, 1: b->a). lane > 0 = a sinistra del senso di marcia
  sample(e, dir, s, lane) {
    const p = this.graph.edgePoints(e), c = this.cumOf(e), L = c[c.length - 1];
    const d = dir ? L - s : s;
    let i = 0; while (i < c.length - 2 && c[i + 1] < d) i++;
    const segL = (c[i + 1] - c[i]) || 1, t = Math.min(1, Math.max(0, (d - c[i]) / segL));
    let x = p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, z = p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t;
    let dx = (p[i * 2 + 2] - p[i * 2]) / segL, dz = (p[i * 2 + 3] - p[i * 2 + 1]) / segL;
    if (dir) { dx = -dx; dz = -dz; }
    x += dz * lane; z -= dx * lane;
    return { x, z, dx, dz, L };
  }
  // preferMain: scarta spesso le strade minori, così il traffico si concentra su viali e circonvallazioni
  pickEdge(px, pz, minR, maxR, maxCls = 9, minCls = 1, preferMain = false) {
    for (let tries = 0; tries < 10; tries++) {
      const a = this.rnd() * Math.PI * 2, r = minR + this.rnd() * (maxR - minR);
      const near = this.graph.nearest(px + Math.cos(a) * r, pz + Math.sin(a) * r, 'car', 80);
      if (!near) continue;
      const cls = this.graph.cls(near.e);
      if (cls > maxCls || cls < minCls) continue;
      if (preferMain && cls >= 6 && this.rnd() < 0.75) continue;
      return near;
    }
    return null;
  }
  // libero da altri veicoli, pedoni e concorrenti, e lontano da edifici, muri e rottami
  free(x, z, d, r = 0.6) {
    if (this.all.some((o) => Math.hypot(o.x - x, o.z - z) < d)) return false;
    if (this.others && this.others.some((o) => o.isRacer && Math.hypot(o.x - x, o.z - z) < d)) return false;
    return this.world.clearSpot(x, z, r);
  }
  // non in mezzo a un incrocio: almeno m metri dai due capi dell'arco
  offJunction(e, s, m) { const L = this.graph.len[e]; return L < m * 2 + 2 ? false : s > m && s < L - m; }

  // ---- auto in movimento ----
  spawnCar(px, pz, minR = TRAFFIC.spawnMin) {
    const near = this.pickEdge(px, pz, minR, TRAFFIC.spawnMax, 9, 1, true);
    if (!near) return null;
    const e = near.e, cls = this.graph.cls(e);
    const oneway = this.graph.flags(e) & F_ONEWAY;
    const dir = oneway ? 0 : (this.rnd() < 0.5 ? 0 : 1);
    // ogni tanto una volante (al massimo 3 in giro), sulle strade non troppo strette
    const police = cls <= 7 && this.rnd() < 0.06 && this.cars.filter((c) => c.police).length < 3;
    const v = police ? { mesh: makePoliceCar(), length: 4.6, kind: 'police' } : makeTrafficVehicle((this.rnd() * 1e6) | 0);
    const w = LANE_WIDTH[cls] || 7;
    const lane = oneway ? (w >= 9 ? (this.rnd() < 0.5 ? -1 : 1) * w * 0.2 : 0) : -(w * 0.25);
    const hc = hitCircles(v.length, WIDTH[v.kind] || 1.85);
    const car = { e, dir, s: this.rnd() * this.graph.len[e], lane, shift: 0, speed: 0, cruise: (CRUISE[cls] || 9) * (0.8 + this.rnd() * 0.35), mesh: v.mesh, radius: v.length / 2, hitR: hc.r, hitOffs: hc.offs, length: v.length, mass: v.kind === 'bus' ? 9000 : 1300, kind: v.kind, state: 'drive', x: 0, z: 0, vx: 0, vz: 0, h: 0, timer: 0, kinematic: true };
    car.persona = v.kind === 'taxi' ? 'taxi' : v.kind === 'police' ? 'hurry' : v.kind !== 'bus' && this.rnd() < 0.09 ? 'hurry' : 'normal';
    if (police) { car.police = true; car.mass = 1600; }
    if (car.persona === 'hurry') car.cruise = Math.min(30, car.cruise * 2);
    if (police) car.cruise = Math.min(36, (CRUISE[cls] || 9) * 2.6);
    if (car.persona === 'taxi') car.cruise *= 1.15;
    const smp = this.sample(e, dir, car.s, lane);
    if (!this.offJunction(e, car.s, 8) || !this.free(smp.x, smp.z, 12, 1.0)) { forgetHazards(v.mesh); disposeModel(v.mesh); return null; }
    car.x = smp.x; car.z = smp.z; car.h = Math.atan2(smp.dx, -smp.dz);
    car.speed = car.cruise * 0.7;
    bake(car.mesh); this.scene.add(car.mesh);
    this.cars.push(car);
    return car;
  }
  // ---- doppia fila con le 4 frecce ----
  spawnParked(px, pz, minR = 90) {
    const near = this.pickEdge(px, pz, minR, TRAFFIC.spawnMax, 8, 4);
    if (!near) return null;
    const e = near.e, cls = this.graph.cls(e), w = LANE_WIDTH[cls] || 7;
    const oneway = this.graph.flags(e) & F_ONEWAY;
    const dir = oneway ? 0 : (this.rnd() < 0.5 ? 0 : 1);
    const L = this.graph.len[e];
    if (L < 30) return null;
    const v = makeDoubleParked((this.rnd() * 1e6) | 0);
    const s = 10 + this.rnd() * (L - 20);
    const lane = -(w / 2 - v.width / 2 - 0.4); // accostato a destra, dentro la corsia
    const smp = this.sample(e, dir, s, lane);
    if (!this.free(smp.x, smp.z, 14, 1.0)) { forgetHazards(v.mesh); disposeModel(v.mesh); return null; }
    const hc = hitCircles(v.length, v.width);
    const p = { parked: true, e, dir, s, x: smp.x, z: smp.z, h: Math.atan2(smp.dx, -smp.dz), vx: 0, vz: 0, speed: 0, mesh: v.mesh, radius: v.length / 2, hitR: hc.r, hitOffs: hc.offs, length: v.length, mass: 1900, state: 'parked', timer: 0, kinematic: true };
    p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = -p.h;
    bake(p.mesh); this.scene.add(p.mesh);
    this.parked.push(p);
    return p;
  }
  // ---- rider delivery in bici ----
  spawnRider(px, pz, minR = 60) {
    const near = this.pickEdge(px, pz, minR, TRAFFIC.spawnMax * 0.8, 8);
    if (!near) return null;
    const e = near.e, cls = this.graph.cls(e), w = LANE_WIDTH[cls] || 7;
    const dir = this.rnd() < 0.5 ? 0 : 1; // anche contromano
    const lane = (this.rnd() - 0.5) * (w - 1.6);
    const s0 = this.rnd() * this.graph.len[e];
    if (!this.offJunction(e, s0, 5)) return null;
    const smp = this.sample(e, dir, s0, lane);
    if (!this.free(smp.x, smp.z, 6, 0.45)) return null;
    const hc = hitCircles(1.7, 0.6);
    const r = { rider: true, e, dir, s: 0, lane, speed: 6 + this.rnd() * 3, cruise: 6 + this.rnd() * 3, mesh: makeRider((this.rnd() * 1e6) | 0), radius: 0.85, hitR: hc.r, hitOffs: hc.offs, length: 1.7, mass: 110, state: 'drive', x: smp.x, z: smp.z, vx: 0, vz: 0, h: Math.atan2(smp.dx, -smp.dz), timer: 0, crossIn: 4 + this.rnd() * 14, kinematic: true };
    r.s = this.nearestS(e, dir, smp.x, smp.z);
    bake(r.mesh); this.scene.add(r.mesh);
    this.riders.push(r);
    return r;
  }
  nearestS(e, dir, x, z) {
    const p = this.graph.edgePoints(e), c = this.cumOf(e), L = c[c.length - 1];
    let best = 0, bd = Infinity;
    for (let i = 0; i < c.length - 1; i++) {
      const dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - p[i * 2]) * dx + (z - p[i * 2 + 1]) * dz) / L2));
      const d = Math.hypot(x - p[i * 2] - dx * t, z - p[i * 2 + 1] - dz * t);
      if (d < bd) { bd = d; best = c[i] + (c[i + 1] - c[i]) * t; }
    }
    return dir ? L - best : best;
  }
  // ---- pedoni sui marciapiedi: camminano (alcuni corrono, di fretta) e attraversano ----
  spawnPed(px, pz, minR = 40) {
    const near = this.pickEdge(px, pz, minR, TRAFFIC.spawnMax * 0.7, 8, 3);
    if (!near) return null;
    const e = near.e, cls = this.graph.cls(e), w = LANE_WIDTH[cls] || 7;
    const dir = this.rnd() < 0.5 ? 0 : 1, side = this.rnd() < 0.5 ? -1 : 1;
    const lane = side * (w / 2 + 1.1);
    const smp = this.sample(e, dir, this.rnd() * this.graph.len[e], lane);
    if (!this.free(smp.x, smp.z, 2, 0.3)) return null;
    const run = this.rnd() < 0.18;
    const seed = (this.rnd() * 1e6) | 0;
    const o = { ped: true, run, e, dir, s: 0, lane, speed: run ? 3.4 + this.rnd() * 0.9 : 1.2 + this.rnd() * 0.5, mesh: makePedestrian(seed), radius: 0.35, hitR: 0.32, hitOffs: [0], length: 0.6, mass: 75, state: 'drive', x: smp.x, z: smp.z, vx: 0, vz: 0, h: Math.atan2(smp.dx, -smp.dz), timer: 0, crossIn: 8 + this.rnd() * 30, kinematic: true, anim: 0 };
    o.cruise = o.speed;
    o.s = this.nearestS(e, dir, smp.x, smp.z);
    bake(o.mesh); this.scene.add(o.mesh);
    this.peds.push(o);
    return o;
  }
  walk(o, dt, others) {
    const cls = this.graph.cls(o.e), w = LANE_WIDTH[cls] || 7;
    if (o.crossing > 0) {
      // attraversa: si sposta da un marciapiede all'altro restando fermo lungo la strada
      o.crossing -= dt;
      const step = Math.sign(o.crossTo - o.lane) * o.speed * dt;
      o.lane = Math.abs(o.crossTo - o.lane) <= Math.abs(step) ? o.crossTo : o.lane + step;
      const s = this.sample(o.e, o.dir, Math.min(o.s, this.graph.len[o.e]), o.lane);
      const ox = o.x, oz = o.z; o.x = s.x; o.z = s.z;
      o.h = Math.atan2(o.x - ox, -(o.z - oz)) || o.h;
      o.vx = (o.x - ox) / Math.max(dt, 1e-3); o.vz = (o.z - oz) / Math.max(dt, 1e-3);
      if (o.lane === o.crossTo) { o.crossing = 0; o.crossIn = 12 + this.rnd() * 35; }
      return;
    }
    o.crossIn -= dt;
    if (o.crossIn <= 0 && cls >= 4) { o.crossTo = -o.lane; o.crossing = 20; return; }
    // chi corre sorpassa gli altri pedoni scendendo un attimo in strada (anche contromano)
    const { gap } = this.obstacleAhead(o, this.peds, 3, 0.1);
    let target = o.cruise;
    if (gap < 2) { if (o.run) o.passT = 1.5; else target = 0.4; }
    o.passT = Math.max(0, (o.passT || 0) - dt);
    // dove il marciapiede è dentro un palazzo (vie strette) si cammina sul bordo della strada
    o.chkT = (o.chkT || 0) - dt;
    if (o.chkT <= 0) {
      o.chkT = 0.4;
      const L = this.graph.len[o.e], s2 = Math.min(o.s + 2, L), side0 = Math.sign(o.lane) || 1;
      const ahead = this.sample(o.e, o.dir, s2, side0 * (w / 2 + 1.1));
      if (!this.world.clearSpot(ahead.x, ahead.z, 0.3)) {
        // marciapiede chiuso: passa dall'altra parte se è libera, altrimenti sparisce (ne comparirà un altro)
        const other = this.sample(o.e, o.dir, s2, -side0 * (w / 2 + 1.1));
        if (this.world.clearSpot(other.x, other.z, 0.3) && !(o.passT > 0)) { o.crossTo = -side0 * (w / 2 + 1.1); o.crossing = 20; }
        else if (this.dist(o.x, o.z) > 60) { o.state = 'dead'; o.timer = 10; }
        else o.narrow = true;
      } else o.narrow = false;
    }
    const want = Math.sign(o.lane) * (o.narrow ? w / 2 - 0.4 : w / 2 + 1.1) - (o.passT > 0 ? Math.sign(o.lane) * 1.6 : 0);
    o.lane += Math.max(-dt * 2, Math.min(dt * 2, want - o.lane));
    o.speed += Math.max(-4 * dt, Math.min(2 * dt, target - o.speed));
    const side = Math.sign(o.lane);
    this.advance(o, dt, true);
    // dopo un incrocio resta sul suo lato della strada
    const w2 = LANE_WIDTH[this.graph.cls(o.e)] || 7;
    if (Math.abs(Math.abs(o.lane) - (w2 / 2 + 1.1)) > 0.5 && !(o.passT > 0) && !o.narrow) o.lane = side * (w2 / 2 + 1.1);
  }
  fill(px, pz) {
    for (let n = 0; this.peds.length < TRAFFIC.peds * this.density && n < 80; n++) this.spawnPed(px, pz, 15);
    const target = Math.round(TRAFFIC.count * this.density);
    for (let n = 0; this.cars.length < target && n < target * 2; n++) this.spawnCar(px, pz, 25);
    for (let n = 0; this.parked.length < TRAFFIC.parked * this.density && n < 60; n++) this.spawnParked(px, pz, 30);
    for (let n = 0; this.riders.length < TRAFFIC.riders * this.density && n < 60; n++) this.spawnRider(px, pz, 20);
  }

  nextEdge(o, ignoreOneway = false) {
    const g = this.graph, e = o.e;
    const node = o.dir ? g.edges[e * 5] : g.edges[e * 5 + 1];
    const end = this.sample(e, o.dir, this.graph.len[e] - 0.01, 0);
    const opts = [];
    for (let i = g.adjStart[node]; i < g.adjStart[node + 1]; i++) {
      const de = g.adj[i], ne = de >> 1, back = de & 1;
      if (ne === e) continue;
      if (!g.allowed(ne, 'car') || g.cls(ne) > 9) continue;
      if (back && !ignoreOneway && (g.flags(ne) & F_ONEWAY)) continue;
      const s = this.sample(ne, back, 0.5, 0);
      const turn = end.dx * s.dx + end.dz * s.dz;
      opts.push({ ne, back, w: 0.4 + Math.max(0, turn) * 1.5 + (g.cls(ne) <= 5 ? 0.9 : 0) });
    }
    if (!opts.length) return null;
    let tot = opts.reduce((a, o2) => a + o2.w, 0), r = this.rnd() * tot;
    for (const o2 of opts) { r -= o2.w; if (r <= 0) return o2; }
    return opts[opts.length - 1];
  }

  update(dt, px, pz, others) {
    this.px = px; this.pz = pz; this.others = others;
    for (const list of [this.cars, this.parked, this.riders, this.peds]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        const dist = this.dist(o.x, o.z);
        if (dist > TRAFFIC.despawn || (o.state === 'dead' && o.timer > 5)) {
          this.scene.remove(o.mesh); forgetHazards(o.mesh); disposeModel(o.mesh); list.splice(i, 1); continue;
        }
        if (o.state === 'parked') { o.timer += dt; continue; }
        if (o.state === 'drive') o.ped ? this.walk(o, dt, others) : o.rider ? this.ride(o, dt, others) : this.drive(o, dt, others);
        else this.tumble(o, dt);
        o.mesh.position.set(o.x, o.ped && o.state === 'drive' && !(o.crossing > 0) ? 0.14 : 0, o.z);
        o.mesh.rotation.y = -o.h;
        if ((o.rider || o.ped) && o.state !== 'drive') { o.mesh.rotation.z = Math.min(1.4, (o.mesh.rotation.z || 0) + dt * 5); }
        if (o.ped && o.state === 'drive') { o.anim += dt * o.speed * 3.2; const sw = Math.sin(o.anim) * Math.min(0.9, o.speed / 2.5); const u = o.mesh.userData; u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw; u.arms[0].rotation.x = -sw * 0.8; u.arms[1].rotation.x = sw * 0.8; }
        for (const w of o.mesh.userData.wheels || []) w.rotation.x -= o.speed * dt / 0.36;
      }
    }
    // con più giocatori un po' di traffico in più, generato a turno intorno a ciascuno
    const n = this.pts(px, pz).length, more = this.density * (1 + 0.6 * (n - 1));
    const target = Math.round(TRAFFIC.count * more);
    // i nuovi mezzi nascono vicino al giocatore che ne ha meno intorno; quelli in più intorno agli altri spariscono prima
    const few = (list) => { const l = this.pts(px, pz); if (l.length < 2) return l[0]; let best = l[0], bn = Infinity; for (const a of l) { let c = 0; for (const o of list) if (Math.abs(o.x - a.x) < 300 && Math.abs(o.z - a.z) < 300) c++; if (c < bn) { bn = c; best = a; } } return best; };
    if (n > 1 && this.cars.length >= target) { const a = few(this.cars); let far = null, fd = 0; for (const c of this.cars) { if (!c.police && c.state === 'drive') { const d = this.dist(c.x, c.z); if (d > 260 && d > fd) { fd = d; far = c; } } } if (far && Math.hypot(far.x - a.x, far.z - a.z) > 300) { far.state = 'dead'; far.timer = 10; } }
    for (let k = 0; k < 3 && this.cars.length < target; k++) { const a = few(this.cars); this.spawnCar(a.x, a.z); }
    let a = few(this.riders);
    if (this.parked.length < TRAFFIC.parked * more) this.spawnParked(a.x, a.z);
    if (this.riders.length < TRAFFIC.riders * more) this.spawnRider(a.x, a.z);
    if (this.peds.length < TRAFFIC.peds * more) { a = few(this.peds); this.spawnPed(a.x, a.z); }
  }

  // ostacolo più vicino davanti nella propria traiettoria
  obstacleAhead(o, others, look, latPad) {
    const fx = Math.sin(o.h), fz = -Math.cos(o.h);
    let gap = Infinity, blocker = null;
    for (const b of others) {
      if (b === o) continue;
      const dx = b.x - o.x, dz = b.z - o.z;
      const ahead = dx * fx + dz * fz;
      if (ahead <= 0 || ahead > look + (b.radius || 1)) continue;
      const lat = Math.abs(dx * fz - dz * fx);
      if (lat > (b.hitR || 1) + o.hitR + latPad) continue;
      const g2 = ahead - (b.radius || 1) - o.length / 2;
      if (g2 < gap) { gap = g2; blocker = b; }
    }
    return { gap, blocker };
  }

  // numero di strade carrabili che si incontrano in un nodo, e la classe più importante tra le altre
  nodeInfo(node, exceptEdge) {
    const g = this.graph;
    let deg = 0, minCls = 99;
    for (let i = g.adjStart[node]; i < g.adjStart[node + 1]; i++) {
      const e = g.adj[i] >> 1;
      if (!g.allowed(e, 'car') || g.cls(e) > 9) continue;
      deg++;
      if (e !== exceptEdge) minCls = Math.min(minCls, g.cls(e));
    }
    return { deg, minCls };
  }
  isPedLike(o) { return o.ped || (o.isRacer && (o.mode === 'foot' || o.mode === 'onewheel')) || (o.rider && o.crossing > 0); }

  // Guida del traffico. Tre caratteri:
  //  normal (circa 8 su 10): rispetta semafori, dà la precedenza ai pedoni, rallenta e si ferma agli incroci;
  //  taxi: poche regole, sorpassa in contromano, ogni tanto si ferma a caso con le 4 frecce, a volte prende i sensi unici al contrario;
  //  hurry (di fretta): velocità doppia, distanze corte, sorpassa in contromano, a volte passa col rosso.
  drive(car, dt, others) {
    const P = car.persona;
    const g = this.graph, cls = g.cls(car.e), w = LANE_WIDTH[cls] || 7;
    const oneway = g.flags(car.e) & F_ONEWAY;
    const fx = Math.sin(car.h), fz = -Math.cos(car.h);
    let target = car.cruise;
    car.rebelT = (car.rebelT || 0) - dt;
    if (car.rebelT <= 0) { car.rebelT = 15 + this.rnd() * 20; car.rebel = car.police ? true : P === 'hurry' ? this.rnd() < 0.5 : P === 'taxi' ? this.rnd() < 0.35 : false; }

    // taxi: si ferma a caso a lato strada con le 4 frecce
    if (P === 'taxi') {
      car.stopIn = (car.stopIn ?? 15 + this.rnd() * 35) - dt;
      if (car.pullOver > 0) {
        car.pullOver -= dt; target = 0;
        if (car.pullOver <= 0) { car.stopIn = 20 + this.rnd() * 40; for (const hz of car.mesh.userData.hazards || []) hz.visible = false; }
      } else if (car.stopIn <= 0 && cls >= 4) {
        car.pullOver = 4 + this.rnd() * 6;
        for (const hz of car.mesh.userData.hazards || []) hz.visible = true;
      }
    }

    // doppia fila: si sposta a sinistra per superarla
    const park = this.obstacleAhead(car, this.parked, 30, 0.3);
    let shiftTarget = park.blocker ? 2.8 : 0;
    if (car.pullOver > 0) shiftTarget = -(w / 2 - 1.1) - car.lane; // accosta al marciapiede

    // chi c'è davanti
    const look = 6 + car.speed * (P === 'hurry' ? 0.8 : 1.2) + car.length / 2;
    car.waitT = car.speed < 1.5 ? (car.waitT || 0) + dt : 0;
    let { gap, blocker } = this.obstacleAhead(car, others, look, P === 'normal' ? 0.25 : 0.1);
    // incastro a un incrocio: dopo qualche secondo fermo passa davanti a chi gli taglia la strada
    if (blocker && car.waitT > 4 && Math.cos((blocker.h || 0) - car.h) < 0.7) { gap = Infinity; blocker = null; }
    if (gap < Infinity) target = Math.min(target, Math.max(0, gap - (P === 'hurry' ? 1 : 2)) * (P === 'hurry' ? 1.3 : 0.9));

    // sorpasso in contromano (taxi e chi ha fretta)
    if ((P === 'hurry' || P === 'taxi') && !(car.pullOver > 0)) {
      car.overtakeT = Math.max(0, (car.overtakeT || 0) - dt);
      const vb = blocker ? (blocker.vx || 0) * fx + (blocker.vz || 0) * fz : 99;
      if (blocker && gap < 16 && vb < car.cruise * 0.75 && !car.overtakeT) {
        // controlla che nessuno arrivi di fronte nella corsia opposta
        let oncoming = false;
        for (const o of others) {
          if (o === car) continue;
          const dx = o.x - car.x, dz = o.z - car.z, ahead = dx * fx + dz * fz;
          if (ahead < 0 || ahead > 55) continue;
          const lat = dx * fz - dz * fx;
          if (lat < 1.2 || lat > w * 0.5 + 3) continue;
          if ((o.vx || 0) * fx + (o.vz || 0) * fz < 1) { oncoming = true; break; }
        }
        if (!oncoming) car.overtakeT = 3.5;
      }
      if (car.overtakeT > 0) { shiftTarget = Math.max(shiftTarget, oneway ? w * 0.35 : w * 0.5 + 0.4); target = Math.max(target, car.cruise); }
    }
    car.shift += Math.max(-dt * 2, Math.min(dt * (car.overtakeT > 0 ? 3 : 1.5), shiftTarget - car.shift));

    // precedenza ai pedoni (chi è regolare guarda anche ai lati della corsia)
    if (P === 'normal') {
      for (const o of others) {
        if (!this.isPedLike(o)) continue;
        const dx = o.x - car.x, dz = o.z - car.z, ahead = dx * fx + dz * fz;
        if (ahead < 0 || ahead > 18) continue;
        if (Math.abs(dx * fz - dz * fx) > 3.4) continue;
        target = Math.min(target, Math.max(0, ahead - car.length / 2 - 3) * 0.6);
      }
    }

    // semaforo
    if (this.signals && !car.rebel && car.waitT < 22) {
      const red = this.signals.redAhead(car.x, car.z, fx, fz, 40);
      if (red < Infinity) target = Math.min(target, Math.max(0, red - 9) * 0.6);
    }

    // incroci senza semaforo: chi è regolare rallenta, e se arriva da una strada minore si ferma
    if (P === 'normal') {
      const L = g.len[car.e], remaining = L - car.s;
      const node = car.dir ? g.edges[car.e * 5] : g.edges[car.e * 5 + 1];
      if (remaining < 22 && !(this.signals && this.signals.junctions.has(node))) {
        const info = this.nodeInfo(node, car.e);
        if (info.deg >= 3) {
          target = Math.min(target, 3.5 + remaining * 0.35);
          if (cls > info.minCls && remaining < 8 && car.stoppedAt !== node) {
            target = 0;
            if (car.speed < 0.4) { car.stopT = (car.stopT || 0) + dt; if (car.stopT > 0.9) { car.stoppedAt = node; car.stopT = 0; } }
          }
        }
      }
    }

    // fermo da troppo e lontano dal giocatore: sparisce (verrà rimpiazzato)
    if (car.waitT > 40 && this.dist(car.x, car.z) > 120) { car.state = 'dead'; car.timer = 10; }
    const acc = target > car.speed ? (P === 'hurry' ? 5 : 3) : 8;
    car.speed += Math.max(-acc * dt, Math.min(acc * dt, target - car.speed));
    // le volanti tagliano la strada: prendono anche i sensi unici e vanno sempre a tutta
    if (car.police) { car.speed = Math.max(car.speed, Math.min(car.cruise, car.speed + 6 * dt) * (gap < 6 ? 0.5 : 1)); }
    this.advance(car, dt, (P === 'taxi' && car.rebel) || car.police);
  }
  ride(r, dt, others) {
    r.crossIn -= dt;
    if (r.crossing > 0) {
      // attraversamento improvviso: dritto per qualche secondo, poi torna sulla strada
      r.crossing -= dt;
      const fx = Math.sin(r.h), fz = -Math.cos(r.h);
      r.vx = fx * r.speed; r.vz = fz * r.speed;
      const nx0 = r.x + r.vx * dt, nz0 = r.z + r.vz * dt;
      const blocked = this.world.insideBuilding(nx0 + r.vx * 0.15, nz0 + r.vz * 0.15);
      if (!blocked) { r.x = nx0; r.z = nz0; }
      const hit = this.world.collide(r, 'car') || blocked;
      if (r.crossing <= 0 || hit) {
        const n = this.graph.nearest(r.x, r.z, 'car', 60);
        if (n && this.graph.cls(n.e) <= 9) {
          r.e = n.e; const pts = this.graph.edgePoints(n.e);
          const dx = pts[n.k * 2 + 2] - pts[n.k * 2], dz = pts[n.k * 2 + 3] - pts[n.k * 2 + 1];
          r.dir = dx * fx + dz * fz >= 0 ? 0 : 1; r.s = this.nearestS(r.e, r.dir, r.x, r.z);
          r.lane = (this.rnd() - 0.5) * 3;
        }
        r.crossing = 0; r.crossIn = 6 + this.rnd() * 18;
      }
      return;
    }
    if (r.crossIn <= 0) { r.crossing = 1.6 + this.rnd() * 1.4; r.h += (this.rnd() < 0.5 ? -1 : 1) * (Math.PI / 2) * (0.7 + this.rnd() * 0.4); return; }
    r.waitT = r.speed < 1 ? (r.waitT || 0) + dt : 0;
    let { gap, blocker } = this.obstacleAhead(r, others, 6, 0);
    if (blocker && r.waitT > 3 && Math.cos((blocker.h || 0) - r.h) < 0.7) gap = Infinity;
    let target = r.cruise;
    if (gap < 4) target = Math.max(0, gap - 1);
    r.speed += Math.max(-6 * dt, Math.min(2 * dt, target - r.speed));
    this.advance(r, dt, true);
  }
  advance(o, dt, ignoreOneway) {
    o.s += o.speed * dt;
    let L = this.graph.len[o.e];
    let guard = 0;
    while (o.s >= L && guard++ < 4) {
      const nx = this.nextEdge(o, ignoreOneway);
      if (!nx) { o.dir = 1 - o.dir; o.s = 0; if (!ignoreOneway && (this.graph.flags(o.e) & F_ONEWAY)) { o.state = 'dead'; o.timer = 3; } break; }
      o.s -= L; o.e = nx.ne; o.dir = nx.back; L = this.graph.len[o.e];
      if (!o.rider && !o.ped) {
        const cls = this.graph.cls(o.e), w = LANE_WIDTH[cls] || 7;
        const oneway = this.graph.flags(o.e) & F_ONEWAY;
        o.lane = oneway ? Math.sign(o.lane || 0) * Math.min(Math.abs(o.lane), w * 0.2) : -(w * 0.25);
        o.cruise = o.police ? Math.min(36, (CRUISE[cls] || 9) * 2.6) : (CRUISE[cls] || 9) * (0.8 + this.rnd() * 0.35);
      }
    }
    const s = this.sample(o.e, o.dir, Math.min(o.s, L), o.lane + (o.shift || 0));
    const nh = Math.atan2(s.dx, -s.dz);
    let dh = nh - o.h; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
    o.h += dh * Math.min(1, dt * 8);
    const fx = Math.sin(o.h), fz = -Math.cos(o.h);
    o.vx = (s.x - o.x) / Math.max(dt, 1e-3); o.vz = (s.z - o.z) / Math.max(dt, 1e-3);
    if (Math.hypot(o.vx, o.vz) > 40) { o.vx = fx * o.speed; o.vz = fz * o.speed; }
    o.x = s.x; o.z = s.z;
  }
  // dopo un urto forte il veicolo (o il rider) esce dal percorso e scivola
  // colpo di pistola su un mezzo del traffico: dopo qualche colpo si rompe (pedoni esclusi)
  // ritorna true se il mezzo è stato distrutto
  shot(o) {
    if (o.ped || o.wrecked || (o.state !== 'drive' && o.state !== 'parked')) return false;
    o.hits = (o.hits || 0) + 1;
    const need = o.rider ? 2 : o.kind === 'bus' ? 12 : o.parked ? 7 : 6;
    if (o.hits < need) { if (o.state === 'drive') o.speed *= 0.5; return false; }
    this.destroy(o);
    return true;
  }
  destroy(o) {
    const list = o.rider ? this.riders : o.parked ? this.parked : this.cars;
    const i = list.indexOf(o); if (i < 0) return;
    list.splice(i, 1); o.wrecked = true;
    forgetHazards(o.mesh);
    const kind = o.rider ? 'onewheel' : 'car';
    const sp = o.speed || 0, vx = Math.sin(o.h) * sp, vz = -Math.cos(o.h) * sp;
    // rottame fermo (solo auto, furgoni, bus): fa da ostacolo come quelli dei piloti
    const ob = o.rider ? null : { x: o.x, z: o.z, r: Math.max(1.9, (o.length || 4.4) / 2.3), mesh: null, t: 0 };
    if (ob) this.world.dynamic.push(ob);
    const { x, z, h } = o;
    spawnBreak(this.scene, o.mesh, kind, x, z, h, vx, vz, () => {
      if (!ob || !this.world.dynamic.includes(ob)) return;
      const w = makeWreck('car', 0x8a8a8a);
      w.position.set(x, 0, z); w.rotation.y = -h;
      this.scene.add(w); ob.mesh = w;
    });
  }
  knock(o, vx, vz) {
    o.state = 'knocked'; o.kinematic = false; o.vx = vx; o.vz = vz; o.timer = 0; o.spin = (Math.random() - 0.5) * 4;
    if (o.parked) { o.parked = false; }
  }
  tumble(o, dt) {
    o.timer += dt;
    const sp = Math.hypot(o.vx, o.vz);
    const dec = Math.min(sp, 7 * dt);
    if (sp > 0) { o.vx -= o.vx / sp * dec; o.vz -= o.vz / sp * dec; }
    o.x += o.vx * dt; o.z += o.vz * dt; o.h += o.spin * dt * Math.min(1, sp / 5);
    o.speed = sp;
    const hit = this.world.collide(o, 'car');
    if (hit) { const vn = o.vx * hit.nx + o.vz * hit.nz; if (vn < 0) { o.vx -= vn * hit.nx * 1.4; o.vz -= vn * hit.nz * 1.4; } }
    if (sp < 0.3 && o.state === 'knocked') { o.state = 'dead'; o.timer = 0; }
  }
}
