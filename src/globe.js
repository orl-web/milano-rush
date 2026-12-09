// Mappamondo low-poly a spicchi (icosaedro a facce piatte) per scegliere la città di partenza.
// Si gira trascinando; si sceglie toccando il segnaposto o con i pulsanti sotto (tastiera e controller).
// Ha un suo piccolo renderer, creato all'apertura e liberato alla chiusura.
import * as THREE from 'three';
import { CITIES as CFG } from './config.js';
import { CAPITALS } from './capitals.js';

// città principali del mondo: si possono scegliere quelle che hanno i dati della mappa (le altre sono «in arrivo»)
export const CITIES = [
  { id: 'milano', name: 'Milano', flag: '🇮🇹', lat: 45.464, lon: 9.19 },
  { id: 'barcellona', name: 'Barcellona', flag: '🇪🇸', lat: 41.389, lon: 2.17 },
  { id: 'newyork', name: 'New York', flag: '🇺🇸', lat: 40.758, lon: -73.986 },
  { id: 'roma', name: 'Roma', flag: '🇮🇹', lat: 41.902, lon: 12.496 },
  { id: 'parigi', name: 'Parigi', flag: '🇫🇷', lat: 48.857, lon: 2.352 },
  { id: 'londra', name: 'Londra', flag: '🇬🇧', lat: 51.507, lon: -0.128 },
  { id: 'madrid', name: 'Madrid', flag: '🇪🇸', lat: 40.417, lon: -3.704 },
  { id: 'berlino', name: 'Berlino', flag: '🇩🇪', lat: 52.52, lon: 13.405 },
  { id: 'amsterdam', name: 'Amsterdam', flag: '🇳🇱', lat: 52.37, lon: 4.895 },
  { id: 'istanbul', name: 'Istanbul', flag: '🇹🇷', lat: 41.008, lon: 28.978 },
  { id: 'mosca', name: 'Mosca', flag: '🇷🇺', lat: 55.756, lon: 37.617 },
  { id: 'cairo', name: 'Il Cairo', flag: '🇪🇬', lat: 30.044, lon: 31.236 },
  { id: 'dubai', name: 'Dubai', flag: '🇦🇪', lat: 25.205, lon: 55.271 },
  { id: 'mumbai', name: 'Mumbai', flag: '🇮🇳', lat: 19.076, lon: 72.878 },
  { id: 'pechino', name: 'Pechino', flag: '🇨🇳', lat: 39.904, lon: 116.407 },
  { id: 'tokyo', name: 'Tokyo', flag: '🇯🇵', lat: 35.676, lon: 139.65 },
  { id: 'singapore', name: 'Singapore', flag: '🇸🇬', lat: 1.352, lon: 103.82 },
  { id: 'sydney', name: 'Sydney', flag: '🇦🇺', lat: -33.869, lon: 151.209 },
  { id: 'losangeles', name: 'Los Angeles', flag: '🇺🇸', lat: 34.052, lon: -118.244 },
  { id: 'messico', name: 'Città del Messico', flag: '🇲🇽', lat: 19.433, lon: -99.133 },
  { id: 'toronto', name: 'Toronto', flag: '🇨🇦', lat: 43.653, lon: -79.383 },
  { id: 'saopaulo', name: 'San Paolo', flag: '🇧🇷', lat: -23.551, lon: -46.633 },
  { id: 'buenosaires', name: 'Buenos Aires', flag: '🇦🇷', lat: -34.604, lon: -58.382 },
  { id: 'capetown', name: 'Città del Capo', flag: '🇿🇦', lat: -33.925, lon: 18.424 },
];
// le capitali UE (solo il centro) che non sono già nell'elenco
for (const [id, c] of Object.entries(CAPITALS)) if (!CITIES.some((x) => x.id === id)) CITIES.push({ id, name: c.name, flag: c.flag, lat: c.origin[0], lon: c.origin[1] });
for (const c of CITIES) c.ready = c.id === 'milano';
// controlla quali città hanno i dati pronti (la cartella della mappa esiste)
async function checkReady() {
  await Promise.all(CITIES.filter((c) => CFG[c.id] && c.id !== 'milano').map(async (c) => {
    try { const r = await fetch(CFG[c.id].base + 'index.json', { method: 'HEAD' }); c.ready = r.ok && (r.headers.get('content-type') || '').includes('json'); } catch { c.ready = false; }
  }));
}
// etichetta col nome della città (piccolo sprite che guarda sempre la camera)
function label(text, ready) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 30px system-ui'; const w = Math.min(250, x.measureText(text).width + 24);
  x.fillStyle = ready ? 'rgba(255,209,102,.95)' : 'rgba(20,24,32,.75)'; x.beginPath(); x.roundRect(128 - w / 2, 8, w, 46, 14); x.fill();
  x.fillStyle = ready ? '#111' : '#e8ecf2'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: true, transparent: true }));
  s.scale.set(0.42, 0.105, 1); return s;
}

// contorni molto semplificati dei continenti [lon, lat] (solo per colorare gli spicchi)
const LAND = [
  [[-168, 65], [-140, 70], [-95, 72], [-80, 63], [-60, 55], [-65, 45], [-80, 30], [-97, 25], [-105, 20], [-90, 15], [-80, 8], [-100, 18], [-117, 32], [-125, 48], [-135, 58], [-165, 60]],
  [[-50, 60], [-20, 70], [-30, 82], [-60, 80], [-73, 77]],
  [[-80, 10], [-60, 10], [-35, -5], [-40, -22], [-58, -38], [-68, -55], [-75, -50], [-72, -20], [-81, -5]],
  [[-10, 36], [-9, 44], [-2, 48], [5, 52], [10, 58], [5, 62], [20, 70], [30, 70], [40, 65], [40, 45], [28, 41], [22, 36], [10, 38], [3, 42]],
  [[-6, 50], [2, 51], [-2, 58], [-6, 57]],
  [[-17, 15], [-17, 22], [-10, 32], [10, 37], [32, 32], [43, 12], [51, 11], [40, -15], [32, -28], [20, -35], [12, -17], [9, 4], [-8, 4]],
  [[40, 45], [40, 65], [60, 70], [100, 78], [140, 72], [170, 68], [180, 65], [160, 58], [140, 50], [130, 35], [122, 25], [110, 20], [105, 10], [100, 2], [95, 15], [80, 8], [72, 20], [60, 25], [48, 30], [35, 35]],
  [[35, 30], [45, 12], [55, 17], [57, 25], [48, 30]],
  [[113, -22], [130, -12], [142, -11], [153, -27], [146, -39], [135, -35], [115, -35]],
  [[130, 31], [141, 35], [145, 44], [140, 40]],
  [[95, 5], [120, -5], [140, -4], [150, -8], [120, -10], [105, -7]],
];
function inPoly(x, y, p) { let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; }
const isLand = (lon, lat) => lat < -68 || LAND.some((p) => inPoly(lon, lat, p));
const toXYZ = (lat, lon, r = 1) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return new THREE.Vector3(r * Math.cos(a) * Math.cos(b), r * Math.sin(a), -r * Math.cos(a) * Math.sin(b)); };

export async function openGlobe(currentId, onPick) {
  await checkReady();
  const wrap = document.createElement('div'); wrap.id = 'globe-screen'; wrap.className = 'screen';
  wrap.innerHTML = `<div class="panel globe-panel"><div class="map-head"><h2>Scegli la città</h2><button data-close>Chiudi</button></div>
    <canvas id="globe-canvas"></canvas>
    <div class="row globe-cities">${CITIES.filter((c) => c.ready || CFG[c.id]).map((c) => `<button data-city="${c.id}" ${c.ready ? '' : 'disabled'} class="${c.id === currentId ? 'sel' : ''}">${c.flag} ${c.name}<small>${c.ready ? 'disponibile' : 'in arrivo'}</small></button>`).join('')}</div>
    <p class="hint">Trascina per girare il mappamondo, tocca un segnaposto o un pulsante.</p></div>`;
  document.body.appendChild(wrap);
  const cv = wrap.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  cam.position.set(0, 0, 4.2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
  const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(3, 2, 4); scene.add(dl);
  // spicchi: ogni faccia dell'icosaedro è terra (verde) o mare (blu), con piccole variazioni di tono
  const geo = new THREE.IcosahedronGeometry(1, 4).toNonIndexed();
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), v = new THREE.Vector3();
  for (let f = 0; f < pos.count; f += 3) {
    v.set(0, 0, 0); for (let k = 0; k < 3; k++) v.add(new THREE.Vector3().fromBufferAttribute(pos, f + k));
    v.normalize();
    const lat = Math.asin(v.y) * 180 / Math.PI, lon = Math.atan2(-v.z, v.x) * 180 / Math.PI;
    const land = isLand(lon, lat), j = ((f * 2654435761) >>> 0) % 7 / 60;
    if (lat < -68 || lat > 78) c.setRGB(0.92 - j, 0.94 - j, 0.97 - j); else if (land) c.setRGB(0.33 + j, 0.62 + j, 0.32); else c.setRGB(0.13, 0.36 + j, 0.62 + j);
    for (let k = 0; k < 3; k++) { col[(f + k) * 3] = c.r; col[(f + k) * 3 + 1] = c.g; col[(f + k) * 3 + 2] = c.b; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const globe = new THREE.Group(); scene.add(globe);
  globe.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  // segnaposto delle città
  const pins = [];
  for (const city of CITIES) {
    const p = toXYZ(city.lat, city.lon, 1);
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 8), new THREE.MeshBasicMaterial({ color: city.ready ? 0xffd166 : 0x9aa3ad }));
    pin.position.copy(p.clone().multiplyScalar(1.06)); pin.lookAt(p.clone().multiplyScalar(2)); pin.rotateX(-Math.PI / 2);
    pin.userData.city = city; globe.add(pin); pins.push(pin);
    const lb = label(city.name, city.ready); lb.position.copy(p.clone().multiplyScalar(1.2)); lb.userData.city = city; globe.add(lb); pins.push(lb);
  }
  // gira il mappamondo per mettere davanti la città scelta
  const sel = CITIES.find((x) => x.id === currentId) || CITIES[0];
  let rotY = -(sel.lon * Math.PI / 180) - Math.PI / 2, rotX = sel.lat * Math.PI / 180 * 0.8, auto = true;
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, rx: rotX, ry: rotY, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; auto = false; } rotY = drag.ry + dx * 0.008; rotX = Math.max(-1.2, Math.min(1.2, drag.rx + dy * 0.008)); });
  cv.addEventListener('pointerup', (e) => {
    const was = drag; drag = null;
    if (!was || was.moved) return;
    const r = cv.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
    const hit = ray.intersectObjects(pins)[0];
    if (hit) choose(hit.object.userData.city);
  });
  let raf = 0, last = performance.now(); const tmpV = new THREE.Vector3();
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (auto && !drag) rotY += dt * 0.15;
    globe.rotation.set(rotX, rotY, 0, 'XYZ');
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * renderer.getPixelRatio()) || cv.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    for (const p of pins) { if (p.isMesh) p.scale.setScalar(1 + Math.sin(now / 300) * 0.15); else { p.getWorldPosition(tmpV); p.visible = tmpV.z > 0.25; } }
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(loop);
  function close() {
    cancelAnimationFrame(raf);
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    renderer.dispose(); wrap.remove();
  }
  function choose(city) { if (!city.ready) return; close(); onPick(city); }
  wrap.querySelector('[data-close]').onclick = close;
  for (const b of wrap.querySelectorAll('[data-city]')) b.onclick = () => choose(CITIES.find((x) => x.id === b.dataset.city));
  return { close, el: wrap };
}
