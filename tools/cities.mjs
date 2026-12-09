// Le città che la pipeline sa importare. Ogni script di tools/ accetta "--city <id>" (se manca: milano).
//   pbf:    estratto OpenStreetMap (Geofabrik) da cui partire
//   origin: punto (0,0) della mappa di gioco; la proiezione usa la SUA latitudine
//   inner:  rettangolo a dettaglio pieno (lat/lon)
//   outer:  zona esterna alleggerita con le regole di tools/lighten.mjs:
//           { circle: metri dall'origine } oppure { rect: { s, w, n, e } } oppure null (nessuna zona esterna)
//   lighten: (facoltativo) regole di alleggerimento diverse da quelle di base, vedi OUTER in lighten.mjs
//   grid:   la zona viene divisa in grid×grid tessere per lavorare a pezzi
//   maxHeight: (facoltativo) altezza massima degli edifici in metri, default 220
// Per le prove si possono cambiare le cartelle di uscita con "--parts <dir>" e "--out <dir>".
// Cartelle: Milano usa data/raw, data/parts, public/map (come sempre);
// le altre città data/<id>/raw, data/<id>/parts, public/map/<id>/.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAPITALS, capitalBox } from '../src/capitals.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const CITIES = {
  milano: {
    name: 'Milano',
    pbf: 'data/nord-ovest.osm.pbf',
    origin: { lat: 45.4642, lon: 9.19 },            // Piazza del Duomo
    inner: { s: 45.3860, w: 9.0400, n: 45.5370, e: 9.2790 }, // Comune di Milano
    outer: { circle: 40000 },                       // hinterland: 40 km dal Duomo
    grid: 16,
  },
  barcellona: {
    name: 'Barcellona',
    pbf: 'data/cataluna.osm.pbf',
    origin: { lat: 41.3874, lon: 2.1686 },          // Plaça de Catalunya
    inner: { s: 41.320, w: 2.052, n: 41.469, e: 2.229 }, // tutto il comune
    outer: null,
    grid: 8,
  },
  newyork: {
    name: 'New York',
    pbf: 'data/new-york.osm.pbf',
    origin: { lat: 40.7580, lon: -73.9855 },        // Times Square
    inner: { s: 40.700, w: -74.020, n: 40.882, e: -73.907 }, // Manhattan
    outer: { rect: { s: 40.477, w: -74.259, n: 40.917, e: -73.700 } }, // i cinque distretti
    grid: 16,
    maxHeight: 545, // grattacieli: One World Trade Center arriva a 541 m
  },
};

// Capitali UE: solo il centro (7 × 7 km), scaricato da Overpass a pezzi (tools/fetch-overpass.mjs) invece che da un estratto PBF
for (const [id, c] of Object.entries(CAPITALS)) {
  CITIES[id] = { name: c.name, overpass: true, origin: { lat: c.origin[0], lon: c.origin[1] }, inner: capitalBox(c), outer: null, grid: 3 };
}

// Legge "--city <id>" (anche "--city=<id>") e restituisce la città e gli altri argomenti
export function parseArgs(argv = process.argv.slice(2)) {
  let id = 'milano'; const rest = []; const dirs = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--city') id = argv[++i];
    else if (a.startsWith('--city=')) id = a.slice(7);
    else if (a === '--out' || a === '--parts') dirs[a.slice(2)] = argv[++i]; // solo per prove: altre cartelle di uscita
    else rest.push(a);
  }
  return { id, rest, dirs };
}

const { id, rest, dirs } = parseArgs();
if (!CITIES[id]) {
  console.error(`Città sconosciuta: "${id}". Città disponibili: ${Object.keys(CITIES).join(', ')}`);
  process.exit(2);
}
const base = CITIES[id];
const isMilano = id === 'milano';
export const CITY = {
  id, ...base,
  pbfPath: base.pbf ? join(ROOT, base.pbf) : null,
  rawDir: isMilano ? join(ROOT, 'data', 'raw') : join(ROOT, 'data', id, 'raw'),
  partsDir: dirs.parts ? dirs.parts : isMilano ? join(ROOT, 'data', 'parts') : join(ROOT, 'data', id, 'parts'),
  outDir: dirs.out ? dirs.out : isMilano ? join(ROOT, 'public', 'map') : join(ROOT, 'public', 'map', id),
};
// argomenti rimasti dopo aver tolto --city (per esempio riga e colonna in convert-tile)
export const ARGS = rest;
