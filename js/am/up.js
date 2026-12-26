// Амирсой — горный курорт на северо-востоке карты, на месте пустого моря за Дубаем. Данные — maps/amirsoy.json (tools/am/gen.py).
// amUp один раз добавляет его в карту игрока: гору, дороги, мост от Дубая, лес. Остальной город не меняется.
import { NV, RES, GX, GZ } from '../me/common.js';
import { grid, raw } from '../pf/up.js';
import { inside, rng } from '../tc/kit.js';

const bits = (u, n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = u[i >> 3] >> (7 - (i & 7)) & 1; return o; };
export async function amOpen(j) {
  if (j.H) return j; const n = j.ni * j.nj; j.H = await grid(j.h, j.ni);
  j.R = await raw(j.r); j.S = await raw(j.s); j.K = bits(await raw(j.k), n); j.far.H = await grid(j.far.h, j.far.x.length); j.h = j.r = j.s = j.k = j.far.h = ''; return j;
}
export const AREA = [932, -690];   // западнее и южнее — уже не Амирсой
export const inAm = (x, z) => x > AREA[0] && z < AREA[1];
// места на стоянке: ряды вдоль самой длинной стороны, проезд через каждые два ряда
export function bays(q) {
  const R = [], o = []; for (let i = 0; i < q.length; i += 2) R.push([q[i], q[i + 1]]); const n = R.length, L = i => Math.hypot(R[(i + 1) % n][0] - R[i][0], R[(i + 1) % n][1] - R[i][1]); let b = 0; for (let i = 1; i < n; i++) if (L(i) > L(b)) b = i;
  const l = L(b), c = R[(b + 1) % n], ux = (c[0] - R[b][0]) / l, uz = (c[1] - R[b][1]) / l, at = (u, v) => [R[b][0] + ux * u - uz * v, R[b][1] + uz * u + ux * v];
  for (let k = -9; k < 10; k++) for (const e of [0, 5.2]) for (let u = -90; u < 170; u += 2.75) { const v = k * 17 + e; if ([[-1.5, -2.9], [1.5, -2.9], [1.5, 2.9], [-1.5, 2.9], [0, 0]].every(([a, w]) => inside(R, ...at(u + a, v + w)))) o.push([...at(u, v), Math.atan2(-uz, ux), ux, uz]); }
  return o;
}
const BR = 4;   // сколько первых участков — мост
export function amUp(d, g, j) {
  const H = g.H.slice(), P = g.P.slice(); for (let b = 0; b < j.nj; b++) for (let a = 0; a < j.ni; a++) { const q = b * j.ni + a; if (!j.K[q]) continue; const k = (j.j0 + b) * NV + j.i0 + a; H[k] = j.H[q]; P[k * 4] = j.R[q]; P[k * 4 + 1] = P[k * 4 + 2] = P[k * 4 + 3] = 0; }
  const N = d.nodes.filter(n => !inAm(n[1], n[2])).map(n => n.slice()), has = new Set(N.map(n => n[0])), E = d.edges.filter(e => has.has(e[1]) && has.has(e[2])).map(e => e.slice()), n0 = d.nodes.reduce((q, n) => Math.max(q, n[0]), 0); let eid = d.edges.reduce((q, e) => Math.max(q, e[0]), 0) + 1, oid = d.objs.reduce((q, o) => Math.max(q, o[0]), 0) + 1;
  // мост начинается от последнего перекрёстка восточной набережной Дубая
  const p = j.nodes.find(n => n[0] === 1); let gate = null, bs = 60; for (const n of N) { const s = Math.hypot(n[1] - p[1], n[2] - p[2]); if (s < bs) { bs = s; gate = n; } } const id = new Map(); if (gate) { id.set(p[0], gate[0]); if (E.filter(e => e[1] === gate[0] || e[2] === gate[0]).length > 1) gate[3] = 1; }
  for (const [i, x, z] of j.nodes) if (!id.has(i)) { id.set(i, n0 + i); N.push([n0 + i, x, z, 0]); }
  for (const [a, b] of j.edges) { const br = Math.max(a, b) <= BR + 1; E.push(br ? [eid++, id.get(a), id.get(b), 'amr', 0, 0, 4, 9] : [eid++, id.get(a), id.get(b), 'amr', 0]); }
  const O = d.objs.filter(o => !inAm(o[2], o[3])); for (const [k, x, z, h, r] of j.tr) O.push([oid++, 'snowfir', x, z, r, 0, 0, 0, 0, +(h / [9, 7, 10, 1.8][k]).toFixed(2), k]);
  // машины гостей на стоянках: ряды вдоль длинной стороны, места заняты не все
  const CARS = ['m_free', 'm_suv', 'm_bmw4', 'm_octa', 'm_golf', 'm_cruze', 'm_ceed', 'm_tran', 'm_wagon', 'm_maz3', 'm_clio', 'm_hatch'], r = rng(911); for (const [q] of j.park) for (const [x, z, a] of bays(q)) if (r() < 0.6) O.push([oid++, CARS[r() * CARS.length | 0], +x.toFixed(1), +z.toFixed(1), +(a + (r() < 0.4 ? Math.PI : 0)).toFixed(3), 0, 0, 0, 0, 1, r() * 5 | 0]);
  return [{ ...d, nodes: N, edges: E, objs: O, am: 1 }, { H, P }];
}
