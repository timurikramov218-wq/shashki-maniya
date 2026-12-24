// Конструктор карты — сохранность макета. Копии лежат в трёх местах: в базе браузера (последняя карта и до 14 прошлых
// версий), в облаке страницы (если игра открыта как артефакт) и внутри самой игры (город из maps/my-city.json).
import { OX, OZ } from './common.js';

const DB = 'sm-maps', KEEP = 14, GAP = 6 * 60e3;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export class Vault {
  constructor(db = DB) { this.db = db; }
  open() {
    return this.p ||= new Promise((ok, no) => { const r = indexedDB.open(this.db, 1); r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'k' }); r.result.createObjectStore('data'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); setTimeout(() => no(new Error('idb')), 6000); }).catch(e => { this.p = null; console.warn('vault', e); return null; });
  }
  async list() { const db = await this.open(); if (!db) return []; try { return (await req(db.transaction('meta').objectStore('meta').getAll())).sort((a, b) => b.t - a.t); } catch (e) { return []; } }
  async get(k) { const db = await this.open(); if (!db) return null; return req(db.transaction('data').objectStore('data').get(k)); }
  async last() { try { const L = await this.list(); return L.length ? await this.get(L[0].k) : null; } catch (e) { return null; } }
  // keep — начать новую версию (старая больше не перезаписывается); без него правки за 6 минут складываются в одну версию
  async save(s, m, keep) {
    const db = await this.open(); if (!db) return false;
    try {
      if (!this.asked) { this.asked = true; navigator.storage?.persist?.().catch(() => {}); }   // просим браузер не чистить эти данные
      const L = await this.list(), t = Date.now(), c = L[0], core = q => q.replace(/"saved":"[^"]*"/, ''); if (keep && c && core(await this.get(c.k) || '') === core(s)) { this.cur = null; return true; }   // ничего не поменялось — копия уже есть
      const re = this.cur && c && c.k === this.cur && t - c.t0 < GAP, k = re ? c.k : (c ? Math.max(...L.map(v => v.k)) : 0) + 1;
      const x = db.transaction(['meta', 'data'], 'readwrite'); x.objectStore('data').put(s, k); x.objectStore('meta').put({ k, t, t0: re ? c.t0 : t, ...m }); for (const v of L.filter(v => v.k !== k).slice(KEEP - 1)) { x.objectStore('data').delete(v.k); x.objectStore('meta').delete(v.k); }
      await new Promise((ok, no) => { x.oncomplete = ok; x.onerror = x.onabort = () => no(x.error); }); this.cur = keep ? null : k; return true;
    } catch (e) { console.warn('vault', e); return false; }
  }
  // облако страницы: своя копия, отдельно от «Отправить Claude»
  async cloud(s) {
    if (!s || !window.claude?.use) return; try { const db = await window.claude.use('db'); if (!db) return; const n = Math.ceil(s.length / 180000), g = this.cg = (this.cg ?? ((await db.doc('auto/main').get()).data()?.g || 0)) ^ 1;
      for (let i = 0; i < n; i++) await db.doc(`auto/${g ? 'b' : 'a'}${i}`).set({ i, d: s.slice(i * 180000, (i + 1) * 180000) }); await db.doc('auto/main').set({ g, parts: n, saved: new Date().toISOString() }); } catch (e) { console.warn('cloud', e); }
  }
  async fromCloud() {
    if (!window.claude?.use) return null; const go = async () => { const db = await window.claude.use('db'); if (!db) return null; const m = (await db.doc('auto/main').get()).data(); if (!m) return null; let s = ''; for (let i = 0; i < m.parts; i++) s += (await db.doc(`auto/${m.g ? 'b' : 'a'}${i}`).get()).data().d; return s; };
    return Promise.race([go().catch(() => null), new Promise(r => setTimeout(() => r(null), 9000))]);
  }
}
// Чей это экран. Город игры меняет только автор; у остальных он открыт для поездок, а в конструкторе у них своя карта.
// Автор — это: устройство, на котором уже стоят его проспекты с парком и виллой; ссылка с кодом (#author=…, здесь только отпечаток кода); своя страница в Claude.
const AUTHOR = '9d2b0f8c4f8225bf1b74039f8d1fb0c5abe047d6ef12cf0afba995fa2a2aa52b', FLAG = 'sm-owner';
let own = null;
export const isAuthor = () => own ||= (async () => {
  const yes = () => { try { localStorage.setItem(FLAG, '1'); } catch (e) {} return true; };
  try { if (localStorage.getItem(FLAG) === '1') return true; } catch (e) {}
  const code = /[#&]author=([\w-]+)/.exec(location.hash)?.[1];
  if (code) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)).then(b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('')).catch(() => ''); if (h === AUTHOR) return yes(); }
  if (window.claude?.use) { const u = await Promise.race([window.claude.use('user').then(u => u?.isOwner()).catch(() => false), new Promise(r => setTimeout(() => r(false), 6000))]); if (u) return yes(); }
  const mine = s => { for (const m of (s || '').matchAll(/"(?:g_park|e_itvil)",(-?[\d.]+),(-?[\d.]+)/g)) if (Math.hypot(m[1] - 842, m[2] - 112) < 260 || Math.hypot(+m[1] + OX - 842, +m[2] + OZ - 112) < 260) return true; return false; };   // до и после переезда города в большую карту
  try { if (mine(localStorage.getItem('sm-map-v1'))) return yes(); } catch (e) {}
  const v = new Vault(); for (const m of await v.list()) if (mine(await v.get(m.k).catch(() => null))) return yes();
  return false;
})();
// город, который лежит в самой игре
export async function bundled(name = 'my-city') {
  const x = window.__EXT?.[name.replace('-', '')], f = `maps/${name}.json`, h = window.__H?.[f], r = await fetch(x || f + (h ? '?h=' + h : '')); if (!r.ok) throw new Error('нет сети'); if (!x) return r.text();
  const b = atob(await r.text()), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u);
}
