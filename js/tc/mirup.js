// Mirabad Avenue — квартал рядом с Ташкент-Сити, на берегу к западу от него. Данные — maps/mirabad.json (tools/tashkent/mir.py).
// Квартал — часть того же района: общая земля, материалы, свет, люди. merge складывает данные двух кварталов, mirUp один раз
// добавляет квартал в карту игрока: насыпь на месте моря, улицы и три дороги, соединяющие их с городом. Остальное на карте не меняется.
import { fbm } from '../w/map.js';
import { RT } from '../me/roads.js';
import { GX, GZ, NV, RES, clamp } from '../me/common.js';
import { dist, seg } from './join.js';

export function merge(t, m) {
  const a = t.tc, b = m.tc, G = {}; for (const k in a.ground) G[k] = [...a.ground[k], ...(b.ground[k] || [])];
  t.tc = { ...a, ground: G, curbs: { g: [...a.curbs.g, ...b.curbs.g], a: [...a.curbs.a, ...b.curbs.a] }, ring2: b.ring, mir: m.mir }; for (const k of ['pool', 'trees', 'marks', 'fw', 'bench', 'bins']) t.tc[k] = [...a[k], ...(b[k] || [])];
  t.mir = m; return t;
}
const r1 = v => Math.round(v * 10) / 10;
// d — карта (уже с Ташкент-Сити), g — её земля { H, P }
export function mirUp(d, g, t) {
  const m = t.mir, R = m.tc.ring, H = g.H.slice(), P = g.P.slice(), M = 96; let sd = 23; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const N = d.nodes.map(n => n.slice()), E = d.edges.map(e => e.slice()), id = new Map(N.map(n => [n[0], n])), zn = new Set(E.filter(e => e[8]).flatMap(e => [e[1], e[2]])), deg = new Map(); for (const e of E) for (const i of [e[1], e[2]]) deg.set(i, (deg.get(i) || 0) + 1);
  let nid = N.reduce((q, n) => Math.max(q, n[0]), 0) + 1, eid = E.reduce((q, e) => Math.max(q, e[0]), 0) + 1; const n0 = nid - 1, at = i => id.get(n0 + i);
  for (const [i, x, z, l] of m.nodes) { const n = [n0 + i, x, z, l]; N.push(n); id.set(n[0], n); nid = Math.max(nid, n[0] + 1); } for (const e of m.edges) E.push([eid++, n0 + e[1], n0 + e[2], ...e.slice(3)]);
  // дороги наружу: на север — к проспекту игрока, на восток — к улице Ташкент-Сити в двух местах
  const L = [], tie = (a, b) => { if (!b) return; E.push([eid++, a[0], b[0], 'avenue', 1, 0, 0, 0]); if ((deg.get(b[0]) || 0) >= 2) b[3] = 1; L.push([a[1], a[2], b[1], b[2]]); }, near = (x, z, r, f) => N.reduce((q, n) => { const s = Math.hypot(n[1] - x, n[2] - z); return s < q[0] && n[0] <= n0 && f(n) ? [s, n] : q; }, [r, null])[1];
  for (const [i, x, z] of m.links) tie(at(i), near(x, z, 70, n => (x < -560) !== zn.has(n[0])));
  // земля: под кварталом ровно 3 м, к морю — пляж; существующий берег не опускается
  const bb = R.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]), was = new Map();
  for (let j = Math.ceil((bb[1] - M - GZ) / RES); j <= (bb[3] + M - GZ) / RES; j++) for (let i = Math.ceil((bb[0] - M - GX) / RES); i <= (bb[2] + M - GX) / RES; i++) {
    const x = GX + i * RES, z = GZ + j * RES, k = j * NV + i, s = Math.min(dist(R, x, z), ...L.map(l => seg(x, z, ...l) - 14)); if (s > M) continue; was.set(k, H[k]); const q = s + (fbm(x * 0.012 + 5, z * 0.012 - 2, 3) - 0.5) * 26 * clamp((s - 14) / 14, 0, 1), lo = 3 - 13 * clamp((q - 14) / 78, 0, 1) ** 1.15;
    if (s < 14) { H[k] = 30; if (s < 8) P.fill(0, k * 4, k * 4 + 4); } else if (H[k] < lo * 10) { H[k] = Math.round(lo * 10); if (s < 20) P.fill(0, k * 4, k * 4 + 4); } }
  // с насыпи убираются только кусты, деревья и мелочь, попавшие под сам квартал и новые дороги
  const w = RT.avenue.hwO + 1; let O = d.objs.filter(o => dist(R, o[2], o[3]) > 1.5 && !L.some(l => seg(o[2], o[3], ...l) < w && dist(t.tc.ring, o[2], o[3]) > 0)), oid = d.objs.reduce((q, o) => Math.max(q, o[0]), 0) + 1; for (const o of m.objs) { const q = o.slice(); q[0] = oid++; O.push(q); }
  const kx = (x, z) => Math.round((z - GZ) / RES) * NV + Math.round((x - GX) / RES), pl = [];
  for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s0 = Math.sign(dist(R, (a[0] + b[0]) / 2 - (b[1] - a[1]) / l, (a[1] + b[1]) / 2 + (b[0] - a[0]) / l)) || 1;
    for (let s = rnd() * 12; s < l; s += 9 + rnd() * (rnd() < 0.3 ? 34 : 14)) { const q = (13 + rnd() * 9) * s0, x = a[0] + (b[0] - a[0]) * s / l - (b[1] - a[1]) / l * q, z = a[1] + (b[1] - a[1]) * s / l + (b[0] - a[0]) / l * q, y = H[kx(x, z)] / 10; if ((was.get(kx(x, z)) ?? 99) > 6 || y < 1.4 || L.some(e => seg(x, z, ...e) < 20) || pl.some(e => Math.hypot(e[0] - x, e[1] - z) < 6)) continue; pl.push([x, z]); O.push([oid++, 'palmhi', r1(x), r1(z), Math.round(rnd() * 6283) / 1000, 0, 0, 0, 0, Math.round((0.85 + rnd() * 0.3) * 100) / 100, rnd() * 5 | 0]); } }
  return [{ ...d, nodes: N, edges: E, objs: O, mir: 1 }, { H, P }];
}
