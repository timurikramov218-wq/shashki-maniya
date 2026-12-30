// Клумбы, живые изгороди и трава «Ташкент-Сити». Кусты и плитки посадок сняты с отсканированных листьев и цветов (tools/flora).
// Клумба — это сплошная посадка (объёмная плита с фототекстурой сверху) и поверх неё отдельные кусты рядом с камерой;
// вдали остаётся только плита, поэтому клумбы видны целиком и ничего не стоят.
import * as THREE from 'three';
import { shut, turn, PACE } from '../me/lod.js';
import { NT, LM, BED, LAWN } from './mat.js';
import { rng, clamp, lerp, inside, area, obb, off, H0 } from './kit.js';

// плитки посадок: слоями — см. ORDER; последним слоем газон
const ORDER = ['petunia', 'daisy', 'aster', 'salvia', 'gold', 'juniper', 'lawn'], W = 1.24, CELL = 8, R0 = 24, R1 = 62;
// (злак fountain рисуется только кустами)
// виды посадок: слой, высота плиты, шаг кустов, красить лепестки (1) или весь куст (0), блеск
const KIND = {
  petunia: { l: 0, h: 0.15, st: 0.4 }, daisy: { l: 1, h: 0.14, st: 0.42 }, aster: { l: 2, h: 0.18, st: 0.4 }, salvia: { l: 3, h: 0.17, st: 0.36 },
  gold: { l: 4, h: 0.36, st: 0.46, all: 1, c: [0.6, 0.76, 0.6] }, green: { l: 4, h: 0.4, st: 0.46, all: 1, c: [0.36, 0.62, 0.62] }, dark: { l: 4, h: 0.44, st: 0.46, all: 1, c: [0.24, 0.42, 0.42] }, red: { l: 4, h: 0.46, st: 0.46, all: 1, c: [0.62, 0.14, 0.62] }, juniper: { l: 5, h: 0.24, st: 0.5, all: 1 },
};
const PET = { pink: [0.8, 0.16, 0.42], white: [0.6, 0.585, 0.55], violet: [0.27, 0.06, 0.5], red: [0.7, 0.02, 0.035], magenta: [0.66, 0.035, 0.27], lilac: [0.52, 0.36, 0.78], blue: [0.13, 0.07, 0.55], coral: [0.85, 0.2, 0.12] }, ONE = [1, 1, 1];
// объёмные кусты (tools/models/flowers.py, models/flowers.glb): в FL — имя модели и поправка цвета; порядок — номер слоя. Вблизи до NR — подробный куст, дальше — в пять раз проще
const FL = [['petunia', [1.25, 1.25, 1.25]], ['daisy', [1.35, 1.35, 1.35]], ['aster', [1.7, 1.75, 1.6]], ['salvia', [1.3, 1.3, 1.3]], ['evergreen', [0.72, 1.06, 0.1]], ['juniper', [0.12, 0.23, 0.09]]], NR = 14;
const edge = (R, x, z) => { let d = 1e18; for (let i = 0, n = R.length, q = R[n - 1]; i < n; q = R[i++]) { const p = R[i], ax = p[0] - q[0], az = p[1] - q[1], t = clamp(((x - q[0]) * ax + (z - q[1]) * az) / (ax * ax + az * az || 1), 0, 1), X = x - q[0] - ax * t, Z = z - q[1] - az * t, e = X * X + Z * Z; if (e < d) d = e; } return Math.sqrt(d); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
// многоугольник ∩ квадрат клетки
const clip = (R, x0, z0, x1, z1) => { let P = R; for (const [k, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) { const o = []; for (let i = 0, n = P.length, a = P[n - 1]; i < n; a = P[i++]) { const b = P[i], da = (a[k] - v) * s, db = (b[k] - v) * s; if (da >= 0) { if (db >= 0) o.push(b); else { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } else if (db >= 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], b); } } P = o; if (P.length < 3) return null; } return P; };

export class Beds {
  constructor(D, P, X, o = {}) {
    this.o = o; this.LM = o.LM || LM; this.D = D; this.P = P; this.X = X; this.J = P.J.beds; this.group = new THREE.Group(); this.C = new Map(); this.S = new Map(); this.n = 0; this.x = 1e9; this.w = null; this.geos = []; this.mats = [];
    BED.tC.value = P.bedC; BED.tN.value = P.bedN;
  }
  // куст: место, высота низа, поворот, размер, вид, цвет
  clump(x, y, z, r, s, k, c = ONE) { const K = KIND[k], i = K ? K.l : 6, q = Math.floor((x + 700) / CELL) * 1000 + Math.floor((z + 700) / CELL); let L = this.C.get(q); if (!L) this.C.set(q, L = { x: (Math.floor((x + 700) / CELL) + 0.5) * CELL - 700, z: (Math.floor((z + 700) / CELL) + 0.5) * CELL - 700, a: [] }); const t = K?.c ? [c[0] * K.c[0], c[1] * K.c[1], c[2] * K.c[2]] : c; this.rec?.push([L, L.a.length]); L.a.push(x, y, z, r, s, i, t[0], t[1], t[2], hash(x, z)); this.n++; }
  // плита: точки [x, z, y] многоугольником; вид и цвет одни на клетку
  slab(P, ns, k, c = ONE, side) { const K = KIND[k], q = Math.floor((P[0][0] + 600) / 150) * 100 + Math.floor((P[0][1] + 600) / 150); let G = this.S.get(q); if (!G) this.S.set(q, G = { P: [], N: [], C: [], L: [], I: [], n: 0 }); const t = K.c ? [c[0] * K.c[0], c[1] * K.c[1], c[2] * K.c[2]] : c, i0 = G.n; P.forEach((p, i) => { const n = ns[i] || ns[0]; G.P.push(p[0], p[2], p[1]); G.N.push(n[0], n[1], n[2]); G.C.push(t[0], t[1], t[2]); G.L.push(K.l, side ? p[3] : 1); G.n++; }); for (let i = 1; i + 1 < P.length; i++) G.I.push(i0, i0 + i, i0 + i + 1); }

  // ---------- клумба по контуру: plan(x, z, d) → [вид, цвет], d — расстояние до края ----------
  bed(R, y, plan, seed = 1, o = {}) {
    if (area(R) < 0) R = R.slice().reverse(); const q = rng(seed), b = R.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]), g = o.cell || 0.62, I = off(R, -(o.gap ?? 0.12)), T = area(I) > 0.4 && I.every(p => inside(R, p[0], p[1]) || edge(R, p[0], p[1]) < 0.02) ? I : R, hh = (x, z, k, d = edge(T, x, z)) => { const h = KIND[k].h; return h * (0.5 + 0.5 * Math.sqrt(clamp(d / 0.42, 0, 1))) * (0.86 + 0.28 * noise(x * 1.7, z * 1.7)); };
    const at = (x, z) => plan(x, z, edge(T, x, z));
    for (let x = Math.floor(b[0] / g) * g; x < b[2]; x += g) for (let z = Math.floor(b[1] / g) * g; z < b[3]; z += g) { const P = clip(T, x, z, x + g, z + g); if (!P) continue; const [k, c] = at(clamp(x + g / 2, b[0], b[2]), z + g / 2), e = 0.12, V = P.map(p => { const d = edge(T, p[0], p[1]); return [p[0], p[1], y + hh(p[0], p[1], k, d)]; }), N = P.map(p => { const a = edge(T, p[0], p[1]), nx = a - edge(T, p[0] + e, p[1]), nz = a - edge(T, p[0], p[1] + e), f = clamp(1 - a / 0.45, 0, 1) * 0.75, l = Math.hypot(nx, nz) || 1, u = nx / l * f, w = nz / l * f, m = Math.hypot(u, 1, w); return [u / m, 1 / m, w / m]; }); let s = 0; for (let i = 0, n = V.length, a = V[n - 1]; i < n; a = V[i++]) s += (a[0] - V[i][0]) * (a[1] + V[i][1]); if (Math.abs(s) < 2e-3) continue; if (s > 0) { V.reverse(); N.reverse(); } this.slab(V, N, k, c); }
    // бока плиты
    for (let i = 0, n = T.length; i < n; i++) { const a = T[i], c = T[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.02) continue; const m = Math.max(1, Math.ceil(L / g)), nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L, u = inside(T, (a[0] + c[0]) / 2 + nx * 0.03, (a[1] + c[1]) / 2 + nz * 0.03) ? -1 : 1, nn = [nx * u * 0.82, 0.57, nz * u * 0.82]; for (let j = 0; j < m; j++) { const p = [lerp(a[0], c[0], j / m), lerp(a[1], c[1], j / m)], r = [lerp(a[0], c[0], (j + 1) / m), lerp(a[1], c[1], (j + 1) / m)], [k, col] = at((p[0] + r[0]) / 2 - nx * u * 0.2, (p[1] + r[1]) / 2 - nz * u * 0.2), Q = [[p[0], p[1], y - 0.04, 0.3], [r[0], r[1], y - 0.04, 0.3], [r[0], r[1], y + hh(r[0], r[1], k, 0), 1], [p[0], p[1], y + hh(p[0], p[1], k, 0), 1]]; this.slab(u > 0 ? [Q[1], Q[0], Q[3], Q[2]] : Q, [nn], k, col, true); } }
    // кусты поверх
    const st = 0.5; for (let j = 0, z = b[1]; z < b[3] + st; j++, z += st * 0.88) for (let x = b[0] + (j % 2) * st / 2; x < b[2] + st; x += st) { const u = x + (q() - 0.5) * 0.17, v = z + (q() - 0.5) * 0.17; if (!inside(T, u, v)) continue; const d = edge(T, u, v), [k, c] = plan(u, v, d), K = KIND[k]; if (d < 0.1) continue; const s = 0.86 + q() * 0.34, h = this.J.dim[ORDER[K.l]][1] * 0.8 * s, t = hh(u, v, k, d); this.clump(u, y + Math.max(-0.02, t - h * (K.all ? 0.66 : 0.5)), v, q() * 6.283, s, k, c); }
  }
  // полоса вдоль линии: P — точки {x, y, z, dx, dz}, u — сдвиг от оси, w — полуширина
  strip(P, u, w, plan, seed) {
    const q = rng(seed); let S = 0, next = 0.2; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.01) continue; const [k, c] = plan(S), K = KIND[k], h = K.h, pt = (p, e, y) => [p.x - p.dz * (u + e), p.z + p.dx * (u + e), p.y + 0.16 + y, y > 0 ? 1 : 0.3], nn = (p, e, m) => { const n = e * m; return [-p.dz * n, Math.sqrt(1 - n * n), p.dx * n]; }, prof = [[-w, -0.04], [-w, h * 0.55], [-w * 0.5, h], [w * 0.5, h], [w, h * 0.55], [w, -0.04]];
      for (let j = 0; j < 5; j++) { const [e0, y0] = prof[j], [e1, y1] = prof[j + 1], A = pt(a, e0, y0), B = pt(a, e1, y1), C = pt(b, e1, y1), E = pt(b, e0, y0), n0 = nn(a, Math.sign(e0), Math.abs(e0) > w * 0.7 ? 0.8 : 0.25), n1 = nn(a, Math.sign(e1), Math.abs(e1) > w * 0.7 ? 0.8 : 0.25), Q = [A, B, C, E], N = [n0, n1, n1, n0], s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (j === 0 || j === 4 ? j === 0 : s > 0) { Q.reverse(); N.reverse(); } this.slab(Q, N, k, c, true); }
      while (next < S + l) { const f = (next - S) / l, x = lerp(a.x, b.x, f), y = lerp(a.y, b.y, f), z = lerp(a.z, b.z, f), e = (q() - 0.5) * w * 0.7, s = 0.82 + q() * 0.3, [k2, c2] = plan(next); this.clump(x - a.dz * (u + e), y + 0.16 + KIND[k2].h * 0.35 - 0.05, z + a.dx * (u + e), q() * 6.283, s, k2, c2); next += 0.44; } S += l; }
  }

  // посадка в ящике: прямоугольник l × w с поворотом r, сверху горбом; plan(u, v) — от середины вдоль и поперёк
  box(x, z, r, l, w, y, plan, seed) {
    const q = rng(seed), c = Math.cos(r), s = Math.sin(r), h = w / 2, n = Math.max(1, Math.round(l / 1.1)), V = [-h, -h * 0.55, h * 0.55, h], N3 = (a, b) => { const m = Math.hypot(a, 1, b); return [(c * a + s * b) / m, 1 / m, (-s * a + c * b) / m]; }, up = (P, N, k, col, sd) => { const [A, B, C] = P; if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0) { P.reverse(); N.reverse(); } this.slab(P, N, k, col, sd); };
    for (let i = 0; i < n; i++) { const u0 = -l / 2 + l * i / n, u1 = u0 + l / n; for (let j = 0; j < 3; j++) { const v0 = V[j], v1 = V[j + 1], vm = (v0 + v1) / 2, [k, col] = plan((u0 + u1) / 2, vm), A = KIND[k].all, near = d => i + d >= 0 && i + d < n && (!A || KIND[plan((u0 + u1) / 2 + d * l / n, vm)[0]].all), i0 = near(-1), i1 = near(1), a = i0 ? 1 : 0.45, b = i1 ? 1 : 0.45, ta = i0 ? 0 : -0.6, tb = i1 ? 0 : 0.6, H = KIND[k].h * (A ? 0.8 : 1), e = [j ? 1 : 0.5, j < 2 ? 1 : 0.5], t = [j ? 0 : -0.6, j < 2 ? 0 : 0.6], P = (u, v, f) => [x + c * u + s * v, z - s * u + c * v, y + H * f, 1]; up([P(u0, v0, e[0] * a), P(u0, v1, e[1] * a), P(u1, v1, e[1] * b), P(u1, v0, e[0] * b)], [N3(ta, t[0]), N3(ta, t[1]), N3(tb, t[1]), N3(tb, t[0])], k, col);
      if (A) { const E = []; if (j === 0) E.push([u0, v0, u1, v0, 0, -1, a, b]); if (j === 2) E.push([u1, v1, u0, v1, 0, 1, b, a]); if (!i0) E.push([u0, v1, u0, v0, -1, 0, e[1], e[0]]); if (!i1) E.push([u1, v0, u1, v1, 1, 0, e[0], e[1]]); for (const [p, m, g, o, du, dv, f, d] of E) { const f0 = f * 0.45, f1 = d * 0.45, nn = [[(c * du + s * dv) * 0.9, 0.43, (-s * du + c * dv) * 0.9]], A = P(p, m, 0), B = P(g, o, 0), Q = [[A[0], A[1], y - 0.03, 0.3], [B[0], B[1], y - 0.03, 0.3], [B[0], B[1], y + H * f1, 1], [A[0], A[1], y + H * f0, 1]], O = (B[0] - A[0]) * nn[0][2] - (B[1] - A[1]) * nn[0][0]; this.slab(O > 0 ? [Q[1], Q[0], Q[3], Q[2]] : Q, nn, k, col, true); } } } }
    const nv = Math.max(2, Math.round(w / 0.43)), nu = Math.max(2, Math.round(l / 0.48)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = -l / 2 + l * (i + 0.5 + (j % 2 ? 0.2 : -0.2)) / nu + (q() - 0.5) * 0.12, v = -h + w * (j + 0.5) / nv + (q() - 0.5) * 0.08, [k, col] = plan(u, v), K = KIND[k], g = 0.8 + q() * 0.3, H = this.J.dim[ORDER[K.l]][1] * 0.8 * g, t = K.h * (Math.abs(v) > h * 0.6 || Math.abs(u) > l / 2 - 0.3 ? 0.75 : 1); this.clump(x + c * u + s * v, y + Math.max(-0.02, t - H * (K.all ? 0.66 : 0.5)), z - s * u + c * v, q() * 6.283, g, k, col); }
  }
  // шапка цветов: вазон или подвесное кашпо; rise — насколько выше края, drop — насколько свисает
  dome(x, y, z, R, rise, drop, k, col, seed) {
    const q = rng(seed * 31 + 7), n = 7, p = (i, r, h) => { const a = i / n * 6.2832 + seed; return [x + Math.cos(a) * r, z + Math.sin(a) * r, h, 1]; }, m = (i, a) => { const t = i / n * 6.2832 + seed, f = Math.sqrt(1 - a * a); return [Math.cos(t) * a, f, Math.sin(t) * a]; }; this.slab(Array.from({ length: n }, (_, i) => p(n - i, R * 0.6, y + rise)), Array.from({ length: n }, (_, i) => m(n - i, 0.3)), k, col); for (let i = 0; i < n; i++) this.slab([p(i, R, y - drop), p(i, R * 0.6, y + rise), p(i + 1, R * 0.6, y + rise), p(i + 1, R, y - drop)], [m(i, 0.86), m(i, 0.3), m(i + 1, 0.3), m(i + 1, 0.86)], k, col);
    const g = Math.min(1, R * 1.5); this.clump(x, y + rise - 0.12, z, q() * 6.28, g, k, col); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + seed; this.clump(x + Math.cos(a) * R * 0.62, y + rise - 0.17 - drop * 0.45, z + Math.sin(a) * R * 0.62, q() * 6.28, g * 0.86, k, col); }
  }

  // ---------- материалы ----------
  // цвет лепестков: розовое меняется на нужное, зелень остаётся
  static PETAL = `vec3 paint(vec3 c, vec3 t, float l, float lm) { if (l > 3.5) return c * t; float mx = max(c.r, c.b), m = lm > 0.0 ? smoothstep(0.03, 0.2, (mx - c.g) / (mx + c.g + 1e-4)) : 0.0; float u = dot(c, vec3(0.3, 0.45, 0.25)); return mix(c, t * clamp(u / max(lm, 1e-3), 0.0, 1.9) * 0.92, m); }\n`;
  get lum() { return ORDER.map(n => this.J.lum[n][0]); }
  slabMat() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.82, envMapIntensity: 0.55 }), U = { ...BED, uNt: NT, ...this.LM, uLum: { value: this.lum } }; this.mats.push(m);
    m.onBeforeCompile = sh => { this.X.fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec3 aT; attribute vec2 aL; varying vec3 vT, vWp, vWn; varying vec2 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aT; vL = aL; vWp = position; vWn = normal;');
      sh.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray tC, tN; uniform float uNt; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr; uniform float uLum[7]; varying vec3 vT, vWp, vWn; varying vec2 vL;\n' + Beds.PETAL + sh.fragmentShader.replace('#include <map_fragment>', `
          float L = floor(vL.x + 0.5), sd = step(vWn.y, 0.7); vec3 an = abs(vWn); vec2 q = sd > 0.5 ? (an.x > an.z ? vec2(vWp.z, -vWp.y) : vec2(vWp.x, -vWp.y)) : vWp.xz; q += vec2(sin(vWp.z * 0.7), sin(vWp.x * 0.8)) * 0.1; q /= ${W.toFixed(2)}; vec4 tx = texture(tC, vec3(q, L)); int li = int(L); float lm = li == 0 ? uLum[0] : li == 2 ? uLum[2] : li == 3 ? uLum[3] : 0.0;
          float mc = 0.86 + 0.28 * sin(vWp.x * 0.9 + sin(vWp.z * 1.3) * 1.7) * sin(vWp.z * 1.1 + 1.0) * 0.5 + 0.0; diffuseColor.rgb = min(paint(tx.rgb, vT, L, lm) * 1.32 * mc, vec3(0.72)); float ao = clamp(vL.y, 0.0, 1.0); vec3 mN = texture(tN, vec3(q, L)).xyz * 2.0 - 1.0;`)
        .replace('#include <normal_fragment_maps>', '{ vec3 wn = normalize(vWn + (sd > 0.5 ? vec3(0.0, mN.y, 0.0) + (abs(vWn.x) > abs(vWn.z) ? vec3(0.0, 0.0, mN.x) : vec3(mN.x, 0.0, 0.0)) : vec3(mN.x, 0.0, -mN.y)) * 0.9); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse *= ao * (1.0 - 0.6 * uNt); reflectedLight.indirectSpecular *= ao * 0.5; reflectedLight.directDiffuse *= (0.4 + 0.6 * ao) * (1.0 - 0.5 * uNt); reflectedLight.directSpecular *= 0.5; { vec3 lm2 = texture2D(uLM, (vWp.xz + vWn.xz * 0.3 - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm2 * diffuseColor.rgb * uNt * 2.0 * ao; }`); };
    m.customProgramCacheKey = () => 'flora-slab'; return m;
  }
  // куст: купол с видом сверху и карточки с видом сбоку; ячейки картинки: 2·вид — сверху, 2·вид+1 — два вида сбоку
  clumpMat(far) {
    const m = new THREE.MeshStandardMaterial({ map: this.P.im2c, roughness: 0.66, side: THREE.DoubleSide, alphaToCoverage: true, envMapIntensity: 0.6 }), d = this.J.dim, dim = [...ORDER.slice(0, 6).map(n => new THREE.Vector4(d[n][0], d[n][1], d[n][1] * 0.8, n === 'gold' || n === 'juniper' ? 0.95 : 0.9)), new THREE.Vector4(d.fountain[0], d.fountain[1], 0, 1)], U = { uNr: { value: this.P.im2n }, uWind: this.X.WIND, uNt: NT, ...this.LM, uDim: { value: dim }, uLum: { value: this.lum }, uEye: this.uEye ||= { value: new THREE.Vector3() }, uR: { value: far ? new THREE.Vector4(R0 - 3, R0, R1 - 9, R1) : new THREE.Vector4(-2, -1, R0 - 1, R0 + 3) } }; this.mats.push(m);
    m.onBeforeCompile = sh => { this.X.fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform float uWind; uniform vec4 uDim[7], uR; uniform vec3 uEye; uniform float uLum[7]; attribute vec4 aI, aJ; attribute vec2 aH; varying vec3 vT, vS, vD, vWp; varying vec4 vA; varying vec2 vFade;\n' + sh.vertexShader.replace('#include <uv_vertex>', `
          float kd = aJ.y, part = position.y > 1.5 ? 1.0 : 0.0; int ki = int(kd + 0.5); vec4 dm = uDim[ki]; float cr = cos(aI.w), sr = sin(aI.w), dE = distance(aI.xz, uEye.xz); vec3 lp, ln;
          { vec2 u = uv; vec2 cl; if (part < 0.5) { cl = vec2(mod(kd * 2.0, 4.0), floor(kd * 2.0 / 4.0)); } else { float c = kd * 2.0 + 1.0; if (kd > 5.5) { c = 12.0; } else { u.y = (u.y + (normal.y > 0.5 ? 1.0 : 0.0)) * 0.5; } cl = vec2(mod(c, 4.0), floor(c / 4.0)); } vMapUv = (cl + clamp(u, 0.006, 0.994)) / 4.0; }`)
        .replace('#include <beginnormal_vertex>', `
          if (part < 0.5) { lp = vec3(position.x * dm.x, position.y * dm.z, position.z * dm.x); ln = normalize(vec3(position.x * 0.8, 1.0, position.z * 0.8)); vS = vec3(cr, 0.0, -sr); vD = vec3(-sr, 0.0, -cr); if (kd > 5.5) lp = vec3(0.0); }
          else { float w = position.x * dm.x; lp = vec3(w * normal.x, (position.y - 2.0) * dm.y, w * normal.z); ln = normalize(vec3(lp.x * 1.6, 0.35, lp.z * 1.6)); vS = vec3(cr * normal.x + sr * normal.z, 0.0, -sr * normal.x + cr * normal.z); vD = vec3(0.0, 1.0, 0.0); }
          vec3 objectNormal = vec3(cr * ln.x + sr * ln.z, ln.y, -sr * ln.x + cr * ln.z); vS = (viewMatrix * vec4(vS, 0.0)).xyz; vD = (viewMatrix * vec4(vD, 0.0)).xyz;`)
        .replace('#include <begin_vertex>', `
          float gs = aJ.x, sw = sin(uWind * 2.1 + aI.x * 1.7 + aI.z * 1.3) * 0.5 + sin(uWind * 3.7 + aI.x * 5.0) * 0.25; vec3 transformed = vec3(cr * lp.x + sr * lp.z, lp.y, -sr * lp.x + cr * lp.z) * gs; transformed.x += sw * lp.y * (kd > 5.5 ? 0.09 : 0.05); transformed.z += sw * lp.y * 0.03; transformed.y *= 1.0 - 0.7 * smoothstep(${(R1 - 14).toFixed(1)}, ${R1.toFixed(1)}, dE); transformed += aI.xyz;
          vT = vec3(aJ.z, aJ.w, aH.x); vA = vec4(kd, part, aH.y, clamp(lp.y / dm.y, 0.0, 1.0)); vFade = vec2(smoothstep(uR.x, uR.y, dE), 1.0 - smoothstep(uR.z, uR.w, dE)); vWp = transformed;`);
      sh.fragmentShader = 'uniform sampler2D uNr; uniform float uNt; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr; uniform float uLum[7]; varying vec3 vT, vS, vD, vWp; varying vec4 vA; varying vec2 vFade;\nfloat ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n' + Beds.PETAL + sh.fragmentShader.replace('#include <map_fragment>', `
          { float g = ign(gl_FragCoord.xy); if (g > vFade.x || g > vFade.y) discard; }
          vec4 tx = texture2D(map, vMapUv); vec2 dx = dFdx(vMapUv) * 1280.0, dy = dFdy(vMapUv) * 1280.0; float lv = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))), al = tx.a * (1.0 + lv * 0.2); al = clamp((al - 0.42) / max(fwidth(al), 0.02) + 0.5, 0.0, 1.0); vec3 gf = cross(dFdx(vViewPosition), dFdy(vViewPosition)); float fc = abs(dot(gf, normalize(vViewPosition))) / max(length(gf), 1e-9); al *= vA.y > 0.5 ? smoothstep(0.06, 0.3, fc) : smoothstep(0.03, 0.2, fc); if (al < 0.04) discard;
          int li = int(vA.x + 0.5); float lm = li == 0 ? uLum[0] : li == 2 ? uLum[2] : li == 3 ? uLum[3] : 0.0; diffuseColor.rgb = min(paint(tx.rgb, vT, vA.x, lm) * (1.28 + 0.2 * vA.z), vec3(0.72)); diffuseColor.a = al;`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 mN = texture2D(uNr, vMapUv).xyz * 2.0 - 1.0; vec3 normal = normalize(normalize(vNormal) + (normalize(vS) * mN.x + normalize(vD) * mN.y) * 1.0); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float ao = vA.y > 0.5 ? 0.45 + 0.55 * smoothstep(0.0, 0.6, vA.w) : 0.75 + 0.25 * vA.w; reflectedLight.indirectDiffuse *= ao * (1.0 - 0.6 * uNt); reflectedLight.indirectSpecular *= ao * 0.5; reflectedLight.directDiffuse *= (0.5 + 0.5 * ao) * (1.0 - 0.5 * uNt); reflectedLight.directSpecular *= ao * 0.6; { vec3 lm2 = texture2D(uLM, (vWp.xz - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm2 * diffuseColor.rgb * uNt * 2.0 * ao; }`); };
    m.customProgramCacheKey = () => 'flora-clump'; return m;
  }
  // трава у камеры (js/grass.js): пучки растут из газона и того же цвета, что газон под ними; ночью их освещают те же фонари
  tufts() {
    const D = this.D, o = { x0: -700, z0: -700, size: 1400, key: 'tc', Y: 0, uniforms: { mac: { value: this.X.TEX.macro }, gd: { value: this.X.PHOTO.grass_d }, uNt: NT, ...LM },
      tone: `uniform sampler2D mac, gd;\n${LAWN}\nvec3 gBase(vec2 p) { return lawn(p, vec3(0.067, 0.107, 0.0237)); }\n`, head: 'uniform float uNt; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr;',
      end: 'reflectedLight.indirectDiffuse *= 1.0 + 1.7 * uNt; reflectedLight.directDiffuse *= 1.0 + 0.9 * uNt; { vec3 l2 = texture2D(uLM, (vWp.xz - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += l2 * diffuseColor.rgb * uNt * 2.3 * ao; }',
      open: (x0, z0) => { let g = false; for (let i = 0; i < 5 && !g; i++) for (let j = 0; j < 5; j++) if (D.cls(x0 + i, z0 + j) === 1) { g = true; break; } if (!g) return null;
        return (x, z, r) => { if (D.cls(x, z) !== 1 || D.cls(x + 0.2, z) !== 1 || D.cls(x - 0.2, z) !== 1 || D.cls(x, z + 0.2) !== 1 || D.cls(x, z - 0.2) !== 1) return -1; o.Y = D.y(x, z); return (r < 0.47 ? 0 : r < 0.93 ? 1 : r < 0.985 ? 2 : 3) | (9 + ((r * 97) % 1) * 8 | 0) << 3; }; } };
    return new this.X.Tufts(o);
  }

  // ---------- сборка ----------
  // rings — кольца купола [радиус, высота, граней]; cards — сколько карточек сбоку
  clumpGeo(rings, cards) {
    const P = [], N = [], U = [], I = [], v = (x, y, z, nx, ny, nz, u, w) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(u, w); return P.length / 3 - 1; }; let L = null; for (const [r, y, n] of rings) { const row = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x = Math.cos(a) * r, z = Math.sin(a) * r; row.push(v(x, y, z, 0, 1, 0, x * 0.5 + 0.5, z * 0.5 + 0.5)); } if (L) { if (L.length === 1) for (let i = 0; i < n; i++) I.push(L[0], row[(i + 1) % n], row[i]); else { const k = n / L.length; for (let i = 0; i < L.length; i++) { const j = (i + 1) % L.length; for (let c = 0; c < k; c++) I.push(L[i], row[(i * k + c + 1) % n], row[i * k + c]); I.push(L[i], L[j], row[((i + 1) * k) % n]); } } } L = row; }
    for (let i = 0; i < cards; i++) { const a = i / cards * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), q = i % 2, b = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([x, y]) => v(x, y + 2, 0, c, q, s, x * 0.5 + 0.5, 1 - y)); I.push(b[0], b[1], b[2], b[0], b[2], b[3]); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  }
  inst(g, mat, cap, names) { const B = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * names.reduce((a, n) => a + n[1], 0)), names.reduce((a, n) => a + n[1], 0)); B.setUsage(THREE.DynamicDrawUsage); let o = 0; for (const [n, k] of names) { g.setAttribute(n, new THREE.InterleavedBufferAttribute(B, k, o)); o += k; } g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.visible = false; this.group.add(m); this.geos.push(g); return { m, g, B, cap, st: B.stride, n: 0 }; }
  finish() {
    const sm = this.slabMat(); for (const G of this.S.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(G.C, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(G.L, 2)); g.setIndex(G.I); g.computeBoundingBox(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, sm); m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; m.name = 'клумбы'; this.group.add(m); this.geos.push(g); this.D.near.push([m, g.boundingBox, 420]); } this.S.clear();
    for (const L of this.C.values()) L.a = new Float32Array(L.a); const J = [['aI', 4], ['aJ', 4], ['aH', 2]], c0 = this.clumpGeo([[0, 1, 1], [0.52, 0.8, 6], [0.98, 0.24, 12]], 3), c1 = this.clumpGeo([[0, 1, 1], [0.92, 0.32, 6]], 2);
    this.L0 = this.inst(c0, this.clumpMat(0), 2200, J); this.L1 = this.inst(c1, this.clumpMat(1), 6500, J); if (this.o.fl) try { this.shrubs(this.o.fl); } catch (e) { console.warn('цветы', e); this.F = null; } if (!this.o.LM) { this.T = this.tufts(); this.group.add(this.T.group); }
  }
  refresh(cam, w, seen, turned, P) {
    const p = cam.position; this.uEye.value.copy(p); this.T?.refresh(p, p.y - H0, w, P && { x: -P.u, z: P.s, s: Math.sin(P.psi), c: Math.cos(P.psi) }); if (Math.hypot(p.x - this.x, p.z - this.z) < PACE.reach(1.6, 4) && !turned(w, this.w) || !turn(this, w, this.w)) return; this.x = p.x; this.z = p.z; this.w = w; const A = this.L0, B = this.L1; A.n = B.n = 0; for (const f of this.F || []) if (f) f[0].n = f[1].n = 0;
    const put = (L, a) => { const n = a.length / L.st; if (L.n + n > L.cap) return; L.B.array.set(a, L.n * L.st); L.n += n; }, up = p.y - (this.o.y0 ?? H0), hi = up > R1; if (!hi) for (const L of this.C.values()) { const d = Math.hypot(L.x - p.x, L.z - p.z); if (d > R1 + 6 || (d > 12 && (!seen(w, L.x, L.z, 6.5) || shut(w, L.x, L.z, 6.5, p.y - up + 2)))) continue; if (this.F) { this.sow(L, p, d); continue; } if (d < R0 + 9) put(A, L.a); if (d > R0 - 9) put(B, L.a); }
    for (const L of this.F ? [A, B, ...this.F.flat()] : [A, B]) { if (!L) continue; L.g.instanceCount = L.n; L.m.visible = L.n > 0; if (L.n) { L.B.clearUpdateRanges?.(); L.B.addUpdateRange?.(0, L.n * L.st); L.B.needsUpdate = true; } }
  }
  // ---------- объёмные кусты: без прозрачных карточек, поэтому видеокарта не закрашивает одно место по многу раз ----------
  shrubs(root) {
    root.updateMatrixWorld(true); const N = {}, T = [0, 0, 0, 0, 0, 0, 0], J = [['aI', 4], ['aJ', 4], ['aH', 2]]; root.traverse(o => { if (o.isMesh) N[o.name] = o; }); for (const L of this.C.values()) for (let i = 5; i < L.a.length; i += 10) T[L.a[i]]++;
    const one = N.petunia_near, map = one.material.map, mk = (o, mat, cap) => { const s = o.geometry, g = new THREE.InstancedBufferGeometry(), n = s.attributes.position.count, P = new Float32Array(n * 3), Q = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Uint8Array(n * 4), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), a = s.attributes; for (let i = 0; i < n; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld).toArray(P, i * 3); v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize().toArray(Q, i * 3); U[i * 2] = a.uv.getX(i); U[i * 2 + 1] = a.uv.getY(i); C[i * 4] = a.color.getX(i) * 255; C[i * 4 + 1] = a.color.getY(i) * 255; C[i * 4 + 2] = a.color.getZ(i) * 255; }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(s.index.array), 1)); return this.inst(g, mat, cap, J); };
    this.F = FL.map(([n, c], k) => { if (!T[k]) return null; const m = this.shrubMat(map, c || ONE); return [mk(N[n + '_near'], m, Math.min(T[k], 700)), mk(N[n + '_far'], m, Math.min(T[k], 4000))]; });
  }
  shrubMat(map, mul) {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.6 }), U = { uWind: this.X.WIND, uNt: NT, ...this.LM, uEye: this.uEye ||= { value: new THREE.Vector3() }, uMul: { value: new THREE.Vector3(...mul) } }; this.mats.push(m);
    m.onBeforeCompile = sh => { this.X.fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform float uWind; uniform vec3 uEye, uMul; attribute vec4 aI, aJ, aC; attribute vec2 aH; varying vec3 vT, vWp; varying vec3 vA;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', 'float cr = cos(aI.w), sr = sin(aI.w); vec3 objectNormal = vec3(cr * normal.x + sr * normal.z, normal.y, -sr * normal.x + cr * normal.z);')
        .replace('#include <begin_vertex>', `
          float gs = aJ.x, sw = (sin(uWind * 2.1 + aI.x * 1.7 + aI.z * 1.3) * 0.5 + sin(uWind * 3.7 + aI.x * 5.0) * 0.25) * aC.b; vec3 transformed = vec3(cr * position.x + sr * position.z, position.y, -sr * position.x + cr * position.z) * gs; transformed.x += sw * 0.016; transformed.z += sw * 0.01; transformed.y *= 1.0 - 0.7 * smoothstep(${(R1 - 14).toFixed(1)}, ${R1.toFixed(1)}, distance(aI.xz, uEye.xz)); transformed += aI.xyz;
          vT = mix(vec3(1.0), vec3(aJ.z, aJ.w, aH.x) * uMul, aC.r) * mix(1.0, 1.12, smoothstep(12.0, 30.0, distance(aI.xz, uEye.xz))); vA = vec3(aC.g, aH.y, 0.0); vWp = transformed;`);
      sh.fragmentShader = 'uniform float uNt; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr; varying vec3 vT, vWp, vA;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = min(texture2D(map, vMapUv).rgb * vT * (1.2 + 0.2 * vA.y), vec3(0.72));')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float ao = vA.x; reflectedLight.indirectDiffuse *= ao * (1.0 - 0.6 * uNt); reflectedLight.indirectSpecular *= ao * 0.5; reflectedLight.directDiffuse *= (0.5 + 0.5 * ao) * (1.0 - 0.5 * uNt); reflectedLight.directSpecular *= ao * 0.6; { vec3 lm2 = texture2D(uLM, (vWp.xz - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm2 * diffuseColor.rgb * uNt * 2.0 * ao; }`); };
    m.customProgramCacheKey = () => 'flora-shrub'; return m;
  }
  // куст за кустом: свой вид, ближний или дальний; злаки остаются карточками
  sow(L, p, d) {
    const a = L.a, F = this.F, all = d < NR - 6 ? 0 : d > NR + 6 ? 1 : -1, r2 = NR * NR; for (let i = 0; i < a.length; i += 10) { const k = a[i + 5]; if (k > 5) { if (d < R0 + 9 && this.L0.n < this.L0.cap) this.L0.B.array.set(a.subarray(i, i + 10), this.L0.n++ * 10); if (d > R0 - 9 && this.L1.n < this.L1.cap) this.L1.B.array.set(a.subarray(i, i + 10), this.L1.n++ * 10); continue; }
      const x = a[i] - p.x, z = a[i + 2] - p.z; let t = F[k][all < 0 ? x * x + z * z < r2 ? 0 : 1 : all]; if (t.n >= t.cap) { t = F[k][1]; if (t.n >= t.cap) continue; } const o = t.n++ * 10, b = t.B.array; for (let e = 0; e < 10; e++) b[o + e] = a[i + e]; }
  }
  dispose() { this.T?.dispose(); this.group.parent?.remove(this.group); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); if (!this.o.LM) BED.tC.value = BED.tN.value = null; }

  // ---------- что где растёт ----------
  // план посадки для контура R: ленты цветов по краю и куртины кустов внутри, либо одни кусты, либо цветник полосами
  plan(R, seed, kind) {
    const q = rng(seed), pick = L => L[Math.floor(q() * L.length)], A = Math.abs(area(R)), o = obb(R), P = PET, fl = () => { const t = q(); return t < 0.42 ? ['petunia', P[pick(['pink', 'white', 'violet', 'red', 'magenta', 'lilac', 'coral'])]] : t < 0.62 ? ['daisy', ONE] : t < 0.82 ? ['aster', P[pick(['violet', 'pink', 'white', 'lilac'])]] : ['salvia', P[pick(['red', 'blue', 'red'])]]; };
    const a = fl(); let b = fl(); for (let i = 0; i < 6 && b[0] === a[0]; i++) b = fl(); const sh = [['gold', ONE], ['green', ONE], ['red', ONE], ['juniper', ONE], ['dark', ONE]], s0 = q() * 90, s1 = sh[Math.floor(q() * 5)], s2 = sh[(sh.indexOf(s1) + 1 + Math.floor(q() * 4)) % 5], u = (x, z) => (x - o.x) * o.c + (z - o.z) * o.s, v = (x, z) => -(x - o.x) * o.s + (z - o.z) * o.c;
    if (kind === 'shrub') return (x, z, d) => { if (d < 0.75) return sh[0]; const n = noise(x * 0.16 + s0, z * 0.16 - s0) + 0.25 * noise(x * 0.6, z * 0.6); return n < 0.42 ? sh[0] : n < 0.62 ? sh[1] : n < 0.82 ? s1 : s2; };
    if (kind === 'bands' || A < 26) return (x, z, d) => { const t = (o.w > o.h ? u(x, z) : v(x, z)) / 2.6 + 0.55 * Math.sin((o.w > o.h ? v(x, z) : u(x, z)) * 1.1 + s0), i = ((Math.floor(t) % 3) + 3) % 3; return d > 1.7 && A > 26 ? s1 : i === 0 ? a : i === 1 ? b : A < 9 ? a : ['petunia', P.white]; };
    return (x, z, d) => { const e = d + 0.22 * Math.sin(x * 1.3 + z * 1.1 + s0); if (e < 0.55) return a; if (e < 1.15) return b; const n = noise(x * 0.2 + s0, z * 0.2 + s0); return n < 0.4 ? sh[0] : n < 0.65 ? s1 : s2; };
  }
}
export { KIND, PET };

// ---------- посадка: клумбы парка и улиц, разделители проспектов, кашпо и ящики. L — список кустов для flora.js ----------
export function plant(D, B, L, dec, Y) {
  const q = rng(77), sh = (n, x, y, z, h) => L.push([n, x, y, z, q() * 6.283, h]), G = H0 + 0.165;
  D.d.ground.flower.forEach((f, i) => {
    const R = dec(f[0]), A = Math.abs(area(R)); if (A < 0.6) return; const c = R.reduce((s, p) => [s[0] + p[0] / R.length, s[1] + p[1] / R.length], [0, 0]), gold = c[0] > 98 && c[0] < 206 && c[1] > 96 || c[0] > -130 && c[0] < 260 && c[1] > 70, kind = gold ? (i % 4 === 1 ? 'mix' : 'shrub') : i % 5 === 2 ? 'bands' : i % 5 === 4 ? 'shrub' : 'mix', y = gold ? Math.max(G, Y - 0.02) : G; B.bed(R, y, B.plan(R, 500 + i * 7, kind), i + 1);
    // акценты: шары самшита, барбарис, злаки
    if (A > 14) { const o = obb(R), n = Math.min(20, Math.round(A / 17)); for (let k = 0, t = 0; k < n && t < n * 8; t++) { const u = (q() - 0.5) * o.w, v = (q() - 0.5) * o.h, x = o.x + o.c * u - o.s * v, z = o.z + o.s * u + o.c * v; if (!inside(R, x, z) || edge(R, x, z) < 0.85 || L.some(e => Math.abs(e[1] - x) < 1 && Math.abs(e[3] - z) < 1)) continue; k++; const m = q(); if (m < 0.34) sh('boxS', x, y, z, 0.85 + q() * 0.35); else if (m < 0.6) sh('barberS', x, y, z, 0.9 + q() * 0.4); else if (m < 0.72) sh('privetS', x, y, z, 0.9 + q() * 0.4); else for (let j = 0; j < 3; j++) B.clump(x + (q() - 0.5) * 0.7, y + 0.06, z + (q() - 0.5) * 0.7, q() * 6.28, 0.85 + q() * 0.4, 'fountain'); } }
  });
  // разделители: по краям ленты цветов, посередине кусты и злаки
  const F = [['petunia', PET.pink], ['petunia', PET.white], ['salvia', PET.red], ['daisy', ONE], ['petunia', PET.violet], ['aster', PET.lilac], ['petunia', PET.red]]; D.med.forEach(([P, md], m) => {
    if (P.length < 2) return; for (const s of [-1, 1]) B.strip(P, s * (md - 0.34), 0.26, S => F[(Math.floor(S / 13) + m) % F.length], m * 2 + s + 5); if (md < 1.2) return;
    let next = 3, i = 0; for (let k = 0; k + 1 < P.length; k++) { const a = P[k], b = P[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z); while (next < l) { const f = next / l, x = lerp(a.x, b.x, f), z = lerp(a.z, b.z, f), y = lerp(a.y, b.y, f) + 0.15, t = (Math.floor(i / 5) + m) % 4; i++; next += 2.9; if (L.some(e => Math.abs(e[1] - x) < 0.8 && Math.abs(e[3] - z) < 0.8)) continue; if (t === 0) sh('boxS', x, y, z, 0.8 + q() * 0.25); else if (t === 1) for (let j = 0; j < 3; j++) B.clump(x + (q() - 0.5) * 0.6, y, z + (q() - 0.5) * 0.6, q() * 6.28, 0.8 + q() * 0.35, 'fountain'); else if (t === 2) sh('barberS', x, y, z, 0.85 + q() * 0.3); else for (let j = 0; j < 4; j++) B.clump(x + (q() - 0.5) * 0.9, y - 0.02, z + (q() - 0.5) * 0.9, q() * 6.28, 1 + q() * 0.4, 'juniper'); } next -= l; } });
  // кашпо: [x, y, z, внутренний радиус, внешний радиус, вид]
  const C = [['petunia', PET.magenta], ['petunia', PET.white], ['petunia', PET.coral], ['daisy', ONE], ['petunia', PET.violet], ['aster', PET.pink]]; D.pl.forEach(([x, y, z, r0, r1, kind], i) => { const c = C[i % C.length], e = C[(i + 2) % C.length]; if (kind === 'bed') { const R = Array.from({ length: 28 }, (_, k) => [x + Math.cos(k / 28 * 6.2832) * r1, z + Math.sin(k / 28 * 6.2832) * r1]); B.bed(R, y, (u, v, d) => d < 0.42 ? c : ['gold', ONE], i, { gap: 0.02 }); return sh('boxS', x, y + 0.1, z, 0.95); }
    if (r0 < 0.05) B.clump(x, y, z, i, 0.8, kind || 'fountain'); const w = Math.max(0.16, r1 - r0), n = Math.max(1, Math.round(w / 0.36)); for (let j = 0; j < n; j++) { const r = r0 + w * (j + 0.5) / n, m = Math.max(3, Math.round(6.283 * r / 0.36)); for (let k = 0; k < m; k++) { const a = (k + j * 0.5) / m * 6.283 + i; B.clump(x + Math.cos(a) * r, y - 0.05, z + Math.sin(a) * r, q() * 6.28, clamp(w / n * 2.1, 0.55, 1), ...(j % 2 ? e : c)); } } });
  // ящики и кадки у магазинов: [x, y, z, поворот, 1, длинный?]
  (D.pots || []).forEach((p, i) => { const c = C[(i * 5 + 1) % C.length], y = p[1] + 0.5; if (p[5]) { const s = Math.sin(p[3]), k = Math.cos(p[3]); for (let j = 0; j < 5; j++) { const u = -0.62 + j * 0.31; B.clump(p[0] + k * u, y, p[2] - s * u, q() * 6.28, 0.6 + q() * 0.12, ...(j % 2 ? c : C[i % C.length])); } } else if (i % 3) sh('boxS', p[0], y + 0.04, p[2], 0.62); else B.clump(p[0], y, p[2], i, 0.85, ...c); });
  for (const f of D.grow) f(B, sh);   // своя зелень домов
}
