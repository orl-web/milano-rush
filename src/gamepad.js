// Controller (Xbox, PlayStation, generici con mappatura "standard" del browser).
// In gara: grilletti gas/freno analogici, levetta o croce per sterzare.
// Nei menu: croce o levetta spostano la selezione, A conferma, B torna indietro.

const DEAD = 0.18;
// pulsanti della mappatura standard
export const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class Pads {
  constructor() {
    this.state = { steer: 0, throttle: 0, brake: 0, handbrake: false, sprint: false };
    this.down = new Set(); // pulsanti tenuti premuti adesso
    this.pressed = new Set(); // premuti in questo frame
    this.connected = false;
    this.active = false; // l'ultimo input è arrivato dal controller
    this.name = '';
    this.repeat = { dir: null, t: 0 };
    this.pad = null;
    window.addEventListener('gamepadconnected', (e) => { this.name = e.gamepad.id; this.onConnect && this.onConnect(true, e.gamepad.id); });
    window.addEventListener('gamepaddisconnected', () => { this.onConnect && this.onConnect(false, ''); });
    // tastiera, mouse o tocco: il controller non è più "attivo" (sparisce l'evidenziazione nei menu)
    const off = () => { if (this.active) { this.active = false; this.onActive && this.onActive(false); } };
    window.addEventListener('mousemove', off); window.addEventListener('keydown', off); window.addEventListener('pointerdown', off);
  }

  poll(dt) {
    this.pressed.clear();
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const g of list) if (g && g.connected) { pad = g; break; }
    this.pad = pad; this.connected = !!pad;
    const s = this.state;
    if (!pad) { this.down.clear(); s.steer = s.throttle = s.brake = 0; s.handbrake = s.sprint = false; return; }
    const btn = (i) => pad.buttons[i] || { pressed: false, value: 0 };
    const now = new Set();
    for (let i = 0; i < pad.buttons.length; i++) if (btn(i).pressed) now.add(i);
    for (const i of now) if (!this.down.has(i)) this.pressed.add(i);
    this.down = now;
    let ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (Math.abs(ax) < DEAD) ax = 0; else ax = Math.sign(ax) * (Math.abs(ax) - DEAD) / (1 - DEAD);
    if (Math.abs(ay) < DEAD) ay = 0;
    const dpadX = (now.has(B.RIGHT) ? 1 : 0) - (now.has(B.LEFT) ? 1 : 0);
    // curva leggermente progressiva: piccoli movimenti = piccole correzioni
    s.steer = dpadX || Math.sign(ax) * Math.pow(Math.abs(ax), 1.4);
    s.throttle = Math.max(btn(B.RT).value, now.has(B.RT) ? 1 : 0);
    s.brake = Math.max(btn(B.LT).value, now.has(B.LT) ? 1 : 0);
    if (s.throttle < 0.05) s.throttle = 0;
    if (s.brake < 0.05) s.brake = 0;
    s.handbrake = now.has(B.A) || now.has(B.RB);
    s.sprint = now.has(B.X) || now.has(B.L3);
    if (now.size || ax || ay) { if (!this.active) { this.active = true; this.onActive && this.onActive(true); } }

    // direzione per i menu, con ripetizione se la tieni premuta
    let dir = null;
    if (now.has(B.UP) || ay < -0.6) dir = 'up';
    else if (now.has(B.DOWN) || ay > 0.6) dir = 'down';
    else if (now.has(B.LEFT) || (pad.axes[0] || 0) < -0.6) dir = 'left';
    else if (now.has(B.RIGHT) || (pad.axes[0] || 0) > 0.6) dir = 'right';
    this.navDir = null;
    if (dir !== this.repeat.dir) { this.repeat = { dir, t: 0.4 }; this.navDir = dir; }
    else if (dir) { this.repeat.t -= dt; if (this.repeat.t <= 0) { this.repeat.t = 0.12; this.navDir = dir; } }
  }

  hit(b) { return this.pressed.has(b); }

  // schermo diviso: stato di ogni controller collegato (0 = il primo, 1 = il secondo, ...)
  pollSlots() {
    const list = navigator.getGamepads ? [...navigator.getGamepads()].filter((g) => g && g.connected) : [];
    this.slotsPrev = this.slotsPrev || [];
    this.slots = list.map((pad, i) => {
      const btn = (k) => pad.buttons[k] || { pressed: false, value: 0 };
      const now = new Set(); for (let k = 0; k < pad.buttons.length; k++) if (btn(k).pressed) now.add(k);
      const prev = this.slotsPrev[i] || new Set(), pressed = new Set([...now].filter((k) => !prev.has(k)));
      this.slotsPrev[i] = now;
      let ax = pad.axes[0] || 0; ax = Math.abs(ax) < DEAD ? 0 : Math.sign(ax) * (Math.abs(ax) - DEAD) / (1 - DEAD);
      const dpadX = (now.has(B.RIGHT) ? 1 : 0) - (now.has(B.LEFT) ? 1 : 0);
      const thr = Math.max(btn(B.RT).value, now.has(B.RT) ? 1 : 0), brk = Math.max(btn(B.LT).value, now.has(B.LT) ? 1 : 0);
      return { steer: dpadX || Math.sign(ax) * Math.pow(Math.abs(ax), 1.4), throttle: thr < 0.05 ? 0 : thr, brake: brk < 0.05 ? 0 : brk, handbrake: now.has(B.A) || now.has(B.RB), sprint: now.has(B.X) || now.has(B.L3), hit: (k) => pressed.has(k) };
    });
    this.slotsPrev.length = list.length;
    return this.slots;
  }

  // vibrazione (se il browser e il controller la supportano)
  rumble(strong, weak = strong, ms = 120) {
    const a = this.pad && this.pad.vibrationActuator;
    if (!a || !this.active) return;
    try { a.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }); } catch { /* non supportata */ }
  }
}

// ---- navigazione dei menu con il controller ----
const FOCUSABLE = 'button:not([disabled]), select, summary';

function visibleScreen() {
  // la schermata più in alto tra quelle visibili (garage e traguardi sopra al menu)
  const order = ['pause', 'results', 'mapscreen', 'globe-screen', 'garage', 'achscreen', 'menu'];
  for (const id of order) { const el = document.getElementById(id); if (el && !el.classList.contains('hidden')) return el; }
  return null;
}

export function menuNav(pads, onBack) {
  const screen = visibleScreen();
  const cur = document.querySelector('.gp-focus');
  if (!screen) { if (cur) cur.classList.remove('gp-focus'); return false; }
  const items = [...screen.querySelectorAll(FOCUSABLE)].filter((e) => e.offsetParent !== null);
  if (!items.length) return true;
  let f = cur && screen.contains(cur) && items.includes(cur) ? cur : null;
  const setF = (el) => {
    if (cur && cur !== el) cur.classList.remove('gp-focus');
    if (pads.active) el.classList.add('gp-focus'); else el.classList.remove('gp-focus');
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    f = el;
  };
  if (!f) { const pref = screen.querySelector('button.big:not([disabled]), .tab.sel') || items[0]; if (pads.active) setF(pref); f = pref; }
  else if (pads.active && !f.classList.contains('gp-focus')) f.classList.add('gp-focus');
  else if (!pads.active) f.classList.remove('gp-focus');

  const dir = pads.navDir;
  // nelle tendine sinistra/destra cambiano il valore
  if (f.tagName === 'SELECT' && (dir === 'left' || dir === 'right')) {
    const n = f.options.length; f.selectedIndex = (f.selectedIndex + (dir === 'right' ? 1 : n - 1)) % n;
    f.dispatchEvent(new Event('change'));
  } else if (dir) {
    const next = nearest(f, items, dir);
    if (next) setF(next);
  }
  if (pads.hit(B.A)) {
    if (f.tagName === 'SELECT') { f.selectedIndex = (f.selectedIndex + 1) % f.options.length; f.dispatchEvent(new Event('change')); }
    else if (f.id === 'citymap') { /* la mappa si scorre con su/giù: A non fa niente */ }
    else f.click();
  }
  if (pads.hit(B.B)) onBack(screen.id);
  return true;
}

// elemento più vicino nella direzione scelta (navigazione "spaziale")
function nearest(from, items, dir) {
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestD = Infinity;
  for (const el of items) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    let main, side;
    if (dir === 'up') { if (b.bottom > a.top + 4) continue; main = -dy; side = Math.abs(dx); }
    else if (dir === 'down') { if (b.top < a.bottom - 4) continue; main = dy; side = Math.abs(dx); }
    else if (dir === 'left') { if (b.right > a.left + 4) continue; main = -dx; side = Math.abs(dy); }
    else { if (b.left < a.right - 4) continue; main = dx; side = Math.abs(dy); }
    const d = main + side * 2.5;
    if (d < bestD) { bestD = d; best = el; }
  }
  return best;
}
