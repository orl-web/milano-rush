// Scarica il centro di una città da OpenStreetMap con l'API Overpass (a pezzi) e lo scrive nello STESSO formato
// di extract-milano.mjs, così il resto della pipeline (convert-all, merge-chunks, build-graph, build-extras) non cambia.
// Serve per le capitali UE (zona piccola: niente estratti PBF nazionali da diversi GB).
// Uso: node --max-old-space-size=4096 tools/fetch-overpass.mjs --city <id>
// Output: <rawDir>/tile_<r>_<c>.json -> { bbox, elements } e <rawDir>/signals.json
// Le risposte di Overpass restano in <rawDir>/overpass_<r>_<c>.json: se il comando si interrompe riparte da dove era.
import { writeFileSync, readFileSync, renameSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { AREA, GRID, CITY } from './geo.mjs';

const OUT = CITY.rawDir;
mkdirSync(OUT, { recursive: true });
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// stessi elementi che tiene extract-milano.mjs
function query(b) {
  const bb = `${b.s.toFixed(6)},${b.w.toFixed(6)},${b.n.toFixed(6)},${b.e.toFixed(6)}`;
  return `[out:json][timeout:240][maxsize:1073741824];
(
  way["highway"](${bb});
  way["building"](${bb}); relation["building"]["type"="multipolygon"](${bb});
  way["building:part"](${bb}); relation["building:part"]["type"="multipolygon"](${bb});
  way["leisure"~"^(park|garden|pitch|playground|stadium|sports_centre|track)$"](${bb}); relation["leisure"~"^(park|garden|pitch|playground|stadium|sports_centre|track)$"]["type"="multipolygon"](${bb});
  way["landuse"~"^(grass|forest|recreation_ground|meadow|village_green|cemetery|railway|construction|flowerbed)$"](${bb}); relation["landuse"~"^(grass|forest|recreation_ground|meadow|village_green|cemetery|railway|construction|flowerbed)$"]["type"="multipolygon"](${bb});
  way["natural"~"^(water|wood|scrub|grassland)$"](${bb}); relation["natural"~"^(water|wood|scrub|grassland)$"]["type"="multipolygon"](${bb});
  way["waterway"~"^(canal|river|stream)$"](${bb});
  way["railway"~"^(tram|rail|light_rail|subway|narrow_gauge)$"](${bb});
  way["barrier"~"^(wall|fence|retaining_wall|city_wall)$"](${bb});
  way["amenity"="parking"](${bb}); relation["amenity"="parking"]["type"="multipolygon"](${bb});
  way["place"="square"](${bb}); relation["place"="square"]["type"="multipolygon"](${bb});
  relation["highway"="pedestrian"]["type"="multipolygon"](${bb});
  way["man_made"="bridge"](${bb});
  node["highway"="traffic_signals"](${bb}); node["crossing"="traffic_signals"](${bb}); node["railway"="tram_stop"](${bb});
);
out body geom qt;`;
}

// OVERPASS_START sceglie da quale server partire: più città insieme usano server diversi
const START = Number(process.env.OVERPASS_START) || 0;
async function fetchTile(q, label, tries = 12) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    const url = ENDPOINTS[(START + attempt - 1) % ENDPOINTS.length];
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'osm-racing-game-dev/0.1' }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(400_000) });
      if (res.status === 429 || res.status >= 500) { console.log(`[${label}] ${url.split('/')[2]} HTTP ${res.status}, aspetto`); await sleep(20_000 * attempt); continue; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const json = JSON.parse(text);
      if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) { console.log(`[${label}] ${json.remark}`); await sleep(15_000 * attempt); continue; }
      if (!Array.isArray(json.elements)) throw new Error('risposta senza elements');
      return text;
    } catch (e) { console.log(`[${label}] errore ${e.message}`); await sleep(15_000 * attempt); }
  }
  throw new Error(`[${label}] fallito dopo ${tries} tentativi`);
}

const dLat = (AREA.n - AREA.s) / GRID, dLon = (AREA.e - AREA.w) / GRID;
const box = (r, c) => ({ s: AREA.s + r * dLat, n: AREA.s + (r + 1) * dLat, w: AREA.w + c * dLon, e: AREA.w + (c + 1) * dLon });
const inArea = (la, lo) => la >= AREA.s && la <= AREA.n && lo >= AREA.w && lo <= AREA.e;
const r7 = (v) => Math.round(v * 1e7) / 1e7;

// 1) scarica: prima tutto il centro in una richiesta sola (molto più veloce: una sola attesa in coda);
//    se il server non ce la fa, a pezzi (quelli già scaricati si tengono)
const ALL = join(OUT, 'overpass_all.json');
let single = existsSync(ALL);
if (!single && !existsSync(join(OUT, 'overpass_0_0.json'))) {
  try {
    const t0 = Date.now();
    const text = await fetchTile(query(AREA), `${CITY.id} tutto`, 4);
    writeFileSync(ALL + '.tmp', text); renameSync(ALL + '.tmp', ALL); single = true;
    console.log(`${CITY.name}: ${(text.length / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } catch (e) { console.log(`${CITY.name}: richiesta unica non riuscita (${e.message}), scarico a pezzi`); }
}
if (!single) for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
  const f = join(OUT, `overpass_${r}_${c}.json`);
  if (existsSync(f)) continue;
  const t0 = Date.now();
  const text = await fetchTile(query(box(r, c)), `${CITY.id} ${r},${c}`);
  writeFileSync(f + '.tmp', text); renameSync(f + '.tmp', f);
  console.log(`${CITY.name} pezzo ${r},${c}: ${(text.length / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await sleep(4000); // gentilezza verso il server pubblico
}

// 2) unisce i pezzi (un elemento a cavallo di due pezzi arriva due volte) e scrive le tessere nel formato di extract-milano
const seen = new Set(), tiles = [], signals = [];
for (let i = 0; i < GRID * GRID; i++) tiles.push([]);
const tileOf = (la, lo) => Math.min(GRID - 1, Math.max(0, Math.floor((la - AREA.s) / dLat))) * GRID + Math.min(GRID - 1, Math.max(0, Math.floor((lo - AREA.w) / dLon)));
const stats = { ways: 0, relations: 0, signals: 0, dropped: 0 };
const sources = single ? [ALL] : Array.from({ length: GRID * GRID }, (_, i) => join(OUT, `overpass_${Math.floor(i / GRID)}_${i % GRID}.json`));
for (const src of sources) {
  const els = JSON.parse(readFileSync(src, 'utf8')).elements;
  for (const el of els) {
    const key = el.type[0] + el.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const tags = el.tags || {};
    if (el.type === 'node') {
      if (!inArea(el.lat, el.lon)) continue;
      const kind = tags.railway === 'tram_stop' ? 'tram_stop' : tags.highway === 'traffic_signals' ? 'signals' : 'crossing';
      signals.push({ id: el.id, lat: r7(el.lat), lon: r7(el.lon), kind, wayCount: 0 }); stats.signals++;
    } else if (el.type === 'way') {
      if (!el.geometry || el.geometry.length < 2) { stats.dropped++; continue; }
      // come extract-milano: si tengono i punti dentro la zona (le vie tagliate restano col loro pezzo interno)
      const g = [], n = [];
      el.geometry.forEach((p, i) => { if (p && inArea(p.lat, p.lon)) { g.push(r7(p.lat), r7(p.lon)); n.push(el.nodes[i]); } });
      if (g.length < 4) { stats.dropped++; continue; }
      const out = { t: 'w', id: el.id, tags, g };
      if (tags.highway || tags.railway === 'tram') out.n = n;
      tiles[tileOf(g[0], g[1])].push(out); stats.ways++;
    } else if (el.type === 'relation') {
      const m = [];
      for (const mb of el.members || []) {
        if (mb.type !== 'way' || !mb.geometry) continue;
        const g = [];
        for (const p of mb.geometry) if (p && inArea(p.lat, p.lon)) g.push(r7(p.lat), r7(p.lon));
        if (g.length >= 4) m.push({ role: mb.role, g });
      }
      if (!m.length) { stats.dropped++; continue; }
      tiles[tileOf(m[0].g[0], m[0].g[1])].push({ t: 'r', id: el.id, tags, m }); stats.relations++;
    }
  }
}
for (const f of readdirSync(OUT)) if (/^tile_\d+_\d+\.json$/.test(f)) rmSync(join(OUT, f));
for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
  writeFileSync(join(OUT, `tile_${r}_${c}.json`), `{"bbox":${JSON.stringify(box(r, c))},"elements":[\n${tiles[r * GRID + c].map((e) => JSON.stringify(e)).join(',\n')}\n]}`);
}
writeFileSync(join(OUT, 'signals.json'), JSON.stringify(signals));
console.log(`${CITY.name}: vie ${stats.ways}, multipoligoni ${stats.relations}, semafori/fermate ${stats.signals}, scartati ${stats.dropped}`);
