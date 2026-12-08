// Effetti sulla strada: segni delle gomme, fumo, polvere, schizzi, fiammate del turbo
// e insidie dell'asfalto milanese (buche, pozzanghere, tombini) che si trovano lungo le strade.
import * as THREE from 'three';

const SKIDS = 900, PARTS = 160;

function softTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// colori e comportamento delle particelle
const KINDS = {
  smoke: { color: 0xdedede, life: 1.1, grow: 2.6, size: 0.9, opacity: 0.5, rise: 0.8 },
  dust: { color: 0xb59a6e, life: 0.9, grow: 2.2, size: 0.8, opacity: 0.55, rise: 0.5 },
  splash: { color: 0xcfe6ff, life: 0.45, grow: 1.2, size: 0.45, opacity: 0.8, rise: 0, gravity: 14 },
  flame: { color: 0x40c8ff, life: 0.22, grow: -1.2, size: 0.55, opacity: 0.95, rise: 0 },
  flame2: { color: 0xff8a2a, life: 0.25, grow: -1, size: 0.6, opacity: 0.95, rise: 0 },
  flame3: { color: 0xc77dff, life: 0.28, grow: -1, size: 0.7, opacity: 0.95, rise: 0 },
  debris: { color: 0x3a3a3a, life: 0.6, grow: 0, size: 0.18, opacity: 1, rise: 0, gravity: 18 },
};

export class RoadFx {
  constructor(scene, graph) {
    this.scene = scene; this.graph = graph;
    // segni delle gomme: un unico InstancedMesh usato come buffer circolare
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.skids = new THREE.InstancedMesh(geo, this.skidMat, SKIDS);
    this.skids.frustumCulled = false; this.skids.count = 0; this.skidNext = 0;
    scene.add(this.skids);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._up = new THREE.Vector3(0, 1, 0); this._c = new THREE.Color();
    // particelle: sprite riusati
    const tex = softTexture();
    this.parts = [];
    for (let i = 0; i < PARTS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      s.visible = false; scene.add(s);
      this.parts.push({ s, life: 0, max: 1, k: null, vx: 0, vy: 0, vz: 0 });
    }
    this.pi = 0;
    this.hazards = []; this.seed = 5;
    this.tracks = new Map(); // ultimo punto delle gomme per ogni mezzo
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  clear() {
    this.skids.count = 0; this.skidNext = 0; this.tracks.clear();
    for (const p of this.parts) { p.life = 0; p.s.visible = false; }
    for (const h of this.hazards) this.scene.remove(h.mesh);
    this.hazards = [];
  }

  skid(x0, z0, x1, z1, y, w, color) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
    if (L < 0.05 || L > 3) return;
    const i = this.skidNext; this.skidNext = (i + 1) % SKIDS;
    this.skids.count = Math.max(this.skids.count, i + 1);
    this._q.setFromAxisAngle(this._up, Math.atan2(dx, dz));
    this._p.set((x0 + x1) / 2, y, (z0 + z1) / 2); this._s.set(w, 1, L + 0.05);
    this._m.compose(this._p, this._q, this._s);
    this.skids.setMatrixAt(i, this._m);
    this.skids.setColorAt(i, this._c.setHex(color ?? 0x111111));
    this.skids.instanceMatrix.needsUpdate = true;
    if (this.skids.instanceColor) this.skids.instanceColor.needsUpdate = true;
  }

  emit(kind, x, y, z, vx = 0, vy = 0, vz = 0) {
    const p = this.parts[this.pi]; this.pi = (this.pi + 1) % PARTS;
    const K = KINDS[kind];
    p.k = K; p.life = p.max = K.life * (0.8 + Math.random() * 0.4);
    p.vx = vx + (Math.random() - 0.5) * 1.2; p.vy = vy + K.rise; p.vz = vz + (Math.random() - 0.5) * 1.2;
    p.s.position.set(x, y, z); p.s.material.color.setHex(K.color); p.s.material.opacity = K.opacity;
    p.s.scale.setScalar(K.size); p.s.visible = true;
  }

  // effetti di un mezzo in movimento; chiamata ogni fotogramma per i concorrenti vicini
  racer(r, dt) {
    if (r.mode === 'foot') { this.tracks.delete(r); return; }
    const p = r.prof, fx = Math.sin(r.h), fz = -Math.cos(r.h), rx = Math.cos(r.h), rz = Math.sin(r.h);
    const sp = r.speed, surf = r.surf || {}, y = surf.road || surf.path ? 0.14 : 0.06;
    const vf = r.vx * fx + r.vz * fz;
    const hardBrake = r.ctrl.brake > 0.5 && vf > 11;
    const sliding = r.drifting || (r.ctrl.handbrake && sp > 5) || hardBrake || (r.slip || 0) > 3;
    const soft = surf.water || surf.surf === 3 || surf.surf === 4 || surf.surf === 'off';
    // ruote posteriori (auto: due tracce; moto e leggeri: una)
    const back = p.length * (r.mode === 'car' ? 0.32 : 0.4);
    const wheels = r.mode === 'car' ? [-p.width * 0.42, p.width * 0.42] : [0];
    const pts = wheels.map((o) => [r.x - fx * back + rx * o, r.z - fz * back + rz * o]);
    const last = this.tracks.get(r);
    if (sliding && sp > 3 && !surf.water) {
      if (last && last.length === pts.length) for (let i = 0; i < pts.length; i++) this.skid(last[i][0], last[i][1], pts[i][0], pts[i][1], y, r.mode === 'car' ? 0.26 : 0.14, soft ? 0x5a4630 : 0x111111);
      this.tracks.set(r, pts);
      const kind = soft ? 'dust' : 'smoke';
      if (Math.random() < dt * (r.mode === 'car' ? 26 : 14)) {
        const w = pts[(Math.random() * pts.length) | 0];
        this.emit(kind, w[0], y + 0.3, w[1], -r.vx * 0.15, 0, -r.vz * 0.15);
      }
    } else this.tracks.delete(r);
    // polvere e schizzi anche senza sbandare
    if (sp > 8 && (surf.surf === 3 || surf.surf === 4 || surf.surf === 'off') && Math.random() < dt * 10) this.emit('dust', pts[0][0], y + 0.3, pts[0][1], -r.vx * 0.1, 0, -r.vz * 0.1);
    if ((surf.water || r.wet > 0) && sp > 3 && Math.random() < dt * 30) {
      const w = pts[(Math.random() * pts.length) | 0];
      this.emit('splash', w[0] + rx * (Math.random() - 0.5), y + 0.2, w[1] + rz * (Math.random() - 0.5), rx * (Math.random() - 0.5) * 6, 3 + Math.random() * 3, rz * (Math.random() - 0.5) * 6);
    }
    // turbo da drift: fiammata dallo scarico, colore secondo il livello
    if (r.boost > 0 && Math.random() < dt * 40) {
      const kind = r.boostTier >= 3 ? 'flame3' : r.boostTier === 2 ? 'flame2' : 'flame';
      this.emit(kind, r.x - fx * (p.length / 2 + 0.2), y + 0.55, r.z - fz * (p.length / 2 + 0.2), -fx * 6, 0, -fz * 6);
    }
  }

  update(dt) {
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      const K = p.k, t = 1 - p.life / p.max;
      p.vy -= (K.gravity || 0) * dt;
      p.s.position.x += p.vx * dt; p.s.position.y = Math.max(0.05, p.s.position.y + p.vy * dt); p.s.position.z += p.vz * dt;
      p.vx *= 1 - dt * 2; p.vz *= 1 - dt * 2;
      p.s.scale.setScalar(Math.max(0.05, K.size * (1 + K.grow * t)));
      p.s.material.opacity = K.opacity * (1 - t);
    }
  }

  // ---- insidie della strada ----
  // buche (sobbalzo, rallenta, danneggia i mezzi leggeri), pozzanghere (si scivola), tombini (piccolo sobbalzo)
  spawnHazard(px, pz) {
    const g = this.graph;
    for (let t = 0; t < 8; t++) {
      const a = this.rnd() * Math.PI * 2, rr = 40 + this.rnd() * 420;
      const n = g.nearest(px + Math.cos(a) * rr, pz + Math.sin(a) * rr, 'car', 80);
      if (!n) continue;
      const pts = g.edgePoints(n.e), k = n.k * 2;
      const dx = pts[k + 2] - pts[k], dz = pts[k + 3] - pts[k + 1], L = Math.hypot(dx, dz) || 1;
      const lat = (this.rnd() - 0.5) * 3;
      const x = n.x - dz / L * lat, z = n.z + dx / L * lat;
      if (this.hazards.some((h) => Math.hypot(h.x - x, h.z - z) < 25)) continue;
      const roll = this.rnd();
      const kind = roll < 0.4 ? 'pothole' : roll < 0.78 ? 'puddle' : 'manhole';
      const r = kind === 'puddle' ? 1.6 + this.rnd() * 1.6 : kind === 'pothole' ? 0.55 + this.rnd() * 0.3 : 0.45;
      const mesh = hazardMesh(kind, r);
      mesh.position.set(x, 0.142, z); mesh.rotation.y = this.rnd() * 6;
      this.scene.add(mesh);
      this.hazards.push({ x, z, r, kind, mesh });
      return;
    }
  }
  // schermo diviso: punti di riferimento (tutti i giocatori umani). Senza, vale solo il giocatore 1
  pts(px, pz) { return this.anchors && this.anchors.length ? this.anchors : [{ x: px, z: pz }]; }
  dist(x, z, px = this.px, pz = this.pz) { let d = Infinity; for (const a of this.pts(px, pz)) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d; }
  pick(px, pz) { const l = this.pts(px, pz); this.turn = ((this.turn || 0) + 1) % l.length; return l[this.turn]; }
  updateHazards(px, pz, count = 70) {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (this.dist(h.x, h.z, px, pz) > 560) { this.scene.remove(h.mesh); this.hazards.splice(i, 1); }
    }
    for (let i = 0; i < 3 && this.hazards.length < count * this.pts(px, pz).length; i++) { const a = this.pick(px, pz); this.spawnHazard(a.x, a.z); }
  }
  // effetto delle insidie su un concorrente; restituisce il tipo colpito (per HUD e statistiche)
  applyHazards(r, dt) {
    r.wet = Math.max(0, (r.wet || 0) - dt);
    r.bumpCd = Math.max(0, (r.bumpCd || 0) - dt);
    if (r.mode === 'foot') return null;
    let hit = null;
    for (const h of this.hazards) {
      const d = Math.hypot(h.x - r.x, h.z - r.z);
      if (d > h.r + r.prof.width * 0.4) continue;
      if (h.kind === 'puddle') { if (r.speed > 4) r.wet = 0.7; continue; }
      if (r.bumpCd > 0 || r.speed < 4) continue;
      r.bumpCd = 0.5;
      const light = r.mode === 'onewheel';
      const k = h.kind === 'pothole' ? (light ? 0.6 : 0.88) : 0.96;
      r.vx *= k; r.vz *= k;
      r.bump = h.kind === 'pothole' ? 0.3 : 0.15;
      if (h.kind === 'pothole') {
        r.damage(light ? 7 : r.mode === 'moto' ? 4 : 2.5, 'buca');
        if (light && r.speed > 9 && !r.isBot) r.stun = Math.max(r.stun, 0.4);
        for (let i = 0; i < 5; i++) this.emit('debris', h.x, 0.2, h.z, (Math.random() - 0.5) * 4, 3 + Math.random() * 3, (Math.random() - 0.5) * 4);
      }
      hit = h.kind;
    }
    return hit;
  }
}

function hazardMesh(kind, r) {
  const g = new THREE.Group();
  if (kind === 'puddle') {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 18), new THREE.MeshLambertMaterial({ color: 0x5f7487, emissive: 0x1d2a36, transparent: true, opacity: 0.85, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.scale.set(r, r * (0.55 + Math.random() * 0.3), 1); g.add(m);
  } else if (kind === 'pothole') {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 9), new THREE.MeshLambertMaterial({ color: 0x1e1d1b }));
    m.rotation.x = -Math.PI / 2; g.add(m);
    const rim = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.18, 9), new THREE.MeshLambertMaterial({ color: 0x55524c }));
    rim.rotation.x = -Math.PI / 2; rim.position.y = 0.005; g.add(rim);
  } else {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 16), new THREE.MeshLambertMaterial({ color: 0x3b3e42 }));
    m.rotation.x = -Math.PI / 2; g.add(m);
    for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.6, 0.04), new THREE.MeshBasicMaterial({ color: 0x2a2c2f })); b.rotation.x = -Math.PI / 2; b.position.set(0, 0.004, i * r * 0.3); g.add(b); }
  }
  return g;
}
