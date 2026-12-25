// Mirabad Avenue — мелочи по фотографии улицы: щит-стрелка «SOTUV OFISI», чёрная стела, жёлто-чёрные блоки у парковки, белые электрокары.
// Названия и знаки принадлежат их владельцам.
import { H0, frAt, bar, cyl, disc, lathe, Geo } from './kit.js';
import { seg } from './mstreet.js';

const Y = H0 + 0.12, FUT = 'Futura, "Avenir Next", "Century Gothic", Montserrat, sans-serif', SCR = '"Snell Roundhand", "Apple Chancery", "Brush Script MT", cursive';
// пластина-стрелка: прямоугольник с острым концом; s — куда смотрит остриё вдоль стены (1 или −1)
function arrow(G, F, u0, u1, tip, v0, v1, d, t) {
  const m = (v0 + v1) / 2, P = F.p.bind(F), r = tip > u1, a = r ? u0 : u1, b = r ? u1 : u0, L = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; G.qn(...L.map(([u, v]) => P(u, v, d)));
  if (r) G.qn(P(b, v0, d), P(tip, m, d), P(b, v1, d), P(b, m, d)); else G.qn(P(b, v1, d), P(tip, m, d), P(b, v0, d), P(b, m, d));
  const E = r ? [[a, v0], [b, v0], [tip, m], [b, v1], [a, v1]] : [[a, v1], [b, v1], [tip, m], [b, v0], [a, v0]]; E.forEach((p, i) => { const q = E[(i + 1) % 5]; G.qn(P(p[0], p[1], d - t), P(q[0], q[1], d - t), P(q[0], q[1], d), P(p[0], p[1], d)); });
}
export function extras(D, M, LOGO) {
  const C = M.c, at = (x, z) => [x + C[0], z + C[1]], LP = (D.ed.roads.lampPts || []).filter(l => Math.abs(l[0] - C[0] - 84) < 6), clear = z => { for (let i = 0; i < 8 && LP.some(l => Math.abs(l[1] - C[1] - z) < 4.5); i++) z += 1.5; return z; };   // не вплотную к фонарю
  // ---------- щит-стрелка к офису продаж: золотая подложка, белое поле, серая стойка ----------
  for (const [lx, lz] of [[83.3, -103.6]]) {
    const [x, z] = at(lx, clear(lz)), p = D.part('mxs' + Math.round(z)); p.r = 260; const G = p.core; G.s('metal', 0x8c9296); cyl(G, x, z, Y, Y + 0.05, 0.24, 0.24, 16, 't'); cyl(G, x, z, Y + 0.05, Y + 5.7, 0.085, 0.075, 14);
    for (const [r, s] of [[Math.PI / 2, 1], [-Math.PI / 2, -1]]) {
      const W = 3, F = frAt(x, z, r, W, Y), X = u => s > 0 ? u : W - u, q = (a, b, v, w, d, t, tip) => arrow(G, F, Math.min(X(a), X(b)), Math.max(X(a), X(b)), X(tip), v, w, d, t);
      G.s('gold', 0xb98534); q(0.3, 2.42, 3.32, 5.6, 0.12, 0.13, 3.42); G.s('dark', 0x17181a); q(-0.06, 2.0, 3.42, 5.42, 0.2, 0.1, 2.86); G.s('white', 0xf1f1ee, 2, 1); q(0.02, 1.96, 3.5, 5.34, 0.225, 0.03, 2.72);
      const o = { c: '#17181a', ff: FUT }; D.signs.logo(LOGO.map(e => ({ ...e, c: 0x17181a })), F, X(0.25), 4.86, 0.226, 0.34, { t: 0.006 }); D.signs.add('MIRABAD AVENUE', F, X(1.24), 4.96, 0.232, 0.13, { ...o, f: '700', ls: 0.04, w: 1.5 }); D.signs.add('SOTUV OFISI', F, X(1.2), 4.36, 0.232, 0.32, { ...o, f: '800', w: 2.2 }); D.signs.add('Офис продаж', F, X(0.74), 4.02, 0.232, 0.13, { ...o, f: '500' }); D.signs.add('GOLDEN HOUSE', F, X(1.02), 3.68, 0.232, 0.13, { c: '#a9782c', ff: FUT, f: '700', ls: 0.04, w: 1.5 });
    }
    D.circ.push([x, z, 0.14, H0 - 1, 4]);
  }
  // ---------- чёрная стела со знаком, стрелками и подсветкой ----------
  for (const [lx, lz, s] of [[83.4, 95.6, 1], [83.4, -199.4, 1]]) {
    const [x, z] = at(lx, clear(lz)), p = D.part('mxt' + Math.round(z)); p.r = 220; const G = p.core, W = 1.2, a = frAt(x, z, 0, W + 0.3, Y); G.s('stoneS', 0x6f6e6b, 1, 0.5); bar(G, a, 0, W + 0.3, 0, 0.12, -0.36, 0.36, 'flrkt');
    for (const r of [0, Math.PI]) { const F = frAt(x, z, r, W, Y); G.s('dark', 0x101113); bar(G, F, 0, W, 0.12, 4.1, 0, 0.17, 'flrt'); G.s('glow', 0xf4f6f8); const c = W / 2, L = (x0, y0, x1, y1, w = 0.03) => seg(G, F, c + x0, y0, c + x1, y1, w, 0.176, 0);
      D.signs.add('Mirabad', F, c, 3.52, 0.178, 0.27, { c: '#f5f6f7', ff: SCR, f: '600', w: 0.98 }); D.signs.logo(LOGO.map(e => ({ ...e, c: 0xf2f4f5 })), F, c, 2.72, 0.172, 0.56, { t: 0.006 }); D.signs.add('P', F, c, 2.12, 0.178, 0.36, { c: '#f5f6f7', ff: FUT, f: '800' });
      for (const q of [-0.2, 0, 0.2]) for (const e of [-1, 1]) L(q + 0.07, 1.66 + e * 0.16, q - 0.07, 1.66, 0.034); L(0, 0.5, 0, 1.2, 0.028); }
    D.solid([[[x - 0.75, z - 0.36], [x + 0.75, z - 0.36], [x + 0.75, z + 0.36], [x - 0.75, z + 0.36]]], 4); D.light(x, z + s, 5, '225,232,245', 0.35);
  }
  // ---------- бетонные блоки вдоль стоянки, зигзагом: жёлтый, чёрный ----------
  const Bk = [[], []], K = 1.24; for (const k in M.bl) { const z0 = M.z['DCBA'.indexOf(k)] + 17, z1 = M.z['DCBA'.indexOf(k) + 1] - 17; for (let z = z0; z + 5 * K < z1; z += 5 * K + 4.6) {
    const m = z + 2.5 * K; if (M.portal[k].some(p => Math.abs(p - m) < 9.5)) continue; for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1, w = at(78.72, z + (i + 0.5) * K); Bk[i % 2].push([w[0], Y, w[1], Math.PI / 2 + s * 0.2]); } const w = at(78.72, m); (D.boxes ||= []).push([w[0], w[1], Math.PI / 2, 5 * K, 0.5, 0.3]); } }
  Bk.forEach((L, i) => { const G = new Geo(64), F = frAt(0, 0, 0, K, 0), P = F.p.bind(F), w = 0.19, t = 0.12, h = 0.27, c = i ? 0x25282c : 0xd79a1e; G.s('smooth', c, 1, 0.6); G.qn(P(0, 0, w), P(K, 0, w), P(K, h, t), P(0, h, t)); G.qn(P(K, 0, -w), P(0, 0, -w), P(0, h, -t), P(K, h, -t)); G.qn(P(0, h, t), P(K, h, t), P(K, h, -t), P(0, h, -t)); G.qn(P(0, 0, -w), P(0, 0, w), P(0, h, t), P(0, h, -t)); G.qn(P(K, 0, w), P(K, 0, -w), P(K, h, -t), P(K, h, t)); D.many(G, D.fm, L, 150, false); });
  // ---------- белые электрокары у входа ----------
  { const G = new Geo(1024), Wd = 1.3, L = 2.7, side = F => { for (const [a, b] of [[0.16, 1.2], [1.32, 2.36]]) { G.s('dark', 0x15181b); bar(G, F, a, b, 1.02, 1.66, 0, 0.012, 'f'); } G.s('metal', 0x9aa0a4); bar(G, F, 1.23, 1.29, 0.44, 1.7, 0, 0.012, 'f'); bar(G, F, 1.34, 1.52, 0.86, 0.9, 0.01, 0.04, 'flrtb'); G.s('gold', 0xb98534); bar(G, F, 0.1, 2.6, 0.72, 0.75, 0, 0.008, 'f'); };
    const A = frAt(0, 0, 0, Wd, 0), V = (r, w) => frAt(0, 0, r, w, 0), P = A.p.bind(A); G.s('white', 0xf0f1f0, 3, 3); bar(G, A, 0, Wd, 0.36, 1.0, -L / 2, L / 2, 'flrkb'); { const t0 = 0.06, h = 1.84, e = 0.1, U = [[0, -L / 2], [Wd, -L / 2], [Wd, L / 2], [0, L / 2]], T = [[t0, -L / 2 + e], [Wd - t0, -L / 2 + e], [Wd - t0, L / 2 - 0.34], [t0, L / 2 - 0.34]]; void T; void U; bar(G, A, 0, Wd, 1.0, 1.76, -L / 2, L / 2 - 0.3, 'lrk'); G.qn(P(0, 1.0, L / 2), P(Wd, 1.0, L / 2), P(Wd, 1.76, L / 2 - 0.3), P(0, 1.76, L / 2 - 0.3)); for (const [u, q] of [[0, 1], [Wd, 0]]) { const a = P(u, 1.0, L / 2 - 0.3), b = P(u, 1.0, L / 2), c = P(u, 1.76, L / 2 - 0.3); q ? G.qn(a, b, c, a) : G.qn(b, a, c, b); } bar(G, A, -0.03, Wd + 0.03, 1.76, h, -L / 2 - 0.04, L / 2 - 0.26, 'flrktb'); }
    { const w = V(Math.PI / 2, L), v = V(-Math.PI / 2, L), o = f => ({ ...f, p: (u, y, d) => f.p(u, y, d + Wd / 2) }); side(o(w)); side(o(v)); } G.s('dark', 0x14171a); G.qn(P(0.1, 1.06, L / 2 - 0.014), P(Wd - 0.1, 1.06, L / 2 - 0.014), P(Wd - 0.12, 1.7, L / 2 - 0.264), P(0.12, 1.7, L / 2 - 0.264)); { const B = frAt(0, 0, Math.PI, Wd, 0); bar(G, B, 0.14, Wd - 0.14, 1.06, 1.66, L / 2, L / 2 + 0.012, 'f'); G.s('smooth', 0x9c1c1c); for (const u of [0.06, Wd - 0.18]) bar(G, B, u, u + 0.12, 0.62, 0.86, L / 2, L / 2 + 0.02, 'flrtb'); G.s('white', 0xe9eae8); bar(G, B, 0.42, 0.88, 0.5, 0.62, L / 2, L / 2 + 0.015, 'f'); }
    G.s('glow', 0xf2f4f6); for (const u of [0.08, Wd - 0.28]) bar(G, A, u, u + 0.2, 0.66, 0.78, L / 2, L / 2 + 0.02, 'f'); G.s('dark', 0x202326); bar(G, A, 0.02, Wd - 0.02, 0.24, 0.42, -L / 2 - 0.05, L / 2 + 0.05, 'flrktb');
    for (const [u, r] of [[Wd / 2 - 0.02, Math.PI / 2], [Wd / 2 - 0.02, -Math.PI / 2]]) for (const d of [-0.86, 0.86]) { const F = V(r, 0), n = 16; for (const [R, e, c] of [[0.25, 0.02, 0x17181a], [0.14, 0.032, 0xb9bec1]]) { G.s(c === 0x17181a ? 'dark' : 'metal', c); const q = i => { const a = i / n * Math.PI * 2; return [Math.cos(a) * R, 0.25 + Math.sin(a) * R]; }; for (let i = 0; i < n; i += 2) { const a = q(i), b = q(i + 1), g = q(i + 2); G.qn(F.p(d, 0.25, u + e), F.p(d + a[0], a[1], u + e), F.p(d + b[0], b[1], u + e), F.p(d + g[0], g[1], u + e)); } } G.s('dark', 0x17181a); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, k = 0.25; G.qn(F.p(d + Math.cos(b) * k, 0.25 + Math.sin(b) * k, u - 0.14), F.p(d + Math.cos(b) * k, 0.25 + Math.sin(b) * k, u + 0.02), F.p(d + Math.cos(a) * k, 0.25 + Math.sin(a) * k, u + 0.02), F.p(d + Math.cos(a) * k, 0.25 + Math.sin(a) * k, u - 0.14)); } }
    const S = [[65.0, -207.5, 0], [65.1, -203.9, 0.05], [65.0, 160.5, Math.PI]].map(([x, z, r]) => { const w = at(x, z); (D.boxes ||= []).push([w[0], w[1], r, Wd, L, 1.8]); return [w[0], Y, w[1], r]; }); D.many(G, D.fm, S, 170, true); }
}
void [disc, lathe];
