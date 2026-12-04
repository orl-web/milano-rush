// Selettori di veicolo: piattaforme in incroci a caso. Chi è a piedi ci passa sopra e la ruota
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

  // cerca un incrocio vero (almeno 3 strade carrabili) vicino a un punto a caso
  spawn(px, pz, minR, maxR, avoid) {
    const g = this.graph;
    for (let tries = 0; tries < 12; tries++) {
      const a = this.rnd() * Math.PI * 2, r = minR + this.rnd() * (maxR - minR);
      const n = g.nearest(px + Math.cos(a) * r, pz + Math.sin(a) * r, 'car', 120);
      if (!n) continue;
      const node = this.rnd() < 0.5 ? g.edges[n.e * 5] : g.edges[n.e * 5 + 1];
      let deg = 0;
      for (let i = g.adjStart[node]; i < g.adjStart[node + 1]; i++) { const e = g.adj[i] >> 1; if (g.allowed(e, 'car') && g.cls(e) <= 9) deg++; }
      if (deg < 3) continue;
      const x = g.nodes[node * 2], z = g.nodes[node * 2 + 1];
      if (this.list.some((p) => Math.hypot(p.x - x, p.z - z) < 180)) continue;
      if (avoid && avoid.some((q) => Math.hypot(q.x - x, q.z - z) < 40)) continue;
      const mesh = makeVehiclePad(); mesh.position.set(x, 0, z); this.scene.add(mesh);
      const pad = { x, z, mesh, ready: true, cooldown: 0, spin: this.rnd() * 3, shown: 'car' };
      this.list.push(pad);
      return pad;
    }
    return null;
  }
  fill(px, pz, avoid) { for (let i = 0; i < TRAFFIC.pads * 2 && this.list.length < TRAFFIC.pads; i++) this.spawn(px, pz, 80, 700, avoid); }

  // onPick(racer, mode) viene chiamata quando qualcuno prende un mezzo
  update(dt, px, pz, racers, onPick) {
    this.t += dt;
    const tex = padTextures();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (Math.hypot(p.x - px, p.z - pz) > 1100) { this.scene.remove(p.mesh); this.list.splice(i, 1); continue; }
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
    if (this.list.length < TRAFFIC.pads) this.spawn(px, pz, 300, 750);
  }
}
