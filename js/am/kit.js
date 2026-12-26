// Амирсой — детали горных домов: дощатые стены, окна в тёмных рамах, крыши под толстым снегом с округлым краем.
import { bar, box, frAt, rect } from '../tc/kit.js';
import { def } from '../tc/mat.js';

def('amW', 'panel', { j: 0.013, jd: 0.6, hz: 1, tv: 0.12, bv: 0.7, g: 1.2, r: 0.74 });           // обшивка доской
def('amS', 'plain', { r: 0.88, g: 0.35 });                                                        // снег
def('amV', 'win', { mx: 0.05, si: 0.05, tp: 0.05, dep: 0.1, fw: 0.05, nx: 2, tr: 0, fr: 0x2b1a10, lit: 0.62, cur: 0.4, lc: 0xffc988, le: 1.1 });   // окно в раме
def('amG', 'glass', { mv: 0.06, mh: 0.08, sp: 0, tr: 2.2, f0: 0.14, tilt: 0.004, fr: 0x2a1c13, sc: 0x2a1c13, lit: 1, bl: 0, lc: 0xffcf94, le: 1.2, dk: 0.15, int: 4, rd: 7 });   // витрина кафе
def('amB', 'glass', { mv: 0.03, mh: 0.03, sp: 0, f0: 0.34, tilt: 0.004, fr: 0x15181b, sc: 0x15181b, lit: 0, bl: 0, dk: 0.7, int: 0 });   // тонированные стёкла
def('amK', 'plain', { r: 0.13, m: 0.35, g: 0.02 });                                              // чёрный глянец кабин
def('amP', 'panel', { j: 0.012, jd: 0.4, of: 0.5, tv: 0.12, bv: 0.4, g: 1.3, r: 0.9 });           // мощение
export const SNOW = 0xb4bac3, TRIM = 0x3a2213, WOODS = [0xa5632f, 0x9b5a2a, 0xb06d38, 0x8c4f26];

// окно: стекло + тёмная рама с выступом, на нижней полке — снег
export function win(p, F, u, v, w, h, o = {}) {
  const G = p.core, N = p.near, t = o.t ?? 0.13, c = o.c ?? TRIM; G.s('amV', 0x2b1a10, w, h, (F.x * 7 + u * 13 + v * 31) & 255); rect(G, F, u, u + w, v, v + h, 0.03, 1, 1);
  N.s('wood', c); bar(N, F, u - t, u + w + t, v + h, v + h + t, 0, 0.1, 'flrtb'); bar(N, F, u - t, u + w + t, v - t, v, 0, 0.13, 'flrtb'); for (const a of [u - t, u + w]) bar(N, F, a, a + t, v, v + h, 0, 0.1, 'flr'); N.s('amS', SNOW); bar(N, F, u - t + 0.02, u + w + t - 0.02, v, v + 0.07, 0.04, 0.15, 'flrt');
}
export function door(p, F, u, y0 = 0, w = 1.05, h = 2.15) { const N = p.near; p.core.s('wood', 0x4a2c19); rect(p.core, F, u, u + w, y0, y0 + h, 0.03); N.s('wood', TRIM); bar(N, F, u - 0.13, u + w + 0.13, y0 + h, y0 + h + 0.14, 0, 0.1, 'flrtb'); for (const a of [u - 0.13, u + w]) bar(N, F, a, a + 0.13, y0, y0 + h, 0, 0.1, 'flr'); N.s('wood', 0x5c3820); for (const [a, b] of [[0.12, 0.95], [1.1, h - 0.15]]) bar(N, F, u + 0.14, u + w - 0.14, y0 + a, y0 + b, 0.03, 0.06, 'flrtb'); N.s('metal', 0xbfc3c6); bar(N, F, u + w - 0.12, u + w - 0.08, y0 + 0.92, y0 + 1.18, 0.05, 0.1, 'flrtb'); }

// снег на двускатной крыше: P(s, y, t) — поперёк, вверх, вдоль конька; W — полуширина со свесом, L — полудлина, yr(s) — высота крыши
function snow(G, P, dv, W, L, yr, th) {
  const S = [], add = (s, h) => S.push([s, yr(Math.min(W, Math.abs(s))) + h]); add(-W - 0.03, 0.02); add(-W - 0.12, th * 0.3); add(-W - 0.08, th * 0.72); add(-W + 0.12, th * 0.98); add(-W + 0.5, th * 1.05); add(-W * 0.5, th); add(-0.7, th * 0.98); S.push([0, yr(0) + th * 0.86]); for (let i = 6; i >= 0; i--) S.push([-S[i][0], S[i][1]]);
  const n = S.length, N = S.map((_, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }), T = [[-L - 0.1, 0.5], [-L + 0.02, 0.86], [-L + 0.35, 1], [L - 0.35, 1], [L - 0.02, 0.86], [L + 0.1, 0.5]];
  const R = T.map(([t, k], j) => S.map(([s, y], i) => { const b = yr(Math.min(W, Math.abs(s))), e = j === 0 ? -0.8 : j === 1 ? -0.5 : j === 4 ? 0.5 : j === 5 ? 0.8 : 0, f = Math.sqrt(1 - e * e); return G.v(...P(s, b + (y - b) * k, t), ...dv(N[i][0] * f, N[i][1] * f, e), s, t); }));
  for (let j = 0; j + 1 < T.length; j++) for (let i = 0; i + 1 < n; i++) { const a = R[j][i], b = R[j][i + 1], c = R[j + 1][i + 1], d = R[j + 1][i]; G.t(a, d, c); G.t(a, c, b); }
  for (const e of [0, 5]) { const t = T[e][0], s = e ? 1 : -1, nn = dv(0, 0, s); for (let i = 0; i + 1 < n; i++) { const A = S[i], B = S[i + 1], q = ([x, y]) => { const b = yr(Math.min(W, Math.abs(x))); return [P(x, b - 0.02, t), P(x, b + (y - b) * 0.5, t)]; }, [a0, a1] = q(A), [b0, b1] = q(B); s > 0 ? G.q(a0, b0, b1, a1, nn, 0, 0, 1, 1) : G.q(b0, a0, a1, b1, nn, 0, 0, 1, 1); } }
}
// Двускатный объём: щипец смотрит вперёд (r), конёк — вглубь. o: x, z, r, w, d, y, h — стена до карниза, rise — подъём конька, ov/of — свесы вбок и вперёд, col, base — высота цоколя, dn — на сколько цоколь уходит вниз
export function gable(D, p, o) {
  const G = p.core, { x, z, r, w, d, y, h, rise } = o, c = Math.cos(r), s = Math.sin(r), ov = o.ov ?? 0.95, of = o.of ?? 1.3, col = o.col ?? WOODS[0], base = o.base ?? 0.6, dn = o.dn ?? 4, th = o.th ?? 0.42, trim = o.trim ?? TRIM;
  const P = (a, v, t) => [x + c * a + s * t, v, z - s * a + c * t], dv = (a, v, t) => [c * a + s * t, v, -s * a + c * t], W = w / 2 + ov, L = d / 2 + of, k = rise / (w / 2), yr = a => y + h + 0.16 + rise - k * a;
  const FF = frAt(...[x + s * d / 2, z + c * d / 2], r, w, y), FB = frAt(x - s * d / 2, z - c * d / 2, r + Math.PI, w, y), FR = frAt(x + c * w / 2, z - s * w / 2, r + Math.PI / 2, d, y), FL = frAt(x - c * w / 2, z + s * w / 2, r - Math.PI / 2, d, y);
  for (const F of [FF, FB, FR, FL]) { G.s('stone', 0x8b8378, 0.62, 0.3, x & 255); bar(G, F, -0.08, F.len + 0.08, -dn, base, 0, 0.08, 'flrt'); G.s('amW', col, 3.2, 0.17, (x + F.nx * 9) & 255); rect(G, F, 0, F.len, base, h); }
  for (const F of [FF, FB]) { G.s('amW', col, 3.2, 0.17, x & 255); G.tri(F.p(0, h), F.p(w, h), F.p(w / 2, h + rise), [0, h / 0.17, w / 3.2, h / 0.17, w / 6.4, (h + rise) / 0.17]); G.s('wood', trim); bar(G, F, -0.03, w + 0.03, h - 0.12, h + 0.1, 0, 0.07, 'flrtb'); }
  G.s('wood', trim); for (const F of [FF, FB, FR, FL]) { bar(G, F, -0.05, 0.17, base, h, 0, 0.05, 'fr'); bar(G, F, F.len - 0.17, F.len + 0.05, base, h, 0, 0.05, 'fl'); }
  // доски по краям крыши, подшивка, карнизы
  for (const e of [-1, 1]) for (const f of [-1, 1]) { const a0 = P(0, yr(0) + 0.02, f * L), a1 = P(e * W, yr(W) + 0.02, f * L), dy = 0.3, b0 = P(0, yr(0) - dy, f * L), b1 = P(e * W, yr(W) - dy, f * L), q = e * f > 0 ? [b0, b1, a1, a0] : [b1, b0, a0, a1]; G.s('wood', trim); G.qn(...q); }
  for (const e of [-1, 1]) { const y0 = yr(0) - 0.16, y1 = yr(W) - 0.16; G.s('amW', 0x8a5a34, 3, 0.16); const q = [P(0, y0, -L), P(0, y0, L), P(e * W, y1, L), P(e * W, y1, -L)]; e > 0 ? G.qn(q[0], q[3], q[2], q[1], 0, 0, W / 3, L * 2 / 0.16) : G.qn(...[q[3], q[0], q[1], q[2]], 0, 0, W / 3, L * 2 / 0.16); G.s('wood', trim); const m = [P(e * W, yr(W) - 0.3, -L), P(e * W, yr(W) - 0.3, L), P(e * W, yr(W) + 0.03, L), P(e * W, yr(W) + 0.03, -L)]; e > 0 ? G.qn(m[1], m[0], m[3], m[2]) : G.qn(...m); }
  G.s('amS', SNOW); snow(G, P, dv, W, L, yr, th);
  // сосульки
  if (!o.lite) { p.near.s('amV', 0xcfe2ee, 1, 1); p.near.s('smooth', 0xc9dbe8); const N = p.near; for (const e of [-1, 1]) for (let t = -L + 0.4, i = 0; t < L - 0.3; t += 0.55 + ((i * 37 + x * 3 | 0) % 7) * 0.13, i++) { const l = 0.16 + ((i * 53 + z | 0) % 9 + 9) % 9 * 0.045, q = P(e * (W + 0.03), yr(W) - 0.28, t); for (let j = 0; j < 3; j++) { const a = j * 2.094, b = a + 2.094; N.tri([q[0] + Math.cos(b) * 0.026, q[1], q[2] - Math.sin(b) * 0.026], [q[0] + Math.cos(a) * 0.026, q[1], q[2] - Math.sin(a) * 0.026], [q[0], q[1] - l, q[2]]); } } }
  // тёплая линия света под свесом переднего щипца
  if (o.led !== false) { D.led.s('glow', 0xffb868); for (const e of [-1, 1]) { const a = P(0, yr(0) - 0.33, L - 0.12), b = P(e * W, yr(W) - 0.33, L - 0.12), a2 = P(0, yr(0) - 0.39, L - 0.12), b2 = P(e * W, yr(W) - 0.39, L - 0.12); e > 0 ? D.led.qn(a2, b2, b, a) : D.led.qn(b2, a2, a, b); } }
  return { FF, FB, FR, FL, P, dv, yr, W, L };
}
// перила: стойки и три доски
export function rail(G, F, u0, u1, v, d, h = 1, col = 0x6b3f22) { G.s('wood', col); const n = Math.max(1, Math.round((u1 - u0) / 1.7)); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; bar(G, F, u - 0.05, u + 0.05, v, v + h, d - 0.05, d + 0.05, 'flrk'); } for (const [a, b] of [[0.18, 0.3], [0.44, 0.56], [0.7, 0.82]]) bar(G, F, u0, u1, v + a, v + b, d - 0.02, d + 0.02, 'fktb'); bar(G, F, u0 - 0.06, u1 + 0.06, v + h, v + h + 0.06, d - 0.08, d + 0.08, 'fktblr'); G.s('amS', SNOW); bar(G, F, u0 - 0.04, u1 + 0.04, v + h + 0.06, v + h + 0.15, d - 0.07, d + 0.07, 'fktlr'); }
// балкон на столбах вдоль стены
export function balcony(p, F, u0, u1, v, dp, posts = true) {
  const G = p.core, N = p.near; G.s('wood', TRIM); bar(G, F, u0, u1, v - 0.22, v, 0, dp, 'flrb'); G.s('amS', SNOW); bar(G, F, u0 + 0.02, u1 - 0.02, v, v + 0.05, 0, dp - 0.02, 't'); rail(N, F, u0 + 0.06, u1 - 0.06, v, dp - 0.08); for (const [u, s] of [[u0 + 0.06, -1], [u1 - 0.06, 1]]) { const S = F.side(u, s, 0, dp); rail(N, S, 0.05, dp - 0.08, v, 0); }
  if (posts) { G.s('wood', TRIM); for (const u of [u0 + 0.12, u1 - 0.12]) bar(G, F, u - 0.12, u + 0.12, -3, v - 0.2, dp - 0.3, dp - 0.06, 'flrk'); }
}
export function lantern(D, p, F, u, v) { const N = p.near; N.s('dark', 0x1d1b19); bar(N, F, u - 0.03, u + 0.03, v + 0.2, v + 0.26, 0, 0.2); bar(N, F, u - 0.08, u + 0.08, v + 0.16, v + 0.2, 0.06, 0.24); bar(N, F, u - 0.07, u + 0.07, v - 0.12, v - 0.09, 0.08, 0.22); D.led.s('glow', 0xffc070); bar(D.led, F, u - 0.055, u + 0.055, v - 0.09, v + 0.16, 0.095, 0.205, 'flrk'); N.s('glow', 0xffd9a0); bar(N, F, u - 0.05, u + 0.05, v - 0.09, v + 0.16, 0.1, 0.2, 'flrk'); }
export function chimney(p, x, y, z, r, h) { const G = p.core; G.s('stone', 0x8b8378, 0.5, 0.26, x & 255); box(G, x, y, z, 0.95, h, 0.75, r, 'flrk'); G.s('stoneS', 0x6e675e, 1, 0.5); box(G, x, y + h, z, 1.15, 0.14, 0.95, r); G.s('amS', SNOW); box(G, x, y + h + 0.14, z, 1.05, 0.22, 0.85, r, 'flrkt'); }
