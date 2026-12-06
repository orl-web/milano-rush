// Costanti di gioco condivise.
export const ORIGIN = { lat: 45.4642, lon: 9.19 };
export const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
export const KZ = 111132;
export const CHUNK = 400;

export const project = (lat, lon) => [(lon - ORIGIN.lon) * KX, -(lat - ORIGIN.lat) * KZ];
export const chunkKey = (cx, cz) => `${cx}_${cz}`;

// Hitbox: una fila di cerchi lungo il veicolo (larghezza = diametro), così la sagoma corrisponde al mezzo.
export function hitCircles(length, width) {
  const r = width / 2;
  if (length <= width * 1.05) return { r, offs: [0] };
  const n = Math.ceil(length / width) + 1;
  const span = length / 2 - r, offs = [];
  for (let i = 0; i < n; i++) offs.push(-span + (2 * span * i) / (n - 1));
  return { r, offs };
}

// Profili dei mezzi. Velocità in m/s (arcade, un po' più alte del reale).
export const VEHICLES = {
  car: {
    name: 'Auto', icon: '🚗', length: 4.4, width: 1.85, mass: 1400, hp: 100,
    maxSpeed: 34, accel: 13, brake: 26, reverse: 9, turn: 2.3, grip: 7.5, drift: 1.6, offroad: 0.45, path: 0.62, damageTaken: 1,
    camDist: 9, camHeight: 3.6, route: 'car',
  },
  moto: {
    name: 'Moto', icon: '🏍️', length: 2.1, width: 0.75, mass: 260, hp: 45,
    maxSpeed: 37, accel: 16, brake: 28, reverse: 5, turn: 3.0, grip: 9, drift: 2.5, offroad: 0.6, path: 0.8, damageTaken: 1.35, rails: 0.6,
    camDist: 7, camHeight: 2.8, route: 'car',
  },
  onewheel: {
    name: 'Onewheel', icon: '🛹', length: 1.05, width: 0.5, mass: 95, hp: 28,
    maxSpeed: 15.7, accel: 9, brake: 14, reverse: 3, turn: 3.8, grip: 10, drift: 4, offroad: 0.8, path: 1, damageTaken: 1, rails: 0.5,
    camDist: 5.8, camHeight: 2.6, route: 'foot',
  },
  foot: {
    name: 'A piedi', icon: '🏃', length: 0.6, width: 0.6, mass: 80, hp: Infinity,
    maxSpeed: 10, sprint: 13.5, accel: 30, brake: 40, reverse: 6, turn: 5.5, grip: 30, drift: 30, offroad: 1, path: 1, damageTaken: 0,
    camDist: 5.5, camHeight: 2.6, route: 'foot',
  },
};
for (const v of Object.values(VEHICLES)) { const h = hitCircles(v.length, v.width); v.hitR = h.r; v.hitOffs = h.offs; v.radius = v.length / 2; }

// Ordine della catena: quando un mezzo si distrugge si passa al successivo.
export const CHAIN = ['car', 'moto', 'onewheel', 'foot'];

// Fondo stradale: aderenza, sterzo e velocità massima
export const SURFACES = {
  0: { name: 'Asfalto', grip: 1, turn: 1, speed: 1 },
  1: { name: 'Lastre', grip: 0.92, turn: 0.95, speed: 0.97 },
  2: { name: 'Pavé', grip: 0.72, turn: 0.85, speed: 0.88, shake: 1 },
  3: { name: 'Sterrato', grip: 0.6, turn: 0.82, speed: 0.8, shake: 0.6 },
  4: { name: 'Erba', grip: 0.55, turn: 0.8, speed: 0.75 },
  5: { name: 'Legno', grip: 0.8, turn: 0.9, speed: 0.95 },
  off: { name: 'Fuori strada', grip: 0.62, turn: 0.85, speed: 1 },
  water: { name: 'Acqua!', grip: 0.3, turn: 0.5, speed: 1 },
};

export const WEAPON = { fireRate: 5, speed: 120, range: 80, damage: 9, hitsToWreck: { car: 8, moto: 4, onewheel: 3 }, stun: 1.4, aimCone: 0.42 };

export const RACER_COLORS = [0xe63946, 0x1d8cf8, 0xf4a300, 0x2bb673, 0x9b5de5, 0xff6fb5];
export const RACER_NAMES = ['Tu', 'Ghisa', 'Brera', 'Lambrate', 'Isola', 'Barona'];

// Gare: partenza e arrivo reali (lat, lon), nell'ordine in cui si sbloccano.
export const RACES = [
  { id: 'arco-duomo', name: 'Arco della Pace → Duomo', desc: 'Sprint corto: Sempione, Castello, Cordusio', start: [45.47560, 9.17250], end: [45.46420, 9.19000] },
  { id: 'duomo-cittastudi', name: 'Duomo → Città Studi', desc: 'Da Piazza del Duomo a Piazza Leonardo da Vinci', start: [45.46390, 9.18950], end: [45.47790, 9.22700] },
  { id: 'centrale-darsena', name: 'Centrale → Darsena', desc: 'Dalla Stazione Centrale ai Navigli attraverso il centro', start: [45.48445, 9.20395], end: [45.45330, 9.17880] },
  { id: 'gaeaulenti-portaromana', name: 'Gae Aulenti → Porta Romana', desc: 'Dai grattacieli di Porta Nuova alla Porta Romana', start: [45.48370, 9.19000], end: [45.45160, 9.20300] },
  { id: 'sansiro-castello', name: 'San Siro → Castello', desc: 'Dallo stadio al Castello Sforzesco', start: [45.47700, 9.12560], end: [45.46980, 9.17900] },
  { id: 'castello-citylife', name: 'Castello → CityLife', desc: 'Dalla Torre del Filarete alle tre torri, passando per Sempione e Fiera', start: [45.46985, 9.18115], end: [45.47790, 9.15630] },
  { id: 'bosco-darsena', name: 'Bosco Verticale → Darsena', desc: 'Da Porta Nuova ai Navigli attraversando tutto il centro', start: [45.48540, 9.18930], end: [45.45330, 9.17750] },
  { id: 'centrale-sansiro', name: 'Centrale → San Siro', desc: 'La traversata più lunga: dalla stazione allo stadio', start: [45.48440, 9.20380], end: [45.47870, 9.12620] },
];

export const VIEW = { loadRadius: 2, keepRadius: 3, fog: [260, 900] };
export const TRAFFIC = { count: 60, spawnMin: 70, spawnMax: 380, despawn: 460, parked: 16, riders: 14, trams: 6, peds: 30, pads: 20 };
export const SIGNAL_CYCLE = { green: 13, yellow: 3, allRed: 1.5 };
