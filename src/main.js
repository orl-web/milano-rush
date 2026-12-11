// Milano Rush: ciclo di gioco, menu e mappa, gara, camera, urti tra veicoli, proiettili e HUD.
import * as THREE from 'three';
import { RACES, RACER_COLORS, RACER_NAMES, VEHICLES, WEAPON, VIEW, SURFACES, project, ORIGIN, KX, KZ, CITY, CITY_INFO, MAP_BASE, chooseCity } from './config.js';
import { LANDMARKS } from './landmarks.js';
import { openGlobe } from './globe.js';
import { RoadGraph } from './graph.js';
import { World } from './world.js';
import { Racer } from './racer.js';
import { Traffic } from './traffic.js';
import { Signals } from './signals.js';
import { Trams } from './trams.js';
import { CityMap, Progress } from './citymap.js';
import { VehiclePads } from './pads.js';
import { makeFinishBeacon, makeBullet, makeSpark, blinkHazards, makeStartMarker } from './assets.js';
import { RoadWorks } from './roadworks.js';
import { ParkedRows } from './parking.js';
import { Landmarks } from './landmarks.js';
import { updateBreaks, clearBreaks } from './breakfx.js';
import { Checkpoints } from './checkpoints.js';
import { RoadFx } from './effects.js';
import { Pads, B as PB, menuNav } from './gamepad.js';
import { setupApp } from './app.js';
import { Career, MODELS, buildProfile, raceRewards, levelFromXp } from './progression.js';
// modalità "Cambio mezzo": ogni N secondi tutti passano a un mezzo a caso tra TUTTI i modelli (non solo quelli scelti)
const SWAP_POOL = () => ['car', 'moto', 'onewheel'].flatMap((m) => Object.keys(MODELS[m]).map((id) => [m, id]));
function swapAll() {
  const pool = SWAP_POOL();
  for (const r of S.racers) {
    if (r.finished) continue;
    const [m, id] = pool[(Math.random() * pool.length) | 0];
    r.swapTo(m, id); spark(r.x, r.z, 18, 0xffd23b);
    if (r === S.player) { toast(`🔀 ${MODELS[m][id].name}!`, 2.5); updateChainHud(); }
  }
}
// modalità "Bomba": chi resta sotto i 20 km/h per più di 5 s esplode e passa al mezzo successivo della catena.
// Il conto parte solo dopo che il mezzo ha superato la soglia una volta (o dopo 8 s): così c'è tempo per partire.
// A piedi (ultimo anello della catena) non si esplode più. Per i mezzi lentissimi la soglia è metà della loro velocità.
const BOMB_KMH = 20, BOMB_SEC = 5;
function updateBomb(dt) {
  const el = $('bomb');
  if (!S.bombOn || S.phase !== 'race') { el.classList.add('hidden'); return; }
  let show = null;
  for (const r of S.racers) {
    if (r.finished || r.mode === 'foot' || r.chainIdx >= r.chain.length - 1 || r.sinkT > 0) { r.bombT = 0; continue; }
    if (r.bombMesh !== r.mesh) { r.bombMesh = r.mesh; r.bombT = 0; r.bombArmed = false; r.bombAge = 0; } // mezzo nuovo: si riparte da capo
    r.bombAge += dt;
    const lim = Math.min(BOMB_KMH / 3.6, r.prof.maxSpeed * 0.5);
    if (r.speed >= lim) { r.bombArmed = true; r.bombT = 0; }
    else if (r.bombArmed || r.bombAge > 8) {
      r.bombT += dt;
      if (r.bombT >= BOMB_SEC) {
        r.bombT = 0; spark(r.x, r.z, 40, 0xff5a1e); spark(r.x, r.z, 20, 0xffd23b);
        r.wreck('bomb', true);
        if (r === S.player) { toast('💥 BOOM! Troppo lento', 2.5); updateChainHud(); gp.rumble(1, 1, 600); S.jolt = 0.5; }
        continue;
      }
    }
    if (r === S.player && r.bombT > 0) show = BOMB_SEC - r.bombT;
  }
  el.classList.toggle('hidden', show === null);
  if (show !== null) el.textContent = `💣 ${show.toFixed(1)}`;
}
function updateSwap(dt) {
  const el = $('swap');
  if (!S.swapEvery || !(S.phase === 'race')) { el.classList.add('hidden'); return; }
  S.swapT -= dt;
  if (S.swapT <= 0) { S.swapT += S.swapEvery; swapAll(); }
  el.classList.remove('hidden'); el.classList.toggle('soon', S.swapT <= 5);
  el.textContent = `🔀 ${Math.ceil(S.swapT)}`;
}
import { renderGarage, renderAchievements, profileHeader } from './garage.js';
import { CityLights, litWindowsTexture } from './citylights.js';
import { Christmas, christmasActive } from './christmas.js';
import { Weather, WEATHER, pickWeather } from './weather.js';

const $ = (id) => document.getElementById(id);
const ICON = Object.fromEntries(Object.entries(VEHICLES).map(([k, v]) => [k, v.icon]));

// ---- renderer e scena ----
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SKY = 0xa9c6dd;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, VIEW.fog[0], VIEW.fog[1]);
const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 1400);
const hemi = new THREE.HemisphereLight(0xe4f0ff, 0x8a7a66, 1.15);
scene.add(hemi);
// luce dei fari: di notte illumina la strada davanti al giocatore
const headLight = new THREE.PointLight(0xfff1c8, 0, 38, 1.4);
scene.add(headLight);
const sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const cityLights = new CityLights(scene), christmas = new Christmas(scene), weather = new Weather(scene);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x9d9a92 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// ---- dati ----
const graph = new RoadGraph();
const tramGraph = new RoadGraph();
const world = new World(scene);
// finestre accese di sera (la loro intensità la regola applyClock)
Object.assign(world.mat.wall, { emissive: new THREE.Color(0xffffff), emissiveMap: litWindowsTexture(), emissiveIntensity: 0 }); world.mat.wall.needsUpdate = true;
const traffic = new Traffic(scene, world, graph);
const signals = new Signals(scene, graph);
const trams = new Trams(scene, tramGraph, signals);
const pads = new VehiclePads(scene, graph);
const roadworks = new RoadWorks(scene, world, graph);
const roadFx = new RoadFx(scene, graph);
const parking = new ParkedRows(scene, world, graph);
const landmarks = new Landmarks(scene, world, graph);
const checkpoints = new Checkpoints(scene, world, signals);
const progress = new Progress();
const career = new Career(progress);
let cityMap = null;

// ---- stato ----
const S = { phase: 'menu', race: RACES[0], startMode: 'car', bots: 3, racers: [], player: null, finish: null, time: 0, countdown: 0, bullets: [], sparks: [], camMode: 0, endTimer: 0, revealT: 0, shake: 0, mapOpen: false, free: false, markers: [], nearMarker: null };
const beacon = makeFinishBeacon(); beacon.visible = false; scene.add(beacon);

// ---- menu ----
function buildRaceList() {
  const box = $('races'); box.innerHTML = '';
  if (S.customRace) {
    const b = document.createElement('button');
    b.innerHTML = `★ ${S.customRace.name}<small>${S.customRace.desc}</small>`;
    if (S.race.id === 'custom') b.classList.add('sel');
    b.onclick = () => selectRace('custom');
    box.appendChild(b);
  }
  RACES.forEach((r, i) => {
    const b = document.createElement('button');
    const open = progress.isUnlocked(r.id);
    const best = progress.data.best[r.id];
    b.innerHTML = open ? `${i + 1}. ${r.name}<small>${r.desc}${best ? ` · record ${fmt(best)}` : ''}</small>` : `🔒 ${i + 1}. Nella nebbia<small>Arriva tra i primi 3 nella gara ${i} per scoprirla</small>`;
    b.disabled = !open;
    if (S.race.id === r.id) b.classList.add('sel');
    b.onclick = () => selectRace(r.id);
    box.appendChild(b);
  });
}
function selectRace(id) {
  if (id === 'custom' && S.customRace) { S.race = S.customRace; buildRaceList(); return; }
  if (!progress.isUnlocked(id)) return;
  S.race = RACES.find((r) => r.id === id);
  buildRaceList();
}

// ---- gara libera: partenza e arrivo scelti dal giocatore (monumento dalla lista o punto toccato sulla mappa) ----
S.custom = { start: null, end: null }; S.pickStep = 0;
const unproject = (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX];
function setupCustomRace() {
  for (const id of ['cr-start', 'cr-end']) {
    const sel = $(id);
    sel.innerHTML = '<option value="">— scegli —</option>' + LANDMARKS.filter((L) => L.id !== 'colonne').map((L) => `<option value="${L.id}">${L.name}</option>`).join('') + '<option value="map" disabled>📍 punto sulla mappa</option>';
    sel.onchange = () => {
      const L = LANDMARKS.find((q) => q.id === sel.value);
      if (!L) return;
      S.custom[id === 'cr-start' ? 'start' : 'end'] = { x: L.x, z: L.z, name: L.name };
      makeCustomRace(false);
    };
  }
  $('cr-pick').onclick = () => { S.pickStep = 1; $('cr-hint').textContent = 'Tocca sulla mappa il punto di PARTENZA'; };
  $('cr-make').onclick = () => makeCustomRace(true);
}
function pickPoint(p) {
  if (!p) return;
  const which = S.pickStep === 1 ? 'start' : 'end';
  S.custom[which] = { x: p.x, z: p.z, name: 'punto sulla mappa' };
  const sel = $(which === 'start' ? 'cr-start' : 'cr-end'); sel.value = 'map';
  if (S.pickStep === 1) { S.pickStep = 2; $('cr-hint').textContent = 'Ora tocca il punto di ARRIVO'; }
  else { S.pickStep = 0; makeCustomRace(true); }
}
function makeCustomRace(loud) {
  const { start, end } = S.custom;
  if (!start || !end) { if (loud) $('cr-hint').textContent = 'Scegli sia la partenza sia l\'arrivo'; return; }
  const d = Math.hypot(end.x - start.x, end.z - start.z);
  if (d < 300) { $('cr-hint').textContent = 'Partenza e arrivo troppo vicini: almeno 300 m'; return; }
  const nm = (p) => (p.name === 'punto sulla mappa' ? 'punto scelto' : p.name);
  S.customRace = { id: 'custom', custom: true, name: `${nm(start)} → ${nm(end)}`, desc: `Gara libera · ${(d / 1000).toFixed(1)} km in linea d'aria`, start: unproject(start.x, start.z), end: unproject(end.x, end.z) };
  S.race = S.customRace;
  $('cr-hint').textContent = `Gara pronta: ${S.customRace.name}. Premi Via!`;
  buildRaceList();
}
function refreshProfile() {
  $('profile').innerHTML = profileHeader(career);
  const sel = career.d.sel;
  const names = { car: MODELS.car[sel.car].name, moto: MODELS.moto[sel.moto].name, onewheel: MODELS.onewheel[sel.onewheel].name };
  for (const b of $('vehicles').children) { const v = b.dataset.v; const sm = b.querySelector('em'); if (sm) sm.textContent = v === 'foot' ? '' : names[v]; }
}
// avversari: modelli e potenziamenti a caso, più forti nelle gare più avanzate
function botProfile(raceIdx) {
  const pick = {}, lvl = Math.min(3, Math.floor(raceIdx * 0.8 + Math.random() * 1.5));
  for (const m of Object.keys(MODELS)) { const ids = Object.keys(MODELS[m]).filter((id) => MODELS[m][id].level <= raceIdx + 2); pick[m] = ids[Math.floor(Math.random() * ids.length)]; }
  const upg = { engine: lvl, accel: lvl, brakes: lvl, handling: lvl, armor: Math.max(0, lvl - 1) };
  return (mode) => (mode === 'foot' ? buildProfile('foot') : buildProfile(mode, pick[mode], upg));
}
function buildMenu() {
  buildRaceList();
  for (const b of $('vehicles').children) b.onclick = () => { S.startMode = b.dataset.v; [...$('vehicles').children].forEach((c) => c.classList.remove('sel')); b.classList.add('sel'); };
  $('start').onclick = () => startRace();
  $('explore').onclick = () => startFree();
  $('open-garage').onclick = () => { show('garage'); renderGarage($('garage-panel'), career, 'car', (ev) => { if (ev === 'close') { show('garage', false); } refreshProfile(); }); };
  $('open-ach').onclick = () => { show('achscreen'); renderAchievements($('ach-panel'), career, () => show('achscreen', false)); };
  refreshProfile();
  $('again').onclick = () => startRace();
  $('tomenu').onclick = () => toMenu();
  $('quit').onclick = () => toMenu();
  $('resume').onclick = () => togglePause(false);
  $('map-close').onclick = () => toggleMap(false);
  // città: si sceglie sul mappamondo
  S.city = CITY; $('city-name').textContent = CITY_INFO.name;
  $('open-city').onclick = () => openGlobe(S.city, (c) => { if (c.id !== CITY) { $('city-name').textContent = c.name; chooseCity(c.id); } });
  // riassunto delle opzioni accanto al titolo della sezione richiusa
  // Natale: la scelta si ricorda; cambiarla rifà luminarie e mercatini
  try { S.xmasMode = localStorage.getItem('milanorush-xmas') || 'auto'; } catch { S.xmasMode = 'auto'; }
  try { $('opt-weather').value = localStorage.getItem('milanorush-weather') || 'clear'; } catch { /* ignora */ }
  try { $('opt-swap').value = localStorage.getItem('milanorush-swap') || '0'; } catch { /* ignora */ }
  try { $('opt-bomb').value = localStorage.getItem('milanorush-bomb') || '0'; } catch { /* ignora */ }
  $('opt-bomb').addEventListener('change', () => { try { localStorage.setItem('milanorush-bomb', $('opt-bomb').value); } catch { /* ignora */ } optsSum(); });
  $('opt-swap').addEventListener('change', () => { try { localStorage.setItem('milanorush-swap', $('opt-swap').value); } catch { /* ignora */ } optsSum(); });
  $('opt-weather').addEventListener('change', () => { try { localStorage.setItem('milanorush-weather', $('opt-weather').value); } catch { /* ignora */ } optsSum(); });
  $('opt-xmas').value = S.xmasMode;
  $('opt-xmas').addEventListener('change', () => { S.xmasMode = $('opt-xmas').value; try { localStorage.setItem('milanorush-xmas', S.xmasMode); } catch { /* ignora */ } if (graph.nE) christmas.init(graph, world, christmasActive(S.xmasMode)); });
  const optsSum = () => {
    const t = (id) => $(id).options[$(id).selectedIndex].text.replace(/ \(.*\)/, '');
    const n = +$('opt-players').value;
    $('opts-sum').textContent = `${n > 1 ? n + ' giocatori · ' : ''}${t('opt-bots')} avversari · traffico ${t('opt-traffic').toLowerCase()} · ${t('opt-hour')} · grafica ${t('opt-quality').toLowerCase()}${$('opt-weather').value !== 'clear' ? ' · ' + t('opt-weather').toLowerCase() : ''}${+$('opt-swap').value ? ' · cambio mezzo ogni 30 s' : ''}${$('opt-bomb').value === '1' ? ' · bomba' : ''}`;
    if (n > 1) $('fold-opts').open = true;
  };
  for (const s of document.querySelectorAll('.opts select')) s.addEventListener('change', optsSum);
  optsSum();
  // navigazione in Esplora: destinazione scelta dalla lista o toccando la mappa grande
  $('nav-dest').innerHTML = '<option value="">— nessuna —</option>' + LANDMARKS.filter((L) => L.id !== 'colonne').map((L) => `<option value="${L.id}">${L.name}</option>`).join('') + '<option value="map" disabled>📍 punto toccato sulla mappa</option>';
  $('nav-dest').onchange = () => {
    const L = LANDMARKS.find((q) => q.id === $('nav-dest').value);
    setNavTarget(L ? { x: L.x, z: L.z, name: L.name } : null);
  };
  $('bigmap').addEventListener('click', (e) => {
    if (!S.free || !cityMap) return;
    const p = cityMap.toWorld($('bigmap'), e); if (!p) return;
    setNavTarget({ x: p.x, z: p.z, name: 'punto scelto' }); $('nav-dest').value = 'map';
  });
  $('citymap').addEventListener('click', (e) => {
    if (S.pickStep && cityMap) { pickPoint(cityMap.toWorld($('citymap'), e)); return; }
    const id = cityMap && cityMap.hit($('citymap'), e); if (id) selectRace(id);
  });
  setupCustomRace();
}
buildMenu();
setupApp(progress);

(async () => {
  try {
    await Promise.all([graph.load(MAP_BASE + 'graph.bin'), tramGraph.load(MAP_BASE + 'tram.bin'), world.init(MAP_BASE + 'index.json')]);
    landmarks.init(); // monumenti: prima di costruire i chunk, così al loro posto non compaiono gli edifici generici
    cityLights.init(graph); // lampioni sospesi sopra le strade
    christmas.init(graph, world, christmasActive(S.xmasMode)); // luminarie e mercatini
    await signals.load(MAP_BASE + 'signals.json');
    traffic.signals = signals;
    cityMap = new CityMap(graph, progress);
    progress.save();
    $('start').disabled = false; $('start').textContent = 'Via!';
    await world.preload(0, 0, 1);
  } catch (e) {
    $('start').textContent = 'Errore nel caricare la mappa'; console.error(e);
  }
})();

function show(id, on = true) { $(id).classList.toggle('hidden', !on); }

function clearRace() {
  roadFx.clear();
  for (const r of S.racers) scene.remove(r.mesh);
  for (const b of S.bullets) scene.remove(b.mesh);
  for (const s of S.sparks) scene.remove(s.mesh);
  for (const d of world.dynamic) scene.remove(d.mesh);
  world.dynamic = []; S.racers = []; S.bullets = []; S.sparks = [];
  parking.clear(); checkpoints.clear(); clearBreaks();
  traffic.clear(); trams.clear(); pads.clear(); roadworks.clear(); signals.clearVisuals();
  for (const m of S.markers) scene.remove(m.mesh);
  S.markers = []; S.nearMarker = null;
  $('t-go').classList.add('hidden');
}
function toMenu() {
  clearRace(); S.phase = 'menu'; S.free = false; document.body.classList.remove('free');
  announce(career.checkAchievements(liveExtra())); toastQueue.length = 0;
  refreshProfile();
  if (progress.dirty) progress.save();
  show('results', false); show('pause', false); show('hud', false); show('touch', false); show('mapscreen', false); show('menu');
  beacon.visible = false;
  buildRaceList();
}

// ---- orario che scorre: 1 ora di gioco = 2 minuti veri; giorno, tramonto e notte ----
const HOUR_SEC = 120;
S.hour = 12; S.sunDir = new THREE.Vector3(0.36, 0.84, 0.24);
// traffico secondo l'ora: punte la mattina e la sera, poco di notte
function trafficByHour(h) {
  if (h < 5) return 0.35; if (h < 7) return 0.6; if (h < 9.5) return 1.45; if (h < 17) return 1.0;
  if (h < 19.5) return 1.45; if (h < 22) return 0.8; return 0.5;
}
// meteo scelto prima della gara: lo sentono le gomme di tutti e si vede (gocce, fiocchi, cielo, fulmini)
function setSwap() { S.swapEvery = +$('opt-swap').value || 0; S.swapT = S.swapEvery; S.bombOn = $('opt-bomb').value === '1'; }
function setWeather() {
  const k = pickWeather($('opt-weather').value);
  weather.set(k, world, ground);
  Racer.weather = WEATHER[k];
  S.weather = k;
  if (k !== 'clear') toast(`Meteo: ${WEATHER[k].name}${k === 'clear' ? '' : ' · strade scivolose'}`, 3);
}
function setStartHour() {
  setWeather(); setSwap();
  const v = $('opt-hour').value;
  if (v === 'now') { const d = new Date(); S.hour = d.getHours() + d.getMinutes() / 60; } else S.hour = +v;
  applyClock(0);
}
const SKY_DAY = new THREE.Color(0xa9c6dd), SKY_NIGHT = new THREE.Color(0x0b1226), SKY_DUSK = new THREE.Color(0xe39a6a), tmpC = new THREE.Color();
function applyClock(dt) {
  S.hour = (S.hour + dt / HOUR_SEC) % 24;
  const h = S.hour, ang = ((h - 6) / 12) * Math.PI; // il sole sorge alle 6 e tramonta alle 18
  const elev = Math.sin(ang), day = Math.min(1, Math.max(0, elev * 2.2 + 0.25));
  S.sunDir.set(Math.cos(ang) * 0.8, Math.max(0.15, elev), 0.35).normalize();
  sun.intensity = 0.05 + 1.55 * day;
  hemi.intensity = 0.3 + 0.85 * day;
  const dusk = Math.max(0, 1 - Math.abs(elev) * 4) * (day > 0.05 ? 1 : 0.4);
  tmpC.copy(SKY_NIGHT).lerp(SKY_DAY, day).lerp(SKY_DUSK, dusk * 0.55);
  scene.background.copy(tmpC); scene.fog.color.copy(tmpC);
  sun.color.setHex(dusk > 0.3 ? 0xffc48a : 0xfff1dc);
  headLight.intensity = (1 - day) * 3.2;
  // di sera: lampioni, finestre accese e luci di Natale
  const night = Math.min(1, Math.max(0, (0.55 - day) / 0.45));
  cityLights.setNight(night); christmas.setNight(night);
  if (S.fogBase) scene.fog.near = S.fogBase[0];
  weather.atmosphere(scene, sun, hemi, (S.fogBase || VIEW.fog)[1]);
  world.mat.wall.emissiveIntensity = night * 0.9;
  // cancelli dei parchi: aperti dalle 7 alle 21
  world.setGates(h < 7 || h >= 21);
  if (S.trafficBase !== undefined) traffic.density = S.trafficBase * trafficByHour(h);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  $('clock').textContent = `${day < 0.3 ? '🌙' : '☀️'} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

async function startRace() {
  setStartHour();
  clearRace();
  show('menu', false); show('results', false); show('loading');
  S.bots = +$('opt-bots').value;
  S.humans = Math.max(1, Math.min(4, +$('opt-players').value || 1)); // schermo diviso: da 1 a 4 giocatori
  if (S.humans > 1) toastAny(S.devices.slice(0, S.humans).map((d, i) => `G${i + 1}: ${DEVICES[d].name}`).join(' · '));
  S.trafficBase = +$('opt-traffic').value;
  traffic.density = S.trafficBase * trafficByHour(S.hour);
  Racer.chaos = S.trafficBase >= 1.5; // in Caos i bot guidano in modo più imprevedibile
  // con 3-4 riquadri la scena si disegna 3-4 volte: niente ombre per restare fluidi
  applyQuality(true);
  const race = S.race;
  const [sx, sz] = project(...race.start);
  let [fx, fz] = project(...race.end);
  // il traguardo va sempre su una strada percorribile da tutti (auto e piedi)
  const fn = graph.nearest(fx, fz, 'car', 400);
  if (fn) { fx = fn.x; fz = fn.z; }
  S.finish = { x: fx, z: fz };
  S.free = false; document.body.classList.remove('free');
  // cantieri lungo il percorso: chi va in auto deve trovare una deviazione
  roadworks.seed = (Math.random() * 1e9) | 0;
  roadworks.forRace(sx, sz, fx, fz);
  await world.preload(sx, sz, 2, (p) => { $('load-bar').style.width = `${Math.round(p * 100)}%`; });

  // griglia di partenza sulla strada più vicina
  const near = graph.nearest(sx, sz, 'car', 300) || { x: sx, z: sz, e: 0, k: 0 };
  const pts = graph.edgePoints(near.e);
  let dx = pts[near.k * 2 + 2] - pts[near.k * 2], dz = pts[near.k * 2 + 3] - pts[near.k * 2 + 1];
  const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  if (dx * (fx - sx) + dz * (fz - sz) < 0) { dx = -dx; dz = -dz; }
  const h = Math.atan2(dx, -dz);
  const modes = ['car', 'moto', 'onewheel', 'foot'];
  const total = Math.min(RACER_NAMES.length, S.bots + S.humans);
  for (let i = 0; i < total; i++) {
    const isBot = i >= S.humans;
    const mode = isBot ? (i === S.humans ? S.startMode : modes[(i + Math.floor(Math.random() * 4)) % 4]) : S.startMode;
    const raceIdx = race.custom ? Math.max(0, progress.data.unlocked.length - 1) : RACES.findIndex((q) => q.id === race.id);
    const r = new Racer({ id: i, name: RACER_NAMES[i], color: RACER_COLORS[i], isBot, startMode: mode, scene, world, graph, skill: 0.86 + Math.random() * 0.1 + raceIdx * 0.015, profile: isBot ? botProfile(raceIdx) : (m) => career.profile(m) });
    const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
    const back = row * 7, lat = side * 2.2;
    r.place(near.x - dx * back + dz * lat, near.z - dz * back - dx * lat, h);
    world.collide(r, r.mode); r.syncMesh(0);
    r.startDist = Math.hypot(r.x - fx, r.z - fz);
    if (!isBot && S.humans > 1) r.name = `G${i + 1}`;
    S.racers.push(r);
  }
  S.player = S.racers[0];
  setupViews(S.racers.slice(0, S.humans));
  parking.start(sx, sz, (Math.random() * 1e9) | 0, [{ x: near.x, z: near.z }]);
  traffic.seed = (Math.random() * 1e9) | 0;
  traffic.fill(sx, sz);
  for (let i = 0; i < 3; i++) trams.spawn(sx, sz, 120, 500);
  pads.seed = (Math.random() * 1e9) | 0;
  pads.fill(sx, sz, [{ x: sx, z: sz }, { x: fx, z: fz }], { x: fx, z: fz });
  checkpoints.place(sx, sz, fx, fz, 2, (Math.random() * 1e9) | 0);
  beacon.position.set(fx, 0, fz);
  beacon.rotation.y = -Math.atan2(sx - fx, -(sz - fz));
  beacon.visible = true;
  S.time = 0; S.countdown = 3.5; S.phase = 'countdown'; S.endTimer = 0; S.firstHumanT = undefined;
  S.run = { stuns: 0, pads: 0, knocks: 0, km: 0, drifts: 0, potholes: 0 };
  show('loading', false); show('hud');
  if (IS_TOUCH) show('touch');
  updateChainHud();
  snapCamera();
}

// ---- input ----
const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Escape' && S.mapOpen) { toggleMap(false); return; }
  if (e.code === 'Escape' && (S.phase === 'race' || S.phase === 'countdown' || S.phase === 'paused')) togglePause(S.phase !== 'paused');
  if (e.code === 'KeyC') S.camMode = (S.camMode + 1) % 3;
  if (S.humans > 1) {
    // schermo diviso: R/G per chi usa la tastiera WASD, virgola/punto per chi usa le frecce
    if (S.phase === 'race') for (const dk of ['kbL', 'kbR']) {
      const i = humanIndexWith(dk); if (i < 0) continue;
      if (e.code === DEVICES[dk].reset) resetPlayer(S.racers[i]);
      if (e.code === DEVICES[dk].abandon) abandonVehicle(S.racers[i]);
    }
  } else {
    if (e.code === 'KeyR' && S.phase === 'race') resetPlayer();
    if (e.code === 'KeyG' && S.phase === 'race') abandonVehicle();
  }
  if (e.code === 'ControlRight') e.preventDefault();
  if (e.code === 'Enter' || e.code === 'KeyE') startMarkerRace();
  if (e.code === 'KeyM' && (S.phase === 'race' || S.phase === 'paused' || S.phase === 'menu')) toggleMap(!S.mapOpen);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
const touch = {};
// pulsanti a un colpo (pausa, mappa, camera, rimettiti in strada, inizia gara)
const touchAct = {
  pause: () => { if (S.phase === 'race' || S.phase === 'countdown') togglePause(true); },
  map: () => { if (S.phase === 'race' || S.phase === 'paused') toggleMap(!S.mapOpen); },
  cam: () => { S.camMode = (S.camMode + 1) % 3; },
  reset: () => { if (S.phase === 'race') resetPlayer(); },
  abandon: () => { if (S.phase === 'race') abandonVehicle(); },
  go: () => startMarkerRace(),
};
for (const b of document.querySelectorAll('#touch [data-a]')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); touchAct[b.dataset.a](); });
for (const b of document.querySelectorAll('#touch button[data-k]')) {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', (e) => { touch[k] = true; e.preventDefault(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { touch[k] = false; });
}
let pausedFrom = 'race';
function togglePause(on) {
  if (on) { pausedFrom = S.phase; S.phase = 'paused'; show('pause'); }
  else { S.phase = pausedFrom; show('pause', false); gyro.calib = true; }
}
function toggleMap(on) {
  if (!cityMap) return;
  S.mapOpen = on; show('mapscreen', on);
  if (S.phase === 'race' && on) { pausedFrom = 'race'; S.phase = 'paused'; }
  else if (S.phase === 'paused' && !on && $('pause').classList.contains('hidden')) S.phase = pausedFrom;
}
function startMarkerRace() { if (S.free && S.phase === 'race' && S.nearMarker) { S.race = S.nearMarker; startRace(); } }
const IS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || new URLSearchParams(location.search).has('touch'); // ?touch per provare i comandi touch dal computer
if (IS_TOUCH) document.body.classList.add('touch');
// ---- sterzo col giroscopio: si legge la gravità nel piano dello schermo e si confronta con la posizione "dritta" ----
// La posizione dritta si prende al via (conto alla rovescia), alla ripresa dalla pausa e la prima volta che si usa.
const gyro = { steer: 0, calib: true, n: null, ok: false };
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const m = Math.hypot(a.x, a.y); if (m < 2) return; // telefono quasi sdraiato: si tiene l'ultimo valore
  const cx = a.x / m, cy = a.y / m; gyro.ok = true;
  if (gyro.calib || !gyro.n) { gyro.n = [cx, cy]; gyro.calib = false; }
  const [nx, ny] = gyro.n;
  const ang = Math.atan2(nx * cy - ny * cx, nx * cx + ny * cy); // angolo con segno rispetto alla posizione dritta
  const dz = 0.05, full = 0.38; // zona morta ~3°, sterzo pieno a ~22°
  const v = Math.abs(ang) < dz ? 0 : Math.sign(ang) * Math.min(1, (Math.abs(ang) - dz) / (full - dz));
  gyro.steer += (v - gyro.steer) * 0.5;
}
let motionOn = false;
function enableGyro() {
  if (motionOn) return;
  const start = () => { if (!motionOn) { motionOn = true; window.addEventListener('devicemotion', onMotion); } };
  const DM = window.DeviceMotionEvent;
  if (DM && typeof DM.requestPermission === 'function') DM.requestPermission().then((r) => { if (r === 'granted') start(); else { toastAny('Sensori di movimento non disponibili: uso i pulsanti ◀ ▶'); $('opt-steer').value = 'btn'; setSteerMode('btn'); } }).catch(() => { /* serve un tocco: si riprova al prossimo */ }); // iPhone: serve un tocco
  else start();
}
function setSteerMode(m) {
  S.steerMode = m === 'gyro' ? 'gyro' : 'btn';
  try { localStorage.setItem('milanorush-steer', S.steerMode); } catch { /* ignora */ }
  document.body.classList.toggle('gyro', S.steerMode === 'gyro');
  // col giroscopio il freno va a sinistra (pollice sinistro) e il gas a destra
  const brake = $('t-brake'); (S.steerMode === 'gyro' ? document.querySelector('.tgroup.left') : document.querySelector('.tgroup.right')).prepend(brake);
  if (S.steerMode === 'gyro') { gyro.calib = true; enableGyro(); }
}
{
  let m = 'btn'; try { m = localStorage.getItem('milanorush-steer') || 'btn'; } catch { /* ignora */ }
  $('opt-steer').value = m === 'gyro' ? 'gyro' : 'btn';
  $('opt-steer').addEventListener('change', (e) => setSteerMode(e.target.value));
  setSteerMode(m);
}
// telefono: schermo intero (senza barra del browser) al primo tocco su comandi o pulsanti
function goFullscreen() {
  if (S.steerMode === 'gyro' && !motionOn) enableGyro(); // iPhone: il permesso dei sensori si chiede dopo un tocco
  if (!IS_TOUCH || document.fullscreenElement || !document.fullscreenEnabled || window.matchMedia('(display-mode: fullscreen)').matches) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
if (IS_TOUCH) { document.addEventListener('touchend', goFullscreen, { capture: true }); document.addEventListener('click', goFullscreen, { capture: true }); }

// ---- controller ----
const gp = new Pads();
gp.onConnect = (on, id) => {
  const name = (id || '').replace(/(.*)/, '').trim().slice(0, 40) || 'Controller';
  if (on) toastAny(`🎮 ${name} collegato`); else toastAny('🎮 Controller scollegato');
};
gp.onActive = (on) => { document.body.classList.toggle('gp', on); updateKeyHint(); };
function toastAny(msg) { if (S.phase === 'race' || S.phase === 'countdown') toast(msg, 2.5); else { const n = $('gp-note'); n.textContent = msg; n.classList.add('show'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('show'), 2500); } }
function updateKeyHint() {
  if (S.humans > 1) { $('keys').textContent = S.racers.slice(0, S.humans).map((r, i) => `${r.name}: ${deviceOf(i).name}`).join('  ·  ') + '  ·  Esc o Start pausa · M mappa'; return; }
  $('keys').textContent = gp.active
    ? 'RT gas · LT freno · levetta sterzo · A freno a mano e drift / spara · X scatto · LB rimettiti in strada · B scendi dal mezzo · Y camera (inizia gara in Esplora) · View mappa · Start pausa'
    : 'W/↑ gas · S/↓ freno · A D sterzo · Spazio freno a mano e drift (tienilo in curva, poi gas: turbo!) / spara · Shift scatto · R rimettiti in strada · G scendi dal mezzo · M mappa · Invio inizia gara (Esplora) · C camera · Esc pausa';
}
function pollPads(dt) {
  gp.poll(dt);
  gp.pollSlots();
  if (!gp.connected) return;
  const inGame = S.phase === 'race' || S.phase === 'countdown';
  if (gp.hit(PB.START)) {
    if (S.mapOpen) toggleMap(false);
    else if (inGame) togglePause(true);
    else if (S.phase === 'paused') togglePause(false);
  }
  if (gp.hit(PB.BACK) && (S.phase === 'race' || S.phase === 'paused' || S.phase === 'menu') && $('pause').classList.contains('hidden')) toggleMap(!S.mapOpen);
  if (inGame && !S.mapOpen) {
    if (gp.hit(PB.Y)) { if (S.free && S.nearMarker) startMarkerRace(); else S.camMode = (S.camMode + 1) % 3; }
    if (S.humans <= 1 && gp.hit(PB.LB) && S.phase === 'race') resetPlayer();
    if (S.humans <= 1 && gp.hit(PB.B) && S.phase === 'race') abandonVehicle();
    // schermo diviso: ogni controller comanda solo il giocatore a cui è assegnato
    if (S.humans > 1 && S.phase === 'race') gp.slots.forEach((sl, k) => { const i = humanIndexWith('pad' + k); if (i < 0) return; const r = S.racers[i]; if (sl.hit(PB.LB)) resetPlayer(r); if (sl.hit(PB.B)) abandonVehicle(r); });
    return;
  }
  menuNav(gp, (id) => {
    if (id === 'pause') togglePause(false);
    else if (id === 'mapscreen') toggleMap(false);
    else if (id === 'garage' || id === 'achscreen' || id === 'globe-screen') { const c = $(id).querySelector('[data-close]'); if (c) c.click(); }
  });
}

// ---- comandi separati per giocatore (schermo diviso) ----
// ogni giocatore ha un solo dispositivo: tastiera a sinistra (WASD), tastiera a destra (frecce) o un controller.
// Un dispositivo comanda un solo giocatore. Da soli si usa tutto insieme (tastiera, touch e controller).
const DEVICES = {
  kbL: { name: 'Tastiera WASD', keys: 'W A S D guida · Spazio drift/spara · Shift sx scatto · G scendi · R strada', up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], fire: ['Space', 'KeyF'], sprint: ['ShiftLeft'], reset: 'KeyR', abandon: 'KeyG' },
  kbR: { name: 'Tastiera frecce', keys: 'Frecce guida · Ctrl dx (o 0 tastierino) drift/spara · Shift dx scatto · . scendi · , strada', up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], fire: ['ControlRight', 'Numpad0'], sprint: ['ShiftRight'], reset: 'Comma', abandon: 'Period' },
  pad0: { name: 'Controller 1', pad: 0 }, pad1: { name: 'Controller 2', pad: 1 }, pad2: { name: 'Controller 3', pad: 2 }, pad3: { name: 'Controller 3', pad: 3 },
};
DEVICES.pad3.name = 'Controller 4';
const PAD_KEYS = 'RT gas · LT freno · levetta sterzo · A drift/spara · X scatto · B scendi · LB strada';
const DEFAULT_DEV = ['kbL', 'kbR', 'pad0', 'pad1'];
S.devices = DEFAULT_DEV.slice();
function buildPlayersCtrl() {
  const n = +$('opt-players').value || 1, box = $('players-ctrl');
  box.classList.toggle('hidden', n < 2);
  box.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const lab = document.createElement('label');
    lab.innerHTML = `G${i + 1} <select data-p="${i}">${Object.entries(DEVICES).map(([k, d]) => `<option value="${k}" ${S.devices[i] === k ? 'selected' : ''}>${d.name}</option>`).join('')}</select>`;
    const sel = lab.querySelector('select');
    // scegliendo un dispositivo già usato da un altro giocatore, i due si scambiano
    sel.onchange = () => { const v = sel.value, j = S.devices.indexOf(v); if (j >= 0 && j !== i && j < n) S.devices[j] = S.devices[i]; S.devices[i] = v; buildPlayersCtrl(); };
    box.appendChild(lab);
  }
}
$('opt-players').addEventListener('change', buildPlayersCtrl); buildPlayersCtrl();
function deviceOf(i) { return DEVICES[S.devices[i]] || DEVICES.kbL; }
function humanIndexWith(devKey) { for (let i = 0; i < S.humans; i++) if (S.devices[i] === devKey) return i; return -1; }
function readHumanInput(p, i) {
  if (S.humans <= 1) return readPlayerInput(p);
  const d = deviceOf(i), c = p.ctrl, any = (list) => list.some((k) => keys.has(k));
  let thr = 0, brk = 0, steer = 0, fire = false, sprint = false;
  if (d.pad !== undefined) {
    const sl = (gp.slots || [])[d.pad];
    if (sl) { thr = sl.throttle; brk = sl.brake; steer = sl.steer; fire = sl.handbrake; sprint = sl.sprint; }
  } else {
    thr = any(d.up) ? 1 : 0; brk = any(d.down) ? 1 : 0; steer = (any(d.right) ? 1 : 0) - (any(d.left) ? 1 : 0);
    fire = any(d.fire); sprint = any(d.sprint);
  }
  // il touch va sempre al giocatore 1
  let hb = p.mode !== 'foot' && fire;
  if (i === 0 && IS_TOUCH) { const t = touchInput(p); thr = Math.max(thr, t.thr); brk = Math.max(brk, t.brk); steer = steer || t.steer; hb = hb || t.hb; fire = fire || t.fire; sprint = sprint || t.sprint; }
  c.throttle = thr; c.brake = brk; c.steer = steer; c.sprint = sprint;
  c.handbrake = hb; c.fire = p.mode === 'foot' && fire;
}
function readPlayerInput(p) {
  const c = p.ctrl;
  const solo = !(S.humans > 1); // con più giocatori le frecce sono del giocatore 2
  const up = keys.has('KeyW') || (solo && keys.has('ArrowUp')), down = keys.has('KeyS') || (solo && keys.has('ArrowDown'));
  const left = keys.has('KeyA') || (solo && keys.has('ArrowLeft')), right = keys.has('KeyD') || (solo && keys.has('ArrowRight'));
  const space = keys.has('Space');
  const g = gp.state, t = IS_TOUCH ? touchInput(p) : { thr: 0, brk: 0, steer: 0, hb: false, fire: false, sprint: false };
  const ks = (right ? 1 : 0) - (left ? 1 : 0);
  c.throttle = Math.max(up ? 1 : 0, g.throttle, t.thr); c.brake = Math.max(down ? 1 : 0, g.brake, t.brk); c.steer = ks || g.steer || t.steer;
  c.sprint = keys.has('ShiftLeft') || (solo && keys.has('ShiftRight')) || g.sprint || t.sprint;
  c.handbrake = p.mode !== 'foot' && (space || g.handbrake || t.hb);
  c.fire = p.mode === 'foot' && (space || keys.has('KeyF') || g.handbrake || t.fire);
}
// telefono: pedali gas/freno e sterzo a pulsanti o inclinando il telefono.
// Il freno è anche il drift: frenando in curva sopra i 25 km/h la coda scivola (poi gas = turbo), da fermi o dritti frena e fa retromarcia.
function touchInput(p) {
  const steer = S.steerMode === 'gyro' ? gyro.steer : (touch.right ? 1 : 0) - (touch.left ? 1 : 0);
  const sp = p.speed, foot = p.mode === 'foot';
  const drift = !foot && !!touch.brake && sp > 7 && Math.abs(steer) > 0.3;
  return { thr: touch.gas ? 1 : 0, brk: touch.brake ? (drift ? 0.25 : 1) : 0, steer, hb: drift, fire: foot && !!touch.fire, sprint: !!touch.gas };
}
// scendi dal mezzo e prosegui a piedi (perdi questo mezzo e i successivi)
function abandonVehicle(p = S.player) {
  if (p && p.abandon()) { toast(S.humans > 1 ? `${p.name} è sceso dal mezzo` : 'Sei sceso: prosegui a piedi. Trova un selettore per un nuovo mezzo', 2.8); updateChainHud(); }
}
function resetPlayer(p = S.player) {
  const n = graph.nearest(p.x, p.z, p.prof.route, 500);
  if (!n) return;
  const pts = graph.edgePoints(n.e);
  const dx = pts[n.k * 2 + 2] - pts[n.k * 2], dz = pts[n.k * 2 + 3] - pts[n.k * 2 + 1];
  let h = Math.atan2(dx, -dz);
  if (S.finish) { const toF = Math.atan2(S.finish.x - n.x, -(S.finish.z - n.z)); if (Math.cos(h - toF) < 0) h += Math.PI; }
  p.place(n.x, n.z, h); p.stun = 1.2; p.invuln = 2;
  toast(S.humans > 1 ? `${p.name} rimesso in strada` : 'Rimesso in strada (−1,2 s)');
}

// ---- proiettili e scintille ----
function spawnBullet(owner, x, z, vx, vz) {
  const m = makeBullet(); m.position.set(x, 1.3, z); m.rotation.y = -Math.atan2(vx, -vz); scene.add(m);
  S.bullets.push({ owner, x, z, vx, vz, life: WEAPON.range / WEAPON.speed, mesh: m });
}
function spark(x, z, n = 6, color) {
  for (let i = 0; i < n; i++) {
    const m = makeSpark(); if (color) m.material.color.setHex(color);
    m.position.set(x, 1, z); scene.add(m);
    S.sparks.push({ mesh: m, vx: (Math.random() - 0.5) * 10, vy: 3 + Math.random() * 5, vz: (Math.random() - 0.5) * 10, life: 0.5 + Math.random() * 0.4 });
  }
}
// distanza tra un punto e la sagoma (fila di cerchi) di un corpo
function insideBody(o, x, z, pad) {
  const fx = Math.sin(o.h || 0), fz = -Math.cos(o.h || 0);
  for (const off of o.hitOffs || [0]) if (Math.hypot(o.x + fx * off - x, o.z + fz * off - z) < (o.hitR ?? o.radius) + pad) return true;
  return false;
}
// danno di un colpo su un mezzo: un'auto si rompe in circa 8 colpi, una moto in 4, un leggero in 3
// (i mezzi più robusti, come furgoni e SUV, ne reggono qualcuno in più, fino a +60%)
function bulletDamage(r) {
  const p = r.prof, base = VEHICLES[r.mode];
  const hits = WEAPON.hitsToWreck[r.mode] * Math.min(1.6, Math.max(1, p.hp / base.hp));
  return p.hp / hits / (p.damageTaken || 1) + 0.01;
}
function updateBullets(dt) {
  const targets = [...traffic.all, ...trams.bodies];
  for (let i = S.bullets.length - 1; i >= 0; i--) {
    const b = S.bullets[i];
    const steps = 3; let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      b.x += b.vx * dt / steps; b.z += b.vz * dt / steps;
      for (const r of S.racers) {
        if (r === b.owner || r.finished) continue;
        if (insideBody(r, b.x, b.z, 0.3)) {
          // a piedi il colpo stordisce; sui mezzi fa danni (servono diversi colpi per un'auto)
          const wasIdx = r.chainIdx, onFoot = r.mode === 'foot';
          r.damage(onFoot ? WEAPON.damage : bulletDamage(r), 'bullet'); spark(b.x, b.z, onFoot ? 4 : 6, onFoot ? undefined : 0xffb347); dead = true;
          if (b.owner === S.player) {
            S.run.stuns++; career.add('stuns');
            if (r.chainIdx > wasIdx) { S.run.shotWrecks = (S.run.shotWrecks || 0) + 1; toast(`💥 Hai distrutto il mezzo di ${r.name}!`, 2.2); }
          }
          if (r === S.player) flash();
          break;
        }
      }
      if (!dead) for (const c of targets) {
        if (Math.abs(c.x - b.x) > 16 || Math.abs(c.z - b.z) > 16) continue;
        if (insideBody(c, b.x, b.z, 0.1)) {
          spark(b.x, b.z, 3, c.ped ? undefined : 0xffb347); dead = true;
          if (traffic.shot(c)) { if (b.owner === S.player || (S.humans > 1 && S.racers.indexOf(b.owner) >= 0 && S.racers.indexOf(b.owner) < S.humans)) { S.run.shotWrecks = (S.run.shotWrecks || 0) + 1; toast('💥 Mezzo distrutto!', 1.6); } }
          else if (!traffic.all.includes(c) && c.state === 'drive') c.speed *= 0.5; // tram
          break;
        }
      }
      if (!dead && world.collide({ x: b.x, z: b.z, radius: 0.1 }, 'foot')) { spark(b.x, b.z, 2, 0xcccccc); dead = true; }
    }
    b.life -= dt;
    b.mesh.position.set(b.x, 1.3, b.z);
    if (dead || b.life <= 0) { scene.remove(b.mesh); S.bullets.splice(i, 1); }
  }
  for (let i = S.sparks.length - 1; i >= 0; i--) {
    const s = S.sparks[i]; s.life -= dt; s.vy -= 20 * dt;
    s.mesh.position.x += s.vx * dt; s.mesh.position.y = Math.max(0.1, s.mesh.position.y + s.vy * dt); s.mesh.position.z += s.vz * dt;
    s.mesh.material.opacity = Math.max(0, s.life * 2);
    if (s.life <= 0) { scene.remove(s.mesh); S.sparks.splice(i, 1); }
  }
}

// ---- urti tra veicoli: sagome fatte di cerchi ----
function bodies() { return [...S.racers, ...traffic.all, ...trams.bodies]; }
function deepestContact(a, b) {
  const fax = Math.sin(a.h || 0), faz = -Math.cos(a.h || 0), fbx = Math.sin(b.h || 0), fbz = -Math.cos(b.h || 0);
  const ra = a.hitR ?? a.radius, rb = b.hitR ?? b.radius;
  let best = null;
  for (const oa of a.hitOffs || [0]) {
    const ax = a.x + fax * oa, az = a.z + faz * oa;
    for (const ob of b.hitOffs || [0]) {
      const bx = b.x + fbx * ob, bz = b.z + fbz * ob;
      const dx = bx - ax, dz = bz - az, R = ra + rb, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2) || 1e-3, pen = R - d;
      if (!best || pen > best.pen) best = { nx: dx / d, nz: dz / d, pen };
    }
  }
  return best;
}
function collideBodies() {
  const all = bodies();
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      if (!a.isRacer && !b.isRacer) continue;
      if ((a.isRacer && a.finished) || (b.isRacer && b.finished)) continue;
      const reach = (a.radius || 1) + (b.radius || 1) + 1;
      if (Math.abs(b.x - a.x) > reach || Math.abs(b.z - a.z) > reach) continue;
      // a piedi si scavalcano le auto ferme (doppia fila, incidentate)
      const foot = a.isRacer && a.mode === 'foot' ? a : b.isRacer && b.mode === 'foot' ? b : null;
      const other = foot === a ? b : a;
      if (foot && !other.isRacer && (other.state === 'parked' || other.state === 'dead')) {
        if (deepestContact(a, b) && !(foot.vault > 0)) foot.vault = 0.45;
        continue;
      }
      const c = deepestContact(a, b);
      if (!c) continue;
      const { nx, nz, pen } = c;
      const ma = a.kinematic ? Infinity : a.mass, mb = b.kinematic ? Infinity : b.mass;
      if (ma === Infinity && mb === Infinity) continue;
      const ia = 1 / ma, ib = 1 / mb, inv = ia + ib;
      a.x -= nx * pen * ia / inv; a.z -= nz * pen * ia / inv;
      b.x += nx * pen * ib / inv; b.z += nz * pen * ib / inv;
      const vrel = ((b.vx || 0) - (a.vx || 0)) * nx + ((b.vz || 0) - (a.vz || 0)) * nz;
      if (vrel >= 0) continue;
      const jimp = -1.35 * vrel / inv, impact = -vrel;
      applyImpulse(a, -jimp * nx * ia, -jimp * nz * ia, impact * Math.min(1.6, Math.max(0.6, b.mass / a.mass)), b, -jimp * nx / a.mass, -jimp * nz / a.mass);
      applyImpulse(b, jimp * nx * ib, jimp * nz * ib, impact * Math.min(1.6, Math.max(0.6, a.mass / b.mass)), a, jimp * nx / b.mass, jimp * nz / b.mass);
      if (impact > 6) spark((a.x + b.x) / 2, (a.z + b.z) / 2, Math.min(12, impact | 0));
    }
  }
}
function applyImpulse(o, dvx, dvz, impact, other, kvx, kvz) {
  if (o.isRacer) {
    o.vx += dvx; o.vz += dvz;
    const grace = S.time < 5; // partenza: niente danni nei primi secondi
    if (o.mode === 'foot') { if (!grace && impact > 3.5 && other.mass > 200) { o.damage(12, 'investito'); o.vx += dvx; o.vz += dvz; if (o === S.player && o.stun > 1) toast('Investito!'); } }
    else if (!grace && impact > 8) { o.damage((impact - 8) * 1.5, other.isRacer ? 'racer' : other.tram ? 'tram' : 'traffic'); if (o === S.player) flash(); }
  } else if (!o.tram) {
    if (o.state === 'drive' || o.state === 'parked') {
      if (impact > (o.parked ? 9 : 6) || o.rider || (o.ped && impact > 1.5)) { traffic.knock(o, (o.vx || 0) + kvx, (o.vz || 0) + kvz); if (other === S.player) { S.run.knocks++; career.add('knocks'); } }
      else if (o.state === 'drive') o.speed *= 0.6;
    } else { o.vx += kvx; o.vz += kvz; }
  }
}

// ---- HUD ----
let toastTimer = 0;
function toast(msg, t = 2.2) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); toastTimer = t; }
let flashT = 0;
let driftMsgT = 0;
function driftMsg(t, tier) { const el = $('drift'); el.textContent = t; el.className = 'show t' + tier; driftMsgT = 1.2; }
function flash() { flashT = 0.15; }
function updateChainHud() {
  const p = S.player; const el = $('chain'); el.innerHTML = '';
  p.chain.forEach((m, i) => { const s = document.createElement('span'); s.textContent = ICON[m]; s.title = m === 'foot' ? 'A piedi' : career.profile(m).modelName; s.className = i === p.chainIdx ? 'on' : i < p.chainIdx ? 'dead' : ''; el.appendChild(s); });
}
function fmt(t) { return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; }
function standings() {
  return [...S.racers].sort((a, b) => (a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 :
    Math.hypot(a.x - S.finish.x, a.z - S.finish.z) - Math.hypot(b.x - S.finish.x, b.z - S.finish.z)));
}
const camF = new THREE.Vector3();
let arrowAng = null;
// navigatore di Esplora: la freccia porta alla destinazione scelta sulla mappa
function setNavTarget(t) {
  S.navTarget = t;
  if (!t) $('nav-dest').value = '';
  if (t && S.phase === 'paused' && S.mapOpen) $('nav-info').textContent = `Destinazione: ${t.name}. Chiudi la mappa e segui la freccia.`;
  else $('nav-info').textContent = S.free ? 'Tocca la mappa o scegli dalla lista per avere le indicazioni con la freccia.' : '';
}
function updateHud(dt) {
  const p = S.player;
  // in gara la bussola punta al traguardo; in Esplora alla destinazione scelta, altrimenti alla partenza di gara più vicina
  let tgt = S.finish;
  if (S.free && S.navTarget) {
    tgt = S.navTarget;
    if (Math.hypot(tgt.x - p.x, tgt.z - p.z) < 25) { toast(`📍 Sei arrivato: ${tgt.name}`, 3); setNavTarget(null); tgt = null; }
  } else if (S.free) { let bd = Infinity; tgt = null; for (const m of S.markers) { const dd = Math.hypot(m.x - p.x, m.z - p.z); if (dd < bd) { bd = dd; tgt = m; } } }
  $('dist-label').textContent = S.free ? (S.navTarget ? `verso: ${S.navTarget.name}` : tgt ? `gara: ${tgt.race.name}` : 'esplora la città') : 'al traguardo';
  if (!tgt) tgt = { x: p.x, z: p.z - 1 };
  const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz);
  $('dist').textContent = d >= 1000 ? `${(d / 1000).toFixed(2)} km` : `${Math.round(d)} m`;
  const bearing = Math.atan2(dx, -dz);
  camera.getWorldDirection(camF);
  const camYaw = Math.atan2(camF.x, -camF.z);
  // rotazione smorzata: la freccia segue il bersaglio senza girare a scatti
  const want = bearing - camYaw;
  if (arrowAng === null) arrowAng = want;
  let diff = Math.atan2(Math.sin(want - arrowAng), Math.cos(want - arrowAng));
  if (Math.abs(diff) < 0.03) diff = 0; // piccola zona morta contro il tremolio
  arrowAng += diff * Math.min(1, dt * 6);
  $('compass-arrow').style.transform = `rotate(${arrowAng}rad)`;
  $('compass-arrow').style.color = d < 300 ? '#ffd166' : '#38e07b';
  $('time').textContent = fmt(S.time);
  if (S.free) $('pos').textContent = `🗺️ ${(cityMap ? cityMap.discovered() * 100 : 0).toFixed(1)}%`;
  else { const st = standings(); $('pos').textContent = `${st.indexOf(p) + 1}/${st.length}`; }
  $('speed-val').textContent = Math.round(p.speed * 3.6);
  const hpFrac = p.mode === 'foot' ? 1 : Math.max(0, p.hp / p.prof.hp);
  $('hp').style.width = `${hpFrac * 100}%`;
  $('hp').style.background = p.mode === 'foot' ? '#9b5de5' : hpFrac > 0.5 ? '#38e07b' : hpFrac > 0.25 ? '#ffd166' : '#e63946';
  // fondo stradale e guidabilità
  const sf = SURFACES[p.surf ? p.surf.surf : 0] || SURFACES[0];
  const rails = p.prof.rails && p.surf && (p.surf.flags & 16);
  const guida = Math.round((p.mode === 'foot' ? 1 : (p.turnK ?? 1) * (0.5 + 0.5 * (p.grip ?? 1))) * 100);
  $('surf').textContent = `${rails ? 'Binari!' : sf.name} · guida ${guida}%`;
  $('surf').className = guida < 70 ? 'bad' : guida < 90 ? 'mid' : '';
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show'); }
  else if (toastQueue.length) toast(toastQueue.shift(), 3);
  const dEl = $('drift');
  if (p.drifting && p.driftTier > 0) { dEl.textContent = 'DRIFT ' + '▮'.repeat(p.driftTier) + '▯'.repeat(3 - p.driftTier); dEl.className = 'show t' + p.driftTier; driftMsgT = 0; }
  else if (p.drifting) { dEl.textContent = 'DRIFT'; dEl.className = 'show t0'; driftMsgT = 0; }
  else if (driftMsgT > 0) { driftMsgT -= dt; if (driftMsgT <= 0) dEl.className = ''; }
  else dEl.className = '';
  $('speedfx').style.opacity = p.boost > 0 ? 0.9 : Math.max(0, Math.min(0.5, (p.speed - 25) / 30));
  $('speed').classList.toggle('boost', p.boost > 0);
  canvas.style.filter = flashT > 0 ? 'brightness(1.6) saturate(0.6)' : '';
  flashT -= dt;
}

// ---- camera ----
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function cameraTarget(p) {
  const prof = p.prof;
  const fx = Math.sin(p.h), fz = -Math.cos(p.h);
  const sp = p.speed;
  let dist = prof.camDist + sp * 0.06, height = prof.camHeight + sp * 0.02;
  if (S.camMode === 1) { dist *= 1.9; height *= 2.4; }
  if (S.camMode === 2) { return [new THREE.Vector3(p.x - fx * 2, 70, p.z - fz * 2 + 0.01), new THREE.Vector3(p.x + fx * 8, 0, p.z + fz * 8)]; }
  return [new THREE.Vector3(p.x - fx * dist, height, p.z - fz * dist), new THREE.Vector3(p.x + fx * 6, 1.2, p.z + fz * 6)];
}
function snapCamera() { for (const v of S.views) { const [a, b] = cameraTarget(v.p); v.pos.copy(a); v.look.copy(b); v.cam.position.copy(a); v.cam.lookAt(b); } }
// ---- schermo diviso: una camera e un riquadro per ogni giocatore ----
S.views = [{ p: null, cam: camera, pos: camPos, look: camLook }];
function setupViews(humans) {
  const box = $('views-hud'); box.innerHTML = '';
  S.views = humans.map((p, i) => {
    const v = { p, cam: i === 0 ? camera : new THREE.PerspectiveCamera(65, 1, 0.5, 1400), pos: i === 0 ? camPos : new THREE.Vector3(), look: i === 0 ? camLook : new THREE.Vector3(), arrow: null };
    if (humans.length > 1) {
      const el = document.createElement('div'); el.className = 'vhud';
      el.innerHTML = `<b class="vname" style="background:#${p.color.toString(16).padStart(6, '0')}">${p.name}</b><span class="varrow"><svg viewBox="0 0 48 64"><path d="M24 2 L45 30 L32 30 L32 61 L16 61 L16 30 L3 30 Z" fill="currentColor" stroke="#0b0d12" stroke-width="3" stroke-linejoin="round"/></svg></span><span class="vdist"></span><span class="vpos"></span><span class="vspeed"></span><span class="vchain"></span><small class="vkeys">${deviceOf(i).name}: ${deviceOf(i).keys || PAD_KEYS}</small>`;
      box.appendChild(el); v.hud = el;
      // in alto a destra del riquadro: salute del mezzo e, di fianco, l'ora del giorno
      const el2 = document.createElement('div'); el2.className = 'vhud2';
      el2.innerHTML = '<span class="vhp"><i></i></span><span class="vclock"></span>';
      box.appendChild(el2); v.hud2 = el2;
    }
    return v;
  });
  document.body.classList.toggle('split', humans.length > 1); document.body.classList.toggle('quad', humans.length > 2);
  layoutViews(); updateKeyHint();
}
// rettangoli dei riquadri (in pixel CSS, origine in alto a sinistra): 2 = sopra/sotto, 3-4 = quattro quadranti
function viewRects(n) {
  const W = window.innerWidth, H = window.innerHeight;
  if (n <= 1) return [[0, 0, W, H]];
  if (n === 2) return [[0, 0, W, H / 2], [0, H / 2, W, H / 2]];
  return [[0, 0, W / 2, H / 2], [W / 2, 0, W / 2, H / 2], [0, H / 2, W / 2, H / 2], [W / 2, H / 2, W / 2, H / 2]].slice(0, n);
}
function layoutViews() {
  const rects = viewRects(S.views.length);
  S.views.forEach((v, i) => {
    const [x, y, w, h] = rects[i];
    v.cam.aspect = w / h; v.cam.updateProjectionMatrix();
    if (v.hud) Object.assign(v.hud.style, { left: `${x + 8}px`, top: `${y + 8}px` });
    if (v.hud2) Object.assign(v.hud2.style, { right: `${window.innerWidth - (x + w) + 8}px`, top: `${y + 8}px` });
  });
}
window.addEventListener('resize', layoutViews);
function renderViews() {
  const inRace = S.phase === 'countdown' || S.phase === 'race' || S.phase === 'finished' || S.phase === 'paused';
  if (!inRace || S.views.length <= 1) {
    const a = window.innerWidth / window.innerHeight;
    if (Math.abs(camera.aspect - a) > 1e-3) { camera.aspect = a; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera); return;
  }
  const rects = viewRects(S.views.length), H = window.innerHeight;
  renderer.setScissorTest(true);
  S.views.forEach((v, i) => {
    const [x, y, w, h] = rects[i];
    renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h);
    renderer.render(scene, v.cam);
  });
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, H);
}
function updateCamera(dt) {
  for (const v of S.views) updateView(v, dt);
  const p = S.player;
  sun.position.set(p.x + S.sunDir.x * 160, Math.max(20, S.sunDir.y * 160), p.z + S.sunDir.z * 160); sun.target.position.set(p.x, 0, p.z);
  headLight.position.set(p.x + Math.sin(p.h) * 8, 3, p.z - Math.cos(p.h) * 8);
  // schermo diviso: il terreno sta al centro tra i giocatori e si allarga se sono lontani
  if (S.views.length > 1) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const v of S.views) { x0 = Math.min(x0, v.p.x); x1 = Math.max(x1, v.p.x); z0 = Math.min(z0, v.p.z); z1 = Math.max(z1, v.p.z); }
    ground.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); ground.scale.setScalar(Math.max(1, (Math.max(x1 - x0, z1 - z0) + 3000) / 4000));
  } else { ground.position.set(p.x, 0, p.z); ground.scale.setScalar(1); }
}
function updateView(v, dt) {
  const p = v.p, camera = v.cam, camPos = v.pos, camLook = v.look;
  const [a, b] = cameraTarget(p);
  // la camera non entra nei palazzi: si avvicina al mezzo finché la vista è libera
  let clipped = false;
  if (S.camMode !== 2) {
    const steps = 12, probe = { x: 0, z: 0, radius: 0.6 };
    for (let i = 1; i <= steps; i++) {
      probe.x = p.x + (a.x - p.x) * i / steps; probe.z = p.z + (a.z - p.z) * i / steps;
      const ox = probe.x, oz = probe.z;
      if (world.collideCircle(probe, 'car', null) && Math.hypot(probe.x - ox, probe.z - oz) > 0.05) {
        const t = Math.max(0.15, (i - 1) / steps);
        a.x = p.x + (a.x - p.x) * t; a.z = p.z + (a.z - p.z) * t; a.y += (1 - t) * 3; clipped = true;
        break;
      }
    }
  }
  const k = clipped ? 0.6 : 1 - Math.exp(-dt * (S.camMode === 2 ? 6 : 5));
  camPos.lerp(a, k); camLook.lerp(b, 1 - Math.exp(-dt * 10));
  camera.position.copy(camPos);
  // vibrazione sul pavé e sullo sterrato
  const sf = SURFACES[p.surf ? p.surf.surf : 0];
  const shake = p.mode !== 'foot' && sf && sf.shake ? sf.shake * Math.min(1, p.speed / 20) * 0.06 : 0;
  if (shake) camera.position.y += (Math.random() - 0.5) * shake * 2;
  if (p === S.player) S.jolt = Math.max(0, (S.jolt || 0) - dt);
  if (p === S.player && S.jolt > 0) { camera.position.y += Math.sin(S.jolt * 60) * S.jolt * 0.5; camera.position.x += Math.cos(S.jolt * 47) * S.jolt * 0.2; }
  const wantFov = 65 + Math.min(14, Math.max(0, p.speed - 12) * 0.45) + (p.boost > 0 ? 8 : 0);
  if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
  camera.lookAt(camLook);
}

// ---- fine gara ----
function checkFinish() {
  for (const r of S.racers) {
    if (r.finished) continue;
    if (Math.hypot(r.x - S.finish.x, r.z - S.finish.z) < 16) {
      r.finished = true; r.finishTime = S.time;
      if (r === S.player || (S.humans > 1 && S.racers.indexOf(r) < S.humans)) {
        const pos = standings().indexOf(r) + 1;
        toast(S.humans > 1 ? `${r.name} arriva ${pos}°${pos === 1 ? ' 🏆' : ''}` : pos === 1 ? 'PRIMO! 🏆' : `Arrivato ${pos}°`, 4);
        S.firstHumanT ??= S.time;
        // da soli i risultati arrivano subito; in più giocatori quando sono arrivati tutti (al massimo 45 s dopo il primo)
        if (S.racers.slice(0, S.humans).every((q) => q.finished)) S.endTimer = S.endTimer || 0.01;
      }
    }
  }
  if (S.humans > 1 && S.firstHumanT !== undefined && S.time - S.firstHumanT > 45 && !S.endTimer) S.endTimer = 0.01;
  if (S.endTimer > 0) {
    S.endTimer += 1 / 60;
    // i risultati arrivano subito (2,5 s): chi non è ancora arrivato ha un tempo stimato
    if (S.phase !== 'finished' && S.endTimer > 2.5) showResults();
  }
}
function liveExtra() { return { explored: cityMap ? cityMap.discovered() : 0, racesUnlocked: progress.data.unlocked.length }; }
const toastQueue = [];
function announce(list) { for (const a of list) toastQueue.push(`${a.icon} Traguardo: ${a.name}  +${a.reward} 💰`); }
// tempo stimato di chi è ancora in gara: distanza rimasta (un po' allungata dalle curve) alla sua velocità media
function estimateTime(r) {
  const left = Math.hypot(r.x - S.finish.x, r.z - S.finish.z);
  const rate = Math.max(1.5, ((r.startDist || left) - left) / Math.max(1, S.time)); // metri guadagnati al secondo verso il traguardo
  return S.time + left / rate;
}
function showResults() {
  S.phase = 'finished';
  const st = standings();
  const pos = st.indexOf(S.player) + 1;
  $('res-title').textContent = S.humans > 1 ? `Vince ${st[0].name}! 🏆` : pos === 1 ? 'Hai vinto! 🏆' : `Sei arrivato ${pos}°`;
  $('res-table').innerHTML = st.map((r, i) => `<tr class="${S.racers.indexOf(r) < S.humans ? 'me' : ''}"><td>${i + 1}°</td><td>${r.name}</td><td>${r.chain.map((m, k) => (k <= r.chainIdx ? ICON[m] : '')).join('')}</td><td>${r.finished ? fmt(r.finishTime) : `~${fmt(estimateTime(r))} <small>(${Math.round(Math.hypot(r.x - S.finish.x, r.z - S.finish.z))} m)</small>`}</td></tr>`).join('');
  let note = '';
  if (S.player.finished) {
    if (progress.setBest(S.race.id, S.player.finishTime)) note += `Nuovo record: ${fmt(S.player.finishTime)}. `;
    const idx = RACES.findIndex((r) => r.id === S.race.id);
    if (pos <= 3 && idx + 1 < RACES.length && progress.unlock(RACES[idx + 1].id)) {
      cityMap.revealRace(RACES[idx + 1]);
      note += `La nebbia si dirada: nuova gara sbloccata, ${RACES[idx + 1].name}!`;
    } else if (pos > 3 && idx + 1 < RACES.length && !progress.isUnlocked(RACES[idx + 1].id)) note += 'Arriva tra i primi 3 per sbloccare la prossima gara.';
  }
  // ricompense, esperienza, statistiche e traguardi
  const idx = RACES.findIndex((r) => r.id === S.race.id), me = S.player;
  const record = me.finished && progress.data.best[S.race.id] === me.finishTime;
  const lines = raceRewards({ pos, total: st.length, finished: me.finished, wrecks: me.wrecks, record, startMode: me.chain.length === 1 && me.chainIdx === 0 && S.startMode === 'foot' ? 'foot' : S.startMode, raceIndex: idx, stuns: S.run.stuns, pads: S.run.pads, drifts: S.run.drifts, shotWrecks: S.run.shotWrecks || 0 });
  // multe dei posti di blocco: 10% dei guadagni della gara per ognuna
  if (S.run.fines) { const gross = lines.reduce((a, l) => a + l[1], 0); lines.push([`🚓 Multa: rosso al posto di blocco${S.run.fines > 1 ? ` ×${S.run.fines}` : ''}`, -Math.round(gross * 0.1 * S.run.fines)]); }
  const tot = lines.reduce((a, l) => a + l[1], 0);
  const lvBefore = career.level;
  career.earn(tot);
  if (me.finished) {
    career.add('races');
    if (pos <= 3) career.add('podiums');
    if (pos === 1) { career.add('wins'); if (me.wrecks === 0) career.add('cleanWins'); if (me.wrecks >= 2) career.add('phoenixWins'); if (S.startMode === 'foot') career.add('footWins'); }
  }
  const got = career.checkAchievements(liveExtra());
  progress.save();
  $('res-rewards').innerHTML = `<table>${lines.map(([t, c]) => `<tr class="${c < 0 ? 'fine' : ''}"><td>${t}</td><td>${c < 0 ? '−' + -c : '+' + c} 💰</td></tr>`).join('')}${got.map((a) => `<tr class="ach"><td>${a.icon} Traguardo: ${a.name}</td><td>+${a.reward} 💰</td></tr>`).join('')}<tr class="tot"><td>Totale</td><td>+${tot + got.reduce((a, x) => a + x.reward, 0)} 💰</td></tr></table>
    <div class="profile">${profileHeader(career)}</div>${career.level > lvBefore ? `<p class="lvup">⬆️ Livello ${career.level}! Nuovi modelli disponibili nel Garage.</p>` : ''}`;
  refreshProfile();
  $('res-note').textContent = note;
  show('results'); show('touch', false);
}

// ---- modalità Esplora: giro libero per Milano ----
function addMarker(race, fresh) {
  const [x, z] = project(...race.start);
  const n = graph.nearest(x, z, 'car', 300);
  const mx = n ? n.x : x, mz = n ? n.z : z;
  const mesh = makeStartMarker(RACES.indexOf(race) + 1, fresh);
  mesh.position.set(mx, 0, mz); scene.add(mesh);
  S.markers.push({ race, mesh, x: mx, z: mz });
}
async function startFree() {
  clearRace();
  show('menu', false); show('results', false); show('loading');
  S.free = true; S.finish = null; document.body.classList.add('free'); setNavTarget(null);
  S.trafficBase = +$('opt-traffic').value;
  setStartHour();
  traffic.density = S.trafficBase * trafficByHour(S.hour);
  applyQuality(true);
  // si parte dall'ultima gara scelta (o dal Duomo)
  const [sx, sz] = project(...S.race.start);
  await world.preload(sx, sz, 2, (q) => { $('load-bar').style.width = `${Math.round(q * 100)}%`; });
  const near = graph.nearest(sx, sz, 'car', 300) || { x: sx, z: sz, e: 0, k: 0 };
  const pts = graph.edgePoints(near.e);
  const h = Math.atan2(pts[near.k * 2 + 2] - pts[near.k * 2], -(pts[near.k * 2 + 3] - pts[near.k * 2 + 1]));
  const r = new Racer({ id: 0, name: RACER_NAMES[0], color: RACER_COLORS[0], isBot: false, startMode: S.startMode, scene, world, graph, profile: (m) => career.profile(m) });
  S.run = { stuns: 0, pads: 0, knocks: 0, km: 0, drifts: 0, potholes: 0 };
  r.place(near.x, near.z, h); world.collide(r, r.mode); r.syncMesh(0);
  S.racers = [r]; S.player = r; S.humans = 1;
  setupViews([r]);
  parking.start(near.x, near.z, (Math.random() * 1e9) | 0);
  traffic.seed = (Math.random() * 1e9) | 0; traffic.fill(near.x, near.z);
  for (let i = 0; i < 3; i++) trams.spawn(near.x, near.z, 120, 500);
  pads.seed = (Math.random() * 1e9) | 0; pads.fill(near.x, near.z, [{ x: near.x, z: near.z }]);
  checkpoints.place(near.x, near.z, near.x, near.z, 2, (Math.random() * 1e9) | 0);
  roadworks.seed = (Math.random() * 1e9) | 0; roadworks.around(near.x, near.z, 7, [{ x: near.x, z: near.z, r: 150 }]);
  for (const race of RACES) if (progress.isUnlocked(race.id)) addMarker(race, false);
  beacon.visible = false;
  S.time = 0; S.phase = 'race'; S.endTimer = 0;
  show('loading', false); show('hud');
  if (IS_TOUCH) show('touch');
  updateChainHud(); snapCamera();
  toast('Esplora Milano: la nebbia della mappa si dirada dove passi. Cerca le gare nascoste!', 4);
}
function updateMarkers(dt) {
  const p = S.player;
  S.nearMarker = null;
  for (const m of S.markers) {
    m.mesh.userData.ring.rotation.z += dt;
    if (Math.hypot(m.x - p.x, m.z - p.z) < 10) S.nearMarker = m.race;
  }
  $('t-go').classList.toggle('hidden', !S.nearMarker);
  if (S.nearMarker) { $('toast').textContent = `${gp.active ? 'Premi Y' : IS_TOUCH ? 'Tocca ▶ Gara' : 'Premi Invio'} per iniziare: ${S.nearMarker.name}`; $('toast').classList.add('show'); toastTimer = 0.3; }
  // gare nascoste: chi arriva vicino alla partenza la scopre
  for (const race of RACES) {
    if (progress.isUnlocked(race.id)) continue;
    const [x, z] = project(...race.start);
    if (Math.hypot(x - p.x, z - p.z) < 90) {
      progress.unlock(race.id); cityMap.revealRace(race); career.earn(200); progress.save(); toastQueue.push(`🗺️ Gara scoperta: +200 💰`);
      addMarker(race, true); buildRaceList();
      toast(`Hai scoperto una nuova gara: ${race.name}!`, 4); spark(p.x, p.z, 20, 0xffd166);
    }
  }
}

// ---- ciclo principale ----
let last = performance.now();
// ---- qualità della grafica: Alta, Media, Bassa, oppure Automatica (si adatta agli FPS) ----
const QUALITY = [
  { name: 'Alta', pr: 2, shadow: 2048, loadR: 2, fog: [260, 900] },
  { name: 'Media', pr: 1.25, shadow: 1024, loadR: 2, fog: [240, 780] },
  { name: 'Bassa', pr: 0.85, shadow: 0, loadR: 1, fog: [150, 470] },
];
S.qLevel = IS_TOUCH ? 1 : 0;
function applyQuality(fromMenu) {
  const v = $('opt-quality').value;
  if (fromMenu) S.qLevel = v === 'auto' ? (IS_TOUCH ? 1 : 0) : +v;
  const q = QUALITY[S.qLevel];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pr));
  const shadows = $('opt-shadows').value === '1' && q.shadow > 0 && (S.humans || 1) <= 2;
  renderer.shadowMap.enabled = sun.castShadow = shadows;
  if (shadows && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  VIEW.loadRadius = q.loadR; VIEW.keepRadius = q.loadR + 1;
  scene.fog.near = q.fog[0]; scene.fog.far = q.fog[1]; S.fogBase = q.fog;
  camera.far = q.fog[1] + 300; camera.updateProjectionMatrix();
  for (const v2 of S.views || []) if (v2.cam !== camera) { v2.cam.far = camera.far; v2.cam.updateProjectionMatrix(); }
}
// in Automatica: se per 2 secondi si va sotto i 45 FPS si scende di un gradino, se per 12 secondi si sta sopra i 58 si risale
const fpsWin = { t: 0, n: 0, good: 0 };
function adaptQuality(dt) {
  if ($('opt-quality').value !== 'auto' || !(S.phase === 'race' || S.phase === 'countdown')) return;
  fpsWin.t += dt; fpsWin.n++;
  if (fpsWin.t < 2) return;
  const fps = fpsWin.n / fpsWin.t; fpsWin.t = 0; fpsWin.n = 0;
  if (fps < 45 && S.qLevel < QUALITY.length - 1) { S.qLevel++; fpsWin.good = 0; applyQuality(false); }
  else if (fps > 58) { fpsWin.good += 2; if (fpsWin.good >= 12 && S.qLevel > 0) { S.qLevel--; fpsWin.good = 0; applyQuality(false); } }
  else fpsWin.good = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  adaptQuality((now - (frame.prev || now)) / 1000); frame.prev = now;
  pollPads(dt);
  tick(dt, now);
  if (S.mapOpen && cityMap) cityMap.render($('bigmap'), { dt, player: S.player && S.phase !== 'menu' ? S.player : null, finish: S.phase !== 'menu' ? S.finish : null, selected: S.race.id, pads: S.phase !== 'menu' ? pads.list : null, works: S.phase !== 'menu' ? roadworks.list : null, checkpoints: S.phase !== 'menu' ? checkpoints.list : null, custom: S.free && S.navTarget ? { end: S.navTarget } : null });
  else if (S.phase === 'menu' && cityMap && !$('menu').classList.contains('hidden')) cityMap.render($('citymap'), { dt, selected: S.race.id, custom: S.custom });
  renderViews();
}
// piccolo pannello per ogni riquadro dello schermo diviso: nome, freccia e distanza, posizione, velocità, mezzi
function updateViewHuds(dt) {
  const st = standings();
  for (const v of S.views) {
    const p = v.p, el = v.hud; if (!el) continue;
    const dx = S.finish.x - p.x, dz = S.finish.z - p.z, d = Math.hypot(dx, dz);
    v.cam.getWorldDirection(camF);
    const want = Math.atan2(dx, -dz) - Math.atan2(camF.x, -camF.z);
    if (v.arrow === null) v.arrow = want;
    v.arrow += Math.atan2(Math.sin(want - v.arrow), Math.cos(want - v.arrow)) * Math.min(1, dt * 6);
    const ar = el.querySelector('.varrow'); ar.style.transform = `rotate(${v.arrow}rad)`; ar.style.color = d < 300 ? '#ffd166' : '#38e07b';
    el.querySelector('.vdist').textContent = p.finished ? 'ARRIVATO' : d >= 1000 ? `${(d / 1000).toFixed(2)} km` : `${Math.round(d)} m`;
    el.querySelector('.vpos').textContent = `${st.indexOf(p) + 1}/${st.length}`;
    el.querySelector('.vspeed').textContent = `${Math.round(p.speed * 3.6)} km/h`;
    el.querySelector('.vchain').textContent = p.chain.slice(p.chainIdx).map((m) => ICON[m]).join('');
    if (v.hud2) {
      const foot = p.mode === 'foot', f = foot ? 1 : Math.max(0, p.hp / p.prof.hp), bar = v.hud2.querySelector('.vhp i');
      bar.style.width = `${f * 100}%`;
      bar.style.background = foot ? '#9b5de5' : f > 0.5 ? '#38e07b' : f > 0.25 ? '#ffd166' : '#e63946';
      v.hud2.querySelector('.vhp').title = foot ? 'A piedi' : `Salute ${Math.round(f * 100)}%`;
      v.hud2.querySelector('.vclock').textContent = $('clock').textContent;
    }
  }
}
function tick(dt, now) {
  if (S.phase === 'countdown' || S.phase === 'race' || (S.phase === 'finished')) {
    const p = S.player;
    if (S.phase === 'countdown') {
      S.countdown -= dt;
      const n = Math.ceil(S.countdown - 0.5);
      $('countdown').textContent = n > 0 ? n : 'VIA!';
      if (S.countdown <= 0) { S.phase = 'race'; $('countdown').textContent = ''; }
    }
    const racing = S.phase === 'race' || S.phase === 'finished';
    if (S.phase === 'race') { S.time += dt; for (let i = 0; i < S.humans; i++) readHumanInput(S.racers[i], i); }
    Racer.viewer = p;
    if (IS_TOUCH && S.fireLbl !== p.mode) { S.fireLbl = p.mode; $('t-fire').classList.toggle('hidden', p.mode !== 'foot'); $('t-abandon').style.visibility = p.mode === 'foot' ? 'hidden' : ''; }
    else if (S.phase === 'countdown') { p.ctrl.throttle = p.ctrl.brake = p.ctrl.steer = 0; gyro.calib = true; }
    if (S.phase === 'finished') for (let i = 0; i < S.humans; i++) if (!S.racers[i].finished) S.racers[i].ctrl.throttle = 0;
    const all = bodies();
    const sub = 2, h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const r of S.racers) {
        if (racing && r.isBot && s === 0) r.think(dt, S.finish, all, pads.list);
        if (racing) { r.update(h); }
        else r.syncMesh(h);
      }
      collideBodies();
    }
    if (racing) for (const r of S.racers) r.tryFire(S.racers, spawnBullet);
    const MSG = { moto: 'Auto distrutta! Si continua in moto', onewheel: 'Moto distrutta! Avanti in onewheel: vai anche sui marciapiedi', foot: 'Mezzo distrutto! A piedi: scavalca, taglia e spara (Spazio)' };
    for (const r of S.racers) {
      for (const ev of r.events) {
        if (ev.type === 'boost' && r === p) {
          S.run.drifts++; career.add('drifts'); career.max('driftTier', ev.tier);
          driftMsg(['', 'TURBO ⚡', 'SUPER TURBO ⚡⚡', 'ULTRA TURBO ⚡⚡⚡'][ev.tier], ev.tier);
          gp.rumble(0.2 * ev.tier, 0.5, 150 + 100 * ev.tier);
        }
        if (ev.type === 'abandon') spark(r.x, r.z, 6, 0xcccccc);
        if (ev.type === 'splash') spark(r.x, r.z, 14, 0x6ab8ff);
        if (ev.type === 'sunk' && r === p) { toast(ev.to === ev.from ? 'Finito in acqua! Si riparte dalla strada' : 'Finito in acqua! Si riparte dalla strada con il mezzo successivo', 3); updateChainHud(); gp.rumble(0.8, 0.8, 400); }
        if (ev.type === 'warp') spark(r.x, r.z, 10, 0x29d3ff);
        if (ev.type === 'driftfail' && r === p) driftMsg('Drift perso!', 0);
        if (ev.type === 'crash' && r === p) gp.rumble(Math.min(1, ev.impact / 25), Math.min(1, ev.impact / 18), 180);
        if (ev.type === 'wreck') {
          spark(r.x, r.z, 16, 0xff7b2e);
          if (r === p) { toast(MSG[ev.to] || 'Mezzo distrutto!', 3); updateChainHud(); gp.rumble(1, 1, 450); }
        }
      }
      r.events.length = 0;
    }
    signals.update(dt, p.x, p.z);
    roadworks.update(p.x, p.z, S.free);
    if (S.free) updateMarkers(dt);
    // posti di blocco: chi passa col rosso sotto i loro occhi prende la multa
    if (S.phase === 'race' && S.run) {
      const f = checkpoints.update(p);
      if (f) {
        S.run.fines = (S.run.fines || 0) + 1; gp.rumble(0.5, 0.5, 250);
        if (S.free) { career.d.coins = Math.max(0, career.d.coins - 25); toast('🚓 Multa! Sei passato col rosso davanti a un posto di blocco: −25 💰', 3.5); }
        else toast('🚓 Multa! Sei passato col rosso davanti a un posto di blocco: −10% dei guadagni della gara', 3.5);
      }
    }
    // schermo diviso: traffico, tram, parcheggi, selettori e insidie seguono tutti i giocatori, non solo il primo
    const anchors = S.humans > 1 ? S.racers.slice(0, S.humans).map((q) => ({ x: q.x, z: q.z })) : null;
    for (const sys of [traffic, trams, pads, parking, roadFx, signals]) sys.anchors = anchors;
    parking.avoid = S.racers; // niente auto parcheggiate che compaiono addosso a chi corre
    parking.update(dt, p.x, p.z);
    traffic.update(dt, p.x, p.z, all);
    trams.update(dt, p.x, p.z, all);
    if (racing) pads.update(dt, p.x, p.z, S.racers, (r, mode) => {
      r.takeVehicle(mode); spark(r.x, r.z, 14, 0x29d3ff);
      if (r === p) { S.run.pads++; career.add('pads'); }
      if (r === p) { toast(`Selettore: ${VEHICLES[mode].icon} ${r.prof.modelName}!`, 2.5); updateChainHud(); }
    });
    blinkHazards(S.time);
    // effetti sulla strada e insidie (buche, pozzanghere, tombini)
    S.hazT = (S.hazT || 0) - dt;
    if (S.hazT <= 0) { S.hazT = 0.5; roadFx.updateHazards(p.x, p.z); }
    for (const r of S.racers) {
      if (roadFx.dist(r.x, r.z, p.x, p.z) > 160) continue;
      const hk = racing ? roadFx.applyHazards(r, dt) : null;
      if (r === p && hk === 'pothole') { S.run.potholes++; career.add('potholes'); S.jolt = 0.35; gp.rumble(0.7, 0.4, 160); if (p.mode !== 'car') toast('Buca!', 1); }
      if (r === p && hk === 'manhole') { S.jolt = 0.15; gp.rumble(0.25, 0.2, 90); }
      roadFx.racer(r, dt);
    }
    roadFx.update(dt);
    updateBreaks(dt);
    updateBullets(dt);
    for (const d of world.dynamic) { if (!d.mesh) continue; d.t += dt; if (d.mesh.userData.smoke) { const s = 1 + (d.t % 1.5); d.mesh.userData.smoke.scale.setScalar(s); d.mesh.userData.smoke.position.y = 2 + (d.t % 1.5) * 1.2; d.mesh.userData.smoke.material.opacity = 0.45 * (1 - (d.t % 1.5) / 1.5); } }
    if (racing && !S.free) checkFinish();
    // la nebbia della mappa si dirada dove passi
    if (S.phase === 'race' && S.run) {
      const km = p.speed * dt / 1000; S.run.km += km; career.add('km', km);
      if (p.mode !== 'foot') career.max('topSpeed', p.speed * 3.6);
      S.achT = (S.achT || 0) - dt;
      if (S.achT <= 0) { S.achT = 2; announce(career.checkAchievements(liveExtra())); }
    }
    S.revealT -= dt;
    if (S.revealT <= 0 && cityMap) { S.revealT = 0.5; cityMap.reveal(p.x, p.z, 150); }
    world.update(p.x, p.z, VIEW.loadRadius, VIEW.keepRadius, p.x + p.vx * 4, p.z + p.vz * 4, S.racers.slice(1, S.humans));
    if (S.phase === 'race') applyClock(dt);
    cityLights.update(dt, p.x, p.z); christmas.update(dt); weather.update(dt, camera);
    updateSwap(dt); updateBomb(dt);
    updateCamera(dt);
    updateHud(dt);
    if (S.views.length > 1) updateViewHuds(dt);
  } else if (S.phase === 'menu') {
    const t = now / 1000 * 0.05;
    camera.position.set(Math.cos(t) * 320 + 120, 140, Math.sin(t) * 320);
    camera.lookAt(120, 0, 0);
  }
}
requestAnimationFrame(frame);

// accesso per il debug dalla console: __game.step(n) avanza n fotogrammi da 1/60 s anche a schermo nascosto
window.__game = { christmas, cityLights,
  S, world, graph, traffic, trams, parking, checkpoints, landmarks, renderer, scene, signals, pads, progress, career, camera, keys, roadFx, gp,
  get cityMap() { return cityMap; },
  step(n = 60, dt = 1 / 60) { for (let i = 0; i < n; i++) { pollPads(dt); tick(dt, performance.now()); } renderViews(); },
};
