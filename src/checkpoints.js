// Posti di blocco delle forze dell'ordine: pochi, agli incroci con semaforo lungo il percorso.
// Se il giocatore passa col rosso mentre un posto di blocco lo vede, prende una multa (una sola per posto di blocco a gara).
import * as THREE from 'three';
import { makePoliceCar, makePerson, makeCone } from './assets.js';

export class Checkpoints {
  constructor(scene, world, signals) {
    Object.assign(this, { scene, world, signals });
    this.list = [];
  }
  clear() { for (const c of this.list) this.scene.remove(c.mesh); this.list = []; this.world.dynamic = this.world.dynamic.filter((d) => !d.checkpoint); }

  // sceglie fino a n incroci con semaforo tra partenza e arrivo (o intorno al punto in Esplora), distanti tra loro
  place(sx, sz, fx, fz, n = 2, seed = 1) {
    this.clear();
    let s = (seed >>> 0) || 1;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const dx = fx - sx, dz = fz - sz, L = Math.hypot(dx, dz) || 1;
    const cands = [];
    for (const j of this.signals.junctions.values()) {
      const t = ((j.x - sx) * dx + (j.z - sz) * dz) / (L * L);
      const lat = Math.abs(((j.x - sx) * dz - (j.z - sz) * dx) / L);
      if (L > 50 ? (t > 0.15 && t < 0.85 && lat < 260) : Math.hypot(j.x - sx, j.z - sz) < 900 && Math.hypot(j.x - sx, j.z - sz) > 150) cands.push(j);
    }
    for (let k = cands.length - 1; k > 0; k--) { const i = Math.floor(rnd() * (k + 1)); [cands[k], cands[i]] = [cands[i], cands[k]]; }
    for (const j of cands) {
      if (this.list.length >= n) break;
      if (this.list.some((c) => Math.hypot(c.j.x - j.x, c.j.z - j.z) < 450)) continue;
      const spot = this.spotNear(j);
      if (!spot) continue;
      const mesh = this.build(spot);
      this.scene.add(mesh);
      // la volante ferma è un ostacolo (a piedi si scavalca)
      const fx = Math.sin(spot.h), fz = -Math.cos(spot.h);
      for (const o of [-1.2, 1.2]) this.world.dynamic.push({ x: spot.x + fx * o, z: spot.z + fz * o, r: 1.0, checkpoint: true });
      this.list.push({ j, x: spot.x, z: spot.z, mesh, fined: false, was: Infinity });
    }
  }
  // un angolo libero dell'incrocio dove parcheggiare la volante
  spotNear(j) {
    for (let k = 0; k < 8; k++) {
      const a = j.axis + Math.PI / 4 + (k * Math.PI) / 2 + (k >= 4 ? 0.3 : 0), r = k >= 4 ? 13 : 10;
      const x = j.x + Math.sin(a) * r, z = j.z - Math.cos(a) * r;
      if (this.world.clearSpot(x, z, 2.4)) return { x, z, h: a + Math.PI / 2 };
    }
    return null;
  }
  build(sp) {
    const g = new THREE.Group();
    const car = makePoliceCar(); car.rotation.y = -sp.h; g.add(car);
    const fx = Math.sin(sp.h), fz = -Math.cos(sp.h), rx = Math.cos(sp.h), rz = Math.sin(sp.h);
    const cop = makePerson(0x1d2f55, false, true); cop.position.set(rx * 1.8 + fx * 0.5, 0, rz * 1.8 + fz * 0.5); cop.rotation.y = -sp.h + Math.PI / 2; g.add(cop);
    // paletta in mano
    const sign = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), new THREE.MeshBasicMaterial({ color: 0xff3030, side: THREE.DoubleSide }));
    sign.position.set(0, 0.1, -0.2); cop.userData.arms[1].add(sign); cop.userData.arms[1].rotation.x = -1.2;
    for (const o of [-1, 1]) { const c = makeCone(); c.position.set(fx * o * 3.4 + rx * 1.2, 0, fz * o * 3.4 + rz * 1.2); g.add(c); }
    g.position.set(sp.x, 0, sp.z);
    g.userData.car = car;
    return g;
  }
  // controlla il giocatore: restituisce il posto di blocco che lo multa (o null)
  update(p) {
    if (!p || p.mode === 'foot') { for (const c of this.list) c.was = Infinity; return null; }
    let fine = null;
    for (const c of this.list) {
      const d = Math.hypot(p.x - c.j.x, p.z - c.j.z);
      // entra nel centro dell'incrocio provenendo da fuori
      if (d < 7 && c.was >= 7 && !c.fined && p.speed > 3) {
        const ang = Math.atan2(p.vx, -p.vz);
        // la direzione da cui arriva si confronta con il semaforo di quell'incrocio
        const st = this.signals.state(c.j, ang);
        const seen = Math.hypot(c.x - c.j.x, c.z - c.j.z) < 40;
        if (st === 'red' && seen) { c.fined = true; fine = c; }
      }
      c.was = d;
    }
    return fine;
  }
}
