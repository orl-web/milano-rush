// Schermate Garage (modelli e potenziamenti) e Traguardi.
import { MODELS, UPGRADES, ACHIEVEMENTS, CLASS_NAMES, buildProfile, xpForLevel } from './progression.js';
import { VEHICLES, TEST_ALL } from './config.js';
import { COUNTRY_CARS } from './worldcars.js';

let country = 'all'; // filtro del garage per le auto: 'all' oppure il codice del paese

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = { car: '🚗', moto: '🏍️', onewheel: '🛹' };

// barra 0-100 di una statistica, confrontata con il massimo tra tutti i modelli dello stesso tipo
function bars(mode, p) {
  const all = Object.keys(MODELS[mode]).map((id) => buildProfile(mode, id));
  const mx = (k) => Math.max(...all.map((q) => q[k]));
  const rows = [['Velocità', p.maxSpeed / mx('maxSpeed')], ['Ripresa', p.accel / mx('accel')], ['Manovrabilità', p.turn / mx('turn')], ['Resistenza', (p.hp / p.damageTaken) / Math.max(...all.map((q) => q.hp / q.damageTaken))]];
  return rows.map(([n, v]) => `<div class="stat"><span>${n}</span><i><b style="width:${Math.round(Math.min(1, v) * 100)}%"></b></i></div>`).join('');
}

export function profileHeader(career) {
  const lv = career.level, xp = career.d.xp, a = xpForLevel(lv), b = xpForLevel(lv + 1);
  return `<span class="coins">💰 ${career.d.coins}</span><span class="lvl">Livello ${lv}</span><span class="xpbar"><b style="width:${Math.round(((xp - a) / (b - a)) * 100)}%"></b></span>`;
}

export function renderGarage(el, career, tab, onChange) {
  const d = career.d;
  const tabs = Object.keys(MODELS).map((m) => `<button class="tab ${m === tab ? 'sel' : ''}" data-tab="${m}">${ICON[m]} ${CLASS_NAMES[m]}</button>`).join('');
  const card = ([id, m]) => {
    const own = career.owns(tab, id), sel = d.sel[tab] === id, p = buildProfile(tab, id, d.upg[tab]);
    const locked = !TEST_ALL && career.level < m.level;
    const btn = sel ? '<button disabled>In uso</button>'
      : own ? `<button data-select="${id}">Usa</button>`
      : locked ? `<button disabled>🔒 Livello ${m.level}</button>`
      : `<button data-buy="${id}" ${d.coins < m.price ? 'disabled' : ''}>Compra 💰 ${m.price}</button>`;
    return `<div class="card ${sel ? 'sel' : ''}"><h4>${esc(m.name)}</h4><p>${esc(m.desc)}</p>${bars(tab, p)}<div class="kmh">${Math.round(p.maxSpeed * 3.6)} km/h · ${Math.round(p.hp)} pv</div>${btn}</div>`;
  };
  // auto: si possono vedere per paese (5 popolari + 5 di lusso per chi le produce, le più diffuse per gli altri)
  const cc = tab === 'car' && country !== 'all' ? COUNTRY_CARS[country] : null;
  const pick = (ids) => ids.filter((id) => MODELS.car[id]).map((id) => card([id, MODELS.car[id]])).join('');
  const models = cc
    ? `<h4 class="ctier">Le più famose</h4><div class="cards">${pick(cc.pop)}</div>${cc.lux ? `<h4 class="ctier">Lusso</h4><div class="cards">${pick(cc.lux)}</div>` : ''}`
    : `<div class="cards">${Object.entries(MODELS[tab]).map(card).join('')}</div>`;
  const opts = Object.entries(COUNTRY_CARS).map(([k, c]) => `<option value="${k}" ${k === country ? 'selected' : ''}>${c.flag} ${c.name}${c.lux ? '' : ' (le più diffuse)'}</option>`).join('');
  const filter = tab === 'car' ? `<label class="cfilter">Paese <select data-country><option value="all">Tutte le auto</option>${opts}</select></label>` : '';
  const ups = UPGRADES.map((u) => {
    const l = career.upgLevel(tab, u.id);
    const pips = [0, 1, 2].map((i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('');
    const btn = l >= 3 ? '<button disabled>Max</button>' : `<button data-up="${u.id}" ${d.coins < u.cost[l] ? 'disabled' : ''}>💰 ${u.cost[l]}</button>`;
    return `<div class="up"><div><b>${u.name}</b><small>${u.desc}</small></div><span class="pips">${pips}</span>${btn}</div>`;
  }).join('');
  el.innerHTML = `<div class="g-head"><h2>Garage</h2><div class="profile">${profileHeader(career)}</div><button data-close>Chiudi</button></div>
    <div class="tabs">${tabs}</div>
    <h3>Modelli ${filter}</h3>${models}
    <h3>Potenziamenti ${CLASS_NAMES[tab]} <small class="hint">valgono per tutti i modelli di questo tipo</small></h3><div class="ups">${ups}</div>`;
  const cs = el.querySelector('[data-country]');
  if (cs) cs.onchange = () => { country = cs.value; renderGarage(el, career, tab, onChange); };
  el.onclick = (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.close !== undefined) return onChange('close');
    if (t.dataset.tab) return renderGarage(el, career, t.dataset.tab, onChange);
    if (t.dataset.select) career.select(tab, t.dataset.select);
    if (t.dataset.buy) career.buy(tab, t.dataset.buy);
    if (t.dataset.up) career.upgrade(tab, t.dataset.up);
    onChange('change');
    renderGarage(el, career, tab, onChange);
  };
}

export function renderAchievements(el, career, onClose) {
  const d = career.d;
  const done = ACHIEVEMENTS.filter((a) => d.ach[a.id]).length;
  const s = d.stats;
  const statRows = [['Gare finite', s.races || 0], ['Vittorie', s.wins || 0], ['Podi', s.podiums || 0], ['Km percorsi', (s.km || 0).toFixed(1)], ['Velocità massima', `${Math.round(s.topSpeed || 0)} km/h`], ['Selettori usati', s.pads || 0], ['Colpi a segno', s.stuns || 0], ['Veicoli mandati fuori strada', s.knocks || 0]];
  el.innerHTML = `<div class="g-head"><h2>Traguardi ${done}/${ACHIEVEMENTS.length}</h2><div class="profile">${profileHeader(career)}</div><button data-close>Chiudi</button></div>
    <div class="achs">${ACHIEVEMENTS.map((a) => `<div class="ach ${d.ach[a.id] ? 'got' : ''}"><span class="ai">${a.icon}</span><div><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div><span class="ar">${d.ach[a.id] ? '✔' : `💰 ${a.reward}`}</span></div>`).join('')}</div>
    <h3>Statistiche</h3><div class="stats">${statRows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
  el.onclick = (e) => { if (e.target.closest('[data-close]')) onClose(); };
}

export function vehicleLabel(mode, prof) { return mode === 'foot' ? VEHICLES.foot.name : prof.modelName; }
