// Машины города. Каждая машина живёт всё время: у неё свой маршрут, она ездит по карте туда-сюда и никуда не исчезает
// (вдали рисуется простой моделью, вблизи — подробной). Дороги превращаются в полосы, перекрёстки — в дуги поворотов.
// Правила: правостороннее движение, дистанция, скорость в поворотах, нужная полоса заранее, поворотник до поворота и в нём,
// светофоры, при повороте налево — пропустить встречных, без светофора — главная дорога и помеха справа, на занятый
// перекрёсток не выезжают. В тупике машина разворачивается. Игрока машины видят: тормозят, а если он стоит — объезжают.
import * as THREE from 'three';
import { RT, sigState } from './roads.js';
import { NPC_SPECS, MODELS } from '../cars.js';
import { clamp, lerp } from './common.js';
import { BLD, dims } from './models.js';
import { PROP, farCar } from './props.js';
import { part, seen } from './lod.js';
import { Fleet } from './fleet.js';

const LANES = { street: [1.8], st4: [1.78, 5.2], bul: [3.95, 7.45, 10.9], avenue: [3.35, 6.85], dbl: [7.1, 10.8], road: [1.88], hwy: [3.475, 7.225, 10.8], dirt: [1.3], drag: [3], pfr: [2.05], pfl: [1.2], amr: [1.78] };
const inDu = (x, z) => z < -940 && x > -780 && x < 905;
const VMAX = { street: 12.5, st4: 14, bul: 17, dbl: 15, avenue: 16, road: 18, hwy: 27, dirt: 8, drag: 10, pfr: 9.5, pfl: 6, amr: 10 }, RANK = { dirt: 0, drag: 0, pfl: 0, pfr: 1, amr: 1, street: 1, st4: 2, road: 2, avenue: 3, bul: 3.5, dbl: 3.4, hwy: 4 }, DENS = { drag: 0, pfl: 0, pfr: 1, amr: 1.7, dirt: 0.35, street: 1.5, st4: 1.9, bul: 2.1, dbl: 1.8, road: 1, avenue: 1.8, hwy: 0.75 };
const ACC = 2.3, DEC = 2.8, NEAR = 190, NREAL = 22, LODD = 74, FLEET = 112, SLOW = 95, CAP = 490, TAU = Math.PI * 2;
const O = {}, Q = {}, M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), Q2 = new THREE.Quaternion(), S1 = new THREE.Vector3(), C1 = new THREE.Color();

// средний цвет кузова каждой модели (для простых машин вдали)
const TINT = {"Bmw4":[0.408,0.413,0.41],"Clio":[0.315,0.022,0.033],"Cruze":[0.245,0.062,0.074],"Golf7":[0.205,0.312,0.376],"Kia_Ceed":[0.516,0.497,0.499],"Mazda2":[0.212,0.429,0.189],"Mazda3":[0.343,0.029,0.046],"Skoda_Octavia":[0.339,0.355,0.385],"Freelander":[0.039,0.125,0.28],"Ford_Excursion":[0.033,0.032,0.032],"Chevy":[0.203,0.041,0.05],"Ford_F150":[0.555,0.518,0.448],"Vw_Amorak":[0.161,0.125,0.1],"Ford_Transit":[0.308,0.037,0.049],"Ford_E150":[0.496,0.496,0.495],"Mb_Sprinter":[0.391,0.397,0.408],"Maxity":[0.547,0.555,0.572],"Nissan_Atlas":[0.382,0.409,0.441],"Truck1":[0.457,0.465,0.517],"Mb_Unimog":[0.472,0.478,0.481],"P_Compact":[0.003,0.297,0.529],"P_Coupe":[0.008,0.027,0.227],"P_Hatch":[0.52,0.393,0.008],"P_Minivan":[0.062,0.036,0.033],"P_Offroad":[0.013,0.015,0.009],"P_Pickup":[0.03,0.05,0.033],"P_Sedan":[0.09,0.073,0.027],"P_Sport":[0.324,0.014,0.013],"P_Suv":[0.053,0.051,0.051],"P_Wagon":[0.041,0.076,0.084],"C_Taxi":[0.59,0.206,0.017],"C_Police":[0.251,0.25,0.25],"C_Ambulance":[0.626,0.516,0.518],"C_Service":[0.519,0.423,0.445],"C_Towtruck":[0.571,0.2,0.007],"C_Postvan":[0.262,0.243,0.119]};

// ---------- полоса: часть цепочки дороги в одну сторону; s — метры по ходу, lat — смещение вправо ----------
class Lane {
  constructor(c, dir, i, n) { this.c = c; this.p = c.p; this.dir = dir; this.i = i; this.n = n; this.t = c.t; this.off = LANES[c.t][i]; this.len = c.p[c.p.length - 1].s; this.out = []; this.cars = []; this.vmax = VMAX[c.t] * (n > 1 ? 1.06 - 0.1 * i : 1); this.set = this.len < 14 ? 1 : 5.2; }
  find(s) { const P = this.p; let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P[m].s <= s) a = m; else b = m; } return a; }
  pos(s, lat, o) {
    const P = this.p, q = this.dir > 0 ? s : this.len - s, k = this.find(q), a = P[k], b = P[k + 1], f = b.s > a.s ? (q - a.s) / (b.s - a.s) : 0, g = clamp(f, 0, 1);
    let dx = a.dx + (b.dx - a.dx) * g, dz = a.dz + (b.dz - a.dz) * g; const l = Math.hypot(dx, dz) || 1; dx = dx / l * this.dir; dz = dz / l * this.dir; const u = this.off + lat;
    o.x = a.x + (b.x - a.x) * f - dz * u; o.z = a.z + (b.z - a.z) * f + dx * u; o.y = a.y + (b.y - a.y) * g; o.dx = dx; o.dz = dz; return o;
  }
  v(s) { const V = this.vs, k = this.find(this.dir > 0 ? s : this.len - s); return Math.min(this.vmax, V[k], V[k + 1]); }
}
// ---------- проезд перекрёстка: кривая от конца одной полосы до начала другой ----------
class Turn {
  constructor(A, B, node, arm, oarm) {
    this.from = A; this.to = B; this.node = node; this.arm = arm; this.oarm = oarm; this.cars = []; this.conf = new Set(); this.isT = true;
    const a = A.pos(A.len, 0, {}), b = B.pos(0, 0, {}), d = Math.hypot(b.x - a.x, b.z - a.z), dot = a.dx * b.dx + a.dz * b.dz, r = -b.dx * a.dz + b.dz * a.dx, an = this.an = Math.atan2(r, dot);
    this.turn = Math.abs(an) > 2.7 ? 2 : an > 0.55 ? 1 : an < -0.55 ? -1 : 0; let h0 = d * 0.36, h1 = h0;   // 1 — направо, −1 — налево, 2 — разворот
    if (this.turn === 2) h0 = h1 = Math.max(4.5, d * 0.7);
    else { const det = a.dx * b.dz - a.dz * b.dx; if (Math.abs(det) > 0.25) { const ex = b.x - a.x, ez = b.z - a.z, t = (ex * b.dz - ez * b.dx) / det, w = (a.dx * ez - a.dz * ex) / det; if (t > 0.5 && w > 0.5) { h0 = Math.min(t, d) * 0.6; h1 = Math.min(w, d) * 0.6; } } }   // t, w — расстояния до точки, где встречаются полосы
    const n = this.nP = Math.max(4, Math.ceil((d + 2) / 0.8)), X = this.X = new Float32Array(n + 1), Z = this.Z = new Float32Array(n + 1), S = this.S = new Float32Array(n + 1), c1 = [a.x + a.dx * h0, a.z + a.dz * h0], c2 = [b.x - b.dx * h1, b.z - b.dz * h1];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, p = u * u * u, q = 3 * u * u * t, w = 3 * u * t * t, e = t * t * t; X[i] = a.x * p + c1[0] * q + c2[0] * w + b.x * e; Z[i] = a.z * p + c1[1] * q + c2[1] * w + b.z * e; S[i] = i ? S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]) : 0; }
    this.soft = node.k === 2 && this.turn !== 2 && Math.abs(an) < 0.35;   // дорога просто меняет ширину: полоса переходит в полосу плавным сдвигом
    this.len = this.soft ? 0.02 : Math.max(0.05, S[n]); this.y0 = a.y; this.y1 = b.y; this.a = a; this.b = b;
    let k = 0; for (let i = 1; i < n; i++) { const ax = X[i] - X[i - 1], az = Z[i] - Z[i - 1], bx = X[i + 1] - X[i], bz = Z[i + 1] - Z[i], g = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)); k = Math.max(k, g / Math.max(0.2, (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2)); }
    this.vm = this.soft ? Math.max(A.vmax, B.vmax) : clamp(Math.sqrt(2.5 / Math.max(k, 1e-3)), 2.6, Math.max(A.vmax, B.vmax)); if (this.soft) { this.dl = -((b.x - a.x) * -b.dz + (b.z - a.z) * b.dx); this.ds = Math.max(0, (b.x - a.x) * b.dx + (b.z - a.z) * b.dz); }
  }
  pos(s, lat, o) {
    if (this.soft) return this.from.pos(this.from.len + s, lat, o);
    const S = this.S, n = this.nP; let i = Math.min(n - 1, Math.max(0, Math.floor(s / this.len * n))); while (i > 0 && S[i] > s) i--; while (i < n - 1 && S[i + 1] < s) i++;
    const f = (s - S[i]) / Math.max(1e-3, S[i + 1] - S[i]); let dx = this.X[i + 1] - this.X[i], dz = this.Z[i + 1] - this.Z[i]; const l = Math.hypot(dx, dz); if (l < 1e-4) { dx = this.a.dx; dz = this.a.dz; } else { dx /= l; dz /= l; }
    o.x = lerp(this.X[i], this.X[i + 1], f) - dz * lat; o.z = lerp(this.Z[i], this.Z[i + 1], f) + dx * lat; o.y = lerp(this.y0, this.y1, clamp(s / this.len, 0, 1)); o.dx = dx; o.dz = dz; return o;
  }
  v() { return this.vm; }
}

export class CityTraffic {
  constructor(ed) { this.ed = ed; this.group = new THREE.Group(); this.lanes = []; this.nodes = []; this.cars = []; this.on = true; this.eye = { x: 0, y: 0, z: 0 }; this.nid = 0; this.col = { ...TINT }; }

  // ---------- сеть полос из дорог конструктора ----------
  graph() {
    const R = this.ed.roads, old = this.cars; this.lanes = []; this.nodes = []; const arms = new Map(), key = (n, e, end) => n + ':' + e + ':' + end;
    for (const c of R.CH) {
      const P = c.p, n = P.length; if (n < 2 || P[n - 1].s < 0.5) { c.L = null; continue; }
      const lim = new Float32Array(n); for (let i = 0; i < n; i++) { let a = i, b = i; while (a > 0 && P[i].s - P[a].s < 8) a--; while (b < n - 1 && P[b].s - P[i].s < 8) b++; const g = Math.abs(Math.atan2(P[a].dx * P[b].dz - P[a].dz * P[b].dx, P[a].dx * P[b].dx + P[a].dz * P[b].dz)); lim[i] = clamp(Math.sqrt(2.7 * Math.max(3, P[b].s - P[a].s) / Math.max(g, 1e-3)), 3, 60); }
      const f = lim.slice(), g = lim.slice(); for (let i = n - 2; i >= 0; i--) f[i] = Math.min(f[i], Math.sqrt(f[i + 1] ** 2 + 4.4 * (P[i + 1].s - P[i].s))); for (let i = 1; i < n; i++) g[i] = Math.min(g[i], Math.sqrt(g[i - 1] ** 2 + 4.4 * (P[i].s - P[i - 1].s)));
      const m = Math.max(1, LANES[c.t].length - (c.pk ? 1 : 0)); c.L = { 1: [], '-1': [] };   // у обочин стоят машины — крайняя полоса закрыта
      for (const d of [1, -1]) for (let i = 0; i < m; i++) { const L = new Lane(c, d, i, m); L.vs = d > 0 ? f : g; L.id = this.lanes.length; this.lanes.push(L); c.L[d].push(L); }
      if (c.loop) { for (const L of [...c.L[1], ...c.L[-1]]) { const T = new Turn(L, L, { id: -1, k: 2, box: [], T: [], appr: [] }, null, null); L.out.push(T); } continue; }
      const ea = c.edges[0], eb = c.edges[c.edges.length - 1]; arms.set(key(c.na, ea.id, ea.a === c.na ? 'a' : 'b'), { c, end: 0 });
      const ke = key(c.nb, eb.id, eb.b === c.nb ? 'b' : 'a'); arms.set(ke, { c, end: 1 });
    }
    // узлы: въезды, выезды, проезды
    for (const n of R.nodes.values()) {
      if (n.kind !== 'junc' && n.kind !== 'end') continue;
      const A = n.L.map(l => { const a = arms.get(key(n.id, l.e.id, l.end)); return a && { ...a, l, in: a.c.L[a.end ? 1 : -1], out: a.c.L[a.end ? -1 : 1], grp: l.grp }; }).filter(Boolean); if (!A.length) continue;
      const N = { id: n.id, n, k: A.length, A, T: [], box: [], appr: [], tl: n.tl && A.length >= 3, x: n.x, z: n.z, zn: A.some(a => a.c.z) ? 1 : 0 }; N.mix = N.zn > 0 && A.some(a => !a.c.z); this.nodes.push(N);
      for (const a of A) { a.N = N; a.c['N' + a.end] = N;
        if (A.length === 1) { a.in.forEach((L, i) => this.turn(N, L, a.out[i], a, a)); continue; }
        const outs = A.filter(b => b !== a), I = a.in, m = I.length, got = I.map(() => 0), P0 = I[0].pos(I[0].len, 0, {}), ang = b => { const q = b.out[0].pos(0, 0, {}); return Math.atan2(-q.dx * P0.dz + q.dz * P0.dx, q.dx * P0.dx + q.dz * P0.dz); };
        for (const b of outs) { const g = ang(b), t = A.length === 2 ? 0 : g > 0.55 ? 1 : g < -0.55 ? -1 : 0, w = b.out.length;
          I.forEach((L, i) => { if (t === 1 && i !== m - 1 || t === -1 && i !== 0) return; got[i]++; const J = t === 1 ? [w - 1] : t === -1 ? [0] : m === 1 ? b.out.map((_, j) => j) : [i === m - 1 && A.length > 2 ? w - 1 : Math.min(i, w - 1)]; for (const j of J) this.turn(N, L, b.out[j], a, b); }); }
        got.forEach((g, i) => { if (!g) for (const b of outs) this.turn(N, I[i], b.out[Math.min(i, b.out.length - 1)], a, b); }); }
      if (N.k === 2) for (const a of A) a.in.forEach((L, i) => { const w = A.find(b => b !== a).out.length; if (i >= w) L.drop = true; });   // полоса кончается: нужно перестроиться левее
      // какие проезды пересекаются
      const T = N.T; if (N.k > 2) for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const p = T[i], q = T[j]; if (p.from === q.from) continue; let hit = p.to === q.to;
        for (let a = 0; a <= p.nP && !hit; a += 2) for (let b = 0; b <= q.nP; b++) if ((p.X[a] - q.X[b]) ** 2 + (p.Z[a] - q.Z[b]) ** 2 < 4.4) { hit = true; break; } if (hit) { p.conf.add(q); q.conf.add(p); } }
    }
    // тупиковые ветки: туда заезжают редко
    for (const c of R.CH) c.dead = false; for (let ch = true; ch;) { ch = false; for (const N of this.nodes) { const live = N.A.filter(a => !a.c.dead); if (live.length === 1 && !(N.A.filter(a => a.c === live[0].c).length > 1)) { live[0].c.dead = true; ch = true; } } }
    this.closed();
    // машины остаются на своих местах: ищем ближайшую полосу в новой сети
    this.cars = []; for (const c of old) { let b = null, bd = 100; for (const L of this.lanes) for (let k = 0; k < L.p.length; k++) { const p = L.p[k], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < bd + 60) { const s = L.dir > 0 ? p.s : L.len - p.s; L.pos(s, 0, Q); const e = (Q.x - c.x) ** 2 + (Q.z - c.z) ** 2 + (Q.dx * Math.sin(c.yaw) + Q.dz * Math.cos(c.yaw) < 0.3 ? 400 : 0); if (e < bd) { bd = e; b = [L, s]; } } }
      c.lat = 0; c.latT = 0; c.hold = []; c.want = null; if (b && this.free(b[0], b[1], c.len, 3)) this.put(c, b[0], b[1]); else if (!this.drop(c)) { this.unmesh(c); continue; } this.cars.push(c); }
    this.fill();
  }
  // заезд, который упирается в дом или занят припаркованной машиной, для потока закрыт
  closed() {
    this.gates = []; const B = []; for (const o of this.ed.objs.list.values()) { if (o.k === 'd_gate') { this.gates.push(o); continue; } if (o.k === 'd_toll' || o.k === 'b_gar') this.gates.push(o); const P = PROP[o.k]; if (P ? P.field || P.sign || P.c === 'nat' || P.side && !P.bld && !/^m_/.test(o.k) : !BLD[o.k] || BLD[o.k].flat || o.k === 'lamp') continue; const [w, d] = dims(o); if (w < 0.5 || d < 0.5) continue; B.push([o, w + 0.6, d + 0.6, Math.cos(o.r), Math.sin(o.r)]); }
    for (const c of this.ed.roads.CH) { c.shut = c.t === 'drag' || c.t === 'pfl'; if (c.shut || !c.dead || !c.L) continue; for (const L of [...c.L[1], ...c.L[-1], ...[c.N0, c.N1].filter(N => N?.k === 1).flatMap(N => N.T)]) for (let s = 1; s < L.len && !c.shut; s += L.isT ? 1 : 2) { L.pos(s, 0, O); for (const [o, w, d, a, n] of B) { const x = O.x - o.x, z = O.z - o.z; if (Math.abs(x) + Math.abs(z) > (w + d) * 1.5 || Math.abs(O.y - o.y) > 4) continue; if (Math.abs(x * a - z * n) < w && Math.abs(x * n + z * a) < d) { c.shut = true; break; } } } }
    for (let ch = true; ch;) { ch = false; for (const N of this.nodes) { const op = N.A.filter(a => !a.c.shut); if (N.k > 1 && op.length === 1 && op[0].c.dead) { op[0].c.shut = true; ch = true; } } }
  }
  // шлагбаумы открываются перед машинами и закрываются за ними
  barriers(dt, P) {
    if (!this.gates?.length || (this.gT = (this.gT || 0) - dt) > 0) return; this.gT = 0.12;
    for (const o of this.gates) { const n = c => (c.x - o.x) ** 2 + (c.z - o.z) ** 2 < (o.k === 'd_toll' ? 500 : o.k === 'b_gar' ? 200 : 300) && Math.abs(c.y - o.y) < 5, w = P && n(P) || o.k !== 'b_gar' && this.cars.some(n) ? 3 : 0, u = o.up || 0; if (w !== u) this.ed.objs.props.setUp(o, u + Math.sign(w - u)); }
  }
  turn(N, A, B, a, b) { const T = new Turn(A, B, N, a, b); A.out.push(T); N.T.push(T); return T; }

  // ---------- появление: один раз, дальше машина ездит всегда ----------
  types() { return Object.keys(NPC_SPECS).filter(k => { const [len, cl] = NPC_SPECS[k]; return len <= 7.4 && cl !== 'semi' && (/^[PC]_/.test(k) ? MODELS.has('npc2') : MODELS.has('npc')); }); }
  pick() { const L = this.TY || (this.TY = this.types()); if (!L.length) return null; const w = k => { const q = NPC_SPECS[k]; return (q[3] ?? q[2]) * (/^C_/.test(k) ? 0.35 : q[1] === 'truck' ? 0.6 : 1); }; let s = 0; for (const k of L) s += w(k); let r = Math.random() * s; for (const k of L) if ((r -= w(k)) <= 0) return k; return L[0]; }
  // сколько нужно машин: [обычный город, Ташкент-Сити] — там движение плотное
  want() {
    const s = [0, 0, 0]; for (const L of this.lanes) { if (L.i === 0 && !L.c.shut) s[L.c.z ? 1 : this.dub(L) ? 2 : 0] += L.len * DENS[L.t] * (L.c.dead ? 0.4 : 1); }
    const a = clamp(s[0] / 210, 0, 150), d = clamp(s[2] / 82, 0, 150); this.dN = Math.round(d); this.dK = a && s[2] ? d / s[2] / (a / s[0]) : 1; return [Math.round(a + d), Math.round(clamp(s[1] / 75, 0, 330))];
  }
  // Дубай: улицы и Шейх Зайед Роуд гуще обычных дорог города
  dub(L) { if (L.du === undefined) { const p = L.p[L.p.length >> 1]; L.du = !!this.ed.hasDu && inDu(p.x, p.z); } return L.du; }
  zone(c) { const s = c.route[0]; return (s?.isT ? s.from : s)?.c.z ? 1 : 0; }
  count() { const C = [0, 0]; for (const c of this.cars) C[this.zone(c)]++; return C; }
  fill() {
    const W = this.need = this.want(), n = this.on ? W[0] + W[1] : 0; while (this.cars.length > n) this.kill(this.cars.pop()); const C = this.count();
    for (let q = 0; this.cars.length < n && q < n * 3; q++) { const type = this.pick(); if (!type) return; const cls = NPC_SPECS[type][1], len = NPC_SPECS[type][0], c = { id: ++this.nid, type, cls, len, wid: cls === 'truck' ? 2.2 : 1.85, hgt: cls === 'truck' ? 2.6 : cls === 'van' ? 2.1 : cls === 'car' ? 1.46 : 1.75, base: len * 0.6, f: 0.86 + Math.random() * 0.22, lat: 0, latT: 0, v: 0, a: 0, hold: [], route: [], want: null, blink: 0, bt: Math.random(), wait: 0, lc: 3 + Math.random() * 8, x: 0, y: 0, z: 0, yaw: 0, pit: 0, kx: 0, kz: 0, ky: 0, vx: 0, vz: 0, wy: 0, stop: 0, pb: 0, st: 0 }, z = W[1] - C[1] > W[0] - C[0] ? 1 : 0; if (this.drop(c, false, z)) { this.cars.push(c); C[z]++; } }
  }
  free(L, s, len, gap = 12) { return !L.cars.some(o => Math.abs(o.s - s) < (o.len + len) / 2 + gap); }
  // случайное место на случайной дороге (вдали от игрока)
  // hid — только там, где игрок не видит: застрявшая далеко за кадром машина переезжает туда, где свободно
  drop(c, hid = false, z = -1, du = false) {
    const W = this.lanes.filter(L => L.len > 24 && !L.c.shut && (z < 0 || L.c.z === z) && (!du || this.dub(L))); if (!W.length) return false; const w = L => L.len * DENS[L.t] * (L.c.dead ? 0.4 : 1) / L.n * (L.c.z ? 1 : this.dub(L) ? this.dK || 1 : 1); let sum = 0; for (const L of W) sum += w(L);
    for (let q = 0; q < 40; q++) { let r = Math.random() * sum, L = W[0]; for (const X of W) if ((r -= w(X)) <= 0) { L = X; break; } const s = 8 + Math.random() * (L.len - 20); if (!this.free(L, s, c.len)) continue; if (hid) { L.pos(s, 0, O); if (!this.hid(O.x, O.z) || this.full(L) > 0.4) continue; this.off(c); } this.put(c, L, s); c.v = L.v(s) * 0.6; return true; } return false;
  }
  hid(x, z) { const d = Math.hypot(x - this.eye.x, z - this.eye.z); return d > 230 && !!this.w && !seen(this.w, x, z, 8); }
  // в забитую улицу сворачивают неохотно; на короткую перемычку между перекрёстками — редко: на ней помещается одна машина
  ease(T) { let f = this.full(T.to), k = 1; if (T.to.len < 16) { k = T.turn ? 0.08 : 0.6; if (T.to.out.length) f = Math.min(...T.to.out.map(U => this.full(U.to))); } return k * (1 - f) ** 2 + 0.01; }
  // насколько забита улица в эту сторону: 0 — пусто, 1 — стоят вплотную
  full(L) { let n = 0; const A = L.c.L[L.dir]; for (const X of A) for (const o of X.cars) if (o.route[0] === X) n += o.len + 3.5; return Math.min(1, n / (L.len * A.length)); }
  put(c, L, s) { c.kx = c.kz = c.ky = c.vx = c.vz = c.wy = c.stop = 0; c.s = s; c.route = [L]; c.hold = []; L.cars.push(c); c.prev = null; this.extend(c); this.pose(c, 0); }
  off(c) { if (c.rb) this.ph?.del(c.rb); c.rb = c.ret = null; for (const s of c.route) { const i = s.cars.indexOf(c); if (i >= 0) s.cars.splice(i, 1); } for (const T of c.hold) this.leave(T, c); c.hold = []; c.route = []; c.want = null; c.lat = c.latT = c.lcD = c.wait = c.pw = 0; }
  kill(c) { this.off(c); this.unmesh(c); }
  leave(T, c) { const B = T.node.box, i = B.findIndex(b => b.c === c && b.T === T); if (i >= 0) B.splice(i, 1); }

  // ---------- маршрут ----------
  // куда дальше: чаще прямо, реже в тупики; если нужна другая полоса — запоминаем и перестраиваемся
  choose(c, L, arm) {
    if (L.drop && L.n > 1) { c.want = { L, arm: L.out[0]?.oarm, i: L.i - 1 }; return L.out[0]; }
    const w = T => (T.oarm?.c.shut ? 1e-6 : 1) * (T.oarm && T.oarm.c.dead && !L.c.dead ? 0.06 : 1) * (T.turn === 0 ? 1.15 : T.turn === 2 ? 0.05 : 0.95) * (T.oarm ? 0.6 + RANK[T.to.t] * 0.12 : 1) * (L.c.z || T.to.c.z ? this.ease(T) : 1), pick = A => { let s = 0; for (const T of A) s += w(T); let r = Math.random() * s; for (const T of A) if ((r -= w(T)) <= 0) return T; return A[0]; };
    if (arm) { const T = L.out.filter(T => T.oarm === arm); if (T.length) return T[Math.random() * T.length | 0]; }
    else if (L.n > 1 && L.len > 90 && c.route[0] !== L) { const all = L.c.L[L.dir].flatMap(X => X.out), T = pick(all); if (T.from === L) return T; const own = L.out.filter(q => q.oarm === T.oarm); if (own.length) return own[0]; c.want = { L, arm: T.oarm, i: L.i + Math.sign(T.from.i - L.i) }; }
    return pick(L.out);
  }
  extend(c) { const R = c.route; let D = -c.s; for (const s of R) D += s.len; for (let q = 0; q < 12 && (D < 75 || R.length < 3 || R[R.length - 1].isT); q++) { const l = R[R.length - 1], n = l.isT ? l.to : l.out.length ? this.choose(c, l) : null; if (!n) break; R.push(n); D += n.len; } }

  // ---------- можно ли выезжать на перекрёсток ----------
  light(T) { return T.node.tl ? sigState(this.ed.roads.SIGT.value, T.arm.grp || 0, T.node.n.sid ?? T.node.id) : 2; }
  canGo(c, k, g) {
    const T = c.route[k], N = T.node; c.blk = 0; if (N.k < 3) return true;
    const st = this.light(T), sig = N.tl;
    if (sig && st === 0) { c.blk = 1; return false; }
    // впереди за перекрёстком должно быть место; на короткий кусок дороги — только сразу вместе со следующим перекрёстком
    let need = c.len + (T.to.xw && T.to.len > 34 ? 6.6 : 2.5); for (const b of N.box) if (b.c !== c && b.T.to === T.to && b.c.route[0] !== T.to) need += b.c.len + 2;
    let f = null; for (const o of T.to.cars) if (o.route[0] === T.to && (!f || o.s < f.s)) f = o; if (f && f !== c && f.v < 3 && f.s - f.len / 2 < need) { c.blk = 2; return false; }
    // машина должна поместиться за перекрёстком, даже если там все остановятся; короткая перемычка: встать в пустую или проехать оба перекрёстка сразу
    let room = T.to.len - T.to.set - c.len - (T.to.xw ? 4.2 : 0.5), n = 0, go = true; for (const o of T.to.cars) if (o !== c && o.route[0] === T.to) { room -= o.len + 2.2; n++; if (!o.hold.length) go = false; } for (const b of N.box) if (b.c !== c && b.T.to === T.to && b.c.route[0] !== T.to) { room -= b.c.len + 2.2; n++; if (b.c.hold.length < 2) go = false; }
    c.thru = false; const tie = T.to.len < 16 || T.to.len < c.len + 3; if (room < 0 || tie && n) { const U = c.route[k + 2]; if (!tie || !U || !U.isT) { if (room < 0) { c.blk = 2; return false; } } else { if (!go || !c.hold.includes(U) && !this.canGo(c, k + 2, g + T.len + T.to.len)) { c.blk = c.blk || 3; return false; } c.thru = true; } }
    for (const b of N.box) if (b.c !== c && T.conf.has(b.T)) { c.blk = 4; return false; }
    if (sig && st === 1) { if (T.turn === -1 && c.wait > 2 && g < 3) return !N.appr.some(o => o.c !== c && T.conf.has(o.T) && o.c.v > 4 && o.g < 18); if (g > c.v * c.v / 7) { c.blk = 1; return false; } return true; }
    if (c.wait > (sig ? 26 : 8 + c.id % 5)) return true;
    const rank = q => RANK[q.from.t] - (q.arm.c.dead ? 0.5 : 0), rk = rank(T);   // выезд от дома уступает улице
    for (const o of N.appr) { if (o.c === c || !T.conf.has(o.T) || o.g > 48 || o.T.arm === T.arm) continue; const eta = o.g / Math.max(o.c.v, 2.5), idle = o.c.v < 0.5 && o.c.blk > 1;
      if (sig) { if (T.turn === -1 && o.T.turn !== -1 && this.light(o.T) > 0 && !idle && eta < 4.6) { c.blk = 5; return false; } continue; }
      const r2 = rank(o.T), left = T.turn === -1 && o.T.turn !== -1 && o.T.a.dx * T.a.dx + o.T.a.dz * T.a.dz < -0.6, right = -(o.T.a.x - T.a.x) * T.a.dz + (o.T.a.z - T.a.z) * T.a.dx > 3;
      if (r2 > rk ? eta < 5 : r2 === rk && (left || right && Math.abs(o.T.a.dx * T.a.dx + o.T.a.dz * T.a.dz) < 0.6) && eta < 3.2 && !idle) { c.blk = 5; return false; } }
    return true;
  }

  // ---------- шаг ----------
  // P — игрок: { x, z, y, fx, fz (куда смотрит), v (вдоль), len, wid } или null
  update(dt, eye, P, night = 0) {
    this.eye = eye; if (!this.on || !this.cars.length) { this.draw(night); return; }
    this.barriers(dt, P); const n = dt > 0.06 ? 2 : 1; for (let i = 0; i < n; i++) this.step(Math.min(0.06, dt / n), P); this.draw(night, dt);
  }
  // часть карты, до которой далеко (Ташкент-Сити или, наоборот, остальной город), едет по тем же правилам, но шагает реже
  zones(dt) {
    const Z = this.zs ||= [0, 1].map(() => ({ t: 0, f: 0, go: true, dt: 0, far: false })), D = this.ed.slot === 'city' ? this.ed.tc : null;
    if ((this.zk = (this.zk || 0) + 1) % 30 === 1) { const E = this.eye; if (this.zl !== this.lanes) { this.zl = this.lanes; const L = this.zp = []; for (const c of this.ed.roads.CH) if (!c.z) { let s = -1e9; for (const p of c.p) if (p.s - s > 60) { s = p.s; L.push(p.x, p.z); } } } Z[1].far = !!D && D.gap(E) > 480; let b = 1e12; if (D) { const L = this.zp; for (let i = 0; i < L.length; i += 2) b = Math.min(b, (L[i] - E.x) ** 2 + (L[i + 1] - E.z) ** 2); } Z[0].far = !!D && b > 540 * 540; }
    for (const q of Z) { q.t += dt; q.go = !q.far || q.t >= 0.055; if (q.go) { q.dt = q.t; q.t = 0; q.f = (q.f + 1) % 3; } } return Z;
  }
  step(dt, P) {   // nox: люди района вдали спят — ждать их на переходах не надо
    const A = this.cars, Z = this.zones(dt); this.nox = !!this.ed.tc?.far; if (!Z[0].go && !Z[1].go) return; const on = N => N.mix || Z[N.zn].go; for (const N of this.nodes) if (on(N)) N.appr.length = 0; for (const c of A) c.zn = this.zone(c);
    // застрявшая далеко за кадром машина переезжает; если район или город опустел, туда же, тоже за кадром, переезжают лишние из другого
    if (this.ed.tc) { const i = this.rl = ((this.rl || 0) + 1) % A.length, c = A[i], W = this.need; if (!i) { const C = this.count(); this.ex = W && Math.abs(C[0] - W[0]) > 5 + W[0] * 0.08 ? [C[0] - W[0], C[1] - W[1]] : null; this.dX = this.dN ? this.dN - A.reduce((a, q) => a + inDu(q.x, q.z), 0) : 0; }
      if (this.dX > 6 && !this.zone(c) && !inDu(c.x, c.z) && this.hid(c.x, c.z) && this.drop(c, true, 0, true)) this.dX--;   // уехали из Дубая — их место занимают другие
      const z = this.zone(c), mv = this.ex && this.ex[z] > 0 && this.ex[1 - z] < 0; if ((mv || c.wait > 40) && this.hid(c.x, c.z) && this.drop(c, true, mv ? 1 - z : z) && mv) { this.ex[z]--; this.ex[1 - z]++; } }
    const B = this.obs ||= []; B.length = 0; for (const c of A) if (c.rb || c.ret) { this.loose(c, dt, P); if (c.rb || c.ret) B.push({ c, x: c.rb ? c.rb.R.x : c.x, z: c.rb ? c.rb.R.z : c.z, y: c.y, fx: c.rb ? c.rb.R.fx : Math.sin(c.yaw), fz: c.rb ? c.rb.R.fz : Math.cos(c.yaw), len: c.rb ? c.rb.R.hl * 2 : c.len, wid: c.rb ? c.rb.R.hw * 2 : c.wid, v: c.rb ? 0 : c.vw }); }
    if (this.ph) for (const b of this.ph.B) if (!b.car && b.m > 250) B.push({ x: b.R.x, z: b.R.z, y: b.y0, fx: b.R.fx, fz: b.R.fz, len: b.R.hl * 2, wid: b.R.hw * 2, v: 0 });   // сбитая машина или тяжёлая вещь на дороге — препятствие
    for (const c of A) if (c.aT && on(c.aT.node) && !c.hold.includes(c.aT)) { const a = c.ap ||= { c, T: null, g: 0 }; a.T = c.aT; a.g = c.aG; c.aT.node.appr.push(a); }
    // вдали водитель принимает решения через два кадра на третий, между ними едет с тем же ускорением; место машины, которой нет в кадре, считается так же
    for (let i = 0; i < A.length; i++) { const c = A[i], q = Z[c.zn]; if (!q.go || c.rb || c.ret) continue; const t = c.td = (c.td || 0) + q.dt; if (c.slow && (i + q.f) % 3) continue; c.td = 0; this.drive(c, t, P); }
    for (let i = 0; i < A.length; i++) { const q = Z[A[i].zn]; if (q.go && !A[i].rb && !A[i].ret) this.advance(A[i], q.dt, (i + q.f) % 3 > 0); }
  }
  drive(c, dt, P) {
    const R = c.route, L = R[0], h = c.len / 2; let v0 = Math.min(L.v(c.s), L.v(Math.min(L.len, c.s + 2))) * (L.isT ? 1 : c.f), acc = 1e9, lead = null, lg = 1e9;
    const fol = (g, v, s0 = 2, T = 1.05) => { const dv = c.v - v, ss = s0 + Math.max(0, c.v * T + c.v * dv / (2 * Math.sqrt(ACC * DEC))); acc = Math.min(acc, -ACC * (ss / Math.max(g, 0.25)) ** 2); };
    const look = Math.max(30, c.v * 3.2 + 16); let D = -c.s, ped = false; c.aT = null;
    for (let k = 0; k < R.length && D < look + h; k++) { const s = R[k];
      // кто впереди на этом отрезке
      let f = null; for (const o of s.cars) if (o !== c && o.route[0] === s && !o.gone && (k ? true : o.s > c.s || o.s === c.s && o.id > c.id) && (!f || o.s < f.s)) f = o;
      if (f && (f.rb || f.ret) && (f.gone || c.latT && c.pb0 === f)) f = null;
      if (f) { const g = D + f.s - f.len / 2 - h; if (g < lg) { lg = g; lead = f; } fol(g, f.v); }
      // машина из моей полосы только что ушла в другой поворот — ещё мешает
      if (k && s.isT) for (const T of s.from.out) if (T !== s) for (const o of T.cars) if (o.route[0] === T && o.s - o.len / 2 < 4.5) fol(D + o.s - o.len / 2 - h, o.v);
      // на зебре пешеход: остановиться перед ней
      if (s.xw && !this.nox) for (const w of s.xw) { const X = w.e.P; if (!X.length) continue; const g = D + w.s - 2 - h; if (g < -1.3 || g > look) continue; for (const q of X) if (this.walks(w, q)) { fol(Math.max(g, 0.12), 0, 0.5, 0.8); ped = true; break; } }
      const e = D + s.len, T = R[k + 1];
      if (T && T.isT && !s.isT && T.node.tl && k === 0 && c.hold.includes(T)) { const g = e - s.set - h, st = this.light(T); if (st < 2 && g > c.v * c.v / 7 + 0.4 || st === 0 && g > 0.3 && c.v < 1.5) for (const U of c.hold.slice()) if (R.includes(U)) { this.leave(U, c); c.hold.splice(c.hold.indexOf(U), 1); } }
      if (k) v0 = Math.min(v0, Math.sqrt((s.isT ? s.vm : s.v(0) * c.f) ** 2 + 2 * 2.1 * Math.max(0, D - 1)));
      if (T && T.isT && !s.isT && !c.hold.includes(T)) { const g = e - s.set - h;
        if (T.node.k < 3) { if (g < 12) { c.hold.push(T); } }
        else { if (!c.aT) { c.aT = T; c.aG = Math.max(0, g); }
          if (g < c.v * c.v / 5 + c.v * 0.7 + 6) { if (g < -2.5 || this.canGo(c, k + 1, g)) { let j = k + 1; c.hold.push(T); T.node.box.push({ c, T }); while (R[j + 1] && (R[j + 1].len < c.len + 3 || c.thru) && R[j + 2]?.isT && !c.hold.includes(R[j + 2])) { const U = R[j + 2]; c.hold.push(U); if (U.node.k > 2) U.node.box.push({ c, T: U }); j += 2; c.thru = false; } }
            else { fol(Math.max(g, 0.05) + 0.5, 0, 0.7, 0.8); break; } } else break; } }
      D = e;
    }
    c.pw = ped && c.v < 0.6 ? (c.pw || 0) + dt : ped ? c.pw || 0 : 0;
    // полоса кончается — «молния»: встаём за той машиной соседней полосы, что ближе к сужению
    if (!L.isT && L.n > 1 && L.len - c.s < 60) for (const j of L.drop ? [L.i - 1] : L.c.L[L.dir][L.i + 1]?.drop ? [L.i + 1] : []) for (const o of L.c.L[L.dir][j].cars) if (o.route[0].i === j && o.route[0].c === L.c && (o.s > c.s || o.s === c.s && o.id > c.id) && (L.drop || o.s > c.s + 2)) { const g = o.s - o.len / 2 - c.s - h; if (g > -c.len * 0.8) fol(Math.max(0.6, g), o.v, 1.5, 0.8); }
    // игрок на пути
    // препятствия: игрок, друзья из комнаты, сбитые машины; смотрим на то, что ближе всего на пути
    let Z = null, zd = 1e9, pl = false, w = 0; const far = Math.max(9, c.v * 2.3 + 7), lt = Math.abs(c.latT - c.lat) > 0.3 ? c.latT : c.lat, see = q => {
      if (!q || q.c === c || (q.x - c.x) ** 2 + (q.z - c.z) ** 2 > (look + 14) ** 2 || Math.abs(q.y - c.y) >= 3.5) return; const d0 = Math.hypot(q.x - c.x, q.z - c.z); if (!Z) Z = q, w = 0; const wq = (c.wid + q.wid) / 2 + 0.25; let D2 = h * 0.4, k = 0, s = c.s + D2; if (d0 > far + h + q.len / 2 + 3) return;
      for (; D2 < Math.min(far + h, zd); D2 += 1.5, s += 1.5) { while (k < R.length - 1 && s > R[k].len) { s -= R[k].len; k++; } R[k].pos(s, lt, O); let hit = false; for (const e of [-0.32, 0, 0.32]) { const ex = q.x + q.fx * q.len * e - O.x, ez = q.z + q.fz * q.len * e - O.z; if (Math.abs(ex * O.dx + ez * O.dz) < 1.6 && Math.abs(-ex * O.dz + ez * O.dx) < wq) hit = true; }
        if (hit) { pl = true; zd = D2; Z = q; w = 1; q.k = Math.max(0, q.v * (q.fx * O.dx + q.fz * O.dz)); break; } } };
    see(P); if (P?.more) for (const q of P.more) see(q); for (const q of this.obs || []) see(q);
    if (pl) fol(Math.max(0.2, zd - h - 0.8), Z.k, 2.2);
    if (Z) {
      // стоит на дороге: подождать и объехать, если встречная полоса свободна
      c.pb = pl && c.v < 0.7 && Math.abs(Z.v) < 1.5 ? c.pb + dt : pl ? c.pb : 0;
      if (c.pb > 3.5 && !L.isT && !c.latT) { L.pos(c.s, 0, O); const wz = c.wid / 2 + (Math.abs(Z.fx * O.dz - Z.fz * O.dx) * Z.len + Math.abs(Z.fx * O.dx + Z.fz * O.dz) * Z.wid) / 2 + 0.25, pu = -(Z.x - O.x) * O.dz + (Z.z - O.z) * O.dx, room = this.free(L, c.s + 14, 26, 0) || !!Z.c, t = pu - wz - 0.35, t2 = pu + wz + 0.35, opp = L.c.L[-L.dir][0], q = L.len - c.s, clear = !opp.cars.some(o => o.s > q - 60 && o.s < q + 8); if (t2 + L.off < RT[L.t].hwC - 0.9) c.latT = t2; else if (t > -4.6 && clear && room) c.latT = t; if (c.latT) { c.pb0 = Z.c; c.pbz = Z; } c.pb = 2; }
      if (c.latT) { const q = c.pbz && c.pbz.c ? c.pbz.c : P || Z, a = (q.x - c.x) * Math.sin(c.yaw) + (q.z - c.z) * Math.cos(c.yaw), ql = q.len || 4.7; if (a < -(h + ql / 2 + 1) || Math.abs(q.vw ?? q.v) > 3 || Math.hypot(q.x - c.x, q.z - c.z) > 45) { c.latT = 0; c.pb0 = c.pbz = null; } }
    } else { c.pb = 0; c.latT = 0; c.pb0 = c.pbz = null; }
    if (c.stop > 0) { c.stop -= dt; v0 = 0; acc = Math.min(acc, -6); }
    const fr = 1 - (c.v / Math.max(v0, 0.1)) ** 4; let a = Math.min(ACC, ACC * Math.max(-1.6, fr)); if (acc < 1e8) a = Math.min(a, ACC * Math.max(-1.6, fr) + acc); a = clamp(a, -8, ACC); c.a += (a - c.a) * Math.min(1, dt * 9); if (a < -4) c.a = a; c.brk = c.a < -0.7 || c.v < 0.25;
    this.lanes2(c, dt, lead, lg, v0);
    // поворотник: за 45 м до поворота и в самом повороте
    let b = 0; if (c.lcD) b = c.lcD; else if (L.isT) b = L.node.k > 2 || L.turn === 2 ? (L.turn === 2 ? -1 : L.turn) : 0; else { const T = R[1]; if (T && T.isT && L.len - c.s < 48 && (T.node.k > 2 || T.turn === 2)) b = T.turn === 2 ? -1 : T.turn; } if (!b && c.latT && Math.abs(c.lat - c.latT) > 0.3) b = Math.sign(c.latT - c.lat);
    if (b) { if (!c.blink) c.bt = 0; c.blink = b; c.bo = 0.5; } else if (c.blink && (c.bo -= dt) <= 0) c.blink = 0;
  }
  // пешеход q на переходе w: ещё не прошёл мою полосу и уже близко к ней
  walks(w, q) { const e = w.e, g = e.ub > e.ua ? 1 : -1, u = e.ua + (e.ub - e.ua) * q.s / e.len, d = (w.u - u) * g * q.dir; return d > -1.6 && d < 5.4; }
  // перестроение: сначала поворотник, потом — если соседняя полоса свободна
  lanes2(c, dt, lead, lg, v0) {
    const L = c.route[0]; if (L.isT || L.n < 2) { c.lcD = 0; return; } const rest = L.len - c.s;
    if (c.want && c.want.L.c === L.c && c.want.L.dir === L.dir) { if (rest < 36 && !L.drop) { c.want = null; c.lcD = 0; } } else if (c.want && c.route.indexOf(c.want.L) < 0) c.want = null;
    let to = null; if (c.want && c.want.L.c === L.c && c.want.L.dir === L.dir) to = c.want.i;
    else if ((c.lc -= dt) < 0 && !c.lcD) { c.lc = 5 + Math.random() * 9; if (lead && lg < 30 && lead.v < v0 * 0.75 && rest > 110 && c.v > 3) { const j = L.i + (L.i === 0 ? 1 : L.i === L.n - 1 ? -1 : Math.random() < 0.5 ? 1 : -1); c.over = j; } }
    if (to === null && c.over !== undefined) { if (rest < 70) c.over = undefined; else to = c.over; }
    if (to === null) { c.lcD = 0; return; }
    if (!c.lcD) { c.lcD = Math.sign(to - L.i); c.lcT = 1.2; if (!c.lcD) { c.over = undefined; c.want = null; return; } } if ((c.lcT -= dt) > 0 || Math.abs(c.lat) > 0.5) return;
    const N = L.c.L[L.dir][to]; if (!N || !N.cars.every(o => { const g = o.s - c.s, m = (o.len + c.len) / 2; return g > 0 ? g > m + 3 + Math.max(0, c.v - o.v) * 1.5 : -g > m + 3 + Math.max(0, o.v - c.v) * 2.2 + o.v * 0.3; })) { if (c.lcT < -7) { c.over = undefined; c.lcD = 0; } return; }
    const arm = c.want ? c.want.arm : c.route[1]?.oarm, w = c.want; for (const s of c.route) { const i = s.cars.indexOf(c); if (i >= 0) s.cars.splice(i, 1); } for (const T of c.hold) this.leave(T, c); c.hold = [];
    c.lat += L.off - N.off; c.route = [N]; N.cars.push(c); const T = this.choose(c, N, arm); c.route.push(T, T.to); this.extend(c); c.over = undefined; c.want = null; c.prev = null;
    if (w && T.oarm !== w.arm) { const g = N.c.L[N.dir].find(X => X.out.some(q => q.oarm === w.arm)); if (g) c.want = { L: N, arm: w.arm, i: N.i + Math.sign(g.i - N.i) }; }
    c.lcHold = 1; c.lcD = 0;
  }
  // отрезки маршрута, которые уже проехал
  shift(c) {
    while (c.s > c.route[0].len && c.route.length > 1) { const L = c.route.shift(); c.s -= L.len; const i = L.cars.indexOf(c); if (i >= 0) L.cars.splice(i, 1); c.prev = L; if (L.soft) { c.lat += L.dl; c.s = Math.max(0, c.s - L.ds); c.prev = null; } c.route[0].cars.push(c); if (!L.isT) c.over = undefined; this.extend(c); }
    // освободить перекрёсток, когда выехал кормой
    for (let i = c.hold.length - 1; i >= 0; i--) { const T = c.hold[i]; if (c.route.includes(T) || c.prev === T && c.s < c.len / 2 + 0.5) continue; this.leave(T, c); c.hold.splice(i, 1); }
  }
  advance(c, dt, skip) {
    c.v = Math.max(0, c.v + c.a * dt); if (c.a < 0 && c.v < 0.05) c.v = 0; c.s += c.v * dt; c.wait = c.v < 0.4 ? c.wait + dt : c.v > 2 ? 0 : c.wait;
    this.shift(c);
    const lr = Math.min(1.5, c.v * 0.3), d = c.latT - c.lat, m = clamp(d * 1.6, -lr, lr); c.lr = (c.lr || 0) + (m - (c.lr || 0)) * Math.min(1, dt * 4); c.lat += c.lr * dt; if (c.lcHold && Math.abs(c.lat) < 0.2) c.lcHold = 0;
    // удар: машину отбросило, водитель приходит в себя и возвращается в полосу
    if (c.kx || c.kz || c.ky || c.vx || c.vz || c.wy) { const e = Math.exp(-dt * 2.6); c.kx += c.vx * dt; c.kz += c.vz * dt; c.ky += c.wy * dt; c.vx *= e; c.vz *= e; c.wy *= e; if (c.stop <= 0) { const q = Math.exp(-dt * Math.min(0.9, c.v * 0.12)); c.kx *= q; c.kz *= q; c.ky *= q; if (Math.abs(c.kx) + Math.abs(c.kz) + Math.abs(c.ky) < 0.02) c.kx = c.kz = c.ky = c.vx = c.vz = c.wy = 0; } }
    c.tp = (c.tp || 0) + dt; if (skip && c.slow && !c.vis) return; this.pose(c, c.tp);
  }
  at(c, s, o) { let k = 0; if (s < 0 && c.prev) return c.prev.pos(c.prev.len + s, c.lat, o); while (s > c.route[k].len && k < c.route.length - 1) { s -= c.route[k].len; k++; } return c.route[k].pos(s, c.lat, o); }
  // кузов стоит на двух осях: в повороте корма идёт следом за передом, а не поворачивается на месте
  pose(c, dt) {
    const b = c.base / 2, f = this.at(c, c.s + b, O), fx = f.x, fy = f.y, fz = f.z, r = this.at(c, c.s - b, Q), dx = fx - r.x, dz = fz - r.z; let yaw = Math.atan2(dx, dz) - Math.atan2(c.lr || 0, Math.max(c.v, 2.5));
    c.tp = 0; let dy = yaw - (c.y0 ?? yaw); dy -= Math.round(dy / TAU) * TAU; c.y0 = yaw; if (dt > 0) { const st = clamp(Math.atan(c.base * dy / dt / Math.max(c.v, 1.5)), -0.55, 0.55); c.st += (st - c.st) * Math.min(1, dt * 8); }
    c.x = (fx + r.x) / 2 + c.kx; c.z = (fz + r.z) / 2 + c.kz; c.y = (fy + r.y) / 2; c.yaw = yaw + c.ky; c.pit = -Math.atan((fy - r.y) / Math.max(1, Math.hypot(dx, dz)));
  }
  // ---------- после удара: машину ведёт физика (phys.js), потом водитель сам возвращается в свою полосу ----------
  loosen(c, b) {
    c.rb = b; c.ret = null; c.kx = c.kz = c.ky = c.vx = c.vz = c.wy = 0; c.lt = 0; c.v = c.a = 0; c.latT = 0; c.gone = false; c.aT = null; c.lcD = 0; c.over = undefined; c.want = null;
    for (const T of c.hold.slice()) if (T !== c.route[0] && T !== c.prev) { this.leave(T, c); c.hold.splice(c.hold.indexOf(T), 1); }   // дальний перекрёсток больше не занят
  }
  calm() { for (const c of this.cars) if (c.rb || c.ret) { c.rb = c.ret = null; c.kx = c.kz = c.ky = c.stop = 0; } }
  // ближайшая точка своего маршрута; gone — машина стоит в стороне и полосу не занимает
  home(c) {
    let bs = c.s, bd = 1e12; for (let s = Math.max(0, c.s - 14); s < c.s + 26; s += 1.2) { this.at(c, s, O); const d = (O.x - c.x) ** 2 + (O.z - c.z) ** 2; if (d < bd) { bd = d; bs = s; } } this.at(c, bs, O); bs = Math.max(0, bs + clamp((c.x - O.x) * O.dx + (c.z - O.z) * O.dz, -1.2, 1.2)); c.s = bs;
    this.at(c, bs, O); const lat = (c.x - O.x) * O.dz - (c.z - O.z) * O.dx, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), al = sn * O.dx + cs * O.dz, ac = sn * O.dz - cs * O.dx; c.gone = Math.abs(lat) - (Math.abs(ac) * c.len + Math.abs(al) * c.wid) / 2 > 1.25; c.off1 = lat; c.dyaw = Math.atan2(ac, al); this.shift(c); return Math.sqrt(bd);
  }
  // свободно ли впереди (dir = 1) или сзади (−1)
  // после нескольких неудачных попыток столбики и бордюрная мелочь больше не держат — иначе машина ёрзала бы вечно
  room(c, dir, P) {
    const W = c.ret.n > 4 ? null : this.ph?.c, sn = Math.sin(c.yaw) * dir, cs = Math.cos(c.yaw) * dir, d = c.len / 2 + 0.35, x = c.x + sn * d, z = c.z + cs * d; let no = false; if (W) { W.cs = null; W.near(x, z, c.wid * 0.42, c.y, () => { no = true; }); W.walls(x, z, c.wid * 0.45, c.y, () => { no = true; }); W.cs = null; } if (no) return false;
    const t = q => { const fx = q.fx, fz = q.fz, dx = x + sn * 0.8 - q.x, dz = z + cs * 0.8 - q.z; return Math.abs(dx * fx + dz * fz) < q.len / 2 + c.wid * 0.4 && Math.abs(dx * fz - dz * fx) < q.wid / 2 + c.wid * 0.4; }; if (P && Math.abs(P.y - c.y) < 3 && t(P)) return false;
    for (const o of this.cars) if (o !== c && Math.abs(o.x - x) + Math.abs(o.z - z) < 9 && Math.abs(o.y - c.y) < 3) { const q = this.tq ||= {}; q.x = o.x; q.z = o.z; q.fx = Math.sin(o.yaw); q.fz = Math.cos(o.yaw); q.len = o.len; q.wid = o.wid; if (t(q)) return false; } return true;
  }
  loose(c, dt, P) {
    c.lt += dt; c.brk = true; c.tp = 0; const b = c.rb, far = () => { const d = Math.hypot(c.x - this.eye.x, c.z - this.eye.z); return d > 60 && !!this.w && !seen(this.w, c.x, c.z, 9); };
    if (b) { c.v = c.a = 0; if ((c.ht = (c.ht || 0) - dt) <= 0) { c.ht = 0.25; this.home(c); } const slow = b.sleep || Math.hypot(b.v.x, b.v.z) < 0.35 && Math.abs(b.w.y) < 0.2; if (slow) c.stop -= dt;
      if (slow && b.up > 0.88 && c.stop <= 0) { this.ph.del(b); c.rb = null; const D = this.home(c); if (D < 0.5 && Math.abs(c.dyaw) < 0.12) this.join(c, 0); else { c.ret = { v: 0, dir: 1, t: 0, n: 0, d: 0, w: 0 }; c.st = 0; } }
      else if (slow && b.up <= 0.88 && c.lt > 10 && far()) this.drop(c, true); return; }
    // водитель возвращается: рулит к своей полосе, если надо — сдаёт назад и доворачивает
    const R = c.ret, D = this.home(c); R.t += dt; const L = 5 + R.v * 0.7 + Math.min(4, Math.abs(c.off1) * 0.5); this.at(c, c.s + L, O); const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), dx = O.x - c.x, dz = O.z - c.z, er = Math.atan2(dx * cs - dz * sn, dx * sn + dz * cs), ok = this.room(c, R.dir, P); R.d += R.v * dt; R.w = ok ? 0 : R.w + dt;
    if (R.dir > 0 ? Math.abs(er) > 1.15 && R.d > 3 || Math.abs(er) > 1.15 && !R.n || R.w > 1.2 : Math.abs(er) < 0.6 || R.d > 6.5 || R.w > 0.6) { if (R.v > 0.3) R.v = Math.max(0, R.v - 5 * dt); else { R.dir = -R.dir; R.d = R.w = R.v = 0; R.n++; } }
    else { const top = ok ? R.dir > 0 ? 5.5 - 2.6 * Math.min(1, Math.abs(er)) : 2.4 : 0; R.v += clamp(top - R.v, -6 * dt, 1.9 * dt); }
    const st = R.dir > 0 ? clamp(er * 1.5, -0.6, 0.6) : -Math.sign(er) * 0.55; c.st += clamp(st - c.st, -2.2 * dt, 2.2 * dt); const v = R.v * R.dir; c.yaw += v * Math.tan(c.st) / c.base * dt; c.x += Math.sin(c.yaw) * v * dt; c.z += Math.cos(c.yaw) * v * dt; c.vw = v; c.brk = R.v < 0.3 || !ok;
    const W = this.ph?.c; if (W) { const s = this.sf ||= {}, h = c.base / 2, a = W.surf(c.x + sn * h, c.z + cs * h, c.y, s).y, e = W.surf(c.x - sn * h, c.z - cs * h, c.y, s).y; c.y += ((a + e) / 2 - c.y) * Math.min(1, dt * 14); c.pit += (-Math.atan((a - e) / c.base) - c.pit) * Math.min(1, dt * 10); }
    c.v = R.dir > 0 && Math.abs(c.dyaw) < 1 ? R.v * Math.cos(c.dyaw) : 0;
    if (R.dir > 0 && D < 0.9 && Math.abs(c.dyaw) < 0.16 && R.v > 0.5 || R.n > 8 && D < 4 && Math.abs(c.dyaw) < 0.9) this.join(c, R.v); else if (R.t > 14 && far()) this.drop(c, true);
  }
  // снова в полосе: остаток смещения сходит на нет на ходу
  join(c, v) { const x = c.x, z = c.z, y = c.yaw; c.ret = c.rb = null; c.kx = c.kz = c.ky = c.vx = c.vz = c.wy = 0; c.stop = 0; c.gone = false; c.v = v; c.lr = 0; c.y0 = undefined; this.pose(c, 0); c.kx = x - c.x; c.kz = z - c.z; let d = y - c.yaw; d -= Math.round(d / TAU) * TAU; c.ky = d; c.x = x; c.z = z; c.yaw = y; }
  qt(c) { if (!c.rb) return QT.setFromEuler(EU.set(c.pit, c.yaw, 0)); QT.copy(c.rb.q); return c.rb.lx || c.rb.lz ? QT.multiply(Q2.setFromEuler(EU.set(c.rb.lx, 0, c.rb.lz))) : QT; }

  // ---------- картинка: рядом — подробные модели, дальше — простые, все одним вызовом ----------
  unmesh(c) { if (!c.mesh) return; this.lo(c.mesh, false); const T = this.ed.o.traffic; this.group.remove(c.mesh); c.mesh.visible = false; T.pool.push(c.mesh); c.mesh = null; }
  // дальше LODD у машины остаются только огни, а кузов рисует общая для всего вида лёгкая сетка
  lo(m, on) { const U = m.userData; if (!!U.lo === on) return; U.lo = on; if (U.body) U.body.visible = !on; for (const w of U.wheels || []) w.m.visible = !on; for (const o of m.children) if (o.userData.hull) o.userData.on = !on; }
  kind(k) { this.mk = 1; const L = farCar(k), t = { n: 0, M: (L || []).map(([g, m]) => { const i = new THREE.InstancedMesh(g, m, CAP); i.count = 0; i.visible = false; i.frustumCulled = false; i.receiveShadow = true; i.matrixAutoUpdate = false; this.group.add(i); return i; }) }; this.T.set(k, t); return t; }
  inst(c) {
    let t = this.T.get(c.type); if (!t) { if (this.mk) return false; t = this.kind(c.type); }
    if (!t.M.length) return false; if (!c.vis) return true; if (c.d > FLEET && this.fl?.mesh && this.fl.K.has(c.type)) { this.fl.put(c); return true; } this.qt(c); M4.compose(V.set(c.x, c.y + 0.02, c.z), QT, S1.set(1, 1, 1)); if (t.n < CAP) { for (const i of t.M) i.setMatrixAt(t.n, M4); t.n++; } return true;
  }
  // всё, что собиралось бы на ходу (лёгкие копии и общая таблица машин), собирается заранее, пока закрыт экран загрузки
  async warmUp(stop = 3500) {
    const t0 = performance.now(); let q = t0; const rest = async () => { if (performance.now() - q < 60) return; await new Promise(r => setTimeout(r)); q = performance.now(); }, late = () => performance.now() - t0 > stop; if (!this.F) { this.far(); this.T = new Map(); } for (const k of this.types()) { if (late()) return; if (!this.T.has(k)) { this.kind(k); await rest(); } }
    for (let i = 0; i < 80 && !this.fl?.mesh && !late(); i++) { this.mk = 0; const n = this.fl?.K.size, b = this.bad?.size; this.fleet(); await rest(); if (this.fl && n === this.fl.K.size && b === this.bad?.size) break; }
  }
  // таблица всех видов собирается по одному виду за кадр, когда лёгкие сетки готовы
  fleet() {
    const f = this.fl ||= new Fleet(CAP, this.group); if (f.mesh || this.mk || !this.T.size) return; for (const [k, t] of this.T) if (!f.K.has(k) && t.M.length === 1 && !f.full && !(this.bad ||= new Set()).has(k)) { const m = t.M[0]; try { if (!m.material.map?.image || !m.geometry.attributes.uv) throw 0; f.add(k, m.geometry, m.material); } catch (e) { this.bad.add(k); } return; } if (f.K.size) f.finish();
  }
  remesh(c) { const T = this.ed.o.traffic; if (!T) return; const m = T.take(0, c.type); T.group.remove(m); this.group.add(m); m.visible = true; m.rotation.order = 'YXZ'; c.mesh = m; const d = m.userData; c.wid = d.wid; c.hgt = d.hgt; this.col[c.type] ||= this.tint(m); }
  // средний цвет кузова — чтобы вдали машина была того же цвета
  tint(m) {
    const rd = this.ed.renderer, rt = new THREE.WebGLRenderTarget(24, 12), sc = new THREE.Scene(), d = m.userData, cam = new THREE.OrthographicCamera(-d.len / 2, d.len / 2, d.hgt * 0.75, d.hgt * 0.3, 0.1, 50), px = new Uint8Array(24 * 12 * 4), par = m.parent, pos = m.position.clone(), rot = m.rotation.clone(), hid = [];
    m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.traverse(o => { if (o.isSprite || o.material?.blending === THREE.AdditiveBlending) { hid.push([o, o.visible]); o.visible = false; } }); sc.add(m, new THREE.HemisphereLight(0xffffff, 0xffffff, 3)); cam.position.set(20, 0, 0); cam.lookAt(0, 0, 0);
    const o = rd.getRenderTarget(), cc = rd.getClearColor(new THREE.Color()), ca = rd.getClearAlpha(); rd.setRenderTarget(rt); rd.setClearColor(0, 0); rd.clear(); rd.render(sc, cam); rd.readRenderTargetPixels(rt, 0, 0, 24, 12, px); rd.setRenderTarget(o); rd.setClearColor(cc, ca); rt.dispose();
    for (const [q, v] of hid) q.visible = v; if (par) par.add(m); m.position.copy(pos); m.rotation.copy(rot);
    let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < px.length; i += 4) { const w = px[i + 3] > 128 ? 0.02 + (px[i] + px[i + 1] + px[i + 2]) / 765 : 0; r += px[i] * w; g += px[i + 1] * w; b += px[i + 2] * w; n += w * 255; } return n ? [r / n, g / n, b / n] : [0.5, 0.5, 0.5];
  }
  far() {
    const mk = van => { const P = [], N = [], C = [], I = [], box = (x0, x1, y0, y1, z0, z1, t, c, tc = c) => { const b = P.length / 3, V8 = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0 + t, y1, z0 + t * 2.2], [x1 - t, y1, z0 + t * 1.2], [x1 - t, y1, z1 - t * 1.6], [x0 + t, y1, z1 - t * 1.6]]; V8[5][2] = V8[4][2];
        const F = [[4, 7, 6, 5, 0, 1, 0, 1], [0, 4, 5, 1, 0, 0, -1], [3, 2, 6, 7, 0, 0, 1], [0, 3, 7, 4, -1, 0, 0], [1, 5, 6, 2, 1, 0, 0]]; for (const f of F) { const q = P.length / 3; for (let i = 0; i < 4; i++) { P.push(...V8[f[i]]); N.push(f[4], f[5], f[6]); C.push(...(f[7] ? tc : c)); } I.push(q, q + 1, q + 2, q, q + 2, q + 3); } };
      const W = [1, 1, 1], G = [0.06, 0.07, 0.09], K = [0.03, 0.03, 0.03]; box(-0.5, 0.5, 0.16, van ? 0.5 : 0.62, -0.5, 0.5, 0, W); if (van) box(-0.49, 0.49, 0.5, 1, -0.5, 0.36, 0.02, W); else box(-0.47, 0.47, 0.62, 1, -0.36, 0.2, 0.07, G, W); if (van) box(-0.47, 0.47, 0.5, 0.86, 0.3, 0.44, 0.02, G);
      for (const z of [-0.3, 0.31]) box(-0.47, 0.47, 0, 0.3, z - 0.07, z + 0.07, 0, K);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.15 }), lm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const lg = new THREE.BufferGeometry(), P = [], C = []; for (const [z, c] of [[0.505, [1, 0.93, 0.8]], [-0.505, [1, 0.08, 0.04]]]) for (const x of [-0.36, 0.36]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P.push(x + a * 0.13, 0.45 + b * 0.1, z); C.push(...c); } lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    this.F = [mk(false), mk(true)].map(g => { const m = new THREE.InstancedMesh(g, mat, CAP); m.count = 0; m.frustumCulled = false; m.setColorAt(0, C1.setRGB(1, 1, 1)); this.group.add(m); return m; }); this.FL = new THREE.InstancedMesh(lg, lm, CAP); this.FL.count = 0; this.FL.frustumCulled = false; this.group.add(this.FL);
  }
  draw(night = 0, dt = 0) {
    if (!this.F) { this.far(); this.T = new Map(); } this.mk = 0; for (const t of this.T.values()) t.n = 0; const E = this.eye, n = [0, 0], A = this.cars; let nl = 0, L = this.so; if (!L || L.length !== A.length || this.sn !== this.nid || this.sa !== A) { L = this.so = A.slice(); this.sn = this.nid; this.sa = A; }
    for (const c of A) { c.vis = seen(this.w, c.x, c.z, 9); if (c.vis && c.tp) this.pose(c, c.tp); c.d = Math.hypot(c.x - E.x, c.y - E.y, c.z - E.z) - ((c.had = !!c.mesh) ? 14 : 0); c.slow = !c.mesh && c.d > SLOW; }
    // по расстоянию: порядок с прошлого кадра почти не меняется, поэтому вставками
    for (let i = 1; i < L.length; i++) { const c = L[i], d = c.d; let j = i - 1; while (j >= 0 && L[j].d > d) { L[j + 1] = L[j]; j--; } L[j + 1] = c; } let made = 0;
    L.forEach((c, i) => { const real = i < NREAL && c.d < NEAR; if (!real) this.unmesh(c); });
    L.forEach((c, i) => {
      if (i < NREAL && c.d < NEAR && !c.mesh && (made < 1 || c.d < 60)) { this.remesh(c); made++; }
      if (c.mesh) { const r = c.d + (c.had ? 14 : 0), far = r > (c.mesh.userData.lo ? LODD - 6 : LODD); this.dress(c, dt, night); this.lo(c.mesh, far && this.inst(c)); return; } if (night > 0.05 && c.vis) { this.qt(c); this.FL.setMatrixAt(nl++, M4.compose(V.set(c.x, c.y + 0.02, c.z), QT, S1.set(c.wid, c.hgt, c.len))); } if (this.inst(c) || !c.vis) return;
      const j = c.cls === 'van' || c.cls === 'truck' ? 1 : 0, q = this.col[c.type]; this.qt(c); M4.compose(V.set(c.x, c.y + 0.02, c.z), QT, S1.set(c.wid, c.hgt, c.len)); this.F[j].setMatrixAt(n[j], M4); this.F[j].setColorAt(n[j], q ? C1.setRGB(q[0], q[1], q[2], THREE.LinearSRGBColorSpace) : C1.setHSL((c.id * 0.37) % 1, 0.12, 0.35 + (c.id % 5) * 0.1)); n[j]++;
    }); this.fl?.flush(); this.fleet(); for (const t of this.T.values()) for (const i of t.M) { i.count = t.n; i.visible = t.n > 0; if (t.n) part(i.instanceMatrix, t.n * 16); }
    this.F.forEach((m, j) => { m.count = n[j]; m.visible = n[j] > 0; if (n[j]) { part(m.instanceMatrix, n[j] * 16); if (m.instanceColor) part(m.instanceColor, n[j] * 3); } }); this.FL.count = nl; this.FL.visible = night > 0.05 && nl > 0; this.FL.material.opacity = Math.min(1, night * 1.2); if (this.FL.visible) part(this.FL.instanceMatrix, nl * 16);
  }
  dress(c, dt, night) {
    const m = c.mesh, d = m.userData; m.position.set(c.x, c.y + 0.02, c.z); m.quaternion.copy(this.qt(c));
    for (const w of d.wheels || []) { w.spin.rotation.x += clamp((c.rb || c.ret ? c.vw : c.v) * dt / (d.R || 0.33), -0.32, 0.32); if (w.steer) w.steer.rotation.y = c.st; }
    if (d.sig) { const haz = c.rb || c.ret || c.stop > 0 && c.stop < 90 && (c.kx || c.kz), ph = (c.bt = (c.bt + dt * 1.5) % 1), on = (ph < 0.5 ? Math.min(1, ph * 14) : Math.max(0, 1 - (ph - 0.5) * 10)) * (1.7 + night * 0.4); d.sig[0].opacity = haz || c.blink > 0 ? on : 0; d.sig[1].opacity = haz || c.blink < 0 ? on : 0; }
    const br = d.brake; if (br) { if (br.isSpriteMaterial) br.opacity = c.brk ? 1 : 0.12 + night * 0.55; else br.emissiveIntensity = c.brk ? 6 : 1 + night * 1.4; }
  }
  set(on) { this.on = on; this.group.visible = on; if (on) this.fill(); else { while (this.cars.length) this.kill(this.cars.pop()); } }
}
