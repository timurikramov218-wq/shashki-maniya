// Сольмара — открытый мир «Шашкомании»: свой средиземноморский край у моря. Город Порто-Сольмара на берегу,
// деревни на холмах, автострада А1 по кругу, береговая дорога с тоннелями и виадуками, серпантин в горы,
// ущелье с рекой, фестиваль «Шашки Фест» и автодром. Мир собирается из модулей js/w/*:
// map — рельеф и план, net — сеть дорог, terrain — сетка высот и плитки земли, roads — полотно, мосты, тоннели,
// water — море, flora — растительность и камни, build — город, деревни, церкви, крепость, clock — время суток и погода.
import * as THREE from 'three';
import { HALF, SEA_Y, TOWNS, FEST, RING, GORGE, coastZ, clamp, rng } from './w/map.js';
import { buildNet, roadAt, gkey } from './w/net.js';
import { buildHeights, buildLayers, buildTiles, refreshTiles, gH } from './w/terrain.js';
import { buildRoadMeshes, WET, structMats } from './w/roads.js';
import { buildSea, waterSync } from './w/water.js';
import { buildFlora, refreshFlora } from './w/flora.js';
import { buildTowns, bldCollide } from './w/build.js';
import { Clock } from './w/clock.js';
import { NPC_SPECS, MODELS } from './cars.js';
export { HALF };

const rnd = rng(9137), rr = (a, b) => a + rnd() * (b - a);
const NV = 1281, N = 1280, CELL = 2 * HALF / N;

export class World {
  constructor(scene, road) {
    this.scene = scene; this.road = road; this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.built = false; this.npcs = []; this.big = []; this.anim = []; this.col = []; this.events = [];
    this.clock = new Clock(); this.key = 'sol'; this.ringClip = -1600;
    this.title = ['Сольмара', 'Открытый мир · море, горы, город, фестиваль'];
    this._q = {}; this._f = {}; this._h = {}; this._s = {}; this._w = {};
  }
  light() { return this.clock.light(); }

  // ---------- постройка ----------
  build(renderer) {
    if (this.built) return; this.built = true; this.renderer = renderer;
    const t0 = performance.now(), T = this.times = {}, mark = k => { T[k] = Math.round(performance.now() - t0); };
    buildNet(this); mark('net');
    buildHeights(this); mark('heights');
    buildLayers(this); mark('layers');
    this.mats = structMats(this.road.M);
    buildTiles(this, this.road.groundMat('sol')); mark('tiles');
    buildRoadMeshes(this); mark('roads');
    this.buildLinkGrid(); buildTowns(this); mark('towns');
    buildSea(this, renderer); mark('sea');
    buildFlora(this); mark('flora');
    this.buildWalls(); this.buildColGrid(); this.buildLines(); this.findSpawn();
    this.initTraffic(); mark('traffic');
    this.group.traverse(o => { if (o.isMesh && !o.isInstancedMesh) o.receiveShadow = true; });
    this.ms = performance.now() - t0;
  }
  // стены вдоль дорог (для столкновений): отбойники, парапеты мостов, стены тоннелей, разделитель автострады
  buildWalls() {
    for (const R of this.roads) { R.wl = new Float32Array(R.n + 1); R.wr = new Float32Array(R.n + 1); R.med = new Uint8Array(R.n + 1); }
    for (const { R, i, j, u } of this.rails || []) for (let k = i; k <= j; k++) { if (u > 0) R.wr[k] = u; else R.wl[k] = -u; }
    for (const { R, i, j } of this.bridges || []) for (let k = i; k <= j; k++) R.wl[k] = R.wr[k] = R.hw + 0.05;
    for (const { R, a, b } of this.tunnels || []) for (let k = a; k <= b; k++) R.wl[k] = R.wr[k] = R.hw + 1.2;
    for (const R of this.mwMedian || []) R.med.fill(1);
  }
  // деревья и камни — круги в сетке 32 м
  buildColGrid() {
    const cg = this.cg = new Map();
    for (const c of this.col) { const key = Math.floor((c.z + HALF) / 32) * 1000 + Math.floor((c.x + HALF) / 32); let L = cg.get(key); if (!L) cg.set(key, L = []); L.push(c); }
  }
  // съезды-дуги на перекрёстках — тоже асфальт
  buildLinkGrid() {
    const lg = this.lg = new Map();
    (this.linkPts || []).forEach((lk, li) => { for (let s = 0; s < lk.pts.length - 1; s++) { const a = lk.pts[s], b = lk.pts[s + 1], r = lk.hw + 1;
      for (let gx = Math.floor((Math.min(a[0], b[0]) - r + HALF) / 24); gx <= Math.floor((Math.max(a[0], b[0]) + r + HALF) / 24); gx++)
        for (let gz = Math.floor((Math.min(a[1], b[1]) - r + HALF) / 24); gz <= Math.floor((Math.max(a[1], b[1]) + r + HALF) / 24); gz++) { const key = gz * 1000 + gx; let L = lg.get(key); if (!L) lg.set(key, L = []); L.push(li, s); } } });
  }
  linkAt(x, z) {
    const L = this.lg.get(gkey(x, z)); if (!L) return null;
    let best = null, bd = 1e9;
    for (let q = 0; q < L.length; q += 2) { const lk = this.linkPts[L[q]], s = L[q + 1], a = lk.pts[s], b = lk.pts[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
      if (d < lk.hw - 0.8 && d < bd) { bd = d; best = lk.y0 + (lk.y1 - lk.y0) * (s + t) / (lk.pts.length - 1) + 0.02; } }
    return best;
  }
  // линии дорог для мини-карты: кусками по ~300 м с рамкой (рисуются только ближние)
  buildLines() {
    this.lines = [];
    for (const R of this.roads) { const st = R.type === 'street' ? 3 : 4; let pts = [];
      const flush = () => { if (pts.length < 4) return; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 1]); z1 = Math.max(z1, pts[i + 1]); }
        this.lines.push({ pts, bb: [x0, z0, x1, z1], name: R.name, mw: R.type === 'mw', closed: false }); };
      for (let i = 0; i <= R.n; i += st) { pts.push(R.x[i], R.z[i]); if (pts.length >= 200) { flush(); pts = [R.x[i], R.z[i]]; } }
      pts.push(R.x[R.n], R.z[R.n]); flush(); }
  }
  // старт: кольцо фестиваля, южная сторона, правая полоса
  findSpawn() {
    const R = this.roadById.fring || this.roads[0]; let bi = 0, bd = 1e18;
    for (let i = 0; i <= R.n; i++) { const d = (R.x[i] - FEST.x) ** 2 + (R.z[i] - (FEST.z - 260)) ** 2; if (d < bd) { bd = d; bi = i; } }
    const lane = (R.T.lanes && R.T.lanes[0]) || 1.9;
    this.spawnPt = { x: R.x[bi] - R.tz[bi] * lane, z: R.z[bi] + R.tx[bi] * lane, tx: R.tx[bi], tz: R.tz[bi], y: R.y[bi] + 0.045 };
    this.marina = { x: this.spawnPt.x, z: this.spawnPt.z };
  }

  // ---------- поверхность ----------
  // под точкой: дорога (из нескольких уровней — ближайшая по высоте к yRef) или земля
  surf(x, z, yRef, o) {
    const q = this._q, p = roadAt(this, x, z, yRef, q), g = gH(this, x, z);
    if (p && (yRef === undefined ? q.y > g - 4 : Math.abs(q.y - yRef) < 2.6)) { o.y = q.y + 0.045; o.road = true; o.p = p; o.sand = 0; return o; }
    const ly = this.linkAt(x, z);
    if (ly !== null && (yRef === undefined || Math.abs(ly - yRef) < 2.6) && ly > g - 0.5) { o.y = ly; o.road = true; o.p = null; o.sand = 0; return o; }
    o.y = g; o.road = false; o.p = null;
    const i = clamp(Math.round((x + HALF) / CELL), 0, N), j = clamp(Math.round((z + HALF) / CELL), 0, N); o.sand = this.EXT[(j * NV + i) * 3] > 120 ? 1 : 0;
    return o;
  }
  surfY(x, z, yRef) { return this.surf(x, z, yRef, this._s).y; }
  // самая верхняя поверхность (мосты, путепроводы, земля) — для карты
  topY(x, z) { const q = this._q, p = roadAt(this, x, z, undefined, q), g = gH(this, x, z); return p && q.y > g ? q.y + 0.045 : g; }
  // высота для камеры: на уровне игрока (под мостом — земля, на мосту — мост, в тоннеле — дорога тоннеля)
  height(x, z) {
    if (!this.built) return 0;
    if (this.mapOn || this.lastY === undefined) return this.topY(x, z);
    const s = this.surf(x, z, this.lastY, this._h);
    return !s.road && this.inTun ? this.lastY : s.y;
  }
  // «кадр трассы» для машины: начало в (0, P.s), право — −x; высота, уклоны и покрытие — по поверхности под машиной
  frame(P, o) {
    const x = -P.u, z = P.s, s = this.surf(x, z, P._y, this._f), y = s.y, p = s.p, road = s.road, sand = s.sand;
    const c = Math.sin(P.psi || 0), cz = Math.cos(P.psi || 0), L = 1.4;
    const hf = this.surfY(x + c * L, z + cz * L, y), hb = this.surfY(x - c * L, z - cz * L, y), hl = this.surfY(x + cz * 0.9, z - c * 0.9, y), hr = this.surfY(x - cz * 0.9, z + c * 0.9, y);
    o.x = 0; o.z = z; o.y = y; o.h = 0; o.fx = 0; o.fz = 1; o.rx = -1; o.rz = 0; o.k = 0;
    o.grade = clamp((hf - hb) / (2 * L), -0.8, 0.8); o.roll = Math.atan(clamp((hl - hr) / 1.8, -1, 1)) * 0.9;
    o.tun = !!(p && p.tun); o.br = !!(p && p.br); o.off = 0; o.riv = 0; o.road = road; o.sand = sand;
    P._y = y;
    return o;
  }

  // ---------- столкновения: деревья, камни, машины, отбойники, парапеты, стены тоннелей, край карты ----------
  collide(P, len, wid) {
    let x = -P.u, z = P.s, hit = 0;
    const fx = Math.sin(P.psi), fz = Math.cos(P.psi), rad = wid * 0.5, yRef = P._y;
    let Vx = P.vx * fx + P.vy * Math.cos(P.psi), Vz = P.vx * fz - P.vy * Math.sin(P.psi);
    // fr — трение вдоль препятствия: о дерево — сильное, вдоль отбойника — скользит
    const push = (nx, nz, pen, fr = 0.85) => { x += nx * pen; z += nz * pen; const vn = Vx * nx + Vz * nz; if (vn < 0) { hit = Math.max(hit, -vn); Vx -= 1.25 * vn * nx; Vz -= 1.25 * vn * nz; Vx *= fr; Vz *= fr; } };
    for (const off of [len * 0.3, -len * 0.3]) {
      const cx = x + fx * off, cz = z + fz * off, gi = Math.floor((cx + HALF) / 32), gj = Math.floor((cz + HALF) / 32);
      for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) { const L = this.cg.get(j * 1000 + i); if (!L) continue;
        for (const c of L) { const dx = cx - c.x, dz = cz - c.z, d = Math.hypot(dx, dz), m = c.r + rad; if (d < m && d > 1e-3) push(dx / d, dz / d, m - d); } }
      for (const c of this.npcs) { if (!c.R) continue; const m = c.mesh, d0 = m.userData; if (yRef !== undefined && Math.abs(m.position.y - yRef) > 3) continue;
        const ux = Math.sin(m.rotation.y), uz = Math.cos(m.rotation.y), cl = (d0.len || 4.6) * 0.27, r = (d0.wid || 1.9) * 0.5;
        for (const s of [cl, -cl]) { const ex = m.position.x + ux * s, ez = m.position.z + uz * s, dx = cx - ex, dz = cz - ez, d = Math.hypot(dx, dz), mm = r + rad; if (d < mm && d > 1e-3) { const h0 = hit; push(dx / d, dz / d, mm - d); if (hit > h0 + 1) { c.stop = 4; c.v *= 0.3; } } } }
      this.walls(x + fx * off, z + fz * off, rad, yRef, push);
      bldCollide(this, x + fx * off, z + fz * off, rad, yRef, push);
    }
    const B = HALF - 40;
    if (x > B) push(-1, 0, x - B); if (x < -B) push(1, 0, -B - x); if (z > B) push(0, -1, z - B); if (z < -B) push(0, 1, -B - z);
    if (hit) { P.u = -x; P.s = z; P.vx = Vx * fx + Vz * fz; P.vy = Vx * Math.cos(P.psi) - Vz * Math.sin(P.psi); P.r *= 0.6; }
    return hit;
  }
  walls(cx, cz, rad, yRef, push) {
    const L = this.rg.get(gkey(cx, cz)); if (!L) return;
    const seen = this._w; for (const k in seen) delete seen[k];
    for (const id of L) { const p = this.rs[id], dx = cx - p.x, dz = cz - p.z, al = dx * p.tx + dz * p.tz; if (al < -1.6 || al > 1.6) continue;
      if (yRef !== undefined && Math.abs(p.y - yRef) > 3) continue;
      const R = this.roads[p.ri], k = p.i; if (seen[p.ri]) continue; seen[p.ri] = 1;
      const nx = -p.tz, nz = p.tx, u = dx * nx + dz * nz, wr = R.wr[k], wl = R.wl[k];
      if (Math.abs(u) > R.hw + 3) continue;
      if (wr && u > wr - rad && u < wr + rad) { if (u < wr) push(-nx, -nz, u - (wr - rad), 0.97); else push(nx, nz, wr + rad - u, 0.97); }
      if (wl && u < -wl + rad && u > -wl - rad) { if (u > -wl) push(nx, nz, -wl + rad - u, 0.97); else push(-nx, -nz, u + wl + rad, 0.97); }
      if (R.med[k] && Math.abs(u) < 0.3 + rad) { const sg = u < 0 ? -1 : 1; push(nx * sg, nz * sg, 0.3 + rad - Math.abs(u), 0.97); }
    }
  }

  // ---------- игра ----------
  show(v) { this.group.visible = v; }
  mapMode(on) { this.mapOn = on; if (on) for (const b of this.big) b.o.visible = true; else this.lastB = null; }
  spawn(P) { const p = this.spawnPt; P.u = -p.x; P.s = p.z; P.psi = Math.atan2(p.tx, p.tz); P._y = p.y; this.lastY = p.y; this.inTun = false; this.lastN = this.lastB = null; }
  travel(P, p) { P.u = -p.x; P.s = p.z; P.psi = Math.atan2(p.tx, p.tz); P._y = p.y === undefined ? undefined : p.y + 0.045; this.lastY = P._y; this.inTun = false; Object.assign(P, { vx: 0, vy: 0, v: 0, r: 0, sink: 0 }); this.lastN = this.lastC = this.lastB = null; }
  // ближайшая точка дорог (кроме тоннелей) — для быстрого перемещения по карте
  nearestSample(x, z) { let b = null, bd = 1e18; for (const p of this.rs) { if (p.tun) continue; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = p; } } return b; }
  nearestSampleFast(x, z) { const gi = Math.floor((x + HALF) / 24), gj = Math.floor((z + HALF) / 24); let b = null, bd = 1e18;
    for (let j = gj - 3; j <= gj + 3; j++) for (let i = gi - 3; i <= gi + 3; i++) { const L = this.rg.get(j * 1000 + i); if (!L) continue; for (const k of L) { const p = this.rs[k], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = p; } } }
    return b; }
  // подписи на большой карте
  get labels() {
    const g = GORGE[4];
    return [...TOWNS.map(t => ({ name: t.name, x: t.x, z: t.z, kind: 'vil' })),
      { name: FEST.name, x: FEST.x, z: FEST.z, kind: 'poi' }, { name: RING.name, x: RING.x, z: RING.z, kind: 'poi' },
      { name: 'Ущелье Гроттаскура', x: g[0] + 120, z: g[1], kind: 'poi' }, { name: 'Монте-Кальва', x: -300, z: 3700, kind: 'peak' },
      { name: 'Виноградники', x: 2300, z: -900, kind: 'poi' }, { name: 'Золотой пляж', x: 700, z: coastZ(700) + 40, kind: 'poi' },
      { name: 'Автострада А1', x: 2950, z: 300, kind: 'poi' }, { name: 'Лазурное море', x: 0, z: -3350, kind: 'lake' }];
  }
  waterSync(t, sunDir, sunC, sunI, amb) { waterSync(this, t, sunDir, sunC, sunI, amb, this.scene.fog?.color, this.clock.mix.rain); }

  // ---------- машины на дорогах ----------
  // едут по своей полосе (правостороннее движение), тормозят перед поворотами, игроком и друг другом;
  // в конце дороги сворачивают на ту, к которой она примыкает; далеко уехавшие переставляются ближе
  initTraffic() {
    for (const R of this.roads) {   // безопасная скорость в повороте: по углу поворота на ±15 м
      const n = R.n, m = Math.max(1, Math.round(15 / R.step)), vs = R.vs = new Float32Array(n + 1);
      for (let i = 0; i <= n; i++) { const a = R.closed ? (i - m + n) % n : Math.max(0, i - m), b = R.closed ? (i + m) % n : Math.min(n, i + m);
        const cr = R.tx[a] * R.tz[b] - R.tz[a] * R.tx[b], dt = R.tx[a] * R.tx[b] + R.tz[a] * R.tz[b], ang = Math.abs(Math.atan2(cr, dt)), L = Math.max(3, (R.closed ? 2 * m : b - a) * R.step);
        vs[i] = Math.min(60, Math.sqrt(3.2 * L / Math.max(ang, 1e-3))); }
      for (let pass = 0; pass < 2; pass++) { const d = 2 * 2.6 * R.step;   // тормозить заранее (≈2,6 м/с²)
        for (let i = n - 1; i >= 0; i--) vs[i] = Math.min(vs[i], Math.sqrt(vs[i + 1] ** 2 + d));
        for (let i = 1; i <= n; i++) vs[i] = Math.min(vs[i], Math.sqrt(vs[i - 1] ** 2 + d)); }
    }
    this.npcs = []; if (!this.traffic) return;
    const types = Object.keys(NPC_SPECS).filter(k => NPC_SPECS[k][1] !== 'semi' && !/^C_/.test(k) && (!/^P_/.test(k) || MODELS.has('npc2'))); if (!types.length) return;
    for (let i = 0; i < 18; i++) { const m = this.traffic.take(0, types[(i * 7 + 3) % types.length]); this.traffic.group.remove(m); this.group.add(m); m.visible = false; this.npcs.push({ mesh: m, R: null, k: 0, dir: 1, v: 0, vmax: 20, lane: 1.9, stop: 0, ox: 0, oz: 0 }); }
  }
  npcLane(c, R) { const L = R.T.lanes, li = Math.floor(rnd() * L.length), [v0, v1] = R.T.vmax; c.lane = L[li]; c.vmax = L.length > 1 ? v1 - (v1 - v0) * (li + rnd()) / L.length : rr(v0, v1); }
  placeNpc(c, px, pz, far) {
    for (let tries = 0; tries < 30; tries++) {
      const a = rnd() * 6.28, d = rr(far ? 380 : 90, far ? 720 : 600), p = this.nearestSampleFast(px + Math.cos(a) * d, pz + Math.sin(a) * d); if (!p) continue;
      const R = this.roads[p.ri]; if (!R.T.lanes.length) continue;
      if (Math.hypot(p.x - px, p.z - pz) < (far ? 330 : 80)) continue;
      if (this.npcs.some(o => o !== c && o.R === R && Math.abs(o.k - p.i) * R.step < 60)) continue;
      c.R = R; c.k = p.i; c.dir = rnd() < 0.5 ? 1 : -1; c.stop = 0; c.ox = c.oz = 0; this.npcLane(c, R); c.v = Math.min(c.vmax, R.vs[p.i]); c.mesh.visible = true; return true;
    }
    c.mesh.visible = false; c.R = null; return false;
  }
  // конец дороги: на дорогу, к которой примыкает (в случайную сторону), или разворот; рывок сглаживается смещением
  npcEnd(c) {
    const R = c.R, end = c.k > R.n ? 1 : 0, E = R.ends[end], m = c.mesh.position;
    if (E && E.Q.T.lanes.length) { c.R = E.Q; c.k = E.k; c.dir = rnd() < 0.5 ? 1 : -1; this.npcLane(c, E.Q); }
    else { c.dir = -c.dir; c.k = clamp(c.k, 0, R.n); }
    const p = this.npcPos(c); c.ox = m.x - p[0]; c.oz = m.z - p[1];
  }
  npcPos(c) {
    const R = c.R, i = Math.min(R.n - 1, Math.max(0, Math.floor(c.k))), t = clamp(c.k - i, 0, 1), b = i + 1;
    const tx = R.tx[i] + (R.tx[b] - R.tx[i]) * t, tz = R.tz[i] + (R.tz[b] - R.tz[i]) * t, tl = Math.hypot(tx, tz) || 1, ux = tx / tl * c.dir, uz = tz / tl * c.dir;
    return [R.x[i] + (R.x[b] - R.x[i]) * t - uz * c.lane, R.z[i] + (R.z[b] - R.z[i]) * t + ux * c.lane, R.y[i] + (R.y[b] - R.y[i]) * t + 0.065, ux, uz, (R.y[b] - R.y[i]) / R.step * c.dir];
  }
  stepTraffic(dt, px, pz, P) {
    const fx = P ? Math.sin(P.psi) : 0, fz = P ? Math.cos(P.psi) : 1, py = P ? P._y : undefined;
    for (const c of this.npcs) {
      const m = c.mesh;
      if (!c.R || Math.hypot(m.position.x - px, m.position.z - pz) > 900) { if (!this.placeNpc(c, px, pz, !!c.R)) continue; }
      const R = c.R, d = m.userData;
      let want = c.vmax; c.stop = Math.max(0, c.stop - dt); if (c.stop > 0) want = 0;
      const i0 = clamp(Math.round(c.k), 0, R.n), hx = R.tx[i0] * c.dir, hz = R.tz[i0] * c.dir;
      // впереди игрок — притормозить
      const dx = px - m.position.x, dz = pz - m.position.z, ahead = dx * hx + dz * hz;
      if (ahead > 0 && ahead < 40 && Math.abs(-dx * hz + dz * hx) < 3.2 && (py === undefined || Math.abs(py - m.position.y) < 3)) want = Math.min(want, Math.max(0, (ahead - 9) * 0.5) + (P ? Math.max(0, P.vx * (fx * hx + fz * hz)) : 0));
      // и машины впереди в той же полосе
      for (const o of this.npcs) if (o !== c && o.R === R && o.dir === c.dir && o.lane === c.lane) { let g = (o.k - c.k) * c.dir * R.step; if (R.closed) { const Lr = R.n * R.step; g = ((g % Lr) + Lr) % Lr; } if (g > 0 && g < 35) want = Math.min(want, o.v * 0.9 + Math.max(0, g - 12) * 0.4); }
      // повороты: скорость по кривизне здесь и метрах в 25 впереди
      const ka = R.closed ? ((Math.round(c.k + c.dir * 8) % R.n) + R.n) % R.n : clamp(Math.round(c.k + c.dir * 8), 0, R.n); want = Math.min(want, R.vs[ka], R.vs[i0] + 1);
      c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v)); c.brk = want < c.v - 0.5;
      c.k += c.dir * c.v * dt / R.step;
      if (R.closed) c.k = (c.k + R.n) % R.n; else if (c.k < 0 || c.k > R.n) this.npcEnd(c);
      const q = this.npcPos(c), e = Math.exp(-dt * 1.4); c.ox *= e; c.oz *= e;
      m.position.set(q[0] + c.ox, q[2], q[1] + c.oz);
      m.rotation.set(-Math.atan(q[5]), Math.atan2(q[3], q[4]), 0);
      for (const w of d.wheels || []) w.spin.rotation.x += Math.min(0.32, c.v * dt / (d.R || 0.33));
      const br = d.brake; if (br) { if (br.isSpriteMaterial) br.opacity = c.brk ? 1 : 0.12; else br.emissiveIntensity = c.brk ? 6 : 1; }
    }
  }

  update(dt, t, x, z, P) {
    if (!this.built) return;
    if (P) { this.lastY = P._y; const s = this.surf(x, z, P._y, this._h); this.inTun = !!(s.p && s.p.tun); }
    // подробная земля: после перемещения — вся сразу, на ходу — по плитке за кадр
    if (!this.lastT || this.tilesLeft || Math.hypot(x - this.lastT[0], z - this.lastT[1]) > 40) { const first = !this.lastN; this.lastT = [x, z]; this.tilesLeft = refreshTiles(this, x, z, first ? 99 : 1); }
    if (!this.lastN || Math.hypot(x - this.lastN[0], z - this.lastN[1]) > 8) { this.lastN = [x, z]; refreshFlora(this, x, z); }
    if (!this.mapOn && (!this.lastB || Math.hypot(x - this.lastB[0], z - this.lastB[1]) > 50)) { this.lastB = [x, z]; for (const b of this.big) b.o.visible = Math.hypot(b.x - x, b.z - z) < b.far; }
    if (dt > 0) { this.clock.update(dt); this.stepTraffic(Math.min(dt, 0.05), x, z, P); }
    WET.value = this.clock.wet;
    for (const f of this.anim) f(dt, t);
  }
}
