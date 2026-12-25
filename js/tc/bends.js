// Два крутых поворота у вантового моста, которые игрок попросил сгладить. Северный берег: подъём к мосту — одна широкая дуга и ровный
// уклон, перевал срезан, дорога ниже. Южный берег: вместо двух изломов подряд — одна плавная петля. Работает один раз для карты: узнаёт
// дорогу по прежним узлам, если игрок её уже переделал — ничего не трогает. Результат зависит только от файла — у всех одинаковый.
import { fbm } from '../w/map.js';
import { RT } from '../me/roads.js';
import { NAT } from '../me/models.js';
import { PROP } from '../me/props.js';
import { GX, GZ, NV, RES, clamp } from '../me/common.js';

const OLD = [[456, -1401, -1814.8], [455, -1329.4, -1854.1], [454, -1286, -1861], [450, -1222.2, -1810.7], [448, -1172.9, -1769.9], [447, -1126.4, -1770.8], [443, -1108, -1861.8], [442, -1037.8, -1976.2],
  [478, -1673.1, -1226], [626, -1725.2, -1189.3], [667, -1771.8, -1274.9], [668, -1698.1, -1330.4], [672, -1847.3, -1354], [673, -1826.4, -1233.8], [674, -1735.9, -1109.5], [675, -1704.6, -1024.7]];
const r1 = v => Math.round(v * 10) / 10, D2 = Math.PI * 2, rt = h => [-h[1], h[0]], nm = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
// дуга от точки p с направлением h на угол a (плюс — вправо) радиусом R: вершины описанной ломаной и конец
function arc(p, h, R, a) {
  const s = Math.sign(a), q = rt(h), c = [p[0] + q[0] * R * s, p[1] + q[1] * R * s], k = Math.max(2, Math.ceil(Math.abs(a) / 0.5)), da = a / k, a0 = Math.atan2(p[1] - c[1], p[0] - c[0]), V = [], at = (f, r) => [c[0] + Math.cos(f) * r, c[1] + Math.sin(f) * r];
  for (let i = 0; i < k; i++) V.push(at(a0 + da * (i + 0.5), R / Math.cos(da / 2))); const f = Math.atan2(h[1], h[0]) + a; return { V, end: at(a0 + a, R), h: [Math.cos(f), Math.sin(f)] };
}
// ломаная со скруглёнными углами — такой её рисует игра: точки через 2 м
function line(N, bend) {
  const P = [], put = (x, z) => { const l = P[P.length - 1]; if (l) { const m = Math.hypot(x - l[0], z - l[1]); if (m < 0.3) return; P.push([x, z, l[2] + m]); } else P.push([x, z, 0]); };
  const seg = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let i = 0; i <= n; i++) put(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); };
  let from = N[0]; for (let i = 1; i < N.length - 1; i++) { const a = N[i - 1], p = N[i], b = N[i + 1], u = nm(p[0] - a[0], p[1] - a[1]), v = nm(b[0] - p[0], b[1] - p[1]), an = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), th = Math.tan(Math.abs(an) / 2); if (th < 0.01) { seg(from, p); from = p; continue; }
    const t = Math.min(bend * th, 0.45 * Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(b[0] - p[0], b[1] - p[1]))), R = t / th, s = [p[0] - u[0] * t, p[1] - u[1] * t]; seg(from, s); const q = rt(u), sg = Math.sign(an), c = [s[0] + q[0] * R * sg, s[1] + q[1] * R * sg], f0 = Math.atan2(s[1] - c[1], s[0] - c[0]), n = Math.max(2, Math.ceil(Math.abs(an) * R / 2)); for (let j = 1; j <= n; j++) put(c[0] + Math.cos(f0 + an * j / n) * R, c[1] + Math.sin(f0 + an * j / n) * R); from = P[P.length - 1]; }
  seg(from, N[N.length - 1]); return P;
}
// ближайшее место линии: [отступ вбок (плюс — вправо), путь, направление]
function near(P, x, z) { let b = null, bd = 1e18; for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = dx * dx + dz * dz, t = clamp(((x - p[0]) * dx + (z - p[1]) * dz) / l, 0, 1), ex = x - p[0] - dx * t, ez = z - p[1] - dz * t, d = ex * ex + ez * ez; if (d < bd) { bd = d; b = [Math.sqrt(d) * (Math.sign(-dz * ex + dx * ez) || 1), p[2] + (q[2] - p[2]) * t, Math.atan2(dx, dz)]; } } return b; }
const pos = (P, s) => { let i = 0; while (i < P.length - 2 && P[i + 1][2] < s) i++; const p = P[i], q = P[i + 1], f = clamp((s - p[2]) / (q[2] - p[2]), 0, 1), h = nm(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, h]; };

export function bendUp(d, g) {
  const N = new Map(d.nodes.map(n => [n[0], n])); if (!OLD.every(([i, x, z]) => { const n = N.get(i); return n && Math.hypot(n[1] - x, n[2] - z) < 0.6; })) return null;
  const has = (a, b) => d.edges.some(e => e[3] === 'hwy' && (e[1] === a && e[2] === b || e[1] === b && e[2] === a)); if (!has(456, 478) || !has(447, 448) || !has(626, 667)) return null;
  const at = i => [N.get(i)[1], N.get(i)[2]], H = g.H.slice(), hAt = (x, z) => { const u = (x - GX) / RES, v = (z - GZ) / RES, i = clamp(Math.floor(u), 0, NV - 2), j = clamp(Math.floor(v), 0, NV - 2), a = u - i, b = v - j, k = j * NV + i; return ((g.H[k] * (1 - a) + g.H[k + 1] * a) * (1 - b) + (g.H[k + NV] * (1 - a) + g.H[k + NV + 1] * a) * b) / 10; };
  const B0 = at(456), B1 = [-1645, -1220], br = nm(B1[0] - B0[0], B1[1] - B0[1]);
  // север: с моста вправо, дальше прямо вниз и одна широкая дуга влево
  const u1 = [0.929, 0.37], up = nm(0.52, -0.853), a1 = arc(B0, [-br[0], -br[1]], 90, turn([-br[0], -br[1]], u1)), R2 = 112, th2 = turn(u1, up), t2 = R2 * Math.tan(Math.abs(th2) / 2), Q = at(442);
  // вершина угла между спуском и дорогой к узлу 442
  const X = cross(a1.end, u1, Q, up), s2 = [X[0] - u1[0] * t2, X[1] - u1[1] * t2], a2 = arc(s2, u1, R2, th2), north = [B0, ...a1.V, ...a2.V, Q];
  // юг: одна дуга с моста до прежней дороги 667 → 668
  const p7 = at(667), p8 = at(668), h7 = nm(p8[0] - p7[0], p8[1] - p7[1]), q7 = rt(h7), qb = rt(br), R3 = ((B1[0] - p7[0]) * q7[0] + (B1[1] - p7[1]) * q7[1]) / (1 - qb[0] * q7[0] - qb[1] * q7[1]); let th3 = turn(br, h7); if (th3 < 0) th3 += D2; const a3 = arc(B1, br, R3, th3), south = [B1, ...a3.V, p8];
  const n3 = [-1838, -1236], n4 = [-1746, -1102], outer = [at(672), n3, n4, at(675)];
  const oN = line([456, 455, 454, 450, 448, 447, 443, 442].map(at), RT.hwy.bend), oS = line([478, 626, 667, 668].map(at), RT.hwy.bend), oO = line([672, 673, 674, 675].map(at), RT.hwy.bend), nN = line(north, RT.hwy.bend), nS = line(south, RT.hwy.bend), nO = line(outer, RT.hwy.bend), LN = nN[nN.length - 1][2], LS = nS[nS.length - 1][2], LO = nO[nO.length - 1][2];
  // уклоны: на севере мост кончается ниже, перевал срезан; ровный спуск с плавным началом и концом
  const y0 = 72, y1 = Math.max(3, hAt(...Q)), yN = s => { const f = clamp(s / LN, 0, 1); return y0 + (y1 - y0) * (0.55 * f + 0.45 * f * f * (3 - 2 * f)); }, ys = [Math.min(hAt(...at(478)), hAt(...p8) + 8), hAt(...p8)], yS = s => ys[0] + (ys[1] - ys[0]) * clamp(s / LS, 0, 1), yo = [hAt(...at(672)) + 14, hAt(...at(675))], yO = s => { const f = clamp(s / LO, 0, 1); return yo[0] + (yo[1] - yo[0]) * f; };
  const W = RT.hwy.hwO, bank = (P, y, cut, fill, m, only) => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of P) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); e = Math.max(e, p[1]); }
    for (let j = Math.ceil((c - m - GZ) / RES); j <= (e + m - GZ) / RES; j++) for (let i = Math.ceil((a - m - GX) / RES); i <= (b + m - GX) / RES; i++) { if (i < 0 || j < 0 || i >= NV || j >= NV) continue; const x = GX + i * RES, z = GZ + j * RES, q = near(P, x, z), u = Math.max(0, Math.abs(q[0]) - W - 4); if (Math.abs(q[0]) > m) continue; const k = j * NV + i, h = H[k] / 10, v = y(q[1]), n = 1 + (fbm(x * 0.03 + 3, z * 0.03 - 7, 3) - 0.5) * 0.7, hi = v + (u * cut + u * u * 0.004) * n, f = clamp(u / (m - W - 4), 0, 1), lo = Math.max(v - u * fill * n, h + (v - h) * (1 - f * f * (3 - 2 * f))), e2 = clamp((m - Math.abs(q[0])) / 26, 0, 1), w = only ? Math.min(hi, h) : Math.max(lo, Math.min(hi, h)); H[k] = Math.round((h + (w - h) * e2) * 10); } };
  const ramp = (p, s) => line([p, [p[0] + br[0] * s, p[1] + br[1] * s]], 1); bank(ramp(B0, 120), s => y0 + 1 + s * 0.05, 0.9, 1e3, 70, 1); bank(ramp(B1, -90), s => ys[0] - 3 - s * 0.05, 0.9, 1e3, 60, 1);   // склоны у въездов на мост
  bank(nO, yO, 0.9, 2, 54); bank(nN, yN, 0.62, 0.5, 110); bank(nS, yS, 0.8, 0.9, 46);
  // узлы и рёбра
  let nid = d.nodes.reduce((m, n) => Math.max(m, n[0]), 0) + 1, eid = d.edges.reduce((m, e) => Math.max(m, e[0]), 0) + 1; const gone = new Set([455, 454, 450, 448, 447, 443, 626, 667]), nodes = d.nodes.filter(n => !gone.has(n[0])).map(n => (n[0] === 478 ? [478, B1[0], B1[1], n[3]] : n[0] === 673 ? [673, ...n3, n[3]] : n[0] === 674 ? [674, ...n4, n[3]] : n)), edges = d.edges.filter(e => !gone.has(e[1]) && !gone.has(e[2]));
  for (const [a, V, b] of [[456, north.slice(1, -1), 442], [478, south.slice(1, -1), 668]]) { let p = a; for (const v of V) { nodes.push([nid, r1(v[0]), r1(v[1]), 0]); edges.push([eid++, p, nid, 'hwy', 1]); p = nid++; } edges.push([eid++, p, b, 'hwy', 1]); }
  // то, что стояло вдоль дороги (знаки, табло, блоки), переезжает вместе с ней; деревья с нового полотна пересаживаются на место старого
  const T = [[oN, nN], [oS, nS], [oO, nO]], news = [nN, nS, nO], free = []; for (const [o, n] of T) for (let s = 8; s < o[o.length - 1][2] - 8; s += 7) for (const u of [-9, -2, 6, 12]) { const [x, z, h] = pos(o, s), v = [x - h[1] * u, z + h[0] * u]; if (news.every(P => Math.abs(near(P, v[0], v[1])[0]) > W + 6)) free.push(v); }
  let fi = 0; const step = 7, objs = []; for (const o of d.objs) { const x = o[2], z = o[3]; if (x < -1960 || x > -1000 || z < -2080 || z > -980) { objs.push(o); continue; }
    if (PROP[o[1]] && !NAT[o[1]] && /^([sd]_|p_(led|gantry|num|wood|dir|board))/.test(o[1])) { let b = null, e = null; for (const q of T) { const v = near(q[0], x, z), L = q[0][q[0].length - 1][2]; if (Math.abs(v[0]) < 27 && v[1] > 0.5 && v[1] < L - 0.5 && (!b || Math.abs(v[0]) < Math.abs(b[0]))) { b = v; e = q; } }
      if (b) { const n = e[1], [px, pz, h] = pos(n, b[1] / e[0][e[0].length - 1][2] * n[n.length - 1][2]), c = o.slice(); c[2] = r1(px - h[1] * b[0]); c[3] = r1(pz + h[0] * b[0]); let r = o[4] + Math.atan2(h[0], h[1]) - b[2]; while (r > Math.PI) r -= D2; while (r < -Math.PI) r += D2; c[4] = Math.round(r * 1000) / 1000; objs.push(c); continue; } }
    const m = o[1] === 'cliff' ? 12 : 3; if (news.every(P => Math.abs(near(P, x, z)[0]) > W + m)) { objs.push(o); continue; } if (o[1] === 'cliff') continue; if (!NAT[o[1]] || !free.length || fi >= free.length) { if (!NAT[o[1]]) objs.push(o); continue; } const c = o.slice(), v = free[(fi++ * step) % free.length]; c[2] = r1(v[0]); c[3] = r1(v[1]); objs.push(c); }
  return [{ ...d, nodes, edges, objs }, { H, P: g.P }];
}
function turn(a, b) { return Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]); }
function cross(p, h, q, k) { const D = h[0] * k[1] - h[1] * k[0], t = ((q[0] - p[0]) * k[1] - (q[1] - p[1]) * k[0]) / D; return [p[0] + h[0] * t, p[1] + h[1] * t]; }

// Второй шаг — отменён, поворот вернули прежним. Нужен только, чтобы разобрать города, которые успели с ним сохраниться (см. bendBack).
// С моста на южный берег дорога делала петлю на 250° радиусом 60 м. Теперь она уходит с моста сразу дальше: пологая дуга вправо (R 170)
// и пологая влево (R 165), а верхнее кольцо у кирпичных домиков остаётся боковой дорогой с развилкой. Узнаёт карту по узлам первого шага.
const ONE = [[-1645, -1220], [-1650.7, -1206], [-1673.4, -1186], [-1702.6, -1178.2], [-1732.3, -1184.1], [-1756.2, -1202.6], [-1769.4, -1229.8], [-1769.3, -1260], [-1755.7, -1287], [-1698.1, -1330.4], [-1847.3, -1354], [-1838, -1236], [-1746, -1102], [-1704.6, -1024.7], [-1719.2, -945.3], [-1619.6, -868.9]];
export function bendSouth(d, g) {
  const F = ONE.map(([x, z]) => d.nodes.find(n => Math.hypot(n[1] - x, n[2] - z) < 0.6)); if (F.some(n => !n)) return null;
  const id = F.map(n => n[0]), deg = new Map(), hw = (a, b) => d.edges.find(e => e[3] === 'hwy' && (e[1] === a && e[2] === b || e[1] === b && e[2] === a)); for (const e of d.edges) for (const i of [e[1], e[2]]) deg.set(i, (deg.get(i) || 0) + 1);
  const chain = [...id.slice(0, 10)], ring = id.slice(10); if (chain.some((a, i) => i && !hw(chain[i - 1], a)) || ring.some((a, i) => i && !hw(ring[i - 1], a)) || id.some(i => deg.get(i) !== 2)) return null;
  const e1 = d.edges.find(e => e[3] === 'hwy' && (e[1] === id[10] || e[2] === id[10]) && e[1] !== id[11] && e[2] !== id[11]), top = d.nodes.find(n => n[0] === (e1[1] === id[10] ? e1[2] : e1[1])), be = d.edges.find(e => (e[1] === id[0] || e[2] === id[0]) && e[1] !== id[1] && e[2] !== id[1]), far = d.nodes.find(n => n[0] === (be[1] === id[0] ? be[2] : be[1]));
  const H = g.H.slice(), at = k => [F[k][1], F[k][2]], T = [top[1], top[2]], br = nm(at(0)[0] - far[1], at(0)[1] - far[2]), S0 = [at(0)[0] - br[0] * 34, at(0)[1] - br[1] * 34], hAt = (x, z) => { const u = (x - GX) / RES, v = (z - GZ) / RES, i = clamp(Math.floor(u), 0, NV - 2), j = clamp(Math.floor(v), 0, NV - 2), a = u - i, b = v - j, k = j * NV + i; return ((g.H[k] * (1 - a) + g.H[k + 1] * a) * (1 - b) + (g.H[k + NV] * (1 - a) + g.H[k + NV + 1] * a) * b) / 10; };
  // главная: дуга вправо, сразу дуга влево и прямо к прежней дороге
  const h1 = nm(-0.7694, 0.6388), a1 = arc(S0, br, 170, turn(br, h1)), J = a1.end, h2 = nm(0.2079, 0.9781), X = cross(J, h1, at(14), h2), t = Math.hypot(X[0] - J[0], X[1] - J[1]), a2 = arc(J, h1, t / Math.tan(Math.abs(turn(h1, h2)) / 2), turn(h1, h2)), main = [S0, ...a1.V, J, ...a2.V, at(14), at(15)];
  // кольцо: от развилки J к узлу K, оттуда вверх к домикам и дугой к прежнему верхнему повороту
  const K = [J[0] - h1[1] * 72, J[1] + h1[0] * 72], P = [-1850, -1290], u = nm(K[0] - P[0], K[1] - P[1]), v = nm(P[0] - T[0], P[1] - T[1]), aP = turn(v, u), tP = 80 * Math.tan(Math.abs(aP) / 2), a3 = arc([P[0] - v[0] * tP, P[1] - v[1] * tP], v, 80, aP), side = [T, ...a3.V, K, J], up = [at(9), K];
  const B = RT.hwy.bend, oU = line(chain.map((_, k) => at(k)), B), oR = line([T, ...ring.map((_, k) => at(10 + k))], B), nM = line(main, B), nS = line(side, B), nU = line(up, B), len = P => P[P.length - 1][2], W = RT.hwy.hwO;
  const prof = K => s => { let i = 0; while (i < K.length - 2 && K[i + 1][0] < s) i++; const [a, p] = K[i], [b, q] = K[i + 1], f = clamp((s - a) / (b - a), 0, 1); return p + (q - p) * f; }, soft = (f, r = 22) => s => { let v = 0; for (let k = -4; k <= 4; k++) v += f(s + k * r / 4); return v / 9; }, sJ = near(nM, ...J)[1], s14 = near(nM, ...at(14))[1], LM = len(nM);
  const yM = soft(prof([[-50, 111], [0, 111], [95, 106.5], [215, 93], [s14, 86.5], [LM, hAt(...at(15))], [LM + 50, hAt(...at(15))]])), yJ = yM(sJ), yK = yJ - 1, LS = len(nS), sK = near(nS, ...K)[1], yS = soft(prof([[0, hAt(...T)], [90, 94], [sK - 20, yK], [LS, yJ]]), 12), yU = prof([[0, hAt(...at(9))], [len(nU) - 16, yK], [len(nU), yK]]);
  // дома и живность стоят на своей земле: рядом с ними склон круче, но под ними ничего не меняется
  const keep = d.objs.filter(o => /^[br]_/.test(o[1]) && o[2] > -1960 && o[2] < -1500 && o[3] > -1560 && o[3] < -780).map(o => [o[2], o[3], o[1][0] === 'b' ? 9.5 : 3.5]);
  const bank = (P, y, cut, fill, m) => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const p of P) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); e = Math.max(e, p[1]); }
    for (let j = Math.ceil((c - m - GZ) / RES); j <= (e + m - GZ) / RES; j++) for (let i = Math.ceil((a - m - GX) / RES); i <= (b + m - GX) / RES; i++) { if (i < 0 || j < 0 || i >= NV || j >= NV) continue; const x = GX + i * RES, z = GZ + j * RES, q = near(P, x, z), r = Math.abs(q[0]); if (r > m) continue; const k = j * NV + i, h = H[k] / 10, v = y(q[1]), u = Math.max(0, r - W - 4), n = 1 + (fbm(x * 0.03 + 3, z * 0.03 - 7, 3) - 0.5) * 0.5; let w = clamp(h, v - u * fill * n, v + (u * cut + u * u * 0.006) * n), f = clamp((m - r) / 26, 0, 1);
      if (u > 0) for (const o of keep) { const l = Math.hypot(x - o[0], z - o[1]); if (l < o[2] + 7) f = Math.min(f, clamp((l - o[2]) / 7, 0, 1)); } H[k] = Math.round((h + (w - h) * f) * 10); } };
  const ramp = line([S0, [S0[0] - br[0] * 90, S0[1] - br[1] * 90]], 1); { const q = H.slice(); bank(ramp, s => 108 - s * 0.05, 0.9, 1e3, 60); for (let k = 0; k < H.length; k++) if (H[k] > q[k]) H[k] = q[k]; }   // под мостом земля только ниже
  bank(nU, yU, 0.85, 0.8, 56); bank(nS, yS, 0.85, 0.8, 62); bank(nM, yM, 0.9, 0.7, 70);
  // узлы и рёбра
  const gone = new Set([...id.slice(1, 9), ...id.slice(10, 14)]), nodes = d.nodes.filter(n => !gone.has(n[0])).map(n => (n[0] === id[0] ? [n[0], r1(S0[0]), r1(S0[1]), n[3]] : n)), edges = d.edges.filter(e => !gone.has(e[1]) && !gone.has(e[2])); let nid = Math.max(...d.nodes.map(n => n[0])) + 1, eid = Math.max(...d.edges.map(e => e[0])) + 1;
  const node = p => (nodes.push([nid, r1(p[0]), r1(p[1]), 0]), nid++), jn = node(J), kn = node(K), way = (a, V, b) => { let p = a; for (const q of V) { const n = node(q); edges.push([eid++, p, n, 'hwy', 1]); p = n; } edges.push([eid++, p, b, 'hwy', 1]); };
  way(id[0], a1.V, jn); way(jn, a2.V, id[14]); way(top[0], a3.V, kn); way(kn, [], jn); way(id[9], [], kn);
  // блоки ограждения с петли встают вдоль обрыва новой дуги; знаки петли больше не нужны; деревья с нового полотна пересаживаются на старое
  const news = [nM, nS, nU], dist = (x, z) => Math.min(...news.map(P => Math.abs(near(P, x, z)[0]))), clear = (x, z, r) => keep.every(o => Math.hypot(x - o[0], z - o[1]) > o[2] + r), deck = line([S0, [S0[0] - br[0] * 130, S0[1] - br[1] * 130]], 1), free = []; for (const P of [oU, oR]) for (let s = 6; s < len(P) - 6; s += 6) for (const u of [-11, -4, 3, 10]) { const [x, z, h] = pos(P, s), p = [x - h[1] * u, z + h[0] * u]; if (dist(...p) > W + 6 && clear(...p, 3)) free.push(p); }
  const blocks = d.objs.filter(o => o[1] === 'd_block' && Math.abs(near(oU, o[2], o[3])[0]) < 27 && near(oU, o[2], o[3])[1] < len(oU) - 30), bi = new Map(blocks.map((o, i) => [o, i])); let fi = 0; const objs = [];
  for (const o of d.objs) { const x = o[2], z = o[3]; if (x < -1960 || x > -1500 || z < -1560 || z > -780 || /^[br]_/.test(o[1])) { objs.push(o); continue; }
    if (bi.has(o)) { const i = bi.get(o), [px, pz, h] = pos(nM, sJ + 34 + i * (s14 - sJ - 50) / Math.max(1, blocks.length - 1)), c = o.slice(), w = near(oU, x, z), u = Math.max(14.6, Math.min(16.5, Math.abs(w[0]))); c[2] = r1(px - h[1] * u); c[3] = r1(pz + h[0] * u); let r = o[4] + Math.atan2(h[0], h[1]) - w[2]; while (r > Math.PI) r -= D2; while (r < -Math.PI) r += D2; c[4] = Math.round(r * 1000) / 1000; objs.push(c); continue; }
    const nat = NAT[o[1]], dn = nat && Math.abs(near(deck, x, z)[0]) < W + 4 ? 0 : dist(x, z); if (!nat && /^([sd]_|p_)/.test(o[1])) { const od = Math.min(Math.abs(near(oU, x, z)[0]), Math.abs(near(oR, x, z)[0])); if (dn < W - 1.2 || od < 24 && dn > 26) continue; objs.push(o); continue; }
    if (dn > W + (o[1] === 'cliff' ? 12 : 3)) { objs.push(o); continue; } if (o[1] === 'cliff') continue; if (!nat || fi * 7 >= free.length * 7 || !free.length) { if (!nat) objs.push(o); continue; } const c = o.slice(), q = free[(fi++ * 7) % free.length]; c[2] = r1(q[0]); c[3] = r1(q[1]); objs.push(c); }
  return [{ ...d, nodes, edges, objs }, { H, P: g.P }];
}

// Возвращает прежний поворот в городе, сохранённом со «вторым шагом». R — тот же участок из города в игре: [после первого шага, после второго].
// Всё, что игрок построил или поменял сам, остаётся: назад идёт только то, что изменил второй шаг.
export const isSouth = d => [[-1680.8, -1185.2], [-1664.7, -1198.5], [-1733.3, -1113.9]].every(([x, z]) => d.nodes?.some(n => Math.hypot(n[1] - x, n[2] - z) < 0.3));
export function bendBack(d, g, [[a, ga], [b, gb]]) {
  const same = (p, q, i = 1) => Math.hypot(p[i] - q[i], p[i + 1] - q[i + 1]) < 0.15, inA = new Map(a.nodes.map(n => [n[0], n])), inB = new Map(b.nodes.map(n => [n[0], n])), fresh = b.nodes.filter(n => !inA.has(n[0])), moved = b.nodes.filter(n => inA.has(n[0]) && !same(n, inA.get(n[0]))), find = n => d.nodes.find(q => same(q, n));
  const F = fresh.map(find), M = moved.map(find); if (F.some(n => !n) || M.some(n => !n)) return null; const drop = new Set(F.map(n => n[0])), mv = new Map(M.map((n, i) => [n[0], inA.get(moved[i][0])]));
  const nodes = d.nodes.filter(n => !drop.has(n[0])).map(n => (mv.has(n[0]) ? [n[0], mv.get(n[0])[1], mv.get(n[0])[2], n[3]] : n)), used = new Set(d.nodes.map(n => n[0])), map = new Map(); let nid = Math.max(...used) + 1;
  for (const n of a.nodes) { const q = nodes.find(m => same(m, n)); if (q) map.set(n[0], q[0]); else if (!inB.has(n[0])) { const i = used.has(n[0]) && !drop.has(n[0]) ? nid++ : n[0]; map.set(n[0], i); nodes.push([i, n[1], n[2], n[3]]); } }
  const edges = d.edges.filter(e => !drop.has(e[1]) && !drop.has(e[2])), eu = new Set(edges.map(e => e[0])), eb = new Set(b.edges.map(e => e[0] + ':' + e[1] + ':' + e[2])); let eid = Math.max(...d.edges.map(e => e[0])) + 1;
  for (const e of a.edges) if (!eb.has(e[0] + ':' + e[1] + ':' + e[2]) && map.has(e[1]) && map.has(e[2])) { const c = e.slice(); c[1] = map.get(e[1]); c[2] = map.get(e[2]); if (edges.some(q => q[1] === c[1] && q[2] === c[2] || q[1] === c[2] && q[2] === c[1])) continue; if (eu.has(c[0])) c[0] = eid++; eu.add(c[0]); edges.push(c); }
  const oa = new Map(a.objs.map(o => [o[0], o])), ob = new Map(b.objs.map(o => [o[0], o])), have = new Set(d.objs.map(o => o[0])); let oid = Math.max(...have) + 1;
  const objs = d.objs.map(o => { const p = ob.get(o[0]), q = oa.get(o[0]); if (!p || !q || p === q || o[1] !== p[1] || same(p, q, 2) || !same(o, p, 2)) return o; const c = o.slice(); c[2] = q[2]; c[3] = q[3]; c[4] = q[4]; return c; });
  for (const o of a.objs) if (!ob.has(o[0])) objs.push(have.has(o[0]) ? [oid++, ...o.slice(1)] : o);
  const H = g.H.slice(); for (let k = 0; k < H.length; k++) if (ga.H[k] !== gb.H[k]) H[k] += ga.H[k] - gb.H[k];
  return [{ ...d, nodes, edges, objs }, { H, P: g.P }];
}
