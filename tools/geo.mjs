// Proiezione condivisa: metri locali con origine nel centro della città scelta con --city
// (Milano: Piazza del Duomo; le città sono in tools/cities.mjs).
// x = est, z = sud (convenzione three.js: -z è il nord).
import { CITY } from './cities.mjs';
export { CITY };
export const ORIGIN = { lat: CITY.origin.lat, lon: CITY.origin.lon };
export const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
export const KZ = 111132;
export const CHUNK = 400; // lato di un chunk in metri

export const project = (lat, lon) => [
  Math.round((lon - ORIGIN.lon) * KX * 10) / 10,
  Math.round(-(lat - ORIGIN.lat) * KZ * 10) / 10,
];
export const chunkKey = (x, z) => `${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`;

// ---- strade ----
export const ROAD_CLASS = {
  motorway: 1, trunk: 2, primary: 3, secondary: 4, tertiary: 5, unclassified: 6, residential: 7,
  living_street: 8, service: 9, pedestrian: 10, footway: 11, cycleway: 12, path: 13, steps: 14, track: 15,
  motorway_link: 1, trunk_link: 2, primary_link: 3, secondary_link: 4, tertiary_link: 5, busway: 9, corridor: 11,
};
export const ROAD_WIDTH = { 1: 14, 2: 12, 3: 12, 4: 10, 5: 9, 6: 7, 7: 7, 8: 6, 9: 5, 10: 6, 11: 2.5, 12: 2.5, 13: 2, 14: 2.5, 15: 3 };
export const CAR_CLASSES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);

export function roadInfo(t) {
  const cls = ROAD_CLASS[t.highway];
  if (!cls) return null;
  // i passaggi sotto gli edifici (androni, portici) restano: sono strade vere che passano sotto un palazzo
  const passage = t.tunnel === 'building_passage' || t.tunnel === 'covered' || (t.covered === 'yes' && !(t.tunnel && t.tunnel !== 'no'));
  if (t.tunnel && t.tunnel !== 'no' && !passage) return null;
  if (t.layer && Number(t.layer) < 0) return null;
  if (t.area === 'yes') return null;
  let w = ROAD_WIDTH[cls];
  const lanes = parseFloat(t.lanes);
  if (lanes > 0 && cls <= 9) w = Math.max(w, Math.min(lanes * 3.3 + 1, 24));
  if (t.width && parseFloat(t.width) > 0) w = Math.min(Math.max(parseFloat(t.width), 1.5), 30);
  let car = CAR_CLASSES.has(cls);
  if (t.access === 'no' || t.access === 'private' || t.motor_vehicle === 'no' || t.motorcar === 'no') car = false;
  if (t.service === 'parking_aisle' || t.service === 'driveway') car = car && true;
  let foot = cls !== 1 && cls !== 2 && t.foot !== 'no';
  let oneway = 0;
  if (t.oneway === 'yes' || t.oneway === '1' || t.oneway === 'true' || t.junction === 'roundabout' || cls === 1) oneway = 1;
  if (t.oneway === '-1' || t.oneway === 'reverse') oneway = -1;
  if (t.oneway === 'no') oneway = 0;
  const tram = t.railway === 'tram' || t['embedded_rails'] === 'tram';
  return { cls, w: Math.round(w * 10) / 10, car, foot, oneway, tram, bridge: !!(t.bridge && t.bridge !== 'no'), passage, surf: surfaceCode(t.surface, cls) };
}

// ---- edifici ----
const DEFAULT_H = {
  house: 9, detached: 8, residential: 18, apartments: 21, yes: 15, commercial: 18, retail: 8, office: 24,
  industrial: 10, warehouse: 9, church: 24, cathedral: 45, chapel: 10, garage: 3, garages: 3, roof: 5, shed: 3,
  school: 14, university: 18, hospital: 20, train_station: 18, hotel: 24, public: 18, civic: 16, kiosk: 3,
  construction: 10, service: 5, hut: 3, carport: 3, greenhouse: 4, stadium: 30, sports_hall: 12,
};
const MAX_H = CITY.maxHeight || 220; // altezza massima di un edificio (m), si può cambiare per città
export function buildingHeight(t, id) {
  let h = parseFloat(t.height);
  if (!(h > 0)) {
    const lv = parseFloat(t['building:levels']);
    if (lv > 0) h = lv * 3.2 + (parseFloat(t['roof:levels']) > 0 ? 2 : 1);
  }
  if (!(h > 0)) {
    const b = t.building || t['building:part'] || 'yes';
    h = DEFAULT_H[b] ?? 15;
    h += ((id * 2654435761) % 7) - 3; // piccola variazione deterministica
  }
  let min = parseFloat(t.min_height);
  if (!(min > 0)) { const ml = parseFloat(t['building:min_level']); min = ml > 0 ? ml * 3.2 : 0; }
  return [Math.round(Math.min(Math.max(h, 2.5), MAX_H) * 10) / 10, Math.round(min * 10) / 10];
}

// ---- aree e linee ----
// tipi area: 1 verde/parco, 2 acqua, 3 piazza pedonale, 4 bosco, 5 campo sportivo, 6 parcheggio, 7 ferrovia, 8 cimitero, 9 cantiere
export function areaKind(t) {
  if (t.natural === 'water' || t.waterway === 'riverbank') return 2;
  if (t.leisure === 'park' || t.leisure === 'garden' || t.leisure === 'playground' || t.landuse === 'grass' || t.landuse === 'meadow' ||
    t.landuse === 'village_green' || t.landuse === 'recreation_ground' || t.natural === 'grassland' || t.landuse === 'flowerbed') return 1;
  if (t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'scrub') return 4;
  if (t.leisure === 'pitch' || t.leisure === 'stadium' || t.leisure === 'sports_centre' || t.leisure === 'track') return 5;
  if (t.amenity === 'parking') return 6;
  if (t.landuse === 'railway') return 7;
  if (t.landuse === 'cemetery') return 8;
  if (t.landuse === 'construction') return 9;
  if (t.place === 'square' || (t.highway === 'pedestrian' && (t.area === 'yes' || t.type === 'multipolygon'))) return 3;
  return 0;
}
// tipi linea: 1 canale/naviglio, 2 fiume/roggia, 3 binari tram, 4 ferrovia, 5 muro, 6 recinzione
export function lineKind(t) {
  if (t.waterway === 'canal') return [1, parseFloat(t.width) > 0 ? parseFloat(t.width) : 12];
  if (t.waterway === 'river' || t.waterway === 'stream') return [2, parseFloat(t.width) > 0 ? parseFloat(t.width) : 5];
  if (t.railway === 'tram') return [3, 1.5];
  if ((t.railway === 'rail' || t.railway === 'light_rail' || t.railway === 'narrow_gauge') && !(t.tunnel && t.tunnel !== 'no')) return [4, 4];
  if (t.barrier === 'wall' || t.barrier === 'city_wall' || t.barrier === 'retaining_wall') return [5, 0.4];
  if (t.barrier === 'fence') return [6, 0.15];
  return null;
}

// superficie stradale: 0 asfalto, 1 lastre/autobloccanti, 2 pavé (sett, ciottoli), 3 sterrato/ghiaia, 4 erba, 5 legno/metallo
export function surfaceCode(s, cls) {
  if (!s) return cls === 13 || cls === 15 ? 3 : 0;
  if (/^(asphalt|concrete|chipseal)$/.test(s)) return 0;
  if (/^(paving_stones|concrete:plates|concrete:lanes|tiles|bricks|paved)$/.test(s)) return 1;
  if (/^(sett|cobblestone|unhewn_cobblestone|cobblestone:flattened|stone)$/.test(s)) return 2;
  if (/^(gravel|fine_gravel|compacted|dirt|ground|unpaved|pebblestone|earth|mud|sand|rock)$/.test(s)) return 3;
  if (/^(grass|grass_paver|artificial_turf)$/.test(s)) return 4;
  if (/^(wood|metal|metal_grid)$/.test(s)) return 5;
  return 0;
}

// ---- zone della mappa ----
// ZONA INTERNA: il rettangolo della città (per Milano il Comune), con tutti i dettagli.
// ZONA ESTERNA: intorno, alleggerita (vedi tools/lighten.mjs). Per Milano è l'hinterland in un cerchio di 40 km dal Duomo,
// per altre città può essere un rettangolo oppure mancare del tutto.
export const INNER = CITY.inner;
export const MILANO = INNER; // nome storico, usato ancora in alcuni script
export const RADIUS = CITY.outer && CITY.outer.circle ? CITY.outer.circle : 0; // metri dall'origine (solo zona a cerchio)
// AREA: rettangolo che contiene tutto quello che si importa
export const AREA = RADIUS
  ? { s: ORIGIN.lat - RADIUS / KZ, n: ORIGIN.lat + RADIUS / KZ, w: ORIGIN.lon - RADIUS / KX, e: ORIGIN.lon + RADIUS / KX }
  : { ...(CITY.outer && CITY.outer.rect ? CITY.outer.rect : INNER) };
export const HAS_OUTER = !!CITY.outer;
export const insideInner = (lat, lon) => lat >= INNER.s && lat <= INNER.n && lon >= INNER.w && lon <= INNER.e;
export const insideMilano = insideInner;
// dentro la zona importata (interna + esterna)
export const insideArea = (lat, lon) => {
  if (RADIUS) {
    const dx = (lon - ORIGIN.lon) * KX, dz = (lat - ORIGIN.lat) * KZ;
    return dx * dx + dz * dz <= RADIUS * RADIUS;
  }
  return lat >= AREA.s && lat <= AREA.n && lon >= AREA.w && lon <= AREA.e;
};
export const insideCircle = insideArea; // nome storico
export const GRID = CITY.grid || 16; // tessere GRID×GRID sul rettangolo AREA (vedi extract-milano.mjs)
