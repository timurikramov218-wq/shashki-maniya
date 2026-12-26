// Ташкент-Сити внутри города игрока. Игрок обвёл красной линией свой мини-город с высотками: всё внутри линии убирается, и на это
// место встаёт район целиком, в натуральную величину. Он больше обведённого места и продолжается на юго-восток, где было море, —
// поэтому карта стала больше, а город игрока лежит в ней северо-западнее (сдвиг OX, OZ). Всё, что снаружи линии, остаётся как было.
// Дороги игрока обрываются у линии: к улицам района он присоединяет их сам. Результат зависит только от файла карты — у всех одинаковый.
import { fbm } from '../w/map.js';
import { RT } from '../me/roads.js';
import { NAT, dims } from '../me/models.js';
import { PROP } from '../me/props.js';
import { AZS } from '../me/azs.js';
import { GX, GZ, NV, N2, RES, OX, OZ, clamp } from '../me/common.js';
import { inside } from './kit.js';

// красная линия игрока, в прежних координатах карты
const LINE = (a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i] - OX, a[i + 1] - OZ]); return o; })([580,948,556,945,532,940,509,934,484,926,457,920,425,916,395,906,363,895,322,885,295,864,279,837,280,805,287,775,296,747,316,721,344,700,360,680,372,661,380,643,390,625,403,609,420,597,436,584,451,572,468,561,488,555,505,546,521,536,542,534,561,531,580,528,600,529,620,530,639,531,659,530,679,531,700,532,722,533,746,534,771,536,796,542,823,548,847,560,858,581,868,603,868,627,866,650,864,671,861,690,860,708,859,726,858,743,858,760,856,778,855,795,855,814,853,834,849,854,842,873,834,893,825,913,812,932,794,948,772,958,746,961,720,959,695,956,670,948,648,943,626,947,603,949]);
const r1 = v => Math.round(v * 10) / 10; export const seg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
// расстояние до контура: внутри — со знаком минус
export const dist = (R, x, z) => { let d = 1e9; for (let i = 0, j = R.length - 1; i < R.length; j = i++) d = Math.min(d, seg(x, z, R[j][0], R[j][1], R[i][0], R[i][1])); return inside(R, x, z) ? -d : d; };
// стоит ли на карте прежний мини-город (o — предметы в прежних координатах)
export const hasMini = d => (d.objs || []).reduce((n, o) => n + (inside(LINE, o[2] - OX, o[3] - OZ) ? 1 : 0), 0) > 100;

// ---------- дороги игрока у района: улицы Ташкент-Сити закреплены, к крайним из них игрок присоединяет свои дороги где угодно ----------
export const held = (R, id) => { for (const e of R.edges.values()) if (e.z && (e.a === id || e.b === id)) return true; return false; };
// въезды: a — узел на улице района, b — дальний конец участка игрока
export function joins(R) { const S = new Set(), L = []; for (const e of R.edges.values()) if (e.z) { S.add(e.a); S.add(e.b); } for (const e of R.edges.values()) if (!e.z) for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) if (S.has(p)) L.push({ a: R.nodes.get(p), b: R.nodes.get(q), t: e.t, e }); return L; }
export const joinKey = R => joins(R).map(j => [j.a.x, j.a.z, j.b.x, j.b.z].map(v => Math.round(v * 2) / 2).join() + j.t).sort().join('|');
// место въезда: сама дорога с тротуарами и закругления бордюров; r — запас вокруг точки
export function mouths(R) {
  const L = joins(R), J = [...new Set(L.map(j => j.a))].map(n => [n, (n.cr || []).flatMap(c => c.q)]);
  return !L.length ? null : (x, z, r) => L.some(j => seg(x, z, j.a.x, j.a.z, j.b.x, j.b.z) < RT[j.t].hwO + 0.4 + r) || J.some(([n, q]) => Math.hypot(n.x - x, n.z - z) < 70 && q.length > 2 && (inside(q, x, z) || q.some(p => Math.hypot(p[0] - x, p[1] - z) < r + 0.5)));
}
// дорога игрока идёт через сам район или вдоль по его улице, а не подходит к ней снаружи
export function crosses(R, D) {
  let Z = null; for (const e of R.edges.values()) { if (e.z) continue; const A = R.nodes.get(e.a), B = R.nodes.get(e.b), n = Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / 3) || 1; let run = 0;
    for (let i = 0; i <= n; i++) { const x = A.x + (B.x - A.x) * i / n, z = A.z + (B.z - A.z) * i / n; if (!D.has0(x, z)) continue; Z ||= [...R.edges.values()].filter(q => q.z).map(q => { const a = R.nodes.get(q.a), b = R.nodes.get(q.b); return [a.x, a.z, b.x, b.z, RT[q.t].hwO]; }); if ((run += 3) > 66 || !Z.some(q => seg(x, z, q[0], q[1], q[2], q[3]) < q[4] + 2)) return true; } }
  return false;
}

// d — карта в прежних координатах, g — её земля на нынешней сетке { H (0.1 м), P }, t — данные района. Вернёт [новая карта, новая земля]
export function tcUp(d, g, t) {
  const R = t.tc.ring, gone = (x, z, m) => inside(LINE, x, z) || dist(R, x, z) < m; let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  // земля: прежняя — на новом месте; под районом ровно 3 м, вокруг него в море — берег с пляжем
  const H = new Int16Array(N2).fill(-100), P = new Uint8Array(N2 * 4), di = OX / RES, dj = OZ / RES; for (let j = 0; j + dj < NV; j++) { const a = (j + dj) * NV + di, b = (j + dj + 1) * NV; H.set(g.H.subarray(a, b), j * NV); P.set(g.P.subarray(a * 4, b * 4), j * NV * 4); }
  // море за прежним восточным краем карты плавно продолжает его дно: иначе глубина (и цвет воды) обрывается там по прямой линии
  for (let j = 0, e = (1024 - OX - GX) / RES; j < NV; j++) { const b = j * NV + e, h = H[b]; if (h > -100) for (let i = 1; i < 40; i++) { const q = i / 40; H[b + i] = Math.round(-100 + (h + 100) * (1 - q * q * (3 - 2 * q))); } }
  const bb = R.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]), was = new Map(), M = 100;
  for (let j = Math.ceil((bb[1] - M - GZ) / RES); j <= Math.min(NV - 1, (bb[3] + M - GZ) / RES); j++) for (let i = Math.ceil((bb[0] - M - GX) / RES); i <= Math.min(NV - 1, (bb[2] + M - GX) / RES); i++) {
    const x = GX + i * RES, z = GZ + j * RES, k = j * NV + i, s = dist(R, x, z); if (s > M) continue; was.set(k, H[k]); const q = s + (fbm(x * 0.012 + 5, z * 0.012 - 2, 3) - 0.5) * 26 * clamp((s - 14) / 14, 0, 1), lo = 3 - 13 * clamp((q - 14) / 81, 0, 1) ** 1.15;
    H[k] = s < 14 ? 30 : Math.round(clamp(H[k] / 10, lo, Math.max(lo, 3 + (s - 14) * 0.25)) * 10); if (s < 20) P.fill(0, k * 4, k * 4 + 4); }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const x = GX + i * RES, z = GZ + j * RES; if (x > -680 && x < -60 && z > -660 && z < -200 && inside(LINE, x, z)) P.fill(0, (j * NV + i) * 4, (j * NV + i) * 4 + 4); }
  const hAt = (x, z) => H[Math.round((z - GZ) / RES) * NV + Math.round((x - GX) / RES)] / 10, sea = (x, z) => (was.get(Math.round((z - GZ) / RES) * NV + Math.round((x - GX) / RES)) ?? 99) < 6;
  // дороги: внутри линии убраны, пересекающие её — обрезаны по самой линии
  const N = new Map(d.nodes.map(([i, x, z, l]) => [i, [i, r1(x - OX), r1(z - OZ), l]])), E = [], ends = []; let nid = Math.max(0, ...N.keys()) + 1, eid = d.edges.reduce((m, e) => Math.max(m, e[0]), 0) + 1;
  for (const e of d.edges) {
    const A = N.get(e[1]), B = N.get(e[2]); if (!A || !B) continue; const l = Math.hypot(B[1] - A[1], B[2] - A[2]) || 0.1, dx = (B[1] - A[1]) / l, dz = (B[2] - A[2]) / l, m = (RT[e[3]]?.hwO || 6) + 8, at = s => [A[1] + dx * s, A[2] + dz * s], ok = s => !gone(...at(s), m), n = Math.ceil(l), S = [];
    for (let i = 0; i <= n; i++) if (ok(l * i / n)) { const q = S[S.length - 1]; if (q && q[1] === i - 1) q[1] = i; else S.push([i, i]); }
    if (S.length === 1 && !S[0][0] && S[0][1] === n) { E.push(e.slice()); continue; }
    S.forEach(([a, b], q) => { const fine = (s, o) => { for (let k = 0; k < 8; k++) { const c = (s + o) / 2; if (ok(c)) s = c; else o = c; } return s; }, s0 = a ? fine(l * a / n, l * (a - 1) / n) : 0, s1 = b < n ? fine(l * b / n, l * (b + 1) / n) : l; if (s1 - s0 < 8) return;
      const node = (s, k) => { const [x, z] = at(s), v = [nid++, r1(x), r1(z), 0]; N.set(v[0], v); ends.push({ x, z, dx: dx * k, dz: dz * k, t: e[3] }); return v[0]; }; E.push([q ? eid++ : e[0], a ? node(s0, -1) : e[1], b < n ? node(s1, 1) : e[2], ...e.slice(3)]); });
  }
  // предметы
  let oid = d.objs.reduce((m, o) => Math.max(m, o[0]), 0) + 1, O = d.objs.map(o => { const q = o.slice(); q[2] = r1(o[2] - OX); q[3] = r1(o[3] - OZ); return q; }), azs = null; const add = (k, x, z, r, sc, v) => O.push([oid++, k, r1(x), r1(z), Math.round(r * 1000) / 1000, 0, 0, 0, 0, Math.round(sc * 100) / 100, v]);
  O = O.filter(o => { if (!gone(o[2], o[3], 5)) return true; if (o[1] === 'e_azs') azs = o; return false; });
  // заправка с этого места переезжает к концу обрезанного проспекта — их по-прежнему четыре
  const av = ends.filter(e => e.t === 'avenue').sort((a, b) => Math.hypot(a.x + 582, a.z + 281) - Math.hypot(b.x + 582, b.z + 281))[0]; let lot = null;
  if (azs && av) { const nx = -av.dz, nz = av.dx, sg = nz > 0 ? -1 : 1, x = av.x - av.dx * 26 + nx * sg * 32.5, z = av.z - av.dz * 26 + nz * sg * 32.5, r = Math.atan2(-nx * sg, -nz * sg), c = Math.cos(r), s = Math.sin(r), loc = (u, v) => [Math.abs((u - x) * c - (v - z) * s), Math.abs((u - x) * s + (v - z) * c)], big = o => !NAT[o[1]] && PROP[o[1]]?.c !== 'nat', dm = o => dims({ k: o[1], w: o[6], d: o[7], f: o[8], s: o[5], sc: o[9], v: o[10] });
    if (!O.some(o => { if (!big(o) || !PROP[o[1]]?.bld && PROP[o[1]]) return false; const [a, b] = loc(o[2], o[3]), q = Math.hypot(...dm(o)); return a < AZS.hw + q && b < AZS.hd + q; })) { O = O.filter(o => { const [a, b] = loc(o[2], o[3]); return !(a < AZS.hw + (big(o) ? 0.5 : 2.5) && b < AZS.hd + (big(o) ? 0 : 1)); }); O.push([azs[0], 'e_azs', r1(x), r1(z), Math.round(r * 1000) / 1000, 0, 0, 0, 0, 1, 0]); lot = loc; } }
  // на освободившемся лугу между линией и районом — рощицы; там, где дороги, скорее всего, пройдут к району, чисто
  const T = t.nodes.filter(n => dist(R, n[1], n[2]) > -30), way = ends.map(e => { const q = T.reduce((b, n) => { const m = Math.hypot(n[1] - e.x, n[2] - e.z); return m < b[0] ? [m, n] : b; }, [1e9, null])[1]; return [[e.x, e.z, q[1], q[2]], [e.x, e.z, e.x + e.dx * 190, e.z + e.dz * 190]]; }).flat(), G = [];
  const free = (x, z, m) => inside(LINE, x, z) && dist(R, x, z) > 17 && !way.some(w => seg(x, z, ...w) < 20) && !(lot && lot(x, z)[0] < AZS.hw + 6 && lot(x, z)[1] < AZS.hd + 6) && !G.some(q => Math.hypot(q[0] - x, q[1] - z) < m);
  for (let k = 0, n = 0; k < 900 && n < 26; k++) { const x = -670 + rnd() * 560, z = -650 + rnd() * 440, m = 3 + rnd() * 5 | 0, kind = rnd() < 0.5 ? 'oak' : rnd() < 0.55 ? 'linden' : 'birch'; if (!free(x, z, 24)) continue; n++;
    for (let i = 0, q = 0; i < m * 3 && q < m; i++) { const a = rnd() * 6.283, r = q ? 6 + rnd() * 12 : 0, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (!free(u, v, 5.5)) continue; q++; G.push([u, v]); add(kind, u, v, rnd() * 6.283, 0.8 + rnd() * 0.35, rnd() * 5 | 0); }
    for (let i = 0; i < 3; i++) { const a = rnd() * 6.283, r = 5 + rnd() * 14, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (free(u, v, 3)) { G.push([u, v]); add('bush', u, v, rnd() * 6.283, 0.8 + rnd() * 0.8, rnd() * 5 | 0); } } }
  // вдоль нового берега — пальмы, группами
  for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = Math.sign(dist(R, (a[0] + b[0]) / 2 - (b[1] - a[1]) / l, (a[1] + b[1]) / 2 + (b[0] - a[0]) / l)) || 1; for (let s = rnd() * 16; s < l; s += 9 + rnd() * (rnd() < 0.3 ? 46 : 18)) { const o = (15 + rnd() * 9) * w, x = a[0] + (b[0] - a[0]) * s / l - (b[1] - a[1]) / l * o, z = a[1] + (b[1] - a[1]) * s / l + (b[0] - a[0]) / l * o, y = hAt(x, z); if (!sea(x, z) || y < 1.3 || G.some(q => Math.hypot(q[0] - x, q[1] - z) < 6)) continue; G.push([x, z]); add('palmhi', x, z, rnd() * 6.283, 0.85 + rnd() * 0.3, rnd() * 5 | 0); } }
  // сам район: улицы и предметы — с новыми номерами
  const n0 = nid, e0 = eid; for (const [i, x, z, l] of t.nodes) N.set(n0 + i, [n0 + i, x, z, l]); for (const e of t.edges) E.push([e0 + e[0], n0 + e[1], n0 + e[2], ...e.slice(3)]); for (const o of t.objs) { const q = o.slice(); q[0] = oid++; O.push(q); }
  const use = new Set(E.flatMap(e => [e[1], e[2]])), cam = d.cam && [Math.round(d.cam[0] - OX), Math.round(d.cam[1] - OZ), ...d.cam.slice(2)];
  return [{ ...d, nodes: [...N.values()].filter(n => use.has(n[0])), edges: E, objs: O, ...(cam ? { cam } : {}), tc: 1 }, { H, P }];
}
