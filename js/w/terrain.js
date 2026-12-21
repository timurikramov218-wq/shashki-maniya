// Рельеф Сольмары: сетка высот 1281 × 1281 (6,4 м), подогнанная под дороги (насыпи и выемки с откосами),
// слои грунта в вершинах (трава, сухая земля, каменистый луг, скалы, пляжный песок, хвоя, выгоревшая трава),
// плитки 128 × 128 клеток: вдали упрощённые, вблизи подробные; дыры у порталов тоннелей.
import * as THREE from 'three';
import { HALF, N, CELL, NV, TILE, SEA_Y, natRaw, natPost, coastD, cliffAt, gorgeAt, fbm, ss, clamp, TOWNS, GORGE } from './map.js';

// поле на сетке вдвое реже (12,8 м) → значение в вершине (i, j) подробной сетки (среднее соседей для нечётных)
const NC = N / 2 + 1;
function coarse(fn) { const a = new Float32Array(NC * NC); for (let j = 0; j < NC; j++) { const z = -HALF + j * 2 * CELL; for (let i = 0; i < NC; i++) a[j * NC + i] = fn(-HALF + i * 2 * CELL, z); } return a; }
const cAt = (a, i, j) => { const i0 = i >> 1, j0 = j >> 1, oi = i & 1, oj = j & 1, k = j0 * NC + i0; return oi ? (oj ? (a[k] + a[k + 1] + a[k + NC] + a[k + NC + 1]) * 0.25 : (a[k] + a[k + 1]) * 0.5) : oj ? (a[k] + a[k + NC]) * 0.5 : a[k]; };

// ---------- высоты ----------
export function buildHeights(W) {
  const H = W.H = new Float32Array(NV * NV), raw = coarse(natRaw);   // крупные формы — на редкой сетке, берег/ущелье/площадки — в каждой вершине
  for (let j = 0; j < NV; j++) { const z = -HALF + j * CELL; for (let i = 0; i < NV; i++) H[j * NV + i] = natPost(-HALF + i * CELL, z, cAt(raw, i, j)); }
  // расстояние до края ближайшей дороги (для слоёв, растительности, построек)
  const D = W.dist = new Float32Array(NV * NV).fill(1e4);
  // по каждой дороге: ближайший образец (кроме мостов и тоннелей) → высота полотна и смещение от оси; затем откосы
  const best = new Float32Array(NV * NV).fill(1e18), lat = new Float32Array(NV * NV), ry = new Float32Array(NV * NV), touched = [];
  const order = [...W.roads].sort((a, b) => a.T.prio - b.T.prio);
  // порталы тоннелей: плоскость въезда (нормаль — в гору). За ней полотно рельеф не режет — гора над въездом цела
  const PORT = W.portals = [];
  for (const T of W.tunnels0 || []) for (const [k, dir] of [[T.i, 1], [T.j, -1]]) { const R = T.R, hw = R.hw + 1.2;
    const k2 = clamp(k + 2 * dir, 0, R.n);
    PORT.push({ R, k, dir, x: R.x[k], z: R.z[k], y: R.y[k], gin: (R.y[k2] - R.y[k]) / (Math.abs(k2 - k) * R.step || 1), nx: R.tx[k] * dir, nz: R.tz[k] * dir, hw, top: 5.2 + hw * 0.42, PW: hw + 9.5 }); }
  for (const R of order) {
    touched.length = 0;
    const n = R.n, st = R.step, hw = R.hw + (R.type === 'street' ? 0.3 : 1.2), reach = hw + 34, rc = Math.ceil(reach / CELL);
    // со стороны подъёма — ровная полка: треугольник сетки (до 9 м поперёк) не должен приподниматься над асфальтом
    const FL = CELL * 1.42 - (hw - R.hw) + 0.1;
    const at = (a, k) => R.closed ? a[((k % n) + n) % n] : k < 0 || k > n ? 0 : a[k];
    const ports = PORT.filter(p => p.R === R), mk = Math.ceil((reach + 12) / st);
    for (let k = 0; k <= n; k++) {
      if (R.br[k] || R.tun[k]) continue;
      const px = R.x[k], pz = R.z[k], tx = R.tx[k], tz = R.tz[k], ci = Math.round((px + HALF) / CELL), cj = Math.round((pz + HALF) / CELL);
      // у концов и у мостов — скруглённый край (конус насыпи); у тоннелей — ровная плоскость портала
      const endA = (!R.closed && k === 0) || at(R.br, k - 1), endB = (!R.closed && k === n) || at(R.br, k + 1);
      const k0 = Math.max(0, k - 1), k1 = Math.min(n, k + 1), gr = (R.y[k1] - R.y[k0]) / (st * (k1 - k0));
      const pk = ports.filter(p => { const dk = Math.abs(k - p.k); return Math.min(dk, R.closed ? n - dk : dk) <= mk && (px - p.x) * p.nx + (pz - p.z) * p.nz < 0.3; });
      for (let j = Math.max(0, cj - rc); j <= Math.min(N, cj + rc); j++) for (let i = Math.max(0, ci - rc); i <= Math.min(N, ci + rc); i++) {
        const wx = -HALF + i * CELL, wz = -HALF + j * CELL, dx = wx - px, dz = wz - pz, d2 = dx * dx + dz * dz; if (d2 > reach * reach) continue;
        let behind = false; for (const p of pk) if ((wx - p.x) * p.nx + (wz - p.z) * p.nz > 0.3) { behind = true; break; }
        if (behind) continue;
        const v = j * NV + i; if (best[v] > 1e17) touched.push(v);
        if (d2 < best[v]) { best[v] = d2; const al = dx * tx + dz * tz, l = Math.abs(dx * tz - dz * tx); ry[v] = R.y[k] + clamp(al, -st, st) * gr; lat[v] = (endA && al < 0) || (endB && al > 0) ? Math.hypot(l, al) : l; }
      }
    }
    for (const v of touched) {
      const e = lat[v] - hw, y = ry[v] - 0.06;
      if (e <= 0) H[v] = y; else H[v] = clamp(H[v], y - e * 0.62, y + Math.max(0, e - FL) * 0.8);
      const de = lat[v] - R.hw; if (de < D[v]) D[v] = de;
      best[v] = 1e18;
    }
  }
  // мосты: расстояние до края тоже считаем (под мостом не сажаем деревья и не ставим дома)
  for (const R of W.roads) for (let k = 0; k <= R.n; k += 2) { if (!R.br[k]) continue; const ci = Math.round((R.x[k] + HALF) / CELL), cj = Math.round((R.z[k] + HALF) / CELL), rc = Math.ceil((R.hw + 8) / CELL);
    for (let j = Math.max(0, cj - rc); j <= Math.min(N, cj + rc); j++) for (let i = Math.max(0, ci - rc); i <= Math.min(N, ci + rc); i++) { const v = j * NV + i, d = Math.hypot(-HALF + i * CELL - R.x[k], -HALF + j * CELL - R.z[k]) - R.hw; if (d < D[v]) D[v] = d; } }
  // порталы: первый ряд вершин за плоскостью — под бетонной крышей портала, дальше над трубой — не ниже свода;
  // клетки, что пересекают плоскость портала в створе трубы, вырезаем — через них въезд
  const hole = W.hole = new Uint8Array(N * N);
  for (const p of PORT) {
    const ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL), rc = Math.ceil((p.PW + 30) / CELL);
    for (let j = Math.max(0, cj - rc); j <= Math.min(N, cj + rc); j++) for (let i = Math.max(0, ci - rc); i <= Math.min(N, ci + rc); i++) {
      const dx = -HALF + i * CELL - p.x, dz = -HALF + j * CELL - p.z, s = dx * p.nx + dz * p.nz, l = Math.abs(dx * p.nz - dz * p.nx), v = j * NV + i, yt = p.y + clamp(s, 0, 30) * p.gin + p.top + 1.6;
      if (s > 0.3 && s <= CELL * 1.45 && l < p.PW + 1) { H[v] = yt; D[v] = Math.min(D[v], 3); }
      else if (s > CELL * 1.45 && s < CELL * 4 && l < p.hw + 3) H[v] = Math.max(H[v], yt);
    }
    for (let j = Math.max(0, cj - rc); j < Math.min(N, cj + rc); j++) for (let i = Math.max(0, ci - rc); i < Math.min(N, ci + rc); i++) {
      let mn = 1e9, mx = -1e9;
      for (let c = 0; c < 4; c++) { const s = (-HALF + (i + (c & 1)) * CELL - p.x) * p.nx + (-HALF + (j + (c >> 1)) * CELL - p.z) * p.nz; mn = Math.min(mn, s); mx = Math.max(mx, s); }
      let lo = 1e9, hi = -1e9;
      for (let c = 0; c < 4; c++) { const l = (-HALF + (i + (c & 1)) * CELL - p.x) * p.nz - (-HALF + (j + (c >> 1)) * CELL - p.z) * p.nx; lo = Math.min(lo, l); hi = Math.max(hi, l); }
      if (mn < 0.3 && mx > 0.3 && lo < p.hw + 0.3 && hi > -p.hw - 0.3) hole[j * N + i] = 1;
    }
  }
}
// высота так, как нарисована (треугольники сетки)
export function gH(W, x, z) {
  const fx = clamp((x + HALF) / CELL, 0, N - 0.001), fz = clamp((z + HALF) / CELL, 0, N - 0.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = W.H, k = j * NV + i;
  const a = H[k], b = H[k + 1], c = H[k + NV], d = H[k + NV + 1];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export function distAt(W, x, z) { const i = clamp(Math.round((x + HALF) / CELL), 0, N), j = clamp(Math.round((z + HALF) / CELL), 0, N); return W.dist[j * NV + i]; }

// ---------- слои грунта ----------
// COL: r — скалы, g — каменистый луг, b — сухая земля; EXT: x — песок (пляж, русло), y — хвоя под соснами, z — выгоревшая трава
export const forestW = (x, z, h) => ss(0.5, 0.64, fbm(x * 0.0021 + 5, z * 0.0021 - 3, 3)) * ss(1300, 1900, z) * (1 - ss(330, 420, h));   // сосновые леса в предгорьях
export const villageW = (x, z) => { let w = 0; for (const t of TOWNS) w = Math.max(w, 1 - ss(t.r * 0.7, t.r * 1.15, Math.hypot(x - t.x, z - t.z))); return w; };
const GX0 = Math.min(...GORGE.map(p => p[0])) - 700, GX1 = Math.max(...GORGE.map(p => p[0])) + 700;
export function buildLayers(W) {
  const H = W.H, D = W.dist, COL = W.COL = new Uint8Array(NV * NV * 3), EXT = W.EXT = new Uint8Array(NV * NV * 3);
  // шумы — на редкой сетке
  const N1 = coarse((x, z) => fbm(x * 0.004 + 1.3, z * 0.004 - 2.1, 3)), N2 = coarse((x, z) => fbm(x * 0.013, z * 0.013 + 7, 2)), N3 = coarse((x, z) => fbm(x * 0.007 + 9, z * 0.007, 2));
  const NF = coarse((x, z) => fbm(x * 0.0021 + 5, z * 0.0021 - 3, 3)), ND = coarse((x, z) => fbm(x * 0.0016 + 4, z * 0.0016, 3)), VW = coarse(villageW);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL, k = j * NV + i, h = H[k], d = D[k];
    const n1 = cAt(N1, i, j), n2 = cAt(N2, i, j);
    const dc = coastD(x, z), cl = dc < 120 ? cliffAt(x) : 0;
    // скалы: высокие горы, стены ущелья, береговые обрывы
    const mtnRock = h > 260 ? ss(0.45, 0.7, n1 + (n2 - 0.5) * 0.4) * ss(260, 420, h) : 0;
    let gorgeRock = 0, bed = 0;
    if (x > GX0 && x < GX1) { const [gd, gbh] = gorgeAt(x, z); if (gd < 260) { if (h - gbh > 3) gorgeRock = ss(3, 10, h - gbh) * (1 - ss(150, 260, gd)) * 0.75; if (gd < 40 && h - gbh < 2.5) bed = (1 - ss(12, 34, gd)) * 0.8; } }
    const cliffRock = dc > -5 && dc < 60 && cl > 8 && h > SEA_Y + 2.5 ? (1 - ss(25, 60, dc)) * ss(8, 25, cl) * 0.9 : 0;
    const rock = Math.max(mtnRock, gorgeRock, cliffRock);
    // обочина (гравий) и сухая земля пятнами; к востоку суше
    const shoulder = 0, east = ss(600, 1800, -x);   // обочину рисует само полотно: по вершинам 6,4 м полоса выходит ромбами
    const dry = Math.max(shoulder, ss(0.55, 0.72, n1 + (n2 - 0.5) * 0.3) * (0.45 + 0.4 * east), cAt(VW, i, j) * 0.5 * ss(0.4, 0.6, n2));
    // каменистый луг: на склонах предгорий и в горах, пятнами на холмах
    let rocky = Math.min(1, ss(120, 260, h) * 0.75 * (0.5 + n2) + ss(0.62, 0.75, cAt(N3, i, j)) * 0.5);
    { const cx = (x + 1770) / 150, cz = (z + 2150) / 128, c2 = cx * cx + cz * cz; if (c2 < 2) rocky = Math.max(rocky, (1 - ss(0.5, 1.8, c2)) * (0.55 + 0.4 * n2)); }   // замковый холм — каменистый
    // пляж
    const beach = dc > -40 && dc < 90 ? (1 - ss(28 + 30 * n2, 70 + 20 * n2, dc)) * (1 - ss(2.2, 5.5, h - SEA_Y)) * (1 - ss(10, 30, cl) * ss(4, 8, h - SEA_Y)) : 0;
    const fw = ss(0.5, 0.64, cAt(NF, i, j)) * ss(1300, 1900, z) * (1 - ss(330, 420, h));
    COL[k * 3] = 255 * rock; COL[k * 3 + 1] = 255 * rocky * (1 - rock); COL[k * 3 + 2] = 255 * dry * (1 - rock);
    EXT[k * 3] = 255 * Math.max(beach, bed); EXT[k * 3 + 1] = 255 * fw * (1 - shoulder) * 0.9; EXT[k * 3 + 2] = 255 * (0.03 + 0.62 * ss(0.5, 0.8, cAt(ND, i, j))) * (1 - ss(200, 320, h));
  }
}

// ---------- плитки ----------
// уровни подробности: шаг сетки 1, 2, 4, 8 клеток (6,4 … 51 м). На грубых уровнях у дорог берём наименьшую высоту
// по соседству — иначе склон между редкими вершинами закрывает полотно вдали.
export function tileGeo(W, ti, tj, step) {
  const T = TILE, n = T / step + 1, H = W.H, D = W.dist, C = W.COL, E = W.EXT, hole = W.hole, skirt = step > 1, sk = 3 + 3 * step;
  const cnt = n * n + (skirt ? 4 * n : 0), pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2), col = new Float32Array(cnt * 3), ext = new Float32Array(cnt * 3), idx = [];
  const hAt = (i, j) => { const k = j * NV + i; let h = H[k]; if (step > 1 && D[k] < step * CELL + 3) { for (let b = Math.max(0, j - step); b <= Math.min(N, j + step); b++) for (let a = Math.max(0, i - step); a <= Math.min(N, i + step); a++) { const q = b * NV + a; if (D[q] < 1 && H[q] < h) h = H[q]; } } return h; };
  const put = (v, i, j, dy) => { const x = -HALF + i * CELL, z = -HALF + j * CELL, k = j * NV + i;
    const hl = H[j * NV + Math.max(0, i - step)], hr = H[j * NV + Math.min(N, i + step)], hd = H[Math.max(0, j - step) * NV + i], hu = H[Math.min(N, j + step) * NV + i];
    const nx = hl - hr, nz = hd - hu, ny = 2 * CELL * step, nl = Math.hypot(nx, ny, nz);
    pos[v * 3] = x; pos[v * 3 + 1] = hAt(i, j) + dy; pos[v * 3 + 2] = z; nor[v * 3] = nx / nl; nor[v * 3 + 1] = ny / nl; nor[v * 3 + 2] = nz / nl; uv[v * 2] = x / 9; uv[v * 2 + 1] = z / 9;
    for (let c = 0; c < 3; c++) { col[v * 3 + c] = C[k * 3 + c] / 255; ext[v * 3 + c] = E[k * 3 + c] / 255; } };
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) put(a * n + b, ti * T + b * step, tj * T + a * step, 0);
  const holeAt = (ci, cj) => { for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) if (hole[(cj + b) * N + ci + a]) return true; return false; };
  for (let a = 0; a < n - 1; a++) for (let b = 0; b < n - 1; b++) {
    const ci = ti * T + b * step, cj = tj * T + a * step;
    if (step <= 2 && holeAt(ci, cj)) continue;
    const p = a * n + b; idx.push(p, p + n, p + 1, p + 1, p + n, p + n + 1); }
  if (skirt) { // «юбка»: край плитки опущен вниз — закрывает щели между плитками разной подробности
    const edges = [[0, 1], [n - 1, 1], [0, 0], [n - 1, 0]]; let v = n * n;
    for (const [fix, alongB] of edges) { const v0 = v; for (let q = 0; q < n; q++) { const a = alongB ? fix : q, b = alongB ? q : fix; put(v++, ti * T + b * step, tj * T + a * step, -sk); }
      for (let q = 0; q < n - 1; q++) { const a1 = alongB ? fix * n + q : q * n + fix, a2 = alongB ? fix * n + q + 1 : (q + 1) * n + fix; idx.push(a1, v0 + q, a2, a2, v0 + q, v0 + q + 1, a1, a2, v0 + q, a2, v0 + q + 1, v0 + q); } } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aExt', new THREE.BufferAttribute(ext, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
const tileMesh = (W, t, step) => { const m = new THREE.Mesh(tileGeo(W, t.ti, t.tj, step), W.tmat); m.receiveShadow = true; return m; };
export function buildTiles(W, mat) {
  W.tmat = mat; W.tiles = [];
  for (let tj = 0; tj < N / TILE; tj++) for (let ti = 0; ti < N / TILE; ti++) {
    const t = { ti, tj, x0: -HALF + ti * TILE * CELL, z0: -HALF + tj * TILE * CELL, S: TILE * CELL, lv: {}, cur: 8 };
    t.mesh = t.lv[8] = tileMesh(W, t, 8); W.group.add(t.mesh); W.tiles.push(t);
  }
}
// подробность по расстоянию до плитки (м): ближе 450 — шаг 1, 1400 — 2, 3000 — 4, дальше — 8; огрубляем с запасом 15 %
const LOD = [[450, 1], [1400, 2], [3000, 4], [1e9, 8]];
const lodFor = (d, k) => { for (const [D, s] of LOD) if (d < D * k) return s; return 8; };
// max — сколько новых сеток можно построить за раз; возвращает, сколько ещё осталось
export function refreshTiles(W, x, z, max = 3) {
  if (!W.tiles) return 0; let built = 0, left = 0;
  const want = [];
  for (const t of W.tiles) { const dx = Math.max(t.x0 - x, 0, x - t.x0 - t.S), dz = Math.max(t.z0 - z, 0, z - t.z0 - t.S), d = Math.hypot(dx, dz); t.d = d;
    let s = lodFor(d, 1); if (s > t.cur) s = Math.max(t.cur, lodFor(d, 1.15)); if (s !== t.cur) want.push([t, s]); }
  want.sort((a, b) => a[0].d - b[0].d);
  for (const [t, s] of want) {
    if (!t.lv[s]) { if (built >= max) { left++; continue; } t.lv[s] = tileMesh(W, t, s); built++; }
    W.group.remove(t.mesh); t.mesh = t.lv[s]; W.group.add(t.mesh); t.cur = s;
    if (s !== 1 && t.lv[1]) { t.lv[1].geometry.dispose(); delete t.lv[1]; }   // подробную сетку не держим в памяти
  }
  return left;
}
