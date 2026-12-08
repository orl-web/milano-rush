// Selettori di veicolo: piattaforme negli incroci delle strade principali, all'imbocco dei tagli pedonali
// e lungo il corridoio tra partenza e traguardo. Chi è a piedi ci passa sopra e la ruota
// si ferma su un mezzo a caso (auto, moto o onewheel), che diventa il suo nuovo mezzo.
import { TRAFFIC } from './config.js';
import { makeVehiclePad, padTextures } from './assets.js';

const CHOICES = [['car', 0.4], ['moto', 0.35], ['onewheel', 0.25]];
const COOLDOWN = 25;

export class VehiclePads {
  constructor(scene, graph) {
    this.scene = scene; this.graph = graph;
    this.list = []; this.seed = 11; this.t = 0;
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  clear() { for (const p of this.list) this.scene.remove(p.mesh); this.list = []; }
  roll() { let r = this.rnd(); for (const [m, w] of CHOICES) { r -= w; if (r <= 0) return m; } return 'car'; }

  // cerca un punto buono vicino a (px, pz): incroci delle strade principali (primarie, secondarie, terziarie)
  // oppure l'imbocco di un taglio pedonale (vialetto, parco, zona pedonale) su una strada carrabile
  // schermo diviso: punti di riferimento (tutti i giocatori umani). Senza, vale solo il giocatore 1
  pts(px, pz) { return this.anchors && this.anchors.length ? this.anchors : [{ x: px, z: pz }]; }
  dist(x, z, px = this.px, pz = this.pz) { let d = Infinity; for (const a of this.pts(px, pz)) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d; }
  pick(px, pz) { const l = this.pts(px, pz); this.turn = ((this.turn || 0) + 1) % l.length; return l[this.turn]; }
  spawn(px, pz, minR, maxR, avoid, around) {
    const g = this.graph;
    for (let tries = 0; tries < 16; tries++) {
      const a = this.rnd() * Math.PI * 2, r = minR + this.rnd() * (maxR - minR);
      const cx = around ? around.x : px, cz = around ? around.z : pz;
      const n = g.nearest(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 'car', 120);
      if (!n) continue;
      const node = this.rnd() < 0.5 ? g.edges[n.e * 5] : g.edges[n.e * 5 + 1];
      let deg = 0, main = 0, cut = 0;
      for (let i = g.adjStart[node]; i < g.adjStart[node + 1]; i++) {
        const e = g.adj[i] >> 1, c = g.cls(e);
        if (g.allowed(e, 'car') && c <= 9) { deg++; if (c >= 3 && c <= 5) main++; }
        else if (c >= 10 && c <= 13 && g.allowed(e, 'foot')) cut++;
      }
      const ok = (deg >= 3 && (main > 0 || this.rnd() < 0.35)) || (deg >= 1 && cut > 0 && this.rnd() < 0.3);
      if (!ok) continue;
      const x = g.nodes[node * 2], z = g.nodes[node * 2 + 1];
      if (Math.hypot(x - px, z - pz) < 25) continue;
      if (this.list.some((p) => Math.hypot(p.x - x, p.z - z) < 120)) continue;
      if (avoid && avoid.some((q) => Math.hypot(q.x - x, q.z - z) < 40)) continue;
      const mesh = makeVehiclePad(); mesh.position.set(x, 0, z); this.scene.add(mesh);
      const pad = { x, z, mesh, ready: true, cooldown: 0, spin: this.rnd() * 3, shown: 'car', cut: cut > 0 && main === 0 };
      this.list.push(pad);
      return pad;
    }
    return null;
  }
  // in gara metà dei selettori sta lungo il corridoio tra partenza e traguardo
  corridorPoint(px, pz) {
    const c = this.corridor; if (!c) return null;
    const dx = c.fx - px, dz = c.fz - pz, L = Math.hypot(dx, dz);
    if (L < 60) return null;
    const t = 60 + this.rnd() * Math.min(900, L - 30), side = (this.rnd() - 0.5) * 260;
    return { x: px + dx / L * t - dz / L * side, z: pz + dz / L * t + dx / L * side };
  }
  fill(px, pz, avoid, finish) {
    this.corridor = finish ? { fx: finish.x, fz: finish.z } : null;
    for (let i = 0; i < TRAFFIC.pads * 3 && this.list.length < TRAFFIC.pads; i++) {
      const cp = i % 2 === 0 ? this.corridorPoint(px, pz) : null;
      if (cp) this.spawn(px, pz, 0, 90, avoid, cp); else this.spawn(px, pz, 60, 700, avoid);
    }
  }

  // onPick(racer, mode) viene chiamata quando qualcuno prende un mezzo
  update(dt, px, pz, racers, onPick) {
    this.t += dt;
    const tex = padTextures();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (this.dist(p.x, p.z, px, pz) > 1100) { this.scene.remove(p.mesh); this.list.splice(i, 1); continue; }
      const u = p.mesh.userData;
      if (!p.ready) {
        p.cooldown -= dt;
        u.sprite.material.map = tex.wait; u.ringMat.opacity = 0.25; u.beam.visible = false;
        if (p.cooldown <= 0) { p.ready = true; u.ringMat.opacity = 0.85; u.beam.visible = true; }
      } else {
        // la ruota gira tra i mezzi
        p.spin += dt;
        const k = Math.floor(p.spin * 6) % 3;
        p.shown = CHOICES[k][0];
        u.sprite.material.map = tex[p.shown];
        for (const r of racers) {
          if (r.mode !== 'foot' || r.finished || r.stun > 0) continue;
          if (Math.hypot(r.x - p.x, r.z - p.z) < 2.3) {
            const mode = this.roll();
            u.sprite.material.map = tex[mode];
            p.ready = false; p.cooldown = COOLDOWN;
            onPick(r, mode, p);
            break;
          }
        }
      }
      u.sprite.material.needsUpdate = true;
      u.sprite.position.y = 3.2 + Math.sin(this.t * 2 + i) * 0.25;
      u.ring.rotation.z = this.t * 1.5;
    }
    if (this.list.length < TRAFFIC.pads * this.pts(px, pz).length) {
      ({ x: px, z: pz } = this.pick(px, pz));
      const cp = this.rnd() < 0.5 ? this.corridorPoint(px, pz) : null;
      if (cp && Math.hypot(cp.x - px, cp.z - pz) > 250) this.spawn(px, pz, 0, 90, null, cp); else this.spawn(px, pz, 300, 750);
    }
  }
}
