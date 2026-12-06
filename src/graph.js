// Grafo stradale di Milano: caricamento, ricerca del punto più vicino, percorso migliore (A*).
export const F_CAR = 1, F_FOOT = 2, F_ONEWAY = 4, F_TRAM = 16, F_BRIDGE = 32;
const CELL = 60;

export class RoadGraph {
  async load(url) {
    const buf = await (await fetch(url)).arrayBuffer();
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
    for (const [bit, flag] of [[1, F_CAR], [2, F_FOOT]]) {
      const parent = new Int32Array(nN); for (let i = 0; i < nN; i++) parent[i] = i;
      const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      for (let e = 0; e < nE; e++) if (this.edges[e * 5 + 2] & flag) { const ra = find(this.edges[e * 5]), rb = find(this.edges[e * 5 + 1]); if (ra !== rb) parent[ra] = rb; }
      const size = new Map();
      for (let e = 0; e < nE; e++) if (this.edges[e * 5 + 2] & flag) { const r = find(this.edges[e * 5]); size.set(r, (size.get(r) || 0) + this.len[e]); }
      let best = -1, bestL = -1; for (const [r, L] of size) if (L > bestL) { bestL = L; best = r; }
      for (let e = 0; e < nE; e++) if ((this.edges[e * 5 + 2] & flag) && find(this.edges[e * 5]) === best) this.main[e] |= bit;
    }
    // griglia spaziale dei segmenti per trovare la strada più vicina
    this.grid = new Map();
    for (let e = 0; e < nE; e++) {
      const off = this.edges[e * 5 + 3], n = this.edges[e * 5 + 4];
      for (let k = 0; k < n - 1; k++) {
        const x0 = this.geom[(off + k) * 2], z0 = this.geom[(off + k) * 2 + 1];
        const x1 = this.geom[(off + k + 1) * 2], z1 = this.geom[(off + k + 1) * 2 + 1];
        const cx0 = Math.floor(Math.min(x0, x1) / CELL), cx1 = Math.floor(Math.max(x0, x1) / CELL);
        const cz0 = Math.floor(Math.min(z0, z1) / CELL), cz1 = Math.floor(Math.max(z0, z1) / CELL);
        for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
          const key = cx * 100000 + cz; let l = this.grid.get(key);
          if (!l) { l = []; this.grid.set(key, l); }
          l.push(e, k);
        }
      }
    }
    return this;
  }
  flags(e) { return this.edges[e * 5 + 2] & 255; }
  cls(e) { return this.edges[e * 5 + 2] >> 8; }
  // strade chiuse per lavori: niente auto, moto e onewheel (a piedi si passa sul marciapiede)
  allowed(e, mode) { return mode === 'foot' ? !!(this.main[e] & 2) : !!(this.main[e] & 1) && !(this.closed && this.closed.has(e)); }

  // Punto più vicino sulla rete per una modalità; restituisce {e, k, t, x, z, d}
  nearest(x, z, mode = 'car', maxR = 400) {
    let best = null;
    for (let r = 0; r <= Math.ceil(maxR / CELL); r++) {
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
        if (r > 0 && i > cx - r && i < cx + r && j > cz - r && j < cz + r) continue;
        const l = this.grid.get(i * 100000 + j); if (!l) continue;
        for (let q = 0; q < l.length; q += 2) {
          const e = l[q], k = l[q + 1];
          if (mode && !this.allowed(e, mode)) continue;
          const off = this.edges[e * 5 + 3];
          const x0 = this.geom[(off + k) * 2], z0 = this.geom[(off + k) * 2 + 1];
          const x1 = this.geom[(off + k + 1) * 2], z1 = this.geom[(off + k + 1) * 2 + 1];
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
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const heap = new MinHeap();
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
    if (!(mode === 'car' && sOne && !opts.ignoreOneway)) { gScore[sa] = lenS * tAlong; came[sa] = -2; heap.push(sa, gScore[sa]); }
    gScore[sb] = Math.min(gScore[sb], lenS * (1 - tAlong)); came[sb] = -2; heap.push(sb, gScore[sb]);
    let found = -1, iter = 0;
    while (heap.size && iter++ < 400000) {
      const u = heap.pop();
      if (u === goalA || u === goalB) { found = u; break; }
      const gu = gScore[u];
      for (let i = this.adjStart[u]; i < this.adjStart[u + 1]; i++) {
        const de = this.adj[i], e = de >> 1, back = de & 1;
        if (!this.allowed(e, mode)) continue;
        if (back && mode === 'car' && !opts.ignoreOneway && (this.flags(e) & F_ONEWAY)) continue;
        const v = back ? edges[e * 5] : edges[e * 5 + 1];
        const ng = gu + cost(e);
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

class MinHeap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(k, p) {
    const K = this.k, P = this.p; let i = K.length; K.push(k); P.push(p);
    while (i > 0) { const j = (i - 1) >> 1; if (P[j] <= p) break; K[i] = K[j]; P[i] = P[j]; i = j; }
    K[i] = k; P[i] = p;
  }
  pop() {
    const K = this.k, P = this.p, top = K[0], lk = K.pop(), lp = P.pop();
    if (K.length) {
      let i = 0; const n = K.length;
      while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && P[c + 1] < P[c]) c++; if (P[c] >= lp) break; K[i] = K[c]; P[i] = P[c]; i = c; }
      K[i] = lk; P[i] = lp;
    }
    return top;
  }
}
