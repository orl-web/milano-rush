// Mappa della città: strade vere, gare sbloccate e nebbia sulle zone non ancora scoperte.
// Il progresso (gare sbloccate, record, zone scoperte) resta salvato nel browser.
import { RACES, project, CITY, TEST_ALL } from './config.js';
import { LANDMARKS } from './landmarks.js';

const KEY = 'milanorush-progress-v1';
const FOG_N = 192;
// Riquadro del Comune di Milano (coordinate di gioco, metri) su cui è ancorata la griglia della nebbia.
// Sono i confini della vecchia mappa di sola Milano: restano fissi anche ora che la mappa comprende
// l'hinterland, così le zone già scoperte salvate dai giocatori restano al loro posto e la
// percentuale «città scoperta» misura solo Milano. Fuori da questo riquadro non c'è nebbia.
const MILANO = { minx: -12153.900390625, minz: -8755.900390625, maxx: 7415.89990234375, maxz: 9346.2998046875 };
// lato massimo dell'immagine delle strade principali dell'hinterland (memoria contenuta sui telefoni)
const OUTER_MAX = 2048;

export class Progress {
  constructor() {
    this.data = { unlocked: ['arco-duomo'], best: {}, fog: null };
    try { const raw = localStorage.getItem(KEY); if (raw) Object.assign(this.data, JSON.parse(raw)); } catch { /* niente salvataggio disponibile */ }
    this.fog = new Uint8Array(FOG_N * FOG_N);
    if (this.data.fog) { try { const bin = atob(this.data.fog); for (let i = 0; i < bin.length && i < this.fog.length; i++) this.fog[i] = bin.charCodeAt(i); } catch { /* ignora */ } }
    this.dirty = false;
  }
  // carriera e nebbia sono di Milano: nelle altre città tutte le gare sono aperte e non si sblocca niente
  isUnlocked(id) { return TEST_ALL || CITY !== 'milano' || this.data.unlocked.includes(id); }
  unlock(id) { if (CITY !== 'milano') return false; if (!this.isUnlocked(id)) { this.data.unlocked.push(id); this.save(); return true; } return false; }
  setBest(id, t) { if (!this.data.best[id] || t < this.data.best[id]) { this.data.best[id] = t; this.save(); return true; } return false; }
  save() {
    let bin = ''; for (let i = 0; i < this.fog.length; i++) bin += String.fromCharCode(this.fog[i]);
    this.data.fog = btoa(bin);
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignora */ }
    this.dirty = false;
  }
}

export class CityMap {
  constructor(graph, progress) {
    this.graph = graph; this.progress = progress;
    let minx = Infinity, minz = Infinity, maxx = -Infinity, maxz = -Infinity;
    const n = graph.nodes;
    for (let i = 0; i < n.length; i += 2) { minx = Math.min(minx, n[i]); maxx = Math.max(maxx, n[i]); minz = Math.min(minz, n[i + 1]); maxz = Math.max(maxz, n[i + 1]); }
    this.b = { minx, minz, maxx, maxz };       // tutta la mappa (Milano + hinterland)
    this.fog = CITY === 'milano';               // la nebbia c'è solo a Milano (il salvataggio è di Milano)
    this.fb = this.fog ? MILANO : this.b;       // riquadro della nebbia e del dettaglio completo
    this.cell = Math.max(MILANO.maxx - MILANO.minx, MILANO.maxz - MILANO.minz) / FOG_N;
    // Milano con tutte le strade; l'hinterland (se c'è) solo con le strade principali
    this.roads = this.drawRoads(this.fb, 2048, false);
    const out = this.fog && minx < MILANO.minx - 100 || minz < MILANO.minz - 100 || maxx > MILANO.maxx + 100 || maxz > MILANO.maxz + 100;
    this.outer = out ? this.drawRoads(this.b, OUTER_MAX, true) : null;
    this.noise = this.makeNoise();
    this.mask = document.createElement('canvas'); this.mask.width = this.mask.height = FOG_N;
    this.fogLayer = document.createElement('canvas');
    this.markers = [];
    this.t = 0;
    // le zone di partenza e arrivo delle gare sbloccate sono sempre scoperte
    for (const r of RACES) if (progress.isUnlocked(r.id)) this.revealRace(r);
  }
  revealRace(r) { const [sx, sz] = project(...r.start), [fx, fz] = project(...r.end); this.reveal(sx, sz, 420); this.reveal(fx, fz, 320); }
  // scopre la zona attorno a un punto
  reveal(x, z, r) {
    if (!this.fog) return;
    const f = this.progress.fog, c = this.cell;
    const b = this.fb;
    const i0 = Math.floor((x - r - b.minx) / c), i1 = Math.floor((x + r - b.minx) / c);
    const j0 = Math.floor((z - r - b.minz) / c), j1 = Math.floor((z + r - b.minz) / c);
    for (let i = Math.max(0, i0); i <= Math.min(FOG_N - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(FOG_N - 1, j1); j++) {
      const cx = b.minx + (i + 0.5) * c, cz = b.minz + (j + 0.5) * c;
      if (Math.hypot(cx - x, cz - z) < r && !f[j * FOG_N + i]) { f[j * FOG_N + i] = 1; this.progress.dirty = true; }
    }
  }
  discovered() { let n = 0; for (const v of this.progress.fog) n += v; return n / this.progress.fog.length; }

  // immagine delle strade sul riquadro b. maxSide: lato massimo in pixel.
  // outer = true: solo strade principali (classe ≤ 5), per l'hinterland
  drawRoads(b, maxSide, outer) {
    const g = this.graph;
    const bw = b.maxx - b.minx, bh = b.maxz - b.minz;
    const W = bw >= bh ? maxSide : Math.max(1, Math.round(maxSide * bw / bh));
    const H = bw >= bh ? Math.max(1, Math.round(W * bh / bw)) : maxSide;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#20242c'; x.fillRect(0, 0, W, H);
    const sx = W / (b.maxx - b.minx), sz = H / (b.maxz - b.minz);
    const passes = outer ? [
      { test: (cls, f) => (f & 1) && cls >= 4 && cls <= 5, color: '#a3a6ad', w: 1 },
      { test: (cls, f) => (f & 1) && cls < 4, color: '#f2d27a', w: 1.6 },
    ] : [
      { test: (cls, f) => !(f & 1) && (f & 2), color: 'rgba(120,130,120,0.35)', w: 0.6 },
      { test: (cls, f) => (f & 1) && cls >= 6, color: '#5d6270', w: 0.9 },
      { test: (cls, f) => (f & 1) && cls >= 4 && cls < 6, color: '#a3a6ad', w: 1.6 },
      { test: (cls, f) => (f & 1) && cls < 4, color: '#f2d27a', w: 2.6 },
    ];
    // archi che toccano il riquadro (con un po' di margine): fuori non serve disegnarli
    const M = 200, inBox = new Uint8Array(g.nE);
    for (let e = 0; e < g.nE; e++) {
      const p = g.edgePoints(e);
      for (let i = 0; i < p.length; i += 2) if (p[i] > b.minx - M && p[i] < b.maxx + M && p[i + 1] > b.minz - M && p[i + 1] < b.maxz + M) { inBox[e] = 1; break; }
    }
    for (const pass of passes) {
      x.strokeStyle = pass.color; x.lineWidth = pass.w; x.lineCap = 'round'; x.beginPath();
      for (let e = 0; e < g.nE; e++) {
        if (!inBox[e] || !pass.test(g.cls(e), g.flags(e))) continue;
        const p = g.edgePoints(e);
        x.moveTo((p[0] - b.minx) * sx, (p[1] - b.minz) * sz);
        for (let i = 2; i < p.length; i += 2) x.lineTo((p[i] - b.minx) * sx, (p[i + 1] - b.minz) * sz);
      }
      x.stroke();
    }
    return c;
  }
  makeNoise() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'), img = x.createImageData(S, S);
    // rumore a più ottave, ripetibile ai bordi
    const grid = (n, seed) => { const a = new Float32Array(n * n); let s = seed; for (let i = 0; i < a.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 4294967296; } return a; };
    const oct = [[8, grid(8, 3)], [16, grid(16, 7)], [32, grid(32, 11)]];
    for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      let v = 0, amp = 0.55;
      for (const [n, a] of oct) {
        const fx = xx / S * n, fy = y / S * n, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
        const g2 = (u, w) => a[((w % n) * n) + (u % n)];
        const sm = (t) => t * t * (3 - 2 * t);
        const top = g2(i, j) + (g2(i + 1, j) - g2(i, j)) * sm(tx), bot = g2(i, j + 1) + (g2(i + 1, j + 1) - g2(i, j + 1)) * sm(tx);
        v += (top + (bot - top) * sm(ty)) * amp; amp *= 0.5;
      }
      const k = (y * S + xx) * 4, l = 150 + v * 80;
      img.data[k] = l * 0.82; img.data[k + 1] = l * 0.88; img.data[k + 2] = l; img.data[k + 3] = 235;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  // disegna la mappa nel canvas. opts: { selected, player:{x,z}, finish:{x,z}, dt }
  render(canvas, opts = {}) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    const x = canvas.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.t += opts.dt || 0.016;
    const b = this.b, W = b.maxx - b.minx, H = b.maxz - b.minz;
    // inquadratura: tutte le gare sbloccate (o il giocatore) con margine
    let fx0 = Infinity, fz0 = Infinity, fx1 = -Infinity, fz1 = -Infinity;
    const grow = (px, pz, m) => { fx0 = Math.min(fx0, px - m); fx1 = Math.max(fx1, px + m); fz0 = Math.min(fz0, pz - m); fz1 = Math.max(fz1, pz + m); };
    for (const r of RACES) if (this.progress.isUnlocked(r.id)) { grow(...project(...r.start), 900); grow(...project(...r.end), 900); }
    if (opts.player) grow(opts.player.x, opts.player.z, 700);
    if (opts.custom) for (const pt of [opts.custom.start, opts.custom.end]) if (pt) grow(pt.x, pt.z, 900);
    if (opts.full) { fx0 = b.minx; fx1 = b.maxx; fz0 = b.minz; fz1 = b.maxz; }
    const scale = Math.min(cw / (fx1 - fx0), ch / (fz1 - fz0));
    const ox = cw / 2 - ((fx0 + fx1) / 2) * scale, oz = ch / 2 - ((fz0 + fz1) / 2) * scale;
    const toS = (wx, wz) => [ox + wx * scale, oz + wz * scale];
    this.view = { ox, oz, scale };
    x.fillStyle = '#14171d'; x.fillRect(0, 0, cw, ch);
    x.imageSmoothingEnabled = true;
    // prima l'hinterland (solo strade principali), poi sopra Milano con tutti i dettagli
    if (this.outer) { const [ux, uz] = toS(b.minx, b.minz); x.drawImage(this.outer, ux, uz, W * scale, H * scale); }
    const fb = this.fb, FW = fb.maxx - fb.minx, FH = fb.maxz - fb.minz;
    const [rx, rz] = toS(fb.minx, fb.minz);
    x.drawImage(this.roads, rx, rz, FW * scale, FH * scale);
    // nebbia (solo su Milano): rumore che scorre, ritagliato dove la città è già scoperta
    if (this.fog) this.drawFog(x, rx, rz, FW, FH, scale);
    this.drawRest(x, toS, cw, ch, opts);
  }
  drawFog(x, rx, rz, FW, FH, scale) {
    const fl = this.fogLayer; const fw = Math.max(1, Math.round(FW * scale)), fh = Math.max(1, Math.round(FH * scale));
    if (fl.width !== fw || fl.height !== fh) { fl.width = fw; fl.height = fh; }
    const fx = fl.getContext('2d');
    fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, fw, fh);
    const pat = fx.createPattern(this.noise, 'repeat');
    const drift = this.t * 12;
    fx.save(); fx.translate(drift % 256, (drift * 0.4) % 256); fx.fillStyle = pat; fx.fillRect(-256, -256, fw + 512, fh + 512); fx.restore();
    fx.globalAlpha = 0.5; fx.save(); fx.translate((-drift * 0.7) % 256, (drift * 0.2) % 256); fx.scale(2.2, 2.2); fx.fillStyle = pat; fx.fillRect(-256, -256, fw, fh); fx.restore(); fx.globalAlpha = 1;
    const mctx = this.mask.getContext('2d'), md = mctx.createImageData(FOG_N, FOG_N), f = this.progress.fog;
    for (let i = 0; i < f.length; i++) md.data[i * 4 + 3] = f[i] ? 0 : 255;
    mctx.putImageData(md, 0, 0);
    fx.globalCompositeOperation = 'destination-in'; fx.imageSmoothingEnabled = true;
    const cellPx = this.cell * scale;
    fx.drawImage(this.mask, 0, 0, FOG_N * cellPx, FOG_N * cellPx);
    fx.globalCompositeOperation = 'source-over';
    x.drawImage(fl, rx, rz);
  }
  drawRest(x, toS, cw, ch, opts) {

    // monumenti e punti di riferimento: rombo bianco con il nome
    x.font = '600 10px system-ui'; x.textAlign = 'left'; x.textBaseline = 'middle';
    for (const L of LANDMARKS) {
      if (L.id === 'colonne' || L.id === 'darsena') continue;
      const [qx, qz] = toS(L.x, L.z);
      if (qx < -20 || qz < -20 || qx > cw + 20 || qz > ch + 20) continue;
      x.fillStyle = '#fff'; x.strokeStyle = '#222'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(qx, qz - 5); x.lineTo(qx + 5, qz); x.lineTo(qx, qz + 5); x.lineTo(qx - 5, qz); x.closePath(); x.fill(); x.stroke();
      if (ch > 400) { x.fillStyle = 'rgba(255,255,255,.85)'; x.shadowColor = '#000'; x.shadowBlur = 3; x.fillText(L.name, qx + 7, qz); x.shadowBlur = 0; }
    }
    // segnaposto delle gare sbloccate
    this.markers = [];
    RACES.forEach((r, i) => {
      if (!this.progress.isUnlocked(r.id)) return;
      const [sx, sz] = toS(...project(...r.start)), [ex, ez] = toS(...project(...r.end));
      const sel = opts.selected === r.id;
      x.setLineDash([5, 5]); x.strokeStyle = sel ? 'rgba(56,224,123,.9)' : 'rgba(255,255,255,.35)'; x.lineWidth = sel ? 2 : 1;
      x.beginPath(); x.moveTo(sx, sz); x.lineTo(ex, ez); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#111'; x.beginPath(); x.arc(ex, ez, 6, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.fillRect(ex - 3, ez - 3, 3, 3); x.fillRect(ex, ez, 3, 3);
      const pulse = sel ? 2 + Math.sin(this.t * 5) * 2 : 0;
      x.fillStyle = sel ? '#38e07b' : '#ffd166'; x.beginPath(); x.arc(sx, sz, 11 + pulse, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#0b1a10'; x.font = 'bold 12px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), sx, sz + 0.5);
      x.font = '600 12px system-ui'; x.textAlign = 'left'; x.fillStyle = '#fff'; x.shadowColor = '#000'; x.shadowBlur = 4;
      x.fillText(r.name, sx + 16, sz); x.shadowBlur = 0;
      this.markers.push({ id: r.id, x: sx, y: sz });
    });
    if (opts.works) for (const w of opts.works) { const [qx, qz] = toS(w.x, w.z); x.fillStyle = '#ff4d4d'; x.fillRect(qx - 4, qz - 4, 8, 8); x.strokeStyle = '#fff'; x.lineWidth = 1; x.strokeRect(qx - 4, qz - 4, 8, 8); }
    if (opts.checkpoints) for (const c of opts.checkpoints) { const [qx, qz] = toS(c.x, c.z); x.fillStyle = '#16315e'; x.fillRect(qx - 6, qz - 6, 12, 12); x.strokeStyle = '#ff3a3a'; x.lineWidth = 2; x.strokeRect(qx - 6, qz - 6, 12, 12); x.fillStyle = '#fff'; x.font = 'bold 9px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', qx, qz + 0.5); }
    if (opts.pads) for (const pd of opts.pads) { const [qx, qz] = toS(pd.x, pd.z); x.fillStyle = pd.ready ? '#29d3ff' : 'rgba(41,211,255,.3)'; x.beginPath(); x.arc(qx, qz, 5, 0, Math.PI * 2); x.fill(); if (pd.ready) { x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); } }
    // gara libera: partenza (P) e arrivo (A) scelti dal giocatore
    if (opts.custom) for (const [pt, lbl, colr] of [[opts.custom.start, 'P', '#ffd166'], [opts.custom.end, 'A', '#38e07b']]) {
      if (!pt) continue;
      const [qx, qz] = toS(pt.x, pt.z);
      x.fillStyle = colr; x.beginPath(); x.arc(qx, qz, 10, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#111'; x.font = 'bold 12px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(lbl, qx, qz + 0.5);
    }
    if (opts.custom && opts.custom.start && opts.custom.end) { const [a, b2] = [toS(opts.custom.start.x, opts.custom.start.z), toS(opts.custom.end.x, opts.custom.end.z)]; x.setLineDash([4, 4]); x.strokeStyle = '#ffd166'; x.lineWidth = 2; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b2[0], b2[1]); x.stroke(); x.setLineDash([]); }
    if (opts.finish) { const [ex, ez] = toS(opts.finish.x, opts.finish.z); x.strokeStyle = '#38e07b'; x.lineWidth = 3; x.beginPath(); x.arc(ex, ez, 10 + Math.sin(this.t * 4) * 2, 0, Math.PI * 2); x.stroke(); }
    if (opts.player) {
      const [px, pz] = toS(opts.player.x, opts.player.z);
      x.save(); x.translate(px, pz); x.rotate(opts.player.h || 0);
      x.fillStyle = '#e63946'; x.strokeStyle = '#fff'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(0, -10); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fill(); x.stroke(); x.restore();
    }
    const locked = RACES.filter((r) => !this.progress.isUnlocked(r.id)).length;
    x.fillStyle = 'rgba(14,16,22,.8)'; x.fillRect(8, ch - 30, 260, 22);
    x.fillStyle = '#cfd3da'; x.font = '12px system-ui'; x.textAlign = 'left';
    x.fillText(this.fog ? `Città scoperta ${(this.discovered() * 100).toFixed(1)}% · ${locked} gare ancora nella nebbia` : `${RACES.length} gare · tutte aperte`, 14, ch - 18);
  }
  // da un punto toccato sulla mappa alle coordinate della città
  toWorld(canvas, ev) {
    if (!this.view) return null;
    const r = canvas.getBoundingClientRect(), v = this.view;
    return { x: (ev.clientX - r.left - v.ox) / v.scale, z: (ev.clientY - r.top - v.oz) / v.scale };
  }
  hit(canvas, ev) {
    const r = canvas.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    for (const m of this.markers) if (Math.hypot(m.x - mx, m.y - my) < 18) return m.id;
    return null;
  }
}
