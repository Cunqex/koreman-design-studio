// Lokale opslag: alles staat in de browser (localStorage + IndexedDB). Later te vervangen door een database.
import { defaultLibrary } from './color.js';

const P = 'kds:';
const get = (k, d) => { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { console.warn('opslag vol', e); } };

/* ---------- IndexedDB voor afbeeldingen (geüploade ontwerpen en ruimtes) ---------- */
let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open('kds', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('img');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('img', mode), q = fn(t.objectStore('img')); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); }); };
export const img = {
  put: (k, dataUrl) => tx('readwrite', s => s.put(dataUrl, k)),
  get: k => tx('readonly', s => s.get(k)),
  del: k => tx('readwrite', s => s.delete(k)),
  all: async () => { const d = await db(); return new Promise(res => { const out = {}, c = d.transaction('img').objectStore('img').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } else res(out); }; }); },
};

/* ---------- Ontwerpen ---------- */
const A = 'assets/designs/';
const photo = (i, name, cm, zones, o = {}) => ({ id: 'd' + i, name, collection: 'Atelier', cm, zones: zones.map((hex, k) => ({ hex, name: k ? 'Vlak ' + (k + 1) : 'Grond' })),
  vorm: `${A}d${i}-vorm.webp`, tex: `${A}d${i}-textuur.jpg`, fit: o.tex ? 'tile' : 'cover', texCm: o.tex, rect: !!o.rect, soft: 300, seed: true });
const flat = (i, file, name, cm, zones) => ({ id: 's' + i, name, collection: 'Signature (voorbeeld)', cm, zones: zones.map(([hex, n]) => ({ hex, name: n })),
  vorm: A + file, tex: A + file, fit: 'stretch', rect: true, soft: 60, flat: true, seed: true });
export const SEED = [
  photo(1, 'Breuklijn', [250, 300], ['#d8cec5', '#ae998d'], { tex: [209, 239] }),
  photo(2, 'Duin zand', [200, 200], ['#e2d1bc'], { tex: [136, 141] }),
  photo(3, 'Duin taupe', [200, 200], ['#7c6b57'], { tex: [140, 137] }),
  photo(4, 'Marmer', [200, 300], ['#cec7b7', '#ddd9ce'], { tex: [197, 295], rect: 1 }),
  photo(5, 'Kiezel', [225, 300], ['#f2f0ea', '#ddd2c0']),
  photo(6, 'Compositie', [250, 250], ['#cbc0b2', '#b4a697', '#7f7265', '#dbd2c6']),
  photo(7, 'Mozaïek', [200, 300], ['#dbd1bf', '#f0ebe1'], { tex: [188, 288], rect: 1 }),
  photo(8, 'Aquarel', [170, 240], ['#dbd3c9', '#c4b1a0', '#a68674', '#826657', '#5a443c'], { rect: 1 }),
  photo(9, 'Werveling', [200, 200], ['#99846a', '#5a4a3c', '#28211d', '#c9b89f']),
  photo(10, 'Facet', [200, 300], ['#ae9279'], { tex: [197, 297], rect: 1 }),
  photo(11, 'Fragment', [180, 250], ['#b0a393'], { tex: [140, 60] }),
  photo(12, 'Zonnestraal', [250, 250], ['#d2c7b5', '#e6e3d3', '#bda88e', '#9b8565', '#60422b']),
  photo(13, 'Schrift', [250, 300], ['#eae3d4', '#d2cbbb'], { tex: [248, 298], rect: 1 }),
  photo(14, 'Regen', [250, 335], ['#f3f3f1', '#e2e2e0'], { tex: [247, 332], rect: 1 }),
  flat(1, 's1-kader.png', 'Kader', [200, 275], [['#cfc2b0', 'Veld'], ['#8d7a66', 'Rand'], ['#e6ddd0', 'Bies']]),
  flat(2, 's2-boog.png', 'Boog', [250, 250], [['#e9e2d6', 'Grond'], ['#b9a58c', 'Boog 1'], ['#6f5f50', 'Boog 2'], ['#c98f6b', 'Accent']]),
  flat(3, 's3-golfslag.png', 'Golfslag', [200, 275], [['#ded5c7', 'Grond'], ['#a7b0a3', 'Golf 1'], ['#5e6f68', 'Golf 2'], ['#c9b89f', 'Golf 3']]),
  flat(4, 's4-lijnenspel.png', 'Lijnenspel', [200, 275], [['#ddd3c4', 'Grond'], ['#7d6a58', 'Lijn'], ['#b48a5a', 'Accentlijn']]),
];

export const designs = {
  all(includeHidden = false) {
    const ov = get('designOv', {}), custom = get('customDesigns', []);
    return [...SEED.map(d => ({ ...d, ...(ov[d.id] || {}) })), ...custom].filter(d => includeHidden || !d.hidden);
  },
  byId(id) { return this.all(true).find(d => d.id === id); },
  update(id, patch) {
    if (SEED.some(d => d.id === id)) { const ov = get('designOv', {}); ov[id] = { ...(ov[id] || {}), ...patch }; set('designOv', ov); }
    else set('customDesigns', get('customDesigns', []).map(d => d.id === id ? { ...d, ...patch } : d));
  },
  async add(meta, dataUrl) {
    const id = 'c' + Date.now().toString(36);
    await img.put('design:' + id, dataUrl);
    set('customDesigns', [...get('customDesigns', []), { ...meta, id, vorm: 'idb:design:' + id, tex: 'idb:design:' + id, custom: true }]);
    return id;
  },
  async remove(id) { set('customDesigns', get('customDesigns', []).filter(d => d.id !== id)); await img.del('design:' + id); },
  collections() { return [...new Set(this.all().map(d => d.collection))]; },
};
export async function resolveSrc(src) { return src.startsWith('idb:') ? await img.get(src.slice(4)) : src; }

/* ---------- Instellingen (door admin aan te passen) ---------- */
export const MATERIALS = {
  wol: { name: 'Wol', desc: 'Mat en warm, zeer slijtvast', sheen: 0, price: 290 },
  tibet: { name: 'Tibetaanse wol', desc: 'Levendig, handgesponnen karakter', sheen: .12, price: 340 },
  tencel: { name: 'Tencel', desc: 'Zachte zijdeglans, koel en soepel', sheen: .5, price: 360 },
  viscose: { name: 'Viscose', desc: 'Hoge glans', sheen: .75, price: 310 },
  zijde: { name: 'Zijde', desc: 'Diepe glans die meebeweegt met het licht', sheen: 1, price: 780 },
  linnen: { name: 'Linnen', desc: 'Droog en natuurlijk, licht onregelmatig', sheen: .05, price: 330 },
};
const DEF_SETTINGS = {
  showPrice: true, pricesAreDemo: true, quoteEmail: '', vat: 21, minM2: 2,
  prices: Object.fromEntries(Object.entries(MATERIALS).map(([k, m]) => [k, m.price])),
  loopFactor: .92, pilePerMm: .012, pileBase: 10, carvePerM2: 25,
  shapeSurcharge: { rect: 0, vierkant: 0, afg: .05, rond: .1, ovaal: .1, organisch: .15, kiezel: .15, orig: .1 },
  leadTime: '8–10 weken', pileMin: 4, pileMax: 24,
};
export const settings = {
  get() { const s = get('settings', {}); return { ...DEF_SETTINGS, ...s, prices: { ...DEF_SETTINGS.prices, ...(s.prices || {}) }, shapeSurcharge: { ...DEF_SETTINGS.shapeSurcharge, ...(s.shapeSurcharge || {}) } }; },
  set(patch) { set('settings', { ...get('settings', {}), ...patch }); },
};
export const library = {
  get() { return get('library', null) || defaultLibrary(); },
  set(list) { set('library', list); },
  reset() { localStorage.removeItem(P + 'library'); },
  isDefault() { return !get('library', null); },
};

/* ---------- Accounts (mock) ---------- */
// Wachtwoorden worden alleen als SHA-256-hash bewaard. Dat is geen echte beveiliging: een login zonder server is te omzeilen.
// Het eigen admin-account heeft geen wachtwoord in de code: het wordt bij de eerste keer inloggen in de browser ingesteld.
const DEF_USERS = [
  { email: 'info@koremanmaastricht.nl', setup: true, name: 'Koreman Exclusive Carpets', role: 'admin' },
  { email: 'admin@koreman.nl', hash: '12ea595c82d053d3dd74208f4666b5e3b36f56ed8ceba31577d2ad4734a499b4', name: 'Demo Admin', role: 'admin' },
  { email: 'gebruiker@koreman.nl', hash: '273bb5db46f0b6d05f833c0daaa9e08240c676b11dc907113895b9b2ffdd05a4', name: 'Demo Gebruiker', role: 'user' },
];
export async function hashPw(email, pw) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(email).trim().toLowerCase() + ':' + pw));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const auth = {
  users() { return get('users', DEF_USERS); },
  saveUsers(u) { set('users', u); },
  current() { const e = get('session', null); return e ? this.users().find(u => u.email === e) || null : null; },
  needsSetup(email) { const e = String(email).trim().toLowerCase(); return this.users().some(u => u.email.toLowerCase() === e && u.setup); },
  async login(email, pw) {
    const e = String(email).trim().toLowerCase(), h = await hashPw(e, pw), us = this.users(), u = us.find(x => x.email.toLowerCase() === e);
    if (!u) return null;
    if (u.setup) { if (pw.length < 8) return null; this.saveUsers(us.map(x => x === u ? { ...x, setup: false, hash: h } : x)); }
    else if (u.hash !== h) return null;
    set('session', u.email); return u;
  },
  logout() { localStorage.removeItem(P + 'session'); },
};

/* ---------- Per gebruiker: favorieten en opgeslagen ontwerpen ---------- */
const uk = k => k + ':' + (auth.current()?.email || 'gast');
export const favs = {
  get() { return get(uk('favs'), []); },
  toggle(id) { const f = this.get(); set(uk('favs'), f.includes(id) ? f.filter(x => x !== id) : [...f, id]); },
};
export const saved = {
  get() { return get(uk('saved'), []); },
  add(item) { const it = { ...item, id: 'p' + Date.now().toString(36), date: new Date().toISOString() }; set(uk('saved'), [it, ...this.get()]); return it; },
  remove(id) { set(uk('saved'), this.get().filter(x => x.id !== id)); },
};

/* ---------- Eigen ruimtes ---------- */
export const rooms = {
  list(scope) { return get('rooms', []).filter(r => !scope || r.scope === scope || r.scope === 'all'); },
  async add(name, dataUrl, scope) { const id = 'r' + Date.now().toString(36); await img.put('room:' + id, dataUrl); set('rooms', [...get('rooms', []), { id, name, scope, src: 'idb:room:' + id }]); return id; },
  update(id, patch) { set('rooms', get('rooms', []).map(r => r.id === id ? { ...r, ...patch } : r)); },
  async remove(id) { set('rooms', get('rooms', []).filter(r => r.id !== id)); await img.del('room:' + id); await img.del('mask:' + id); },
};

/* ---------- Back-up ---------- */
export async function exportAll() {
  const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(P) && k !== P + 'session') ls[k] = localStorage.getItem(k); }
  return JSON.stringify({ app: 'koreman-design-studio', version: 1, date: new Date().toISOString(), ls, img: await img.all() });
}
export async function importAll(text) {
  const d = JSON.parse(text); if (d.app !== 'koreman-design-studio') throw new Error('Dit is geen back-up van de Design Studio.');
  Object.entries(d.ls || {}).forEach(([k, v]) => localStorage.setItem(k, v));
  for (const [k, v] of Object.entries(d.img || {})) await img.put(k, v);
}
export async function resetAll() {
  Object.keys(localStorage).filter(k => k.startsWith(P)).forEach(k => localStorage.removeItem(k));
  const all = await img.all(); for (const k of Object.keys(all)) await img.del(k);
}
