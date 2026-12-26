// Поездка по городу из конструктора: тот же макет (рельеф, дороги, дома, деревья) переезжает в сцену игры, и по нему
// ездит машина игрока. Здесь — то, что нужно игре: высота и покрытие под колёсами (мосты, тоннели, тротуары), столкновения
// с домами, деревьями, столбами, отбойниками и машинами, карта, время суток.
import { CityGrass, over } from './grass.js';
import * as THREE from 'three';
import { Clock } from '../w/clock.js';
import { MODELS } from '../cars.js';
import { RT } from './roads.js';
import { TUN } from './tunnel.js';
import { BLD, dims } from './models.js';
import { PROP, kitReady } from './props.js';
import { tick } from './anim.js';
import { LOTS } from './villa.js';
import { BAYS } from './look.js';
import { Play } from './play.js';
import { Phys, strike, rectHit, massOf, wakeV, SOFT } from './phys.js';
import { SPEC } from '../physics.js';
import { wedge } from './lod.js';
import { GX, GZ, EX, EZ, NV, RES, clamp, sst, inMap, cel } from './common.js';

const key = (i, j) => j * 1000 + i;
const inPoly = (P, x, z) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; };

const HOME = [-1276.9, -679.5];   // дом игрока: белая вилла на холме у проспекта
export class City {
  constructor(ed, scene) {
    this.ed = ed; this.scene = scene; this.isCity = true; this.key = 'sol'; this.noRing = true; this.seaY = 0; this.events = []; this.labels = []; this.lines = [];
    this.clock = new Clock(); this.clock.set(13.2, 'clear'); this._f = {}; this._h = {}; this._s = {}; this.R = new Map(); this.title = [ed.name, 'Твой город · светофоры, поворотники, живой поток'];
  }
  light() { const L = this.clock.light(); L.name = this.ed.name; return L; }
  // ---------- вход и выход ----------
  enter() {
    const e = this.ed; this.lim = [GX + 3, GZ + 3, EX - 3, EZ - 3]; e.select(null); e.endChain(); if (e.roads.dirty) e.update(0, this.t || 0);
    for (const g of [e.ter.group, e.objs.group, e.roads.group, e.traffic.group]) this.scene.add(g);
    e.ter.U.uGrid.value = 0; e.ter.U.uBrush.value.w = 0; e.roads.tun.path.visible = false; this.title[0] = e.slot === 'city' ? 'Открытый мир' : e.name; this.title[1] = 'Светофоры, поворотники, живой поток'; if (e.tc) { this.scene.add(e.tc.group); e.ter.cull(true); } this.liveT = 0; e.traffic.closed(); this.index(); this.clearRoad(); this.solids(); this.findSpawn(); this.phys ||= new Phys(this); e.traffic.ph = this.phys; (this.play ||= new Play(this)).enter(); this.on = true; this.age = 0; this.lastOK = null; if (e.slot !== 'tc') (this.grass ||= new CityGrass(this)).enter();
  }
  leave() { if (!this.on) return; this.on = false; this.ed.traffic.calm(); this.play?.leave(); this.grass?.leave(); const e = this.ed; if (e.tc) { e.scene.add(e.tc.group); e.ter.cull(false); } for (const g of [e.ter.group, e.objs.group, e.roads.group, e.traffic.group]) e.scene.add(g); e.ter.U.uGrid.value = 1; if (e.objs.hid) { e.objs.hid = null; e.objs.treesDirty = e.objs.propsDirty = true; } }
  // ---------- дороги: сетка отрезков и перекрёстков ----------
  index() {
    const G = this.G = new Map(), put = (o, x0, z0, x1, z1) => { for (let j = cel(z0); j <= cel(z1); j++) for (let i = cel(x0); i <= cel(x1); i++) { const k = key(i, j); let L = G.get(k); if (!L) G.set(k, L = []); L.push(o); } };
    this.lines = [];
    for (const c of this.ed.roads.CH) { const T = RT[c.t], P = c.p, w = T.hwO + 1; for (let k = 0; k + 1 < P.length; k++) { const a = P[k], b = P[k + 1]; put({ a, b, T, c }, Math.min(a.x, b.x) - w, Math.min(a.z, b.z) - w, Math.max(a.x, b.x) + w, Math.max(a.z, b.z) + w); }
      const pts = []; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const add = (x, z) => { pts.push(x, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }, na = this.ed.roads.nodes.get(c.na), nb = this.ed.roads.nodes.get(c.nb); if (na) add(na.x, na.z); P.forEach((p, i) => { if (i % 3 === 0 || i === P.length - 1) add(p.x, p.z); }); if (nb) add(nb.x, nb.z); this.lines.push({ pts, bb: [x0, z0, x1, z1], closed: false }); }
    for (const n of this.ed.roads.nodes.values()) if (n.poly && (n.kind === 'junc' || n.kind === 'end')) { let r = 2; for (const p of n.poly) r = Math.max(r, Math.hypot(p[0] - n.x, p[1] - n.z)); for (const q of n.sq) for (let i = 0; i < 4; i++) r = Math.max(r, Math.hypot(q[i][0] - n.x, q[i][1] - n.z)); put({ n, r }, n.x - r, n.z - r, n.x + r, n.z + r); }
  }
  // высота земли; во дворе дома с участком — высота двора
  ground(x, z) { const q = this.ed.tc?.y(x, z); if (q !== undefined) return q; const g = this.ground0(x, z), L = this.ed.objs.props.lots; const p = this.ed.objs.parkAt(x, z); return p ? p.y + 0.07 : L.L.length ? L.y(x, z, g) : g; }
  // точно по треугольникам сетки
  ground0(x, z) {
    if (!inMap(x, z)) return -34; const D = this.ed.ter.D, fx = (x - GX) / RES, fz = (z - GZ) / RES, i = Math.min(NV - 2, fx | 0), j = Math.min(NV - 2, fz | 0), u = fx - i, v = fz - j, k = j * NV + i, a = D[k], c = D[k + 1], b = D[k + NV], d = D[k + NV + 1];
    return u + v <= 1 ? a + (c - a) * u + (b - a) * v : d + (b - d) * (1 - u) + (c - d) * (1 - v);
  }
  // дорога под точкой на нужном уровне (мост, под мостом, тоннель); null — дороги нет
  road(x, z, yRef, o) {
    const L = this.G.get(key(cel(x), cel(z))); if (!L) return false; let best = 1e9;
    for (const s of L) { let y, pen = 0, tu = 0, br = 0;
      if (s.n) { const n = s.n; if ((x - n.x) ** 2 + (z - n.z) ** 2 > s.r * s.r) continue; if (inPoly(n.poly, x, z)) y = n.y; else { const q = n.sq.find(q => inPoly(q.slice(0, 4), x, z)); if (!q) continue; y = n.y + q[4]; pen = 0.01; } }
      else { const { a, b, T } = s, dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, l = Math.sqrt(l2), t = ((x - a.x) * dx + (z - a.z) * dz) / l2; if (t < -0.5 || t > 1.5) continue; const u = Math.abs(((x - a.x) * -dz + (z - a.z) * dx) / l); if (u > T.hwO + 0.15) continue;
        const f = clamp(t, 0, 1); pen = Math.abs(t - f) + 0.001; y = a.y + (b.y - a.y) * f; if (T.sw > 0) { y += 0.15 * sst(T.hwC - 0.1, T.hwC + 0.4, u); if (T.med > 0) y += 0.15 * (1 - sst(T.med - 0.4, T.med + 0.1, u)); } tu = Math.max(a.tu || 0, b.tu || 0); br = a.br || b.br; }
      if (yRef === undefined ? tu === 2 : Math.abs(y - yRef) > 2.6) continue; const sc = pen * 4 + (yRef === undefined ? -y : Math.abs(y - yRef) * 0.05); if (sc < best) { best = sc; o.y = y; o.tu = tu; o.br = br; o.c = s.c || null; } }
    return best < 1e9;
  }
  surf(x, z, yRef, o) {
    const g = this.ground(x, z); o.tu = o.br = 0; o.c = null;
    if (this.road(x, z, yRef, o) && (yRef !== undefined || o.y > g - 1.5)) { o.road = true; o.sand = 0; return o; }
    o.y = yRef !== undefined && this.inTun && g > yRef + 2.5 ? yRef : g; o.road = false; o.tu = o.br = 0; const D = this.ed.tc; if (D && D.cls(x, z)) { o.road = D.hard(x, z); o.sand = 0; return o; } const T = this.ed.ter, i = clamp(Math.round((x - GX) / RES), 0, NV - 1), j = clamp(Math.round((z - GZ) / RES), 0, NV - 1), k = (j * NV + i) * 4; o.sand = T.P[k + 3] > 120 || g < 1.2 ? 1 : 0; return o;
  }
  height(x, z) { if (this.mapOn || this.lastY === undefined) return Math.max(this.surf(x, z, undefined, this._h).y, 0); const s = this.surf(x, z, this.lastY, this._h); return !s.road && this.inTun ? this.lastY : s.road ? s.y : Math.max(s.y, 0); }
  // высота под колесом: среднее по пятну контакта вдоль хода — бордюр превращается в короткий скат
  wheel(x, z, sn, cs, y) { let h = 0; for (let i = -2; i <= 2; i++) h += this.surf(x + sn * i * 0.16, z + cs * i * 0.16, y, this._s).y; return h / 5; }
  frame(P, o) {
    const x = -P.u, z = P.s, s = this.surf(x, z, P.air ? P._alt : P._y, this._f), y = s.y, tu = s.tu, br = s.br, road = s.road, sand = s.sand, c = Math.sin(P.psi || 0), cz = Math.cos(P.psi || 0), L = 1.4, S = this._s, h = (a, b) => this.surf(a, b, y, S).y;
    const hf = h(x + c * L, z + cz * L), hb = h(x - c * L, z - cz * L), hl = h(x + cz * 0.9, z - c * 0.9), hr = h(x - cz * 0.9, z + c * 0.9);
    o.x = 0; o.z = z; o.y = y; o.h = 0; o.fx = 0; o.fz = 1; o.rx = -1; o.rz = 0; o.k = 0; o.grade = clamp((hf - hb) / (2 * L), -0.8, 0.8); o.roll = Math.atan(clamp((hl - hr) / 1.8, -1, 1)) * 0.9; o.tun = tu === 2; o.br = !!br; o.off = 0; o.riv = 0; o.road = road; o.sand = sand; P._y = y; return o;
  }
  // деревья, кусты, камни и знаки, которые оказались на проезжей части, при поездке убираются (в макете остаются)
  clearRoad() {
    const e = this.ed, H = new Set(), o = {};
    for (const q of e.objs.list.values()) { const P = PROP[q.k]; if (P ? !(P.c === 'nat' || P.sign) : BLD[q.k]) continue; if (!P?.sign && e.roads.tun.pits?.some(p => over(p, q.x, q.z, 0))) { H.add(q.i); continue; }   // над выемкой у въезда в туннель: земли там нет, дерево висело бы в воздухе
      if (!this.road(q.x, q.z, q.y, o) || !this.onLane(q.x, q.z, q.y, P?.sign ? 0 : 0.7)) continue; H.add(q.i); }
    e.objs.hid = H; e.objs.treesDirty = e.objs.propsDirty = true;
  }
  onLane(x, z, y, m) {
    for (const s of this.G.get(key(cel(x), cel(z))) || []) { if (s.n) { if (Math.abs(s.n.y - y) < 2.6 && inPoly(s.n.poly, x, z)) return true; continue; } const { a, b, T } = s, dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = ((x - a.x) * dx + (z - a.z) * dz) / l2, u = Math.abs(((x - a.x) * -dz + (z - a.z) * dx) / Math.sqrt(l2)); if (t > -0.3 && t < 1.3 && u < T.hwC + m && u > T.med - m && Math.abs(a.y + (b.y - a.y) * clamp(t, 0, 1) - y) < 2.6) return true; } return false;
  }
  // ---------- твёрдые предметы ----------
  // форма предмета на высоте бампера: клетки, где у модели есть стенки (у арки твёрдые только опоры)
  // lot — дом с участком: сетка мельче, полы и пандусы не мешают, проезды свободны
  shape(k, parts, box, s0 = 1, lot = null) {
    let F = this.R.get(k); if (F !== undefined) return F; const b = box, w = b.max.x - b.min.x, d = b.max.z - b.min.z, q = lot ? 0.25 : clamp(Math.max(w, d) / 48, 0.22, 1.1), nx = Math.ceil(w / q) + 1, nz = Math.ceil(d / q) + 1, G = new Uint8Array(nx * nz), y0 = 0.28 / s0, y1 = 1.35 / s0; let n = 0;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), E1 = new THREE.Vector3(), E2 = new THREE.Vector3();
    for (const [g] of parts) { const p = g.attributes.position, ix = g.index, m = ix ? ix.count : p.count; for (let i = 0; i + 2 < m; i += 3) { A.fromBufferAttribute(p, ix ? ix.getX(i) : i); B.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1); D.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2); if (Math.max(A.y, B.y, D.y) < y0 || Math.min(A.y, B.y, D.y) > y1) continue; if (lot) { E1.subVectors(B, A).cross(E2.subVectors(D, A)); if (Math.abs(E1.y) > 0.8 * E1.length()) continue; }
      const st = q * 0.7, mx = lot ? 400 : 160, na = Math.min(mx, Math.ceil(A.distanceTo(B) / st) + 1), nb = Math.min(mx, Math.ceil(Math.max(A.distanceTo(D), B.distanceTo(D)) / st) + 1); for (let e = 0; e <= nb; e++) { const v = e / nb; for (let f = 0; f <= na; f++) { const u = f / na * (1 - v), t = 1 - u - v, y = A.y * t + B.y * u + D.y * v; if (y < y0 || y > y1) continue; const c = Math.floor((A.x * t + B.x * u + D.x * v - b.min.x) / q) + nx * Math.floor((A.z * t + B.z * u + D.z * v - b.min.z) / q); if (!G[c]) { G[c] = 1; n++; } } } } }
    if (lot) for (const [a, c, e, f] of lot.clear) for (let j = Math.max(0, Math.ceil((c - b.min.z) / q)); j < Math.min(nz, Math.floor((f - b.min.z) / q)); j++) for (let i = Math.max(0, Math.ceil((a - b.min.x) / q)); i < Math.min(nx, Math.floor((e - b.min.x) / q)); i++) G[j * nx + i] = 0;
    F = n ? { G, q, nx, nz, x0: b.min.x, z0: b.min.z, r: Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)), h: b.max.y } : null; this.R.set(k, F); return F;
  }
  solids() {
    const S = this.S = new Map(), e = this.ed, put = (o, r) => { for (let j = cel(o.z - r); j <= cel(o.z + r); j++) for (let i = cel(o.x - r); i <= cel(o.x + r); i++) { const k = key(i, j); let L = S.get(k); if (!L) S.set(k, L = []); L.push(o); } }, circ = (x, z, r, y, h, pole) => { const s = { x, z, r, y0: y, y1: y + h }; if (pole) { s.pole = pole; s.off = pole.down; pole.s = s; } put(s, r + 1); }; this.miss = 0; const PL = e.roads.poles();
    for (const o of e.objs.list.values()) { const P = PROP[o.k], B = BLD[o.k]; if (e.objs.hid?.has(o.i)) continue;
      if (P) { if (P.field) continue; if (/^d_lamp/.test(o.k) || o.k === 'c_lamp' || o.k === 'd_tlight') { circ(o.x, o.z, o.k === 'c_lamp' ? 0.16 : 0.14, o.y, 6, o.k === 'd_tlight' ? null : PL.obj(o)); continue; } const k = e.objs.props.get(o.up ? { ...o, up: 0 } : o); if (!k) { if (!kitReady(P)) this.miss++; continue; } if (k.box.max.y - Math.max(k.box.min.y, 0) < 0.4) continue; const s = P.sc ? o.sc || 1 : 1, F = this.shape(k.key + (P.sc ? s.toFixed(1) : ''), k.parts, k.box, s, P.lot ? LOTS[P.lot] : P.park ? { clear: [] } : null); if (F) put({ x: o.x, z: o.z, F, s, c: Math.cos(o.r), n: Math.sin(o.r), y0: o.y - 0.5, y1: o.y + F.h * s, o }, F.r * s); continue; }
      if (B) { if (B.flat || o.k === 'lamp') { if (o.k === 'lamp') circ(o.x, o.z, 0.15, o.y, 5); continue; } if (B.terrain) { const G = e.objs.geom(o), F = this.shape(G.key, G.parts.map(p => [p.geo]), G.box); if (F) put({ x: o.x, z: o.z, F, s: 1, c: Math.cos(o.r), n: Math.sin(o.r), y0: o.y - 9, y1: o.y + 30 }, F.r); continue; } const [hw, hd] = dims(o); put({ x: o.x, z: o.z, hw, hd, c: Math.cos(o.r), n: Math.sin(o.r), y0: o.y - 4, y1: o.y + 40 }, Math.hypot(hw, hd)); continue; }
      if (o.k === 'bush') continue; const b = e.objs.trees.bound(o), rk = o.k === 'rock' || o.k === 'cliff'; if (rk && o.sc < 0.7) continue; circ(o.x, o.z, rk ? b[0] * 0.85 : o.k === 'cypress' ? 0.45 : o.k === 'baobab' ? 1.5 * o.sc : 0.34 * Math.max(0.7, o.sc), o.y - 1, Math.max(b[1], 2)); }
    for (const f of this.play?.fly || []) for (const s of S.get(key(cel(f.o.x), cel(f.o.z))) || []) if (s.o === f.o) { s.off = true; f.s = s; }   // сбитое не должно снова стать невидимой стеной
    e.tc?.solids(put, circ); e.objs.props.syncLots(); e.objs.props.lots.solids(put); (e.roads.lampPts || []).forEach(([x, z, y], i) => circ(x, z, 0.13, y, 6, PL.lamp(i))); for (const l of e.roads.sigL || []) circ(l.x, l.z, 0.14, l.y, 6);   // светофоры стоят намертво: машина от них отскакивает
  }
  addCirc(x, z, r, y, h) { const o = { x, z, r, y0: y, y1: y + h }; for (let j = cel(z - r); j <= cel(z + r); j++) for (let i = cel(x - r); i <= cel(x + r); i++) { const k = key(i, j); let L = this.S.get(k); if (!L) this.S.set(k, L = []); L.push(o); } }
  // пересекает ли круг что-то твёрдое
  near(cx, cz, rad, y, fn) {
    const L = this.S.get(key(cel(cx), cel(cz))); if (!L) return;
    for (const s of L) { if (s.off || y !== undefined && (y > s.y1 || y + 1.5 < s.y0) || s.o?.up) continue; const dx = cx - s.x, dz = cz - s.z;
      if (s.r) { const d = Math.hypot(dx, dz), m = s.r + rad; if (d < m && d > 1e-3) { this.cs = s.pole ? s : null; fn(dx / d, dz / d, m - d, 0.85); } continue; }
      const lx = dx * s.c - dz * s.n, lz = dx * s.n + dz * s.c, W = (a, b, p, f) => (this.cs = s) && fn(a * s.c + b * s.n, -a * s.n + b * s.c, p, f);
      if (s.F) { const F = s.F, q = F.q * s.s, gx = lx - F.x0 * s.s, gz = lz - F.z0 * s.s, i0 = Math.max(0, Math.floor((gx - rad) / q)), i1 = Math.min(F.nx - 1, Math.floor((gx + rad) / q)), j0 = Math.max(0, Math.floor((gz - rad) / q)), j1 = Math.min(F.nz - 1, Math.floor((gz + rad) / q)); let bd = rad * rad, bx = 0, bz = 0, hit = false, ax = 0, az = 0, n = 0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!F.G[j * F.nx + i]) continue; const ex = gx - clamp(gx, i * q, (i + 1) * q), ez = gz - clamp(gz, j * q, (j + 1) * q), d = ex * ex + ez * ez; if (d < rad * rad) { ax += gx - (i + 0.5) * q; az += gz - (j + 0.5) * q; n++; } if (d < bd) { bd = d; bx = ex; bz = ez; hit = true; } }
        if (hit) { let d = Math.sqrt(bd); if (d < 0.02) { bx = ax; bz = az; const l = Math.hypot(ax, az) || 1; W(bx / l, bz / l, rad * 0.6, 0.85); } else W(bx / d, bz / d, rad - d, 0.88); } continue; }
      const pa = s.hw + rad - Math.abs(lx), pb = s.hd + rad - Math.abs(lz); if (pa <= 0 || pb <= 0) continue; if (pa < pb) W(lx < 0 ? -1 : 1, 0, pa, 0.9); else W(0, lz < 0 ? -1 : 1, pb, 0.9); }
  }
  // Машина игрока: стены и столбы (она отскакивает и доворачивается вдоль стены), машины и предметы (импульс делится по массам).
  // Возвращает силу удара (м/с) — по ней звук и тряска
  collide(P, len, wid) {
    const fx = Math.sin(P.psi), fz = Math.cos(P.psi), rad = wid * 0.5, y = P.air ? P._alt : P._y, T = this.ed.traffic, dt = P._dt || 1 / 60, A = this._A ||= {}, C = this._C ||= {}, r0 = P.r; let hit = 0, off = 0, gone = 0;
    A.x = -P.u; A.z = P.s; A.vx = P.vx * fx + P.vy * fz; A.vz = P.vx * fz - P.vy * fx; A.w = P.r; A.im = 1 / (SPEC.m || 1700); A.ii = 1 / (SPEC.Iz || 2050); const H = this.hits ||= []; const v0x = A.vx, v0z = A.vz;
    const push = (nx, nz, pen, fr = 0.85) => {
      const s = this.cs; this.cs = null; if (s?.pole && Math.hypot(A.vx, A.vz) > s.pole.K.v && this.play.knock(s)) return; if (s?.o) { if (SOFT.has(s.o.k)) { gone = 1; return; } const m = massOf(s.o.k); if (m && Math.hypot(A.vx, A.vz) > wakeV(m) && this.play.knock(s)) return; }   // предмет срывает с места — дальше считается как тело
      A.x += nx * pen; A.z += nz * pen; const rx = fx * off - nx * rad, rz = fz * off - nz * rad, vx = A.vx + A.w * rz, vz = A.vz - A.w * rx, vn = vx * nx + vz * nz; if (vn >= 0) return; hit = Math.max(hit, -vn);
      const ta = rz * nx - rx * nz, j = -(1 + 0.22) * vn / (A.im + A.ii * ta * ta * 0.6), tx = vx - vn * nx, tz = vz - vn * nz, tv = Math.hypot(tx, tz); if (-vn > 1.7) H.push([-nx, -nz, -vn, s?.r && s.r < 0.6 ? 'pole' : 'wall', rx, rz]); else if (tv > 4 && !(s?.r < 0.6)) H.push([-nx, -nz, 2, 'rub', rx, rz]);   // по этим ударам мнётся кузов
      const jt = tv > 0.05 ? Math.min((fr > 0.95 ? 0.08 : 0.22) * j, tv / A.im * 0.5) / tv : 0, Jx = nx * j - tx * jt, Jz = nz * j - tz * jt; A.vx += Jx * A.im; A.vz += Jz * A.im; A.w += clamp((rz * Jx - rx * Jz) * A.ii * 0.6, -2.5, 2.5);
    };
    for (off of [len * 0.32, 0, -len * 0.32]) { this.near(A.x + fx * off, A.z + fz * off, rad, y, push); this.walls(A.x + fx * off, A.z + fz * off, rad, y, push); }
    if (gone) { const k = Math.exp(-dt * 0.9); A.vx *= k; A.vz *= k; }   // цветы под колёсами чуть притормаживают
    const R = this._R ||= {}; R.fx = fx; R.fz = fz; R.hl = len / 2; R.hw = wid / 2;
    // машины потока: удар сбивает их с полосы
    for (const c of T.cars) { if (Math.abs(c.x - A.x) + Math.abs(c.z - A.z) > 16 || (c.rb ? c.rb.y0 > y + 1.4 || c.rb.y1 < y : Math.abs(c.y - y) > (P.air ? 1.5 : 3))) continue; R.x = A.x; R.z = A.z; let b = c.rb; const ux = Math.sin(c.yaw), uz = Math.cos(c.yaw), cv = c.ret ? c.ret.v * c.ret.dir : c.v, bx = b ? b.v.x : ux * cv, bz = b ? b.v.z : uz * cv; if (!rectHit(R, b ? b.R : this.phys.ra(c, ux, uz), (A.vx - bx) * dt, (A.vz - bz) * dt, C)) continue;
      const cl = (A.vx - bx) * C.nx + (A.vz - bz) * C.nz; if (!b && cl > 0.5) b = this.phys.car(c); if (!b) { A.x -= C.nx * C.pen * 0.8; A.z -= C.nz * C.pen * 0.8; c.kx += C.nx * C.pen * 0.2; c.kz += C.nz * C.pen * 0.2; continue; }
      const k = b.im / (b.im + A.im); A.x -= C.nx * C.pen * (1 - k); A.z -= C.nz * C.pen * (1 - k); b.p.x += C.nx * C.pen * k; b.p.z += C.nz * C.pen * k; if (cl <= 0) continue; if (cl > 1.7) H.push([C.nx, C.nz, cl, 'car', C.x - A.x, C.z - A.z]);
      const d = strike(A, b, C, clamp(y + 0.5, b.y0 + 0.05, b.y1), cl > 12 ? 0.2 : 0.34, 0.3, cl > 13 ? Math.min(0.24, (cl - 13) * 0.02) : 0); b.t = 0; b.frame(); hit = Math.max(hit, d * 1.5); c.stop = Math.max(c.stop, 0.7 + Math.min(2.6, cl * 0.13)); P.esp = 0; }
    // сбитые предметы и припаркованные машины
    for (const b of this.phys.B) { if (b.car || b.y0 > y + 1.35 || b.y1 < y + 0.06 || Math.abs(b.R.x - A.x) + Math.abs(b.R.z - A.z) > 16) continue; R.x = A.x; R.z = A.z; if (!rectHit(R, b.R, (A.vx - b.v.x) * dt, (A.vz - b.v.z) * dt, C)) continue; const k = b.m < 400 ? 1 : b.im / (b.im + A.im), cl = (A.vx - b.v.x) * C.nx + (A.vz - b.v.z) * C.nz;
      A.x -= C.nx * C.pen * (1 - k); A.z -= C.nz * C.pen * (1 - k); b.wake(); b.p.x += C.nx * C.pen * k; b.p.z += C.nz * C.pen * k; const d = strike(A, b, C, clamp(y + 0.45, b.y0 + 0.04, b.y1), b.m < 400 ? 0.06 : 0.15, 0.35, b.m < 400 ? Math.min(0.3, cl * 0.018) : 0); if (cl > 1.7 && b.m > 35) H.push([C.nx, C.nz, cl * Math.min(1, 0.25 + b.m / 900), b.m < 400 ? 'pole' : 'car', C.x - A.x, C.z - A.z]); b.frame(); if (d > 0) { hit = Math.max(hit, b.m < 400 ? Math.min(6, d * 1.2 + (cl > 3 ? 2.2 : 0)) : d * 1.5); if (b.m > 900) P.esp = 0; } }
    off = 0; const [x0, z0, x1, z1] = this.lim; if (A.x > x1) push(-1, 0, A.x - x1); if (A.x < x0) push(1, 0, x0 - A.x); if (A.z > z1) push(0, -1, A.z - z1); if (A.z < z0) push(0, 1, z0 - A.z);   // край карты
    P.u = -A.x; P.s = A.z; if (A.vx !== v0x || A.vz !== v0z || A.w !== r0) { P.vx = A.vx * fx + A.vz * fz; P.vy = A.vx * fz - A.vz * fx; P.r = clamp(A.w, -3.2, 3.2); } return hit;
  }
  // удар с машиной друга: каждый считает свою половину, поэтому отлетают обе
  bump2(P, len, wid, o) {
    if (Math.abs(o.y - (P._y || 0)) > 3) return 0; const A = { x: -P.u, z: P.s, fx: Math.sin(P.psi), fz: Math.cos(P.psi), hl: len / 2, hw: wid / 2 }, B = { x: o.x, z: o.z, fx: Math.sin(o.h), fz: Math.cos(o.h), hl: o.len / 2, hw: o.wid / 2 }, C = {}, dt = P._dt || 1 / 60, vx = P.vx * A.fx + P.vy * A.fz, vz = P.vx * A.fz - P.vy * A.fx; let rx = vx - B.fx * o.v, rz = vz - B.fz * o.v; if (!rectHit(A, B, rx * dt, rz * dt, C)) return 0;
    A.x -= C.nx * C.pen * 0.5; A.z -= C.nz * C.pen * 0.5; P.u = -A.x; P.s = A.z; const ax = C.x - A.x, az = C.z - A.z, im = 1 / (SPEC.m || 1700), ii = 1 / (SPEC.Iz || 2050); rx += P.r * az; rz -= P.r * ax; const vn = rx * C.nx + rz * C.nz; if (vn <= 0) return 0; const ta = az * C.nx - ax * C.nz, j = 1.3 * vn / (2 * (im + ii * ta * ta)), nx = vx - C.nx * j * im, nz = vz - C.nz * j * im;
    P.vx = nx * A.fx + nz * A.fz; P.vy = nx * A.fz - nz * A.fx; P.r = clamp(P.r - ta * j * ii, -3, 3); P.v = Math.abs(P.vx); P.esp = 0; P._hit = [C.nx, C.nz, ax, az]; return vn;
  }
  // камера: точка внутри стены дома? Столбы, деревья и низкие вещи не мешают (в сетке района они помечены двойкой)
  shut(x, z, y, rad = 0.3) {
    for (const s of this.S?.get(key(cel(x), cel(z))) || []) { if (s.r || s.off || y > s.y1 || y + 1 < s.y0 || s.o?.up) continue; const dx = x - s.x, dz = z - s.z, lx = dx * s.c - dz * s.n, lz = dx * s.n + dz * s.c;
      if (!s.F) { if (Math.abs(lx) < s.hw + rad && Math.abs(lz) < s.hd + rad) return true; continue; }
      const F = s.F, q = F.q * s.s, gx = lx - F.x0 * s.s, gz = lz - F.z0 * s.s, i0 = Math.max(0, Math.floor((gx - rad) / q)), i1 = Math.min(F.nx - 1, Math.floor((gx + rad) / q)), j1 = Math.min(F.nz - 1, Math.floor((gz + rad) / q));
      for (let j = Math.max(0, Math.floor((gz - rad) / q)); j <= j1; j++) for (let i = i0; i <= i1; i++) if (F.G[j * F.nx + i] === 1) return true; } return false;
  }
  // какую долю пути от машины до камеры можно пройти, не попав внутрь дома (1 — всё свободно). Тонкая колонна между ними не считается
  eye(x, y, z, w) {
    const dx = w.x - x, dy = w.y - y, dz = w.z - z, l = Math.hypot(dx, dz); if (l < 1) return 1; let a = -1; const st = 0.25;
    for (let d = 0.7; ; d += st) { const e = d >= l, t = e ? 1 : d / l, b = this.shut(x + dx * t, z + dz * t, y + dy * t); if (b) { if (a < 0) a = d; if (e || d - a > 1.4) return Math.max(0, (a - 0.3) / l); } else a = -1; if (e) return 1; }
  }
  // парапеты мостов, стены тоннелей, разделитель автострады
  walls(x, z, rad, y, push) {
    const L = this.G.get(key(cel(x), cel(z))); if (!L) return; let done = null;
    for (const s of L) { if (s.n) continue; const { a, b, T } = s, tu = a.tu || b.tu, br = a.br && b.br, md = !T.city && T.med > 0; if (!tu && !br && !md || done === s.c) continue; const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = ((x - a.x) * dx + (z - a.z) * dz) / l2; if (t < 0 || t > 1 || Math.abs(a.y + (b.y - a.y) * t - y) > 2.8) continue; const l = Math.sqrt(l2), nx = -dz / l, nz = dx / l, u = (x - a.x) * nx + (z - a.z) * nz, W = tu ? TUN(T).hi : T.hwO; if (Math.abs(u) > W + 1.5) continue; done = s.c;
      if (tu || br) { if (u > W - rad) push(-nx, -nz, u - (W - rad), 0.97); else if (u < -W + rad) push(nx, nz, -W + rad - u, 0.97); }
      if (md && Math.abs(u) < 0.3 + rad) { const g = u < 0 ? -1 : 1; push(nx * g, nz * g, 0.3 + rad - Math.abs(u), 0.97); } }
  }
  // ---------- старт, карта ----------
  lanePt(L, s) { const q = L.pos(s, 0, {}); return { x: q.x, z: q.z, y: q.y, tx: q.dx, tz: q.dz }; }
  // старт — на проспекте (или главной дороге) ближе к домам, в правой полосе
  findSpawn() {
    let bx = 0, bz = 0, n = 0; for (const o of this.ed.objs.list.values()) if (BLD[o.k] && o.k !== 'lamp' || PROP[o.k]?.bld) { bx += o.x; bz += o.z; n++; } if (n) { bx /= n; bz /= n; } let best = null, bd = 1e18;
    for (const L of this.ed.traffic.lanes) { if (L.i !== L.n - 1 || L.len < 40 || L.c.p.some(p => p.tu || p.br)) continue; const q = this.lanePt(L, L.len * 0.4), near = [...this.ed.objs.list.values()].reduce((k, o) => k + (BLD[o.k] && Math.hypot(o.x - q.x, o.z - q.z) < 160 ? 1 : 0), 0), d = Math.hypot(q.x - bx, q.z - bz) - Math.min(near, 25) * 40 - ({ avenue: 500, street: 260, road: 150, hwy: 100, dirt: -400 }[L.t] || 0); if (d < bd) { bd = d; best = q; } }
    this.spawnPt = best || { x: 0, z: 0, y: undefined, tx: 0, tz: 1 }; this.marina = { x: this.spawnPt.x, z: this.spawnPt.z };
  }
  put(P, p) { P.u = -p.x; P.s = p.z; P.psi = Math.atan2(p.tx, p.tz); P._y = this.lastY = p.y; this.inTun = false; for (const c of this.ed.traffic.cars.slice()) if (Math.hypot(c.x - p.x, c.z - p.z) < 14) { const T = this.ed.traffic; T.kill(c); if (!T.drop(c)) T.cars.splice(T.cars.indexOf(c), 1); } }
  // место старта: 'view' — смотровая на вершине, 'home' — гараж белой виллы; n — которое место занимает машина (друзья встают рядом)
  spot(at, n = 0) {
    const O = [...this.ed.objs.list.values()], near = (k, x, z) => O.filter(o => o.k === k).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0], o = at === 'view' ? near('e_look', 0, 0) : at === 'home' ? near('e_vila6', ...HOME) : null; if (!o) return null;
    const [a, b, u, v] = at === 'view' ? BAYS[n % BAYS.length] : [n & 1 ? 10.7 : 6.1, n > 1 ? 19.6 : 9.7, 0, 1], c = Math.cos(o.r), s = Math.sin(o.r); return { o, x: o.x + a * c + b * s, z: o.z - a * s + b * c, y: o.y + 0.06, tx: u * c + v * s, tz: -u * s + v * c, inn: at === 'home' && n < 2 };
  }
  startAt(P, at, n) { const q = this.spot(at, n); if (!q) return this.spawn(P); this.lastOK = null; this.spawnPt = q; this.marina = { x: q.x, z: q.z }; this.put(P, q); if (q.inn) this.ed.objs.props.lots.wake(q.o); }
  // в начале — на старт, после падения в воду — туда, где последний раз ехал по дороге
  spawn(P) { this.put(P, this.lastOK || this.spawnPt); }
  travel(P, p) { this.put(P, p); Object.assign(P, { vx: 0, vy: 0, v: 0, r: 0, sink: 0 }); }
  nearestSample(x, z) { let b = null, bd = 1e18; for (const L of this.ed.traffic.lanes) { if (L.i !== L.n - 1) continue; for (let s = Math.min(6, L.len / 2); s < L.len; s += 6) { const k = L.p[L.find(L.dir > 0 ? s : L.len - s)]; if (k.tu) continue; const q = L.pos(s, 0, {}), d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; b = [L, s]; } } } return b ? this.lanePt(...b) : this.spawnPt; }
  mapMode(on) { this.mapOn = on; }
  // автор поменял город: прохожесть, заезды и предметы — заново; машина остаётся на месте, если там не вырос дом
  fresh(P) {
    const ok = this.lastOK, age = this.age; this.ed.traffic.calm(); this.play?.leave(); this.enter(); this.age = age; this.lastOK = ok; const x = -P.u, z = P.s, s = this.surf(x, z, P._y, {});
    if (!s.tu && (s.y < 0.2 || !s.road && this.ed.blocked(x, z, 1.2))) this.travel(P, this.nearestSample(x, z)); else if (P._y < s.y) P._y = this.lastY = s.y;
  }
  // ---------- кадр ----------
  update(dt, t, x, z, P) {
    this.t = t; this.age = (this.age || 0) + dt; const e = this.ed, cam = this.camera.position, E = P ? { x, y: P._y + 2, z } : cam;
    if (P) { this.lastY = P._y; const s = this.surf(x, z, P._y, this._h); this.inTun = s.tu > 0; if (s.road && !s.tu && P.v > 2) this.lastOK = { x, z, y: s.y, tx: Math.sin(P.psi), tz: Math.cos(P.psi) }; }
    e.objs.flush(); const w = this.mapOn ? null : wedge(this.camera); e.traffic.w = w; e.objs.trees.refresh({ position: this.mapOn ? cam : E }, false, w); e.objs.props.refresh(E.x, E.y, E.z, w); e.roads.signals(E, w); e.objs.fields.refresh(E.x, E.y, E.z, t); tick(t, this.clock.L.night || 0, this.clock.h); e.tc?.refresh(E, this.camera, w, this.clock.L.night || 0, t, P); this.grass?.refresh(cam, w, P); e.ter.WU.uT.value = t; e.ter.water.material.envMapIntensity = 1.1 - 0.95 * (this.clock.L.night || 0); e.roads.SIGT.value = this.sigT?.(t) ?? t; for (const f of e.objs.W.anim) f();
    if (MODELS.size !== e.modN) { e.modN = MODELS.size; if (e.objs.trees.build()) { e.objs.treesDirty = true; } this.grass?.fresh(); }
    if (this.miss && (this.mT = (this.mT || 0) + dt) > 3) { this.mT = 0; this.solids(); }
    if (e.graphDirty) { e.graphDirty = false; e.traffic.closed(); }   // догрузились дома и предметы — уточнить, какие заезды перекрыты
    if (P && e.locked && e.slot === 'city' && (this.liveT += dt) > 120) { this.liveT = 0; e.live().then(q => { if (q && this.on) { this.fresh(P); e.toast('Город обновился: автор его поменял'); } }); }
    if (dt > 0) this.clock.update(dt); const nt = this.clock.L.night || 0;
    if (P) this.play.update(dt, x, z, P); if (dt > 0) { this.phys.step(Math.min(dt, 0.1)); this.play.move(); }
    if (P) { const fx = Math.sin(P.psi), fz = Math.cos(P.psi); const C = { x, y: P._y, z, fx, fz, v: P.vx, len: 4.7, wid: 1.95, more: this.mates?.() }; e.traffic.update(dt, E, C, nt); e.tc?.crowd?.update(dt, this, this.camera, w, E, C); e.objs.props.lots.step(dt, { x, y: P._y, z, v: P.vx, go: P.thr > 0.05 || P.brk > 0.05 }); } else { e.traffic.update(dt, E, null, nt); e.tc?.crowd?.update(dt, this, this.camera, w, E, null); }
  }
}
