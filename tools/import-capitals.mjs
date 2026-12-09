// Importa le capitali UE una dopo l'altra: download da Overpass, conversione, unione dei chunk, rete stradale, tram e semafori.
// Uso: node tools/import-capitals.mjs [id id ...] [--force]     (senza id: tutte; le città già pronte si saltano)
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAPITALS } from '../src/capitals.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const force = args.includes('--force');
const ids = args.filter((a) => !a.startsWith('--'));
const list = ids.length ? ids : Object.keys(CAPITALS);
const steps = [['fetch-overpass.mjs'], ['convert-all.mjs', '4'], ['merge-chunks.mjs'], ['build-graph.mjs'], ['build-extras.mjs']];
const failed = [];
// tre città alla volta, ognuna su un server Overpass diverso (vedi OVERPASS_START in fetch-overpass.mjs)
const LANES = Math.max(1, Number((args.find((a) => a.startsWith('--lanes=')) || '').slice(8)) || 3);
const queue = [...list];
async function lane(k) { while (queue.length) await importCity(queue.shift(), k); }
function run(script, id, extra, k) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['--max-old-space-size=4096', join(ROOT, 'tools', script), '--city', id, ...extra], { cwd: ROOT, env: { ...process.env, OVERPASS_START: String(k) } });
    const tag = (d) => String(d).split(/\r?\n/).filter(Boolean).map((l) => `[${id}] ${l}`).join('\n') + '\n';
    p.stdout.on('data', (d) => process.stdout.write(tag(d))); p.stderr.on('data', (d) => process.stderr.write(tag(d)));
    p.on('close', resolve);
  });
}
async function importCity(id, k) {
  if (!CAPITALS[id]) { console.error(`Capitale sconosciuta: ${id}`); return; }
  if (!force && existsSync(join(ROOT, 'public', 'map', id, 'graph.bin')) && existsSync(join(ROOT, 'public', 'map', id, 'signals.json'))) { console.log(`== ${id}: già pronta`); return; }
  console.log(`\n== ${CAPITALS[id].name} ==`);
  const t0 = Date.now();
  let ok = true;
  for (const [script, ...extra] of steps) {
    const code = await run(script, id, extra, k);
    if (code !== 0) { console.error(`!! ${id}: ${script} non riuscito (codice ${code})`); ok = false; break; }
  }
  if (!ok) failed.push(id);
  else console.log(`== ${CAPITALS[id].name} pronta in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
}
await Promise.all(Array.from({ length: LANES }, (_, k) => lane(k)));
console.log(failed.length ? `\nNon riuscite: ${failed.join(', ')}` : '\nTutte le capitali richieste sono pronte.');
