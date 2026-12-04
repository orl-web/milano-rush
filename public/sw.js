// Service worker di Milano Rush: tiene in memoria il gioco e i quartieri già visti,
// così si gioca anche senza connessione.
const APP_CACHE = 'mr-app-v1';
const MAP_CACHE = 'mr-map-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== APP_CACHE && k !== MAP_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // pagina: prima la rete (così arrivano gli aggiornamenti), poi la copia salvata
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(APP_CACHE).then((c) => c.put('./index.html', copy)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  // mappa e file del gioco: prima la copia salvata, altrimenti rete (e la salva)
  const cacheName = url.pathname.includes('/map/') ? MAP_CACHE : APP_CACHE;
  e.respondWith(caches.open(cacheName).then(async (c) => {
    const hit = await c.match(req);
    if (hit) return hit;
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  }));
});
