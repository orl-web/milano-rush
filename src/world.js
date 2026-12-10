// La città: caricamento dei chunk, costruzione delle mesh, collisioni e tipo di superficie.
import * as THREE from 'three';
import { CHUNK, chunkKey } from './config.js';

const CELL = 16;
const cellKey = (cx, cz) => cx * 100003 + cz;

// tipi di ostacolo
export const OB_BUILDING = 0, OB_WALL = 1, OB_FENCE = 2, OB_TREE = 3, OB_WRECK = 4, OB_GATE = 5;

const AREA_COLOR = { 1: 0x6f9a4f, 2: 0x3b7ea1, 3: 0xcfc4b0, 4: 0x4e7a3a, 5: 0x4f8f3a, 6: 0x6d6d6d, 7: 0x7d7064, 8: 0x7f9a6a, 9: 0xa08a6a };
const AREA_Y = { 1: 0.03, 2: 0.045, 3: 0.035, 4: 0.032, 5: 0.038, 6: 0.036, 7: 0.031, 8: 0.033, 9: 0.034 };
const ROAD_COLOR = (cls, flags) => {
  if (cls <= 9) return cls <= 5 ? 0x34363b : 0x3c3e43;
  if (cls === 10) return 0xcfc6b4;
  if (cls === 12) return 0x8a4d3f;
  if (cls === 13 || cls === 15) return 0xa99a78;
  return 0xb8ad9a;
};
const SURF_COLOR = { 1: 0x6f6c68, 2: 0x5d5249, 3: 0xa89574, 4: 0x6f9a4f, 5: 0x7a5a3c };
const FACADES = [0xd9a15b, 0xc96d4b, 0xe8d8b5, 0xb7b2a8, 0xe9c46a, 0xddd6c8, 0xa85a3c, 0xd4b48c, 0xcfa98a, 0xbfb8a5];

// su molti telefoni le texture sRGB con mipmap non si preparano e i muri escono neri: lì si usa il formato normale
const SAFE_TEX = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 0 || /[?&]touch/.test(location.search));
// con il formato normale i colori disegnati vanno convertiti, così i muri restano uguali
const texCol = (hex) => SAFE_TEX ? '#' + new THREE.Color(hex).getHexString(THREE.LinearSRGBColorSpace) : hex;
function windowTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = texCol('#5b6470'); g.fillRect(18, 14, 28, 34);
  g.fillStyle = texCol('#8c96a3'); g.fillRect(20, 16, 24, 14);
  g.fillStyle = texCol('#e0dcd4'); g.fillRect(14, 48, 36, 4);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = SAFE_TEX ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();     // key -> chunk
    this.pending = new Set();
    this.buildQueue = [];
    this.budget = 4; this.active = null; // millisecondi per fotogramma dedicati a costruire i chunk
    this.grid = new Map();       // collisioni: cella -> [chunk, indice, ...]
    this.roadGrid = new Map();   // superficie strade: cella -> [chunk, indice, ...]
    this.dynamic = [];           // ostacoli dinamici (rottami)
    const tex = windowTexture();
    this.mat = {
      wall: new THREE.MeshLambertMaterial({ vertexColors: true, map: tex, side: THREE.DoubleSide }),
      roof: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      flat: new THREE.MeshLambertMaterial({ vertexColors: true }),
      water: new THREE.MeshLambertMaterial({ color: 0x3b7ea1, emissive: 0x0b2030 }),
      tree: new THREE.MeshLambertMaterial({ vertexColors: true }),
      // cancellate: sbarre verticali disegnate su una piccola texture trasparente (si vede attraverso)
      fence: new THREE.MeshLambertMaterial({ vertexColors: true, map: fenceTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
      gate: new THREE.MeshLambertMaterial({ color: 0x7a5a2a, vertexColors: true, map: fenceTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
    };
    this.gatesClosed = false;
    this.treeGeo = makeTreeGeometry();
    this.available = null;
  }
  async init(indexUrl) {
    this.base = indexUrl.replace(/index\.json$/, ''); // cartella dei dati della città (es. map/ oppure map/newyork/)
    const idx = await (await fetch(indexUrl)).json();
    this.available = new Set(idx.keys);
  }

  // ---- streaming ----
  // (ax, az): punto davanti al giocatore (dove sta andando): i chunk lì vicino si caricano per primi
  // extra: altri punti da tenere caricati (gli altri giocatori nello schermo diviso)
  update(fx, fz, loadR, keepR, ax = fx, az = fz, extra = []) {
    const cx = Math.floor(fx / CHUNK), cz = Math.floor(fz / CHUNK);
    const centers = [[cx, cz], ...extra.map((e) => [Math.floor(e.x / CHUNK), Math.floor(e.z / CHUNK)])];
    const focus = [[ax, az], ...extra.map((e) => [e.x, e.z])];
    const prio = (kx, kz) => Math.min(...focus.map(([x, z]) => Math.hypot((kx + 0.5) * CHUNK - x, (kz + 0.5) * CHUNK - z)));
    const far = (kx, kz) => centers.every(([qx, qz]) => Math.abs(kx - qx) > keepR || Math.abs(kz - qz) > keepR);
    const want = [], seen = new Set();
    for (const [qx, qz] of centers) for (let i = -loadR; i <= loadR; i++) for (let j = -loadR; j <= loadR; j++) {
      const k = chunkKey(qx + i, qz + j);
      if (seen.has(k) || !this.available.has(k) || this.chunks.has(k) || this.pending.has(k)) continue;
      seen.add(k); want.push([prio(qx + i, qz + j), k]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, k] of want) { if (this.pending.size >= 6) break; this.fetchChunk(k); }
    for (const [k, ch] of this.chunks) if (far(ch.cx, ch.cz)) this.unload(k);
    // costruzione a passi con un tetto di tempo per fotogramma (niente scatti mentre si guida)
    const t0 = performance.now();
    while (performance.now() - t0 < this.budget) {
      if (this.active && this.activeCh && this.activeCh.dead) this.active = null;
      if (!this.active) {
        if (!this.buildQueue.length) break;
        this.buildQueue.sort((a, b) => prio(a.cx, a.cz) - prio(b.cx, b.cz));
        const item = this.buildQueue.shift();
        if (this.chunks.has(item.key) || far(item.cx, item.cz)) continue;
        this.active = this.buildSteps(item.key, item.data);
      }
      if (this.active.next().done) this.active = null;
    }
  }
  async preload(fx, fz, r, onProgress) {
    const cx = Math.floor(fx / CHUNK), cz = Math.floor(fz / CHUNK);
    const keys = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const k = chunkKey(cx + i, cz + j); if (this.available.has(k) && !this.chunks.has(k)) keys.push(k); }
    let done = 0;
    await Promise.all(keys.map(async (k) => {
      const data = await (await fetch(`${this.base}chunks/${k}.json`)).json();
      if (!this.chunks.has(k)) this.build(k, data);
      onProgress && onProgress(++done / keys.length);
    }));
  }
  async fetchChunk(k) {
    this.pending.add(k);
    try {
      const data = await (await fetch(`${this.base}chunks/${k}.json`)).json();
      this.buildQueue.push({ key: k, data, cx: +k.split('_')[0], cz: +k.split('_')[1] });
    } catch (e) { console.warn('chunk', k, e); }
    this.pending.delete(k);
  }
  unload(k) {
    const ch = this.chunks.get(k);
    if (!ch) return;
    ch.dead = true; // se era a metà costruzione, la costruzione si ferma
    this.scene.remove(ch.group);
    ch.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const key of ch.cells) { const l = this.grid.get(key); if (l) { const f = []; for (let i = 0; i < l.length; i += 2) if (l[i] !== ch) f.push(l[i], l[i + 1]); f.length ? this.grid.set(key, f) : this.grid.delete(key); } }
    for (const key of ch.roadCells) { const l = this.roadGrid.get(key); if (l) { const f = []; for (let i = 0; i < l.length; i += 2) if (l[i] !== ch) f.push(l[i], l[i + 1]); f.length ? this.roadGrid.set(key, f) : this.roadGrid.delete(key); } }
    this.chunks.delete(k);
  }

  // ---- costruzione mesh e collisioni di un chunk ----
  // costruzione completa e immediata (caricamento iniziale)
  build(key, data) { const g = this.buildSteps(key, data); while (!g.next().done); }
  // costruzione a passi: ogni yield è una pausa, così un chunk si costruisce in più fotogrammi senza scatti.
  // Il chunk resta invisibile finché non è finito.
  *buildSteps(key, data) {
    const [cx, cz] = key.split('_').map(Number);
    const ch = { key, cx, cz, group: new THREE.Group(), segs: [], cells: new Set(), roads: [], roadCells: new Set(), water: [], foot: [] };
    ch.group.visible = false; this.scene.add(ch.group); this.chunks.set(key, ch); this.activeCh = ch;
    const addSeg = (x0, z0, x1, z1, type, r = 0) => {
      if (ch.dead) return;
      const idx = ch.segs.length; ch.segs.push([x0, z0, x1, z1, type, r]);
      const pad = r + 0.01;
      const a0 = Math.floor((Math.min(x0, x1) - pad) / CELL), a1 = Math.floor((Math.max(x0, x1) + pad) / CELL);
      const b0 = Math.floor((Math.min(z0, z1) - pad) / CELL), b1 = Math.floor((Math.max(z0, z1) + pad) / CELL);
      for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
        const ck = cellKey(a, b); let l = this.grid.get(ck); if (!l) { l = []; this.grid.set(ck, l); }
        l.push(ch, idx); ch.cells.add(ck);
      }
    };

    // --- edifici ---
    const wp = [], wn = [], wc = [], wuv = [], rp = [], rn = [], rc = [];
    const col = new THREE.Color();
    // passaggi sotto gli edifici (androni, portici): dove una di queste strade attraversa un muro, il muro ha un varco ad arco
    // i varchi arrivano già calcolati dall'importazione (data.g, anche per strade che stanno nei chunk vicini)
    const passSegs = data.g ? data.g.slice() : [];
    if (!data.g) for (const rd of data.r) {
      if (!(rd[2] & 64)) continue;
      const w = rd[1], p = rd.slice(4);
      for (let k = 0; k + 3 < p.length; k += 2) passSegs.push([p[k], p[k + 1], p[k + 2], p[k + 3], w / 2 + 0.7]);
    }
    let nb = 0;
    for (const b of data.b) {
      if (++nb % 20 === 0) yield;
      // piccolo scarto di altezza per edificio: tetti di edifici sovrapposti (parti dello stesso palazzo) non sfarfallano
      const id = b[2], h = b[0] + ((id >>> 0) % 5) * 0.06, minH = b[1];
      let pts = b.slice(3);
      if (this.excludeZones && this.excluded(pts)) continue; // al suo posto c'è un monumento
      let A = 0; for (let i = 0, n = pts.length; i < n; i += 2) { const j = (i + 2) % n; A += pts[i] * pts[j + 1] - pts[j] * pts[i + 1]; }
      if (A < 0) { const r = []; for (let i = pts.length - 2; i >= 0; i -= 2) r.push(pts[i], pts[i + 1]); pts = r; }
      const tall = h > 45;
      const base = tall ? 0x8fa3b5 : (h > 40 && Math.abs(A) > 3000 ? 0xefe6dc : FACADES[(id >>> 0) % FACADES.length]);
      col.setHex(base);
      const n = pts.length / 2;
      // impronta a terra (per sapere se un punto è dentro un edificio)
      if (minH < 2) {
        let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
        for (let i = 0; i < pts.length; i += 2) { bx0 = Math.min(bx0, pts[i]); bx1 = Math.max(bx1, pts[i]); bz0 = Math.min(bz0, pts[i + 1]); bz1 = Math.max(bz1, pts[i + 1]); }
        ch.foot.push({ pts, bx0, bz0, bx1, bz1 });
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[j * 2], z1 = pts[j * 2 + 1];
        const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
        if (L < 0.05) continue;
        const nx = dz / L, nz = -dx / L;
        const shade = 0.82 + 0.18 * Math.abs(nx * 0.6 + nz * 0.8);
        const r = col.r * shade, g = col.g * shade, bl = col.b * shade;
        // pezzi del muro: [t0, t1, aperto?] lungo il lato (t da 0 a 1)
        let pieces = [[0, 1, false]];
        if (minH < 2 && passSegs.length) {
          const gaps = [];
          for (const s of passSegs) {
            const t = segCross(x0, z0, x1, z1, s[0], s[1], s[2], s[3]);
            if (t === null) continue;
            // larghezza del varco misurata lungo il muro (la strada può attraversarlo di sbieco)
            const sx = s[2] - s[0], sz = s[3] - s[1], sl = Math.hypot(sx, sz) || 1;
            const sin = Math.abs((dx * sz - dz * sx) / (L * sl)) || 1;
            const half = Math.min(L / 2, s[4] / Math.max(0.35, sin)) / L;
            gaps.push([Math.max(0, t - half), Math.min(1, t + half)]);
          }
          if (gaps.length) {
            gaps.sort((a, b) => a[0] - b[0]);
            pieces = []; let cur = 0;
            for (const [g0, g1] of gaps) { if (g0 > cur) pieces.push([cur, g0, false]); if (g1 > cur) { pieces.push([Math.max(cur, g0), g1, true]); cur = g1; } }
            if (cur < 1) pieces.push([cur, 1, false]);
          }
        }
        const archH = Math.min(4.2, h * 0.7); // altezza del varco
        for (const [t0, t1, open] of pieces) {
          if (t1 - t0 < 1e-3) continue;
          const ax = x0 + dx * t0, az = z0 + dz * t0, bx = x0 + dx * t1, bz = z0 + dz * t1;
          const y0 = open ? Math.max(minH, archH) : minH;
          const u0 = (L * t0) / 4, u1 = (L * t1) / 4, v0 = y0 / 3.3, v1 = h / 3.3;
          wp.push(ax, y0, az, bx, y0, bz, bx, h, bz, ax, y0, az, bx, h, bz, ax, h, az);
          for (let k = 0; k < 6; k++) { wn.push(nx, 0, nz); wc.push(r, g, bl); }
          wuv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
          if (open) {
            // intradosso del varco (il "soffitto" dell'androne) e pilastri ai lati
            const ix = -nx * 1.2, iz = -nz * 1.2;
            wp.push(ax, archH, az, ax + ix, archH, az + iz, bx + ix, archH, bz + iz, ax, archH, az, bx + ix, archH, bz + iz, bx, archH, bz);
            for (let k = 0; k < 6; k++) { wn.push(0, -1, 0); wc.push(r * 0.6, g * 0.6, bl * 0.6); }
            wuv.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
          } else if (minH < 2) addSeg(ax, az, bx, bz, OB_BUILDING);
        }
      }
      // tetto
      const contour = []; for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
      let tris;
      try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch { tris = []; }
      const rr = col.r * 0.62, rg = col.g * 0.6, rb = col.b * 0.58;
      for (const t of tris) for (const k of t) { rp.push(contour[k].x, h, contour[k].y); rn.push(0, 1, 0); rc.push(rr, rg, rb); }
    }
    if (wp.length) ch.group.add(mesh(this.mat.wall, wp, wn, wc, wuv));
    if (rp.length) ch.group.add(mesh(this.mat.roof, rp, rn, rc));
    yield;

    // --- aree ---
    const ap = [], an = [], ac = [];
    const trees = [];
    for (const a of data.a) {
      const kind = a[0], pts = a.slice(1), n = pts.length / 2;
      if (n < 3) continue;
      const y = AREA_Y[kind] ?? 0.03;
      col.setHex(AREA_COLOR[kind] ?? 0x888888);
      const contour = []; for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
      let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch { tris = []; }
      for (const t of tris) for (const k of t) { ap.push(contour[k].x, y, contour[k].y); an.push(0, 1, 0); ac.push(col.r, col.g, col.b); }
      if (kind === 2) {
        let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9;
        for (let i = 0; i < pts.length; i += 2) { minx = Math.min(minx, pts[i]); maxx = Math.max(maxx, pts[i]); minz = Math.min(minz, pts[i + 1]); maxz = Math.max(maxz, pts[i + 1]); }
        ch.water.push({ pts, minx, minz, maxx, maxz });
      }
      // parchi più alberati (un albero ogni 130 m² invece di 320), boschi fitti
      if (kind === 1 || kind === 4 || kind === 8) scatterTrees(pts, kind === 4 ? 80 : 320, trees, (a.length * 7919) | 0, kind === 1 ? 130 : 0);
    }
    if (ap.length) ch.group.add(mesh(this.mat.flat, ap, an, ac));
    yield;

    // --- strade ---
    const sp = [], sn = [], sc = [];
    const mp = [], mn = [], mc = [];
    for (const r of data.r) {
      const cls = r[0], w = r[1], flags = r[2], surf = r[3], pts = r.slice(4);
      // strati separati: agli incroci le strade di tipo diverso non sono più alla stessa quota (niente sfarfallio)
      const y = cls <= 9 ? (cls <= 5 ? 0.096 : 0.08) + (SURF_COLOR[surf] ? 0.008 : 0) : 0.125 + (cls === 12 ? 0.008 : 0);
      col.setHex(cls <= 9 && SURF_COLOR[surf] ? SURF_COLOR[surf] : ROAD_COLOR(cls, flags));
      ribbon(pts, w, y, col, sp, sn, sc, true);
      const ri = ch.roads.length; ch.roads.push({ cls, w, flags, surf, pts });
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const pad = w / 2 + 1;
        const a0 = Math.floor((Math.min(pts[i], pts[i + 2]) - pad) / CELL), a1 = Math.floor((Math.max(pts[i], pts[i + 2]) + pad) / CELL);
        const b0 = Math.floor((Math.min(pts[i + 1], pts[i + 3]) - pad) / CELL), b1 = Math.floor((Math.max(pts[i + 1], pts[i + 3]) + pad) / CELL);
        for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
          const ck = cellKey(a, b); let l = this.roadGrid.get(ck); if (!l) { l = []; this.roadGrid.set(ck, l); }
          if (l[l.length - 2] !== ch || l[l.length - 1] !== ri) l.push(ch, ri);
          ch.roadCells.add(ck);
        }
      }
      // segnaletica: linea tratteggiata centrale sulle strade principali a doppio senso
      if (cls <= 5 && !(flags & 4) && w >= 8) dashes(pts, 0.112, mp, mn, mc);
      if (flags & 16) { col.setHex(0x55575c); railPair(pts, 0.72, 0.115, col, mp, mn, mc); }
    }
    if (sp.length) ch.group.add(mesh(this.mat.flat, sp, sn, sc));
    yield;

    // --- marciapiedi rialzati con cordolo lungo le strade carrabili (interrotti agli incroci) ---
    {
      const P = [], N = [], C = [];
      const TOP = 0.22, BASE = 0.08;
      const cTop = new THREE.Color(0xb3ada2), cCurb = new THREE.Color(0xe0dbd0), cSide = new THREE.Color(0x8f8a82);
      const quad = (a, b, c, d, nx, ny, nz, col) => {
        P.push(...a, ...b, ...c, ...a, ...c, ...d);
        for (let k = 0; k < 6; k++) { N.push(nx, ny, nz); C.push(col.r, col.g, col.b); }
      };
      const inRoad = (x, z, self) => {
        const l = this.roadGrid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
        if (!l) return false;
        for (let i = 0; i < l.length; i += 2) {
          const rd = l[i].roads[l[i + 1]];
          if (rd === self || rd.cls > 9) continue;
          const p = rd.pts, hw = rd.w / 2 + 0.4;
          for (let k = 0; k + 3 < p.length; k += 2) {
            const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L2 = dx * dx + dz * dz || 1;
            let t = ((x - p[k]) * dx + (z - p[k + 1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
            if (Math.hypot(x - p[k] - dx * t, z - p[k + 1] - dz * t) < hw) return true;
          }
        }
        return false;
      };
      let nr = 0;
      for (const rd of ch.roads) {
        if (++nr % 25 === 0) yield;
        if (rd.cls < 3 || rd.cls > 8 || (rd.flags & 96)) continue; // niente marciapiedi sui ponti e sotto gli edifici
        const sw = rd.cls <= 5 ? 2.6 : 1.9, hw = rd.w / 2, p = rd.pts;
        for (let i = 0; i + 3 < p.length; i += 2) {
          const x0 = p[i], z0 = p[i + 1], dx = p[i + 2] - x0, dz = p[i + 3] - z0, L = Math.hypot(dx, dz);
          if (L < 0.3) continue;
          const ux = dx / L, uz = dz / L, steps = Math.ceil(L / 3);
          for (let k = 0; k < steps; k++) {
            const ax = x0 + ux * L * (k / steps), az = z0 + uz * L * (k / steps);
            const bx = x0 + ux * L * ((k + 1) / steps), bz = z0 + uz * L * ((k + 1) / steps);
            for (const side of [-1, 1]) {
              const nx = -uz * side, nz = ux * side;
              const mid = hw + sw / 2;
              if (inRoad(ax + nx * mid, az + nz * mid, rd) || inRoad(bx + nx * mid, bz + nz * mid, rd) || inRoad(ax + nx * hw, az + nz * hw, rd) || inRoad(bx + nx * hw, bz + nz * hw, rd)) continue;
              const i0 = [ax + nx * hw, TOP, az + nz * hw], i1 = [bx + nx * hw, TOP, bz + nz * hw];
              const o0 = [ax + nx * (hw + sw), TOP, az + nz * (hw + sw)], o1 = [bx + nx * (hw + sw), TOP, bz + nz * (hw + sw)];
              quad(i0, i1, o1, o0, 0, 1, 0, cTop);
              quad([i0[0], BASE, i0[2]], [i1[0], BASE, i1[2]], i1, i0, -nx, 0, -nz, cCurb); // cordolo verso la strada
              quad([o0[0], 0, o0[2]], [o1[0], 0, o1[2]], o1, o0, nx, 0, nz, cSide);
            }
          }
        }
      }
      if (P.length) ch.group.add(mesh(this.mat.roof, P, N, C));
    }
    yield;

    // --- linee: canali, binari, muri, recinzioni ---
    const lp = [], ln = [], lc = [], bp = [], bn = [], bc = [], fp = [], fn = [], fc = [], fuv = [], gp = [], gn = [], gc = [], guv = [];
    // cancelli: dove una strada o un vialetto attraversa un muro o una cancellata (aperti di giorno, chiusi di notte)
    const crossRoads = [];
    for (const rd of data.r) { if (rd[0] < 3 || (rd[2] & 32)) continue; const p = rd.slice(4); for (let k = 0; k + 3 < p.length; k += 2) crossRoads.push([p[k], p[k + 1], p[k + 2], p[k + 3], Math.min(4, rd[1] / 2 + 0.6)]); }
    const gatePieces = (x0, z0, x1, z1) => {
      const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, gaps = [];
      for (const s of crossRoads) {
        if (Math.max(s[0], s[2]) < Math.min(x0, x1) - 1 || Math.min(s[0], s[2]) > Math.max(x0, x1) + 1 || Math.max(s[1], s[3]) < Math.min(z0, z1) - 1 || Math.min(s[1], s[3]) > Math.max(z0, z1) + 1) continue;
        const t = segCross(x0, z0, x1, z1, s[0], s[1], s[2], s[3]);
        if (t === null) continue;
        const half = s[4] / L; gaps.push([Math.max(0, t - half), Math.min(1, t + half)]);
      }
      if (!gaps.length) return [[0, 1, false]];
      gaps.sort((a, b) => a[0] - b[0]);
      const out = []; let cur = 0;
      for (const [g0, g1] of gaps) { if (g0 > cur) out.push([cur, g0, false]); if (g1 > cur) { out.push([Math.max(cur, g0), g1, true]); cur = g1; } }
      if (cur < 1) out.push([cur, 1, false]);
      return out;
    };
    const piecesDo = (pts, hgt, fn2) => {
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const x0 = pts[i], z0 = pts[i + 1], x1 = pts[i + 2], z1 = pts[i + 3];
        for (const [t0, t1, gate] of gatePieces(x0, z0, x1, z1)) {
          if (t1 - t0 < 1e-3) continue;
          const ax = x0 + (x1 - x0) * t0, az = z0 + (z1 - z0) * t0, bx = x0 + (x1 - x0) * t1, bz = z0 + (z1 - z0) * t1;
          if (gate) { fenceQuad(ax, az, bx, bz, hgt * 0.85, col, gp, gn, gc, guv); addSeg(ax, az, bx, bz, OB_GATE); }
          else fn2(ax, az, bx, bz);
        }
      }
    };
    for (const l of data.l) {
      const kind = l[0], w = l[1], pts = l.slice(2);
      if (kind === 1 || kind === 2) {
        col.setHex(0x3b7ea1); ribbon(pts, w, 0.05, col, lp, ln, lc, true);
        ch.water.push({ line: pts, w });
      } else if (kind === 3) { col.setHex(0x55575c); railPair(pts, 0.72, 0.115, col, mp, mn, mc); }
      else if (kind === 4) { col.setHex(0x6e6259); ribbon(pts, w, 0.07, col, lp, ln, lc, false); col.setHex(0x4a4440); railPair(pts, 0.72, 0.075, col, mp, mn, mc); }
      else if (kind === 5) {
        col.setHex(0xb9a88f);
        piecesDo(pts, 2.2, (ax, az, bx, bz) => { wallQuad(ax, az, bx, bz, 2.2, col, bp, bn, bc); addSeg(ax, az, bx, bz, OB_WALL); });
      } else if (kind === 6) {
        // cancellata alta 2,6 m (come quelle dei parchi milanesi), a sbarre
        col.setHex(0x2c302b);
        piecesDo(pts, 2.6, (ax, az, bx, bz) => { fenceQuad(ax, az, bx, bz, 2.6, col, fp, fn, fc, fuv); addSeg(ax, az, bx, bz, OB_FENCE); });
      }
    }
    if (lp.length) ch.group.add(mesh(this.mat.flat, lp, ln, lc));
    if (mp.length) ch.group.add(mesh(this.mat.flat, mp, mn, mc));
    if (bp.length) { const m = mesh(this.mat.roof, bp, bn, bc); ch.group.add(m); }
    if (fp.length) { const m = mesh(this.mat.fence, fp, fn, fc, fuv); m.castShadow = false; ch.group.add(m); }
    if (gp.length) { const m = mesh(this.mat.gate, gp, gn, gc, guv); m.castShadow = false; m.visible = this.gatesClosed; ch.group.add(m); ch.gateMesh = m; }

    // --- alberi ---
    if (trees.length) {
      const inst = new THREE.InstancedMesh(this.treeGeo, this.mat.tree, trees.length / 3);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < trees.length; i += 3) {
        const sc2 = trees[i + 2];
        q.setFromAxisAngle(up, (i * 0.37) % 6.28); s.set(sc2, sc2 * (0.9 + (i % 5) * 0.06), sc2); p.set(trees[i], 0, trees[i + 1]);
        m4.compose(p, q, s); inst.setMatrixAt(i / 3, m4);
        addSeg(trees[i], trees[i + 1], trees[i], trees[i + 1], OB_TREE, 0.35 * sc2);
      }
      inst.castShadow = false;
      ch.group.add(inst);
    }
    ch.group.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix(); } });
    ch.group.visible = true;
  }

  // ---- interrogazioni ----
  // Collisione di un corpo fatto da una fila di cerchi (la sagoma del mezzo). Sposta il corpo fuori dagli ostacoli
  // e restituisce il contatto più forte {nx, nz, depth, type, off}. A piedi muri, recinzioni e rottami si scavalcano.
  collide(body, mode) {
    const offs = body.hitOffs || [0], r = body.hitR ?? body.radius;
    const h = body.h || 0, fx = Math.sin(h), fz = -Math.cos(h);
    let strongest = null;
    body.vaultHit = false;
    for (const off of offs) {
      const c = { x: body.x + fx * off, z: body.z + fz * off, radius: r };
      const ox = c.x, oz = c.z;
      const hit = this.collideCircle(c, mode, body);
      if (hit) { body.x += c.x - ox; body.z += c.z - oz; hit.off = off; if (!strongest || hit.depth > strongest.depth) strongest = hit; }
    }
    return strongest;
  }
  collideCircle(c, mode, body) {
    const r = c.radius;
    let strongest = null;
    const a0 = Math.floor((c.x - r) / CELL), a1 = Math.floor((c.x + r) / CELL);
    const b0 = Math.floor((c.z - r) / CELL), b1 = Math.floor((c.z + r) / CELL);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
      const l = this.grid.get(cellKey(a, b)); if (!l) continue;
      for (let i = 0; i < l.length; i += 2) {
        const seg = l[i].segs[l[i + 1]];
        const t = seg[4];
        if (t === OB_GATE && !this.gatesClosed) continue; // cancello aperto: si passa
        if (mode === 'foot' && (t === OB_FENCE || t === OB_WALL || t === OB_GATE)) {
          if (body && this.touches(c, seg, r)) body.vaultHit = true;
          continue;
        }
        const hit = this.pushOut(c, seg[0], seg[1], seg[2], seg[3], r + seg[5]);
        if (hit && (!strongest || hit.depth > strongest.depth)) { strongest = hit; hit.type = t; }
      }
    }
    for (const d of this.dynamic) {
      if (mode === 'foot') { if (body && Math.hypot(c.x - d.x, c.z - d.z) < r + d.r) body.vaultHit = true; continue; }
      const hit = this.pushOut(c, d.x, d.z, d.x, d.z, r + d.r);
      if (hit && (!strongest || hit.depth > strongest.depth)) { strongest = hit; hit.type = OB_WRECK; }
    }
    return strongest;
  }
  touches(c, seg, r) {
    const dx = seg[2] - seg[0], dz = seg[3] - seg[1], L2 = dx * dx + dz * dz;
    let t = L2 > 0 ? ((c.x - seg[0]) * dx + (c.z - seg[1]) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(c.x - seg[0] - dx * t, c.z - seg[1] - dz * t) < r + 0.3;
  }
  pushOut(body, x0, z0, x1, z1, R) {
    const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz;
    let t = L2 > 0 ? ((body.x - x0) * dx + (body.z - z0) * dz) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = x0 + dx * t, pz = z0 + dz * t;
    let ox = body.x - px, oz = body.z - pz;
    const d2 = ox * ox + oz * oz;
    if (d2 >= R * R) return null;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { ox = -dz; oz = dx; d = Math.hypot(ox, oz) || 1; }
    const nx = ox / d, nz = oz / d, depth = R - d;
    body.x += nx * depth; body.z += nz * depth;
    return { nx, nz, depth };
  }
  // l'edificio (centro dell'impronta) cade in una zona riservata a un monumento?
  excluded(pts) {
    let mx = 0, mz = 0; const n = pts.length / 2;
    for (let i = 0; i < pts.length; i += 2) { mx += pts[i]; mz += pts[i + 1]; }
    mx /= n; mz /= n;
    for (const e of this.excludeZones) {
      const dx = mx - e.x, dz = mz - e.z;
      if (Math.abs(dx * e.c + dz * e.s) <= e.hw && Math.abs(-dx * e.s + dz * e.c) <= e.hd) return true;
    }
    return false;
  }
  // ostacoli fissi che non dipendono dai chunk (i monumenti): segmenti [x0,z0,x1,z1] e impronte
  addStatic(segs, polys) {
    const ch = this.staticCh || (this.staticCh = { segs: [], cells: new Set() });
    for (const [x0, z0, x1, z1] of segs) {
      const idx = ch.segs.length; ch.segs.push([x0, z0, x1, z1, OB_BUILDING, 0]);
      const a0 = Math.floor(Math.min(x0, x1) / CELL), a1 = Math.floor(Math.max(x0, x1) / CELL);
      const b0 = Math.floor(Math.min(z0, z1) / CELL), b1 = Math.floor(Math.max(z0, z1) / CELL);
      for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const ck = cellKey(a, b); let l = this.grid.get(ck); if (!l) { l = []; this.grid.set(ck, l); } l.push(ch, idx); }
    }
    this.staticFoot = this.staticFoot || [];
    for (const pts of polys) {
      let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
      for (let i = 0; i < pts.length; i += 2) { bx0 = Math.min(bx0, pts[i]); bx1 = Math.max(bx1, pts[i]); bz0 = Math.min(bz0, pts[i + 1]); bz1 = Math.max(bz1, pts[i + 1]); }
      this.staticFoot.push({ pts, bx0, bz0, bx1, bz1 });
    }
  }
  // apre o chiude tutti i cancelli (di parchi, giardini e cortili)
  setGates(closed) {
    if (closed === this.gatesClosed) return;
    this.gatesClosed = closed;
    for (const ch of this.chunks.values()) if (ch.gateMesh) ch.gateMesh.visible = closed;
  }
  // il punto è dentro un edificio?
  insideBuilding(x, z) {
    if (this.staticFoot) for (const b of this.staticFoot) if (x >= b.bx0 && x <= b.bx1 && z >= b.bz0 && z <= b.bz1 && pointInPoly(x, z, b.pts)) return true;
    // un edificio può stare nel chunk accanto: si guardano anche i vicini
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const ch = this.chunks.get(chunkKey(cx + i, cz + j));
      if (ch) for (const b of ch.foot) {
        if (x < b.bx0 || x > b.bx1 || z < b.bz0 || z > b.bz1) continue;
        if (pointInPoly(x, z, b.pts)) return true;
      }
    }
    return false;
  }
  // il tratto da (x0,z0) a (x1,z1) attraversa il muro di un edificio? (nei varchi degli androni il muro non c'è)
  crossesBuilding(x0, z0, x1, z1) {
    if (Math.abs(x1 - x0) + Math.abs(z1 - z0) < 1e-6) return false;
    const a0 = Math.floor(Math.min(x0, x1) / CELL), a1 = Math.floor(Math.max(x0, x1) / CELL);
    const b0 = Math.floor(Math.min(z0, z1) / CELL), b1 = Math.floor(Math.max(z0, z1) / CELL);
    const dx = x1 - x0, dz = z1 - z0;
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
      const l = this.grid.get(cellKey(a, b)); if (!l) continue;
      for (let i = 0; i < l.length; i += 2) {
        const s = l[i].segs[l[i + 1]];
        if (s[4] !== OB_BUILDING) continue;
        const ex = s[2] - s[0], ez = s[3] - s[1], den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s[0] - x0) * ez - (s[1] - z0) * ex) / den, u = ((s[0] - x0) * dz - (s[1] - z0) * dx) / den;
        if (t > 0 && t <= 1 && u >= 0 && u <= 1) return true;
      }
    }
    return false;
  }
  // un posto libero da edifici, muri, recinzioni e rottami dove far comparire qualcosa di raggio r
  clearSpot(x, z, r) {
    if (this.insideBuilding(x, z)) return false;
    return !this.collideCircle({ x, z, radius: r }, 'car', null);
  }
  // Superficie sotto un punto
  surface(x, z) {
    const l = this.roadGrid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    let best = null;
    if (l) for (let i = 0; i < l.length; i += 2) {
      const rd = l[i].roads[l[i + 1]], p = rd.pts, hw = rd.w / 2 + 0.6;
      for (let k = 0; k + 3 < p.length; k += 2) {
        const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L2 = dx * dx + dz * dz || 1;
        let t = ((x - p[k]) * dx + (z - p[k + 1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - p[k] - dx * t, z - p[k + 1] - dz * t);
        if (d < hw && (!best || rd.cls < best.cls)) best = { cls: rd.cls, flags: rd.flags, surf: rd.surf, dirx: dx, dirz: dz };
      }
    }
    if (best) return { road: best.cls <= 9, path: best.cls > 9, cls: best.cls, flags: best.flags, surf: best.surf || 0, water: false, dirx: best.dirx, dirz: best.dirz };
    // acqua?
    const ch = this.chunks.get(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    // acqua profonda (fiumi, canali, laghi, vasche grandi) o solo una pozza (fossi, fontanelle, specchi d'acqua piccoli)?
    let water = false, deep = false;
    if (ch) for (const w of ch.water) {
      if (w.line) {
        const p = w.line;
        for (let k = 0; k + 3 < p.length && !water; k += 2) {
          const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L2 = dx * dx + dz * dz || 1;
          let t = ((x - p[k]) * dx + (z - p[k + 1]) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          if (Math.hypot(x - p[k] - dx * t, z - p[k + 1] - dz * t) < w.w / 2) { water = true; deep = w.w >= 3; }
        }
      } else if (x >= w.minx && x <= w.maxx && z >= w.minz && z <= w.maxz && pointInPoly(x, z, w.pts)) {
        water = true; deep = Math.min(w.maxx - w.minx, w.maxz - w.minz) >= 6 && (w.maxx - w.minx) * (w.maxz - w.minz) >= 300;
      }
      if (water) break;
    }
    if (water && !deep) return { road: false, path: false, cls: 0, flags: 0, surf: 'off', water: false, shallow: true };
    return { road: false, path: false, cls: 0, flags: 0, surf: water ? 'water' : 'off', water };
  }
  // Linea di vista libera da edifici (per mirare)
  lineOfSight(x0, z0, x1, z1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 6);
    const probe = { x: 0, z: 0, radius: 0.1 };
    for (let s = 1; s < steps; s++) {
      probe.x = x0 + (x1 - x0) * s / steps; probe.z = z0 + (z1 - z0) * s / steps;
      const l = this.grid.get(cellKey(Math.floor(probe.x / CELL), Math.floor(probe.z / CELL)));
      if (!l) continue;
      for (let i = 0; i < l.length; i += 2) { const seg = l[i].segs[l[i + 1]]; if (seg[4] !== OB_BUILDING) continue; const px = probe.x, pz = probe.z; if (this.pushOut(probe, seg[0], seg[1], seg[2], seg[3], 1.5)) return false; probe.x = px; probe.z = pz; }
    }
    return true;
  }
}

// punto (0..1 lungo il primo segmento) in cui due segmenti si incrociano, oppure null
function segCross(ax, az, bx, bz, cx, cz, dx2, dz2) {
  const rx = bx - ax, rz = bz - az, sx = dx2 - cx, sz = dz2 - cz;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
function pointInPoly(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function mesh(mat, p, n, c, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}
function ribbon(pts, w, y, col, P, N, C, joints) {
  const hw = w / 2;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const x0 = pts[i], z0 = pts[i + 1], x1 = pts[i + 2], z1 = pts[i + 3];
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.01) continue;
    const ox = (-dz / L) * hw, oz = (dx / L) * hw;
    P.push(x0 + ox, y, z0 + oz, x1 + ox, y, z1 + oz, x1 - ox, y, z1 - oz, x0 + ox, y, z0 + oz, x1 - ox, y, z1 - oz, x0 - ox, y, z0 - oz);
    for (let k = 0; k < 6; k++) { N.push(0, 1, 0); C.push(col.r, col.g, col.b); }
  }
  if (joints && hw > 1) {
    const S = 8;
    for (let i = 2; i < pts.length - 2; i += 2) {
      const x = pts[i], z = pts[i + 1];
      for (let s = 0; s < S; s++) {
        const a0 = (s / S) * Math.PI * 2, a1 = ((s + 1) / S) * Math.PI * 2;
        P.push(x, y, z, x + Math.cos(a1) * hw, y, z + Math.sin(a1) * hw, x + Math.cos(a0) * hw, y, z + Math.sin(a0) * hw);
        for (let k = 0; k < 3; k++) { N.push(0, 1, 0); C.push(col.r, col.g, col.b); }
      }
    }
  }
}
function dashes(pts, y, P, N, C) {
  let acc = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const x0 = pts[i], z0 = pts[i + 1], dx = pts[i + 2] - x0, dz = pts[i + 3] - z0, L = Math.hypot(dx, dz); if (L < 0.01) continue;
    const ux = dx / L, uz = dz / L, ox = -uz * 0.09, oz = ux * 0.09;
    for (let s = (6 - (acc % 6)) % 6; s < L; s += 6) {
      const e = Math.min(L, s + 3);
      const ax = x0 + ux * s, az = z0 + uz * s, bx = x0 + ux * e, bz = z0 + uz * e;
      P.push(ax + ox, y, az + oz, bx + ox, y, bz + oz, bx - ox, y, bz - oz, ax + ox, y, az + oz, bx - ox, y, bz - oz, ax - ox, y, az - oz);
      for (let k = 0; k < 6; k++) { N.push(0, 1, 0); C.push(0.92, 0.92, 0.88); }
    }
    acc += L;
  }
}
function railPair(pts, off, y, col, P, N, C) {
  for (const side of [-1, 1]) {
    const shifted = [];
    for (let i = 0; i < pts.length; i += 2) {
      const j = i + 2 < pts.length ? i : i - 2;
      const dx = pts[j + 2] - pts[j], dz = pts[j + 3] - pts[j + 1], L = Math.hypot(dx, dz) || 1;
      shifted.push(pts[i] - (dz / L) * off * side, pts[i + 1] + (dx / L) * off * side);
    }
    ribbon(shifted, 0.12, y, col, P, N, C, false);
  }
}
function fenceQuad(x0, z0, x1, z1, h, col, P, N, C, UV) {
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L;
  P.push(x0, 0, z0, x1, 0, z1, x1, h, z1, x0, 0, z0, x1, h, z1, x0, h, z0);
  for (let k = 0; k < 6; k++) { N.push(nx, 0, nz); C.push(col.r, col.g, col.b); }
  const u = L / 0.8; // una tessera di texture ogni 80 cm (due sbarre)
  UV.push(0, 0, u, 0, u, 1, 0, 0, u, 1, 0, 1);
}
function fenceTexture() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff';
  x.fillRect(5, 0, 4, 64); x.fillRect(21, 0, 4, 64); // sbarre
  x.fillRect(0, 2, 32, 4); x.fillRect(0, 52, 32, 3); // traverse in alto e in basso
  for (const bx of [7, 23]) { x.beginPath(); x.moveTo(bx - 4, 3); x.lineTo(bx, -4); x.lineTo(bx + 4, 3); x.fill(); } // punte
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = SAFE_TEX ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  return t;
}
function wallQuad(x0, z0, x1, z1, h, col, P, N, C) {
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L;
  P.push(x0, 0, z0, x1, 0, z1, x1, h, z1, x0, 0, z0, x1, h, z1, x0, h, z0);
  for (let k = 0; k < 6; k++) { N.push(nx, 0, nz); C.push(col.r, col.g, col.b); }
}
// bigPer: densità per le aree grandi (parchi veri, oltre 4000 m²); le aiuole piccole restano rade
function scatterTrees(pts, areaPer, out, seed, bigPer = 0) {
  let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9;
  for (let i = 0; i < pts.length; i += 2) { minx = Math.min(minx, pts[i]); maxx = Math.max(maxx, pts[i]); minz = Math.min(minz, pts[i + 1]); maxz = Math.max(maxz, pts[i + 1]); }
  let A = 0; for (let i = 0, n = pts.length; i < n; i += 2) { const j = (i + 2) % n; A += pts[i] * pts[j + 1] - pts[j] * pts[i + 1]; }
  if (bigPer && Math.abs(A / 2) > 4000) areaPer = bigPer;
  const count = Math.min(900, Math.floor(Math.abs(A / 2) / areaPer));
  let s = (seed >>> 0) || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0, tries = 0; i < count && tries < count * 4; tries++) {
    const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz);
    if (!pointInPoly(x, z, pts)) continue;
    out.push(x, z, 0.8 + rnd() * 0.7); i++;
  }
}
function makeTreeGeometry() {
  const trunk = new THREE.CylinderGeometry(0.18, 0.25, 2.4, 5); trunk.translate(0, 1.2, 0);
  const crown = new THREE.IcosahedronGeometry(2.2, 0); crown.translate(0, 4.2, 0);
  const paint = (g, hex) => { const c = new THREE.Color(hex); const a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(c.r, c.g, c.b); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); };
  const t = trunk.toNonIndexed(), c = crown.toNonIndexed();
  paint(t, 0x6b4a2f); paint(c, 0x3f7a35);
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const a = t.attributes[name].array, b = c.attributes[name].array;
    const m = new Float32Array(a.length + b.length); m.set(a); m.set(b, a.length);
    g.setAttribute(name, new THREE.BufferAttribute(m, 3));
  }
  return g;
}
