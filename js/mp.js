// Сетевая игра до 4 человек через Firebase Realtime Database (Google), как в Skyways.
// Комната — rooms/sm<КОД>/players/<uid>; каждый пишет только свой узел: состояние машины, поток (у хоста) и события.
// Через сервер Google — работает в любой сети, без прямого соединения между устройствами.
const FB_CFG = { apiKey: 'AIzaSyBu-Dzr9wF6jrl0y5eUE5Okp70bLhUFUD8', authDomain: 'skyways-61c6f.firebaseapp.com', databaseURL: 'https://skyways-61c6f-default-rtdb.europe-west1.firebasedatabase.app', projectId: 'skyways-61c6f', appId: '1:810722050231:web:384ad733578c1eb7370d32' };
const B = 'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-';
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('lib')); document.head.append(s); });
let fbP = null;
const fb = () => fbP || (fbP = (async () => {
  if (!window.firebase) { await script(B + 'app-compat.js'); await Promise.all([script(B + 'auth-compat.js'), script(B + 'database-compat.js')]); }
  const app = firebase.apps.find(a => a.name === 'sm') || firebase.initializeApp(FB_CFG, 'sm');
  const auth = app.auth(), u = auth.currentUser || (await auth.signInAnonymously()).user;
  const db = app.database(); db.ref('.info/serverTimeOffset').on('value', s => { mp.skew = s.val() || 0; });
  return { db, uid: u.uid };
})().catch(e => { fbP = null; throw e; }));
const newCode = () => Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
// игрок свернул игру (ушёл в мессенджер отправить код) — место за ним держится: связь закрылась → на сервере остаётся пометка off
const AWAY = 15 * 60e3, SILENT = 90e3;
const NETERR = 'Нет связи с сервером. Проверь интернет.';

export const MAX_PLAYERS = 4;
export const mp = {
  role: null, code: '', base: null, me: null, uid: null, host_: null,
  peers: new Map(),   // uid → { first, last, inN }
  on: { status() {}, open() {}, msg() {}, drop() {}, away() {} },
  out: { p: null, tr: null, ev: [], n: 0, dirty: {} }, iv: 0,
  T: 0, skew: 0,
  get live() { return this.peers.size > 0; },
  get count() { return this.peers.size + (this.me ? 1 : 0); },
  async host() {
    this.close(); this.role = 'host'; this.on.status('Создаём комнату…');
    let F; try { F = await fb(); } catch { this.fail(NETERR); return; }
    if (this.role !== 'host') return;
    for (let i = 0; i < 5; i++) {
      const code = newCode(), sn = await F.db.ref('rooms/sm' + code + '/players').once('value').catch(() => null);
      if (!sn) { this.fail(NETERR); return; }
      if (!Object.values(sn.val() || {}).some(v => v && this.fresh(v))) { this.code = code; break; }
    }
    if (!this.code) { this.fail('Не удалось создать комнату'); return; }
    await this.enter(F);
    if (this.role) this.on.status('wait');
  },
  async join(code) {
    code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 4) { this.on.status('Код — 4 символа'); return; }
    this.close(); this.role = 'guest'; this.code = code; this.on.status('Подключаемся…');
    let F; try { F = await fb(); } catch { this.fail(NETERR); return; }
    const sn = await F.db.ref('rooms/sm' + code + '/players').once('value').catch(() => null);
    if (!sn) { this.fail(NETERR); return; }
    const ps = Object.entries(sn.val() || {}).filter(([k, v]) => k !== F.uid && v && this.fresh(v));
    if (!ps.some(([, v]) => v.r === 'host')) { this.fail('Комната ' + code + ' не найдена'); return; }
    if (ps.length >= MAX_PLAYERS) { this.fail('Комната заполнена — уже ' + MAX_PLAYERS + ' игрока'); return; }
    await this.enter(F);
  },
  // часы у игроков бывают сбиты — время сверяется с сервером
  fresh(v) { return Date.now() + this.skew - (v.off || v.ts || 0) < (v.off ? AWAY : 3 * 60e3); },
  away() { return this.me.onDisconnect().set({ r: this.role, off: firebase.database.ServerValue.TIMESTAMP }); },
  async enter(F) {
    this.uid = F.uid; this.base = F.db.ref('rooms/sm' + this.code);
    this.me = this.base.child('players/' + F.uid);
    this.out = { p: null, tr: null, ev: [], n: 0, dirty: {} };
    const me = this.me; this.T = 0;
    try { this.away(); await me.set({ r: this.role, ts: firebase.database.ServerValue.TIMESTAMP }); }
    catch { if (this.me === me) this.fail(NETERR); return; }
    if (this.me !== me) return;
    // связь вернулась (игру снова открыли) — занять своё место обратно вместе со всеми событиями
    let was = true; this.con = F.db.ref('.info/connected'); this.con.on('value', s => {
      const on = !!s.val(); if (on && !was && this.me === me) { this.away(); const O = this.out, v = { r: this.role, ts: firebase.database.ServerValue.TIMESTAMP }; if (O.ev.length) v.ev = O.ev; if (O.p) v.p = O.p; me.set(v).catch(() => {}); } was = on; });
    const pl = this.base.child('players');
    pl.on('child_added', s => { if (this.fresh(s.val() || {}) && s.key !== this.uid && !this.peers.has(s.key) && this.peers.size < MAX_PLAYERS - 1) this.link(s.key, s.val()); });
    pl.on('child_changed', s => { if (s.key !== this.uid && !this.peers.has(s.key) && this.peers.size < MAX_PLAYERS - 1 && s.val() && !s.val().off) this.link(s.key, s.val()); });
    pl.on('child_removed', s => { if (this.peers.has(s.key)) this.dropped(s.key); });
    clearInterval(this.iv); this.iv = setInterval(() => this.flush(), 66);
  },
  link(key, v) {
    if (v && v.r === 'host') this.host_ = key;
    this.peers.set(key, { first: true, inN: { ev: 0, p: -1, tr: -1 }, last: performance.now() });
    this.base.child('players/' + key).on('value', s => this.recv(key, s.val()));
    this.on.open(key);
  },
  recv(key, v) {
    const P = this.peers.get(key); if (!v || !P) return;
    P.last = performance.now(); const off = !!v.off; if (off !== !!P.off) { P.off = off; this.on.away(key, off); } if (off) return;
    if (v.r === 'host') this.host_ = key;
    const ev = (v.ev || []).filter(Boolean);
    if (P.first) {   // старые события (до нашего входа) не повторяем — только последнее «привет»
      P.first = false; const hi = ev.filter(e => e.m && e.m.t === 'hi').pop(); if (hi) this.on.msg(hi.m, key);
      P.inN.ev = ev.reduce((a, e) => Math.max(a, e.n || 0), 0);
    }
    for (const e of ev) if (e.n > P.inN.ev) { P.inN.ev = e.n; if (e.m && e.m.t === 'bye') { this.dropped(key); return; } this.on.msg(e.m, key); }
    if (v.p && v.p.k !== P.inN.p) { P.inN.p = v.p.k; this.on.msg(v.p, key); }
    if (v.tr && v.trk !== P.inN.tr) { P.inN.tr = v.trk; this.on.msg({ t: 'tr', r: v.tr }, key); }
  },
  // состояние ('p', 'tr') — только последнее; остальное — события по порядку (их читают все в комнате)
  send(o) {
    if (!this.me) return;
    const O = this.out;
    if (o.t === 'p') { O.p = { ...o, k: (O.p?.k || 0) + 1 }; O.dirty.p = 1; }
    else if (o.t === 'tr') { O.tr = o.r; O.trk = (O.trk || 0) + 1; O.dirty.tr = 1; }
    else if (o.t !== 'ping') { O.ev.push({ n: ++O.n, m: o }); if (O.ev.length > 30) O.ev.shift(); O.dirty.ev = 1; }
  },
  flush() {
    const O = this.out, d = O.dirty; if (!this.me) return;
    const u = {};
    if (d.p) u.p = O.p; if (d.tr) { u.tr = O.tr.length ? O.tr : null; u.trk = O.trk; } if (d.ev) u.ev = O.ev;
    if (!Object.keys(u).length) { if (performance.now() - (this.lastW || 0) < 5000) return; }
    u.r = this.role; u.ts = firebase.database.ServerValue.TIMESTAMP; this.lastW = performance.now();
    O.dirty = {}; try { this.me.update(u).catch(() => {}); } catch {}
  },
  // молчит слишком долго — отключился. Если стояла сама игра (строился город, планшет спал), это время друзьям не в счёт
  tick() { const t = performance.now(), gap = this.T ? t - this.T : 0; this.T = t; for (const [k, P] of this.peers) { if (gap > 1000) P.last += gap; if (t - P.last > (P.off ? AWAY : SILENT)) this.dropped(k); } },
  // друг свернул игру или пропала сеть
  isAway(k) { return !!this.peers.get(k)?.off; },
  dropped(key) {
    if (!this.peers.has(key)) return;
    this.base?.child('players/' + key).off(); this.peers.delete(key);
    this.on.drop(key);
    if (this.role === 'guest' && key === this.host_) { this.close(); this.on.status('Создатель комнаты вышел'); return; }
    if (this.role === 'host' && !this.peers.size) this.on.status('wait');   // комната остаётся открытой
  },
  fail(text) { this.close(); this.on.status(text); },
  close() {
    clearInterval(this.iv); this.iv = 0;
    const had = [...this.peers.keys()];
    this.con?.off(); this.con = null;
    if (this.base) { this.base.child('players').off(); for (const k of had) this.base.child('players/' + k).off(); }
    if (this.me) { try { this.me.onDisconnect().cancel(); this.me.remove(); } catch {} }
    this.base = this.me = null; this.peers.clear(); this.host_ = null; this.role = null; this.code = '';
    for (const k of had) this.on.drop(k);
  },
};
addEventListener('pagehide', e => { if (!e.persisted && mp.me) { try { mp.me.onDisconnect().cancel(); mp.me.remove(); } catch {} } });
