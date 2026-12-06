// Grafo stradale di Milano: caricamento, ricerca del punto più vicino, percorso migliore (A*).
export const F_CAR = 1, F_FOOT = 2, F_ONEWAY = 4, F_TRAM = 16, F_BRIDGE = 32;
const CELL = 60;

export class RoadGraph {
  async load(url) {
    const buf = await (await fetch(url)).arrayBuffer();
    return this.fromBuffer(buf);
  }
  fromBuffer(buf) {
    const head = new Int32Array(buf, 0, 4);
    if (head[0] !== 0x4d494c31) throw new Error('graph.bin non valido');
    const [, nN, nE, nG] = head;
    let o = 16;
    this.nodes = new Float32Array(buf, o, nN * 2); o += nN * 8;
    this.edges = new Int32Array(buf, o, nE * 5); o += nE * 20;
    this.len = new Float32Array(buf, o, nE); o += nE * 4;
    this.geom = new Float32Array(buf, o, nG * 2);
    this.nN = nN; this.nE = nE;
    // adiacenza: per ogni nodo, lista di (arco, direzione)
    const deg = new Int32Array(nN + 1);
    for (let e = 0; e < nE; e++) { deg[this.edges[e * 5]]++; deg[this.edges[e * 5 + 1]]++; }
    this.adjStart = new Int32Array(nN + 1);
    for (let i = 0; i < nN; i++) this.adjStart[i + 1] = this.adjStart[i] + deg[i];
    this.adj = new Int32Array(this.adjStart[nN]);
    const fill = this.adjStart.slice(0, nN);
    for (let e = 0; e < nE; e++) {
      const a = this.edges[e * 5], b = this.edges[e * 5 + 1];
      this.adj[fill[a]++] = e * 2;      // a -> b (avanti)
      this.adj[fill[b]++] = e * 2 + 1;  // b -> a (indietro)
    }
    // rete principale: per ogni modalità tiene solo il pezzo di rete più grande e tutto collegato
    // (scarta vialetti privati, cortili e pezzi isolati che renderebbero impossibile arrivare)
    this.main = new Uint8Array(nE);
    const parent = new Int32Array(nN), size = new Float64Array(nN), seen = new Uint8Array(nN);
    for (const [bit, flag] of [[1, F_CAR], [2, F_FOOT]]) {
      for (let i = 0; i < nN; i++) parent[i] = i;
      size.fill(0); seen.fill(0);
      const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      for (let e = 0; e < nE; e++) if (this.edges[e * 5 + 2] & flag) { const ra = find(this.edges[e * 5]), rb = find(this.edges[e * 5 + 1]); if (ra !== rb) parent[ra] = rb; }
      for (let e = 0; e < nE; e++) if (this.edges[e * 5 + 2] & flag) size[find(this.edges[e * 5])] += this.len[e];
      // a parità di lunghezza vince il pezzo incontrato per primo (come prima)
      let best = -1, bestL = -1;
      for (let e = 0; e < nE; e++) if (this.edges[e * 5 + 2] & flag) { const r = find(this.edges[e * 5]); if (!seen[r]) { seen[r] = 1; if (size[r] > bestL) { bestL = size[r]; best = r; } } }
      for (let e = 0; e < nE; e++) if ((this.edges[e * 5 + 2] & flag) && find(this.edges[e * 5]) === best) this.main[e] |= bit;
    }
    this.buildGrid();
    return this;
  }

  // Griglia spaziale dei segmenti (celle da 60 m) per trovare la strada più vicina.
  // È compatta: niente oggetti per cella, solo array di numeri.
  //  - cellKey: numero della cella (colonna * gridH + riga), solo le celle non vuote, in ordine
  //  - rowStart: per ogni colonna, dove cominciano le sue celle in cellKey
  //  - cellStart: per ogni cella, dove cominciano i suoi segmenti in cellItems
  //  - cellItems: coppie (arco, pezzo k) una dopo l'altra
  buildGrid() {
    const nE = this.nE, edges = this.edges, geom = this.geom;
    // 1) riquadro occupato dalle strade (in celle)
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let e = 0; e < nE; e++) {
      const off = edges[e * 5 + 3], n = edges[e * 5 + 4];
      for (let k = 0; k < n; k++) {
        const x = geom[(off + k) * 2], z = geom[(off + k) * 2 + 1];
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }
    if (!(minX <= maxX)) { minX = maxX = minZ = maxZ = 0; }
    const gx0 = Math.floor(minX / CELL), gz0 = Math.floor(minZ / CELL);
    const W = Math.floor(maxX / CELL) - gx0 + 1, H = Math.floor(maxZ / CELL) - gz0 + 1;
    this.gridX0 = gx0; this.gridZ0 = gz0; this.gridW = W; this.gridH = H;
    // 2) conta quanti segmenti cadono in ogni cella (array temporaneo, poi si butta)
    const count = new Int32Array(W * H);
    const each = (fn) => {
      for (let e = 0; e < nE; e++) {
        const off = edges[e * 5 + 3], n = edges[e * 5 + 4];
        for (let k = 0; k < n - 1; k++) {
          const x0 = geom[(off + k) * 2], z0 = geom[(off + k) * 2 + 1];
          const x1 = geom[(off + k + 1) * 2], z1 = geom[(off + k + 1) * 2 + 1];
          const cx0 = Math.floor(Math.min(x0, x1) / CELL) - gx0, cx1 = Math.floor(Math.max(x0, x1) / CELL) - gx0;
          const cz0 = Math.floor(Math.min(z0, z1) / CELL) - gz0, cz1 = Math.floor(Math.max(z0, z1) / CELL) - gz0;
          for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) fn(cx * H + cz, e, k);
        }
      }
    };
    let total = 0, cells = 0;
    each((c) => { count[c]++; });
    for (let c = 0; c < W * H; c++) if (count[c]) { cells++; total += count[c]; }
    // 3) tiene solo le celle non vuote
    const cellKey = new Int32Array(cells), cellStart = new Int32Array(cells + 1), rowStart = new Int32Array(W + 1);
    let q = 0, acc = 0;
    for (let cx = 0; cx < W; cx++) {
      rowStart[cx] = q;
      for (let cz = 0; cz < H; cz++) {
        const c = cx * H + cz, n = count[c];
        if (!n) continue;
        cellKey[q] = c; cellStart[q] = acc;
        count[c] = acc; // da qui in poi "count" è la posizione di scrittura della cella
        acc += n; q++;
      }
    }
    rowStart[W] = q; cellStart[cells] = acc;
    // 4) riempie le coppie (arco, k) nello stesso ordine di prima
    const items = new Int32Array(total * 2);
    each((c, e, k) => { const p = count[c]++; items[p * 2] = e; items[p * 2 + 1] = k; });
    this.cellKey = cellKey; this.cellStart = cellStart; this.rowStart = rowStart; this.cellItems = items;
  }
  // posizione della cella (i, j) in cellKey, oppure -1 se vuota
  cellIndex(i, j) {
    const cx = i - this.gridX0, cz = j - this.gridZ0;
    if (cx < 0 || cz < 0 || cx >= this.gridW || cz >= this.gridH) return -1;
    const key = cx * this.gridH + cz, K = this.cellKey;
    let lo = this.rowStart[cx], hi = this.rowStart[cx + 1] - 1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1, v = K[m];
      if (v === key) return m;
      if (v < key) lo = m + 1; else hi = m - 1;
    }
    return -1;
  }

  flags(e) { return this.edges[e * 5 + 2] & 255; }
  cls(e) { return this.edges[e * 5 + 2] >> 8; }
  // strade chiuse per lavori: niente auto, moto e onewheel (a piedi si passa sul marciapiede)
  allowed(e, mode) { return mode === 'foot' ? !!(this.main[e] & 2) : !!(this.main[e] & 1) && !(this.closed && this.closed.has(e)); }

  // Punto più vicino sulla rete per una modalità; restituisce {e, k, t, x, z, d}
  nearest(x, z, mode = 'car', maxR = 400) {
    let best = null;
    const items = this.cellItems, start = this.cellStart, edges = this.edges, geom = this.geom;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let r = 0; r <= Math.ceil(maxR / CELL); r++) {
      for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
        if (r > 0 && i > cx - r && i < cx + r && j > cz - r && j < cz + r) continue;
        const c = this.cellIndex(i, j); if (c < 0) continue;
        for (let q = start[c] * 2, qEnd = start[c + 1] * 2; q < qEnd; q += 2) {
          const e = items[q], k = items[q + 1];
          if (mode && !this.allowed(e, mode)) continue;
          const off = edges[e * 5 + 3];
          const x0 = geom[(off + k) * 2], z0 = geom[(off + k) * 2 + 1];
          const x1 = geom[(off + k + 1) * 2], z1 = geom[(off + k + 1) * 2 + 1];
          const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L2));
          const px = x0 + dx * t, pz = z0 + dz * t, d = Math.hypot(px - x, pz - z);
          if (!best || d < best.d) best = { e, k, t, x: px, z: pz, d };
        }
      }
      if (best && best.d < r * CELL) break;
    }
    return best;
  }

  // Percorso migliore tra due punti. mode: 'car' (rispetta i sensi unici) o 'foot'. Restituisce array piatto [x,z,...]
  route(x0, z0, x1, z1, mode = 'car', opts = {}) {
    const s = this.nearest(x0, z0, mode), g = this.nearest(x1, z1, mode);
    if (!s || !g) return null;
    const nodes = this.nodes, edges = this.edges, N = this.nN;
    const gx = nodes[edges[g.e * 5] * 2], gz = nodes[edges[g.e * 5] * 2 + 1];
    const goalA = edges[g.e * 5], goalB = edges[g.e * 5 + 1];
    // memoria di lavoro riusata tra una ricerca e l'altra: un nodo vale solo se il suo
    // "timbro" è quello della ricerca in corso (così non si azzera tutto ogni volta)
    if (!this._gScore || this._gScore.length !== N) {
      this._gScore = new Float32Array(N); this._came = new Int32Array(N); this._stamp = new Uint32Array(N); this._gen = 0;
      this._heap = new MinHeap();
    }
    if (++this._gen >= 0xffffffff) { this._stamp.fill(0); this._gen = 1; }
    const gScore = this._gScore, came = this._came, stamp = this._stamp, gen = this._gen;
    const touch = (v) => { if (stamp[v] !== gen) { stamp[v] = gen; gScore[v] = Infinity; came[v] = -1; } };
    const heap = this._heap; heap.clear();
    const jitter = opts.jitter || 0, seed = opts.seed || 1;
    const cost = (e) => {
      let c = this.len[e];
      const cl = this.cls(e);
      if (mode === 'car') { if (cl >= 8) c *= 1.6; else if (cl <= 4) c *= 0.75; else if (cl === 5) c *= 0.9; }
      if (mode === 'foot' && cl <= 5) c *= 1.15;
      if (jitter) c *= 1 + jitter * (((e * 2654435761 + seed * 40503) >>> 0) % 1000) / 1000;
      return c;
    };
    // si parte dai due estremi dell'arco di partenza
    const sa = edges[s.e * 5], sb = edges[s.e * 5 + 1], sOne = this.flags(s.e) & F_ONEWAY;
    const lenS = this.len[s.e];
    const tAlong = this.alongFraction(s);
    touch(sa); touch(sb);
    if (!(mode === 'car' && sOne && !opts.ignoreOneway)) { gScore[sa] = lenS * tAlong; came[sa] = -2; heap.push(sa, gScore[sa]); }
    gScore[sb] = Math.min(gScore[sb], lenS * (1 - tAlong)); came[sb] = -2; heap.push(sb, gScore[sb]);
    let found = -1, iter = 0;
    const maxIter = Math.max(400000, N); // con la mappa grande si può esplorare di più
    while (heap.size && iter++ < maxIter) {
      const u = heap.pop();
      if (u === goalA || u === goalB) { found = u; break; }
      const gu = gScore[u];
      for (let i = this.adjStart[u]; i < this.adjStart[u + 1]; i++) {
        const de = this.adj[i], e = de >> 1, back = de & 1;
        if (!this.allowed(e, mode)) continue;
        if (back && mode === 'car' && !opts.ignoreOneway && (this.flags(e) & F_ONEWAY)) continue;
        const v = back ? edges[e * 5] : edges[e * 5 + 1];
        const ng = gu + cost(e);
        touch(v);
        if (ng < gScore[v]) {
          gScore[v] = ng; came[v] = de;
          heap.push(v, ng + Math.hypot(nodes[v * 2] - gx, nodes[v * 2 + 1] - gz) * 0.9);
        }
      }
    }
    if (found < 0) return mode === 'car' && !opts.ignoreOneway ? this.route(x0, z0, x1, z1, mode, { ...opts, ignoreOneway: true }) : null;
    // ricostruzione
    const segs = [];
    let v = found;
    while (came[v] >= 0) { const de = came[v]; segs.push(de); const e = de >> 1; v = (de & 1) ? edges[e * 5 + 1] : edges[e * 5]; }
    segs.reverse();
    this.lastEdges = segs.map((de) => de >> 1);
    const pts = [s.x, s.z];
    const geo = this.geom;
    // tratto parziale dell'arco di partenza (dal punto alla prima intersezione)
    { const off = edges[s.e * 5 + 3], n = edges[s.e * 5 + 4];
      if (v === sa) for (let k = s.k; k >= 0; k--) pts.push(geo[(off + k) * 2], geo[(off + k) * 2 + 1]);
      else for (let k = s.k + 1; k < n; k++) pts.push(geo[(off + k) * 2], geo[(off + k) * 2 + 1]); }
    for (const de of segs) this.pushEdgeGeom(de >> 1, de & 1, pts);
    // tratto parziale dell'arco d'arrivo
    { const off = edges[g.e * 5 + 3], n = edges[g.e * 5 + 4];
      if (found === goalA) for (let k = 1; k <= g.k; k++) pts.push(geo[(off + k) * 2], geo[(off + k) * 2 + 1]);
      else for (let k = n - 2; k > g.k; k--) pts.push(geo[(off + k) * 2], geo[(off + k) * 2 + 1]); }
    pts.push(g.x, g.z);
    return pts;
  }
  alongFraction(p) {
    const e = p.e, off = this.edges[e * 5 + 3];
    let acc = 0;
    for (let k = 0; k < p.k; k++) acc += Math.hypot(this.geom[(off + k + 1) * 2] - this.geom[(off + k) * 2], this.geom[(off + k + 1) * 2 + 1] - this.geom[(off + k) * 2 + 1]);
    const segL = Math.hypot(this.geom[(off + p.k + 1) * 2] - this.geom[(off + p.k) * 2], this.geom[(off + p.k + 1) * 2 + 1] - this.geom[(off + p.k) * 2 + 1]);
    return Math.min(1, (acc + segL * p.t) / (this.len[e] || 1));
  }
  pushEdgeGeom(e, back, pts) {
    const off = this.edges[e * 5 + 3], n = this.edges[e * 5 + 4];
    if (!back) for (let k = 1; k < n; k++) pts.push(this.geom[(off + k) * 2], this.geom[(off + k) * 2 + 1]);
    else for (let k = n - 2; k >= 0; k--) pts.push(this.geom[(off + k) * 2], this.geom[(off + k) * 2 + 1]);
  }
  edgePoints(e) {
    const off = this.edges[e * 5 + 3], n = this.edges[e * 5 + 4];
    return this.geom.subarray(off * 2, (off + n) * 2);
  }
}

// Coda con priorità su array di numeri (si allarga da sola e si riusa tra le ricerche)
class MinHeap {
  constructor() { this.k = new Int32Array(1024); this.p = new Float64Array(1024); this.n = 0; }
  get size() { return this.n; }
  clear() { this.n = 0; }
  push(k, p) {
    if (this.n === this.k.length) {
      const k2 = new Int32Array(this.n * 2); k2.set(this.k); this.k = k2;
      const p2 = new Float64Array(this.n * 2); p2.set(this.p); this.p = p2;
    }
    const K = this.k, P = this.p; let i = this.n++;
    while (i > 0) { const j = (i - 1) >> 1; if (P[j] <= p) break; K[i] = K[j]; P[i] = P[j]; i = j; }
    K[i] = k; P[i] = p;
  }
  pop() {
    const K = this.k, P = this.p, top = K[0];
    const n = --this.n;
    if (n > 0) {
      const lk = K[n], lp = P[n];
      let i = 0;
      while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && P[c + 1] < P[c]) c++; if (P[c] >= lp) break; K[i] = K[c]; P[i] = P[c]; i = c; }
      K[i] = lk; P[i] = lp;
    }
    return top;
  }
}
