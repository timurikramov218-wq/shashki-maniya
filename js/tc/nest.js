// Ташкент-Сити — жилой комплекс с самой высокой башней города (266,5 м): пять объёмов со своими фасадами,
// оранжевые технические этажи, шпиль; две башни пониже, каменный стилобат и низкий офис продаж.
import { H0, clamp, lerp, rng, frame, fillet, path, strip, ring, band, flat, off, obb, quad, box, cyl, bar, rect, walls, tube, cen, parapet, len2, prof, hip } from './kit.js';
import { def } from './mat.js';

def('grW', 'win', { mx: 0.2, si: 0.3, tp: 0.32, dep: 0.42, nx: 2, tr: 0.36, fr: 0x59636c, lit: 0.4, cur: 0.45, r: 0.6, g: 0.15 });
def('grB', 'win', { mx: 0.42, si: 0.35, tp: 0.35, dep: 0.45, nx: 2, tr: 0.36, fr: 0x4d5359, lit: 0.4, cur: 0.45, r: 0.7, g: 0.5 });
def('grS', 'win', { mx: 0.55, si: 0.1, tp: 0.75, dep: 0.5, nx: 2, tr: 0.32, fr: 0x33393f, lit: 0.55, cur: 0.25, r: 0.8, g: 0.8, bh: 0.6, bw: 1.2 });
def('cwN', 'glass', { mv: 0.06, mh: 0.07, sp: 0.75, tr: 2.3, f0: 0.3, tilt: 0.012, fr: 0xaab4bd, sc: 0x51677d, lit: 0.36, bl: 0.4 });
def('cwD', 'glass', { mv: 0.05, mh: 0.06, sp: 0.8, f0: 0.26, tilt: 0.01, fr: 0x5a646d, sc: 0x2f3b47, lit: 0.3, bl: 0.4, dk: 0.4 });
def('shop', 'glass', { mv: 0.09, mh: 0.1, sp: 0, tr: 3.1, f0: 0.1, tilt: 0.004, fr: 0x2c2f33, sc: 0x2c2f33, lit: 1, bl: 0, lc: 0xffe6c4, le: 1.5, dk: 0, int: 3, rd: 7 });
def('cafe', 'glass', { mv: 0.08, mh: 0.09, sp: 0, tr: 2.9, f0: 0.09, tilt: 0.004, fr: 0x2b2622, sc: 0x2b2622, lit: 1, bl: 0, lc: 0xffd49a, le: 1.5, dk: 0, int: 4, rd: 7 });
def('hallG', 'glass', { mv: 0.09, mh: 0.1, sp: 0, tr: 3.1, f0: 0.1, tilt: 0.004, fr: 0x2c2f33, sc: 0x2c2f33, lit: 1, bl: 0, lc: 0xffe0b4, le: 1.5, dk: 0, int: 2, rd: 12 });
def('ledV', 'led', { md: 0, e: 2, dy: 0, da: 0xc2c8cd });

const W0 = 0xe8e9e8, BEI = 0xd2c3ab, ORA = 0xd9782d, CY = 0x35d6ff;
// объём: стены стилем st этажами по fh, светлая рама по углам и верху
function vol(D, p, R, y0, y1, st, col, cw, fh, o = {}) {
  const G = p.core, n = Math.round((y1 - y0) / fh); G.s(st, col, cw, (y1 - y0) / n, o.seed || 1); walls(G, R, y0, y1, { nv: n, cw }); if (o.edge !== undefined) { G.s('white', o.edge); R.forEach((q, i) => { const a = R[(i + R.length - 1) % R.length], b = R[(i + 1) % R.length], F = frame(q, b, y0), E = frame(a, q, y0), cr = F.tx * E.nx + F.tz * E.nz; if (cr > 0) return; bar(G, F, -0.12, 0.62, 0, y1 - y0, 0, 0.14, 'fr'); bar(G, E, E.len - 0.62, E.len + 0.12, 0, y1 - y0, 0, 0.14, 'fl'); }); const W = path(R); band(G, W, y1 - 0.7, 0.9, 0.16, -0.5); }
  if (o.top !== false) { G.s('gravel', 0x8b8984); flat(G, off(R, -0.3), y1 + 0.05); } return n;
}
export function nest(D) {
  const P = id => D.P.get(id).R, p = D.part('nest'), G = p.core, N = p.near, y5 = H0 + 21;
  // ---------- главная башня ----------
  const mid = [[1330692191, 0], [1330692192, 1], [1330692194, 2], [1330692193, 3]], band0 = [150, 126, 112, 168], tops = [246.5, 236.5, 256.5, 246.5], fh = 3.6;
  mid.forEach(([id, k]) => {
    const R = P(id), y1 = H0 + tops[k], yb = H0 + band0[k], bh = 7.2, lo = ['grW', 'grB', 'grW', 'grW'][k], hi = ['cwN', 'grB', 'grW', 'cwD'][k], c0 = [W0, BEI, W0, 0xcfd3d6][k], c1 = [0x7fa2c4, BEI, W0, 0x5f7a94][k], cw = 3.1;
    vol(D, p, R, H0 + 8, yb, lo, c0, cw, fh, { edge: k === 1 ? BEI : W0, top: false, seed: 11 + k * 40 });
    // технические этажи: утопленное тёмное стекло и оранжевые рёбра
    const I = off(R, -1.1); G.s('cwD', 0x3a444d, 1.5, bh / 2, 5); walls(G, I, yb, yb + bh, { nv: 2 }); G.s('panel', ORA, 1.5, 3.6); for (let i = 0; i < R.length; i++) { const F = frame(R[i], R[(i + 1) % R.length], yb), m = Math.max(1, Math.round(F.len / 1.55)); if (F.len < 2) continue; for (let j = 0; j <= m; j++) { const u = clamp(F.len * j / m, 0.12, F.len - 0.12); bar(G, F, u - 0.11, u + 0.11, 0, bh, -0.75, 0.05, 'flr'); } } G.s('panel', ORA, 3, 1); flat(G, R, yb + bh, false); G.s('panel', ORA, 3, 1); flat(G, R, yb, true); band(G, path(R), yb + bh - 0.1, 0.55, 0.15, -0.2); band(G, path(R), yb - 0.45, 0.55, 0.15, -0.2);
    vol(D, p, R, yb + bh, y1, hi, c1, k === 0 || k === 3 ? 1.55 : cw, fh, { edge: k === 1 ? BEI : W0, seed: 31 + k * 40 }); G.s('white', W0); sw(G, R, y1, 1.3);
    // балконы вразбежку на гранях
    const q = rng(k * 91 + 7); for (let i = 0; i < R.length; i++) { const F = frame(R[i], R[(i + 1) % R.length], 0); if (F.len < 8) continue; const m = Math.round(F.len / cw), w = F.len / m, nf = Math.floor((yb - H0 - 8) / fh), nh = Math.floor((y1 - yb - bh) / fh); const col = [2, Math.max(3, m - 3)]; for (let f = 2; f < nf; f++) for (const c of col) { if ((f + c) % 3 === 0 || q() < 0.12) continue; const y = H0 + 8 + (yb - H0 - 8) / Math.round((yb - H0 - 8) / fh) * f; G.s('white', k === 1 ? BEI : 0xd6d8d8); bar(G, F, c * w + 0.1, (c + 1) * w - 0.1, y - 0.12, y + 1.0, 0, 0.62, 'flrtb'); }
      if (k === 0 || k === 3) { G.s('dark', 0x23282d); for (let f = 1; f < nh; f++) if (f % 9 !== 0) { const y = yb + bh + (y1 - yb - bh) / Math.round((y1 - yb - bh) / fh) * f, c = Math.floor(m / 2) + (f % 2 ? 0 : 0.5); bar(G, F, c * w + 0.25, c * w + 1.5, y + 0.4, y + 2.6, 0.02, 0.06, 'f'); } } }
  });
  // оранжевые вертикали между объёмами, белые торцы
  for (const [a, b, y, c] of [[[322.9, 480.7], [324.6, 480.85], 236, ORA], [[342.6, 497], [342.4, 500], 230, ORA], [[322.2, 522.4], [320.4, 522.2], 232, W0], [[302.9, 502.8], [303, 500.6], 240, ORA]]) { const F = frame(b, a, H0 + 8); G.s('panel', c, 1, 3.6); bar(G, F, -0.1, F.len + 0.1, 0, y - 8, -1.2, 0.35, 'flrt'); }
  const co = P(1330692195), y0 = H0 + 236, y1 = H0 + 266.5; G.s('louver', 0x4a525a, 3, 0.6); walls(G, co, y0, y1, { nv: 40 }); G.s('panel', ORA, 3, 1); band(G, path(co), y1 - 1.3, 1.3, 0.25, -0.5); G.s('gravel', 0x6d6f70); flat(G, off(co, -0.4), y1 - 0.4);
  const c = cen(co); G.s('metal', 0x8e979f); lat3(G, c[0], c[1], y1 - 0.4, y1 + 17, 1.5, 0.5); cyl(G, c[0], c[1], y1 + 17, y1 + 33, 0.32, 0.06, 6); G.s('glow', 0xff3322); box(G, c[0], y1 + 16.4, c[1], 0.7, 0.5, 0.7); for (const [dx, dz] of [[-7, -5], [6, 4], [-5, 5]]) { G.s('metal', 0x9aa2aa); box(G, c[0] + dx, y1 - 0.4, c[1] + dz, 4, 2.6, 3, 0.08); }
  // ночь: бирюзовые линии по рёбрам, экран-флаг на верхней половине северо-восточного объёма
  const L = D.led; L.s('ledV', CY); for (const [id, k] of mid) { const R = P(id); R.forEach((q, i) => { const b = R[(i + 1) % R.length], F = frame(q, b, H0); if (F.len < 8) return; for (const u of [0.35, F.len - 0.35]) bar(L, F, u - 0.12, u + 0.12, 9, tops[k], 0.2, 0.34, 'f'); }); const W = path(R); band(L, W, H0 + band0[k] - 0.3, 0.3, 0.36, 0.2, 'o'); band(L, W, H0 + tops[k] - 0.2, 0.35, 0.36, 0.2, 'o'); }
  { const R = P(1330692191), i = R.map((q, i) => [i, frame(q, R[(i + 1) % R.length], H0)]).filter(([, F]) => F.len > 15); for (const [, F] of i) { L.s('flag', 0xffffff); rect(L, F, 1.2, F.len - 1.2, band0[0] + 9, tops[0] - 2, 0.3, 1, 1); } }
  // ---------- башня с балконами (25 этажей), запад ----------
  { const R = P(1042608521), y = H0 + 9, f = 3.3, n = 23, t = y + n * f, q = rng(5); G.s('grW', 0xeceded, 3, f, 3); walls(G, R, y, t, { nv: n, cw: 3 }); G.s('gravel', 0x8b8984); flat(G, off(R, -0.3), t + 0.4); G.s('white', 0xf1f2f1); sw(G, R, t, 1.4);
    for (let i = 0; i < 4; i++) { const F = frame(R[i], R[(i + 1) % 4], 0), m = Math.max(3, Math.round(F.len / 4.1)), w = F.len / m; for (let k = 0; k < n; k++) { const yy = y + k * f; G.s('white', 0xf1f2f1); bar(G, F, -0.9, F.len + 0.9, yy - 0.14, yy + 0.14, 0, 0.95, 'ftb'); for (let j = 0; j < m; j++) { const r = q(); if (r < 0.36) continue; const a = j * w + (k % 2 ? 0.1 : w * 0.3), b = Math.min(F.len + 0.6, a + w * (r > 0.8 ? 1 : 0.62)); G.s('white', r > 0.93 ? ORA : 0xf1f2f1); bar(G, F, a, b, yy + 0.14, yy + 1.15, 0.82, 0.95, 'fktlr'); } } }
    const L = D.led; L.s('ledV', CY); for (let i = 0; i < 4; i++) { const F = frame(R[i], R[(i + 1) % 4], 0); bar(L, F, -0.7, -0.45, y, t + 1, 0.9, 1.05, 'f'); } }
  // ---------- башня C (20 этажей), восток: стекло в белых рамах, глухой белый торец ----------
  { const R = P(878651867), y = H0 + 4, f = 3.6, n = 20, t = y + n * f; for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], F = frame(a, b, 0); if (F.len > 35) { const u = F.len * 0.56; G.s('grW', W0, 2.9, f, 8 + i); G.q(F.p(0, y, 0), F.p(u, y, 0), F.p(u, t, 0), F.p(0, t, 0), F.n, 0, 0, Math.round(u / 2.9), n); G.s('cwN', 0x6f9ac8, 1.5, f, 9); G.q(F.p(u, y, 0), F.p(F.len, y, 0), F.p(F.len, t, 0), F.p(u, t, 0), F.n, 0, 0, Math.round((F.len - u) / 1.5), n); G.s('white', 0xf3f3f1); bar(G, F, u - 0.9, u + 0.9, y, t + 1.5, 0, 0.75, 'flrt'); bar(G, F, -0.1, 1.3, y, t + 1.5, 0, 0.75, 'flrt'); } else { G.s('cwN', 0x6f9ac8, 1.5, f, 19); rect(G, F, 0, F.len, y, t, 0, Math.round(F.len / 1.5), n); G.s('white', 0xf3f3f1); for (const u of [0, F.len / 2 - 0.4, F.len - 0.8]) bar(G, F, u, u + 0.8, y, t + 1.5, 0, 0.5, 'flrt'); } for (let k = 5; k < n; k += 5) { G.s('white', 0xf3f3f1); bar(G, F, 0, F.len, y + k * f - 0.25, y + k * f + 0.25, 0, 0.3, 'ftb'); } }
    G.s('white', 0xf3f3f1); sw(G, R, t, 1.5); G.s('gravel', 0x8b8984); flat(G, off(R, -0.3), t + 0.3); G.s('metal', 0xa2a9af); const c = cen(R); box(G, c[0], t + 0.3, c[1], 9, 3, 14, 0.08); G.s('hallG', 0xdde6e8, 2.4, 4); walls(G, R, H0 + 0.1, H0 + 4, { nv: 1, cw: 2.4 }); const L = D.led; L.s('ledV', CY); R.forEach((a, i) => { const F = frame(a, R[(i + 1) % 4], 0); bar(L, F, 0.3, 0.55, y, t + 1, 0.78, 0.95, 'f'); }); }
  // ---------- стилобат ----------
  const pod = (id, h, st, o = {}) => { const R = P(id), y = H0 + 0.1, g = 5; G.s('shop', 0xe2e8e8, 2.4, g, id % 200); walls(G, R, y, y + g, { nv: 1, cw: 2.4 }); if (h > 6) { const n = Math.max(1, Math.round((h - g) / 4)); G.s(st, BEI, o.cw || 3.4, (h - g) / n, id % 100); walls(G, R, y + g, H0 + h, { nv: n, cw: o.cw || 3.4 }); } G.s('stone', BEI, 1.2, 0.6); const W = path(R); band(G, W, y + g - 0.35, 0.7, 0.25, 0); band(G, W, H0 + h - 0.7, 1.7, 0.3, -0.5); G.s('gravel', 0x9a968e); flat(G, off(R, -0.4), H0 + h + 0.1); R.forEach((a, i) => { const F = frame(a, R[(i + 1) % R.length], H0), m = Math.max(1, Math.round(F.len / 6.8)); if (F.len < 3) return; G.s('stone', BEI, 1.2, 0.6); for (let j = 0; j <= m; j++) { const u = clamp(F.len * j / m, 0.45, F.len - 0.45); bar(G, F, u - 0.45, u + 0.45, 0, g, 0, 0.3, 'flr'); } }); };
  pod(1042608520, 9, 'grS'); pod(897512595, 5.4, 'grS'); pod(985496259, 5.4, 'grS'); pod(1042608519, 13, 'grS'); pod(897512594, 21, 'grS'); pod(1042608522, 30, 'grB', { cw: 3 }); pod(897512597, 27, 'grS', { cw: 2.6 });
  // трубчатые перила на крыше семиэтажного корпуса
  { const R = off(P(897512597), -1.2); N.s('metal', 0xcfd4d8); for (const h of [28.6, 29.2, 29.8]) R.forEach((a, i) => { const b = R[(i + 1) % 4]; tube(N, [[a[0], H0 + h, a[1]], [b[0], H0 + h, b[1]]], 0.05, 5); }); path(R, 3).P.forEach(q => cyl(N, q[0], q[1], H0 + 28, H0 + 29.9, 0.05, 0.05, 5)); }
  const Fr = frame(D.B.get(878651866).R[0], D.B.get(878651866).R[1]); for (const [i, u] of [[0, 0.5], [2, 0.45], [2, 0.8], [1, 0.5], [3, 0.3], [3, 0.7]]) { const R = D.B.get(878651866).R, F = frame(R[i % R.length], R[(i + 1) % R.length], 0), q = F.p(F.len * u, 0, 3); D.light(q[0], q[2], 17, '255,215,160', 0.55); D.signs.add(['CAFE', 'MARKET', 'SKY ONE', 'PHARMACY', 'BAKERY', 'FITNESS'][(i * 2 + u * 10 | 0) % 6], F, F.len * u, H0 + 4.75, 0.32, 0.55, { c: '#ffffff' }); }
}
// ферма-мачта: четыре пояса и раскосы
function lat3(G, x, z, y0, y1, w0, w1) { const n = Math.round((y1 - y0) / 1.8), at = (i, k) => { const w = lerp(w0, w1, i / n) / 2; return [x + (k === 0 || k === 3 ? -w : w), lerp(y0, y1, i / n), z + (k < 2 ? -w : w)]; }; for (let k = 0; k < 4; k++) { tube(G, [at(0, k), at(n, k)], 0.1, 4); for (let i = 0; i < n; i++) tube(G, i % 2 ? [at(i, k), at(i + 1, (k + 1) % 4)] : [at(i, (k + 1) % 4), at(i + 1, k)], 0.05, 3); } }
// парапет по верху
function sw(G, R, y, h) { const W = path(R); band(G, W, y - 0.1, h, 0.06, -0.35); strip(G, W, () => [-0.35, y + h - 0.1], () => [-0.35, y]); }

// офис продаж: серый кирпич, наклонные окна, чёрная плоская крыша с большим выносом на колоннах
export function nestOffice(D) {
  const b = D.B.get(897512592), p = D.part('nestoffice'), G = p.core, N = p.near, R = b.R, y = H0 + 0.1, h = 8.2; G.s('brick', 0x8f8a83, 0.25, 0.075); walls(G, R, y, y + h, { nv: h / 0.075, n: r => Math.round(r.len / 0.25) }); G.s('gravel', 0x7d7b77); flat(G, R, y + h);
  R.forEach((a, i) => { const F = frame(a, R[(i + 1) % R.length], y); if (F.len < 9) return; const m = Math.floor(F.len / 4), w = F.len / m; for (let j = 0; j < m; j++) for (const [v, hh] of [[0.5, 3], [4.6, 2.4]]) { const u = j * w + w / 2; G.s('smooth', 0x2a2723); bar(G, F, u - 1.05, u + 1.05, v - 0.12, v + hh + 0.12, 0, 0.16, 'flrtb'); G.s('shop', 0xe2e8e8, 1.05, hh, j); rect(G, F, u - 0.93, u + 0.93, v, v + hh, 0.17, 2, 1); } });
  const Q = off(R, 3.2); G.s('dark', 0x1f2123); const W = path(Q); band(G, W, y + h + 0.2, 0.75, 0, 0, 'o'); flat(G, Q, y + h + 0.95); G.s('panel', 0x2b2d2f, 1.6, 1.6); flat(G, Q, y + h + 0.2, false); G.s('dark', 0x25282a); Q.forEach((q, i) => { const a = off(R, 2.6)[i]; box(G, a[0], y, a[1], 0.4, h + 0.3, 0.4); D.circ.push([a[0], a[1], 0.35, H0 - 1, 6]); });
  const F = R.map((a, i) => frame(a, R[(i + 1) % R.length], y)).sort((a, b) => b.len - a.len)[0], u = F.len / 2; G.s('hallG', 0xdde6e8, 1.4, 6.6, 3); rect(G, F, u - 4.2, u + 4.2, 0, 6.6, 0.2, 6, 1); G.s('stoneS', 0xb7afa2, 1.2, 0.6); bar(G, F, u - 5.2, u - 4.2, 0, 8, 0, 2.6); bar(G, F, u + 4.2, u + 5.2, 0, 8, 0, 2.6); D.signs.add('sky one', F, u, 9.2, 3.35, 1.1, { c: '#2a2c2e', f: '600' }); const q = F.p(u, 0, 4); D.light(q[0], q[2], 14, '255,214,160', 0.6);
}
