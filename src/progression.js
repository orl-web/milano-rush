// Progressione: modelli di veicolo, potenziamenti, monete/esperienza/livelli e traguardi.
import { VEHICLES, hitCircles, TEST_ALL } from './config.js';
import { worldModels } from './worldcars.js';
import { ODD_MODELS } from './oddities.js';

// ---- modelli: ogni tipo di mezzo ha più versioni, con statistiche e aspetto diversi ----
// 'mesh' descrive come costruire il modello (vedi assets.makeVehicleMesh)
export const MODELS = {
  car: {
    utilitaria: { name: 'Utilitaria', desc: 'Piccola e agile, perfetta nelle vie strette', price: 0, level: 1, length: 3.7, width: 1.7, maxSpeed: 30, accel: 12.5, turn: 2.6, hp: 85, mass: 1050, mesh: { kind: 'car', length: 3.7, width: 1.7, height: 0.7 } },
    berlina: { name: 'Berlina', desc: 'Equilibrata in tutto', price: 0, level: 1, mesh: { kind: 'car', stripe: true } },
    suv: { name: 'SUV', desc: 'Pesante e robusto: sposta il traffico', price: 1200, level: 2, length: 4.7, width: 2.0, maxSpeed: 31, accel: 11, turn: 2.0, hp: 150, mass: 2100, damageTaken: 0.75, mesh: { kind: 'car', length: 4.7, width: 2.0, height: 1.05, suv: true } },
    furgone: { name: 'Furgone', desc: 'Un ariete: lento ma quasi indistruttibile', price: 900, level: 2, length: 5.4, width: 2.05, maxSpeed: 27, accel: 9.5, turn: 1.85, hp: 190, mass: 2700, damageTaken: 0.65, mesh: { kind: 'car', van: true, length: 5.4, width: 2.05, height: 1.0 } },
    microcar: { name: 'Microcar elettrica', desc: 'Minuscola e scattante: passa ovunque, ma in rettilineo soffre', price: 500, level: 1, length: 2.7, width: 1.5, maxSpeed: 25, accel: 16, turn: 3.1, hp: 60, mass: 750, mesh: { kind: 'car', length: 2.7, width: 1.5, height: 0.75, micro: true } },
    muscle: { name: 'Muscle car', desc: 'Tanta potenza e poca aderenza: la regina del drift', price: 1800, level: 3, length: 4.8, width: 1.95, maxSpeed: 39, accel: 15.5, turn: 2.35, grip: 5.6, drift: 1.05, hp: 115, mass: 1650, mesh: { kind: 'car', length: 4.8, width: 1.95, height: 0.65, muscle: true } },
    rally: { name: 'Rally', desc: 'Nata per lo sterrato: pavé, erba e parchi non la fermano', price: 2000, level: 3, length: 4.2, width: 1.85, maxSpeed: 36, accel: 15, turn: 2.6, offroad: 0.78, path: 0.78, rough: 0.35, hp: 105, mesh: { kind: 'car', length: 4.2, width: 1.85, height: 0.72, rally: true } },
    pickup: { name: 'Pick-up', desc: 'Alto e robusto, col cassone: sterrati e marciapiedi non lo spaventano', price: 1600, level: 3, length: 5.0, width: 2.0, maxSpeed: 31, accel: 12, turn: 2.1, hp: 160, mass: 2000, damageTaken: 0.8, offroad: 0.75, path: 0.75, rough: 0.5, mesh: { kind: 'car', length: 5.0, width: 2.0, height: 0.85, pickup: true } },
    gtelettrica: { name: 'GT elettrica', desc: 'Scatto bruciante e silenziosa, ma pesante sulle buche', price: 3200, level: 6, length: 4.7, width: 2.0, maxSpeed: 43, accel: 21, turn: 2.45, grip: 8.8, hp: 90, mass: 1900, damageTaken: 1.05, rough: 1.2, mesh: { kind: 'car', length: 4.7, width: 2.0, height: 0.6, gt: true } },
    cinquino: { name: 'Cinquino', desc: 'La piccola italiana degli anni ’60: tonda, leggerissima, sguscia nei vicoli', price: 450, level: 1, length: 2.97, width: 1.32, maxSpeed: 26, accel: 12, turn: 3.0, hp: 70, mass: 500, mesh: { classic: 'cinquino' } },
    motocarro: { name: 'Motocarro', desc: 'Tre ruote e un cassone di frutta: lento, ma gira su sé stesso', price: 300, level: 1, length: 2.5, width: 1.26, maxSpeed: 21, accel: 10, turn: 3.4, hp: 75, mass: 450, grip: 6.5, path: 0.8, mesh: { classic: 'motocarro' } },
    pulmino: { name: 'Pulmino anni ’60', desc: 'Bicolore, muso a V e tavola sul tetto: un muro su ruote', price: 1000, level: 2, length: 4.28, width: 1.72, maxSpeed: 28, accel: 10, turn: 2.0, hp: 175, mass: 1500, damageTaken: 0.7, mesh: { classic: 'pulmino' } },
    fuoristrada: { name: 'Fuoristrada classico', desc: 'Squadrato e indistruttibile: parchi, sterrati e marciapiedi sono casa sua', price: 1500, level: 3, length: 3.9, width: 1.79, maxSpeed: 31, accel: 12, turn: 2.2, hp: 170, mass: 1900, damageTaken: 0.75, offroad: 0.9, path: 0.85, rough: 0.3, mesh: { classic: 'fuoristrada' } },
    taxiny: { name: 'Taxi giallo', desc: 'Il taxi di New York: lungo e robusto, scatta al verde e sposta il traffico', price: 1100, level: 2, length: 5.2, width: 1.95, maxSpeed: 33, accel: 12.5, turn: 2.1, hp: 140, mass: 1800, damageTaken: 0.85, mesh: { classic: 'taxiny' } },
    mini: { name: 'Utilitaria inglese', desc: 'Ruote agli angoli e baricentro basso: curva come un kart', price: 700, level: 1, length: 3.05, width: 1.41, maxSpeed: 29, accel: 13.5, turn: 3.2, grip: 8.6, hp: 70, mass: 650, mesh: { classic: 'mini' } },
    cabrio50: { name: 'Cabriolet anni ’50', desc: 'Pinne e cromature: lunghissima, galleggia in curva ed è nata per le derapate', price: 1900, level: 4, length: 5.6, width: 2.0, maxSpeed: 37, accel: 13, turn: 2.0, grip: 6.2, drift: 1.2, hp: 125, mass: 2050, damageTaken: 0.85, mesh: { classic: 'cabrio50' } },
    cuneo: { name: 'Supercar a cuneo', desc: 'Il poster in camera degli anni ’80: bassissima, rabbiosa e fragile', price: 3000, level: 5, length: 4.2, width: 1.95, maxSpeed: 44, accel: 18, turn: 2.5, grip: 8.8, hp: 80, mass: 1450, damageTaken: 1.15, mesh: { classic: 'cuneo' } },
    sportiva: { name: 'Sportiva', desc: 'Velocissima, ma fragile e nervosa', price: 2200, level: 4, length: 4.5, width: 1.95, maxSpeed: 42, accel: 17, turn: 2.5, grip: 8.5, hp: 75, mass: 1250, damageTaken: 1.15, mesh: { kind: 'car', length: 4.5, width: 1.95, height: 0.55, sport: true } },
  },
  moto: {
    scooter: { name: 'Scooter', desc: 'Lento ma sguscia tra le auto e va bene sui marciapiedi', price: 0, level: 1, maxSpeed: 27, accel: 13, turn: 3.4, hp: 40, path: 0.92, length: 1.8, mesh: { kind: 'moto', scooter: true } },
    vespa: { name: 'Scooter vintage', desc: 'Lo scooter italiano con la coda a goccia: agile e perfetto in centro', price: 600, level: 1, maxSpeed: 26, accel: 13, turn: 3.6, hp: 38, path: 0.95, length: 1.8, mesh: { classic: 'vespa' } },
    sidecar: { name: 'Sidecar', desc: 'Tre ruote e un passeggero: stabile e robusto, ma largo nelle vie strette', price: 1300, level: 3, length: 2.4, width: 1.6, maxSpeed: 31, accel: 13, turn: 2.4, grip: 9.5, hp: 80, mass: 380, damageTaken: 0.9, mesh: { classic: 'sidecar' } },
    naked: { name: 'Naked', desc: 'La moto da città per eccellenza', price: 0, level: 1, mesh: { kind: 'moto' } },
    enduro: { name: 'Enduro', desc: 'Salta marciapiedi e sterrati, non teme binari e pavé', price: 1100, level: 2, maxSpeed: 32, accel: 15, turn: 3.2, hp: 50, offroad: 0.92, path: 0.95, rough: 0.3, rails: 0.9, mesh: { kind: 'moto', enduro: true } },
    chopper: { name: 'Chopper', desc: 'Pesante e robusta: lenta in curva ma regge gli urti', price: 1500, level: 3, length: 2.5, maxSpeed: 36, accel: 12.5, turn: 2.3, hp: 75, mass: 340, damageTaken: 1.0, mesh: { kind: 'moto', chopper: true } },
    maxiscooter: { name: 'Maxi scooter', desc: 'Comodo e robusto, con il parabrezza: va bene anche sul pavé', price: 900, level: 2, maxSpeed: 31, accel: 13.5, turn: 3.0, hp: 55, path: 0.9, rough: 0.7, length: 2.2, mass: 300, mesh: { kind: 'moto', scooter: true, maxi: true } },
    motard: { name: 'Motard', desc: 'Leggera e cattiva: curve strettissime e salti sui marciapiedi', price: 1700, level: 4, maxSpeed: 37, accel: 18, turn: 3.6, hp: 42, offroad: 0.85, path: 0.95, rough: 0.5, mesh: { kind: 'moto', enduro: true, motard: true } },
    supersportiva: { name: 'Supersportiva', desc: 'Missile su due ruote, punisce ogni errore', price: 2400, level: 5, maxSpeed: 45, accel: 20, turn: 2.8, hp: 34, damageTaken: 1.5, mesh: { kind: 'moto', sport: true } },
  },
  onewheel: {
    onewheel: { name: 'Onewheel', desc: 'Una ruota sola: marciapiedi e scorciatoie', price: 0, level: 1, mesh: { kind: 'onewheel' } },
    monopattino: { name: 'Monopattino', desc: 'Scatto rapido, sterza tantissimo', price: 350, level: 1, maxSpeed: 14.5, accel: 11, turn: 4.4, hp: 22, length: 1.1, mesh: { kind: 'kickscooter' } },
    bici: { name: 'Bici da città', desc: 'Più robusta, ottima sullo sterrato', price: 450, level: 2, maxSpeed: 16.3, accel: 8, turn: 3.4, hp: 35, offroad: 0.95, length: 1.7, width: 0.6, mesh: { kind: 'bike' } },
    eskate: { name: 'Skate elettrico', desc: 'Quattro ruotine e un motore: veloce sul liscio, odia il pavé', price: 600, level: 2, maxSpeed: 18.15, accel: 9.5, turn: 3.7, hp: 22, length: 0.95, rough: 1.4, mesh: { kind: 'eskate' } },
    cargo: { name: 'Cargo bike', desc: 'Lenta ma robustissima: le buche non le fanno niente', price: 800, level: 2, maxSpeed: 15.1, accel: 7.5, turn: 3.0, hp: 55, mass: 140, length: 2.3, width: 0.75, damageTaken: 0.8, offroad: 0.9, mesh: { kind: 'bike', cargo: true } },
    monociclo: { name: 'Monociclo elettrico', desc: 'Una ruota grande e niente manubrio: sguscia ovunque', price: 900, level: 3, maxSpeed: 17, accel: 9, turn: 4.1, hp: 24, length: 0.7, width: 0.45, rough: 1.1, mesh: { kind: 'euc' } },
    bicicorsa: { name: 'Bici da corsa', desc: 'Velocissima sull’asfalto liscio, soffre pavé e sterrato', price: 1600, level: 4, maxSpeed: 18.7, accel: 9.5, turn: 3.0, hp: 28, offroad: 0.6, rough: 1.35, length: 1.75, width: 0.5, mesh: { kind: 'bike', road: true } },
    ebike: { name: 'E-bike', desc: 'Bici a pedalata assistita: la più veloce tra le leggere', price: 1300, level: 3, maxSpeed: 19.35, accel: 10, turn: 3.3, hp: 35, offroad: 0.9, length: 1.75, width: 0.6, mesh: { kind: 'bike', electric: true } },
  },
};
// auto famose dei paesi europei (vedi worldcars.js), in coda alle auto
Object.assign(MODELS.car, worldModels());
// mezzi stravaganti ma veri (vedi oddities.js)
for (const [cls, list] of Object.entries(ODD_MODELS)) Object.assign(MODELS[cls], list);
export const DEFAULT_SEL = { car: 'berlina', moto: 'naked', onewheel: 'onewheel' };
export const CLASS_NAMES = { car: 'Auto', moto: 'Moto', onewheel: 'Leggeri' };

// ---- potenziamenti: 3 livelli per tipo di mezzo ----
export const UPGRADES = [
  { id: 'engine', name: 'Motore', desc: '+5% velocità massima per livello', cost: [180, 380, 750], apply: (p, l) => { p.maxSpeed *= 1 + 0.05 * l; } },
  { id: 'accel', name: 'Ripresa', desc: '+8% accelerazione per livello', cost: [150, 320, 650], apply: (p, l) => { p.accel *= 1 + 0.08 * l; } },
  { id: 'brakes', name: 'Freni', desc: '+12% potenza frenante per livello', cost: [120, 260, 520], apply: (p, l) => { p.brake *= 1 + 0.12 * l; } },
  { id: 'handling', name: 'Assetto', desc: '+6% sterzo e aderenza per livello', cost: [160, 340, 700], apply: (p, l) => { p.turn *= 1 + 0.06 * l; p.grip *= 1 + 0.06 * l; } },
  { id: 'armor', name: 'Carrozzeria', desc: '+15% resistenza e −8% danni per livello', cost: [170, 360, 720], apply: (p, l) => { p.hp *= 1 + 0.15 * l; p.damageTaken *= 1 - 0.08 * l; } },
];

// profilo finale di un mezzo: base del tipo + modello + potenziamenti
export function buildProfile(mode, model, upg) {
  const base = VEHICLES[mode];
  const m = (MODELS[mode] && MODELS[mode][model]) || {};
  const p = { ...base };
  for (const [k, v] of Object.entries(m)) if (typeof v === 'number' && k !== 'price' && k !== 'level') p[k] = v;
  p.model = model; p.modelName = m.name || base.name; p.mesh = m.mesh;
  if (upg) for (const u of UPGRADES) if (upg[u.id]) u.apply(p, upg[u.id]);
  const h = hitCircles(p.length, p.width); p.hitR = h.r; p.hitOffs = h.offs; p.radius = p.length / 2;
  return p;
}

// ---- livelli ----
export const levelFromXp = (xp) => Math.floor(Math.sqrt(xp / 150)) + 1;
export const xpForLevel = (lv) => 150 * (lv - 1) * (lv - 1);

// ---- ricompense di una gara ----
export function raceRewards({ pos, total, finished, wrecks, record, startMode, raceIndex, stuns, pads, drifts, shotWrecks }) {
  const lines = [];
  if (!finished) { lines.push(['Gara non finita', 20]); return lines; }
  const base = [320, 190, 110][pos - 1] ?? 60;
  const mult = 1 + raceIndex * 0.25; // le gare più avanti pagano di più
  lines.push([`${pos}° posto su ${total}`, Math.round(base * mult)]);
  if (wrecks === 0) lines.push(['Senza distruggere mezzi', 60]);
  if (pos === 1 && startMode === 'foot') lines.push(['Vittoria partendo a piedi', 120]);
  if (pos === 1 && wrecks >= 2) lines.push(['Rimonta dal rottame', 90]);
  if (record) lines.push(['Nuovo record', 80]);
  if (stuns) lines.push([`Avversari colpiti ×${stuns}`, Math.min(100, stuns * 10)]);
  if (shotWrecks) lines.push([`Mezzi avversari distrutti ×${shotWrecks}`, Math.min(160, shotWrecks * 40)]);
  if (drifts) lines.push([`Drift con turbo ×${drifts}`, Math.min(150, drifts * 12)]);
  if (pads) lines.push([`Selettori usati ×${pads}`, pads * 15]);
  return lines;
}

// ---- traguardi ----
// test(s) riceve le statistiche totali; reward in monete
export const ACHIEVEMENTS = [
  { id: 'first-race', icon: '🏁', name: 'Battesimo', desc: 'Finisci la tua prima gara', reward: 100, test: (s) => s.races >= 1 },
  { id: 'first-win', icon: '🏆', name: 'Primo sul traguardo', desc: 'Vinci una gara', reward: 250, test: (s) => s.wins >= 1 },
  { id: 'wins-5', icon: '👑', name: 'Re di Milano', desc: 'Vinci 5 gare', reward: 600, test: (s) => s.wins >= 5 },
  { id: 'podiums-10', icon: '🥉', name: 'Sempre sul podio', desc: 'Arriva tra i primi 3 per 10 volte', reward: 500, test: (s) => s.podiums >= 10 },
  { id: 'clean-win', icon: '✨', name: 'Senza un graffio', desc: 'Vinci senza distruggere nessun mezzo', reward: 300, test: (s) => s.cleanWins >= 1 },
  { id: 'phoenix', icon: '🔥', name: 'Fenice', desc: 'Vinci dopo aver perso almeno due mezzi', reward: 350, test: (s) => s.phoenixWins >= 1 },
  { id: 'foot-win', icon: '🏃', name: 'Gambe d\'oro', desc: 'Vinci partendo a piedi', reward: 400, test: (s) => s.footWins >= 1 },
  { id: 'pads-10', icon: '🎰', name: 'Giocatore d\'azzardo', desc: 'Usa 10 selettori di veicolo', reward: 250, test: (s) => s.pads >= 10 },
  { id: 'stuns-25', icon: '🎯', name: 'Mira da cecchino', desc: 'Colpisci gli avversari 25 volte a piedi', reward: 300, test: (s) => s.stuns >= 25 },
  { id: 'knock-30', icon: '💥', name: 'Demolitore', desc: 'Manda fuori strada 30 veicoli o rider del traffico', reward: 300, test: (s) => s.knocks >= 30 },
  { id: 'speed-150', icon: '⚡', name: 'Fulmine', desc: 'Supera i 150 km/h', reward: 200, test: (s) => s.topSpeed >= 150 },
  { id: 'distance-50', icon: '🛣️', name: 'Pendolare', desc: 'Percorri 50 km in totale', reward: 400, test: (s) => s.km >= 50 },
  { id: 'explore-5', icon: '🧭', name: 'Esploratore', desc: 'Scopri il 5% di Milano', reward: 250, test: (s) => s.explored >= 0.05 },
  { id: 'explore-20', icon: '🗺️', name: 'Cartografo', desc: 'Scopri il 20% di Milano', reward: 800, test: (s) => s.explored >= 0.2 },
  { id: 'all-races', icon: '🔓', name: 'Nessun segreto', desc: 'Sblocca tutte le gare', reward: 500, test: (s) => s.racesUnlocked >= 8 },
  { id: 'garage-3', icon: '🔧', name: 'Collezionista', desc: 'Possiedi 3 modelli acquistati', reward: 300, test: (s) => s.bought >= 3 },
  { id: 'drift-3', icon: '🌀', name: 'Di traverso', desc: 'Tieni un drift fino al turbo viola (livello 3)', reward: 200, test: (s) => s.driftTier >= 3 },
  { id: 'drifts-100', icon: '🔥', name: 'Re del traverso', desc: 'Ottieni 100 turbo con il drift', reward: 500, test: (s) => s.drifts >= 100 },
  { id: 'potholes-25', icon: '🕳️', name: 'Buche di Milano', desc: 'Prendi 25 buche (e sopravvivi)', reward: 150, test: (s) => s.potholes >= 25 },
  { id: 'garage-10', icon: '🏎️', name: 'Autosalone', desc: 'Possiedi 10 modelli acquistati', reward: 1000, test: (s) => s.bought >= 10 },
  { id: 'upgrade-max', icon: '🚀', name: 'Tutto al massimo', desc: 'Porta un potenziamento al livello 3', reward: 300, test: (s) => s.maxUpgrade >= 3 },
];

// Gestisce monete, esperienza, statistiche, traguardi, garage. Si appoggia ai dati salvati di Progress.
export class Career {
  constructor(progress) {
    this.p = progress;
    const d = progress.data;
    d.coins ??= 0; d.xp ??= 0; d.stats ??= {}; d.ach ??= {};
    d.owned ??= { car: ['utilitaria', 'berlina'], moto: ['scooter', 'naked'], onewheel: ['onewheel'] };
    d.sel ??= { ...DEFAULT_SEL }; d.upg ??= { car: {}, moto: {}, onewheel: {} };
    this.listeners = [];
  }
  get d() { return this.p.data; }
  get level() { return levelFromXp(this.d.xp); }
  stat(k) { return this.d.stats[k] || 0; }
  add(k, v = 1) { this.d.stats[k] = (this.d.stats[k] || 0) + v; }
  max(k, v) { if (v > (this.d.stats[k] || 0)) this.d.stats[k] = v; }
  earn(coins, xp = coins) { this.d.coins += coins; const before = this.level; this.d.xp += xp; return this.level > before ? this.level : 0; }
  profile(mode) { return mode === 'foot' ? buildProfile('foot') : buildProfile(mode, this.d.sel[mode], this.d.upg[mode]); }
  owns(mode, id) { return TEST_ALL || this.d.owned[mode].includes(id); }
  buy(mode, id) {
    const m = MODELS[mode][id];
    if (this.owns(mode, id) || this.d.coins < m.price || this.level < m.level) return false;
    this.d.coins -= m.price; this.d.owned[mode].push(id); this.add('bought'); this.d.sel[mode] = id; this.p.save(); return true;
  }
  select(mode, id) { if (this.owns(mode, id)) { this.d.sel[mode] = id; this.p.save(); } }
  upgLevel(mode, id) { return this.d.upg[mode][id] || 0; }
  upgrade(mode, id) {
    const u = UPGRADES.find((x) => x.id === id), l = this.upgLevel(mode, id);
    if (l >= 3 || this.d.coins < u.cost[l]) return false;
    this.d.coins -= u.cost[l]; this.d.upg[mode][id] = l + 1; this.max('maxUpgrade', l + 1); this.p.save(); return true;
  }
  // controlla i traguardi; restituisce quelli appena ottenuti (e paga la ricompensa)
  checkAchievements(extra = {}) {
    const s = { ...this.d.stats, ...extra };
    const got = [];
    for (const a of ACHIEVEMENTS) {
      if (this.d.ach[a.id] || !a.test(s)) continue;
      this.d.ach[a.id] = Date.now(); this.earn(a.reward, a.reward); got.push(a);
    }
    if (got.length) this.p.save();
    return got;
  }
}
