// Converte tutte le tessere di una città con convert-tile.mjs, alcune in parallelo.
// Uso: node tools/convert-all.mjs [--city <id>] [quante insieme, default 8]
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GRID, CITY } from './geo.mjs';
import { ARGS } from './cities.mjs';

const script = join(dirname(fileURLToPath(import.meta.url)), 'convert-tile.mjs');
const jobs = Math.max(1, Number(ARGS[0]) || 8);
const todo = [];
for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) todo.push([r, c]);
const total = todo.length;
const t0 = Date.now();
let failed = 0, done = 0;

function run([r, c]) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['--max-old-space-size=3072', script, '--city', CITY.id, String(r), String(c)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => {
      done++;
      if (code !== 0) { failed++; console.error(`ERRORE nella tessera ${r} ${c} (codice ${code})`); }
      else console.log(`[${done}/${total}] ${out.split('\n')[0]}`);
      resolve();
    });
  });
}
async function worker() { while (todo.length) await run(todo.shift()); }
await Promise.all(Array.from({ length: jobs }, worker));
console.log(`${CITY.name}: ${GRID * GRID} tessere convertite in ${((Date.now() - t0) / 1000).toFixed(0)}s${failed ? `, ${failed} con errori` : ''}`);
process.exit(failed ? 1 : 0);
