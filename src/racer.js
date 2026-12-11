// Concorrente (giocatore o bot): fisica arcade, catena di mezzi auto → moto → a piedi, sparo, intelligenza dei bot.
import * as THREE from 'three';
import { VEHICLES, CHAIN, WEAPON, SURFACES } from './config.js';
import { makeWreck, makeVehicleMesh } from './assets.js';
import { spawnBreak } from './breakfx.js';
import { buildProfile, DEFAULT_SEL } from './progression.js';

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Racer {
  static weather = { grip: 1, speed: 1 };
  // profile(mode) -> profilo del mezzo (modello + potenziamenti); di serie i modelli base
  constructor({ id, name, color, isBot, startMode, scene, world, graph, skill = 1, profile }) {
    Object.assign(this, { id, name, color, isBot, scene, world, graph, skill });
    this.profileFn = profile || ((m) => buildProfile(m, DEFAULT_SEL[m]));
    this._profs = {};
    this.isRacer = true;
    this.chain = CHAIN.slice(CHAIN.indexOf(startMode));
    this.chainIdx = 0;
    this.x = 0; this.z = 0; this.h = 0; this.vx = 0; this.vz = 0;
    this.stun = 0; this.invuln = 0; this.cooldown = 0; this.finished = false; this.finishTime = 0;
    this.ctrl = { throttle: 0, brake: 0, steer: 0, handbrake: false, sprint: false, fire: false };
    this.events = [];
    this.wrecks = 0;
    this.ai = { route: null, idx: 0, stuck: 0, reverse: 0, replan: 0, lastProgress: 0, offset: 0 };
    this.setMode(this.chain[0]);
  }
  get mode() { return this.chain[this.chainIdx]; }
  get prof() { return this._profs[this.mode] || (this._profs[this.mode] = this.profileFn(this.mode)); }
  get radius() { return this.prof.radius; }
  get hitR() { return this.prof.hitR; }
  get hitOffs() { return this.prof.hitOffs; }
  get mass() { return this.prof.mass; }
  // quanto è guidabile il mezzo dopo gli incidenti (1 = perfetto)
  get handling() { const p = this.prof; return p.hp === Infinity ? 1 : 0.55 + 0.45 * Math.max(0, this.hp / p.hp); }
  get speed() { return Math.hypot(this.vx, this.vz); }

  setMode(mode) {
    if (this.mesh) this.scene.remove(this.mesh);
    const prof = this._profs[mode] || (this._profs[mode] = this.profileFn(mode));
    this.mesh = makeVehicleMesh(mode, prof.mesh, this.color);
    this.pull = 0; this.crashes = 0;
    this.mesh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(this.mesh);
    this.hp = prof.hp;
    this.ai.route = null;
    this.drifting = false; this.driftT = 0; this.driftTier = 0; this.boost = 0; this.slideT = 0;
  }
  place(x, z, h) { this.x = x; this.z = z; this.h = h; this.vx = this.vz = 0; this.syncMesh(0); this.markSafe(); }

  damage(amount, source) {
    if (this.invuln > 0 || this.finished) return;
    if (this.mode === 'foot') {
      // dopo uno stordimento c'è un attimo di immunità, così non si resta bloccati a terra
      if (amount > 4 && this.stun <= 0 && this.clockAll > (this.stunImmuneUntil || 0)) {
        this.stun = WEAPON.stun * Math.min(1.6, amount / 9);
        this.stunImmuneUntil = this.clockAll + this.stun + 1.5;
        this.events.push({ type: 'stun' });
      }
      return;
    }
    const dmg = amount * this.prof.damageTaken;
    this.hp -= dmg;
    this.dmgLog = this.dmgLog || {};
    this.dmgLog[source || 'wall'] = Math.round((this.dmgLog[source || 'wall'] || 0) + dmg);
    // gli incidenti storcono lo sterzo: il mezzo tira da una parte
    if (dmg > 6) { this.crashes++; this.pull = Math.max(-0.35, Math.min(0.35, this.pull + (Math.random() < 0.5 ? -1 : 1) * dmg / 160)); }
    if (this.hp <= 0) this.wreck(source);
  }
  wreck(source, force) {
    const old = this.mode;
    if (force) this.hp = 0;
    if (this.chainIdx >= this.chain.length - 1) return;
    // animazione di rottura (1 s), poi resta il rottame fermo (auto e moto); i mezzi leggeri spariscono in pezzi
    const ob = old === 'onewheel' ? null : { x: this.x, z: this.z, r: old === 'car' ? 1.9 : 0.7, mesh: null, t: 0 };
    if (ob) this.world.dynamic.push(ob);
    const wx = this.x, wz = this.z, wh = this.h, broken = this.mesh; this.mesh = null;
    spawnBreak(this.scene, broken, old, wx, wz, wh, this.vx, this.vz, () => {
      if (!ob || !this.world.dynamic.includes(ob)) return;
      const w = makeWreck(old, this.color);
      w.position.set(wx, 0, wz); w.rotation.y = -wh;
      this.scene.add(w); ob.mesh = w;
    });
    this.chainIdx++;
    this.wrecks++;
    // esce di lato rispetto al rottame
    this.stepAside(2.6);
    this.vx *= 0.25; this.vz *= 0.25;
    this.setMode(this.mode);
    this.unstick();
    this.invuln = 1.6;
    this.events.push({ type: 'wreck', from: old, to: this.mode });
  }

  // esce di lato dal mezzo: a destra se c'è posto, altrimenti a sinistra, altrimenti resta dov'è
  stepAside(d) {
    const rx = Math.cos(this.h), rz = Math.sin(this.h);
    for (const s of [1, -1]) {
      const x = this.x + rx * d * s, z = this.z + rz * d * s;
      if (this.world.clearSpot(x, z, 0.35) && !this.world.insideBuilding((this.x + x) / 2, (this.z + z) / 2)) { this.x = x; this.z = z; return; }
    }
  }
  // abbandona il mezzo: scende e prosegue a piedi, perdendo questo mezzo e i successivi della catena
  abandon() {
    if (this.mode === 'foot' || this.finished) return false;
    const old = this.mode;
    // il mezzo resta lì, fermo (le moto e i leggeri cadono su un fianco)
    const w = this.mesh; this.mesh = null;
    w.visible = true; w.position.y = 0;
    w.traverse((o) => { if (o !== w && (o.userData.legs || o === w.userData.rider)) o.visible = false; });
    if (old !== 'car') { w.rotation.z = Math.PI / 2 * 0.92; w.position.y = 0.3; }
    this.world.dynamic.push({ x: this.x, z: this.z, r: old === 'car' ? 1.9 : 0.7, mesh: w, t: 0 });
    this.chain = [...this.chain.slice(0, this.chainIdx + 1), 'foot'];
    this.chainIdx++;
    this.stepAside(old === 'car' ? 2.2 : 1.2);
    this.vx *= 0.3; this.vz *= 0.3;
    this.setMode('foot');
    this.unstick();
    this.invuln = 1;
    this.events.push({ type: 'abandon', from: old });
    return true;
  }

  // ---- fisica ----
  update(dt) {
    const p = this.prof, c = this.ctrl;
    this.clockAll = (this.clockAll || 0) + dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    const stunned = this.stun > 0;
    if (stunned) this.stun -= dt;
    const surf = this.world.surface(this.x, this.z);
    this.surf = surf;
    if (surf.water && !(this.sinkT > 0) && !this.finished) { this.sinkT = 1.1; this.events.push({ type: 'splash' }); if (this.drifting) this.endDrift(false); }
    if (this.sinkT > 0) {
      this.sinkT -= dt;
      this.vx *= Math.exp(-4 * dt); this.vz *= Math.exp(-4 * dt);
      this.x += this.vx * dt; this.z += this.vz * dt;
      if (this.sinkT <= 0) this.resurface();
      this.syncMesh(dt);
      return;
    }
    // fondo stradale: velocità, aderenza e sterzo
    const S = SURFACES[surf.surf] || SURFACES[0];
    let mult = surf.road ? S.speed : surf.path ? p.path * S.speed : p.offroad;
    // i mezzi da sterrato (rally, enduro) sentono meno il fondo sconnesso
    const rough = p.rough ?? 1;
    if (rough !== 1 && surf.surf !== 0) mult = Math.min(1, 1 - (1 - mult) * rough);
    let grip = 1 - (1 - S.grip) * rough, turnK = 1 - (1 - S.turn) * rough;
    if (surf.shallow) { this.wet = Math.max(this.wet || 0, 0.4); mult *= 0.7; } // pozza: rallenta e fa slittare, non si affonda
    if (this.wet > 0) grip *= 0.45; // pozzanghera
    grip *= Racer.weather.grip; turnK *= 0.6 + 0.4 * Racer.weather.grip; mult *= Racer.weather.speed; // pioggia, neve, temporale
    if (surf.water) { mult = this.mode === 'foot' ? 0.35 : 0.3; grip = 0.3; if (this.mode !== 'foot') this.damage(14 * dt, 'water'); }
    if (p.rails && (surf.flags & 16)) grip *= p.rails; // binari del tram: moto e onewheel scivolano
    if (this.mode === 'foot') { grip = 1; turnK = 1; mult = surf.water ? 0.35 : 1; }
    // danni: meno sterzo, meno aderenza e il mezzo tira da un lato
    const hand = this.handling;
    turnK *= hand; grip *= 0.6 + 0.4 * hand;
    this.grip = grip; this.turnK = turnK;
    const fx = Math.sin(this.h), fz = -Math.cos(this.h), rx = Math.cos(this.h), rz = Math.sin(this.h);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * rx + this.vz * rz;
    const thr = stunned || this.finished ? 0 : c.throttle, brk = stunned || this.finished ? 0 : c.brake;
    let steer = stunned ? 0 : c.steer;
    if (this.mode !== 'foot' && Math.abs(vf) > 3) steer = clamp(steer + this.pull * (1 - hand) * 2.2, -1, 1);
    // scavalcare (solo a piedi): rallenta un attimo e salta
    this.vault = Math.max(0, (this.vault || 0) - dt);

    if (this.mode === 'foot') {
      const top = (c.sprint ? p.sprint : p.maxSpeed) * mult * (this.vault > 0 ? 0.55 : 1);
      const target = thr > 0 ? top * thr : brk > 0 ? -p.reverse * brk : 0;
      vf += clamp(target - vf, -p.brake * dt, p.accel * dt);
      vl *= Math.exp(-p.grip * dt);
      this.h += steer * p.turn * dt;
    } else {
      // turbo guadagnato con il drift
      this.boost = Math.max(0, (this.boost || 0) - dt);
      const bst = this.boost > 0 ? 1 : 0;
      const vmax = p.maxSpeed * mult * (this.isBot ? this.skill : 1) * (1 + 0.22 * bst);
      if (thr > 0 && vf > -0.5) vf += p.accel * (1 + 0.8 * bst) * thr * Math.max(0, 1 - (vf / vmax) ** 2) * dt * (0.6 + 0.4 * grip);
      if (brk > 0) { if (vf > 0.5) vf -= p.brake * brk * dt * (0.5 + 0.5 * grip); else vf = Math.max(-p.reverse, vf - p.accel * 0.6 * brk * dt); }
      if (thr > 0 && vf < -0.5) vf += p.brake * dt;
      vf -= vf * 0.12 * dt + Math.sign(vf) * Math.min(Math.abs(vf), 0.6 * dt * (thr || brk ? 0 : 1));
      if (vf > vmax) vf -= (vf - vmax) * 2.2 * dt;
      const sp = Math.abs(vf);
      const rate = p.turn * turnK * clamp(sp / 5, 0, 1) * (1 - 0.5 * clamp(sp / p.maxSpeed, 0, 1)) * Math.sign(vf || 1);
      // drift: col freno a mano il retro scivola; lasciandolo l'aderenza torna piano piano,
      // così si può tenere la derivata col gas e controsterzare
      if (c.handbrake && sp > 6) this.slideT = 0.55;
      else this.slideT = Math.max(0, (this.slideT || 0) - dt);
      const slideK = this.slideT / 0.55; // 1 = scivola del tutto
      const latGrip = c.handbrake ? p.drift : p.grip * grip * (1 - slideK) + p.drift * slideK * (thr > 0 ? 1 : 1.6);
      // in derivata lo sterzo serve a dosare l'angolo: controsterzando la coda rientra
      const slipAng = Math.atan2(vl, Math.max(0.1, vf));
      let hTurn = steer * rate * dt * (c.handbrake ? 1.2 : this.drifting ? 1.15 : 1);
      if (this.drifting && Math.abs(slipAng) > 0.9 && Math.sign(hTurn) === -Math.sign(slipAng)) hTurn *= 0.4; // limita il testacoda
      this.h += hTurn;
      // la velocità laterale persa in derivata diventa in parte spinta in avanti (drift arcade)
      const lost = vl * (1 - Math.exp(-latGrip * dt));
      vl -= lost;
      if (slideK > 0 && vf > 3) vf += Math.abs(lost) * (thr > 0 ? 0.7 : 0.35) * slideK;
      if (c.handbrake) vf -= vf * 0.3 * dt;
      // stato del drift e carica del turbo
      this.slip = Math.abs(vl);
      const ang = Math.abs(slipAng);
      const nowDrift = sp > 7 && ang > 0.2 && ang < 1.5 && Math.abs(vl) > 2 && !stunned;
      if (nowDrift) {
        this.drifting = true; this.driftOff = 0;
        this.driftT = (this.driftT || 0) + dt * (thr > 0 || c.handbrake ? 1 : 0.5);
        this.driftTier = this.driftT > 2.0 ? 3 : this.driftT > 1.2 ? 2 : this.driftT > 0.5 ? 1 : 0;
      } else if (this.drifting) {
        this.driftOff = (this.driftOff || 0) + dt;
        if (this.driftOff > 0.25) this.endDrift(true);
      }
    }
    if (stunned || this.finished) { vf *= Math.exp(-3 * dt); vl *= Math.exp(-3 * dt); }
    this.vx = fx * vf + rx * vl; this.vz = fz * vf + rz * vl;
    this.x += this.vx * dt; this.z += this.vz * dt;

    // collisione con edifici e ostacoli
    const hit = this.world.collide(this, this.mode === 'foot' ? 'foot' : 'car');
    if (this.vaultHit && this.mode === 'foot' && !(this.vault > 0)) this.vault = 0.45;
    if (hit) {
      // urto con un angolo: il mezzo ruota un po' (il muso o la coda vengono spinti)
      if (hit.off && this.mode !== 'foot') this.h += clamp(hit.off * ((-Math.cos(this.h)) * hit.nx - Math.sin(this.h) * hit.nz) * 0.05 * hit.depth * 10, -0.08, 0.08);
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) {
        this.vx -= vn * hit.nx * 1.3; this.vz -= vn * hit.nz * 1.3;
        const impact = -vn;
        if (impact > 3) { this.vx *= 0.8; this.vz *= 0.8; }
        if (impact > 9 && this.mode !== 'foot') { this.damage((impact - 9) * 1.8, 'wall'); this.events.push({ type: 'crash', impact }); if (this.drifting) this.endDrift(false); }
      }
    }
    this.guardInside();
    this.syncMesh(dt);
  }

  // ---- mai incastrati dentro gli edifici ----
  // il corpo (fila di cerchi del mezzo attuale) sta in (x, z) senza toccare muri ed edifici e senza finirci dentro?
  fitsAt(x, z, h = this.h) {
    const w = this.world, mode = this.mode === 'foot' ? 'foot' : 'car', r = this.hitR ?? this.radius;
    const fx = Math.sin(h), fz = -Math.cos(h);
    for (const off of this.hitOffs || [0]) {
      const cx = x + fx * off, cz = z + fz * off;
      if (w.insideBuilding(cx, cz) && !this.onRoad(cx, cz)) return false;
      if (w.collideCircle({ x: cx, z: cz, radius: r }, mode, null)) return false;
    }
    return true;
  }
  onRoad(x, z) { const s = this.world.surface(x, z); return s.road || s.path; }
  // dopo un cambio di mezzo (rottura, abbandono, selettore) il mezzo nuovo può essere più lungo o largo e finire nel muro:
  // si cerca il posto libero più vicino attorno, a cerchi sempre più larghi; se non c'è, la strada più vicina
  unstick() {
    if (this.fitsAt(this.x, this.z)) { this.markSafe(); return; }
    for (let d = 0.6; d <= 9; d += 0.6) {
      const n = Math.max(8, Math.round(d * 5));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = this.x + Math.cos(a) * d, z = this.z + Math.sin(a) * d;
        // non si attraversa un edificio per uscire: il punto di mezzo non deve stare dentro
        if (this.world.insideBuilding((this.x + x) / 2, (this.z + z) / 2) && !this.onRoad((this.x + x) / 2, (this.z + z) / 2)) continue;
        if (this.fitsAt(x, z)) { this.x = x; this.z = z; this.markSafe(); return; }
      }
    }
    this.toRoad();
  }
  // rimesso sulla strada più vicina (ultima risorsa)
  toRoad() {
    const n = this.graph && this.graph.nearest(this.x, this.z, this.prof.route || 'car', 500);
    if (n) {
      this.x = n.x; this.z = n.z;
      const p = this.graph.edgePoints(n.e), k = Math.min(n.k * 2, p.length - 4);
      if (k >= 0) { const h = Math.atan2(p[k + 2] - p[k], -(p[k + 3] - p[k + 1])); this.h = Math.cos(h - this.h) < 0 ? h + Math.PI : h; }
    }
    this.vx = this.vz = 0; this.markSafe();
  }
  // dopo essere affondati: mezzo successivo della catena (a piedi resta a piedi), sulla strada più vicina
  resurface() {
    const old = this.mode;
    this.sinkT = 0;
    if (this.chainIdx < this.chain.length - 1) { this.chainIdx++; this.wrecks++; }
    this.setMode(this.mode);
    this.toRoad();
    this.invuln = 2;
    this.events.push({ type: 'sunk', from: old, to: this.mode });
  }
  markSafe() { this.safe = { x: this.x, z: this.z, h: this.h }; }
  // a ogni passo: il mezzo ha attraversato il muro di un edificio (urto troppo forte, spinta di un rottame, cambio di mezzo)
  // oppure è entrato dentro un edificio da un androne uscendo dalla strada che lo attraversa?
  // allora torna all'ultimo posto buono e rimbalza; altrimenti questo diventa il nuovo posto buono
  guardInside() {
    const s = this.safe, w = this.world;
    const inside = w.insideBuilding(this.x, this.z) && !this.onRoad(this.x, this.z);
    const crossed = s && w.crossesBuilding(s.x, s.z, this.x, this.z);
    if (!inside && !crossed) { this.markSafe(); return; }
    if (s && Math.hypot(s.x - this.x, s.z - this.z) < 40) { this.x = s.x; this.z = s.z; this.vx *= -0.3; this.vz *= -0.3; }
    if (!this.fitsAt(this.x, this.z)) this.unstick();
  }

  // fine del drift: se è andato bene (ok) e abbastanza lungo dà il turbo, altrimenti si perde la carica
  endDrift(ok) {
    const tier = this.driftTier || 0, t = this.driftT || 0;
    this.drifting = false; this.driftT = 0; this.driftTier = 0; this.driftOff = 0;
    if (ok && tier > 0) {
      this.boost = [0, 0.9, 1.5, 2.2][tier]; this.boostTier = tier;
      this.events.push({ type: 'boost', tier, time: t });
    } else if (!ok && tier > 0) this.events.push({ type: 'driftfail' });
  }

  syncMesh(dt) {
    const m = this.mesh;
    // sul marciapiede (o fuori strada) si sta 14 cm più in alto del manto stradale
    const wantY = this.surf && !this.surf.road && !this.surf.water ? 0.14 : 0;
    this.yOff = (this.yOff || 0) + (wantY - (this.yOff || 0)) * Math.min(1, dt * 14);
    m.position.set(this.x, this.yOff, this.z);
    m.rotation.y = -this.h;
    const sp = this.speed;
    if (this.mode === 'foot') {
      this.anim = (this.anim || 0) + dt * sp * 1.6;
      const sw = Math.sin(this.anim) * Math.min(0.9, sp / 6);
      const { legs, arms } = m.userData;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw; arms[0].rotation.x = -sw * 0.8;
      arms[1].rotation.x = this.aiming ? -1.45 : sw * 0.8;
      m.rotation.z = this.stun > 0 ? 1.4 : 0;
      m.position.y = this.yOff + (this.stun > 0 ? 0.3 : this.vault > 0 ? Math.sin((this.vault / 0.45) * Math.PI) * 1.3 : 0);
    } else {
      for (const w of m.userData.wheels || []) w.rotation.x -= sp * dt / 0.35;
      // sobbalzo su buche e tombini
      this.bump = Math.max(0, (this.bump || 0) - dt);
      if (this.bump > 0) { m.position.y += Math.sin(this.bump * 40) * this.bump * 0.5; m.rotation.x = Math.sin(this.bump * 30) * this.bump * 0.15; }
      else if (this.mode === 'car') m.rotation.x = 0;
      // luci dei freni
      const tail = m.userData.tail;
      if (tail) tail.emissive.setHex(this.ctrl.brake > 0 || this.ctrl.handbrake ? 0xff2020 : 0x801010);
      if (this.mode === 'moto' || this.mode === 'onewheel') m.rotation.z = clamp(-this.ctrl.steer * sp / (this.mode === 'moto' ? 40 : 22), -0.5, 0.5);
      if (this.mode === 'onewheel') m.rotation.x = clamp((this.ctrl.throttle - this.ctrl.brake) * 0.08, -0.1, 0.1);
    }
    if (this.sinkT > 0) { const s = 1 - this.sinkT / 1.1; m.position.y = -s * s * 2.6; m.rotation.x = s * 0.5; m.rotation.z = s * 0.3; }
    m.visible = !(this.invuln > 0 && Math.floor(this.invuln * 10) % 2 === 0);
  }

  // ---- sparo (solo a piedi) ----
  tryFire(racers, spawnBullet) {
    this.aiming = false;
    if (this.mode !== 'foot' || !this.ctrl.fire || this.stun > 0 || this.finished) return;
    this.aiming = true;
    if (this.cooldown > 0) return;
    this.cooldown = 1 / WEAPON.fireRate;
    const fx = Math.sin(this.h), fz = -Math.cos(this.h);
    let best = null, bestScore = Infinity;
    for (const o of racers) {
      if (o === this || o.finished) continue;
      const dx = o.x - this.x, dz = o.z - this.z, d = Math.hypot(dx, dz);
      if (d > WEAPON.range || d < 0.5) continue;
      const cos = (dx * fx + dz * fz) / d;
      if (cos < Math.cos(WEAPON.aimCone)) continue;
      if (!this.world.lineOfSight(this.x, this.z, o.x, o.z)) continue;
      const score = d * (2 - cos);
      if (score < bestScore) { bestScore = score; best = o; }
    }
    let dx = fx, dz = fz;
    if (best) {
      const d = Math.hypot(best.x - this.x, best.z - this.z), t = d / WEAPON.speed;
      const tx = best.x + best.vx * t, tz = best.z + best.vz * t, L = Math.hypot(tx - this.x, tz - this.z) || 1;
      dx = (tx - this.x) / L; dz = (tz - this.z) / L;
      this.h = Math.atan2(dx, -dz);
    }
    const spread = (Math.random() - 0.5) * 0.04;
    const c = Math.cos(spread), s = Math.sin(spread);
    spawnBullet(this, this.x + dx * 0.8, this.z + dz * 0.8, (dx * c - dz * s) * WEAPON.speed, (dx * s + dz * c) * WEAPON.speed);
  }

  // ---- intelligenza dei bot: guida "umana" ----
  // tiene la destra, frena prima delle curve (spazio di frenata), sterza in modo graduale,
  // sorpassa a sinistra solo se non arriva nessuno di fronte, a piedi dosa lo scatto e cerca i selettori di veicolo
  think(dt, finish, others, pads) {
    const ai = this.ai, c = this.ctrl;
    this.clock = (this.clock || 0) + dt;
    c.throttle = 0; c.brake = 0; c.handbrake = false; c.fire = false;
    if (this.finished) { c.steer = 0; return; }
    const foot = this.mode === 'foot';
    // stamina a piedi: scatta finché ha fiato
    ai.stamina = clamp((ai.stamina ?? 6) + (ai.sprinting ? -dt : dt * 0.6), 0, 6);
    if (ai.stamina <= 0.2) ai.sprinting = false; else if (ai.stamina > 3) ai.sprinting = true;
    c.sprint = foot && ai.sprinting;
    const distFinish = Math.hypot(finish.x - this.x, finish.z - this.z);
    const sp = this.speed;
    const fx = Math.sin(this.h), fz = -Math.cos(this.h);

    // a piedi: se c'è un selettore di veicolo vicino e non è all'indietro, ci va
    let padTarget = null;
    if (foot && pads) {
      let best = Infinity;
      for (const p of pads) {
        if (!p.ready) continue;
        const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
        if (d > 70) continue;
        const toward = ((finish.x - this.x) * dx + (finish.z - this.z) * dz) / ((distFinish || 1) * (d || 1));
        if (toward < -0.3 && d > 15) continue;
        if (d < best && this.world.lineOfSight(this.x, this.z, p.x, p.z)) { best = d; padTarget = p; }
      }
    }

    ai.replan -= dt;
    if (!ai.route || ai.replan < -20) this.plan(finish);
    if (!ai.route) { this.steerSmooth(clamp(this.steerTo(finish.x, finish.z, 0) * 2.4, -1, 1), dt); c.throttle = 1; return; }
    const r = ai.route;
    if (!ai.cum || ai.cumFor !== r) {
      ai.cum = new Float32Array(r.length / 2);
      for (let i = 1; i < ai.cum.length; i++) ai.cum[i] = ai.cum[i - 1] + Math.hypot(r[i * 2] - r[i * 2 - 2], r[i * 2 + 1] - r[i * 2 - 1]);
      ai.cumFor = r;
    }
    // avanzamento sul percorso
    let bestI = ai.idx, bestD = Infinity, bestT = 0;
    for (let i = ai.idx; i < Math.min(r.length - 2, ai.idx + 40); i += 2) {
      const x0 = r[i], z0 = r[i + 1], dx = r[i + 2] - x0, dz = r[i + 3] - z0, L2 = dx * dx + dz * dz || 1;
      const t = clamp(((this.x - x0) * dx + (this.z - z0) * dz) / L2, 0, 1);
      const d = Math.hypot(this.x - x0 - dx * t, this.z - z0 - dz * t);
      if (d < bestD) { bestD = d; bestI = i; bestT = t; }
    }
    ai.idx = bestI;
    if (bestD > 28 && ai.replan < 0 && !padTarget) { this.plan(finish); return; }
    const sNow = ai.cum[bestI / 2] + (ai.cum[bestI / 2 + 1] - ai.cum[bestI / 2]) * bestT;
    const total = ai.cum[ai.cum.length - 1];

    // punto da inseguire, spostato sulla propria corsia (destra) o a sinistra per sorpassare
    const look = (foot ? 3.5 : 5) + sp * 0.42;
    const [tx0, tz0, dxp, dzp] = this.routeAt(Math.min(total, sNow + look));
    const laneRight = { car: 1.7, moto: 1.2, onewheel: 0.4, foot: 0 }[this.mode];

    // velocità: per ogni curva davanti, la velocità che permette di frenare in tempo
    const vmax = foot ? 99 : this.prof.maxSpeed * this.skill;
    let vTarget = vmax;
    if (!foot) {
      const dec = this.prof.brake * 0.5 * (this.grip ?? 1);
      for (let d = 6; d <= 30 + sp * 2.2; d += 6) {
        if (sNow + d > total) break;
        const A = this.routeAt(sNow + d - 7), B = this.routeAt(sNow + d + 7);
        const ang = Math.acos(clamp(A[2] * B[2] + A[3] * B[3], -1, 1));
        const vc = clamp(vmax * (1 - 0.74 * clamp(ang / 1.5, 0, 1)), 6, vmax) * (this.turnK ?? 1);
        vTarget = Math.min(vTarget, Math.sqrt(vc * vc + 2 * dec * Math.max(0, d - 4)));
      }
      const angNow = Math.abs(wrap(Math.atan2(dxp, -dzp) - this.h));
      if (angNow > 0.9) vTarget = Math.min(vTarget, 7);
    }

    // chi c'è davanti nella mia corsia?
    let block = null, blockGap = Infinity;
    const myR = this.hitR;
    for (const o of others) {
      if (o === this || (o.isRacer && o.finished)) continue;
      const dx = o.x - this.x, dz = o.z - this.z, ahead = dx * fx + dz * fz;
      if (ahead < 0 || ahead > 6 + sp * 1.3) continue;
      const lat = dx * fz - dz * fx;
      if (Math.abs(lat) > (o.hitR ?? 1) + myR + 0.5) continue;
      const gap = ahead - (o.radius || 1) - this.prof.length / 2;
      if (gap < blockGap) { blockGap = gap; block = o; }
    }
    let wantOffset = 0;
    if (block && !foot) {
      const vb = (block.vx || 0) * fx + (block.vz || 0) * fz;
      // qualcuno arriva di fronte nella corsia di sorpasso?
      let oncoming = false;
      for (const o of others) {
        if (o === this) continue;
        const dx = o.x - this.x, dz = o.z - this.z, ahead = dx * fx + dz * fz;
        if (ahead < 0 || ahead > 45 + sp) continue;
        const lat = dx * fz - dz * fx;
        if (lat < 1.5 || lat > 6) continue;
        const vo = (o.vx || 0) * fx + (o.vz || 0) * fz;
        if (vo < -2) { oncoming = true; break; }
      }
      if (vb < sp - 1 || vb < vmax * 0.5) {
        if (!oncoming) wantOffset = 3.4;
        else vTarget = Math.min(vTarget, Math.max(0, vb) + Math.max(0, blockGap - 5) * 0.5);
      }
      if (blockGap < 3 && wantOffset === 0) vTarget = Math.min(vTarget, Math.max(0, vb));
    } else if (block && foot) wantOffset = 1.2;
    ai.offset += clamp(wantOffset - ai.offset, -dt * 2.2, dt * 3);
    const off = laneRight - ai.offset; // positivo = a destra del percorso
    let tx = tx0 - dzp * off, tz = tz0 + dxp * off;
    if (distFinish < 45 && this.world.lineOfSight(this.x, this.z, finish.x, finish.z)) { tx = finish.x; tz = finish.z; }
    if (padTarget) { tx = padTarget.x; tz = padTarget.z; }

    // bloccato?
    if (ai.reverse > 0) {
      ai.reverse -= dt; c.brake = 1; c.steer = ai.revSteer; c.sprint = false;
      if (foot) { c.brake = 0; c.throttle = 1; }
      return;
    }
    const vf = this.vx * fx + this.vz * fz;
    const waiting = vTarget < 1.5;
    if (vf < 1.2 && !waiting) ai.stuck += dt; else ai.stuck = Math.max(0, ai.stuck - dt * 2);
    if (ai.stuck > 1.6) {
      this.stats = this.stats || { stuck: 0, warps: 0 }; this.stats.stuck++;
      ai.stuckTimes = (ai.stuckTimes || []).filter((t) => this.clock - t < 12); ai.stuckTimes.push(this.clock);
      // dopo 3 blocchi in 12 s si rimette sul percorso; se il giocatore lo sta guardando da vicino prova ancora un po' a liberarsi da solo
      const seen = Racer.viewer && Racer.viewer !== this && Math.hypot(Racer.viewer.x - this.x, Racer.viewer.z - this.z) < 45;
      if (ai.stuckTimes.length >= (seen ? 5 : 3)) {
        const [nx, nz] = this.pointAhead(ai.idx, 14);
        const [ax, az] = this.pointAhead(ai.idx, 20);
        this.place(nx, nz, Math.atan2(ax - nx, -(az - nz)));
        this.invuln = 1.5; ai.stuckTimes = []; ai.stuck = 0; this.stats.warps++;
        this.events.push({ type: 'warp' });
        return;
      }
      ai.stuck = 0; ai.reverse = foot ? 0.5 : 1.1; ai.revSteer = -Math.sign(this.steerTo(tx, tz, 0)) || 1; ai.replan = Math.min(ai.replan, 0); return;
    }

    // sterzo graduale con un pizzico di imprecisione umana
    const ang = this.steerTo(tx, tz, 0);
    const wobble = Math.sin(this.clock * 1.7 + this.id * 3) * 0.4 * (1.05 - this.skill);
    // modalità Caos: sbandate improvvise, colpi di freno a mano e cambi di corsia a caso
    let chaosSteer = 0;
    const chaosOn = Racer.chaos && (this.mode === 'car' || this.mode === 'moto');
    if (chaosOn) {
      ai.chaosT = (ai.chaosT ?? 1 + Math.random() * 3) - dt;
      if (ai.chaosT <= 0) { ai.chaosT = 1.5 + Math.random() * 4; ai.chaosKind = Math.floor(Math.random() * 4); ai.chaosDur = 0.4 + Math.random() * 0.9; ai.chaosDir = Math.random() < 0.5 ? -1 : 1; }
      if (ai.chaosDur > 0) {
        ai.chaosDur -= dt;
        if (ai.chaosKind === 0) chaosSteer = ai.chaosDir * 0.55; // sbandata
        else if (ai.chaosKind === 1 && sp > 9) c.handbrake = true; // derapata
        else if (ai.chaosKind === 2) ai.offset += ai.chaosDir * dt * 4; // cambia corsia di colpo
      }
      chaosSteer += Math.sin(this.clock * 3.1 + this.id) * 0.18;
    }
    this.steerSmooth(clamp(ang * 2.4, -1, 1) + (foot ? 0 : wobble + chaosSteer), dt);
    // gas e freno dosati
    if (sp < vTarget - 0.5) c.throttle = clamp((vTarget - sp) / 4, 0.35, 1);
    else if (sp > vTarget + 1.5) c.brake = clamp((sp - vTarget) / 6, 0.3, 1);
    if (!foot && Math.abs(ang) > 1.3 && sp > 8) { c.throttle = 0; c.brake = 1; }
    if (chaosOn && ai.chaosKind === 3 && ai.chaosDur > 0) { c.throttle = 0; c.brake = 0.8; } // frenata a caso

    // spara se a piedi e c'è un bersaglio davanti in classifica
    if (foot) {
      for (const o of others) {
        if (!o.isRacer || o === this || o.finished) continue;
        const d = Math.hypot(o.x - this.x, o.z - this.z);
        const ahead = Math.hypot(o.x - finish.x, o.z - finish.z) < distFinish + 10;
        if (d < 35 && ahead) { const a = Math.abs(wrap(Math.atan2(o.x - this.x, -(o.z - this.z)) - this.h)); if (a < 0.5) { c.fire = (this.clock % 2) < 0.9; break; } }
      }
    }
  }
  steerSmooth(want, dt) {
    const ai = this.ai;
    ai.steerS = (ai.steerS || 0) + clamp(want - (ai.steerS || 0), -dt * 5, dt * 5);
    this.ctrl.steer = clamp(ai.steerS, -1, 1);
  }
  // punto e direzione del percorso alla distanza s dall'inizio
  routeAt(s) {
    const r = this.ai.route, cum = this.ai.cum;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const L = (cum[hi] - cum[lo]) || 1, t = clamp((s - cum[lo]) / L, 0, 1);
    const dx = (r[hi * 2] - r[lo * 2]) / L, dz = (r[hi * 2 + 1] - r[lo * 2 + 1]) / L;
    return [r[lo * 2] + (r[hi * 2] - r[lo * 2]) * t, r[lo * 2 + 1] + (r[hi * 2 + 1] - r[lo * 2 + 1]) * t, dx, dz];
  }
  // modalità "Cambio mezzo": si passa al modello indicato (qualunque, anche non comprato), senza fermarsi.
  // La catena riparte da quel mezzo; i mezzi dopo nella catena restano quelli di sempre.
  swapTo(mode, id) {
    const base = this.baseProfileFn || (this.baseProfileFn = this.profileFn);
    this.profileFn = (m) => (m === mode ? buildProfile(m, id) : base(m));
    this._profs = {};
    const sp = this.speed, fx = Math.sin(this.h), fz = -Math.cos(this.h);
    this.chain = CHAIN.slice(CHAIN.indexOf(mode));
    this.chainIdx = 0;
    this.setMode(mode);
    this.unstick();
    // si riparte con metà della velocità, nella direzione del muso
    const v = Math.min(sp, this.prof.maxSpeed) * 0.5; this.vx = fx * v; this.vz = fz * v;
    this.invuln = 1; this.vault = 0; this.sinkT = 0;
    this.events.push({ type: 'swap', to: mode, id });
  }
  // prende un veicolo da un selettore: la catena riparte da quel mezzo
  takeVehicle(mode) {
    this.chain = CHAIN.slice(CHAIN.indexOf(mode));
    this.chainIdx = 0;
    this.setMode(mode);
    this.unstick();
    this.invuln = 1.2; this.vault = 0;
    this.events.push({ type: 'pickup', to: mode });
  }
  steerTo(tx, tz, gain) {
    const want = Math.atan2(tx - this.x, -(tz - this.z));
    const d = wrap(want - this.h);
    if (gain) this.ctrl.steer = clamp(d * 2.6, -1, 1);
    return d;
  }
  pointAhead(i0, dist) {
    const r = this.ai.route; let acc = 0;
    for (let i = i0 + 2; i < r.length; i += 2) { acc += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); if (acc >= dist) return [r[i], r[i + 1]]; }
    return [r[r.length - 2], r[r.length - 1]];
  }
  plan(finish) {
    const mode = this.prof.route;
    const route = this.graph.route(this.x, this.z, finish.x, finish.z, mode, { jitter: Racer.chaos ? 0.7 : 0.25, seed: this.id * 7 + this.wrecks + (Racer.chaos ? (this.chaosSeed ??= (Math.random() * 1000) | 0) : 0) });
    this.ai.route = route; this.ai.idx = 0; this.ai.replan = 3;
  }
}

function segDist(x, z, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1;
  let t = ((x - x0) * dx + (z - z0) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
}
