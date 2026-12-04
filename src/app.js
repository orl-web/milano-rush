// Parte "app": installazione sul dispositivo, gioco offline e salvataggi da spostare tra dispositivi.
const KEY = 'milanorush-progress-v1';
const MAP_CACHE = 'mr-map-v1';
const $ = (id) => document.getElementById(id);

function note(msg) { const n = $('app-note'); if (n) n.textContent = msg; }

export function setupApp(progress) {
  // il browser non cancella il salvataggio quando lo spazio scarseggia (se lo concede)
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---- service worker: il gioco funziona anche senza rete (solo nella versione pubblicata) ----
  const canOffline = import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext;
  if (canOffline) navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('service worker', e));

  // ---- installa come app ----
  let installEvt = null;
  const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('app-install').classList.remove('hidden'); });
  window.addEventListener('appinstalled', () => { $('app-install').classList.add('hidden'); note('App installata: la trovi tra le tue app.'); });
  if (!isStandalone && isIOS) $('app-install').classList.remove('hidden');
  $('app-install').onclick = async () => {
    if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('app-install').classList.add('hidden'); return; }
    if (isIOS) note('Su iPhone e iPad: tocca Condividi (il quadrato con la freccia) e poi «Aggiungi alla schermata Home».');
  };

  // ---- scarica tutta la mappa per giocare offline ----
  const dl = $('app-offline');
  if (!canOffline || !('caches' in window)) dl.classList.add('hidden');
  else {
    caches.open(MAP_CACHE).then(async (c) => { if ((await c.keys()).length > 2000) dl.textContent = '✅ Milano scaricata per l\'offline'; }).catch(() => {});
    dl.onclick = async () => {
      dl.disabled = true;
      try {
        const idx = await (await fetch('map/index.json')).json();
        const urls = ['map/index.json', 'map/graph.bin', 'map/tram.bin', 'map/signals.json', ...idx.keys.map((k) => `map/chunks/${k}.json`)];
        const cache = await caches.open(MAP_CACHE);
        let done = 0, i = 0;
        const worker = async () => {
          while (i < urls.length) {
            const u = new URL(urls[i++], location.href).href;
            if (!(await cache.match(u))) { const r = await fetch(u); if (r.ok) await cache.put(u, r); }
            done++;
            if (done % 20 === 0) dl.textContent = `📥 Scarico Milano… ${Math.round((done / urls.length) * 100)}%`;
          }
        };
        await Promise.all(Array.from({ length: 8 }, worker));
        dl.textContent = '✅ Milano scaricata per l\'offline';
        note('Ora puoi giocare anche senza connessione.');
      } catch (e) {
        dl.textContent = '📥 Riprova a scaricare Milano'; note('Download interrotto: controlla la connessione e riprova.');
      }
      dl.disabled = false;
    };
  }

  // ---- salvataggio: esporta e importa (per spostarlo su un altro dispositivo) ----
  $('save-export').onclick = () => {
    progress.save();
    const data = localStorage.getItem(KEY);
    if (!data) { note('Non c\'è ancora niente da salvare.'); return; }
    const file = { game: 'milano-rush', version: 1, savedAt: new Date().toISOString(), data: JSON.parse(data) };
    const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `milano-rush-salvataggio-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    note('Salvataggio scaricato. Aprilo con «Importa» sull\'altro dispositivo.');
  };
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json';
  $('save-import').onclick = () => { input.value = ''; input.click(); };
  input.onchange = async () => {
    const f = input.files && input.files[0]; if (!f) return;
    try {
      const file = JSON.parse(await f.text());
      if (file.game !== 'milano-rush' || !file.data || !Array.isArray(file.data.unlocked)) throw new Error('formato');
      const coins = file.data.coins ?? 0, races = file.data.unlocked.length;
      if (!confirm(`Importare questo salvataggio?\n${races} gare sbloccate, ${coins} monete.\nIl salvataggio attuale su questo dispositivo verrà sostituito.`)) return;
      progress.save = () => {}; // il gioco non deve riscriverci sopra prima di ricaricare
      localStorage.setItem(KEY, JSON.stringify(file.data));
      location.reload();
    } catch {
      note('Questo file non è un salvataggio di Milano Rush.');
    }
  };
}
