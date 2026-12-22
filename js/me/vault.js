// Конструктор карты — сохранность макета. Копии лежат в трёх местах: в базе браузера (последняя карта и до 14 прошлых
// версий), в облаке страницы (если игра открыта как артефакт) и внутри самой игры (город из maps/my-city.json).
const DB = 'sm-maps', KEEP = 14, GAP = 6 * 60e3;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export class Vault {
  open() {
    return this.p ||= new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'k' }); r.result.createObjectStore('data'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); setTimeout(() => no(new Error('idb')), 6000); }).catch(e => { this.p = null; console.warn('vault', e); return null; });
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
// город, который лежит в самой игре
export async function bundled() {
  const x = window.__EXT?.mycity, r = await fetch(x || 'maps/my-city.json'); if (!r.ok) throw new Error('нет сети'); if (!x) return r.text();
  const b = atob(await r.text()), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u);
}
