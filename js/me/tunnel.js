// Конструктор карты — туннели. Участок дороги с флагом «туннель» идёт под землёй: сквозь гору — прямо от входа до
// выхода, на ровном месте и под водой — ныряет вниз пандусами. Где над дорогой хватает земли — свод со светом, перед ним —
// выемка с подпорными стенами и портал. Рельеф — сетка с шагом 4 м, поэтому клетки над выемкой вырезаются, а края
// выемки закрываются точными полосами той же земли.
import * as THREE from 'three';
import { GX, GZ, RES, NV, clamp, lerp } from './common.js';

// сечение: полуширина, высота стен, подъём свода, полная высота
export const TUN = R => { const hi = R.hwO, cr = Math.min(2.2, hi * 0.22), wall = 4.6; return { hi, wall, cr, H: wall + cr }; };
const GRADE = 0.12;

// высоты дороги на участках туннеля; y — уже посчитанный профиль по рельефу, meta — самая низкая земля поперёк дороги
export function dive(P, y, gm, tn, U, ya0, yb0) {
  const n = P.length;
  for (let a = 0; a < n; a++) {
    if (!tn[a]) continue; let b = a; while (b + 1 < n && tn[b + 1]) b++;
    const sa = P[a].s, L = P[b].s - sa; if (L < 12) { a = b; continue; }
    const ya = a === 0 && ya0 !== null ? ya0 : y[a], yb = b === n - 1 && yb0 !== null ? yb0 : y[b], gr = Math.max(GRADE, Math.abs(ya - yb) / L + 0.02), ln = i => lerp(ya, yb, (P[i].s - sa) / L);
    let hill = false, r0 = -1; for (let i = a; i <= b; i++) { if (gm[i] > 0.4 && gm[i] - ln(i) > U.H + 0.6) { if (r0 < 0) r0 = i; if (P[i].s - P[r0].s > 16) hill = true; } else r0 = -1; }   // гора на пути: дорога идёт прямо сквозь неё
    const base = []; for (let i = a; i <= b; i++) base.push(hill && gm[i] > 0.4 ? ln(i) : Math.min(ln(i), gm[i] - U.H - 1.3));
    for (let i = 1; i < base.length; i++) base[i] = Math.min(base[i], base[i - 1] + gr * (P[a + i].s - P[a + i - 1].s));
    for (let i = base.length - 2; i >= 0; i--) base[i] = Math.min(base[i], base[i + 1] + gr * (P[a + i + 1].s - P[a + i].s));
    for (let i = a; i <= b; i++) y[i] = Math.max(base[i - a], ya - gr * (P[i].s - sa), yb - gr * (P[b].s - P[i].s));
    a = b;
  }
}
// где свод (2), где выемка со стенами (1), где обычная дорога (0)
export function classify(P, gm, gx, tn, U) {
  const n = P.length, tu = new Uint8Array(n), runs = f => { const o = []; for (let i = 0; i < n; i++) if (f(i)) { const l = o[o.length - 1]; if (l && l[1] === i - 1) l[1] = i; else o.push([i, i]); } return o; };
  for (let i = 0; i < n; i++) if (tn[i]) tu[i] = gm[i] - P[i].y > U.H + 0.4 ? 2 : gx[i] - P[i].y > 1 ? 1 : 0;
  for (const [a, b] of runs(i => tu[i] === 2)) if (P[b].s - P[a].s < 9) for (let i = a; i <= b; i++) tu[i] = 1;
  const cov = runs(i => tu[i] === 2);
  for (const [a, b] of cov) { for (let i = a - 1; i >= 0 && P[a].s - P[i].s < 9; i--) tu[i] = Math.max(tu[i], 1); for (let i = b + 1; i < n && P[i].s - P[b].s < 9; i++) tu[i] = Math.max(tu[i], 1); }   // перед порталом — всегда кусок со стенами
  for (const [a, b] of runs(i => !tu[i])) if (a > 0 && b < n - 1 && P[b].s - P[a].s < 14) for (let i = a; i <= b; i++) tu[i] = 1;
  if (!cov.length) for (const [a, b] of runs(i => tu[i] === 1)) if (P[b].s - P[a].s < 8) for (let i = a; i <= b; i++) tu[i] = 0;
  return tu;
}

// сетка из рядов точек (у всех рядов поровну точек)
class Sheet {
  constructor() { this.P = []; this.U = []; this.I = []; }
  rows(R, us = 3) {
    let b = this.P.length / 3; const m = R[0].length; let s = 0;
    // без сглаживания углов: каждая полоска поперёк — свои вершины
    for (let j = 0; j + 1 < m; j++) { b = this.P.length / 3; s = 0; let v = 0; for (let q = 0; q < j; q++) v += dist(R[0][q], R[0][q + 1]); const dv = dist(R[0][j], R[0][j + 1]);
      R.forEach((r, k) => { if (k) s += dist(R[k - 1][j], r[j]); this.P.push(...r[j], ...r[j + 1]); this.U.push(s / us, v / us, s / us, (v + dv) / us); if (k) { const q = b + k * 2; this.I.push(q - 2, q - 1, q, q, q - 1, q + 1); } }); }
  }
  geo() { if (!this.I.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class Tunnels {
  constructor(ed, conc) {
    this.ed = ed; this.group = new THREE.Group(); this.meshes = [];
    const c = conc.clone(); c.side = THREE.DoubleSide; c.normalScale = new THREE.Vector2(0.45, 0.45); c.emissive = new THREE.Color(0xd8d0c0); c.emissiveIntensity = 0.05;
    const t = conc.clone(); t.side = THREE.DoubleSide; t.normalScale = new THREE.Vector2(0.45, 0.45); t.color.setHex(0xd6d3cb); t.emissive = new THREE.Color(0xffe2b8); t.emissiveIntensity = 0.16;   // внутри светло и днём, и ночью
    this.M = { conc: c, tube: t, band: new THREE.MeshStandardMaterial({ color: 0xf4c21a, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xf4c21a, emissiveIntensity: 0.12 }), light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffeccb, emissiveIntensity: 3.2, side: THREE.DoubleSide }) };
    this.path = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x6fd4ff, transparent: true, opacity: 0.9, depthTest: false, fog: false })); this.path.renderOrder = 19; this.path.frustumCulled = false; this.path.visible = false; this.group.add(this.path);
  }
  // собрать всё заново (после того как рельеф под дорогами уже пересчитан)
  build(chains, RT) {
    for (const m of this.meshes) { this.group.remove(m); m.geometry.dispose(); } this.meshes = []; this.pits = [];   // pits — выемки у въездов: [x0, z0, x1, z1, полуширина] — над ними пусто, трава там не растёт
    const S = { conc: new Sheet(), tube: new Sheet(), band: new Sheet(), light: new Sheet() }, holes = new Set(), gnd = [], dash = [];
    for (const c of chains) { const p = c.p, n = p.length; if (!p.some(q => q.tu)) continue;
      for (let a = 0; a < n; a++) { if (!p[a].tu) continue; let b = a; while (b + 1 < n && p[b + 1].tu) b++; this.run(S, p, a, b, TUN(RT[c.t]), holes, gnd, dash); a = b; } }
    this.ed.ter.setHoles(holes);
    for (const k of Object.keys(S)) { const g = S[k].geo(); if (!g) continue; const m = new THREE.Mesh(g, this.M[k]); m.castShadow = k === 'tube' || k === 'conc'; m.receiveShadow = true; this.group.add(m); this.meshes.push(m); }
    if (gnd.length) { const m = new THREE.Mesh(this.ground(gnd), this.ed.ter.mat); m.receiveShadow = true; this.group.add(m); this.meshes.push(m); }
    this.path.geometry.dispose(); this.path.geometry = new THREE.BufferGeometry(); this.path.geometry.setAttribute('position', new THREE.Float32BufferAttribute(dash, 3)); this.path.visible = dash.length > 0;
  }
  run(S, p, a, b, U, holes, gnd, dash) {
    const T = this.ed.ter, { hi, wall, cr } = U, h = (x, z) => T.h(x, z), at = (q, u) => [q.x - q.dz * u, q.z + q.dx * u], pt = (q, u, y) => [q.x - q.dz * u, y, q.z + q.dx * u];
    const arch = u => wall + cr * Math.sqrt(Math.max(0, 1 - (u / hi) ** 2)), sec = []; sec.push([-hi, -0.6], [-hi, wall]); for (let i = 1; i < 12; i++) { const u = -Math.cos(i / 12 * Math.PI) * hi; sec.push([u, arch(u)]); } sec.push([hi, wall], [hi, -0.6]);
    // куски: выемки (включая точку портала) и своды
    for (let i = a; i <= b; i++) {
      const cov = p[i].tu === 2; let j = i; while (j + 1 <= b && (p[j + 1].tu === 2) === cov) j++;
      if (cov) {
        const R = []; for (let k = i; k <= j; k++) R.push(sec.map(([u, y]) => pt(p[k], u, p[k].y + y))); if (R.length > 1) S.tube.rows(R);
        for (const sd of [-1, 1]) { const B = []; for (let k = i; k <= j; k++) B.push([pt(p[k], sd * (hi - 0.02), p[k].y + 1.0), pt(p[k], sd * (hi - 0.02), p[k].y + 1.22)]); if (B.length > 1) S.band.rows(B); }
        for (let s = p[i].s + 3; s < p[j].s - 3; s += 8) { let k = i; while (k < j - 1 && p[k + 1].s < s) k++; const A = p[k], d = s - A.s; for (const u of [-hi * 0.42, hi * 0.42]) { const y = A.y + (A.dy || 0) * d + arch(u) - 0.12, q = (l, w) => [A.x + A.dx * (d + l) - A.dz * (u + w), y + (A.dy || 0) * l, A.z + A.dz * (d + l) + A.dx * (u + w)]; S.light.rows([[q(-1.3, -0.16), q(-1.3, 0.16)], [q(1.3, -0.16), q(1.3, 0.16)]]); } }
        if (i > a) this.portal(S, p[i], -1, U, arch); if (j < b) this.portal(S, p[j], 1, U, arch);
        // крыша у портала: полная ширина на 7.5 м внутрь
        for (const [k0, dir] of [[i > a ? i : -1, 1], [j < b ? j : -1, -1]]) { if (k0 < 0) continue; const W = []; for (let k = k0; k >= i && k <= j && Math.abs(p[k].s - p[k0].s) < 11; k += dir) W.push(p[k]); if (W.length > 1) gnd.push(this.lay(dir > 0 ? W : W.reverse(), -(hi + 7), hi + 7, true, true)); }
        for (let k = i; k < j; k += 2) { const A = p[k], B = p[k + 1]; dash.push(A.x, Math.max(T.surf(A.x, A.z), A.y) + 1.2, A.z, B.x, Math.max(T.surf(B.x, B.z), B.y) + 1.2, B.z); }
      } else {
        const k0 = i > a ? i - 1 : i, k1 = j < b ? j + 1 : j, s0 = p[a].s, s1 = p[b].s;
        for (const sd of [-1, 1]) { const R = []; for (let k = k0; k <= k1; k++) { const q = p[k], [ox, oz] = at(q, sd * (hi + 0.35)), g = h(ox, oz), end = Math.min(a === 0 ? 99 : q.s - s0, b === p.length - 1 ? 99 : s1 - q.s), par = lerp(0.25, 0.8, clamp(end / 8, 0, 1)), top = Math.max(g + par, q.y + 0.35 + par * 0.6, g < 0.4 ? 1 : -99), lo = Math.min(g, q.y) - 1.2;
            R.push([pt(q, sd * hi, q.y - 0.6), pt(q, sd * hi, top), pt(q, sd * (hi + 0.38), top), pt(q, sd * (hi + 0.38), lo)]); }
          if (R.length > 1) { S.conc.rows(R); for (const r of [R[0], R[R.length - 1]]) S.conc.rows([[r[0], r[3]], [r[1], r[2]]]); }
          // земля за стеной (и ещё 7 м до начала выемки)
          const W = []; for (let k = k0; k >= 0 && (k > a || p[a].s - p[k].s < 8) && (k >= i || k < a); k--) W.unshift(p[k]); for (let k = k0 + 1; k < p.length && (k < b || p[k].s - p[b].s < 8) && (k <= k1 || k > b); k++) W.push(p[k]);
          if (W.length > 1) gnd.push(sd > 0 ? this.lay(W, hi + 0.3, hi + 7, false, true) : this.lay(W, -(hi + 7), -(hi + 0.3), true, false)); }
        // вырезать клетки рельефа над выемкой
        for (let k = k0; k < k1; k++) { const A = p[k], B = p[k + 1]; this.pits.push([A.x, A.z, B.x, B.z, hi + 0.65]); const m = Math.max(1, Math.ceil((B.s - A.s) / 1)); for (let q = 0; q <= m; q++) { const f = q / m, x = lerp(A.x, B.x, f), z = lerp(A.z, B.z, f), nu = Math.ceil((hi + 0.4) * 2); for (let w = 0; w <= nu; w++) { const u = -hi - 0.4 + w * (2 * hi + 0.8) / nu, cx = Math.floor((x - A.dz * u - GX) / RES), cz = Math.floor((z + A.dx * u - GZ) / RES); if (cx >= 0 && cz >= 0 && cx < NV - 1 && cz < NV - 1) holes.add(cz * NV + cx); } } }
      }
      i = j;
    }
  }
  // портал: стенка с проёмом по своду, рамка и карниз; dir — наружу вдоль дороги
  portal(S, q, dir, U, arch) {
    const T = this.ed.ter, { hi, wall, cr } = U, W = hi + 1.4, us = [-W, -hi - 0.01]; for (let i = 0; i <= 16; i++) us.push(-Math.cos(i / 16 * Math.PI) * hi); us.push(hi + 0.01, W);
    const pt = (u, y, d) => [q.x + q.dx * d - q.dz * u, q.y + y, q.z + q.dz * d + q.dx * u], tp = us.map(u => Math.max(T.h(q.x - q.dz * u, q.z + q.dx * u) - q.y + 0.7, wall + cr + 0.9)), top = Math.max(...tp) - Math.min(...tp) < 2.5 ? tp.map(() => Math.max(...tp)) : tp, bot = us.map(u => Math.abs(u) > hi ? -0.8 : arch(u)), d0 = dir * 0.02, d1 = dir * 0.6, d2 = dir * 0.85;
    S.conc.rows(us.map((u, i) => [pt(u, bot[i], d1), pt(u, top[i], d1), pt(u, top[i], -d1), pt(u, top[i] - 1.6, -d1)]));   // лицо, верх, задняя кромка
    const F = [], fr = (o, d) => { const L = [pt(-hi - o, -0.6, d), pt(-hi - o, wall, d)]; for (let i = 1; i < 16; i++) { const u = -Math.cos(i / 16 * Math.PI); L.push(pt(u * (hi + o), wall + (cr + o) * Math.sqrt(1 - u * u), d)); } L.push(pt(hi + o, wall, d), pt(hi + o, -0.6, d)); return L; };
    const a = fr(0, d0), b = fr(0, d2), c = fr(0.55, d2), e = fr(0.55, d1); F.push(...a.map((_, i) => [a[i], b[i], c[i], e[i]])); S.tube.rows(F);
    S.conc.rows(us.filter((_, i) => i % 3 === 0 || i === us.length - 1).map(u => { const i = us.indexOf(u); return [pt(u, top[i] - 0.05, d1), pt(u, top[i] - 0.05, dir * 0.95), pt(u, top[i] + 0.35, dir * 0.95), pt(u, top[i] + 0.35, -d1)]; }));
  }
  // полоса земли вдоль точек W от u0 до u1; край, лежащий поверх рельефа, подогнут
  lay(W, u0, u1, tuck0, tuck1) { const T = this.ed.ter, n = Math.max(2, Math.ceil((u1 - u0) / 1.5)); return W.map(q => { const r = []; for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n), x = q.x - q.dz * u, z = q.z + q.dx * u; r.push([x, T.h(x, z) + ((i === 0 && tuck0) || (i === n && tuck1) ? -0.3 : 0.025), z]); } return r; }); }
  // полосы земли — тем же материалом, что и весь рельеф (раскраска и нормали берутся с сетки)
  ground(L) {
    const T = this.ed.ter, A = T.geo.attributes, P = [], N = [], UV = [], C = [], E = [], I = [];
    const smp = (arr, x, z) => { const fx = clamp((x - GX) / RES, 0, NV - 1.001), fz = clamp((z - GZ) / RES, 0, NV - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * NV + i) * 3, o = []; for (let c = 0; c < 3; c++) o.push(lerp(lerp(arr[k + c], arr[k + 3 + c], u), lerp(arr[k + NV * 3 + c], arr[k + NV * 3 + 3 + c], u), v)); return o; };
    for (const R of L) { const m = R[0].length, b0 = P.length / 3; R.forEach((r, k) => r.forEach(([x, y, z], i) => { P.push(x, y, z); N.push(...smp(A.normal.array, x, z)); UV.push(x / 9, z / 9); C.push(...smp(A.color.array, x, z)); E.push(...smp(A.aExt.array, x, z)); if (k && i) { const q = b0 + k * m + i; for (const [a, b, c] of [[q - m - 1, q - m, q], [q - m - 1, q, q - 1]]) { const ux = P[b * 3] - P[a * 3], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vz = P[c * 3 + 2] - P[a * 3 + 2]; if (uz * vx - ux * vz > 0) I.push(a, b, c); else I.push(a, c, b); } } })); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(C), 3, true)); g.setAttribute('aExt', new THREE.BufferAttribute(new Uint8Array(E), 3, true)); g.setIndex(I); g.computeBoundingSphere(); return g;
  }
}
