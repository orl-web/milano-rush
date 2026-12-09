// Auto famose dei paesi europei che le producono: 5 popolari + 5 di lusso per Italia, Germania, Francia, Regno Unito,
// Svezia, Spagna e Rep. Ceca, più alcune auto moderne molto vendute (anche rumene e giapponesi) per gli altri paesi UE.
// Ispirate a modelli reali, con proporzioni dalle misure vere; nomi generici (niente marchi).
// Ogni modello è una "scheda": sagoma laterale estrusa (b = carrozzeria, g = vetri), ruote, fari, fanali, calandra
// e dettagli tipici (x). Le forme strane (Maggiolino, 2CV, bus a due piani, auto d'epoca…) hanno un costruttore a parte.
// Il davanti è verso -Z. Punti dei profili: [z, y] in metri.
import * as THREE from 'three';
import { mat, add, B, blob, side, roundLight, wheel, whitewall, finish, DARK, GLASS, CHROME, LIGHT, WHITE, TAN } from './classics.js';
import { makePerson } from './assets.js';

const AMBER = mat(0xffb020, { emissive: 0x6a4000 }), COPPER = mat(0xb87333), RED = mat(0xc0392b), BLUE = mat(0x1d4ea8), BLACK = mat(0x111214);
const PLASTIC = mat(0x2a2b2e);
const tailMat = () => mat(0xff3030, { emissive: 0x801010 });

// ---- statistiche di base per tipo di auto (poi ogni scheda può cambiarle) ----
const KIND = {
  city: { maxSpeed: 27, accel: 12, turn: 2.9, hp: 75, mass: 800 },
  hatch: { maxSpeed: 31, accel: 13.5, turn: 2.6, hp: 85, mass: 1050 },
  hot: { maxSpeed: 35, accel: 15.5, turn: 2.7, hp: 85, mass: 1100, grip: 8.2 },
  sedan: { maxSpeed: 32, accel: 12.5, turn: 2.3, hp: 105, mass: 1400 },
  wagon: { maxSpeed: 32, accel: 12.5, turn: 2.25, hp: 115, mass: 1450 },
  suv: { maxSpeed: 31, accel: 12, turn: 2.1, hp: 150, mass: 1900, damageTaken: 0.8, offroad: 0.8, path: 0.8, rough: 0.5 },
  offroad: { maxSpeed: 29, accel: 11.5, turn: 2.0, hp: 175, mass: 2200, damageTaken: 0.7, offroad: 0.92, path: 0.88, rough: 0.3 },
  gt: { maxSpeed: 38, accel: 15, turn: 2.4, hp: 95, mass: 1450, grip: 8 },
  super: { maxSpeed: 42, accel: 18, turn: 2.5, hp: 80, mass: 1400, grip: 8.8, damageTaken: 1.15 },
  hyper: { maxSpeed: 46, accel: 21, turn: 2.45, hp: 80, mass: 1500, grip: 9.2, damageTaken: 1.2 },
  lux: { maxSpeed: 36, accel: 14, turn: 2.15, hp: 135, mass: 2300, damageTaken: 0.8 },
  vintage: { maxSpeed: 27, accel: 9.5, turn: 2.0, hp: 115, mass: 1600, grip: 6.5, drift: 1.3 },
  roadster: { maxSpeed: 35, accel: 14.5, turn: 2.8, hp: 70, mass: 1000 },
  three: { maxSpeed: 23, accel: 10, turn: 3.1, hp: 60, mass: 500, grip: 6.2 },
  van: { maxSpeed: 25, accel: 9.5, turn: 1.9, hp: 185, mass: 1800, damageTaken: 0.7 },
  bus: { maxSpeed: 20, accel: 6.5, turn: 1.4, hp: 420, mass: 9000, damageTaken: 0.4, camDist: 15, camHeight: 6.5 },
};

// ---- schede: n nome, d descrizione, c paese, t 'pop' | 'lux', k tipo, p [prezzo, livello], L W, col colore fisso (facoltativo)
//      wh [raggio, z ruota davanti, z ruota dietro, larghezza gomma, rientro], lf/lr fari/fanali, gr calandra, bp paraurti, x dettagli
export const WORLD_CARS = {
  // ===== ITALIA =====
  scatoletta: { n: 'Scatoletta 4x4', d: 'La piccola squadrata degli anni ’80 con la trazione integrale: va ovunque', c: 'it', t: 'pop', k: 'city', p: [500, 1], L: 3.4, W: 1.5, s: { offroad: 0.9, path: 0.85, rough: 0.4 },
    b: [[-1.7, 0.36], [-1.7, 0.86], [-1.05, 0.9], [1.7, 0.9], [1.7, 0.36]], g: [[-1.0, 0.9], [-0.78, 1.42], [1.6, 1.42], [1.66, 0.9]],
    wh: [0.3, -1.12, 1.1], lf: ['rect', 0.74, 0.52, 0.2], lr: ['rect', 0.74, 0.6], gr: ['panda', 0.74, 1.1, 0.16], bp: 'black', x: ['band', 'rack'] },
  uno80: { n: 'Utilitaria anni ’80', d: 'La piccola best seller con il portellone dritto: semplice e scattante', c: 'it', t: 'pop', k: 'hatch', p: [400, 1], L: 3.65, W: 1.55,
    b: [[-1.82, 0.3], [-1.82, 0.75], [-1.0, 0.85], [1.75, 0.92], [1.82, 0.85], [1.82, 0.3]], g: [[-0.95, 0.85], [-0.45, 1.38], [1.55, 1.4], [1.8, 0.92]],
    wh: [0.28, -1.15, 1.15], lf: ['rect', 0.66, 0.55, 0.22], lr: ['rect', 0.72, 0.62], gr: ['slots', 0.66, 0.75, 0.16], bp: 'black' },
  integrale: { n: 'Integrale da rally', d: 'Campionessa di rally: parafanghi bombati, quattro fari e trazione integrale', c: 'it', t: 'pop', k: 'hot', p: [1600, 3], L: 3.9, W: 1.77, s: { offroad: 0.8, path: 0.8, rough: 0.4 },
    b: [[-1.95, 0.3], [-1.95, 0.78], [-1.0, 0.86], [1.85, 0.92], [1.95, 0.86], [1.95, 0.3]], g: [[-0.95, 0.86], [-0.4, 1.34], [1.6, 1.36], [1.9, 0.92]],
    wh: [0.31, -1.25, 1.25], lf: ['quad', 0.66, 0.6, 0.08], lr: ['rect', 0.74, 0.65], gr: ['slots', 0.66, 0.5, 0.14], bp: 'black', x: ['flares', 'roofSpoiler', 'rallyStripes'] },
  // (Cinquino e Motocarro sono già in classics.js)
  rossaBranchie: { n: 'Rossa con le branchie', d: 'La GT anni ’80 con le feritoie sulle fiancate: larga, bassa, cattiva', c: 'it', t: 'lux', k: 'super', p: [3400, 5], L: 4.48, W: 1.98,
    b: [[-2.24, 0.28], [-2.24, 0.55], [-0.6, 0.72], [0.4, 0.75], [2.24, 0.88], [2.24, 0.28]], g: [[-0.7, 0.72], [0.0, 1.12], [0.8, 1.12], [1.5, 0.82]],
    wh: [0.33, -1.35, 1.35, 0.3], lf: ['pop', 0.66, 0.6], lr: ['none'], gr: ['wide', 0.42, 1.2, 0.1], x: ['strakes', 'rearGrille'] },
  bestiaAlettone: { n: 'Bestia con l’alettone', d: 'La supercar più cruda degli anni ’80: plastica, turbo e un alettone enorme', c: 'it', t: 'lux', k: 'super', p: [4200, 6], L: 4.36, W: 1.97, s: { maxSpeed: 44, accel: 19 },
    b: [[-2.18, 0.28], [-2.18, 0.5], [-0.8, 0.72], [0.3, 0.76], [2.18, 0.85], [2.18, 0.28]], g: [[-0.75, 0.72], [0.0, 1.12], [0.6, 1.12], [1.9, 0.86]],
    wh: [0.33, -1.35, 1.35, 0.3], lf: ['slim', 0.6, 0.62], lr: ['quadRound', 0.66, 0.55], gr: ['wide', 0.4, 1.0, 0.08], x: ['bigWing', 'nacaHood'] },
  spider60: { n: 'Spider anni ’60', d: 'La due posti scoperta con la coda a barchetta: guida da cinema', c: 'it', t: 'lux', k: 'roadster', p: [2500, 4], L: 4.25, W: 1.63,
    b: [[-2.1, 0.3], [-2.1, 0.62], [-1.2, 0.75], [0.8, 0.78], [1.7, 0.72], [2.1, 0.58], [2.1, 0.3]],
    wh: [0.3, -1.2, 1.15], lf: ['round', 0.64, 0.55, 0.1], lr: ['rect', 0.6, 0.6], gr: ['shield', 0.55, 0.3, 0.3], bp: 'chrome', x: ['open'] },
  ammiragliaIt: { n: 'Ammiraglia italiana', d: 'La berlina sportiva di lusso col tridente sulla calandra: quattro porte e un V8', c: 'it', t: 'lux', k: 'lux', p: [3000, 5], L: 5.05, W: 1.9, s: { maxSpeed: 39, accel: 15 },
    b: [[-2.52, 0.3], [-2.52, 0.72], [-1.3, 0.82], [1.4, 0.84], [2.52, 0.8], [2.52, 0.3]], g: [[-1.0, 0.82], [-0.35, 1.38], [0.95, 1.38], [1.5, 0.84]],
    wh: [0.35, -1.6, 1.5], lf: ['slim', 0.68, 0.66], lr: ['slim', 0.72, 0.7], gr: ['oval', 0.6, 0.7, 0.3], x: ['chromeLine'] },

  // ===== GERMANIA =====
  maggiolino: { n: 'Maggiolino', d: 'L’auto più prodotta di sempre: tonda, simpatica, col motore dietro', c: 'de', t: 'pop', k: 'city', p: [450, 1], L: 4.08, W: 1.54, custom: 'beetle' },
  compattaDe: { n: 'Compatta tedesca GTI', d: 'La compatta sportiva più famosa: quattro fari tondi e il filetto rosso', c: 'de', t: 'pop', k: 'hot', p: [1100, 2], L: 4.0, W: 1.68,
    b: [[-2.0, 0.3], [-2.0, 0.78], [-1.15, 0.86], [1.85, 0.9], [2.0, 0.84], [2.0, 0.3]], g: [[-1.1, 0.86], [-0.5, 1.38], [1.45, 1.4], [1.95, 0.9]],
    wh: [0.3, -1.22, 1.22], lf: ['quad', 0.7, 0.58, 0.085], lr: ['rect', 0.75, 0.62], gr: ['slots', 0.7, 1.25, 0.18], bp: 'black', x: ['redLine'] },
  trabi: { n: 'Trabi', d: 'L’utilitaria della Germania dell’Est: carrozzeria di plastica e motore a due tempi', c: 'de', t: 'pop', k: 'city', p: [300, 1], L: 3.56, W: 1.51, roof: 0xf4f1e8,
    b: [[-1.78, 0.3], [-1.78, 0.72], [-0.9, 0.82], [1.55, 0.85], [1.78, 0.8], [1.78, 0.3]], g: [[-0.85, 0.82], [-0.45, 1.38], [1.0, 1.38], [1.5, 0.85]],
    wh: [0.26, -1.05, 1.05], lf: ['round', 0.66, 0.55, 0.09], lr: ['round', 0.68, 0.6, 0.06], gr: ['slots', 0.62, 0.9, 0.12], bp: 'chrome' },
  berlinaDiesel: { n: 'Berlina diesel anni ’80', d: 'Il taxi di mezza Europa: indistruttibile, con la stella sulla calandra', c: 'de', t: 'pop', k: 'sedan', p: [800, 2], L: 4.72, W: 1.79, s: { hp: 135, damageTaken: 0.8 },
    b: [[-2.36, 0.3], [-2.36, 0.75], [-1.25, 0.86], [1.35, 0.88], [2.36, 0.84], [2.36, 0.3]], g: [[-0.95, 0.86], [-0.4, 1.4], [0.85, 1.4], [1.4, 0.88]],
    wh: [0.32, -1.42, 1.42], lf: ['stacked', 0.68, 0.62], lr: ['rect', 0.72, 0.65], gr: ['upright', 0.7, 0.5, 0.32], bp: 'chrome' },
  // (il Pulmino è già in classics.js)
  coupeGoccia: { n: 'Coupé col motore dietro', d: 'La sportiva tedesca dai fari a ranocchio e la coda spiovente: precisa come un orologio', c: 'de', t: 'lux', k: 'gt', p: [3000, 4], L: 4.29, W: 1.65,
    b: [[-2.15, 0.3], [-2.15, 0.55], [-0.8, 0.78], [1.6, 0.82], [2.15, 0.6], [2.15, 0.3]], g: [[-0.85, 0.78], [-0.35, 1.25], [0.45, 1.28], [1.75, 0.84]],
    wh: [0.31, -1.2, 1.15], lf: ['frog', 0.72, 0.55], lr: ['band', 0.68], gr: ['none'], x: ['duckTail'] },
  fuoristradaBlocchi: { n: 'Fuoristrada a blocchi', d: 'Il fuoristrada di lusso squadrato: militare nell’anima, elegante fuori', c: 'de', t: 'lux', k: 'offroad', p: [3200, 5],
    L: 4.66, W: 1.86, b: [[-2.33, 0.42], [-2.33, 1.08], [-1.2, 1.12], [2.33, 1.12], [2.33, 0.42]], g: [[-1.15, 1.12], [-1.05, 1.8], [2.25, 1.8], [2.3, 1.12]],
    wh: [0.4, -1.4, 1.4, 0.3], lf: ['round', 0.92, 0.66, 0.12], lr: ['vert', 0.85, 0.82], gr: ['bars', 0.92, 0.75, 0.28], bp: 'black', x: ['fenderPods', 'spare', 'sideStep', 'flares'] },
  ammiragliaDe: { n: 'Ammiraglia tedesca', d: 'La berlina dei capi di stato: enorme, silenziosa, blindata', c: 'de', t: 'lux', k: 'lux', p: [3300, 5], L: 5.1, W: 1.89,
    b: [[-2.55, 0.3], [-2.55, 0.76], [-1.35, 0.88], [1.45, 0.9], [2.55, 0.86], [2.55, 0.3]], g: [[-1.05, 0.88], [-0.45, 1.46], [1.0, 1.46], [1.55, 0.9]],
    wh: [0.35, -1.55, 1.55], lf: ['rect', 0.72, 0.64, 0.24], lr: ['rect', 0.75, 0.66], gr: ['upright', 0.72, 0.55, 0.3], bp: 'body', x: ['chromeLine'] },
  sportivaBavarese: { n: 'Sportiva bavarese', d: 'La berlina da corsa anni ’80: doppio rene, parafanghi larghi e alettone', c: 'de', t: 'lux', k: 'hot', p: [2600, 4], L: 4.36, W: 1.68, s: { maxSpeed: 39, accel: 16.5 },
    b: [[-2.18, 0.3], [-2.18, 0.75], [-1.2, 0.84], [1.3, 0.86], [2.18, 0.86], [2.18, 0.3]], g: [[-1.0, 0.84], [-0.45, 1.32], [0.75, 1.32], [1.3, 0.86]],
    wh: [0.31, -1.3, 1.3], lf: ['quad', 0.7, 0.6, 0.085], lr: ['rect', 0.76, 0.62], gr: ['kidney', 0.7, 0.3, 0.2], bp: 'black', x: ['flares', 'trunkSpoiler'] },
  aliGabbiano: { n: 'Ali di gabbiano', d: 'La coupé anni ’50 con le porte che si aprono verso il cielo', c: 'de', t: 'lux', k: 'gt', p: [4000, 6], L: 4.5, W: 1.79, s: { maxSpeed: 39 },
    b: [[-2.25, 0.3], [-2.25, 0.6], [-1.0, 0.78], [1.0, 0.78], [2.25, 0.6], [2.25, 0.3]], g: [[-0.45, 0.78], [-0.05, 1.28], [0.75, 1.28], [1.4, 0.8]],
    wh: [0.33, -1.3, 1.3], lf: ['round', 0.66, 0.62, 0.11], lr: ['rect', 0.65, 0.62], gr: ['starBar', 0.5, 1.0, 0.24], bp: 'chrome', x: ['eyebrows', 'gullDoors'] },

  // ===== FRANCIA =====
  dueCavalli: { n: 'Due Cavalli', d: 'L’ombrello su quattro ruote: tetto di tela, sospensioni morbidissime', c: 'fr', t: 'pop', k: 'city', p: [350, 1], L: 3.83, W: 1.48, s: { grip: 6.5, rough: 0.3, path: 0.85 }, custom: 'twocv' },
  furgoneOndulato: { n: 'Furgone ondulato', d: 'Il furgoncino di lamiera ondulata dei mercati francesi', c: 'fr', t: 'pop', k: 'van', p: [700, 2], L: 4.26, W: 1.99, custom: 'hvan' },
  quattrina: { n: 'Quattrina', d: 'La familiare tuttofare col cambio sul cruscotto: semplice e indistruttibile', c: 'fr', t: 'pop', k: 'city', p: [400, 1], L: 3.66, W: 1.48, s: { rough: 0.5, offroad: 0.7 },
    b: [[-1.83, 0.3], [-1.83, 0.8], [-1.0, 0.86], [1.83, 0.9], [1.83, 0.3]], g: [[-0.95, 0.86], [-0.7, 1.45], [1.75, 1.45], [1.8, 0.9]],
    wh: [0.29, -1.2, 1.2], lf: ['wideRound', 0.68, 0.5, 0.1], lr: ['vert', 0.75, 0.68], gr: ['none'], bp: 'chrome', x: ['rack'] },
  leoncina: { n: 'Leoncina GTI', d: 'La piccola francese che ha vinto tutto: leggera, nervosa, divertentissima', c: 'fr', t: 'pop', k: 'hot', p: [1000, 2], L: 3.7, W: 1.57,
    b: [[-1.85, 0.3], [-1.85, 0.72], [-1.0, 0.83], [1.7, 0.88], [1.85, 0.8], [1.85, 0.3]], g: [[-0.95, 0.83], [-0.4, 1.32], [1.25, 1.34], [1.75, 0.88]],
    wh: [0.29, -1.18, 1.15], lf: ['rect', 0.64, 0.56, 0.22], lr: ['rect', 0.7, 0.6], gr: ['slots', 0.62, 0.6, 0.12], bp: 'black', x: ['redLine'] },
  squalo: { n: 'Squalo', d: 'La berlina-astronave degli anni ’50: muso a squalo e sospensioni che si alzano', c: 'fr', t: 'lux', k: 'lux', p: [2800, 4], L: 4.8, W: 1.79, roof: 0xf4f1e8, s: { rough: 0.3, maxSpeed: 33 },
    b: [[-2.4, 0.32], [-2.4, 0.5], [-1.5, 0.72], [-0.95, 0.8], [1.4, 0.82], [2.4, 0.7], [2.4, 0.32]], g: [[-1.0, 0.8], [-0.45, 1.38], [1.0, 1.4], [1.7, 0.82]],
    wh: [0.31, -1.5, 1.35], lf: ['round', 0.58, 0.62, 0.1], lr: ['none'], gr: ['none'], bp: 'chrome', x: ['skirts', 'tubeTails'] },
  hypercarC: { n: 'Hypercar a C', d: 'Sedici cilindri e la grande C cromata sul fianco: oltre 400 all’ora', c: 'fr', t: 'lux', k: 'hyper', p: [6000, 8], L: 4.54, W: 2.04, roof: 0x14161a, s: { maxSpeed: 48 },
    b: [[-2.27, 0.28], [-2.27, 0.55], [-0.8, 0.78], [1.4, 0.85], [2.27, 0.85], [2.27, 0.28]], g: [[-0.85, 0.78], [-0.05, 1.2], [0.7, 1.2], [1.6, 0.85]],
    wh: [0.35, -1.4, 1.4, 0.32], lf: ['quadSlim', 0.62, 0.7], lr: ['band', 0.72], gr: ['horseshoe', 0.55, 0.36, 0.3], x: ['cLine', 'sideIntakes'] },
  berlinettaAlpina: { n: 'Berlinetta alpina', d: 'La piccola coupé da rally dei tornanti: leggerissima, quattro fari tondi', c: 'fr', t: 'lux', k: 'roadster', p: [2400, 4], L: 3.85, W: 1.55, s: { maxSpeed: 38, rough: 0.6 },
    b: [[-1.92, 0.28], [-1.92, 0.55], [-0.8, 0.72], [1.0, 0.75], [1.92, 0.62], [1.92, 0.28]], g: [[-0.75, 0.72], [-0.25, 1.1], [0.5, 1.1], [1.3, 0.73]],
    wh: [0.29, -1.15, 1.15], lf: ['quad', 0.55, 0.5, 0.09], lr: ['round', 0.6, 0.6, 0.06], gr: ['none'], bp: 'chrome' },
  atlantica: { n: 'Atlantica anni ’30', d: 'La coupé d’epoca più preziosa del mondo: forma a goccia e cresta rivettata', c: 'fr', t: 'lux', k: 'vintage', p: [5000, 7], L: 4.7, W: 1.75, custom: 'atlantic' },
  granTurismoGoccia: { n: 'Gran turismo a goccia', d: 'La GT francese col muso di vetro e sei fari: futuristica nel 1970', c: 'fr', t: 'lux', k: 'gt', p: [2700, 4], L: 4.89, W: 1.84, s: { rough: 0.4 },
    b: [[-2.45, 0.3], [-2.45, 0.6], [-1.3, 0.78], [1.0, 0.82], [2.45, 0.75], [2.45, 0.3]], g: [[-1.0, 0.78], [-0.4, 1.3], [0.6, 1.3], [2.2, 0.8]],
    wh: [0.31, -1.5, 1.4], lf: ['glassNose', 0.55], lr: ['rect', 0.7, 0.66], gr: ['none'], x: ['skirts'] },

  // ===== REGNO UNITO =====
  taxiLondra: { n: 'Taxi londinese', d: 'Il black cab: alto per entrarci col cappello, gira su una moneta', c: 'uk', t: 'pop', k: 'sedan', p: [900, 2], L: 4.58, W: 1.74, col: 0x141416, s: { turn: 2.9, hp: 140, damageTaken: 0.85 },
    b: [[-2.29, 0.32], [-2.29, 0.85], [-1.3, 0.95], [2.29, 0.95], [2.29, 0.32]], g: [[-1.25, 0.95], [-1.05, 1.7], [2.1, 1.7], [2.25, 0.95]],
    wh: [0.31, -1.4, 1.35], lf: ['round', 0.8, 0.62, 0.11], lr: ['rect', 0.8, 0.72], gr: ['upright', 0.8, 0.55, 0.34], bp: 'chrome', x: ['taxiSign', 'fenders'] },
  dueipiani: { n: 'Autobus a due piani', d: 'Il bus rosso di Londra: lentissimo, enorme, sposta tutto', c: 'uk', t: 'pop', k: 'bus', p: [1500, 3], L: 8.4, W: 2.44, col: 0xc8102e, custom: 'routemaster' },
  treRuote: { n: 'Tre ruote inglese', d: 'La piccola a tre ruote famosa per ribaltarsi: tienila dritta in curva!', c: 'uk', t: 'pop', k: 'three', p: [250, 1], L: 3.33, W: 1.42,
    b: [[-1.66, 0.3], [-1.66, 0.7], [-0.9, 0.82], [1.6, 0.9], [1.66, 0.82], [1.66, 0.3]], g: [[-0.85, 0.82], [-0.4, 1.3], [1.3, 1.32], [1.62, 0.9]],
    wh: [0.26, -1.15, 1.0, 0.18, 0.1, 'front'], lf: ['rect', 0.64, 0.5, 0.2], lr: ['rect', 0.7, 0.58], gr: ['slots', 0.62, 0.55, 0.1], bp: 'black' },
  // (Utilitaria inglese e Fuoristrada classico sono già in classics.js)
  ammiragliaTempio: { n: 'Ammiraglia col tempietto', d: 'La limousine più famosa: calandra a tempio greco e la statuetta sul cofano', c: 'uk', t: 'lux', k: 'lux', p: [4500, 6], L: 5.76, W: 2.02, s: { hp: 170, mass: 2600 },
    b: [[-2.88, 0.32], [-2.88, 0.95], [-1.4, 1.0], [1.6, 1.02], [2.88, 0.95], [2.88, 0.32]], g: [[-1.1, 1.0], [-0.55, 1.6], [1.2, 1.6], [1.8, 1.02]],
    wh: [0.38, -1.85, 1.75], lf: ['rect', 0.85, 0.7, 0.22], lr: ['vert', 0.85, 0.85], gr: ['pantheon', 0.78, 0.52, 0.46], bp: 'body', x: ['twoTone', 'mascot', 'chromeLine'] },
  gtAgente: { n: 'GT dell’agente segreto', d: 'La gran turismo inglese anni ’60 più famosa del cinema', c: 'uk', t: 'lux', k: 'gt', p: [3500, 5], L: 4.57, W: 1.68, col: 0xb8bcc2,
    b: [[-2.28, 0.3], [-2.28, 0.62], [-1.1, 0.78], [1.0, 0.8], [2.28, 0.72], [2.28, 0.3]], g: [[-0.9, 0.78], [-0.35, 1.3], [0.55, 1.3], [1.4, 0.8]],
    wh: [0.32, -1.35, 1.35], lf: ['round', 0.66, 0.6, 0.1], lr: ['round', 0.68, 0.6, 0.06], gr: ['aston', 0.55, 0.46, 0.26], bp: 'chrome', x: ['wireWheels'] },
  felina: { n: 'Felina', d: 'Il cofano più lungo del mondo: la sportiva inglese più bella di sempre', c: 'uk', t: 'lux', k: 'gt', p: [3200, 5], L: 4.45, W: 1.66, s: { maxSpeed: 40 },
    b: [[-2.22, 0.3], [-2.22, 0.55], [-1.6, 0.72], [-0.2, 0.78], [1.0, 0.78], [2.22, 0.62], [2.22, 0.3]], g: [[-0.2, 0.78], [0.2, 1.2], [0.7, 1.2], [1.7, 0.74]],
    wh: [0.31, -1.4, 1.25], lf: ['round', 0.62, 0.5, 0.1], lr: ['round', 0.62, 0.58, 0.06], gr: ['mouth', 0.48, 0.4, 0.16], bp: 'chrome', x: ['bonnetBulge', 'wireWheels'] },
  fuoristradaLusso: { n: 'Fuoristrada di lusso', d: 'Il primo SUV di lusso: vetri grandi, montanti sottili e fango sulle ruote', c: 'uk', t: 'lux', k: 'offroad', p: [2900, 4], L: 4.47, W: 1.78, s: { maxSpeed: 32 },
    b: [[-2.23, 0.42], [-2.23, 1.05], [-1.1, 1.1], [2.23, 1.1], [2.23, 0.42]], g: [[-1.05, 1.1], [-0.85, 1.72], [2.15, 1.72], [2.2, 1.1]],
    wh: [0.38, -1.3, 1.3, 0.28], lf: ['round', 0.88, 0.62, 0.12], lr: ['rect', 0.82, 0.78], gr: ['bars', 0.88, 0.7, 0.22], bp: 'black', x: ['roofRails'] },
  supercarTre: { n: 'Supercar a tre posti', d: 'Guidatore al centro e presa d’aria sul tetto: la più veloce degli anni ’90', c: 'uk', t: 'lux', k: 'hyper', p: [5500, 7], L: 4.29, W: 1.82,
    b: [[-2.15, 0.28], [-2.15, 0.5], [-0.6, 0.72], [1.4, 0.8], [2.15, 0.78], [2.15, 0.28]], g: [[-0.7, 0.72], [0.0, 1.12], [0.7, 1.12], [1.6, 0.82]],
    wh: [0.33, -1.3, 1.35, 0.3], lf: ['slim', 0.58, 0.6], lr: ['quadRound', 0.62, 0.55], gr: ['wide', 0.38, 0.9, 0.1], x: ['roofScoop'] },

  // ===== SVEZIA =====
  mattone: { n: 'Familiare a mattone', d: 'La station wagon svedese squadrata: sicura, eterna, carica di tutto', c: 'se', t: 'pop', k: 'wagon', p: [700, 1], L: 4.79, W: 1.71, s: { hp: 140, damageTaken: 0.8 },
    b: [[-2.4, 0.3], [-2.4, 0.8], [-1.3, 0.88], [2.4, 0.9], [2.4, 0.3]], g: [[-1.0, 0.88], [-0.5, 1.42], [2.3, 1.42], [2.35, 0.9]],
    wh: [0.31, -1.4, 1.35], lf: ['rect', 0.7, 0.6, 0.24], lr: ['vert', 0.78, 0.78], gr: ['volvo', 0.7, 0.7, 0.24], bp: 'black', x: ['rack'] },
  musoAereo: { n: 'Svedese col muso d’aereo', d: 'Fatta da chi costruiva aerei: parabrezza curvo e chiave tra i sedili', c: 'se', t: 'pop', k: 'hatch', p: [800, 2], L: 4.74, W: 1.69,
    b: [[-2.37, 0.3], [-2.37, 0.75], [-1.3, 0.85], [1.6, 0.9], [2.37, 0.82], [2.37, 0.3]], g: [[-1.05, 0.85], [-0.6, 1.36], [0.9, 1.38], [2.0, 0.9]],
    wh: [0.31, -1.45, 1.3], lf: ['rect', 0.66, 0.58, 0.2], lr: ['rect', 0.75, 0.66], gr: ['slots', 0.66, 0.6, 0.14], bp: 'black' },
  amazzone: { n: 'Amazzone', d: 'La berlina svedese anni ’60 tonda e bicolore: la prima con le cinture di sicurezza', c: 'se', t: 'pop', k: 'sedan', p: [600, 1], L: 4.45, W: 1.62, roof: 0xf4f1e8,
    b: [[-2.22, 0.3], [-2.22, 0.75], [-1.2, 0.85], [1.3, 0.86], [2.22, 0.8], [2.22, 0.3]], g: [[-0.95, 0.85], [-0.45, 1.42], [0.85, 1.42], [1.35, 0.86]],
    wh: [0.31, -1.3, 1.3], lf: ['round', 0.68, 0.58, 0.1], lr: ['vert', 0.75, 0.72], gr: ['wide', 0.66, 0.8, 0.2], bp: 'chrome' },
  coupeSanto: { n: 'Coupé svedese anni ’60', d: 'La coupé del telefilm del santo: pinnette posteriori e cromature', c: 'se', t: 'pop', k: 'gt', p: [1300, 3], L: 4.35, W: 1.7, s: { maxSpeed: 35 },
    b: [[-2.17, 0.3], [-2.17, 0.65], [-1.1, 0.78], [1.3, 0.8], [2.17, 0.82], [2.17, 0.3]], g: [[-0.85, 0.78], [-0.35, 1.25], [0.7, 1.25], [1.35, 0.8]],
    wh: [0.31, -1.3, 1.25], lf: ['round', 0.66, 0.6, 0.1], lr: ['round', 0.72, 0.65, 0.06], gr: ['wide', 0.6, 0.9, 0.18], bp: 'chrome', x: ['smallFins', 'chromeLine'] },
  gocciaSvedese: { n: 'Goccia svedese', d: 'La piccola tonda da rally anni ’60: vinceva sulla neve', c: 'se', t: 'pop', k: 'city', p: [500, 1], L: 4.0, W: 1.57, s: { grip: 8.2, rough: 0.5 },
    b: [[-2.0, 0.3], [-2.0, 0.7], [-1.2, 0.82], [1.7, 0.86], [2.0, 0.7], [2.0, 0.3]], g: [[-1.05, 0.82], [-0.55, 1.36], [0.5, 1.42], [1.6, 0.88]],
    wh: [0.29, -1.25, 1.2], lf: ['round', 0.64, 0.55, 0.1], lr: ['round', 0.66, 0.55, 0.06], gr: ['wide', 0.62, 0.7, 0.16], bp: 'chrome' },
  hypercarSv: { n: 'Hypercar svedese', d: 'Porte che ruotano in avanti, alettone e quasi 450 all’ora', c: 'se', t: 'lux', k: 'hyper', p: [5800, 8], L: 4.29, W: 2.05,
    b: [[-2.15, 0.28], [-2.15, 0.52], [-0.7, 0.72], [1.3, 0.82], [2.15, 0.85], [2.15, 0.28]], g: [[-0.75, 0.72], [0.0, 1.12], [0.75, 1.12], [1.4, 0.85]],
    wh: [0.34, -1.3, 1.3, 0.32], lf: ['slim', 0.6, 0.7], lr: ['round', 0.7, 0.75, 0.08], gr: ['wide', 0.38, 1.2, 0.12], x: ['bigWing', 'sideIntakes'] },
  suvSvedese: { n: 'SUV svedese di lusso', d: 'Il grande SUV coi fari a martello di Thor: sette posti e silenzio', c: 'se', t: 'lux', k: 'suv', p: [2600, 4], L: 4.95, W: 1.96,
    b: [[-2.47, 0.4], [-2.47, 0.95], [-1.4, 1.08], [2.3, 1.12], [2.47, 1.0], [2.47, 0.4]], g: [[-1.3, 1.08], [-0.7, 1.72], [2.1, 1.72], [2.35, 1.12]],
    wh: [0.38, -1.5, 1.5, 0.28], lf: ['thor', 0.85, 0.7], lr: ['vertTall', 1.15, 0.9], gr: ['volvo', 0.82, 0.8, 0.3], bp: 'black', x: ['roofRails', 'cladding'] },
  ammiragliaSv: { n: 'Ammiraglia svedese', d: 'La berlina scandinava elegante e minimale', c: 'se', t: 'lux', k: 'lux', p: [2400, 4], L: 4.96, W: 1.88,
    b: [[-2.48, 0.3], [-2.48, 0.75], [-1.4, 0.85], [1.5, 0.88], [2.48, 0.86], [2.48, 0.3]], g: [[-1.1, 0.85], [-0.4, 1.4], [0.9, 1.4], [1.6, 0.88]],
    wh: [0.35, -1.5, 1.5], lf: ['thor', 0.68, 0.68], lr: ['cTail', 0.72, 0.78], gr: ['volvo', 0.66, 0.75, 0.26] },
  cabrioSv: { n: 'Coupé-cabrio svedese', d: 'Tetto rigido che sparisce nel baule: elegante e scoperta', c: 'se', t: 'lux', k: 'roadster', p: [2200, 3], L: 4.58, W: 1.82, s: { maxSpeed: 37 },
    b: [[-2.29, 0.3], [-2.29, 0.7], [-1.2, 0.82], [1.4, 0.84], [2.29, 0.82], [2.29, 0.3]],
    wh: [0.33, -1.4, 1.35], lf: ['slim', 0.66, 0.62], lr: ['vert', 0.78, 0.78], gr: ['volvo', 0.62, 0.7, 0.22], x: ['open'] },
  hypercarIbrida: { n: 'Hypercar ibrida svedese', d: 'Senza cambio e senza alettone fisso: un missile elegante', c: 'se', t: 'lux', k: 'hyper', p: [5600, 8], L: 4.56, W: 2.05, s: { accel: 23 },
    b: [[-2.28, 0.28], [-2.28, 0.52], [-0.7, 0.72], [1.4, 0.82], [2.28, 0.8], [2.28, 0.28]], g: [[-0.75, 0.72], [0.0, 1.1], [0.75, 1.1], [1.5, 0.83]],
    wh: [0.34, -1.4, 1.4, 0.32], lf: ['slim', 0.6, 0.72], lr: ['round', 0.68, 0.75, 0.08], gr: ['wide', 0.38, 1.2, 0.12], x: ['duckTail', 'sideIntakes'] },

  // ===== SPAGNA =====
  seiscientos: { n: 'Seicento spagnola', d: 'L’auto che ha motorizzato la Spagna: piccola, tonda, col motore dietro', c: 'es', t: 'pop', k: 'city', p: [350, 1], L: 3.3, W: 1.38,
    b: [[-1.65, 0.3], [-1.65, 0.7], [-1.0, 0.8], [1.4, 0.82], [1.65, 0.65], [1.65, 0.3]], g: [[-0.9, 0.8], [-0.55, 1.32], [0.85, 1.32], [1.3, 0.82]],
    wh: [0.25, -1.0, 1.0], lf: ['round', 0.62, 0.48, 0.09], lr: ['round', 0.62, 0.55, 0.05], gr: ['moustache', 0.62, 0.5, 0.06], bp: 'chrome', x: ['louvers'] },
  compattaEs: { n: 'Compatta spagnola anni ’80', d: 'La prima spagnola tutta nuova: cuneo squadrato e tanta grinta', c: 'es', t: 'pop', k: 'hatch', p: [450, 1], L: 3.64, W: 1.61,
    b: [[-1.82, 0.3], [-1.82, 0.72], [-1.0, 0.82], [1.75, 0.92], [1.82, 0.85], [1.82, 0.3]], g: [[-0.95, 0.82], [-0.4, 1.34], [1.4, 1.36], [1.78, 0.92]],
    wh: [0.28, -1.15, 1.15], lf: ['rect', 0.64, 0.56, 0.24], lr: ['rect', 0.72, 0.62], gr: ['slots', 0.64, 0.6, 0.14], bp: 'black' },
  taxiBcn: { n: 'Taxi di Barcellona', d: 'Nero e giallo come ogni taxi della città: ibrido e sempre in giro', c: 'es', t: 'pop', k: 'sedan', p: [700, 2], L: 4.6, W: 1.78, col: 0x101012,
    b: [[-2.3, 0.3], [-2.3, 0.74], [-1.3, 0.84], [1.45, 0.88], [2.3, 0.84], [2.3, 0.3]], g: [[-1.1, 0.84], [-0.35, 1.42], [0.85, 1.42], [1.6, 0.88]],
    wh: [0.32, -1.4, 1.35], lf: ['slim', 0.68, 0.66], lr: ['slim', 0.76, 0.68], gr: ['hex', 0.55, 0.8, 0.22], x: ['yellowDoors', 'taxiSign'] },
  compattaSportivaEs: { n: 'Compatta sportiva spagnola', d: 'La hot hatch moderna con i dettagli color rame', c: 'es', t: 'pop', k: 'hot', p: [1500, 3], L: 4.37, W: 1.8,
    b: [[-2.18, 0.3], [-2.18, 0.75], [-1.2, 0.86], [1.8, 0.92], [2.18, 0.82], [2.18, 0.3]], g: [[-1.1, 0.86], [-0.45, 1.38], [1.3, 1.4], [2.05, 0.92]],
    wh: [0.33, -1.35, 1.3], lf: ['slim', 0.7, 0.66], lr: ['band', 0.78], gr: ['hex', 0.55, 0.9, 0.24], x: ['roofSpoiler', 'copper'] },
  utilitariaEs70: { n: 'Utilitaria spagnola anni ’70', d: 'La piccola squadrata delle vacanze al mare: quattro posti e tanto entusiasmo', c: 'es', t: 'pop', k: 'city', p: [350, 1], L: 3.6, W: 1.53,
    b: [[-1.8, 0.3], [-1.8, 0.74], [-1.05, 0.84], [1.7, 0.88], [1.8, 0.82], [1.8, 0.3]], g: [[-1.0, 0.84], [-0.6, 1.36], [1.3, 1.36], [1.72, 0.88]],
    wh: [0.27, -1.12, 1.12], lf: ['rect', 0.68, 0.52, 0.2], lr: ['rect', 0.72, 0.6], gr: ['slots', 0.68, 0.55, 0.14], bp: 'chrome' },
  lussoAnni20: { n: 'Lusso anni ’20 spagnola', d: 'L’ammiraglia d’epoca dei re: radiatore alto con la cicogna e ruote a raggi', c: 'es', t: 'lux', k: 'vintage', p: [3600, 5], L: 5.0, W: 1.8, custom: 'vintage', v: { open: false, color2: 0x1a1a1a } },
  granturismoEs: { n: 'Granturismo spagnola anni ’50', d: 'La GT costruita dalla fabbrica di camion: rara e velocissima per l’epoca', c: 'es', t: 'lux', k: 'gt', p: [2800, 4], L: 4.2, W: 1.6,
    b: [[-2.1, 0.3], [-2.1, 0.6], [-1.0, 0.76], [0.9, 0.78], [2.1, 0.66], [2.1, 0.3]], g: [[-0.75, 0.76], [-0.3, 1.24], [0.5, 1.24], [1.2, 0.78]],
    wh: [0.31, -1.25, 1.2], lf: ['round', 0.62, 0.55, 0.1], lr: ['round', 0.62, 0.55, 0.06], gr: ['egg', 0.48, 0.5, 0.26], bp: 'chrome', x: ['wireWheels'] },
  supercarEs: { n: 'Supercar spagnola', d: 'Fibra di carbonio e un V10: la supercar fatta a Valencia', c: 'es', t: 'lux', k: 'super', p: [4300, 6], L: 4.6, W: 2.0,
    b: [[-2.3, 0.28], [-2.3, 0.5], [-0.7, 0.72], [1.4, 0.8], [2.3, 0.84], [2.3, 0.28]], g: [[-0.8, 0.72], [0.0, 1.12], [0.75, 1.12], [1.6, 0.84]],
    wh: [0.34, -1.4, 1.4, 0.32], lf: ['slim', 0.58, 0.68], lr: ['band', 0.72], gr: ['wide', 0.38, 1.3, 0.12], x: ['bigWing', 'sideIntakes'] },
  suvCoupeEs: { n: 'SUV coupé spagnolo', d: 'Alto e sportivo, col tetto spiovente e il rame ovunque', c: 'es', t: 'lux', k: 'suv', p: [2300, 3], L: 4.45, W: 1.84, s: { maxSpeed: 34, accel: 14 },
    b: [[-2.22, 0.36], [-2.22, 0.9], [-1.25, 1.0], [1.9, 1.05], [2.22, 0.95], [2.22, 0.36]], g: [[-1.15, 1.0], [-0.55, 1.55], [1.1, 1.55], [2.05, 1.06]],
    wh: [0.36, -1.38, 1.35, 0.28], lf: ['slim', 0.82, 0.7], lr: ['band', 0.92], gr: ['hex', 0.7, 0.9, 0.26], bp: 'black', x: ['copper', 'cladding'] },
  hypercarEs: { n: 'Hypercar elettrica spagnola', d: 'Ruote posteriori carenate e linee anni ’30: l’elettrica di lusso più rara', c: 'es', t: 'lux', k: 'hyper', p: [5400, 7], L: 4.75, W: 2.0, s: { accel: 24, maxSpeed: 44 },
    b: [[-2.37, 0.28], [-2.37, 0.6], [-1.0, 0.8], [0.9, 0.86], [2.37, 0.65], [2.37, 0.28]], g: [[-0.85, 0.8], [-0.2, 1.22], [0.6, 1.24], [1.7, 0.78]],
    wh: [0.35, -1.5, 1.4, 0.3], lf: ['slim', 0.66, 0.7], lr: ['band', 0.66], gr: ['horseshoe', 0.5, 0.4, 0.28], x: ['skirts', 'copper'] },

  // ===== REP. CECA =====
  familiareCz: { n: 'Familiare ceca', d: 'La station wagon più venduta d’Europa centrale: spaziosa e furba', c: 'cz', t: 'pop', k: 'wagon', p: [800, 2], L: 4.69, W: 1.83,
    b: [[-2.35, 0.3], [-2.35, 0.78], [-1.3, 0.88], [2.35, 0.92], [2.35, 0.3]], g: [[-1.1, 0.88], [-0.5, 1.42], [2.15, 1.42], [2.3, 0.92]],
    wh: [0.33, -1.4, 1.35], lf: ['slim', 0.72, 0.68], lr: ['cTail', 0.8, 0.78], gr: ['vert', 0.66, 0.75, 0.24], x: ['roofRails'] },
  favorita: { n: 'Favorita dell’Est', d: 'La compatta squadrata disegnata in Italia per la Cecoslovacchia', c: 'cz', t: 'pop', k: 'hatch', p: [400, 1], L: 3.82, W: 1.62,
    b: [[-1.91, 0.3], [-1.91, 0.75], [-1.05, 0.85], [1.85, 0.9], [1.91, 0.84], [1.91, 0.3]], g: [[-1.0, 0.85], [-0.5, 1.36], [1.6, 1.37], [1.88, 0.9]],
    wh: [0.29, -1.2, 1.2], lf: ['rect', 0.68, 0.58, 0.24], lr: ['rect', 0.74, 0.64], gr: ['slots', 0.68, 0.65, 0.14], bp: 'black' },
  berlinaEst: { n: 'Berlina dell’Est', d: 'Tre volumi col motore dietro: il baule è davanti!', c: 'cz', t: 'pop', k: 'sedan', p: [350, 1], L: 4.16, W: 1.6,
    b: [[-2.08, 0.3], [-2.08, 0.75], [-1.1, 0.84], [1.2, 0.86], [2.08, 0.84], [2.08, 0.3]], g: [[-0.95, 0.84], [-0.4, 1.36], [0.75, 1.36], [1.25, 0.86]],
    wh: [0.29, -1.25, 1.2], lf: ['rect', 0.66, 0.58, 0.24], lr: ['rect', 0.72, 0.62], gr: ['slots', 0.66, 0.6, 0.12], bp: 'chrome', x: ['louvers'] },
  carrozzinoTela: { n: 'Tre ruote di tela', d: 'La microcar ceca con la carrozzeria di tela su un telaio di tubi', c: 'cz', t: 'pop', k: 'three', p: [250, 1], L: 3.05, W: 1.4, col: 0x6d7a4f,
    b: [[-1.52, 0.3], [-1.52, 0.6], [-1.0, 0.78], [-0.2, 0.84], [0.9, 1.2], [1.4, 1.05], [1.52, 0.6], [1.52, 0.3]], g: [[-0.6, 0.82], [-0.35, 1.15], [0.6, 1.18], [0.75, 0.84]],
    wh: [0.25, -0.95, 1.05, 0.15, 0.1, 'rear'], lf: ['round', 0.56, 0.5, 0.09], lr: ['round', 0.6, 0.45, 0.05], gr: ['none'] },
  utilitariaCz: { n: 'Utilitaria ceca', d: 'La piccola moderna con la calandra a lamelle: pratica e robusta', c: 'cz', t: 'pop', k: 'hatch', p: [600, 1], L: 4.1, W: 1.73,
    b: [[-2.05, 0.3], [-2.05, 0.76], [-1.15, 0.86], [1.85, 0.92], [2.05, 0.82], [2.05, 0.3]], g: [[-1.05, 0.86], [-0.45, 1.42], [1.4, 1.44], [1.95, 0.92]],
    wh: [0.31, -1.27, 1.27], lf: ['slim', 0.72, 0.66], lr: ['cTail', 0.8, 0.74], gr: ['vert', 0.66, 0.65, 0.22] },
  aerodinamica: { n: 'Aerodinamica con la pinna', d: 'La prima auto aerodinamica di serie (1936): tre fari e una pinna sulla schiena', c: 'cz', t: 'lux', k: 'vintage', p: [3800, 5], L: 4.74, W: 1.67, s: { maxSpeed: 33 }, gw: 1.69, noRoof: true,
    b: [[-2.37, 0.3], [-2.37, 0.7], [-1.6, 0.85], [-0.9, 1.35], [0.2, 1.48], [1.4, 1.2], [2.37, 0.6], [2.37, 0.3]], g: [[-1.0, 1.05], [-0.85, 1.36], [0.4, 1.44], [0.8, 1.05]],
    wh: [0.33, -1.4, 1.35], lf: ['three', 0.72, 0.5], lr: ['round', 0.6, 0.4, 0.05], gr: ['none'], x: ['dorsalFin', 'skirts'] },
  ammiragliaCz: { n: 'Ammiraglia ceca anni ’60', d: 'La berlina dei funzionari: V8 raffreddato ad aria dietro e tre fari davanti', c: 'cz', t: 'lux', k: 'lux', p: [2400, 4], L: 5.0, W: 1.91,
    b: [[-2.5, 0.3], [-2.5, 0.7], [-1.4, 0.82], [-0.2, 0.86], [0.6, 1.0], [2.5, 0.72], [2.5, 0.3]], g: [[-1.05, 0.82], [-0.45, 1.42], [0.75, 1.42], [1.4, 0.9]],
    wh: [0.33, -1.5, 1.45], lf: ['three', 0.66, 0.5], lr: ['round', 0.7, 0.6, 0.06], gr: ['none'], bp: 'chrome', x: ['louvers'] },
  ammiragliaModernaCz: { n: 'Ammiraglia moderna ceca', d: 'Tanto spazio dietro che sembra una limousine, e l’ombrello nella portiera', c: 'cz', t: 'lux', k: 'lux', p: [2000, 3], L: 4.86, W: 1.86,
    b: [[-2.43, 0.3], [-2.43, 0.76], [-1.35, 0.87], [1.55, 0.9], [2.43, 0.86], [2.43, 0.3]], g: [[-1.1, 0.87], [-0.4, 1.44], [1.0, 1.44], [1.75, 0.9]],
    wh: [0.34, -1.5, 1.45], lf: ['slim', 0.72, 0.7], lr: ['cTail', 0.8, 0.78], gr: ['vert', 0.66, 0.8, 0.26], x: ['chromeLine'] },
  suvCz: { n: 'SUV ceco', d: 'Grande, squadrato e a sette posti: va bene anche sullo sterrato', c: 'cz', t: 'lux', k: 'suv', p: [1900, 3], L: 4.7, W: 1.88,
    b: [[-2.35, 0.4], [-2.35, 0.95], [-1.35, 1.06], [2.25, 1.1], [2.35, 1.0], [2.35, 0.4]], g: [[-1.25, 1.06], [-0.7, 1.68], [2.05, 1.68], [2.25, 1.1]],
    wh: [0.37, -1.45, 1.42, 0.28], lf: ['slim', 0.86, 0.72], lr: ['cTail', 0.95, 0.8], gr: ['vert', 0.8, 0.8, 0.3], bp: 'black', x: ['roofRails', 'cladding'] },
  bohemia1910: { n: 'Lusso boemo d’epoca', d: 'Una delle prime auto della storia (1910): ottone, legno e niente tetto', c: 'cz', t: 'lux', k: 'vintage', p: [3000, 4], L: 4.2, W: 1.65, s: { maxSpeed: 24 }, custom: 'vintage', v: { open: true, color2: 0xb08d3c } },

  // ===== AUTO MOLTO VENDUTE NEGLI ALTRI PAESI UE (anche rumene) =====
  berlinaRumena: { n: 'Berlina rumena anni ’70', d: 'La berlina che per trent’anni è stata l’auto di tutta la Romania', c: 'ro', t: 'pop', k: 'sedan', p: [350, 1], L: 4.35, W: 1.64,
    b: [[-2.17, 0.3], [-2.17, 0.74], [-1.15, 0.84], [1.25, 0.86], [2.17, 0.84], [2.17, 0.3]], g: [[-0.95, 0.84], [-0.4, 1.38], [0.8, 1.38], [1.3, 0.86]],
    wh: [0.3, -1.25, 1.3], lf: ['rect', 0.66, 0.6, 0.24], lr: ['rect', 0.74, 0.62], gr: ['slots', 0.66, 0.9, 0.14], bp: 'chrome' },
  utilitariaRumena: { n: 'Utilitaria rumena', d: 'La compatta economica più venduta ai privati in Europa', c: 'ro', t: 'pop', k: 'hatch', p: [400, 1], L: 4.08, W: 1.85,
    b: [[-2.04, 0.32], [-2.04, 0.78], [-1.15, 0.88], [1.85, 0.94], [2.04, 0.84], [2.04, 0.32]], g: [[-1.05, 0.88], [-0.45, 1.44], [1.4, 1.46], [1.95, 0.94]],
    wh: [0.32, -1.25, 1.27], lf: ['ylight', 0.74, 0.66], lr: ['ylight', 0.8, 0.72], gr: ['slots', 0.7, 0.8, 0.2], bp: 'black' },
  suvRumeno: { n: 'SUV rumeno', d: 'Il fuoristrada economico che va ovunque: plastica nera e tanta sostanza', c: 'ro', t: 'pop', k: 'suv', p: [700, 1], L: 4.34, W: 1.8,
    b: [[-2.17, 0.42], [-2.17, 0.95], [-1.25, 1.05], [2.05, 1.1], [2.17, 1.0], [2.17, 0.42]], g: [[-1.15, 1.05], [-0.6, 1.62], [1.8, 1.62], [2.05, 1.1]],
    wh: [0.36, -1.32, 1.3, 0.27], lf: ['ylight', 0.88, 0.7], lr: ['ylight', 0.95, 0.76], gr: ['slots', 0.85, 0.8, 0.22], bp: 'black', x: ['roofRails', 'cladding'] },
  utilitariaGiap: { n: 'Utilitaria giapponese', d: 'La piccola ibrida che si vede in tutte le città europee', c: 'jp', t: 'pop', k: 'hatch', p: [500, 1], L: 3.94, W: 1.75,
    b: [[-1.97, 0.3], [-1.97, 0.72], [-1.1, 0.86], [1.75, 0.92], [1.97, 0.8], [1.97, 0.3]], g: [[-1.0, 0.86], [-0.4, 1.42], [1.2, 1.44], [1.85, 0.92]],
    wh: [0.31, -1.25, 1.25], lf: ['slim', 0.72, 0.66], lr: ['band', 0.78], gr: ['hex', 0.48, 0.9, 0.22] },
  suvGiap: { n: 'SUV giapponese', d: 'Il SUV ibrido più venduto al mondo: squadrato e affidabile', c: 'jp', t: 'pop', k: 'suv', p: [900, 2], L: 4.6, W: 1.86,
    b: [[-2.3, 0.4], [-2.3, 0.96], [-1.3, 1.06], [2.15, 1.1], [2.3, 1.0], [2.3, 0.4]], g: [[-1.2, 1.06], [-0.65, 1.66], [1.95, 1.66], [2.18, 1.1]],
    wh: [0.37, -1.4, 1.4, 0.28], lf: ['slim', 0.86, 0.72], lr: ['slim', 0.94, 0.8], gr: ['hex', 0.75, 1.0, 0.3], bp: 'black', x: ['roofRails', 'cladding'] },
  compattaFr: { n: 'Compatta francese moderna', d: 'La piccola francese più venduta: fari a C e linee morbide', c: 'fr', t: 'pop', k: 'hatch', p: [500, 1], L: 4.05, W: 1.8,
    b: [[-2.02, 0.3], [-2.02, 0.74], [-1.1, 0.86], [1.8, 0.92], [2.02, 0.82], [2.02, 0.3]], g: [[-1.0, 0.86], [-0.45, 1.38], [1.25, 1.4], [1.9, 0.92]],
    wh: [0.31, -1.27, 1.25], lf: ['cLight', 0.72, 0.66], lr: ['cTail', 0.8, 0.74], gr: ['wide', 0.6, 0.9, 0.18] },
  compattaDeModerna: { n: 'Compatta tedesca moderna', d: 'La compatta di riferimento: la vedi parcheggiata in ogni via d’Europa', c: 'de', t: 'pop', k: 'hatch', p: [700, 1], L: 4.28, W: 1.79,
    b: [[-2.14, 0.3], [-2.14, 0.76], [-1.2, 0.87], [1.95, 0.92], [2.14, 0.84], [2.14, 0.3]], g: [[-1.1, 0.87], [-0.5, 1.42], [1.5, 1.44], [2.05, 0.92]],
    wh: [0.32, -1.32, 1.32], lf: ['slim', 0.74, 0.64], lr: ['band', 0.82], gr: ['wide', 0.72, 1.1, 0.1], x: ['roofSpoiler'] },
};

// le auto di ogni paese: per i paesi che le producono 5 popolari + 5 di lusso (anche quelle di classics.js),
// per gli altri le 5 auto che si vedono di più per strada (approssimato)
export const COUNTRY_CARS = {
  it: { name: 'Italia', flag: '🇮🇹', pop: ['cinquino', 'scatoletta', 'uno80', 'integrale', 'motocarro'], lux: ['rossaBranchie', 'bestiaAlettone', 'cuneo', 'spider60', 'ammiragliaIt'] },
  de: { name: 'Germania', flag: '🇩🇪', pop: ['maggiolino', 'compattaDe', 'pulmino', 'trabi', 'berlinaDiesel'], lux: ['coupeGoccia', 'fuoristradaBlocchi', 'ammiragliaDe', 'sportivaBavarese', 'aliGabbiano'] },
  fr: { name: 'Francia', flag: '🇫🇷', pop: ['dueCavalli', 'furgoneOndulato', 'quattrina', 'leoncina', 'compattaFr'], lux: ['squalo', 'hypercarC', 'berlinettaAlpina', 'atlantica', 'granTurismoGoccia'] },
  uk: { name: 'Regno Unito', flag: '🇬🇧', pop: ['mini', 'fuoristrada', 'taxiLondra', 'dueipiani', 'treRuote'], lux: ['ammiragliaTempio', 'gtAgente', 'felina', 'fuoristradaLusso', 'supercarTre'] },
  se: { name: 'Svezia', flag: '🇸🇪', pop: ['mattone', 'musoAereo', 'amazzone', 'coupeSanto', 'gocciaSvedese'], lux: ['hypercarSv', 'suvSvedese', 'ammiragliaSv', 'cabrioSv', 'hypercarIbrida'] },
  es: { name: 'Spagna', flag: '🇪🇸', pop: ['seiscientos', 'compattaEs', 'taxiBcn', 'compattaSportivaEs', 'utilitariaEs70'], lux: ['lussoAnni20', 'granturismoEs', 'supercarEs', 'suvCoupeEs', 'hypercarEs'] },
  cz: { name: 'Rep. Ceca', flag: '🇨🇿', pop: ['familiareCz', 'favorita', 'berlinaEst', 'carrozzinoTela', 'utilitariaCz'], lux: ['aerodinamica', 'ammiragliaCz', 'ammiragliaModernaCz', 'suvCz', 'bohemia1910'] },
  ro: { name: 'Romania', flag: '🇷🇴', pop: ['utilitariaRumena', 'suvRumeno', 'berlinaRumena', 'compattaFr', 'compattaDeModerna'] },
  at: { name: 'Austria', flag: '🇦🇹', pop: ['familiareCz', 'compattaDeModerna', 'utilitariaCz', 'utilitariaRumena', 'suvRumeno'] },
  be: { name: 'Belgio', flag: '🇧🇪', pop: ['compattaDeModerna', 'compattaFr', 'utilitariaRumena', 'familiareCz', 'suvGiap'] },
  bg: { name: 'Bulgaria', flag: '🇧🇬', pop: ['suvRumeno', 'utilitariaRumena', 'suvGiap', 'familiareCz', 'utilitariaGiap'] },
  hr: { name: 'Croazia', flag: '🇭🇷', pop: ['familiareCz', 'compattaDeModerna', 'utilitariaGiap', 'utilitariaRumena', 'suvRumeno'] },
  cy: { name: 'Cipro', flag: '🇨🇾', pop: ['utilitariaGiap', 'suvGiap', 'compattaFr', 'utilitariaRumena', 'compattaDeModerna'] },
  dk: { name: 'Danimarca', flag: '🇩🇰', pop: ['compattaDeModerna', 'compattaFr', 'familiareCz', 'suvGiap', 'utilitariaGiap'] },
  ee: { name: 'Estonia', flag: '🇪🇪', pop: ['suvGiap', 'familiareCz', 'utilitariaGiap', 'suvRumeno', 'utilitariaCz'] },
  fi: { name: 'Finlandia', flag: '🇫🇮', pop: ['suvGiap', 'utilitariaGiap', 'familiareCz', 'compattaDeModerna', 'mattone'] },
  gr: { name: 'Grecia', flag: '🇬🇷', pop: ['utilitariaGiap', 'compattaFr', 'utilitariaRumena', 'suvRumeno', 'suvGiap'] },
  hu: { name: 'Ungheria', flag: '🇭🇺', pop: ['familiareCz', 'suvRumeno', 'utilitariaRumena', 'utilitariaGiap', 'utilitariaCz'] },
  ie: { name: 'Irlanda', flag: '🇮🇪', pop: ['suvGiap', 'utilitariaGiap', 'familiareCz', 'compattaDeModerna', 'suvRumeno'] },
  lv: { name: 'Lettonia', flag: '🇱🇻', pop: ['suvGiap', 'utilitariaGiap', 'familiareCz', 'compattaDeModerna', 'suvRumeno'] },
  lt: { name: 'Lituania', flag: '🇱🇹', pop: ['suvGiap', 'utilitariaGiap', 'familiareCz', 'utilitariaCz', 'suvRumeno'] },
  lu: { name: 'Lussemburgo', flag: '🇱🇺', pop: ['compattaDeModerna', 'familiareCz', 'compattaFr', 'suvGiap', 'suvSvedese'] },
  mt: { name: 'Malta', flag: '🇲🇹', pop: ['utilitariaGiap', 'compattaFr', 'compattaDeModerna', 'utilitariaRumena', 'suvGiap'] },
  nl: { name: 'Paesi Bassi', flag: '🇳🇱', pop: ['compattaFr', 'utilitariaGiap', 'compattaDeModerna', 'familiareCz', 'suvGiap'] },
  pl: { name: 'Polonia', flag: '🇵🇱', pop: ['utilitariaGiap', 'suvGiap', 'familiareCz', 'utilitariaCz', 'suvRumeno'] },
  pt: { name: 'Portogallo', flag: '🇵🇹', pop: ['compattaFr', 'utilitariaRumena', 'utilitariaGiap', 'suvRumeno', 'compattaDeModerna'] },
  si: { name: 'Slovenia', flag: '🇸🇮', pop: ['compattaFr', 'utilitariaRumena', 'familiareCz', 'compattaDeModerna', 'suvRumeno'] },
  sk: { name: 'Slovacchia', flag: '🇸🇰', pop: ['familiareCz', 'utilitariaCz', 'compattaDeModerna', 'suvGiap', 'suvRumeno'] },
};

// ---- profilo di gioco (per progression.MODELS.car) ----
export function worldModels() {
  const out = {};
  for (const [id, s] of Object.entries(WORLD_CARS)) {
    out[id] = { name: s.n, desc: s.d, country: s.c, tier: s.t, price: s.p[0], level: s.p[1], length: s.L, width: s.W, ...KIND[s.k], ...(s.s || {}), mesh: { world: id } };
    if (s.L > 5 && !out[id].camDist) { out[id].camDist = 9 + (s.L - 4.4) * 1.3; out[id].camHeight = 4; } // mezzi lunghi: telecamera più indietro
  }
  return out;
}

// =====================================================================================================
// ---- costruttore generico ----
function topOf(pts) {
  const top = Math.max(...pts.map((p) => p[1]));
  const zs = pts.filter((p) => p[1] >= top - 0.015).map((p) => p[0]);
  return { top, z0: Math.min(...zs), z1: Math.max(...zs) };
}
const yAt = (pts, z) => { // altezza della sagoma alla z data (per appoggiare i dettagli sul cofano)
  let best = 0;
  for (let i = 0; i < pts.length; i++) {
    const [za, ya] = pts[i], [zb, yb] = pts[(i + 1) % pts.length];
    if ((z - za) * (z - zb) <= 0 && za !== zb) { const y = ya + ((z - za) / (zb - za)) * (yb - ya); if (y > best) best = y; }
  }
  return best;
};

function lightsFront(g, s, ctx) {
  const [t, y = 0.65, x = 0.55, r = 0.1] = s.lf || ['rect'];
  const z = -s.L / 2 - 0.01;
  if (t === 'none') return;
  for (const k of [-1, 1]) {
    if (t === 'round') { roundLight(g, r + 0.02, CHROME, k * x, y, z); roundLight(g, r, LIGHT, k * x, y, z - 0.02); }
    else if (t === 'quad') { for (const dx of [-0.11, 0.11]) roundLight(g, r, LIGHT, k * (x + dx), y, z - 0.01); }
    else if (t === 'rect') B(g, r * 1.8, 0.14, 0.05, LIGHT, k * x, y, z);
    else if (t === 'slim') B(g, 0.42, 0.06, 0.05, LIGHT, k * x, y, z);
    else if (t === 'quadSlim') for (let i = 0; i < 4; i++) B(g, 0.07, 0.05, 0.05, LIGHT, k * (x - 0.15 + i * 0.1), y, z);
    else if (t === 'stacked') { B(g, 0.3, 0.2, 0.05, LIGHT, k * x, y, z); B(g, 0.3, 0.06, 0.05, AMBER, k * x, y - 0.16, z); }
    else if (t === 'pop') { const p = B(g, 0.42, 0.12, 0.26, ctx.body, k * x, y + 0.04, -s.L / 2 + 0.75); p.rotation.x = -0.25; B(g, 0.36, 0.08, 0.02, LIGHT, k * x, y + 0.05, -s.L / 2 + 0.6); }
    else if (t === 'frog') { const f = blob(g, 0.24, 0.16, 0.4, ctx.body, k * x, y, -s.L / 2 + 0.45); f.castShadow = true; roundLight(g, 0.1, LIGHT, k * x, y + 0.02, -s.L / 2 + 0.06); }
    else if (t === 'wideRound') { roundLight(g, r, LIGHT, k * x, y, z - 0.01); }
    else if (t === 'thor') { B(g, 0.4, 0.14, 0.05, DARK, k * x, y, z); B(g, 0.34, 0.03, 0.06, LIGHT, k * x, y, z - 0.01); B(g, 0.03, 0.12, 0.06, LIGHT, k * (x - 0.05), y, z - 0.01); }
    else if (t === 'ylight') { B(g, 0.36, 0.12, 0.05, DARK, k * x, y, z); const a = B(g, 0.2, 0.03, 0.06, LIGHT, k * (x - 0.06), y + 0.02, z - 0.01); a.rotation.z = k * 0.5; B(g, 0.03, 0.1, 0.06, LIGHT, k * (x + 0.05), y - 0.01, z - 0.01); }
    else if (t === 'cLight') { B(g, 0.36, 0.12, 0.05, DARK, k * x, y, z); B(g, 0.03, 0.16, 0.06, LIGHT, k * (x + 0.16), y - 0.04, z - 0.01); B(g, 0.12, 0.03, 0.06, LIGHT, k * (x + 0.1), y - 0.11, z - 0.01); }
  }
  if (t === 'three') { for (const dx of [-0.5, 0, 0.5]) roundLight(g, 0.1, LIGHT, dx, y, z + (dx ? 0.05 : -0.02)); }
  if (t === 'glassNose') { B(g, s.W * 0.9, 0.2, 0.05, GLASS, 0, y, z); for (let i = 0; i < 6; i++) roundLight(g, 0.07, LIGHT, -0.62 + i * 0.25 - (i > 2 ? -0.06 : 0.06), y, z - 0.02); }
  if (t === 'wideRound') B(g, s.W * 0.75, 0.22, 0.04, CHROME, 0, y, z + 0.005);
}
function lightsRear(g, s, ctx) {
  const [t, y = 0.7, x = 0.6, r = 0.06] = s.lr || ['rect'];
  const z = s.L / 2 + 0.01, m = ctx.tail;
  if (t === 'none') return;
  if (t === 'band') { B(g, s.W * 0.92, 0.07, 0.05, m, 0, y, z); return; }
  for (const k of [-1, 1]) {
    if (t === 'rect') B(g, 0.32, 0.14, 0.05, m, k * x, y, z);
    else if (t === 'round') roundLight(g, r + 0.02, m, k * x, y, z, 1);
    else if (t === 'quadRound') { roundLight(g, 0.08, m, k * x, y, z, 1); roundLight(g, 0.08, m, k * (x - 0.22), y, z, 1); }
    else if (t === 'vert') B(g, 0.14, 0.34, 0.05, m, k * (s.W / 2 - 0.12), y, z);
    else if (t === 'vertTall') B(g, 0.1, 0.62, 0.05, m, k * (s.W / 2 - 0.1), y, z);
    else if (t === 'slim') B(g, 0.45, 0.06, 0.05, m, k * x, y, z);
    else if (t === 'cTail') { B(g, 0.32, 0.05, 0.05, m, k * x, y + 0.07, z); B(g, 0.05, 0.18, 0.05, m, k * (x + 0.14), y, z); B(g, 0.32, 0.05, 0.05, m, k * x, y - 0.07, z); }
    else if (t === 'ylight') { B(g, 0.3, 0.06, 0.05, m, k * x, y + 0.04, z); B(g, 0.06, 0.16, 0.05, m, k * (x + 0.12), y - 0.04, z); }
  }
}
function grille(g, s) {
  const [t, y = 0.65, w = 0.8, h = 0.2] = s.gr || ['slots'];
  const z = -s.L / 2 - 0.012;
  if (t === 'none') return;
  if (t === 'slots' || t === 'wide') { B(g, w, h, 0.04, DARK, 0, y, z); for (let i = 1; i < (t === 'slots' ? 3 : 2); i++) B(g, w, 0.015, 0.05, CHROME, 0, y - h / 2 + (i * h) / 3, z - 0.005); }
  else if (t === 'panda') { B(g, w * 0.6, h, 0.04, DARK, -w * 0.18, y, z); for (let i = 0; i < 5; i++) B(g, 0.03, h, 0.05, PLASTIC, -w * 0.45 + i * 0.14, y, z - 0.005); }
  else if (t === 'kidney') { for (const k of [-1, 1]) { B(g, 0.15, h, 0.05, CHROME, k * 0.1, y, z); B(g, 0.11, h - 0.04, 0.06, DARK, k * 0.1, y, z - 0.005); } B(g, s.W * 0.7, 0.14, 0.04, DARK, 0, y, z + 0.004); }
  else if (t === 'oval') { const o = blob(g, w / 2, h / 2, 0.04, CHROME, 0, y, z); o.scale.z = 0.04; const o2 = blob(g, w / 2 - 0.04, h / 2 - 0.04, 0.05, DARK, 0, y, z - 0.01); o2.scale.z = 0.05; }
  else if (t === 'egg') { const o = blob(g, w / 2, h / 2, 0.05, DARK, 0, y, z); o.scale.z = 0.05; B(g, w * 0.9, 0.02, 0.06, CHROME, 0, y, z - 0.01); }
  else if (t === 'shield') { const sh = B(g, w, h, 0.05, CHROME, 0, y, z); sh.rotation.z = Math.PI / 4; sh.scale.set(0.7, 0.7, 1); for (const k of [-1, 1]) B(g, 0.35, 0.08, 0.04, DARK, k * 0.32, y - 0.04, z); }
  else if (t === 'upright' || t === 'pantheon' || t === 'bars') {
    B(g, w + 0.06, h + 0.06, 0.05, CHROME, 0, y, z);
    B(g, w, h, 0.06, t === 'bars' ? DARK : mat(0x55585e), 0, y, z - 0.003);
    for (let i = 0; i < (t === 'pantheon' ? 9 : 5); i++) B(g, 0.02, h, 0.07, CHROME, -w / 2 + (i + 0.5) * (w / (t === 'pantheon' ? 9 : 5)), y, z - 0.006);
    if (t === 'upright') roundLight(g, 0.06, CHROME, 0, y + h / 2 + 0.08, z + 0.02);
    if (t === 'pantheon') B(g, w + 0.12, 0.06, 0.08, CHROME, 0, y + h / 2 + 0.05, z + 0.01);
  } else if (t === 'starBar') { B(g, w, h, 0.04, DARK, 0, y, z); B(g, w * 0.95, 0.04, 0.06, CHROME, 0, y, z - 0.01); roundLight(g, 0.09, CHROME, 0, y, z - 0.02); }
  else if (t === 'horseshoe') { const hs = blob(g, w / 2, h / 2, 0.04, CHROME, 0, y, z); hs.scale.z = 0.05; const in2 = blob(g, w / 2 - 0.04, h / 2 - 0.05, 0.05, DARK, 0, y - 0.01, z - 0.01); in2.scale.z = 0.05; for (const k of [-1, 1]) B(g, 0.4, 0.12, 0.04, DARK, k * 0.55, y - 0.08, z); }
  else if (t === 'aston') { B(g, w, h, 0.04, DARK, 0, y, z); B(g, w * 0.6, 0.06, 0.05, DARK, 0, y + h / 2 + 0.02, z); for (let i = 0; i < 4; i++) B(g, w, 0.015, 0.05, CHROME, 0, y - h / 2 + (i + 1) * h / 5, z - 0.005); }
  else if (t === 'mouth') { const o = blob(g, w / 2, h / 2, 0.05, DARK, 0, y, z); o.scale.z = 0.05; B(g, w, 0.02, 0.06, CHROME, 0, y, z - 0.01); }
  else if (t === 'hex') { B(g, w, h, 0.04, DARK, 0, y, z); for (let i = 0; i < 4; i++) B(g, w * 0.9, 0.015, 0.05, PLASTIC, 0, y - h / 2 + (i + 1) * h / 5, z - 0.005); }
  else if (t === 'vert') { B(g, w + 0.04, h + 0.04, 0.04, CHROME, 0, y, z); for (let i = 0; i < 9; i++) B(g, 0.03, h, 0.05, DARK, -w / 2 + (i + 0.5) * (w / 9), y, z - 0.005); }
  else if (t === 'volvo') { B(g, w, h, 0.04, DARK, 0, y, z); B(g, w + 0.04, 0.03, 0.05, CHROME, 0, y + h / 2, z); B(g, w + 0.04, 0.03, 0.05, CHROME, 0, y - h / 2, z); const d = B(g, w * 0.7, 0.025, 0.06, CHROME, 0, y, z - 0.01); d.rotation.z = 0.35; roundLight(g, 0.05, CHROME, 0, y, z - 0.02); }
  else if (t === 'moustache') { B(g, w, h, 0.04, CHROME, 0, y, z); B(g, 0.14, 0.1, 0.04, CHROME, 0, y + 0.06, z); }
}

const EXTRAS = {
  band: (g, s) => { for (const k of [-1, 1]) B(g, 0.03, 0.2, s.L * 0.96, PLASTIC, k * (s.W / 2 + 0.005), 0.48, 0); },
  cladding: (g, s) => { for (const k of [-1, 1]) B(g, 0.04, 0.2, s.L * 0.9, PLASTIC, k * (s.W / 2 + 0.01), 0.52, 0); },
  rack: (g, s, c) => { B(g, s.W * 0.75, 0.05, (c.z1 - c.z0) * 0.9, DARK, 0, c.top + 0.09, (c.z0 + c.z1) / 2); for (const k of [-1, 1]) B(g, 0.05, 0.08, (c.z1 - c.z0) * 0.9, DARK, k * s.W * 0.36, c.top + 0.06, (c.z0 + c.z1) / 2); },
  roofRails: (g, s, c) => { for (const k of [-1, 1]) B(g, 0.05, 0.06, (c.z1 - c.z0) * 0.85, DARK, k * (s.W / 2 - 0.2), c.top + 0.08, (c.z0 + c.z1) / 2); },
  flares: (g, s, c) => { for (const k of [-1, 1]) for (const z of [c.zf, c.zr]) B(g, 0.1, 0.22, c.r * 2.6, c.body, k * (s.W / 2 + 0.03), c.r * 1.65, z); },
  roofSpoiler: (g, s, c) => B(g, s.W - 0.3, 0.05, 0.22, c.body, 0, c.top + 0.02, c.z1 + 0.12),
  trunkSpoiler: (g, s, c) => B(g, s.W - 0.2, 0.05, 0.2, c.body, 0, yAt(s.b, s.L / 2 - 0.15) + 0.07, s.L / 2 - 0.15),
  duckTail: (g, s, c) => { const d = B(g, s.W - 0.25, 0.05, 0.3, c.body, 0, yAt(s.b, s.L / 2 - 0.2) + 0.05, s.L / 2 - 0.15); d.rotation.x = 0.3; },
  bigWing: (g, s, c) => { const y = yAt(s.b, s.L / 2 - 0.3) + 0.3; B(g, s.W, 0.06, 0.4, c.body, 0, y, s.L / 2 - 0.25); for (const k of [-1, 1]) { B(g, 0.06, 0.3, 0.06, DARK, k * s.W * 0.35, y - 0.16, s.L / 2 - 0.25); B(g, 0.04, 0.16, 0.45, c.body, k * s.W / 2, y + 0.02, s.L / 2 - 0.25); } },
  strakes: (g, s) => { for (const k of [-1, 1]) for (let i = 0; i < 5; i++) B(g, 0.06, 0.025, 1.5, DARK, k * (s.W / 2 + 0.01), 0.45 + i * 0.07, 0.3); },
  rearGrille: (g, s) => { B(g, s.W * 0.9, 0.22, 0.04, DARK, 0, 0.68, s.L / 2 + 0.01); for (let i = 0; i < 4; i++) B(g, s.W * 0.9, 0.02, 0.05, mat(0x444444), 0, 0.6 + i * 0.05, s.L / 2 + 0.015); for (const k of [-1, 1]) B(g, 0.4, 0.05, 0.05, tailMatFor(g), k * 0.55, 0.69, s.L / 2 + 0.02); },
  nacaHood: (g, s) => { for (const k of [-1, 1]) B(g, 0.12, 0.02, 0.4, DARK, k * 0.3, yAt(s.b, -s.L / 2 + 0.8) + 0.01, -s.L / 2 + 0.8); B(g, s.W * 0.7, 0.03, 0.5, DARK, 0, yAt(s.b, 1.2) + 0.02, 1.2); },
  rallyStripes: (g, s, c) => { for (const [col, dx] of [[0x1d4ea8, -0.12], [0xc0392b, 0], [0x1d4ea8, 0.12]]) { B(g, 0.08, 0.02, c.z1 - c.z0 + 0.1, mat(col), dx, c.top + 0.065, (c.z0 + c.z1) / 2); B(g, 0.08, 0.02, 0.9, mat(col), dx, yAt(s.b, -s.L / 2 + 0.5) + 0.02, -s.L / 2 + 0.5); } for (const k of [-1, 1]) { B(g, 0.02, 0.06, s.L * 0.9, RED, k * (s.W / 2 + 0.065), 0.72, 0); B(g, 0.02, 0.06, s.L * 0.9, BLUE, k * (s.W / 2 + 0.065), 0.64, 0); } },
  redLine: (g, s) => B(g, s.W * 0.75, 0.025, 0.05, RED, 0, (s.gr ? s.gr[1] : 0.66) - 0.08, -s.L / 2 - 0.02),
  chromeLine: (g, s) => { for (const k of [-1, 1]) B(g, 0.02, 0.03, s.L * 0.85, CHROME, k * (s.W / 2 + 0.005), 0.6, 0); },
  twoTone: (g, s) => { for (const k of [-1, 1]) B(g, 0.02, 0.4, s.L * 0.98, BLACK, k * (s.W / 2 + 0.006), 0.82, 0); },
  mascot: (g, s) => { const y = yAt(s.b, -s.L / 2 + 0.1); B(g, 0.04, 0.14, 0.05, CHROME, 0, y + 0.07, -s.L / 2 + 0.1); B(g, 0.12, 0.03, 0.08, CHROME, 0, y + 0.13, -s.L / 2 + 0.12).rotation.x = -0.5; },
  fenderPods: (g, s) => { for (const k of [-1, 1]) B(g, 0.12, 0.08, 0.12, AMBER, k * (s.W / 2 - 0.12), yAt(s.b, -s.L / 2 + 0.2) + 0.05, -s.L / 2 + 0.2); },
  sideStep: (g, s) => { for (const k of [-1, 1]) B(g, 0.16, 0.05, s.L * 0.4, DARK, k * (s.W / 2 + 0.06), 0.4, 0); },
  spare: (g, s) => { const sp = new THREE.CylinderGeometry(0.38, 0.38, 0.25, 12); sp.rotateX(Math.PI / 2); add(g, sp, DARK, 0, 0.95, s.L / 2 + 0.14); },
  taxiSign: (g, s, c) => { B(g, 0.6, 0.18, 0.22, AMBER, 0, c.top + 0.12, (c.z0 + c.z1) / 2 - 0.3); },
  yellowDoors: (g, s) => { for (const k of [-1, 1]) B(g, 0.02, 0.5, 1.9, mat(0xf2c21b), k * (s.W / 2 + 0.005), 0.6, 0.05); },
  fenders: (g, s) => { for (const k of [-1, 1]) blob(g, 0.2, 0.3, 0.75, mat(0x141416), k * (s.W / 2 - 0.05), 0.6, -s.L / 2 + 0.85); },
  open: (g, s) => {
    const y = yAt(s.b, 0) + 0.002;
    B(g, s.W - 0.25, 0.04, 1.6, mat(0x2a1a1a), 0, y, 0.25);
    for (const z of [0.05]) for (const k of [-1, 1]) B(g, 0.5, 0.42, 0.12, mat(0x6b3a2a), k * 0.32, y + 0.2, z + 0.45);
    const ws = B(g, s.W - 0.3, 0.36, 0.04, GLASS, 0, y + 0.18, -0.55); ws.rotation.x = -0.35;
    B(g, 0.36, 0.06, 0.06, DARK, -0.32, y + 0.2, -0.3);
  },
  smallFins: (g, s) => { for (const k of [-1, 1]) side(g, [[1.3, 0.8], [2.1, 0.98], [2.17, 0.95], [2.17, 0.8]], 0.08, mat(0xd8dde3), k * (s.W / 2 - 0.06)); },
  sideIntakes: (g, s) => { for (const k of [-1, 1]) B(g, 0.04, 0.24, 0.55, DARK, k * (s.W / 2 + 0.01), 0.62, 0.55); },
  roofScoop: (g, s, c) => B(g, 0.3, 0.16, 0.5, DARK, 0, c.top + 0.08, (c.z0 + c.z1) / 2 + 0.1),
  skirts: (g, s, c) => { for (const k of [-1, 1]) B(g, 0.05, c.r * 1.3, c.r * 2.3, c.body, k * (s.W / 2 - 0.04), c.r * 1.2, c.zr); },
  tubeTails: (g, s, c) => { for (const k of [-1, 1]) { const tt = new THREE.CylinderGeometry(0.05, 0.08, 0.3, 8); tt.rotateX(Math.PI / 2); add(g, tt, c.tail, k * (s.W / 2 - 0.25), c.top - 0.02, c.z1 + 0.1); } },
  cLine: (g, s) => { for (const k of [-1, 1]) { B(g, 0.03, 0.04, 1.0, CHROME, k * (s.W / 2 + 0.01), 0.85, -0.2); B(g, 0.03, 0.5, 0.04, CHROME, k * (s.W / 2 + 0.01), 0.62, -0.7); B(g, 0.03, 0.04, 0.6, CHROME, k * (s.W / 2 + 0.01), 0.38, -0.4); } },
  bonnetBulge: (g, s) => blob(g, 0.3, 0.08, 0.9, g.userData.bodyMat, 0, yAt(s.b, -1.0), -1.0),
  eyebrows: (g, s, c) => { for (const k of [-1, 1]) for (const z of [c.zf, c.zr]) B(g, 0.05, 0.05, c.r * 2.2, c.body, k * (s.W / 2 + 0.02), c.r * 2.05, z); },
  gullDoors: (g, s, c) => { for (const k of [-1, 1]) B(g, 0.02, 0.02, 1.0, CHROME, k * 0.04, c.top + 0.035, (c.z0 + c.z1) / 2); },
  wireWheels: (g, s, c) => { for (const w of c.wheels) { const h = new THREE.CylinderGeometry(c.r * 0.7, c.r * 0.7, (s.wh[3] || 0.22) + 0.015, 14); h.rotateZ(Math.PI / 2); w.add(new THREE.Mesh(h, CHROME)); } },
  copper: (g, s) => { for (const k of [-1, 1]) B(g, 0.02, 0.03, s.L * 0.5, COPPER, k * (s.W / 2 + 0.01), 0.5, 0.3); B(g, 0.14, 0.08, 0.04, COPPER, 0, (s.gr ? s.gr[1] : 0.6) + 0.02, -s.L / 2 - 0.03); },
  louvers: (g, s) => { for (let i = 0; i < 5; i++) B(g, s.W * 0.4, 0.02, 0.06, DARK, 0, yAt(s.b, s.L / 2 - 0.3 - i * 0.09) + 0.01, s.L / 2 - 0.3 - i * 0.09); },
  dorsalFin: (g, s) => side(g, [[0.2, 1.4], [0.4, 1.62], [1.9, 0.95], [1.6, 0.95]], 0.05, g.userData.bodyMat),
};
const tailMatFor = (g) => g.userData.tailMat;

function buildGeneric(s, color) {
  const g = new THREE.Group();
  const body = mat(s.col ?? color), tail = tailMat();
  g.userData.bodyMat = body; g.userData.tailMat = tail;
  side(g, s.b, s.W, body);
  const top = s.g ? topOf(s.g) : { top: yAt(s.b, 0), z0: -0.5, z1: 0.5 };
  if (s.g) {
    const gw = s.gw ?? s.W - 0.16;
    side(g, s.g, gw, GLASS);
    if (!s.noRoof) B(g, gw + 0.04, 0.07, top.z1 - top.z0 + 0.12, s.roof != null ? mat(s.roof) : body, 0, top.top + 0.02, (top.z0 + top.z1) / 2);
    // montanti (danno la forma delle porte)
    if (!s.noRoof) for (const k of [-1, 1]) B(g, 0.02, top.top - yAt(s.b, (top.z0 + top.z1) / 2), 0.08, body, k * (gw / 2 + 0.005), (top.top + yAt(s.b, (top.z0 + top.z1) / 2)) / 2, (top.z0 + top.z1) / 2);
  }
  const [r, zf, zr, ww = 0.22, inset = 0.08, three] = s.wh;
  const wheels = [];
  for (const k of [-1, 1]) {
    if (three !== 'front') wheel(g, r, ww, k * (s.W / 2 - inset), zf, wheels);
    if (three !== 'rear') wheel(g, r, ww, k * (s.W / 2 - inset), zr, wheels);
  }
  if (three === 'front') wheel(g, r, ww, 0, zf, wheels);
  if (three === 'rear') wheel(g, r, ww, 0, zr, wheels);
  const ctx = { body, tail, wheels, r, zf, zr, ...top };
  lightsFront(g, s, ctx); lightsRear(g, s, ctx); grille(g, s);
  if (s.bp && s.bp !== 'none') {
    const bm = s.bp === 'chrome' ? CHROME : s.bp === 'black' ? PLASTIC : body;
    B(g, s.W + 0.04, 0.12, 0.12, bm, 0, 0.4, -s.L / 2 - 0.03); B(g, s.W + 0.04, 0.12, 0.12, bm, 0, 0.4, s.L / 2 + 0.03);
  }
  for (const x of s.x || []) if (EXTRAS[x]) EXTRAS[x](g, s, ctx);
  return finish(g, tail, wheels, top.top + 0.1);
}

// ---- forme speciali ----
const CUSTOM = {
  beetle(s, color) { // carrozzeria a cupola, parafanghi staccati, predellini
    const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
    B(g, 1.25, 0.3, 3.6, DARK, 0, 0.42, 0); // pianale
    blob(g, 0.68, 0.62, 1.95, body, 0, 0.6, 0.02, 14); // scocca a cupola
    blob(g, 0.6, 0.48, 0.95, GLASS, 0, 0.98, 0.15, 12);
    blob(g, 0.62, 0.42, 0.9, body, 0, 1.06, 0.15, 12, 0.8); // tetto sopra i vetri
    for (const k of [-1, 1]) {
      for (const z of [-1.25, 1.2]) blob(g, 0.24, 0.36, 0.62, body, k * 0.66, 0.5, z); // parafanghi tondi
      B(g, 0.22, 0.05, 1.5, DARK, k * 0.7, 0.33, 0); // predellini
      roundLight(g, 0.1, CHROME, k * 0.66, 0.72, -1.72); roundLight(g, 0.08, LIGHT, k * 0.66, 0.73, -1.74);
      roundLight(g, 0.07, tail, k * 0.66, 0.7, 1.75, 1);
      wheel(g, 0.31, 0.2, k * 0.66, -1.25, wheels); wheel(g, 0.31, 0.2, k * 0.66, 1.2, wheels);
    }
    B(g, 1.5, 0.07, 0.07, CHROME, 0, 0.36, -2.0); B(g, 1.5, 0.07, 0.07, CHROME, 0, 0.36, 2.0);
    for (let i = 0; i < 4; i++) B(g, 0.5, 0.02, 0.04, DARK, 0, 0.9 + i * 0.05, 1.82 - i * 0.05); // griglia motore
    return finish(g, tail, wheels, 1.5);
  },
  twocv(s, color) { // scocca stretta, parafanghi staccati, tetto di tela tondo, fari sui supporti
    const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
    side(g, [[-1.9, 0.35], [-1.9, 0.7], [-1.0, 0.95], [-0.6, 1.0], [1.4, 1.0], [1.9, 0.6], [1.9, 0.35]], 1.2, body); // cofano tondo e coda spiovente
    side(g, [[-0.65, 1.0], [-0.5, 1.45], [0.4, 1.58], [1.2, 1.3], [1.45, 1.0]], 1.12, GLASS);
    side(g, [[-0.45, 1.5], [-0.4, 1.6], [0.45, 1.62], [1.0, 1.42], [0.95, 1.35], [0.4, 1.56]], 1.16, TAN); // tetto di tela
    for (const k of [-1, 1]) {
      blob(g, 0.2, 0.32, 0.62, body, k * 0.68, 0.55, -1.15); blob(g, 0.2, 0.3, 0.6, body, k * 0.68, 0.52, 1.2);
      B(g, 0.03, 0.2, 0.03, DARK, k * 0.45, 0.95, -1.55); roundLight(g, 0.1, body, k * 0.45, 1.08, -1.6); roundLight(g, 0.08, LIGHT, k * 0.45, 1.08, -1.66);
      B(g, 0.08, 0.08, 0.04, tail, k * 0.55, 0.6, 1.9);
      wheel(g, 0.32, 0.14, k * 0.66, -1.2, wheels); wheel(g, 0.32, 0.14, k * 0.66, 1.18, wheels);
    }
    B(g, 0.6, 0.28, 0.04, DARK, 0, 0.75, -1.9); for (let i = 0; i < 3; i++) B(g, 0.6, 0.02, 0.05, CHROME, 0, 0.66 + i * 0.09, -1.92);
    B(g, 1.3, 0.06, 0.06, CHROME, 0, 0.42, -1.95); B(g, 1.3, 0.06, 0.06, CHROME, 0, 0.42, 1.95);
    return finish(g, tail, wheels, 1.62);
  },
  hvan(s, color) { // furgone di lamiera ondulata col muso tondo
    const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
    const rib = mat(new THREE.Color(color).multiplyScalar(0.72));
    side(g, [[-2.13, 0.36], [-2.13, 0.95], [-1.95, 1.2], [-1.7, 1.3], [-1.55, 2.05], [2.13, 2.08], [2.13, 0.36]], 1.99, body);
    B(g, 1.6, 0.55, 0.04, GLASS, 0, 1.6, -1.67).rotation.x = -0.12;
    for (const k of [-1, 1]) {
      for (let i = 0; i < 6; i++) B(g, 0.03, 0.05, 3.4, rib, k * 1.0, 0.65 + i * 0.22, 0.35); // nervature della lamiera
      B(g, 0.02, 0.4, 0.55, GLASS, k * 0.995, 1.55, -1.25);
      roundLight(g, 0.1, CHROME, k * 0.62, 0.95, -2.13); roundLight(g, 0.08, LIGHT, k * 0.62, 0.95, -2.15);
      B(g, 0.12, 0.16, 0.04, tail, k * 0.85, 0.75, 2.14);
      wheel(g, 0.33, 0.2, k * 0.9, -1.25, wheels); wheel(g, 0.33, 0.2, k * 0.9, 1.35, wheels);
    }
    for (let i = 0; i < 6; i++) B(g, 1.2, 0.03, 0.04, CHROME, 0, 0.72 + i * 0.045, -2.14); // calandra a righe
    B(g, 2.03, 0.1, 0.1, CHROME, 0, 0.4, -2.17);
    return finish(g, tail, wheels, 2.1);
  },
  routemaster(s) { // bus rosso a due piani: due file di finestrini, fascia bianca, piattaforma aperta dietro
    const g = new THREE.Group(), red = mat(0xc8102e), tail = tailMat(), wheels = [];
    const L = 8.4, W = 2.44;
    B(g, W, 1.45, L - 1.0, red, 0, 1.2, 0.5); // piano terra
    B(g, W, 1.35, L, red, 0, 2.7, 0); // piano di sopra
    blob(g, W / 2, 0.25, L / 2, red, 0, 3.37, 0, 14, 1.2); // tetto tondo
    B(g, W + 0.02, 0.12, L + 0.02, mat(0xf2ede4), 0, 2.02, 0); // fascia bianca
    for (const k of [-1, 1]) {
      for (let i = 0; i < 6; i++) { B(g, 0.02, 0.55, 1.0, GLASS, k * (W / 2 + 0.005), 2.75, -3.1 + i * 1.18); if (i < 5) B(g, 0.02, 0.6, 1.0, GLASS, k * (W / 2 + 0.005), 1.4, -2.3 + i * 1.18); }
      wheel(g, 0.5, 0.34, k * (W / 2 - 0.2), -2.8, wheels); wheel(g, 0.5, 0.34, k * (W / 2 - 0.2), 2.3, wheels);
      roundLight(g, 0.13, LIGHT, k * 0.85, 0.85, -L / 2 - 0.01);
      B(g, 0.14, 0.2, 0.04, tail, k * 1.05, 0.85, L / 2 + 0.01);
    }
    B(g, 1.3, 1.0, 0.9, red, -0.5, 0.95, -L / 2 + 0.45); // muso col motore e cabina a destra del guidatore
    B(g, 0.9, 0.7, 0.04, GLASS, 0.6, 1.5, -L / 2 + 0.02);
    B(g, 0.8, 0.55, 0.04, CHROME, -0.5, 0.95, -L / 2 - 0.01);
    for (let i = 0; i < 5; i++) B(g, 0.7, 0.03, 0.05, DARK, -0.5, 0.75 + i * 0.1, -L / 2 - 0.02);
    B(g, W - 0.1, 0.55, 0.04, GLASS, 0, 2.75, -L / 2 - 0.005); // finestre davanti di sopra
    B(g, 1.6, 0.24, 0.05, BLACK, 0, 2.2, -L / 2 - 0.02); B(g, 1.4, 0.14, 0.06, mat(0xffffff, { emissive: 0x555555 }), 0, 2.2, -L / 2 - 0.03); // cartello della linea
    B(g, 1.0, 1.5, 0.92, DARK, W / 2 - 0.49, 1.2, L / 2 - 0.43); // piattaforma aperta dietro
    B(g, 0.05, 1.5, 0.05, CHROME, W / 2 - 0.1, 1.2, L / 2 - 0.05);
    return finish(g, tail, wheels, 3.6);
  },
  atlantic(s, color) { // goccia con la cresta rivettata e parafanghi separati
    const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [];
    side(g, [[-2.35, 0.32], [-2.35, 0.72], [-1.0, 0.85], [-0.4, 1.25], [0.3, 1.32], [1.6, 0.85], [2.35, 0.5], [2.35, 0.32]], 1.3, body);
    side(g, [[-0.35, 0.95], [-0.2, 1.2], [0.4, 1.25], [0.85, 0.95]], 1.34, GLASS);
    side(g, [[-2.3, 0.75], [-1.0, 0.92], [0.3, 1.42], [1.8, 0.86], [2.35, 0.55], [2.3, 0.52], [1.6, 0.82], [0.3, 1.32], [-1.0, 0.85]], 0.06, CHROME); // cresta rivettata
    for (const k of [-1, 1]) {
      blob(g, 0.26, 0.38, 0.85, body, k * 0.74, 0.55, -1.4); blob(g, 0.26, 0.38, 0.85, body, k * 0.74, 0.55, 1.35);
      roundLight(g, 0.1, LIGHT, k * 0.5, 0.8, -2.0); roundLight(g, 0.05, tail, k * 0.5, 0.6, 2.32, 1);
      whitewall(g, 0.36, 0.2, k * 0.74, -1.4, wheels); whitewall(g, 0.36, 0.2, k * 0.74, 1.35, wheels);
    }
    const hs = blob(g, 0.22, 0.3, 0.04, CHROME, 0, 0.6, -2.36); hs.scale.z = 0.05;
    return finish(g, tail, wheels, 1.4);
  },
  vintage(s, color) { // auto d'epoca: cofano lungo, radiatore alto, parafanghi a ala, predellini, ruote a raggi
    const g = new THREE.Group(), body = mat(color), tail = tailMat(), wheels = [], v = s.v || {};
    const L = s.L, W = s.W, c2 = mat(v.color2 ?? 0x1a1a1a);
    B(g, 0.9, 0.62, L * 0.38, body, 0, 0.95, -L * 0.22); // cofano
    B(g, 0.95, 0.8, 0.12, v.open ? mat(0xb08d3c) : CHROME, 0, 1.05, -L * 0.42); // radiatore
    B(g, 0.8, 0.66, 0.13, DARK, 0, 1.05, -L * 0.42 - 0.01);
    B(g, 0.05, 0.16, 0.05, CHROME, 0, 1.52, -L * 0.42); // mascotte
    B(g, W - 0.2, 0.75, L * 0.46, body, 0, 1.0, L * 0.2); // abitacolo
    if (!v.open) { B(g, W - 0.25, 0.6, L * 0.4, GLASS, 0, 1.68, L * 0.2); B(g, W - 0.15, 0.08, L * 0.44, c2, 0, 2.02, L * 0.2); }
    else { B(g, W - 0.3, 0.05, L * 0.42, mat(0x5a3a28), 0, 1.38, L * 0.2); B(g, 0.9, 0.4, 0.04, GLASS, 0, 1.6, -L * 0.03); for (const z of [L * 0.12, L * 0.33]) B(g, W - 0.35, 0.4, 0.12, mat(0x6b3a2a), 0, 1.55, z); }
    for (const k of [-1, 1]) {
      side(g, [[-L / 2, 0.75], [-L * 0.42, 0.9], [-L * 0.25, 0.88], [-L * 0.15, 0.55], [L * 0.32, 0.55], [L * 0.4, 0.85], [L / 2, 0.72], [L / 2, 0.66], [L * 0.4, 0.78], [L * 0.32, 0.5], [-L * 0.15, 0.5], [-L * 0.25, 0.82], [-L / 2 + 0.05, 0.7]], 0.36, c2, k * (W / 2 - 0.1)); // parafanghi a ala e predellino
      roundLight(g, 0.15, v.open ? mat(0xb08d3c) : CHROME, k * 0.55, 1.15, -L * 0.43); roundLight(g, 0.12, LIGHT, k * 0.55, 1.15, -L * 0.44);
      B(g, 0.08, 0.1, 0.04, tail, k * 0.6, 0.85, L / 2 + 0.02);
      for (const z of [-L * 0.33, L * 0.36]) { const w = wheel(g, 0.42, 0.14, k * (W / 2 - 0.18), z, wheels); const h = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 14); h.rotateZ(Math.PI / 2); w.add(new THREE.Mesh(h, v.open ? mat(0xd9c38a) : CHROME)); }
    }
    if (v.open) { const p = makePerson(color, true, true); p.position.set(-0.3, 0.75, L * 0.12); g.add(p); }
    return finish(g, tail, wheels, v.open ? 1.6 : 2.06);
  },
};

export function buildWorldCar(id, color) {
  const s = WORLD_CARS[id];
  if (!s) return null;
  const g = s.custom ? CUSTOM[s.custom](s, s.col ?? color) : buildGeneric(s, color);
  return g;
}
