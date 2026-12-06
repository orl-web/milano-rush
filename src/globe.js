// Mappamondo low-poly a spicchi (icosaedro a facce piatte) per scegliere la città di partenza.
// Si gira trascinando; si sceglie toccando il segnaposto o con i pulsanti sotto (tastiera e controller).
// Ha un suo piccolo renderer, creato all'apertura e liberato alla chiusura.
import * as THREE from 'three';

export const CITIES = [
  { id: 'milano', name: 'Milano', flag: '🇮🇹', lat: 45.464, lon: 9.19, ready: true },
  { id: 'barcellona', name: 'Barcellona', flag: '🇪🇸', lat: 41.389, lon: 2.17, ready: false },
];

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

export function openGlobe(currentId, onPick) {
  const wrap = document.createElement('div'); wrap.id = 'globe-screen'; wrap.className = 'screen';
  wrap.innerHTML = `<div class="panel globe-panel"><div class="map-head"><h2>Scegli la città</h2><button data-close>Chiudi</button></div>
    <canvas id="globe-canvas"></canvas>
    <div class="row globe-cities">${CITIES.map((c) => `<button data-city="${c.id}" ${c.ready ? '' : 'disabled'} class="${c.id === currentId ? 'sel' : ''}">${c.flag} ${c.name}<small>${c.ready ? 'disponibile' : 'in arrivo'}</small></button>`).join('')}</div>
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
  let raf = 0, last = performance.now();
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (auto && !drag) rotY += dt * 0.15;
    globe.rotation.set(rotX, rotY, 0, 'XYZ');
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * renderer.getPixelRatio()) || cv.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    for (const p of pins) p.scale.setScalar(1 + Math.sin(now / 300) * 0.15);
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
