// Дубай — башни и кварталы Даунтауна. Контуры, высоты и число этажей — OpenStreetMap (ODbL); фасады свои, по типам настоящих:
// жилые с колоннами балконов, круглые с поясами плит, стеклянные с рёбрами, каменные «Эмаар Сквер», песочный Старый город.
import { H0, area, band, bar, box, cen, clamp, clean, cyl, flat, frame, frAt, inside, len2, mixc, obb, off, parapet, path, quad, rect, ring, rng, runs, strip, sweep, tube, walls } from '../tc/kit.js';
import { def } from '../tc/mat.js';

const FR = { w: 0xd2d5d5, c: 0xcbb995, s: 0xb8955f, b: 0x7c5c3e, d: 0x3d4449, g: 0x9aa4a9 };
// настоящий тон: под южным солнцем светлая краска выбеливается, поэтому берётся темнее и теплее
const tone = (c, sat = 1.45) => { const r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255, m = (r + g + b) / 3, f = v => clamp(Math.round((m + (v - m) * sat) * 0.86), 0, 255); return f(r) << 16 | f(g) << 8 | f(b); };
for (const k in FR) { def('duR' + k, 'glass', { mv: 0.1, mh: 0.42, sp: 0, tr: 0, f0: 0.26, tilt: 0.01, fr: FR[k], sc: FR[k], lit: 0.34, bl: 0.45, dk: 0.3, rd: 6 }); def('duF' + k, 'glass', { mv: 0.1, mh: 0.1, sp: 0.85, f0: 0.33, tilt: 0.012, fr: FR[k], sc: mixc(FR[k], 0x4a6072, 0.55), lit: 0.3, bl: 0.35, fd: 0.32, hh: 0.07, fn: 1 }); }
def('duC', 'glass', { mv: 0.05, mh: 0.05, sp: 0.7, f0: 0.4, tilt: 0.014, fr: 0x7d8c97, sc: 0x46647c, lit: 0.28, bl: 0.3, dk: 0.4 });
def('duK', 'glass', { mv: 0.05, mh: 0.06, sp: 0.8, f0: 0.42, tilt: 0.012, fr: 0x444b50, sc: 0x23303a, lit: 0.26, bl: 0.3, dk: 0.5 });
def('duS', 'win', { mx: 0.5, si: 0.25, tp: 0.4, dep: 0.5, nx: 2, tr: 0.75, fr: 0x4b4640, lit: 0.36, cur: 0.4, r: 0.75, g: 0.6, bh: 0.6, bw: 1.2 });
def('duW', 'win', { mx: 0.42, si: 0.1, tp: 0.35, dep: 0.6, nx: 2, tr: 0, fr: 0x59605f, lit: 0.36, cur: 0.45, r: 0.6, g: 0.2 });
def('duA', 'win', { mx: 1.05, si: 1.0, tp: 0.85, arc: 0.55, dep: 0.36, nx: 2, tr: 0.66, fr: 0x4e331f, sc: 0xe7d6b6, sw: 0.1, lit: 0.45, cur: 0.45, r: 0.92, g: 1.1 });
def('duA2', 'win', { mx: 0.75, si: 0.35, tp: 0.7, dep: 0.42, nx: 2, tr: 0.7, fr: 0x4e331f, sc: 0xe7d6b6, sw: 0.12, lit: 0.45, cur: 0.5, r: 0.92, g: 1.1 });
def('duAr', 'win', { mx: 0.6, si: 0, tp: 0.75, arc: 1, dep: 1.6, nx: 1, tr: 0, fr: 0x3a281b, lit: 0.95, cur: 0, lc: 0xffcf8c, le: 1.2, r: 0.92, g: 1.1 });
def('mash', 'lat', { pat: 1, w: 0.085, dep: 0.1, bk: 0, gl: 0.75, r: 0.7, sc: 0x21160e, lc: 0xffc070 });
def('mashS', 'lat', { pat: 4, w: 0.075, dep: 0.16, bk: 1, gl: 0.8, r: 0.6, sc: 0x2c2620, lc: 0xffd090 });
def('sandp', 'plain', { r: 0.93, g: 1.3 });
def('shopD', 'glass', { mv: 0.08, mh: 0.1, sp: 0, tr: 3.4, f0: 0.09, tilt: 0.003, fr: 0x1e2022, sc: 0x1e2022, lit: 1, bl: 0, lc: 0xffe8cc, le: 1.6, dk: 0, int: 3, rd: 8 });

export const NAMES = [['ZARO', '#fff', '#151515'], ['GUCHI', '#e8cf9a', '#1c1a17'], ['PRALA', '#fff', '#101010'], ['DIORO', '#f4efe6', '#1a1a1a'], ['CHANET', '#fff', '#0c0c0c'], ['ROLEN', '#f1d489', '#0b4a34'], ['OMEGO', '#fff', '#8e1822'], ['NIKO', '#fff', '#e2502a'], ['ADIDOS', '#fff', '#17324f'], ['TIFFANO', '#12302f', '#86cfc8'], ['BULGORI', '#f0e3c4', '#231c15'], ['FENDO', '#231c08', '#e8c84a'], ['HERMOS', '#fff', '#c8591c'], ['BURBERI', '#3a2c1d', '#d9c39c'], ['VERSALE', '#f1dca0', '#141414'], ['CARTIEL', '#f3e2bb', '#7a1120'], ['LACOSTA', '#fff', '#0f5b3a'], ['STARBAKS', '#fff', '#0b5b40'], ['COSTO CAFE', '#fff', '#7b1230'], ['GAPO', '#fff', '#1a2c58'], ['MANGA', '#fff', '#1c1c1c'], ['BOSSO', '#fff', '#222'], ['PULL & BEAN', '#fff', '#26312b'], ['SEPHORO', '#fff', '#0d0d0d'], ['UNIQLA', '#fff', '#c4161c'], ['LEGA', '#ffe04a', '#c5161d'], ['SVAROVSKO', '#e7eef4', '#20262c'], ['TIM HORTANS', '#fff', '#a3121f'], ['SHAKE SHOCK', '#fff', '#3f7d3a'], ['FIVE GUIS', '#fff', '#b8141c']];

const un = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
export const ringOf = (r, dg = 1.2) => { let R = clean(un(r), dg, 0.12); if (area(R) < 0) R.reverse(); return R; };

// ---------- что где: вид фасада, цвет, стекло, венец ----------
const G1 = 0x9fc0d6, G2 = 0x7fa3bd, G3 = 0xb9ccd6, BZ = 0xa89a88, DK = 0x5f7484;
const CFG = {
  1047612082: { k: 'bal', f: 'b', c: 0xcfb692, g: BZ, cr: 'fin' }, 1047612078: { k: 'band', f: 'w', c: 0xf0efea, g: G1, cr: 'fin' }, 1047612077: { k: 'bal', f: 'c', c: 0xe6dccb, g: G2, cr: 'step' }, 1047612079: { k: 'bal', f: 'c', c: 0xe0d5c2, g: G2, cr: 'step' },
  1047612084: { k: 'band', f: 'w', c: 0xf1f0ec, g: G1, cr: 'fin' }, 1047612085: { k: 'band', f: 'w', c: 0xf1f0ec, g: G1, cr: 'fin' }, 1529564060: { k: 'bal', f: 'd', c: 0x60686c, g: DK, cr: 'frame' }, 1529564059: { k: 'bal', f: 'd', c: 0x60686c, g: DK, cr: 'frame' },
  723560003: { k: 'bal', f: 'w', c: 0xeeeeea, g: G1, cr: 'slope' }, 723560002: { k: 'bal', f: 'w', c: 0xeeeeea, g: G1, cr: 'slope' }, 1472040127: { k: 'bal', f: 'b', c: 0xb79a77, g: BZ, cr: 'frame' }, 723560000: { k: 'bal', f: 'c', c: 0xe4d9c5, g: G2, cr: 'step' },
  532836513: { k: 'band', f: 'c', c: 0xece4d4, g: 0x9ab4c4, cr: 'crown' }, 532838476: { k: 'bal', f: 'w', c: 0xecebe6, g: G2, cr: 'frame' }, 532838475: { k: 'bal', f: 'w', c: 0xecebe6, g: G2, cr: 'step' }, 532838477: { k: 'bal', f: 'w', c: 0xecebe6, g: G2, cr: 'step' },
  1472040129: { k: 'bal', f: 'g', c: 0xc7cdd0, g: G2, cr: 'frame' }, 1490906306: { k: 'band', f: 'w', c: 0xecedeb, g: G1, cr: 'step' }, 1490906312: { k: 'bal', f: 'c', c: 0xdfd0b6, g: 0xa9b9c0, cr: 'crown' }, 1588187547: { k: 'stone', f: 'c', c: 0xdccbb0, g: G2, cr: 'deco' }, 1588187548: { k: 'stone', f: 'c', c: 0xdccbb0, g: G2, cr: 'spire' }, 532836516: { k: 'stone', f: 'c', c: 0xdccbb0, g: G2, cr: 'step' },
  1472820677: { k: 'bal', f: 'g', c: 0xd6dadb, g: G1, cr: 'slope' }, 1472820678: { k: 'bal', f: 'g', c: 0xd6dadb, g: G1, cr: 'slope' }, 1475241001: { k: 'bal', f: 'g', c: 0xd6dadb, g: G1, cr: 'slope' }, 1472820679: { k: 'cur', f: 'g', c: 0xb8c2c8, g: G2, cr: 'fin' },
  838984831: { k: 'band', f: 'w', c: 0xeff1f1, g: 0x8fb8d4, cr: 'fin' }, 838984833: { k: 'band', f: 'w', c: 0xeff1f1, g: 0x8fb8d4, cr: 'fin' }, 532855116: { k: 'cur', f: 'b', c: 0x8c7356, g: 0x9b8f80, cr: 'frame' }, 532855115: { k: 'cur', f: 'c', c: 0xd9ccb4, g: 0x7d94a3, cr: 'step' },
  106309509: { k: 'stone', f: 'c', c: 0xdcc9ab, g: G2, cr: 'deco' }, 532838478: { k: 'bal', f: 'w', c: 0xe4e6e6, g: DK, cr: 'fin' }, 1472040109: { k: 'bal', f: 'w', c: 0xf0f0ed, g: G1, cr: 'frame' }, 1472040110: { k: 'bal', f: 'w', c: 0xf0f0ed, g: G1, cr: 'frame' }, 1490906308: { k: 'cur', f: 'd', c: 0x59636a, g: DK, cr: 'slope' }, 1597636858: { k: 'cur', f: 'g', c: 0xc4a05a, g: 0x90a8b6, cr: 'fin' }, 1490906310: { k: 'band', f: 'g', c: 0xcfd6d9, g: G2, cr: 'step' },
  532855118: { k: 'cur', f: 'g', c: 0xb6c2c9, g: 0x88a8be, cr: 'fin' }, 1472040128: { k: 'cur', f: 'g', c: 0xb6c2c9, g: 0x88a8be, cr: 'fin' }, 1093943026: { k: 'bal', f: 'c', c: 0xe0d2ba, g: G2, cr: 'step' },
};
import { CF } from './szr.js';
const BP = new Set([935828928, 935828935, 935828936, 934736558, 934736559, 934736560, 934736561, 934736562]), SKY = new Set([946921563, 946921564, 946921565, 946921566, 946921567, 946921568, 946921569, 946921570, 934420755, 934420756, 934420757]), OLD = (x, z) => x > -270 && x < 470 && z > -1580 && z < -1080, MUR = new Set([385729969, 385729970, 385729971, 385729972, 385729973]), ESQ = new Set([47516513, 47516514, 47516510, 47516512, 47516511, 47516520, 1102710028, 1102710029]);
export function kindOf(b) { const q = kind0(b); return q.c === undefined ? q : { ...q, c: tone(q.c, q.k === 'arab' ? 1.05 : 1.3) }; }
function kind0(b) {
  const c = CFG[b.id] || CF.get(b.id); if (c) return c; const t = b.y + b.h, [x, z] = b.c, q = rng(b.id % 99991)();
  if (b.id >= 975416540 && b.id <= 975416556) return { k: 'cur', f: 'g', c: 0xc3cdd2, g: 0x86a9c2, cr: 'slope', slim: 1 }; if (BP.has(b.id)) return { k: 'cur', f: 'w', c: 0xe4e8ea, g: 0x5d7f99, cr: 'fin' }; if (SKY.has(b.id)) return { k: 'band', f: 'w', c: 0xeceeee, g: 0x7ea6c2, cr: 'plain', slim: b.A < 200 };
  if (b.id === 934665040 || b.id === 723558399) return { k: 'sky' }; if (MUR.has(b.id)) return { k: 'arab', c: 0xcda874 }; if (ESQ.has(b.id)) return { k: 'esq', c: 0xd9c9ad }; if (b.id === -3 || b.id === -2) return { k: 'arab', c: b.id === -2 ? 0xc99e66 : 0xd2ad78 };
  if (OLD(x, z) && t < 60) return { k: 'arab', c: [0xd2ad78, 0xc79a63, 0xd9ba8b][q * 3 | 0] }; if (t < 9) return { k: 'pav', c: 0xd8d0c0 }; if (t < 36) return { k: 'pod', f: q < 0.5 ? 'c' : 'w', c: q < 0.5 ? 0xe0d3bd : 0xe6e6e1, g: G2 };
  if (z > -1420 || x < -180 && z > -1520) return { k: 'res', f: 'c', c: [0xe2d3b8, 0xd9c5a3, 0xe7dcc6][q * 3 | 0], g: 0x9db2bd, cr: 'step' }; return { k: q < 0.6 ? 'bal' : 'band', f: q < 0.4 ? 'c' : 'w', c: q < 0.4 ? 0xe2d6c1 : 0xe9e9e5, g: q < 0.5 ? G2 : G3, cr: ['step', 'frame', 'fin'][q * 17 % 3 | 0] };
}

// ---------- общие части ----------
const slabs = (N, F, a, b, out, ys, th = 0.3) => { for (const y of ys) { N.q(F.p(a, y, out), F.p(b, y, out), F.p(b, y + th, out), F.p(a, y + th, out), F.n, 0, 0, 1, 1); N.q(F.p(a, y, 0), F.p(b, y, 0), F.p(b, y, out), F.p(a, y, out), [0, -1, 0], 0, 0, 1, 1); N.q(F.p(a, y + th, out), F.p(b, y + th, out), F.p(b, y + th, 0), F.p(a, y + th, 0), [0, 1, 0], 0, 0, 1, 1); } };
const rails = (g, F, a, b, out, ys) => { for (const y of ys) { g.q(F.p(a, y + 0.3, out - 0.05), F.p(b, y + 0.3, out - 0.05), F.p(b, y + 1.38, out - 0.05), F.p(a, y + 1.38, out - 0.05), F.n, 0, 0, 1, 1); } };
function roof(D, p, R, y, o = {}) {
  const G = p.core, A = area(R); G.s('gravel', o.rc ?? 0xa7a39a, 1, 1); if (A < 60) { flat(G, R, y); return; } flat(G, off(R, -0.25), y + 0.06); const c = o.c ?? 0xdedad0; G.s('white', c); parapet(G, R, y - 0.4, 1.7, 0.3);
  const b = obb(off(R, -2.4)), q = rng(Math.round(A * 7)); if (!b || b.w < 7 || b.h < 7) return; const r = Math.atan2(-b.s, b.c), put = (u, v, w, h, d, st, col) => { const x = b.x + b.c * u - b.s * v, z = b.z + b.s * u + b.c * v; if (!inside(R, x, z)) return; G.s(st, col, 3, 0.4); box(G, x, y, z, w, h, d, r, 'flrt'); };
  put(0, 0, Math.min(b.w * 0.45, 16), 3.6, Math.min(b.h * 0.42, 9), 'louver', 0x9aa0a2); for (let i = 0; i < Math.min(9, A / 130); i++) put((q() - 0.5) * b.w * 0.8, (q() - 0.5) * b.h * 0.8, 2.4 + q() * 1.6, 1.2 + q() * 1.2, 1.8 + q(), 'metal', 0xb3b8ba);
}
// контур внутри стен: у простых домов — отступ, у изрезанных — прямоугольник внутри них
function inset(R, d) { const P = off(R, -d); if (R.length <= 8 && P.every(p => inside(R, p[0], p[1])) && area(P) > 0) return P; const o = obb(R); for (let k = 0.92; k > 0.3; k -= 0.06) { const Q = quad(o.x, o.z, o.c, o.s, (o.w - d) * k, (o.h - d) * k); if (area(Q) < 0) Q.reverse(); if (Q.every((p, i) => { const e = Q[(i + 1) % 4]; return [0, 0.25, 0.5, 0.75].every(t => inside(R, p[0] + (e[0] - p[0]) * t, p[1] + (e[1] - p[1]) * t)); })) return Q; } return null; }
// венцы
function crown(D, p, R, y, cf) {
  const G = p.core, k = cf.cr, c = cf.c, W = path(R), o = obb(R); roof(D, p, R, y, { c }); if (k === 'fin') { G.s('white', c); for (const r of runs(R)) { const n = Math.max(2, Math.round(r.len / 1.6)); for (let i = 0; i <= n; i++) { let s = r.len * i / n, j = 0; while (j < r.p.length - 2 && r.s[j + 1] < s) j++; const F = frame(r.p[j], r.p[j + 1], y), u = clamp(s - r.s[j], 0.1, F.len - 0.1); bar(G, F, u - 0.09, u + 0.09, -1.5, 5.2, -0.35, 0.28, 'flrk'); } } band(G, W, y + 5, 0.55, 0.32, -0.4); D.crownL.push([W, y + 5.3]); }
  else if (k === 'frame') { G.s('white', c); for (let i = 0; i < R.length; i++) { const F = frame(R[i], R[(i + 1) % R.length], y); if (F.len < 9) continue; const n = Math.max(1, Math.round(F.len / 9)); for (let j = 0; j <= n; j++) { const u = clamp(F.len * j / n, 0.5, F.len - 0.5); bar(G, F, u - 0.5, u + 0.5, -2, 9, -0.9, 0.35, 'flrk'); } bar(G, F, -0.2, F.len + 0.2, 8.2, 9.6, -0.9, 0.4, 'flrktb'); } D.crownL.push([W, y + 8.4]); }
  else if (k === 'step') { let P = null, yy = y; for (const h of [7, 6]) { P = P ? off(P, -2.6) : inset(R, 2.6); if (!P || area(P) < 70) break; G.s('duR' + cf.f, cf.g, 3, 3.5); walls(G, P, yy, yy + h, { nv: 2, cw: 3 }); yy += h; G.s('white', c); band(G, path(P), yy - 0.7, 1.1, 0.35, -0.4); G.s('gravel', 0xa7a39a); flat(G, P, yy + 0.05); } D.crownL.push([W, y + 0.5]); }
  else if (k === 'slope') { const I = off(R, -0.5), cx = o.x, cz = o.z; G.s('duF' + cf.f, cf.g, 1.6, 3.4); const H = p => 5 + 15 * (0.5 + 0.5 * clamp(((p[0] - cx) * o.c + (p[1] - cz) * o.s) / (o.w / 2), -1, 1)); I.forEach((a, i) => { const b = I[(i + 1) % I.length], F = frame(a, b), l = F.len / 1.6; for (const s of [1, -1]) { const A = s > 0 ? a : b, B = s > 0 ? b : a, n = F.n.map(v => v * s); G.q([A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + H(B), B[1]], [A[0], y + H(A), A[1]], n, 0, 0, l, H(A) / 3.4); } }); G.s('white', c); I.forEach((a, i) => { const b = I[(i + 1) % I.length]; tube(G, [[a[0], y + H(a), a[1]], [b[0], y + H(b), b[1]]], 0.35, 5); tube(G, [[a[0], y, a[1]], [a[0], y + H(a), a[1]]], 0.35, 5); }); D.led.s('rib', 0xffe9c8); I.forEach((a, i) => { const b = I[(i + 1) % I.length]; tube(D.led, [[a[0], y + H(a) + 0.2, a[1]], [b[0], y + H(b) + 0.2, b[1]]], 0.22, 4); }); }
  else if (k === 'crown') { G.s('white', c); let m = 0; const S = W.L; strip(G, W, () => [0.4, y - 1], i => [0.4 + 0.9, y + 6 + 11 * Math.pow(Math.max(0, Math.cos(W.S[i] / S * Math.PI * 2)), 2)]); strip(G, W, () => [0, y - 1], i => [0.9, y + 6 + 11 * Math.pow(Math.max(0, Math.cos(W.S[i] / S * Math.PI * 2)), 2)], { flip: true }); void m; D.crownL.push([W, y - 0.6]); }
  else if (k === 'deco' || k === 'spire') { let P = R, yy = y; G.s('stoneS', c, 1.2, 0.6); for (const h of [9, 8, 7]) { const Q = P === R ? inset(R, 2.4) : off(P, -2.2); if (!Q || area(Q) < 60 || area(Q) > area(P)) break; P = Q; G.s('duS', c, 2.6, 3.4); walls(G, P, yy, yy + h, { nv: 2, cw: 2.6 }); yy += h; G.s('white', mixc(c, 0xffffff, 0.35)); band(G, path(P), yy - 0.6, 1.4, 0.4, -0.4); G.s('gravel', 0xa7a39a); flat(G, P, yy + 0.05); D.crownL.push([path(P), yy + 0.3]); } if (k === 'spire') { const q = cen(P); G.s('metal', 0xc8cdd0); cyl(G, q[0], q[1], yy, yy + 12, 1.5, 1.1, 12); cyl(G, q[0], q[1], yy + 12, yy + 44, 0.8, 0.08, 10); } }
}

// ---------- виды фасадов ----------
// жилая башня: колонны балконов между вертикальными стенками, между ними — гладкое стекло; углы каменные
function bal(D, p, R, y0, y1, n, cf, seed) {
  const G = p.core, N = p.near, g = p.glass, fh = (y1 - y0) / n, q = rng(seed), out = cf.k === 'res' ? 1.0 : 1.35; p.r = 430; G.s(cf.k === 'res' ? 'duS' : 'duR' + cf.f, cf.k === 'res' ? cf.c : cf.g, 3.2, fh, seed); walls(G, R, y0, y1, { nv: n, cw: 3.2 });
  const ys = []; for (let i = 1; i < n; i++) ys.push(fh * i - 0.15); for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], F = frame(a, b, y0), L = F.len; if (L < 4.4) { if (L > 1.4) { G.s('white', cf.c); bar(G, F, 0, L, 0, y1 - y0, 0, 0.12, 'f'); } continue; } const m = Math.max(1, Math.round((L - 1.6) / (cf.k === 'res' ? 9.6 : 8.2))), w = L / m; G.s('white', cf.c); bar(G, F, -0.1, 0.8, 0, y1 - y0, 0, 0.35, 'flr'); bar(G, F, L - 0.8, L + 0.1, 0, y1 - y0, 0, 0.35, 'flr');
    for (let j = 0; j < m; j++) { const u0 = w * j + Math.max(0.9, w * 0.2), u1 = w * (j + 1) - Math.max(0.9, w * 0.2), t = y1 - y0 - (q() < 0.4 ? fh * (1 + (q() * 3 | 0)) : 0), Y = ys.filter(y => y < t - 0.5); if (u1 - u0 < 2) continue; G.s('white', cf.c); for (const u of [u0, u1]) bar(G, F, u - 0.14, u + 0.14, 0, t, 0, out + 0.06, 'flrt'); N.s('white', mixc(cf.c, 0xffffff, 0.3)); slabs(N, F, u0, u1, out, Y); g.s('smooth', 0xa9c3cc); rails(g, F, u0, u1, out, Y); N.s('metal', 0xc3c9cb); for (const y of Y) bar(N, F, u0, u1, y + 1.36, y + 1.42, out - 0.08, out - 0.02, 'ft'); if (j < m - 1 || m === 1) { G.s('white', cf.c); bar(G, F, w * (j + 1) - 0.22, w * (j + 1) + 0.22, 0, y1 - y0, 0, 0.28, 'flr'); } }
  }
}
// круглая или гнутая башня: белый пояс плиты на каждом этаже, стекло утоплено
function bands(D, p, R, y0, y1, n, cf, seed) {
  const G = p.core, N = p.near, fh = (y1 - y0) / n, W = path(R, 14); p.r = 460; G.s('duR' + cf.f, cf.g, 1.9, fh, seed); walls(G, R, y0, y1, { nv: n, cw: 1.9 }); if (cf.slim) return; N.s('white', cf.c); const o = i => 0.55 + 0.5 * Math.pow(Math.sin(W.S[i] / W.L * Math.PI * 4), 2); for (let i = 1; i <= n; i++) { const y = y0 + fh * i - 0.28; strip(N, W, k => [o(k), y], k => [o(k), y + 0.5]); strip(N, W, k => [o(k), y + 0.5], () => [0, y + 0.5]); strip(N, W, () => [0, y], k => [o(k), y]); }
  // вертикальные белые ленты по длинным сторонам — рисунок настоящих башен
  G.s('white', cf.c); for (const r of runs(R, 25)) if (r.len > 6) { const F = frame(r.p[0], r.p[1], y0); bar(G, F, -0.3, 0.45, 0, y1 - y0, -0.1, 1.1, 'flr'); }
}
// стеклянная навесная стена с рёбрами
function cur(D, p, R, y0, y1, n, cf, seed) {
  const G = p.core, fh = (y1 - y0) / n; G.s('duF' + cf.f, cf.g, 1.6, fh, seed); walls(G, R, y0, y1, { nv: n, cw: 1.6 }); if (cf.slim) return; G.s('white', cf.c); const m = Math.round((y1 - y0) / 46); for (let i = 1; i < m; i++) { const y = y0 + Math.round(n * i / m) * fh; band(G, path(R), y - 0.7, 1.4, 0.3); G.s('white', cf.c); } R.forEach((a, i) => { const b = R[(i + 1) % R.length], F = frame(a, b, y0); if (F.len < 10) return; bar(G, F, -0.15, 0.55, 0, y1 - y0, 0, 0.4, 'flr'); bar(G, F, F.len - 0.55, F.len + 0.15, 0, y1 - y0, 0, 0.4, 'flr'); });
}
// каменная отельная башня: сетка окон, вертикальные лопатки, эркеры
function stone(D, p, R, y0, y1, n, cf, seed) {
  const G = p.core, N = p.near, fh = (y1 - y0) / n; p.r = 400; G.s('duS', cf.c, 2.6, fh, seed); walls(G, R, y0, y1, { nv: n, cw: 2.6 }); const m = Math.max(1, Math.round((y1 - y0) / 52)), lt = mixc(cf.c, 0xffffff, 0.3); for (let i = 1; i <= m; i++) { G.s('white', lt); band(G, path(R), y0 + Math.round(n * i / m) * fh - 0.6, 1.1, 0.55); }
  R.forEach((a, i) => { const b = R[(i + 1) % R.length], F = frame(a, b, y0); if (F.len < 9) return; const k = Math.max(1, Math.round(F.len / 10)), w = F.len / k; for (let j = 0; j < k; j++) { const u = w * (j + 0.5); G.s('duFc', cf.g, 1.5, fh, seed); bar(G, F, u - 1.9, u + 1.9, 3, y1 - y0 - 4, 0, 1.0, 'flrt'); } for (let j = 0; j <= k; j++) { G.s('stoneS', lt, 1.2, 0.6); const u = clamp(w * j, 0.6, F.len - 0.6); bar(G, F, u - 0.55, u + 0.55, 0, y1 - y0 + 1, 0, 0.5, 'flrt'); } void N; });
}
// первый этаж: витрины или вестибюль; магазины — там, где перед стеной мощение
function ground(D, p, R, y0, h, cf, shops) {
  const G = p.core; R.forEach((a, i) => { const b = R[(i + 1) % R.length], F = frame(a, b, y0), L = F.len; if (L < 3) { G.s('stoneS', cf.c, 1.2, 0.6); rect(G, F, 0, L, 0, h, 0.06); return; } const n = Math.max(1, Math.round(L / 6.4)), w = L / n; G.s(shops ? 'shopD' : 'hallG', 0xffffff, 2, h, i); rect(G, F, 0, L, 0, h, 0.08, Math.round(L / 2), 1); G.s('stoneS', mixc(cf.c, 0xffffff, 0.2), 1.2, 0.6); for (let j = 0; j <= n; j++) { const u = clamp(w * j, 0.35, L - 0.35); bar(G, F, u - 0.35, u + 0.35, 0, h, 0.08, 0.5, 'flr'); } bar(G, F, -0.1, L + 0.1, h - 0.1, h + 0.7, 0, 0.75, 'flrtb'); const c = F.p(L / 2, 0, 3); D.light(c[0], c[2], Math.min(16, 6 + L * 0.18), '255,222,176', 0.55);
    if (shops) for (let j = 0; j < n; j++) { const u = w * (j + 0.5), q = F.p(u, 0, 2.4); if (D.cls(q[0], q[2]) !== 3 || w < 4) continue; D.shop(F, u, w, h); } });
}
export function sign(D, F, u, w, y, d, hh, k) { const [t, c, bg] = NAMES[k % NAMES.length]; D.signs.add(t, F, u, y, d, hh, { c, bg, pad: 0.45, r: 0.06, w: w * 0.72, ls: 0.12 }); }

// ---------- песочный Старый город: арки, решётки, зубцы, ветровые башни ----------
export function arab(D, p, b, c) {
  const G = p.core, N = p.near, R = b.R, y0 = H0 + b.y, y1 = y0 + b.h, q = rng((b.id % 9973 + 9973) % 9973 + 5), lt = mixc(c, 0xffffff, 0.3), gf = Math.min(4.6, b.h * 0.42), n = Math.max(1, Math.round((b.h - gf) / 3.5)); p.r = 260;
  R.forEach((a, i) => { const e = R[(i + 1) % R.length], F = frame(a, e, y0), L = F.len; if (L < 0.5) return; const far = F.p(L / 2, 0, 2.2), op = D.cls(far[0], far[2]) === 3; G.s(op && L > 3.6 ? 'duAr' : 'sandp', c, Math.max(2, L / Math.max(1, Math.round(L / 3.9))), gf, i); rect(G, F, 0, L, 0, gf, 0, op && L > 3.6 ? Math.max(1, Math.round(L / 3.9)) : undefined, 1);
    if (b.h - gf > 1) { const m = Math.max(1, Math.round(L / 3.4)); G.s(L < 2.6 ? 'sandp' : q() < 0.7 ? 'duA' : 'duA2', c, L / m, (b.h - gf) / n, i + 3); rect(G, F, 0, L, gf, b.h, 0, m, n); }
    if (L < 2.6) return; G.s('sandp', lt); bar(G, F, -0.08, L + 0.08, gf - 0.12, gf + 0.14, 0, 0.16, 'flrtb'); bar(G, F, -0.1, L + 0.1, b.h - 0.2, b.h + 0.25, 0, 0.22, 'flrtb');
    // резные деревянные эркеры
    if (L > 7 && n > 0) { const k = Math.max(1, Math.floor(L / 9.5)); for (let j = 0; j < k; j++) { if (q() < 0.3) continue; const u = L * (j + 0.5) / k, f = Math.floor(q() * n), v = gf + (b.h - gf) / n * f + 0.55, hh = Math.min((b.h - gf) / n * (n - f > 1 && q() < 0.4 ? 2 : 1) - 0.8, b.h - v - 0.4); G.s('mash', 0x6b4527, 0.42, 0.42); bar(G, F, u - 1.15, u + 1.15, v, v + hh, 0, 0.8, 'flr'); G.s('wood', 0x54351d); bar(G, F, u - 1.28, u + 1.28, v - 0.18, v, 0, 0.92, 'flrtb'); bar(G, F, u - 1.28, u + 1.28, v + hh, v + hh + 0.16, 0, 0.95, 'flrtb'); } }
    // ступенчатые зубцы и деревянные балки, торчащие из стены
    N.s('sandp', c); const m = Math.max(1, Math.floor(L / 1.7)); for (let j = 0; j < m; j++) { const u = L * (j + 0.5) / m; bar(N, F, u - 0.42, u + 0.42, b.h + 0.9, b.h + 1.25, -0.28, 0, 'flrkt'); bar(N, F, u - 0.2, u + 0.2, b.h + 1.25, b.h + 1.6, -0.28, 0, 'flrkt'); } N.s('wood', 0x5d3c22); for (let j = 0; j < m; j++) { const u = L * (j + 0.5) / m; bar(N, F, u - 0.07, u + 0.07, b.h - 0.75, b.h - 0.6, 0, 0.42, 'flrtb'); }
    if (op && L > 5) { const c0 = F.p(L / 2, 0, 1.6); D.light(c0[0], c0[2], 7 + L * 0.12, '255,190,110', 0.6); }
  });
  G.s('sandp', c); parapet(G, R, y1, 0.9, 0.28); G.s('gravel', 0xcbb892, 1, 1); if (b.H?.length) flat(G, R, y1 + 0.03, true, b.H); else flat(G, R, y1 + 0.03); if (b.H) for (const h of b.H) { const Q = h.slice().reverse(); G.s('duA', c, 3.4, b.h / Math.max(1, Math.round(b.h / 3.8))); walls(G, Q, y0, y1, { cw: 3.4, nv: Math.max(1, Math.round(b.h / 3.8)), dg: 10 }); }
  // ветровые башни на крышах
  const o = obb(R), k = b.A > 180 ? Math.min(b.A > 5000 ? 9 : 3, Math.ceil(b.A / 900)) : 0; for (let i = 0, t = 0; i < k && t < 60; t++) { const u = (q() - 0.5) * o.w * 0.86, v = (q() - 0.5) * o.h * 0.86, x = o.x + o.c * u - o.s * v, z = o.z + o.s * u + o.c * v; if (!quad4(R, x, z, 2.4) || b.H?.some(h => !quad5(h, x, z, 3))) continue; i++; tower(D, p, x, y1, z, 3.4 + q() * 1.2, 6.5 + q() * 3, Math.atan2(-o.s, o.c), c); }
}
const quad4 = (R, x, z, d) => [[d, d], [-d, d], [d, -d], [-d, -d]].every(([a, b]) => inside(R, x + a, z + b)), quad5 = (R, x, z, d) => [[d, d], [-d, d], [d, -d], [-d, -d], [0, 0]].every(([a, b]) => !inside(R, x + a, z + b));
export function tower(D, p, x, y, z, w, h, r, c) { const G = p.core; G.s('sandp', c); box(G, x, y, z, w, h * 0.45, w, r, 'flrk'); for (let i = 0; i < 4; i++) { const F = frAt(x + Math.sin(r + i * Math.PI / 2) * w / 2, z + Math.cos(r + i * Math.PI / 2) * w / 2, r + i * Math.PI / 2, w, y + h * 0.45); G.s('mashS', c, 0.7, 0.7); rect(G, F, 0, w, 0, h * 0.42, -0.12); G.s('sandp', c); for (const u of [0.16, w / 3, w * 2 / 3, w - 0.16]) bar(G, F, u - 0.16, u + 0.16, 0, h * 0.42, -0.12, 0.05, 'flr'); } G.s('sandp', mixc(c, 0xffffff, 0.25)); box(G, x, y + h * 0.45 - 0.15, z, w + 0.4, 0.3, w + 0.4, r); box(G, x, y + h * 0.87, z, w + 0.5, h * 0.13, w + 0.5, r); G.s('wood', 0x55371f); for (const s of [0.62, 0.76]) { const c0 = Math.cos(r), s0 = Math.sin(r); tube(G, [[x - c0 * (w / 2 + 0.7), y + h * s, z + s0 * (w / 2 + 0.7)], [x + c0 * (w / 2 + 0.7), y + h * s, z - s0 * (w / 2 + 0.7)]], 0.07, 5); } }

// ---------- все здания ----------
export function* towers(D) {
  let i = 0; const L = D.B.filter(b => b.id !== -1 && b.id !== 475848632 && b.id !== 475848632), T = [];
  for (const b of L) {
    const cf = kindOf(b), p = D.part('b' + b.id), G = p.core, y0 = H0 + b.y, y1 = y0 + b.h, n = Math.max(1, b.n > 3 && b.h / b.n > 2.7 && b.h / b.n < 5 ? b.n : Math.round(b.h / 3.6)), seed = Math.abs(b.id) % 251, R = b.part && b.y === 0 ? off(b.R, -0.14) : b.R; if (area(R) < 6) continue; if (++i % 8 === 0) yield;
    // дом стоит у края: под ним цоколь до воды или склона
    if (b.y === 0) R.forEach((a, k) => { const F = frame(a, R[(k + 1) % R.length], H0), m = F.p(F.len / 2, 0, 1.5); if (D.cls(m[0], m[2])) return; G.s('stone', 0x9c8f7a, 1.1, 0.55); rect(G, F, 0, F.len, -5, 0.05, 0.02); });
    if (cf.k === 'arab') { arab(D, p, b, cf.c); continue; }
    if (cf.k === 'pav') { G.s('hallG', 0xffffff, 2, b.h - 0.8, seed); walls(G, off(R, -0.8), y0, y1 - 0.6, { cw: 2, nv: 1 }); G.s('white', cf.c); sweep(G, R, [[0, y1 - 0.6], [0, y1 + 0.2], [-0.4, y1 + 0.2]]); flat(G, R, y1 - 0.6, false); G.s('gravel', 0xb0aca2, 1, 1); flat(G, off(R, -0.3), y1 + 0.05); const c = cen(R); D.light(c[0], c[1], 9 + Math.sqrt(b.A) * 0.5, '255,222,176', 0.5); continue; }
    if (cf.k === 'sky') { G.s('white', 0xf0f1f0); flat(G, R, y0, false); G.s('duFw', 0x8fb2c8, 1.6, 4.2, seed); const m = Math.max(1, Math.round(b.h / 4.2)); walls(G, R, y0, y1, { cw: 1.6, nv: m }); G.s('white', 0xf0f1f0); const W = path(R); for (let k = 0; k <= m; k++) band(G, W, y0 + b.h * k / m - 0.4, 0.8, 0.5); G.s('gravel', 0xb7b1a4); flat(G, off(R, -0.5), y1 + 0.05); D.crownL.push([W, y0 - 0.4], [W, y1 + 0.3]); continue; }
    if (cf.k === 'esq') { const gf = 5.2; ground(D, p, R, y0, gf, cf, true); G.s('duS', cf.c, 3, (b.h - gf) / Math.max(1, Math.round((b.h - gf) / 4.2)), seed); walls(G, R, y0 + gf, y1, { cw: 3 }); G.s('duC', 0x8fb0c4, 1.5, 4, seed); R.forEach((a, k) => { const F = frame(a, R[(k + 1) % R.length], y0 + gf); if (F.len < 24) return; const m = Math.max(1, Math.floor(F.len / 24)); for (let j = 0; j < m; j++) { const u = F.len * (j + 0.5) / m; G.s('duC', 0x8fb0c4, 1.5, 4, seed); bar(G, F, u - 4.5, u + 4.5, 0.6, b.h - gf + 1.5, 0, 0.7, 'flrt'); } }); G.s('stoneS', mixc(cf.c, 0xffffff, 0.3)); band(G, path(R), y1 - 0.4, 1.2, 0.9, -0.3); roof(D, p, R, y1, { c: cf.c }); continue; }
    if (cf.k === 'pod') { const gf = Math.min(5.4, b.h * 0.6); ground(D, p, R, y0, gf, cf, true); const m = Math.max(1, Math.round((b.h - gf) / 3.9)); if (b.h - gf > 1.5) { G.s(seed % 3 ? 'duW' : 'duS', cf.c, 3.4, 4, seed); walls(G, R, y0 + gf, y1, { cw: 3.4, nv: m }); G.s('mashS', mixc(cf.c, 0x8d6b45, 0.35), 0.9, 0.9); R.forEach((a, k) => { const F = frame(a, R[(k + 1) % R.length], y0 + gf); if (F.len < 18) return; const q = Math.floor(F.len / 18); for (let j = 0; j < q; j++) { const u = F.len * (j + 0.5) / q; bar(G, F, u - 2.4, u + 2.4, 0.9, b.h - gf - 0.6, 0, 0.45, 'flrtb'); } }); } G.s('white', cf.c); band(G, path(R), y1 - 0.5, 1.6, 0.35, -0.3);
      G.s('stoneS', 0xcfc5b3, 0.6, 0.6); flat(G, off(R, -0.25), y1 + 0.05); if (b.A > 900) T.push([b, y1]); continue; }
    const slim = b.A < 200 && b.part, gf = b.y > 0 || slim ? 0 : 6.2; if (gf) ground(D, p, R, y0, gf, cf, b.h < 120); const f0 = y0 + gf, m = Math.max(1, Math.round(n * (y1 - f0) / (y1 - y0))); ({ bal, res: bal, band: bands, cur, stone })[cf.k](D, p, R, f0, y1, m, cf, seed); slim ? (G.s('white', cf.c), flat(G, R, y1), band(G, path(R), y1 - 0.6, 1.2, 0.2, -0.3)) : crown(D, p, R, y1, cf.cr === 'plain' ? { ...cf, cr: '' } : cf); if (b.h > 150 && !slim) { const c = cen(R); G.s('glow', 0xff3322); box(G, c[0], y1 + 4, c[1], 0.7, 0.5, 0.7); }
  }
  D.decks = T;
}
export { len2, ring };
