// Сеть дорог Сольмары (только числа, без графики — можно проверять в node): кривые по контрольным точкам,
// свой продольный профиль у каждой дороги (сглаженный рельеф с ограничением уклона), примыкания (Т-перекрёстки),
// пересечения (над автострадой — путепровод), мосты и тоннели, сетка для быстрых запросов.
import * as THREE from 'three';
import { HALF, SEA_Y, RT, roadDefs, CIRCUIT, nat, ss, clamp } from './map.js';

export const STEP = 3, GC = 24;
export const gkey = (x, z) => Math.floor((z + HALF) / GC) * 1000 + Math.floor((x + HALF) / GC);

// ---------- сеть ----------
export function buildNet(W) {
  const defs = roadDefs(); defs.push({ id: 'ring', name: 'Автодром Сольмара', type: 'track', closed: true, pts: CIRCUIT });
  const roads = W.roads = [], v3 = new THREE.Vector3();
  for (const def of defs) {
    const curve = new THREE.CatmullRomCurve3(def.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), !!def.closed, 'centripetal');
    const len = curve.getLength(), n = Math.max(4, Math.round(len / STEP)), T = RT[def.type];
    const R = { id: def.id, name: def.name, type: def.type, T, closed: !!def.closed, city: !!def.city, n, len, step: len / n, hw: def.hw || T.hw, tunOK: def.tunnels ?? T.tun, zones: def.tz, close: def.close,
      x: new Float32Array(n + 1), z: new Float32Array(n + 1), tx: new Float32Array(n + 1), tz: new Float32Array(n + 1), g: new Float32Array(n + 1), y: new Float32Array(n + 1), k: new Float32Array(n + 1),
      br: new Uint8Array(n + 1), tun: new Uint8Array(n + 1), ov: new Uint8Array(n + 1), ends: [null, null], cons: [] };
    const P = curve.getSpacedPoints(n);
    for (let i = 0; i <= n; i++) { R.x[i] = P[i].x; R.z[i] = P[i].z; }
    roads.push(R);
  }
  const tangents = R => { const n = R.n; for (let i = 0; i <= n; i++) { const a = R.closed ? (i - 1 + n) % n : Math.max(0, i - 1), b = R.closed ? (i + 1) % n : Math.min(n, i + 1); let dx = R.x[b] - R.x[a], dz = R.z[b] - R.z[a]; const l = Math.hypot(dx, dz) || 1; R.tx[i] = dx / l; R.tz[i] = dz / l; } };
  // ---- примыкания: конец дороги у другой дороги — прилипает к её оси ----
  const near = (x, z, skip, maxD) => { let best = null, bd = maxD * maxD; for (const Q of roads) { if (Q === skip) continue; for (let i = 0; i <= Q.n; i++) { const d = (Q.x[i] - x) ** 2 + (Q.z[i] - z) ** 2; if (d < bd) { bd = d; best = [Q, i]; } } } return best; };
  for (const R of roads) { if (R.closed) continue;
    for (const end of [0, 1]) { const i = end ? R.n : 0, hit = near(R.x[i], R.z[i], R, 40); if (!hit) continue; const [Q, k] = hit;
      // сдвигаем последние ~30 м к точке примыкания плавно
      const dx = Q.x[k] - R.x[i], dz = Q.z[k] - R.z[i], m = Math.min(R.n, Math.round(30 / R.step));
      for (let j = 0; j <= m; j++) { const ii = end ? R.n - j : j, w = 1 - j / m; R.x[ii] += dx * w; R.z[ii] += dz * w; }
      R.ends[end] = { Q, k }; } }
  for (const R of roads) tangents(R);
  // кривизна: поворот за ±30 м
  for (const R of roads) { const n = R.n, m = Math.round(30 / R.step); for (let i = 0; i <= n; i++) { const a = R.closed ? (i - m + n) % n : Math.max(0, i - m), b = R.closed ? (i + m) % n : Math.min(n, i + m); R.k[i] = R.tx[a] * R.tz[b] - R.tz[a] * R.tx[b]; } }
  // ---- пересечения (не примыкания) ----
  const SG = new Map(), SC = 48;
  roads.forEach((R, ri) => { for (let i = 0; i < R.n; i += 2) { const j = Math.min(R.n, i + 2), x0 = Math.min(R.x[i], R.x[j]), x1 = Math.max(R.x[i], R.x[j]), z0 = Math.min(R.z[i], R.z[j]), z1 = Math.max(R.z[i], R.z[j]);
    for (let gx = Math.floor(x0 / SC); gx <= Math.floor(x1 / SC); gx++) for (let gz = Math.floor(z0 / SC); gz <= Math.floor(z1 / SC); gz++) { const key = gz * 4096 + gx; let L = SG.get(key); if (!L) SG.set(key, L = []); L.push([ri, i, j]); } } });
  const X = [], seen = new Set();
  for (const L of SG.values()) for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const [ra, ia, ja] = L[a], [rb, ib, jb] = L[b]; if (ra === rb) continue;
    const A = roads[ra], B = roads[rb];
    const p = [A.x[ia], A.z[ia]], r = [A.x[ja] - p[0], A.z[ja] - p[1]], q = [B.x[ib], B.z[ib]], s = [B.x[jb] - q[0], B.z[jb] - q[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-6) continue;
    const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / den, u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    const ka = Math.round(ia + t * (ja - ia)), kb = Math.round(ib + u * (jb - ib));
    // у конца дороги — это примыкание, не пересечение
    const atEnd = (R, k) => !R.closed && Math.min(k, R.n - k) * R.step < 45;
    if (atEnd(A, ka) || atEnd(B, kb)) continue;
    const key = ra < rb ? ra + ':' + rb + ':' + Math.round(ka / 20) : rb + ':' + ra + ':' + Math.round(kb / 20); if (seen.has(key)) continue; seen.add(key);
    X.push({ A, ka, B, kb, x: p[0] + r[0] * t, z: p[1] + r[1] * t });
  }
  W.crossings = X;
  // ---- профили: сначала главные дороги ----
  const order = [...roads].sort((a, b) => b.T.prio - a.T.prio);
  for (const R of order) profile(R);
  function smooth(R, a, half) {
    const n = R.n, out = new Float32Array(n + 1);
    if (R.closed) { const N = n; for (let i = 0; i <= n; i++) { let s = 0; for (let j = -half; j <= half; j++) s += a[((i + j) % N + N) % N]; out[i] = s / (2 * half + 1); } }
    else { const pre = new Float64Array(n + 2); for (let i = 0; i <= n; i++) pre[i + 1] = pre[i] + a[i]; for (let i = 0; i <= n; i++) { const lo = Math.max(0, i - half), hi = Math.min(n, i + half); out[i] = (pre[hi + 1] - pre[lo]) / (hi - lo + 1); } }
    return out;
  }
  function gradeLimit(R, y, g) { const n = R.n, d = g * R.step; for (let pass = 0; pass < 2; pass++) { for (let i = 1; i <= n; i++) y[i] = clamp(y[i], y[i - 1] - d, y[i - 1] + d); for (let i = n - 1; i >= 0; i--) y[i] = clamp(y[i], y[i + 1] - d, y[i + 1] + d); } }
  // мягкое поднятие/опускание профиля к цели в точке k
  function bump(R, k, target, g) { const dy = target - R.y[k]; if (Math.abs(dy) < 0.01) return; const L = Math.max(45, Math.abs(dy) / (g * 0.8)), m = Math.ceil(L / R.step);
    for (let j = -m; j <= m; j++) { let i = k + j; if (R.closed) i = (i % R.n + R.n) % R.n; else if (i < 0 || i > R.n) continue; const w = 1 - ss(0, L, Math.abs(j) * R.step); R.y[i] += dy * w; } if (R.closed) R.y[R.n] = R.y[0]; }
  // морфология по профилю: «закрытие» засыпает узкие лощины (ущелье — под мост), «открытие» срезает узкие гребни
  function morph(R, a, half, mx) {
    const n = R.n, out = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) { let v = mx ? -1e9 : 1e9; for (let j = -half; j <= half; j++) { let k = i + j; if (R.closed) k = ((k % n) + n) % n; else if (k < 0 || k > n) continue; v = mx ? Math.max(v, a[k]) : Math.min(v, a[k]); } out[i] = v; }
    return out;
  }
  function profile(R) {
    const n = R.n; let b = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) { R.g[i] = nat(R.x[i], R.z[i]); b[i] = Math.max(R.g[i], SEA_Y + 2.6); }
    const half = Math.max(1, Math.round(R.T.win / 2 / R.step)), mh = Math.max(1, Math.round(Math.max(R.T.win * 0.4, R.close || 0) / R.step));
    b = morph(R, morph(R, b, mh, true), mh, false);           // закрытие: узкие лощины и ущелья — под мост
    // зоны тоннелей: профиль идёт прямо сквозь холм
    const inT = new Uint8Array(n + 1);
    for (const [tx, tz, tr] of R.zones || []) for (let i = 0; i <= n; i++) if ((R.x[i] - tx) ** 2 + (R.z[i] - tz) ** 2 < tr * tr) inT[i] = 1;
    { let i = 0; while (i <= n) { if (!inT[i]) { i++; continue; } let j = i; while (j + 1 <= n && inT[j + 1]) j++; const a = b[Math.max(0, i - 1)], c = b[Math.min(n, j + 1)]; for (let k = i; k <= j; k++) b[k] = a + (c - a) * (k - i + 1) / (j - i + 2); i = j + 1; } }
    let y = smooth(R, smooth(R, b, half), half);
    // не ниже уровня моря и не глубже 9 м в выемке (кроме зон тоннелей)
    for (let i = 0; i <= n; i++) { y[i] = Math.max(y[i], SEA_Y + 2.4); if (!inT[i]) y[i] = Math.max(y[i], R.g[i] - 9); }
    R.y = y; gradeLimit(R, R.y, R.T.grade);
    // примыкания к уже посчитанным дорогам; пересечения: над автострадой — путепровод, иначе — в одном уровне
    for (const end of [0, 1]) { const E = R.ends[end]; if (E && E.Q.done) bump(R, end ? n : 0, E.Q.y[E.k], R.T.grade); }
    for (const c of W.crossings) { const me = c.A === R ? 'A' : c.B === R ? 'B' : null; if (!me) continue; const O = me === 'A' ? c.B : c.A, k = me === 'A' ? c.ka : c.kb, ko = me === 'A' ? c.kb : c.ka; if (!O.done) continue;
      R.anchors = R.anchors || new Map();
      if (O.type === 'mw') { bump(R, k, O.y[ko] + 7.8, 0.06); const m = Math.ceil((O.hw + 10) / R.step); for (let j = -m; j <= m; j++) { const i = k + j; if (i >= 0 && i <= n) { R.ov[i] = 1; R.anchors.set(i, O.y[ko] + 7.8 + (R.y[i] - R.y[k])); } } }
      else { bump(R, k, O.y[ko], R.T.grade); R.anchors.set(k, O.y[ko]); } }
    if (R.closed) R.y[n] = R.y[0];
    R.done = true;
  }
  // второй проход примыканий (дорога, к которой примыкают, могла посчитаться позже) и итоговое ограничение уклона
  // с опорными точками (примыкания, пересечения) — подъёмы к путепроводам и съезды не круче нормы
  for (const R of order) { const A = R.anchors = R.anchors || new Map();
    for (const end of [0, 1]) { const E = R.ends[end]; if (E) { bump(R, end ? R.n : 0, E.Q.y[E.k], R.T.grade); A.set(end ? R.n : 0, E.Q.y[E.k]); } } }
  for (const R of order) { if (!R.anchors.size) continue; const n = R.n, d = R.T.grade * R.step, y = R.y;
    for (let pass = 0; pass < 3; pass++) { for (const [k, v] of R.anchors) y[k] = v;
      for (let i = 1; i <= n; i++) if (!R.anchors.has(i)) y[i] = clamp(y[i], y[i - 1] - d, y[i - 1] + d);
      for (let i = n - 1; i >= 0; i--) if (!R.anchors.has(i)) y[i] = clamp(y[i], y[i + 1] - d, y[i + 1] + d); }
    for (const [k, v] of R.anchors) y[k] = v; if (R.closed) y[n] = y[0]; }
  // ---- мосты и тоннели ----
  for (const R of roads) {
    const n = R.n, runs = (flag, test) => { let i = 0; while (i <= n) { if (!test(i)) { i++; continue; } let j = i; while (j + 1 <= n && test(j + 1)) j++; flag(i, j); i = j + 1; } };
    runs((i, j) => { if ((j - i) * R.step >= 14 || R.ov[i]) for (let k = i; k <= j; k++) R.br[k] = 1; }, i => R.ov[i] || R.y[i] - R.g[i] > R.T.fill || (R.g[i] < SEA_Y + 0.4 && R.y[i] - R.g[i] > 1.5));
    // мост целиком: короткие куски насыпи между пролётами — тоже мост
    runs((i, j) => { if ((j - i) * R.step < 36 && i > 0 && j < n && R.br[i - 1] && R.br[j + 1]) for (let k = i; k <= j; k++) R.br[k] = 1; }, i => !R.br[i]);
    if (R.tunOK) runs((i, j) => { if ((j - i) * R.step >= 70) for (let k = i; k <= j; k++) { R.tun[k] = 1; R.br[k] = 0; } }, i => R.y[i] - R.g[i] < -13);
  }
  // разрывы отбойников у примыканий (там съезды-дуги) и у перекрёстков в одном уровне
  for (const R of roads) R.gap = new Uint8Array(R.n + 1);
  const gapAt = (R, k, L) => { const m = Math.ceil(L / R.step); for (let j = -m; j <= m; j++) { let i = k + j; if (R.closed) i = ((i % R.n) + R.n) % R.n; else if (i < 0 || i > R.n) continue; R.gap[i] = 1; } };
  for (const R of roads) for (const end of [0, 1]) { const E = R.ends[end]; if (!E) continue; const Rr = (E.Q.hw + R.hw) * 0.9 + 36; gapAt(E.Q, E.k, Rr + 6); gapAt(R, end ? R.n : 0, Rr + 10); }
  for (const c of X) { if (c.A.ov[c.ka] || c.B.ov[c.kb]) continue; gapAt(c.A, c.ka, c.B.hw + 14); gapAt(c.B, c.kb, c.A.hw + 14); }
  // списки пролётов мостов и тоннелей
  W.tunnels0 = []; W.bridges0 = [];
  for (const R of roads) for (const [arr, out] of [[R.tun, W.tunnels0], [R.br, W.bridges0]]) { let i = 0; while (i <= R.n) { if (!arr[i]) { i++; continue; } let j = i; while (j + 1 <= R.n && arr[j + 1]) j++; out.push({ R, i, j }); i = j + 1; } }
  // ---- образцы и сетка ----
  const rs = W.rs = [], grid = W.rg = new Map();
  roads.forEach((R, ri) => { R.i0 = rs.length;
    for (let i = 0; i <= R.n; i++) { const p = { x: R.x[i], z: R.z[i], y: R.y[i], tx: R.tx[i], tz: R.tz[i], k: R.k[i], ri, i, w: R.hw, br: R.br[i], tun: R.tun[i], g: R.g[i] }; const id = rs.length; rs.push(p);
      const gr = R.hw + 6; for (let gx = Math.floor((p.x - gr + HALF) / GC); gx <= Math.floor((p.x + gr + HALF) / GC); gx++) for (let gz = Math.floor((p.z - gr + HALF) / GC); gz <= Math.floor((p.z + gr + HALF) / GC); gz++) { const key = gz * 1000 + gx; let L = grid.get(key); if (!L) grid.set(key, L = []); L.push(id); } } });
  W.roadById = Object.fromEntries(roads.map(R => [R.id, R]));
}

// ---------- запросы ----------
// дорога под точкой: ближайшая по высоте к yRef (мосты, тоннели, путепроводы); null — не на дороге
export function roadAt(W, x, z, yRef, out) {
  const L = W.rg.get(gkey(x, z)); if (!L) return null;
  let best = null, bdy = 1e9;
  for (const id of L) { const p = W.rs[id], dx = x - p.x, dz = z - p.z, al = dx * p.tx + dz * p.tz; if (al < -2.2 || al > 2.2) continue;
    const lat = dx * p.tz - dz * p.tx; if (Math.abs(lat) > p.w + 0.35) continue;
    const R = W.roads[p.ri], q = W.rs[R.i0 + Math.min(R.n, p.i + 1)], y = p.y + (q.y - p.y) * clamp(al / R.step, 0, 1);
    const dy = yRef === undefined ? -y : Math.abs(y - yRef); if (dy < bdy) { bdy = dy; best = p; if (out) { out.y = y; out.lat = lat; out.p = p; } } }
  return best;
}
// расстояние до края ближайшей дороги (без тоннелей) — для расстановки деревьев и домов
export function nearRoad(W, x, z) {
  const L = W.rg.get(gkey(x, z)); let best = 1e9; if (!L) return best;
  for (const id of L) { const p = W.rs[id]; if (p.tun) continue; const dx = x - p.x, dz = z - p.z, al = dx * p.tx + dz * p.tz; const d = (Math.abs(al) < 2 ? Math.abs(dx * p.tz - dz * p.tx) : Math.hypot(dx, dz)) - p.w; if (d < best) best = d; }
  return best;
}

