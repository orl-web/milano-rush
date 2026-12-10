// Meteo: sereno, pioggia, neve o temporale coi fulmini. Si sceglie prima della gara.
// Gocce e fiocchi stanno in una scatola che segue la telecamera (un solo draw call); il cielo si scurisce,
// la nebbia si avvicina, le strade fanno meno presa e coi fulmini il cielo lampeggia e tuona.
import * as THREE from 'three';
import { glowTexture } from './citylights.js';

// presa delle gomme, velocità massima, nebbia (frazione della distanza), luce del sole, tinta e forza del grigio del cielo
export const WEATHER = {
  clear: { name: 'Sereno', grip: 1, speed: 1, fog: 1, sun: 1, sky: 0x000000, mix: 0 },
  rain: { name: 'Pioggia', grip: 0.78, speed: 0.95, fog: 0.6, sun: 0.45, sky: 0x6c7480, mix: 0.6, drops: 2600 },
  snow: { name: 'Neve', grip: 0.6, speed: 0.88, fog: 0.5, sun: 0.6, sky: 0xc9ced6, mix: 0.65, flakes: 2400 },
  storm: { name: 'Temporale', grip: 0.7, speed: 0.92, fog: 0.42, sun: 0.25, sky: 0x3a404a, mix: 0.75, drops: 4200 },
};
const BOX = 70, TOP = 38;

export function pickWeather(v) {
  if (v === 'random') { const k = Object.keys(WEATHER); return k[(Math.random() * k.length) | 0]; }
  return WEATHER[v] ? v : 'clear';
}

export class Weather {
  constructor(scene) {
    this.scene = scene; this.kind = 'clear'; this.flash = 0; this.nextBolt = 5; this.tmp = new THREE.Color();
    // pioggia: trattini (segmenti) che cadono veloci
    const nR = 4200;
    this.rainPos = new Float32Array(nR * 6);
    this.rainGeo = new THREE.BufferGeometry(); this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.55, depthWrite: false }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    this.rainSeed = new Float32Array(nR * 3);
    for (let i = 0; i < nR; i++) { this.rainSeed[i * 3] = Math.random() * BOX; this.rainSeed[i * 3 + 1] = Math.random() * TOP; this.rainSeed[i * 3 + 2] = Math.random() * BOX; }
    // neve: fiocchi tondi che scendono piano e ondeggiano
    const nS = 2400;
    this.snowPos = new Float32Array(nS * 3); this.snowSeed = new Float32Array(nS * 4);
    for (let i = 0; i < nS; i++) { this.snowSeed[i * 4] = Math.random() * BOX; this.snowSeed[i * 4 + 1] = Math.random() * TOP; this.snowSeed[i * 4 + 2] = Math.random() * BOX; this.snowSeed[i * 4 + 3] = Math.random() * 6.28; }
    this.snowGeo = new THREE.BufferGeometry(); this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snow = new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ map: glowTexture(0.2), color: 0xffffff, size: 0.35, transparent: true, depthWrite: false }));
    this.snow.frustumCulled = false; this.snow.visible = false;
    scene.add(this.rain, this.snow);
    this.t = 0;
  }
  set(kind, world, ground) {
    this.kind = WEATHER[kind] ? kind : 'clear';
    const w = WEATHER[this.kind];
    this.rain.visible = !!w.drops; this.snow.visible = !!w.flakes;
    this.nRain = w.drops || 0; this.nSnow = w.flakes || 0;
    this.rainGeo.setDrawRange(0, this.nRain * 2); this.snowGeo.setDrawRange(0, this.nSnow);
    // neve: tetti e prati imbiancati
    const snowy = this.kind === 'snow';
    if (world) for (const m of [world.mat.roof]) { if (m.emissive) { m.emissive.setHex(snowy ? 0x8a8e94 : 0x000000); m.needsUpdate = true; } }
    if (ground) ground.material.color.setHex(snowy ? 0xe6e9ee : 0x9d9a92);
    this.flash = 0; this.nextBolt = 3 + Math.random() * 4;
  }
  get cfg() { return WEATHER[this.kind]; }
  // dopo applyClock: cielo più grigio, nebbia più vicina, sole più debole; coi fulmini un lampo bianco
  atmosphere(scene, sun, hemi, fogFar) {
    const w = this.cfg;
    if (w.mix) { this.tmp.setHex(w.sky); scene.background.lerp(this.tmp, w.mix); scene.fog.color.copy(scene.background); }
    sun.intensity *= w.sun; hemi.intensity *= 0.6 + 0.4 * w.sun;
    scene.fog.far = fogFar * w.fog; scene.fog.near = Math.min(scene.fog.near, scene.fog.far * 0.3);
    if (this.flash > 0) {
      const f = Math.min(1, this.flash * 6);
      this.tmp.setHex(0xdfe6ff); scene.background.lerp(this.tmp, f * 0.8); scene.fog.color.copy(scene.background);
      hemi.intensity += f * 2.4;
    }
  }
  update(dt, cam) {
    this.t += dt;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    const wrapC = (v, c) => c - BOX / 2 + (((v - c + BOX / 2) % BOX) + BOX) % BOX;
    if (this.nRain) {
      const fall = this.kind === 'storm' ? 34 : 26, slant = this.kind === 'storm' ? 0.18 : 0.06, len = this.kind === 'storm' ? 1.1 : 0.8;
      const P = this.rainPos, S = this.rainSeed;
      for (let i = 0; i < this.nRain; i++) {
        let y = S[i * 3 + 1] - fall * dt; if (y < 0) y += TOP; S[i * 3 + 1] = y;
        const x = wrapC(S[i * 3] + slant * y, cx), z = wrapC(S[i * 3 + 2], cz), yy = cy - TOP * 0.4 + y;
        P[i * 6] = x; P[i * 6 + 1] = yy; P[i * 6 + 2] = z; P[i * 6 + 3] = x - slant * len; P[i * 6 + 4] = yy + len; P[i * 6 + 5] = z;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }
    if (this.nSnow) {
      const P = this.snowPos, S = this.snowSeed;
      for (let i = 0; i < this.nSnow; i++) {
        let y = S[i * 4 + 1] - 1.6 * dt; if (y < 0) y += TOP; S[i * 4 + 1] = y;
        const ph = S[i * 4 + 3] + this.t * 0.9;
        P[i * 3] = wrapC(S[i * 4] + Math.sin(ph) * 0.8, cx); P[i * 3 + 1] = cy - TOP * 0.4 + y; P[i * 3 + 2] = wrapC(S[i * 4 + 2] + Math.cos(ph * 0.7) * 0.8, cz);
      }
      this.snowGeo.attributes.position.needsUpdate = true;
    }
    // fulmini: ogni 4-11 s un lampo doppio, poi il tuono
    if (this.kind === 'storm') {
      this.flash = Math.max(0, this.flash - dt);
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.flash = 0.22; this.nextBolt = 4 + Math.random() * 7;
        setTimeout(() => { if (this.kind === 'storm') this.flash = 0.15; }, 160);
        setTimeout(() => this.thunder(), 400 + Math.random() * 1800);
      }
    }
  }
  // tuono: rumore filtrato basso che rimbomba (Web Audio, niente file da scaricare)
  thunder() {
    try {
      const ac = this.ac || (this.ac = new (window.AudioContext || window.webkitAudioContext)());
      if (ac.state === 'suspended') ac.resume();
      const len = 2.6, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      const src = ac.createBufferSource(); src.buffer = buf;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      const g = ac.createGain(), t = ac.currentTime;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(lp).connect(g).connect(ac.destination); src.start();
    } catch { /* niente audio: pazienza */ }
  }
}
