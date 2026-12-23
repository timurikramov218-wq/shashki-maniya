// Ташкент-Сити — посты на въездах: навес над дорогой, стеклянная будка охраны, шлагбаумы (сами поднимаются перед машинами
// и закрываются за ними), турникеты с рамкой, выдвижные столбики. Места — из OpenStreetMap: навесы КПП, lift_gate, swing_gate, bollard=rising.
import * as THREE from 'three';
import { H0, Geo, clamp, frAt, fillet, quad, path, band, flat, bar, rect, box, cyl, disc, tube, circ, slab, off } from './kit.js';
import { def } from './mat.js';

def('ledB', 'led', { md: 0, e: 2, dy: 0.25, dm: 0, r: 0.4 }); def('ledG', 'led', { md: 0, e: 2.2, dy: 0.6, dm: 0, r: 0.4 });
const WH = 0xf1f3f3, BL = 0x1f5fae, YL = 0xf4b11c, RD = 0xd8232a, BK = 0x1b1d1f, L = H0 + 0.02;

// всё подвижное: стрелы и столбики. Каждый предмет знает своё место, направление и полосу, за которой следит
class Moves {
  constructor(D) { this.D = D; this.A = []; this.t = 0; this.chk = 0; this.px = 0; this.pz = 0; this.v = 0; D.tickers.push((t, n, E) => this.tick(t, E)); }
  arm(x, z, r, len, w) {   // стрела: ось — тумба, лежит вдоль (cos r, −sin r)
    if (!this.g) this.g = new Map(); const k = Math.round(len * 10); let g = this.g.get(k); if (!g) { const G = new Geo(256), n = Math.max(3, Math.round(len / 0.62)); for (let i = 0; i < n; i++) { G.s('smooth', i % 2 ? RD : WH); const a = 0.2 + (len - 0.2) * i / n, b = 0.2 + (len - 0.2) * (i + 1) / n, h0 = 0.055 - 0.018 * i / n; bar(G, frAt(0, 0, 0, 0, 0), a, b, -h0, h0, -0.035, 0.035, i === n - 1 ? 'fktbr' : 'fktb'); } G.s('metal', 0x8f979c); bar(G, frAt(0, 0, 0, 0, 0), -0.52, 0.2, -0.09, 0.09, -0.05, 0.05, 'flrtbk'); G.s('dark', BK); bar(G, frAt(0, 0, 0, 0, 0), -0.7, -0.5, -0.14, 0.14, -0.08, 0.08, 'flrtbk'); G.s('ledB', 0xff2a20); bar(G, frAt(0, 0, 0, 0, 0), 0.3, len - 0.1, 0.05, 0.065, -0.012, 0.012, 'ftk'); this.g.set(k, g = G.geo()); }
    this.add(g, x, H0 + 1.0, z, r, 0, w);
  }
  posts(x, z, r, n, st, w) { const G = new Geo(256); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * st; G.s('metal', 0xc3c9cc); cyl(G, u, 0, -0.9, 0.78, 0.13, 0.13, 14); G.s('metal', 0x9aa2a6); cyl(G, u, 0, 0.78, 0.83, 0.13, 0.1, 14, 't'); G.s('ledB', 0xff5a2a); cyl(G, u, 0, 0.62, 0.67, 0.134, 0.134, 14); } this.add(G.geo(), x, H0 + 0.05, z, r, 1, w); }
  add(g, x, y, z, r, kind, w) { const m = new THREE.Mesh(g, this.D.fm); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.name = 'post'; this.D.group.add(m); const o = { m, x, y, z, r, kind, w, k: 0, want: 0 }; this.A.push(o); this.set(o); this.D.near.push([m, new THREE.Box3(new THREE.Vector3(x - 7, 0, z - 7), new THREE.Vector3(x + 7, 12, z + 7)), 260]); }
  set(o) { const M = o.m.matrix; if (o.kind) { M.makeRotationY(o.r); M.setPosition(o.x, o.y - 0.86 * o.k, o.z); } else { M.makeRotationY(o.r).multiply(R1.makeRotationZ(o.k * 1.46)); M.setPosition(o.x, o.y, o.z); } o.m.matrixWorldNeedsUpdate = true; }
  tick(t, E) {
    const dt = clamp(t - this.t, 0, 0.1); this.t = t; if (!dt) return; if (E) { const v = Math.hypot(E.x - this.px, E.z - this.pz) / dt; this.v += (Math.min(v, 90) - this.v) * Math.min(1, dt * 4); this.px = E.x; this.pz = E.z; }
    if ((this.chk -= dt) <= 0) { this.chk = 0.12; const C = this.D.ed.traffic?.cars || []; for (const o of this.A) { const { cx, cz, tx, tz, a, b, two } = o.w, hit = (x, z, R) => { const dx = x - cx, dz = z - cz, s = dx * tx + dz * tz, q = dz * tx - dx * tz; return s > -R && s < (two ? R : 6) && q > a && q < b; }; o.want = E && hit(E.x, E.z, Math.max(16, this.v * 1.7)) || C.some(c => hit(c.x, c.z, 21)) ? 1 : 0; } }
    for (const o of this.A) if (o.k !== o.want) { const d = dt / (o.kind ? 0.7 : 1.05); o.k = o.want > o.k ? Math.min(1, o.k + d) : Math.max(0, o.k - d * 0.7); this.set(o); }
  }
}
const R1 = new THREE.Matrix4();

// тумба шлагбаума и упор под конец стрелы. (cx, cz) — середина дороги у стрелы, t — куда едут, h — половина ширины; two — одна стрела на обе стороны
function barrier(D, V, G, cx, cz, tx, tz, h, o = {}) {
  const rx = -tz, rz = tx, e = h + 0.42, x = cx + rx * e, z = cz + rz * e, len = o.two ? h * 2 + 0.3 : h + 0.12, r = Math.atan2(rz, -rx), f = frAt(x, z, r, 0.36, L);   // стрела идёт от тумбы к середине
  G.s('smooth', YL); bar(G, f, 0, 0.36, 0.06, 1.18, -0.19 - 0.12, 0.19 - 0.12, 'flrtk'); G.s('dark', BK); bar(G, f, -0.03, 0.39, 0, 0.06, -0.34, 0.1, 'flrtk'); bar(G, f, 0.02, 0.34, 0.75, 0.98, 0.07, 0.085, 'flrtb'); G.s('ledB', 0xff7a1a); cyl(G, ...((q) => [q[0], q[2]])(f.p(0.18, 0, -0.12)), L + 1.18, L + 1.32, 0.07, 0.06, 10, 't');
  const q = f.p(0.18, 0, 0.14); V.arm(q[0], q[2], r, len, { cx, cz, tx, tz, a: o.two ? -h - 1 : -0.6, b: h + 1, two: o.two }); const u = f.p(0.18 + len - 0.12, 0, 0.14); G.s('metal', 0x9aa2a6); cyl(G, u[0], u[2], L, L + 0.9, 0.045, 0.045, 8); G.s('smooth', YL); cyl(G, u[0], u[2], L + 0.55, L + 0.75, 0.055, 0.055, 8); G.s('metal', 0x9aa2a6); box(G, u[0], L + 0.88, u[2], 0.05, 0.12, 0.16, r); D.circ.push([x, z, 0.32, H0 - 1, 1.4]);
}
// стеклянная будка: F — лицом к дороге, начало — левый угол
function booth(D, p, F, text) {
  const G = p.core, N = p.near, w = 2.5, d = 1.6, y0 = 0.16, h = 2.62; G.s('stoneS', 0xb9b5ad, 0.6, 0.3); bar(G, F, -0.3, w + 0.3, 0, y0, -d - 0.3, 0.3, 'flrtk'); const W = [F, F.side(w, 1, -d, 0), F.at(w, -d), F.side(0, -1, -d, 0)]; W[2].tx = -F.tx; W[2].tz = -F.tz; W[2].nx = -F.nx; W[2].nz = -F.nz; W[2].n = [-F.nx, 0, -F.nz];
  W.forEach((f, i) => { const l = i % 2 ? d : w; G.s('alu', i === 0 ? BL : 0xdfe4e6, 1.2, 0.9); rect(G, f, 0, l, y0, 1.02); rect(G, f, 0, l, h - 0.2, h); G.s('smooth', 0x2f3539); for (const u of [0, l]) bar(G, f, u ? l - 0.07 : 0, u ? l : 0.07, y0, h, -0.06, 0.03, 'flrk'); for (const v of [1.02, h - 0.2]) bar(G, f, 0, l, v - 0.04, v + 0.03, -0.055, 0.035, 'ftbk'); if (l > 2) bar(G, f, l / 2 - 0.03, l / 2 + 0.03, 1.02, h - 0.2, -0.03, 0.03, 'flrk'); G.s('white', 0xe8ebec); G.q(f.p(l, y0, -0.05), f.p(0, y0, -0.05), f.p(0, 1.02, -0.05), f.p(l, 1.02, -0.05), [-f.nx, 0, -f.nz], 0, 0, 1, 1); G.q(f.p(l, h - 0.2, -0.05), f.p(0, h - 0.2, -0.05), f.p(0, h, -0.05), f.p(l, h, -0.05), [-f.nx, 0, -f.nz], 0, 0, 1, 1); const g = p.glass; g.s('smooth', 0xbcd3d6).ao(0.42); rect(g, f, 0.07, l - 0.07, 1.05, h - 0.23, -0.01); });
  G.s('wood', 0x9a8468); G.q(F.p(0, y0 + 0.01, 0), F.p(w, y0 + 0.01, 0), F.p(w, y0 + 0.01, -d), F.p(0, y0 + 0.01, -d), [0, 1, 0], 0, 0, 2, 2); G.s('white', WH); bar(G, F, -0.35, w + 0.35, h, h + 0.24, -d - 0.35, 0.45, 'flrtbk'); G.s('ledB', 0xbfe0ff); bar(G, F, -0.36, w + 0.36, h + 0.03, h + 0.07, 0.44, 0.47, 'fb'); G.s('glow', 0xfff1d6); bar(G, F, 0.3, w - 0.3, h - 0.02, h - 0.005, -d * 0.6, -d * 0.4, 'b');
  // внутри: стол, монитор, кресло; снаружи кондиционер, окошко, табличка
  N.s('wood', 0x7b5b3c); bar(N, F, 0.1, w - 0.1, 0.84, 0.89, -0.62, -0.08, 'flrtbk'); N.s('dark', 0x202427); bar(N, F, 0.35, 0.95, 0.98, 1.34, -0.42, -0.38); bar(N, F, 0.62, 0.68, 0.89, 0.98, -0.42, -0.38, 'flrk'); N.s('screen', 0x8fb8ff); bar(N, F, 0.37, 0.93, 1.0, 1.32, -0.385, -0.44, 'k'); N.s('dark', 0x2a2d31); bar(N, F, 1.35, 1.85, 0.58, 0.68, -1.2, -0.75); bar(N, F, 1.35, 1.85, 0.68, 1.25, -1.28, -1.2); const c = F.p(1.6, 0, -0.98); cyl(N, c[0], c[2], F.y + y0, F.y + 0.58, 0.05, 0.05, 8); G.s('white', 0xe4e6e6); const s = W[1]; bar(G, s, 0.45, 1.15, 0.45, 0.92, 0, 0.26, 'flrtb'); G.s('dark', 0x3a3f43); const m = s.p(0.72, 0.69, 0.265); cyl(G, m[0], m[2], 0, 0.001, 0.001, 0.001, 3); rect(G, s, 0.52, 0.94, 0.5, 0.87, 0.263); G.s('white', 0xe4e6e6); for (let i = 1; i < 5; i++) bar(G, s, 0.52, 0.94, 0.5 + i * 0.074 - 0.008, 0.5 + i * 0.074 + 0.008, 0.262, 0.272, 'f');
  if (text) D.signs.add(text, F, w / 2, 0.5, 0.012, 0.22, { c: '#ffffff', f: '700' }); const P = [F.p(-0.3, 0, 0.3), F.p(w + 0.3, 0, 0.3), F.p(w + 0.3, 0, -d - 0.3), F.p(-0.3, 0, -d - 0.3)].map(v => [v[0], v[2]]); D.solid([P], 1); const q = F.p(w / 2, 0, 0.9); D.light(q[0], q[2], 7, '255,240,214', 0.7);
}
// дорожный знак на столбике: STOP или ограничение
function sign(D, G, x, z, r, kind) { G.s('metal', 0x9aa2a6); cyl(G, x, z, L, L + 2.75, 0.04, 0.04, 8); const y = L + 2.5, n = kind === 'STOP' ? 8 : 24, a0 = n === 8 ? Math.PI / 8 : 0, F = frAt(x, z, r, 0, 0), P = (k, q, d) => { const a = a0 + k / n * 6.28319; return F.p(Math.cos(a) * q, y + Math.sin(a) * q, d); }; const face = (q, d, c, s) => { G.s('smooth', c); const i0 = G.n; for (let k = 0; k < n; k++) G.v(...P(k, q, d), F.nx * s, 0, F.nz * s, 0, 0); for (let k = 1; k + 1 < n; k++) s > 0 ? G.t(i0, i0 + k, i0 + k + 1) : G.t(i0, i0 + k + 1, i0 + k); }; face(0.4, 0.06, n === 8 ? WH : RD, 1); face(0.4, 0.045, 0x8d9498, -1); face(n === 8 ? 0.37 : 0.3, 0.064, n === 8 ? RD : WH, 1); D.signs.add(kind, F, 0, y - (n === 8 ? 0.1 : 0.17), 0.07, n === 8 ? 0.2 : 0.34, { c: n === 8 ? '#ffffff' : '#111111', f: '800', ls: 0 }); D.circ.push([x, z, 0.1, H0 - 1, 3]); }
// лежачий полицейский
function hump(G, cx, cz, tx, tz, h) { const F = frAt(cx, cz, Math.atan2(tx, tz), h * 2, L), n = Math.round(h * 2 / 0.5); for (let i = 0; i < n; i++) { const a = i / n * h * 2, b = (i + 1) / n * h * 2; G.s('smooth', i % 2 ? BK : YL); G.qn(F.p(a, 0, 0.22), F.p(b, 0, 0.22), F.p(b, 0.055, 0.1), F.p(a, 0.055, 0.1)); G.q(F.p(a, 0.055, 0.1), F.p(b, 0.055, 0.1), F.p(b, 0.055, -0.1), F.p(a, 0.055, -0.1), [0, 1, 0], 0, 0, 1, 1); G.qn(F.p(b, 0, -0.22), F.p(a, 0, -0.22), F.p(a, 0.055, -0.1), F.p(b, 0.055, -0.1)); } }

// пост с навесом: (x, z) — середина, t — вдоль дороги, h — половина проезжей части, dp — длина навеса
function post(D, V, id, x, z, tx, tz, h, dp, o = {}) {
  const p = D.part('post' + id), G = p.core, N = p.near, W = h * 2 + 5.2, hc = 5.15, rx = -tz, rz = tx, Q = (a, b) => [x + tx * a + rx * b, z + tz * a + rz * b], R = fillet(quad(x, z, rx, rz, W, dp).slice(), 0.9, 15), y = H0 + 0.1; p.r = 280;
  // навес: белая плита с тёмным поясом и световой линией, снизу панели и светильники
  const P = path(R); G.s('white', WH, 2, 1); band(G, P, y + hc + 0.16, 0.74, 0, -0.5, 'o'); G.s('alu', 0x24303a, 2, 1); band(G, path(off(R, -0.14)), y + hc, 0.17, 0, 0, 'o'); G.s('white', WH); flat(G, R, y + hc + 0.16, false); G.s('panel', 0xdfe2e2, 1.2, 1.2); flat(G, off(R, -0.14), y + hc, false); G.s('white', 0xe9ecec); flat(G, R, y + hc + 0.9); G.s('ledB', o.led ?? 0x5fb4ff); band(G, P, y + hc + 0.17, 0.05, 0.02, 0, 'o');
  for (const a of [-dp / 2 + 1.1, 0, dp / 2 - 1.1]) for (let b = -h + 1.75; b < h; b += 3.5) { const c = Q(a, b); G.s('glow', 0xfff4de); box(G, c[0], y + hc - 0.03, c[1], 1.2, 0.03, 0.22, Math.atan2(tx, tz) + Math.PI / 2, 'b'); } for (const b of [-h * 0.5, h * 0.5]) { const c = Q(0, b); D.light(c[0], c[1], 11, '255,246,228', 0.95); }
  // колонны на тротуарах: белые, внизу жёлто-чёрная защита
  for (const s of [-1, 1]) for (const a of [-dp / 2 + 0.75, dp / 2 - 0.75]) { const c = Q(a, s * (h + 1.15)); G.s('white', WH, 1, 2); cyl(G, c[0], c[1], H0, y + hc, 0.26, 0.26, 16); for (let i = 0; i < 4; i++) { G.s('smooth', i % 2 ? BK : YL); cyl(G, c[0], c[1], H0 + 0.1 + i * 0.25, H0 + 0.35 + i * 0.25, 0.29, 0.29, 16, i === 3 ? 't' : ''); } D.circ.push([c[0], c[1], 0.34, H0 - 1, 6]); N.s('white', 0xe6e8e8); const k = Q(a + Math.sign(a) * 0.4, s * (h + 0.6)); box(N, k[0], y + hc - 0.42, k[1], 0.13, 0.13, 0.34, Math.atan2(tx * Math.sign(a), tz * Math.sign(a))); N.s('dark', BK); cyl(N, k[0], k[1], y + hc - 0.3, y + hc, 0.025, 0.025, 6); }
  // по каждой стороне: надпись, стрелки над полосами, шлагбаум, будка справа, знаки и неровность
  for (const s of [1, -1]) {
    const dx = tx * s, dz = tz * s, qx = -dz, qz = dx, B = (a, b) => [x + dx * a + qx * b, z + dz * a + qz * b], back = Math.atan2(-dx, -dz), F = frAt(...B(-dp / 2, 0), back, W, 0);   // F смотрит навстречу едущим
    D.signs.add(o.name || 'TASHKENT CITY', F, W / 2, y + hc + 0.29, 0.03, 0.5, { c: '#1668c8', ls: 0.1 }); for (let b = 1.75; b < h; b += 3.5) { const T = frAt(...B(-dp / 2 + 0.35, b), back, 0, 0); G.s('dark', 0x101418); bar(G, T, -0.42, 0.42, y + hc - 0.86, y + hc, -0.12, 0, 'flrbk'); D.signs.add('\u2193', T, 0, y + hc - 0.72, 0.012, 0.5, { c: '#3dff86', f: '800', ls: 0 }); }
    { const T = frAt(...B(-dp / 2 + 0.35, -h * 0.5), back, 0, 0); G.s('dark', 0x101418); bar(G, T, -1.5, 1.5, y + hc - 0.7, y + hc, -0.12, 0, 'flrbk'); D.signs.add(s > 0 ? 'XUSH KELIBSIZ' : 'OQ YO\u02BBL!', T, 0, y + hc - 0.47, 0.012, 0.22, { c: '#ffb648', ls: 0.04 }); }
    barrier(D, V, G, ...B(-dp / 2 - 0.5, 0), dx, dz, h); hump(G, ...B(-dp / 2 - 2.5, h / 2), dx, dz, h / 2 - 0.15);
    const bf = frAt(...B(0.2, h + 0.62), Math.atan2(-qx, -qz), 2.5, H0 + 0.1); if (s > 0 || h > 5) booth(D, p, bf, 'POST \u2116 ' + (id * 2 - (s > 0 ? 1 : 0))); sign(D, G, ...B(-dp / 2 - 1.5, h + 0.75), back, 'STOP'); const q10 = B(-dp / 2 - 9, h + 0.75); if (D.cls(...q10) > 2) sign(D, G, ...q10, back, '10');
  }
  if (o.police) for (const s of [-1, 1]) for (const [k, c] of [[-0.5, 0x1b46ff], [0.5, 0xff2020]]) { const c0 = Q(s * (dp / 2 - 0.5), k); G.s('ledB', c); box(G, c0[0], y + hc + 0.9, c0[1], 0.24, 0.16, 0.9, Math.atan2(tx, tz)); }
}
// проход для людей: два турникета-трипода и рамка металлоискателя
function turnstile(D, p, x, z, r) {
  const G = p.core, F = frAt(x, z, r, 3.4, H0 + 0.1), Y = F.y; for (const u of [0.2, 1.35]) { G.s('metal', 0xbfc5c8); bar(G, F, u, u + 0.26, 0, 0.98, -0.6, 0.6, 'flrtk'); G.s('dark', BK); bar(G, F, u + 0.02, u + 0.24, 0.98, 1.0, -0.5, 0.5, 't'); G.s('ledB', 0x3dff86); bar(G, F, u + 0.08, u + 0.18, 0.99, 1.012, 0.3, 0.4, 'ft'); G.s('metal', 0xd5dadc); for (const a of [0.3, 2.4, 4.5]) { const c = F.p(u + 0.27, 0.86, 0), e = F.p(u + 0.27 + 0.62 * Math.max(0.25, Math.cos(a - 0.3)), 0.86 + Math.sin(a - 0.3) * 0.42, Math.sin(a - 0.3) * 0.22); tube(G, [c, e], 0.022, 6, 0.022, true); } }
  G.s('alu', 0x8b9499, 0.6, 1); bar(G, F, 2.3, 2.42, 0, 2.2, -0.3, 0.3, 'flrtk'); bar(G, F, 3.22, 3.34, 0, 2.2, -0.3, 0.3, 'flrtk'); bar(G, F, 2.3, 3.34, 2.2, 2.42, -0.3, 0.3, 'flrtbk'); G.s('ledB', 0xff3a30); bar(G, F, 2.7, 2.94, 2.28, 2.34, 0.3, 0.31, 'f'); G.s('white', WH); bar(G, F, -0.3, 3.8, 2.75, 2.95, -1.1, 1.1, 'flrtbk'); for (const u of [-0.1, 3.6]) { const c = F.p(u, 0, 0); G.s('white', WH); cyl(G, c[0], c[2], H0, Y + 2.75, 0.07, 0.07, 10); D.circ.push([c[0], c[2], 0.12, H0 - 1, 3]); } G.s('glow', 0xfff4de); bar(G, F, 0.4, 3.1, 2.73, 2.745, -0.1, 0.1, 'b'); D.solid([[F.p(0.1, 0, 0.6), F.p(3.4, 0, 0.6), F.p(3.4, 0, -0.6), F.p(0.1, 0, -0.6)].map(v => [v[0], v[2]])], 2); const q = F.p(1.7, 0, 0); D.light(q[0], q[2], 7, '255,244,226', 0.7);
}
// стойка с картой у въезда
function reader(G, D, x, z, r) { const F = frAt(x, z, r, 0.3, L); G.s('smooth', BL); bar(G, F, 0, 0.3, 0, 1.25, -0.12, 0.12, 'flrtk'); G.s('screen', 0x9fc4ff); rect(G, F, 0.05, 0.25, 0.95, 1.15, 0.125); G.s('ledB', 0x3dff86); rect(G, F, 0.09, 0.21, 0.78, 0.82, 0.125); D.circ.push([x, z, 0.24, H0 - 1, 1.3]); }

export function posts(D) {
  const V = D.moves = new Moves(D), n = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [x / l, z / l]; };
  post(D, V, 1, 305.1, -178.35, ...n([302.7, -178.6], [307.5, -178.1]), 7, 7.4, { police: true, name: 'NAZORAT PUNKTI' }); post(D, V, 2, 236.4, 264.6, ...n([236.7, 261], [236, 268.3]), 7, 7.6); post(D, V, 3, -66.2, 259.6, ...n([-65, 244.6], [-70.3, 300.5]), 3.6, 8.5);
  const p = D.part('gates'), G = p.core; p.r = 240; turnstile(D, p, 306.2, -187.6, Math.PI / 2 + 0.1); turnstile(D, p, -51.7, 246.6, 0.3);
  // стоянка перед гостиницей и проезд под ней: одна стрела на въезд и выезд
  for (const [x, z, a, b, h] of [[-13.6, 239.1, [-18.5, 238.7], [-3, 240.2], 2.8], [187.6, 258.6, [182, 258.1], [193.6, 259.1], 2.8], [-25.4, 245, [-24.7, 238.1], [-26.6, 258], 2.3]]) { const t = n(a, b); barrier(D, V, G, x, z, ...t, h, { two: true }); reader(G, D, x - t[0] * 2.4 + -t[1] * -(h + 0.5), z - t[1] * 2.4 + t[0] * -(h + 0.5), Math.atan2(-t[0], -t[1])); }
  // выдвижные столбики на служебных въездах с юга
  for (const [x, z, a, b] of [[144.2, 522.4, [147.7, 487.1], [144.2, 522.4]], [-20, 507.2, [-2.9, 317.9], [-20, 507.2]], [198.4, 523.5, [200.1, 500.4], [196.8, 544.3]]]) { const t = n(a, b), r = Math.atan2(t[0], t[1]); V.posts(x, z, r, 5, 1.3, { cx: x, cz: z, tx: t[0], tz: t[1], a: -4, b: 4, two: true }); for (const s of [-1, 1]) reader(G, D, x + t[1] * s * 3.7 + t[0] * s * 1.2, z - t[0] * s * 3.7 + t[1] * s * 1.2, r + (s > 0 ? 0 : Math.PI)); }
}
