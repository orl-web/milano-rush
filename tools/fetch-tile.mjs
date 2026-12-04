// Scarica una tessera della mappa di Milano da OpenStreetMap (Overpass API).
// Uso: node tools/fetch-tile.mjs <riga> <colonna>      (griglia 4x4, 0..3)
//      node tools/fetch-tile.mjs test                  (piccola zona di prova attorno al Duomo)
// Output: data/raw/tile_<r>_<c>.json  (oppure data/raw/test.json)
import { writeFileSync, renameSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'data', 'raw');
mkdirSync(OUT_DIR, { recursive: true });

// Confini del Comune di Milano (con un piccolo margine)
export const MILANO = { s: 45.3860, w: 9.0400, n: 45.5370, e: 9.2790 };
export const GRID = 4;

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

function tileBBox(r, c) {
  const dLat = (MILANO.n - MILANO.s) / GRID;
  const dLon = (MILANO.e - MILANO.w) / GRID;
  return { s: MILANO.s + r * dLat, n: MILANO.s + (r + 1) * dLat, w: MILANO.w + c * dLon, e: MILANO.w + (c + 1) * dLon };
}

function query(b) {
  const bb = `${b.s.toFixed(6)},${b.w.toFixed(6)},${b.n.toFixed(6)},${b.e.toFixed(6)}`;
  return `[out:json][timeout:180][maxsize:536870912];
(
  way["highway"](${bb});
  way["building"](${bb});
  relation["building"](${bb});
  way["building:part"](${bb});
  way["leisure"~"^(park|garden|pitch|playground|stadium|sports_centre)$"](${bb});
  relation["leisure"~"^(park|garden)$"](${bb});
  way["landuse"~"^(grass|forest|recreation_ground|meadow|village_green|cemetery|railway|construction)$"](${bb});
  relation["landuse"~"^(grass|forest|cemetery)$"](${bb});
  way["natural"~"^(water|wood|scrub)$"](${bb});
  relation["natural"="water"](${bb});
  way["waterway"~"^(canal|river|stream)$"](${bb});
  way["railway"~"^(tram|rail|light_rail)$"](${bb});
  way["barrier"~"^(wall|fence)$"](${bb});
);
out body geom;`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(q, label) {
  let attempt = 0;
  while (attempt < 12) {
    const url = ENDPOINTS[attempt % ENDPOINTS.length];
    attempt++;
    try {
      console.log(`[${label}] tentativo ${attempt} -> ${url}`);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'osm-racing-game-dev/0.1' },
        body: 'data=' + encodeURIComponent(q),
        signal: AbortSignal.timeout(300_000),
      });
      if (res.status === 429 || res.status === 504 || res.status >= 500) {
        const wait = 15_000 * attempt;
        console.log(`[${label}] HTTP ${res.status}, attendo ${wait / 1000}s`);
        await sleep(wait);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const text = await res.text();
      const json = JSON.parse(text);
      if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
        console.log(`[${label}] Overpass remark: ${json.remark} — riprovo`);
        await sleep(10_000 * attempt);
        continue;
      }
      if (!Array.isArray(json.elements)) throw new Error('Risposta senza elements');
      return { text, json };
    } catch (err) {
      console.log(`[${label}] errore: ${err.message}`);
      await sleep(10_000 * attempt);
    }
  }
  throw new Error(`[${label}] fallito dopo 12 tentativi`);
}

async function main() {
  const args = process.argv.slice(2);
  let bbox, name;
  if (args[0] === 'test') {
    bbox = { s: 45.4630, n: 45.4655, w: 9.1880, e: 9.1925 };
    name = 'test';
  } else {
    const r = Number(args[0]), c = Number(args[1]);
    if (!(r >= 0 && r < GRID && c >= 0 && c < GRID)) {
      console.error('Uso: node tools/fetch-tile.mjs <riga 0-3> <colonna 0-3> | test');
      process.exit(2);
    }
    bbox = tileBBox(r, c);
    name = `tile_${r}_${c}`;
  }
  const out = join(OUT_DIR, `${name}.json`);
  if (existsSync(out) && !args.includes('--force')) {
    console.log(`[${name}] esiste già (${(statSync(out).size / 1e6).toFixed(1)} MB). Usa --force per riscaricare.`);
    return;
  }
  const { text, json } = await fetchWithRetry(query(bbox), name);
  const tmp = out + '.tmp';
  writeFileSync(tmp, text);
  renameSync(tmp, out);
  const counts = { highway: 0, building: 0, other: 0, relations: 0 };
  for (const el of json.elements) {
    if (el.type === 'relation') counts.relations++;
    const t = el.tags || {};
    if (t.highway) counts.highway++;
    else if (t.building || t['building:part']) counts.building++;
    else counts.other++;
  }
  console.log(`OK ${name}: ${(text.length / 1e6).toFixed(1)} MB, elementi=${json.elements.length}, strade=${counts.highway}, edifici=${counts.building}, altro=${counts.other}, relazioni=${counts.relations}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
