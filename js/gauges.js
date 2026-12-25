// Живые приборки всех машин: цифры скорости, стрелки, тахометры, передача, топливо. Каждая повторяет раскладку и шрифт настоящей приборки.
// Экран — тонкая плоскость в 3 мм перед штатной приборкой модели (места в js/gaugePos.js сняты с самих моделей).
import * as THREE from 'three';
import { loadGaugeFonts } from './gaugeFont.js';
import { mbDigits as mb, bmDigits as bm } from './digits.js';
import { GAUGE_POS } from './gaugePos.js';
import { amgCluster } from './glecab.js';

const PI = Math.PI, RAD = PI / 180, HV = '"Helvetica Neue", Helvetica, Arial, sans-serif', AV = '"Avenir Next", Avenir, "Segoe UI", ' + HV;
const F = { por: 'Barlow, ' + HV, m: 'Michroma, ' + HV, lam: 'Quantico, ' + HV, ben: 'Montserrat, ' + HV, sai: 'Saira, ' + HV, rr: 'Cabin, "Gill Sans", ' + HV, hv: HV, av: AV };
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), R0 = Math.round;
const T = (g, s, x, y, px, f, col = '#fff', al = 'center', w = 500) => { g.fillStyle = col; g.font = `${w} ${px}px ${f}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y + px * 0.04); };
const it = (g, s, x, y, px, f, col, al, w, k = -0.2) => { g.save(); g.translate(x, y); g.transform(1, 0, k, 1, 0, 0); T(g, s, 0, 0, px, f, col, al, w); g.restore(); };
const arc = (g, x, y, r, a, b, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, a, b, b < a); g.stroke(); };
const ring = (g, x, y, r, w, c) => arc(g, x, y, r, 0, 2 * PI, w, c);
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const at = (x, y, r, a) => [x + Math.cos(a) * r, y + Math.sin(a) * r];
const line = (g, p, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); };
const poly = (g, p, c) => { g.fillStyle = c; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fill(); };
const box = (g, x, y, w, h, r, c, lw) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (lw) { g.lineWidth = lw; g.strokeStyle = c; g.stroke(); } else { g.fillStyle = c; g.fill(); } };
const lin = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach((c, i) => q.addColorStop(Array.isArray(c) ? c[0] : i / (s.length - 1), Array.isArray(c) ? c[1] : c)); return q; };
const rad = (g, x, y, r0, r1, ...s) => { const q = g.createRadialGradient(x, y, r0, x, y, r1); s.forEach((c, i) => q.addColorStop(Array.isArray(c) ? c[0] : i / (s.length - 1), Array.isArray(c) ? c[1] : c)); return q; };
const mir = (p, m) => p.map(([x, y]) => [2 * m - x, y]);
// круглая шкала: n — крупных делений, sub — мелких между ними, lab — подпись деления
function dial(g, o) {
  const { x, y, r, a0, sw, n, sub = 5, lab, lr = 0.78, fs, f, col = '#fff', w = 500, tl = 0.1, ts = 0.055, tw = 4, sw2 = 2, tc = col, sc = tc, red = 99, rc = '#ff2a22', skew } = o;
  g.lineCap = 'butt';
  for (let i = 0; i <= n * sub; i++) { const k = i / sub, a = a0 + sw * k / n, big = i % sub === 0, hot = k >= red - 1e-6; line(g, [at(x, y, r, a), at(x, y, r * (1 - (big ? tl : ts)), a)], big ? tw : sw2, hot ? rc : big ? tc : sc); }
  if (lab) for (let i = 0; i <= n; i++) { const s = lab(i); if (s === '' || s == null) continue; const p = at(x, y, r * lr, a0 + sw * i / n); (skew ? it : T)(g, s, ...p, fs, f, i >= red ? rc : col, 'center', w); }
}
const needle = (g, x, y, a, r0, r1, w0, w1, c) => { g.save(); g.translate(x, y); g.rotate(a); poly(g, [[r0, -w0], [r1, -w1], [r1, w1], [r0, w0]], c); g.restore(); };
const pump = (g, x, y, s, c) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = g.strokeStyle = c; g.beginPath(); g.roundRect(-9, -11, 13, 22, 2); g.fill(); g.clearRect(-6, -8, 7, 6); g.lineWidth = 2; g.beginPath(); g.moveTo(4, -3); g.lineTo(8, 0); g.lineTo(8, 7); g.quadraticCurveTo(11, 10, 12, 5); g.lineTo(12, -5); g.lineTo(8, -9); g.stroke(); g.restore(); };
const thermo = (g, x, y, s, c) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = c; g.fillRect(-1.5, -11, 3, 15); g.beginPath(); g.arc(0, 7, 4, 0, 7); g.fill(); g.fillRect(1, -9, 5, 2); g.fillRect(1, -5, 5, 2); g.strokeStyle = c; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-12, 10); g.quadraticCurveTo(-9, 7, -6, 10); g.moveTo(6, 10); g.quadraticCurveTo(9, 7, 12, 10); g.stroke(); g.restore(); };
const mStripes = (g, x, y, h, w = 9) => { ['#3fa9f5', '#1b3f8f', '#e2202c'].forEach((c, i) => poly(g, [[x + i * w, y + h], [x + i * w + w - 1, y + h], [x + i * w + w - 1 + h * 0.45, y], [x + i * w + h * 0.45, y]], c)); };
const num = s => parseInt(String(s.gear).replace(/\D/g, ''), 10) || 0, gl = s => num(s) ? 'D' : s.gear;
const interp = (v, S) => { for (let i = 1; i < S.length; i++) if (v <= S[i]) return (i - 1 + (v - S[i - 1]) / (S[i] - S[i - 1])) / (S.length - 1); return 1; };
const prnd = (g, s, x, y, px, f, dy, on, off, dx = 0) => ['P', 'R', 'N', 'D'].forEach((c, i) => T(g, c, x + dx * i, y + dy * i, c === gl(s) ? px * 1.25 : px, f, c === gl(s) ? on : off, 'center', 600));

// ---------- раскладки: W×H холста, face — неподвижное (рисуется один раз), live — то, что меняется ----------
const K = {};
// BMW M (iDrive 8, как в M5 G90): синий шестиугольник скорости и красный — оборотов
const MS = [0, 30, 60, 90, 120, 150, 180, 220, 260, 300], ML = [[195, 366], [93, 160], [163, 38]], MI = [[232, 350], [138, 166], [202, 50]];
const along = (P, k) => { const y = P[0][1] + (P[2][1] - P[0][1]) * k, [a, b] = y > P[1][1] ? [P[0], P[1]] : [P[1], P[2]], t = (y - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, y]; };
function hexFill(g, k, m, A, B, c, mark) { if (k > 0.004) { const p = [A[0], ...(along(A, k)[1] < A[1][1] ? [A[1]] : []), along(A, k)], q = [along(B, k), ...(along(B, k)[1] < B[1][1] ? [B[1]] : []), B[0]], s = [...p, ...q]; poly(g, m ? mir(s, 600) : s, c); } const e = [along(A, k), along(B, k)]; const d = [[e[0][0] - 4, e[0][1]], [e[1][0] + 6, e[0][1]]]; line(g, m ? mir(d, 600) : d, 5, mark); }
K.bm = { W: 1200, H: 446,
  face(g) {
    g.fillStyle = '#020305'; box(g, 0, 0, 1200, 446, 14, '#020305'); g.lineJoin = 'miter';
    for (const m of [0, 1]) {
      const M = p => m ? mir(p, 600) : p, hi = m ? '#ff2430' : '#2d8dff', lo = m ? 'rgba(255,40,52,.75)' : 'rgba(64,150,255,.8)', dk = m ? 'rgba(120,10,18,.5)' : 'rgba(12,44,96,.55)';
      poly(g, M([[163, 38], [93, 160], [195, 366], [232, 350], [138, 166], [202, 50]]), dk);
      for (const p of [[[196, 66], [300, 66], [250, 152], [150, 152]], [[310, 66], [372, 66], [418, 152], [262, 152]], [[262, 226], [430, 226], [500, 340], [320, 340]], [[442, 226], [462, 226], [532, 340], [512, 340]], [[430, 160], [474, 160], [512, 218], [466, 218]]]) poly(g, M(p), lin(g, 0, 60, 0, 340, 'rgba(18,42,84,.85)', 'rgba(10,24,52,.6)'));
      line(g, M([[404, 38], [163, 38], [93, 160], [195, 366], [570, 366], [586, 338], [456, 94]]), 4, lo); line(g, M([[163, 38], [93, 160], [195, 366]]), 7, hi); line(g, M([[330, 50], [202, 50], [138, 166], [232, 350], [560, 350]]), 2.5, lo);
      g.fillStyle = m ? rad(g, 760, 366, 4, 200, 'rgba(255,40,50,.35)', 'rgba(255,40,50,0)') : rad(g, 440, 366, 4, 200, 'rgba(50,140,255,.4)', 'rgba(50,140,255,0)'); g.fillRect(m ? 600 : 200, 366, 400, 26);
      const n = m ? 9 : MS.length; for (let i = 0; i < n; i++) { const q = along(ML, i / (n - 1)), p = m ? mir([q], 600)[0] : q; bm(g, m ? i : MS[i], p[0] + (m ? 20 : -20), p[1] + (i ? 0 : -4), 17, m ? (i > 6 ? '#ff4a4a' : '#e88a8a') : '#b4d2f0', m ? 'left' : 'right', m ? 1.38 : 1.05); }
      // запас топлива и температура масла — наклонные столбики
      const b = M([[196, 214], [246, 316]]); line(g, b, 9, 'rgba(130,140,150,.35)'); ['1', '1/2', '0'].forEach((t, i) => { const q = M([[222 + i * 25, 214 + i * 51]])[0]; bm(g, m ? ['150', '100', '50'][i] : t, q[0], q[1], 12, '#d8dde3', m ? 'right' : 'left', 1.05); });
    }
    pump(g, 292, 296, 0.9, '#d8dde3'); thermo(g, 906, 296, 0.9, '#d8dde3');
    T(g, 'km/h', 230, 20, 21, HV, '#5b8fd0', 'center', 300); T(g, '1/min x 1000', 950, 20, 21, HV, '#c05a60', 'center', 300); mStripes(g, 34, 350, 22, 10);
    poly(g, [[470, 384], [730, 384], [700, 424], [500, 424]], '#0a1b38'); bm(g, 4, 590, 405, 17, '#e8edf2', 'right'); T(g, 'WD', 594, 405, 25, F.por, '#e8edf2', 'left', 700);
  },
  live(g, s) {
    hexFill(g, interp(s.v, MS), 0, ML, MI, lin(g, 0, 366, 0, 38, 'rgba(90,170,255,.95)', 'rgba(190,225,255,.9)'), '#fff'); hexFill(g, cl(s.rpm / 8000), 1, ML, MI, lin(g, 0, 366, 0, 38, 'rgba(255,30,42,.95)', 'rgba(255,90,80,.95)'), '#fff');
    bm(g, R0(s.v), 368, 180, 64, '#fff', 'center', 1.22); T(g, 'km/h', 368, 240, 24, HV, '#6f9ad8', 'center', 300); bm(g, num(s) ? 'D' + num(s) : s.gear, 836, 180, 64, '#fff', 'center', 1.22); T(g, s.sport ? 'SPORT' : 'COMFORT', 836, 240, 23, F.por, '#e4ebf3', 'center', 700);
    const q = cl(s.fuel); line(g, [[246, 316], [246 - 50 * q, 316 - 102 * q]], 9, q < 0.12 ? '#ff4a30' : '#f2f5f8'); const h = cl((s.oil - 50) / 100); line(g, [[954, 316], [954 + 50 * h, 316 - 102 * h]], 9, '#f2f5f8');
    bm(g, s.hm, 34, 406, 19, '#e8dfe2', 'left', 1.08); { const w = bm(g, R0(s.fuel * 610), 262, 406, 19, '#e8dfe2', 'left', 1.08); T(g, 'km', 270 + w, 406, 24, HV, '#e8dfe2', 'left', 300); } pump(g, 238, 406, 1, '#e4e9ee'); T(g, '°C', 1166, 406, 24, HV, '#e8dfe2', 'right', 300); bm(g, '+21.0', 1130, 406, 19, '#e8dfe2', 'right', 1.08);
  } };
// BMW X7 (iDrive 8): белые шестиугольники, цифра скорости по центру
const XS = [0, 30, 60, 90, 120, 150, 200, 260], XL = [[190, 350], [35, 162], [164, 37]], XI = [[226, 340], [80, 164], [194, 50]];
K.x7 = { W: 1200, H: 426,
  face(g) {
    box(g, 0, 0, 1200, 426, 10, '#010204');
    for (const m of [0, 1]) { const M = p => m ? mir(p, 609) : p;
      line(g, M([[270, 37], [164, 37], [35, 162], [190, 350], [540, 350]]), 6, '#eef4f8'); line(g, M([[250, 50], [194, 50], [80, 164], [226, 340], [420, 340]]), 2, 'rgba(120,190,215,.6)');
      const n = m ? 8 : XS.length; for (let i = 0; i < n; i++) { const q = along(XI, i / (n - 1)), p = M([[q[0] + 16, q[1]]])[0]; T(g, m ? i : XS[i], p[0], p[1], 29, F.por, m && i > 6 ? '#ff6a5a' : '#e6edf2', m ? 'right' : 'left'); const e = along(XL, i / (n - 1)); line(g, M([[e[0] + 4, e[1]], [e[0] + 22, e[1]]]), 3, '#dfe7ec'); }
      line(g, M([[300, 90], [470, 330]]), 1.5, 'rgba(190,200,220,.35)'); }
    for (const x of [455, 763]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const a = x - 34 + i * 34, b = 92 + j * 40; for (let k = 0; k < 3; k++) line(g, [at(a, b, 18, k * PI / 3 + PI / 6), at(a, b, -18, k * PI / 3 + PI / 6)], 1, 'rgba(90,120,170,.35)'); }
    mStripes(g, 588, 78, 26, 9); T(g, 'km/h', 262, 50, 20, F.por, '#cfd8df', 'left'); T(g, 'RPM x1000', 956, 50, 20, F.por, '#cfd8df', 'right'); pump(g, 24, 398, 1.1, '#dfe6ea');
  },
  live(g, s) {
    const k = interp(s.v, XS), r = cl(s.rpm / 7000);
    for (const [q, m] of [[k, 0], [r, 1]]) { const x = m ? 868 : 350, p = m ? [[1000, 340], [780, 340], [900, 110], [1040, 170]] : [[218, 340], [438, 340], [318, 110], [178, 170]]; g.save(); g.beginPath(); p.forEach((z, i) => i ? g.lineTo(...z) : g.moveTo(...z)); g.clip(); g.globalAlpha = 0.45 + 0.55 * q; g.fillStyle = rad(g, x + (m ? -10 : 10), 336, 10, 90 + 170 * q, 'rgba(255,240,240,.95)', [0.35, 'rgba(236,96,130,.8)'], [0.7, 'rgba(70,40,110,.45)'], 'rgba(10,10,40,0)'); g.fillRect(x - 260, 60, 520, 290); g.restore(); }
    for (const [q, m] of [[k, 0], [r, 1]]) { const z = [XL[0], ...(along(XL, q)[1] < XL[1][1] ? [XL[1]] : []), along(XL, q), along(XI, q), ...(along(XI, q)[1] < XI[1][1] ? [XI[1]] : []), XI[0]]; poly(g, m ? mir(z, 609) : z, 'rgba(255,238,236,.82)'); const e = along(XL, q), l = [[e[0] - 10, e[1]], [e[0] + 74, e[1]]]; line(g, m ? mir(l, 609) : l, 5, '#fff'); }
    T(g, R0(s.v), 609, 176, 112, F.por, '#fff', 'center', 400); T(g, 'km/h', 609, 246, 27, F.por, '#cfd8df'); T(g, num(s) ? 'D' + num(s) : s.gear, 609, 316, 46, F.por);
    T(g, R0(s.fuel * 1180) + ' km', 46, 396, 27, F.por, '#dfe6ea', 'left'); T(g, s.hm, 206, 396, 27, F.por, '#dfe6ea', 'left'); T(g, '+21.5 °C', 1010, 396, 27, F.por, '#dfe6ea', 'right'); for (let i = 0; i < 3; i++) line(g, [[1040 + i * 46, 398], [1080 + i * 46, 398]], 5, ['#5d8cff', '#e8edf2', '#ff5a5a'][i]);
  } };
// Mercedes-AMG: та же приборка, что в GLE (стрелки, синий свет, BOOST)
K.amg = { W: 1536, H: 585, all: (g, W, H, s) => amgCluster(g, W, H, s) };
// Mercedes-Maybach GLS: тонкие кольца, серебряные стрелки
const mbS = i => [0, 20, 40, 60, 100, 140, 180, 220, 260][i], MBV = [0, 20, 40, 60, 100, 140, 180, 220, 260];
K.mb = { W: 1240, H: 474,
  face(g) {
    box(g, 0, 0, 1240, 474, 10, '#010307'); g.fillStyle = rad(g, 620, 250, 20, 330, 'rgba(20,96,170,.85)', [0.55, 'rgba(8,42,86,.7)'], 'rgba(2,8,18,0)'); g.fillRect(300, 60, 640, 400);
    for (let j = 0; j < 9; j++) for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,200,255,${0.32 - j * 0.03})`; g.fillRect(420 + i * 10 + (j % 2) * 5, 330 + j * 9 + j * j * 0.5, 2, 2); }
    for (const [x, t] of [[218, 0], [1022, 1]]) {
      disc(g, x, 237, 214, '#02050a'); g.fillStyle = lin(g, 0, 240, 0, 440, 'rgba(18,70,120,.75)', 'rgba(4,16,34,.2)'); g.beginPath(); g.arc(x, 237, 212, 0, PI); g.fill(); for (let i = 0; i < 150; i++) line(g, [at(x, 237, 86, i * 2.4 * RAD), at(x, 237, 196, i * 2.4 * RAD)], 1, `rgba(60,150,230,${0.1 + 0.22 * Math.max(0, Math.sin(i * 2.4 * RAD))})`); disc(g, x, 237, 104, 'rgba(2,5,10,.72)');
      ring(g, x, 237, 213, 3.5, lin(g, 0, 24, 0, 450, '#fff4ec', '#d9b9ae', '#8a93a8')); 
      dial(g, { x, y: 237, r: 207, a0: 143 * RAD, sw: 254 * RAD, n: 8, sub: 1, tl: 0.05, tw: 5, col: '#f2f5f8' }); for (let i = 0; i <= 8; i++) mb(g, t ? i : mbS(i), ...at(x, 237, t ? 164 : 160, (143 + 254 * i / 8) * RAD), t ? 24 : 20, '#f2f5f8', 0.088);
      if (t) for (let i = 0; i < 6; i++) arc(g, x, 237, 204, (365.5 + i * 5.3) * RAD, (370 + i * 5.3) * RAD, 9, '#9c1f2c');
      // эмблема: два переплетённых «M» в арке
      g.save(); g.translate(x, 142); g.strokeStyle = '#d9b98a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-20, 14); g.lineTo(-20, -4); g.lineTo(0, -20); g.lineTo(20, -4); g.lineTo(20, 14); g.closePath(); g.moveTo(-13, 14); g.lineTo(-9, -5); g.lineTo(-2, 10); g.lineTo(5, -5); g.lineTo(8, 14); g.moveTo(-6, 14); g.lineTo(-2, -7); g.lineTo(4, 8); g.lineTo(10, -7); g.lineTo(14, 14); g.stroke(); g.restore();
    }
    T(g, 'km/h', 218, 306, 20, F.sai, '#dfe6ec'); T(g, 'x1000/min', 1022, 306, 20, F.sai, '#dfe6ec'); T(g, 'POWER', 948, 384, 17, F.por, '#cfd6dc'); T(g, 'CHARGE', 1100, 384, 17, F.por, '#4ad37a'); T(g, 'EQ', 1022, 384, 30, F.por, '#36a8ff', 'center', 700);
    box(g, 476, 158, 288, 150, 14, 'rgba(12,52,98,.85)'); box(g, 476, 158, 288, 150, 14, 'rgba(120,190,240,.55)', 2);
    arc(g, 218, 237, 197, 0.36 * PI, 0.64 * PI, 7, 'rgba(150,175,200,.35)'); T(g, '0', 112, 410, 18, F.por); T(g, '1', 324, 410, 18, F.por); pump(g, 174, 384, 1.1, '#e8eef4');
  },
  live(g, s) {
    arc(g, 218, 237, 197, (0.64 - 0.28 * cl(s.fuel)) * PI, 0.64 * PI, 7, '#f2f6fa'); T(g, R0(s.fuel * 640) + ' km', 192, 385, 23, F.por, '#e8eef4', 'left');
    const n = (x, a) => { needle(g, x, 237, a, -52, 196, 4, 1.4, lin(g, 0, -5, 0, 5, '#fff', '#aeb8c2')); disc(g, x, 237, 26, '#0a0e14'); ring(g, x, 237, 24, 6, '#d9dfe5'); };
    n(218, (143 + 254 * interp(s.v, MBV)) * RAD); n(1022, (143 + 254 * cl(s.rpm / 8000)) * RAD);
    mb(g, R0(s.v), 620, 220, 66, '#fff', 0.078); T(g, 'km/h', 620, 284, 23, F.sai, '#dfe6ec'); T(g, '16.0 °C', 520, 40, 28, F.por, '#e8eef4'); T(g, s.hm, 726, 40, 28, F.por, '#e8eef4');
    ['R', 'N', 'P', 'D'].forEach((c, i) => c === 'D' ? 0 : T(g, c, 706, 384 + i * 26, 21, F.por, c === gl(s) ? '#fff' : 'rgba(220,230,240,.5)')); box(g, 724, 392, 44, 40, 6, '#e8eef4', 3); T(g, num(s) || gl(s), 746, 412, 30, F.por); box(g, 540, 398, 92, 30, 4, '#25c04c'); T(g, 'READY', 586, 413, 22, F.por, '#04240e', 'center', 700);
  } };
// Mercedes-AMG E 63 (стиль Supersport): жёлтое кольцо тахометра, скорость внутри
K.e63 = { W: 1230, H: 482,
  face(g) {
    box(g, 0, 0, 1230, 482, 8, '#020305'); g.fillStyle = lin(g, 0, 210, 0, 330, 'rgba(20,44,72,.0)', 'rgba(24,58,96,.75)', 'rgba(6,14,24,0)'); g.fillRect(0, 210, 1230, 120);
    g.fillStyle = lin(g, 0, 392, 0, 482, 'rgba(210,216,222,.5)', 'rgba(120,126,132,.12)', 'rgba(0,0,0,0)'); g.fillRect(60, 392, 1110, 90); for (let i = -9; i <= 9; i++) line(g, [[608 + i * 44, 392], [608 + i * 110, 482]], 1.5, 'rgba(10,12,16,.6)');
    line(g, [[40, 92], [330, 92], [420, 190]], 2, 'rgba(150,170,190,.5)'); line(g, [[1190, 92], [890, 92], [800, 190]], 2, 'rgba(150,170,190,.5)'); line(g, [[40, 356], [330, 356], [420, 330]], 2, 'rgba(150,170,190,.35)'); line(g, [[1190, 356], [890, 356], [800, 330]], 2, 'rgba(150,170,190,.35)');
    disc(g, 608, 224, 216, '#050608'); g.lineWidth = 60; g.strokeStyle = lin(g, 0, 20, 0, 430, '#08090b', '#15181c', '#8e959b'); g.beginPath(); g.arc(608, 224, 174, 0, 7); g.stroke();
    arc(g, 608, 224, 174, 12 * RAD, 47 * RAD, 60, lin(g, 760, 250, 700, 400, '#7a0a10', '#ff2430')); ring(g, 608, 224, 208, 9, '#e6c51c'); ring(g, 608, 224, 199, 2, '#5c4d06');
    dial(g, { x: 608, y: 224, r: 200, a0: 135 * RAD, sw: 270 * RAD, n: 8, sub: 4, lab: null, tl: 0.13, ts: 0.07, tw: 6, sw2: 3 }); for (let i = 0; i <= 8; i++) mb(g, i, ...at(608, 224, 154, (135 + 33.75 * i) * RAD), 26, '#fff', 0.095);
    disc(g, 608, 224, 124, rad(g, 608, 200, 10, 124, '#191d22', '#07090b')); ring(g, 608, 224, 124, 3, '#8b939b'); g.fillStyle = '#c9ced3'; g.fillRect(520, 404, 176, 28); T(g, '/////AMG', 608, 418, 26, F.sai, '#111', 'center');
    T(g, 'km/h', 608, 134, 24, F.sai, '#dfe4e8', 'center'); T(g, 'min', 890, 154, 20, F.sai, '#dfe4e8'); T(g, 'BOOST', 1000, 154, 26, F.sai, '#fff', 'center'); T(g, 'max', 1110, 154, 20, F.sai, '#dfe4e8'); T(g, 'OIL', 150, 154, 26, F.sai, '#fff', 'center'); T(g, 'ENGINE', 150, 250, 26, F.sai, '#fff', 'center'); T(g, 'RANGE', 1000, 250, 26, F.sai, '#fff', 'center'); pump(g, 608, 466, 1, '#e6e9ec'); T(g, '0', 478, 466, 20, F.por); T(g, '1', 738, 466, 20, F.por);
  },
  live(g, s) {
    const k = cl(s.rpm / 8000), a = (135 + 270 * k) * RAD; g.globalAlpha = 0.6; arc(g, 608, 224, 174, 135 * RAD, a, 58, k > 0.86 ? '#ff2a22' : lin(g, 440, 400, 700, 60, 'rgba(255,214,40,.12)', 'rgba(255,214,40,.75)')); g.globalAlpha = 1; needle(g, 608, 224, a, 126, 204, 5, 4, '#ff2a22');
    mb(g, R0(s.v), 606, 206, 62, '#fff', 0.082); const n = num(s); if (n) mb(g, n, 606, 302, 36, '#ffd21c', 0.095); else T(g, s.gear, 608, 306, 52, F.por, '#ffd21c', 'center', 700);
    for (let i = 0; i < 16; i++) { g.fillStyle = i / 16 < s.bo ? '#ffd21c' : 'rgba(255,214,40,.16)'; g.fillRect(872 + i * 16, 112, 13, 20); }
    T(g, R0(s.oil) + ' °C', 150, 196, 34, F.sai, '#fff', 'center'); T(g, R0(s.oil - 6) + ' °C', 150, 292, 34, F.sai, '#fff', 'center'); T(g, R0(s.fuel * 580) + ' km', 1000, 292, 34, F.sai, '#fff', 'center'); T(g, '21.0 °C', 60, 56, 27, F.por, '#dfe4e8', 'left'); T(g, s.hm, 1170, 56, 27, F.por, '#dfe4e8', 'right');
    g.fillStyle = 'rgba(230,197,28,.2)'; g.fillRect(500, 440, 216, 10); g.fillStyle = '#e6c51c'; g.fillRect(500, 440, 216 * cl(s.fuel), 10);
  } };
// Brabus 850 (S-класс W223, стиль Sport): красные дуги, лиловый горизонт
K.b850 = { W: 1280, H: 510,
  face(g) {
    box(g, 0, 0, 1280, 510, 18, '#000'); for (const m of [0, 1]) { const X = x => m ? 1280 - x : x; g.save(); g.beginPath(); g.moveTo(X(150), 236); g.quadraticCurveTo(X(230), 190, X(290), 120); g.quadraticCurveTo(X(330), 80, X(420), 130); g.lineTo(X(640), 170); g.lineTo(X(640), 236); g.closePath(); g.clip(); g.fillStyle = lin(g, 0, 80, 0, 236, 'rgba(70,40,160,0)', 'rgba(84,52,180,.5)', 'rgba(60,34,140,.15)'); g.fillRect(0, 80, 1280, 160); g.restore(); }
    disc(g, 640, 236, 232, 'rgba(0,0,0,.72)'); g.save(); g.beginPath(); g.rect(560, 100, 160, 134); g.clip(); g.fillStyle = rad(g, 640, 234, 6, 90, 'rgba(210,190,255,.75)', 'rgba(110,80,230,.4)', 'rgba(60,30,150,0)'); g.fillRect(540, 100, 200, 134); g.restore();
    for (const m of [0, 1]) { const M = a => m ? PI - a : a, A = (r, a, b, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); m ? g.arc(640, 236, r, PI - b, PI - a) : g.arc(640, 236, r, a, b); g.stroke(); };
      A(276, 142 * RAD, 218 * RAD, 46, '#3a0508'); A(300, 140 * RAD, 220 * RAD, 3, '#ff4a50'); A(252, 142 * RAD, 218 * RAD, 2, '#a3121a'); A(388, 150 * RAD, 209 * RAD, 2.5, '#b9bec6'); A(124, 128 * RAD, 232 * RAD, 7, '#b4141c'); A(150, 140 * RAD, 220 * RAD, 1.5, 'rgba(200,200,210,.35)'); A(196, 145 * RAD, 215 * RAD, 1.5, 'rgba(200,200,210,.25)');
      ['0', m ? '80' : '150', m ? '160' : '300', m ? '230' : '450'].forEach((t, i) => { mb(g, t, m ? (i ? 984 : 970) : 294, 366 - i * 68, 14.5, '#f2f4f7', 0.1); if (!i) T(g, m ? 'kW' : 'Nm', m ? 1000 : 322, 368, 16, F.sai, '#f2f4f7'); }); }
    T(g, 'km/h', 640, 66, 20, F.sai, '#e8ecf0', 'center'); line(g, [[462, 66], [608, 66]], 2, '#cfd5db'); line(g, [[672, 66], [820, 66]], 2, '#cfd5db'); T(g, 'rpm', 640, 394, 16, F.sai, '#e8ecf0', 'center'); T(g, 'G-Force', 126, 158, 21, F.por, '#e8ecf0'); ring(g, 126, 262, 78, 2, '#b9bec6'); for (let i = 0; i < 4; i++) line(g, [at(126, 262, 60, i * PI / 2), at(126, 262, 72, i * PI / 2)], 4, '#d0202a');
    T(g, 'Boost', 1140, 158, 21, F.por, '#e8ecf0'); arc(g, 1140, 262, 78, 160 * RAD, 380 * RAD, 2, '#b9bec6'); dial(g, { x: 1140, y: 262, r: 76, a0: 160 * RAD, sw: 220 * RAD, n: 4, sub: 2, lab: i => i * 0.5, lr: 0.68, fs: 17, f: F.por, tl: 0.16, tw: 3 });
    box(g, 552, 410, 176, 44, 8, lin(g, 0, 410, 0, 454, '#0c1c5a', '#101a4a')); T(g, 'SPORT', 640, 426, 21, F.por, '#fff', 'center', 700); pump(g, 210, 446, 1.2, '#e8ecf0'); T(g, '0', 128, 446, 22, F.por); T(g, '1', 330, 446, 22, F.por); line(g, [[126, 470], [332, 470]], 4, 'rgba(120,130,210,.45)');
  },
  live(g, s) {
    const k = cl(s.rpm / 7000); for (const m of [0, 1]) { const b = (142 + 76 * (1 - 0)) * RAD, e = (142 + 76 * k) * RAD; g.lineWidth = 44; g.strokeStyle = lin(g, 0, 420, 0, 60, '#c30f1a', '#ff3a3f'); g.beginPath(); m ? g.arc(640, 236, 276, PI - e, PI - 142 * RAD) : g.arc(640, 236, 276, PI + (PI - 142 * RAD - 0) - 2 * (PI - 142 * RAD) + 0, 0); g.beginPath(); m ? g.arc(640, 236, 276, 38 * RAD - 76 * k * RAD, 38 * RAD) : g.arc(640, 236, 276, 142 * RAD, (142 + 76 * k) * RAD); g.stroke(); const a = m ? (38 - 76 * k) * RAD : (142 + 76 * k) * RAD; line(g, [at(640, 236, 250, a), at(640, 236, 302, a)], 5, '#fff'); void b; }
    mb(g, R0(s.v), 636, 226, 62, '#fff', 0.085); const n = num(s); if (n) mb(g, n, 638, 318, 30, '#fff', 0.095); else T(g, s.gear, 640, 320, 38, F.por, '#fff', 'center', 600); T(g, R0(s.rpm / 10) * 10, 640, 372, 20, F.sai, '#ff8a86', 'center');
    disc(g, 126 + cl(s.gx, -1, 1) * 60, 262 + cl(s.gy, -1, 1) * 60, 8, '#ff2a34'); needle(g, 1140, 262, (160 + 220 * s.bo * 0.85) * RAD, 4, 60, 3, 1.5, '#ff2a34'); disc(g, 1140, 262, 8, '#d8dde2'); T(g, (s.bo * 1.7).toFixed(1) + ' bar', 1140, 318, 21, F.por);
    for (const [x, y, q] of [[306, 366, s.bo], [974, 366, s.bo * cl(s.v / 160)]]) { g.fillStyle = '#ff2a34'; g.fillRect(x - 14, y - 204 * q - 2, 28, 5); }
    line(g, [[126, 470], [126 + 206 * cl(s.fuel), 470]], 4, '#a9b4ff'); for (let i = 0; i < 7; i++) { g.fillStyle = i === Math.max(0, n - 1) % 7 ? '#ff3a50' : '#dfe4ea'; g.fillRect(562 + i * 23, 442, 17, 5); }
    T(g, s.hm, 806, 34, 24, F.por, '#e8ecf0'); T(g, '21 °C', 474, 34, 24, F.por, '#e8ecf0'); ['R', 'N', 'D'].forEach((c, i) => T(g, c, 1186, 424 + i * 25, 24, F.por, c === gl(s) ? '#fff' : 'rgba(220,225,232,.5)')); T(g, gl(s) === 'D' ? 'D' : gl(s), 1216, 448, 34, F.por); T(g, R0(s.fuel * 720) + ' km', 230, 408, 20, F.sai, '#dfe4ea', 'center');
  } };
// Cadillac Escalade: OLED с большой дугой скорости
const EA = 147 * RAD, ES = 246 * RAD, escClip = g => { g.beginPath(); g.moveTo(112, 40); g.quadraticCurveTo(120, 8, 160, 6); g.lineTo(1040, 6); g.quadraticCurveTo(1080, 8, 1090, 40); g.lineTo(1196, 300); g.lineTo(1196, 377); g.lineTo(4, 377); g.lineTo(4, 300); g.closePath(); g.clip(); };
K.esc = { W: 1200, H: 377,
  face(g) {
    g.save(); escClip(g); g.fillStyle = '#020308'; g.fillRect(0, 0, 1200, 377); g.fillStyle = rad(g, 300, 150, 10, 190, 'rgba(40,60,110,.35)', 'rgba(0,0,0,0)'); g.fillRect(100, 0, 400, 340); arc(g, 587, 206, 182, EA, EA + ES, 5, 'rgba(170,180,195,.35)');
    dial(g, { x: 587, y: 206, r: 198, a0: EA, sw: ES, n: 13, sub: 4, lab: i => i % 2 ? '' : i * 20, lr: 0.76, fs: 26, f: F.ben, w: 500, tl: 0.1, ts: 0.05, tw: 3, sw2: 1.5, col: '#c9d0d8' });
    for (let i = 0; i <= 6; i++) { const x = 40 + i * 56; T(g, i, x, 306, 20, F.ben, i > 5 ? '#ff3a34' : '#dfe4ea'); line(g, [[x, 318], [x, 326]], 2, '#dfe4ea'); if (i < 6) line(g, [[x + 28, 320], [x + 28, 326]], 1.5, '#8a929b'); } T(g, 'RPM x1000', 372, 356, 17, F.ben, '#c9d0d8', 'right'); T(g, 'E', 830, 306, 20, F.ben, '#ff3a34'); T(g, 'F', 1160, 306, 20, F.ben); pump(g, 836, 356, 0.95, '#e6eaee'); g.restore();
  },
  live(g, s) {
    g.save(); escClip(g); const a = EA + ES * cl(s.v / 260); g.save(); g.beginPath(); g.moveTo(587, 206); g.arc(587, 206, 180, EA, a); g.closePath(); g.clip(); g.fillStyle = rad(g, 587, 206, 90, 182, 'rgba(60,84,140,.35)', 'rgba(130,160,215,.85)'); g.fillRect(400, 20, 380, 380); g.restore(); arc(g, 587, 206, 182, EA, a, 5, '#f4f7fa'); g.save(); g.translate(...at(587, 206, 190, a)); g.rotate(a); box(g, -14, -6, 28, 12, 3, '#45e04a'); g.restore();
    dial(g, { x: 587, y: 206, r: 1, a0: EA, sw: ES, n: 13, sub: 1, lab: i => i % 2 || i * 20 > s.v ? '' : i * 20, lr: 150.5, fs: 26, f: F.ben, tl: 0, ts: 0, tw: 0.01, sw2: 0.01 });
    disc(g, 587, 206, 99, '#04060b'); ring(g, 587, 206, 98, 4, '#aeb8c4'); T(g, R0(s.v), 587, 194, 78, F.ben); T(g, 'km/h', 587, 250, 24, F.ben, '#c9d0d8'); T(g, num(s) ? 'D' + num(s) : s.gear, 587, 336, 44, F.ben);
    const x = cl(s.rpm / 6000) * 336; line(g, [[40, 332], [376, 332]], 7, 'rgba(140,150,165,.25)'); line(g, [[40, 332], [40 + x, 332]], 7, '#f4f7fa'); line(g, [[40 + x, 322], [40 + x, 342]], 3, '#fff'); line(g, [[830, 332], [1160, 332]], 7, 'rgba(140,150,165,.25)'); line(g, [[830, 332], [830 + 330 * cl(s.fuel), 332]], 7, '#f4f7fa');
    T(g, '21°', 150, 110, 30, F.ben, '#dfe4ea', 'left'); T(g, s.hm, 150, 160, 36, F.ben, '#fff', 'left'); T(g, s.day, 150, 202, 23, F.ben, '#9db4e6', 'left'); T(g, R0(s.fuel * 710) + ' km', 858, 356, 24, F.ben, '#fff', 'left'); T(g, (s.km).toFixed(1) + ' km', 40, 356, 24, F.ben, '#fff', 'left');
    T(g, 'Trip', 880, 92, 24, F.ben, '#9aa6b6', 'left'); T(g, s.km.toFixed(1) + ' km', 880, 136, 38, F.ben, '#fff', 'left'); T(g, 'Oil ' + R0(s.oil) + ' °C', 880, 190, 25, F.ben, '#c9d0d8', 'left'); T(g, 'Engine ' + R0(s.oil - 4) + ' °C', 880, 230, 25, F.ben, '#c9d0d8', 'left'); g.restore();
  } };
// Land Rover: две круглые шкалы. o.sp — слева скорость (Defender) или тахометр (Range Rover)
const LRV = [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260];
K.lr = { W: 1140, H: 440, face(g, o) { const W = g.canvas.width, R = W - 222, m = W / 2, q0 = m - 240, q1 = m + 240;
    box(g, 0, 0, W, 440, 8, '#030506'); g.fillStyle = lin(g, 0, 0, 0, 440, '#10201f', '#050a0b'); if (!o.sp) g.fillRect(0, 0, W, 440); line(g, [[q0, 40], [q1, 40]], 2, 'rgba(200,210,215,.55)'); line(g, [[q0, 398], [q1, 398]], 2, 'rgba(200,210,215,.55)');
    for (const [x, t] of [[222, o.sp], [R, !o.sp]]) { disc(g, x, 220, 212, '#07090a'); disc(g, x, 220, 208, lin(g, 0, 10, 0, 430, '#2c3032', '#121516')); ring(g, x, 220, 209, 4, '#e6eaec'); disc(g, x, 220, 128, '#040606'); if (!o.sp) { g.save(); g.beginPath(); g.arc(x, 220, 126, 0, 7); g.clip(); for (let i = -30; i < 30; i++) line(g, [[x + i * 9, 90], [x + i * 9 + 260, 350]], 2, 'rgba(120,170,165,.16)'); g.restore(); } ring(g, x, 220, 127, 2, '#8c9699');
      dial(g, { x, y: 220, r: 204, a0: 135 * RAD, sw: 270 * RAD, n: t ? 13 : 8, sub: t ? 2 : 5, lab: t ? i => LRV[i] : i => i, lr: t ? 0.79 : 0.78, fs: t ? 26 : 40, f: F.av, w: 600, tl: 0.09, ts: 0.05, tw: 4, col: '#eef2f3', red: t ? 99 : 7 }); if (!t) arc(g, x, 220, 200, (135 + 270 * 6.5 / 8) * RAD, 405 * RAD, 7, '#ff3a26'); }
    for (const [x, q] of [[222, 1], [R, 0]]) { arc(g, x, 220, 178, 0.4 * PI, 0.6 * PI, 10, 'rgba(200,210,215,.22)'); T(g, q ? 'E' : 'C', x - 74, 404, 20, F.av); T(g, q ? 'F' : 'H', x + 74, 404, 20, F.av); } pump(g, 222, 368, 1, '#e6eaec'); thermo(g, R, 366, 1, '#e6eaec');
    // схема полного привода посередине
    g.strokeStyle = '#cfd6d8'; g.lineWidth = 5; for (const y of [150, 290]) { line(g, [[m - 70, y], [m + 70, y]], 5, '#b9c2c5'); for (const x of [m - 82, m + 82]) box(g, x - 13, y - 30, 26, 60, 7, '#59656a'); } line(g, [[m, 150], [m, 290]], 5, '#b9c2c5'); disc(g, m, 150, 12, '#b9c2c5'); disc(g, m, 290, 12, '#b9c2c5');
  }, live(g, s, o) { const W = g.canvas.width, R = W - 222, m = W / 2;
    const xs = o.sp ? 222 : R, xr = W - xs, col = o.sp ? '#fff' : '#ffb27a'; arc(g, xr, 220, 188, 135 * RAD, (135 + 270 * cl(s.rpm / 8000)) * RAD, 22, 'rgba(255,255,255,.18)');
    needle(g, xs, 220, (135 + 270 * cl(s.v / 260)) * RAD, 128, 202, 6, 3, col); needle(g, xr, 220, (135 + 270 * cl(s.rpm / 8000)) * RAD, 128, 202, 6, 3, col); T(g, R0(s.v), xs, 206, 92, F.av, '#fff', 'center', 500); T(g, 'km/h', xs, 270, 26, F.av, '#c4cccf'); T(g, num(s) || s.gear, xr, 206, 92, F.av, '#fff', 'center', 500); T(g, num(s) ? 'D' : 'x1000', xr, 270, 26, F.av, '#c4cccf');
    arc(g, 222, 220, 178, (0.6 - 0.2 * cl(s.fuel)) * PI, 0.6 * PI, 10, s.fuel < 0.12 ? '#ff3a26' : '#eef2f3'); arc(g, R, 220, 178, (0.6 - 0.2 * cl((s.oil - 50) / 100)) * PI, 0.6 * PI, 10, '#eef2f3');
    T(g, s.hm, m - 130, 66, 24, F.av, '#dfe5e7'); T(g, '21 °C', m + 130, 66, 24, F.av, '#dfe5e7'); T(g, s.km.toFixed(1) + ' km', m - 130, 420, 23, F.av, '#dfe5e7'); T(g, R0(s.fuel * 690) + ' km', m + 130, 420, 23, F.av, '#dfe5e7'); T(g, 'AUTO', m, 360, 24, F.av, '#4fd08a');
  } };
K.lrD = { ...K.lr, W: 1440 };
// Bentley: слева спидометр, справа тахометр, янтарные стрелки
const BV = [0, 40, 80, 120, 160, 200, 240, 280, 320, 360];
function bentDial(g, x, y, r, t) {
  disc(g, x, y, r, '#050607'); for (let i = 0; i < 60; i++) line(g, [at(x, y, r * 0.46, i * 6 * RAD), at(x, y, r * 0.92, i * 6 * RAD)], 1, 'rgba(180,190,200,.07)'); ring(g, x, y, r - 3, 6, lin(g, 0, y - r, 0, y + r, '#ffffff', '#9aa2ab', '#e8ecf0')); ring(g, x, y, r * 0.44, 2, 'rgba(210,216,222,.55)'); if (t) arc(g, x, y, r - 11, 20 * RAD, 45 * RAD, 9, '#c21a20');
  dial(g, { x, y, r: r - 7, a0: 135 * RAD, sw: 270 * RAD, n: t ? 8 : 9, sub: t ? 5 : 4, lab: t ? i => i : i => BV[i], lr: 0.77, fs: r * (t ? 0.17 : 0.135), f: F.ben, w: 500, tl: 0.09, ts: 0.045, tw: 3.5, sw2: 1.6 }); T(g, t ? 'rpm x1000' : 'km/h', ...at(x, y, r * 0.62, 90 * RAD), r * 0.075, F.ben, '#cfd5db');
}
const bWings = (g, x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = '#e4e8ec'; for (const m of [-1, 1]) for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(m * 14, -10 + i * 4); g.quadraticCurveTo(m * 50, -18 + i * 5, m * (92 - i * 11), -14 + i * 6); g.lineTo(m * (88 - i * 11), -10 + i * 6); g.quadraticCurveTo(m * 50, -14 + i * 5, m * 14, -7 + i * 4); g.fill(); } g.beginPath(); g.ellipse(0, 0, 15, 18, 0, 0, 7); g.fill(); T(g, 'B', 0, 0, 24, F.ben, '#050607', 'center', 700); g.restore(); };
K.bent = { W: 1200, H: 397,
  face(g) { g.save(); box(g, 0, 0, 1200, 397, 120, '#020304'); g.clip(); g.fillStyle = lin(g, 0, 0, 0, 397, '#0a1420', '#020304'); g.fillRect(200, 0, 800, 397); bentDial(g, 200, 199, 188, 0); bentDial(g, 1000, 199, 188, 1); line(g, [[420, 52], [780, 52]], 1.5, 'rgba(210,216,222,.6)'); line(g, [[420, 342], [780, 342]], 1.5, 'rgba(210,216,222,.6)'); bWings(g, 600, 98, 0.95); g.restore(); },
  live(g, s) {
    const n = (x, k) => { needle(g, x, 199, (135 + 270 * k) * RAD, -26, 172, 4, 1.6, '#ff9d2e'); ring(g, x, 199, 13, 5, '#e8ecf0'); }; T(g, num(s) || gl(s), 200, 268, 46, F.ben); T(g, num(s) ? 'D' : '', 200, 146, 24, F.ben, '#cfd5db'); T(g, R0(s.fuel * 780) + ' km', 1000, 262, 22, F.ben); pump(g, 1000, 148, 1, '#e8ecf0');
    n(200, cl(s.v / 360)); n(1000, cl(s.rpm / 8000)); T(g, R0(s.v), 600, 206, 108, F.ben); T(g, 'km/h', 600, 276, 26, F.ben, '#cfd5db'); T(g, s.hm, 460, 368, 25, F.ben); T(g, '21.0 °C', 740, 368, 25, F.ben); T(g, s.km.toFixed(1) + ' km', 600, 312, 22, F.ben, '#cfd5db');
  } };
K.bentA = { W: 1240, H: 433,
  face(g) { box(g, 420, 4, 400, 340, 14, '#04070b'); for (const x of [230, 1010]) { disc(g, x, 219, 214, lin(g, 0, 0, 0, 433, '#6e747b', '#1a1d20', '#8d949b')); } bentDial(g, 230, 219, 202, 1); bentDial(g, 1010, 219, 202, 0); bWings(g, 620, 62, 0.85); line(g, [[470, 296], [770, 296]], 1.5, 'rgba(210,216,222,.5)'); },
  live(g, s) { T(g, R0(s.v), 620, 172, 100, F.ben); T(g, 'km/h', 620, 238, 25, F.ben, '#cfd5db'); T(g, num(s) ? 'D' + num(s) : s.gear, 230, 290, 40, F.ben); T(g, R0(s.fuel * 780), 1010, 282, 26, F.ben); pump(g, 1010, 152, 1, '#e8ecf0'); T(g, s.hm, 520, 318, 22, F.ben); T(g, '21.0 °C', 716, 318, 22, F.ben); },
  nd: [{ x: 230, y: 219, r: 178, w: 12, c: '#ff8a1e', cap: 15, cc: '#cfd5db', a: s => 135 + 270 * cl(s.rpm / 8000) }, { x: 1010, y: 219, r: 178, w: 12, c: '#ff8a1e', cap: 15, cc: '#cfd5db', a: s => 135 + 270 * cl(s.v / 360) }] };
// Rolls-Royce: белые циферблаты, вместо тахометра — запас мощности. Цифровых экранов нет
K.rr = { W: 1200, H: 460,
  face(g) {
    const D = (x, y, r, k) => { disc(g, x, y, r, lin(g, 0, y - r, 0, y + r, '#fff', '#8a9097', '#f4f6f8', '#5d6369')); disc(g, x, y, r * 0.95, '#0b0c0e'); disc(g, x, y, r * k, '#f3f2ee'); };
    D(599, 228, 215, 0.67); dial(g, { x: 599, y: 228, r: 146, a0: 142 * RAD, sw: 256 * RAD, n: 13, sub: 10, lab: null, tl: 0.09, ts: 0.05, tw: 5, sw2: 2.5, col: '#0b0c0e' }); for (let i = 0; i <= 13; i++) T(g, i * 20, ...at(599, 228, 174, (142 + 256 * i / 13) * RAD), 31, F.rr, '#f6f5f0', 'center', 600); T(g, 'km/h', 599, 142, 20, F.rr, '#1a1b1d');
    D(175, 252, 160, 0.62); dial(g, { x: 175, y: 252, r: 100, a0: 142 * RAD, sw: 218 * RAD, n: 5, sub: 10, lab: null, tl: 0.1, ts: 0.05, tw: 4, sw2: 2, col: '#0b0c0e' }); for (let i = 0; i <= 5; i++) T(g, i * 20, ...at(175, 252, 126, (142 + 218 * i / 5) * RAD), 27, F.rr, '#f6f5f0', 'center', 600); T(g, 'POWER', 196, 310, 16, F.rr, '#1a1b1d'); T(g, 'RESERVE %', 196, 328, 16, F.rr, '#1a1b1d');
    D(1026, 252, 160, 0.62); for (const [a, t] of [[142, 'E'], [212, 'F'], [328, 'H'], [398, 'C']]) T(g, t, ...at(1026, 252, 126, a * RAD), 29, F.rr, '#f6f5f0', 'center', 600); for (let i = 0; i <= 8; i++) for (const b of [142, 328]) line(g, [at(1026, 252, 99, (b + 70 * i / 8) * RAD), at(1026, 252, i % 4 ? 93 : 86, (b + 70 * i / 8) * RAD)], i % 4 ? 2 : 4, '#0b0c0e'); pump(g, ...at(1026, 252, 126, 177 * RAD), 1, '#f6f5f0'); thermo(g, ...at(1026, 252, 126, 363 * RAD), 1, '#f6f5f0');
  },
  nd: [{ x: 599, y: 228, r: 150, w: 11, c: '#0b0c0e', cap: 40, a: s => 142 + 256 * cl(s.v / 260) }, { x: 175, y: 252, r: 104, w: 9, c: '#0b0c0e', cap: 30, a: s => 142 + 218 * (1 - 0.92 * s.pw) }, { x: 1026, y: 252, r: 100, w: 9, c: '#0b0c0e', a: s => 142 + 70 * cl(s.fuel) }, { x: 1026, y: 252, r: 100, w: 9, c: '#0b0c0e', cap: 30, a: s => 398 - 70 * cl((s.oil - 40) / 110) }] };
// Porsche 911 GT3: стрелочный тахометр до 10 000 в центре
K.gt3 = { W: 760, H: 760,
  face(g) {
    disc(g, 380, 380, 378, lin(g, 0, 0, 0, 760, '#4a4d51', '#16181a', '#303236')); disc(g, 380, 380, 352, '#0a0b0c'); g.lineWidth = 62; g.strokeStyle = lin(g, 0, 60, 0, 700, '#2a2c2f', '#1a1c1e', '#36393d'); g.beginPath(); g.arc(380, 380, 270, 0, 7); g.stroke(); arc(g, 380, 380, 322, (142.5 + 255 * 0.9) * RAD, 397.5 * RAD, 40, 'rgba(214,20,30,.55)'); arc(g, 380, 380, 340, (142.5 + 255 * 0.9) * RAD, 397.5 * RAD, 8, '#ff2a30');
    dial(g, { x: 380, y: 380, r: 344, a0: 142.5 * RAD, sw: 255 * RAD, n: 10, sub: 10, lab: i => i, lr: 0.785, fs: 58, f: F.por, w: 500, tl: 0.13, ts: 0.055, tw: 9, sw2: 4, col: '#f6f7f8', tc: '#f6f7f8', sc: '#e8d21a', red: 11 }); disc(g, 380, 380, 222, '#060708'); ring(g, 380, 380, 223, 4, '#8b9096');
    it(g, 'GT3', 384, 268, 62, F.m, '#d8dbde', 'center', 500, -0.32); T(g, '1/min x 1000', 380, 690, 24, F.por, '#c4c8cc');
  },
  live(g, s) { T(g, R0(s.v), 392, 524, 100, F.por); T(g, 'km/h', 330, 580, 32, F.por, '#dfe2e5'); T(g, num(s) || gl(s), 510, 530, 56, F.por, num(s) ? '#fff' : '#ff3a34'); },
  nd: [{ x: 380, y: 380, r: 318, w: 18, c: '#f2dc1a', cap: 32, a: s => 142.5 + 255 * cl(s.rpm / 10000) }] };
const porS = (g, W, H) => { box(g, 0, 0, W, H, 20, '#05070b'); };
K.gt3L = { W: 620, H: 556,
  face(g) { ring(g, 310, 262, 246, 4, '#c9ced3'); dial(g, { x: 310, y: 262, r: 240, a0: 160 * RAD, sw: 235 * RAD, n: 7, sub: 5, lab: i => i * 50, lr: 0.77, fs: 40, f: F.por, tl: 0.1, ts: 0.05, tw: 6, sw2: 3, col: '#f4f6f8', sc: '#e8d21a' }); T(g, 'km/h', 310, 346, 28, F.por, '#dfe2e5'); },
  live(g, s) { needle(g, 310, 262, (160 + 235 * cl(s.v / 350)) * RAD, -30, 222, 6, 2.5, '#f2dc1a'); disc(g, 310, 262, 24, '#c4c8cc'); T(g, s.km.toFixed(1) + ' km', 310, 404, 34, F.por); T(g, R0(s.fuel * 430) + ' km', 330, 448, 34, F.por, '#dfe2e5'); pump(g, 246, 446, 1.3, '#dfe2e5'); } };
K.gt3R = { W: 620, H: 556,
  face(g) { ring(g, 310, 262, 246, 4, '#c9ced3'); T(g, 'Vehicle', 310, 72, 38, F.por); thermo(g, 150, 160, 1.7, '#f4f6f8'); thermo(g, 150, 230, 1.7, '#f4f6f8'); pump(g, 150, 300, 1.5, '#f4f6f8'); T(g, 'G', 150, 368, 38, F.por); for (const y of [160, 230, 300, 368]) { g.fillStyle = 'rgba(200,205,210,.25)'; g.fillRect(190, y - 7, 130, 14); } arc(g, 310, 262, 232, 125 * RAD, 160 * RAD, 7, '#e8d21a'); arc(g, 310, 262, 232, 20 * RAD, 55 * RAD, 7, '#e8d21a'); },
  live(g, s) { const G = Math.hypot(s.gx, s.gy) * 1.2; [[160, R0(s.oil - 5) + ' °C', cl((s.oil - 40) / 100)], [230, R0(s.oil) + ' °C', cl((s.oil - 40) / 100)], [300, R0(s.fuel * 90) + ' L', cl(s.fuel)], [368, G.toFixed(1), cl(G / 1.6)]].forEach(([y, t, k]) => { g.fillStyle = '#f4f6f8'; g.fillRect(190, y - 7, 130 * k, 14); T(g, t, 478, y, 38, F.por, '#fff', 'right'); }); T(g, s.sport ? 'SPORT' : 'NORMAL', 310, 448, 34, F.por, '#fff', 'center', 600); } };
// Porsche Cayenne Turbo GT
K.cay = { W: 760, H: 760,
  face(g) {
    disc(g, 380, 380, 378, lin(g, 0, 0, 0, 760, '#565a5e', '#17191b', '#3a3d41')); disc(g, 380, 380, 354, '#0a0b0c'); g.lineWidth = 92; g.strokeStyle = lin(g, 0, 60, 0, 700, '#a8a79c', '#8f8e84'); g.beginPath(); g.arc(380, 380, 268, 0, 7); g.stroke();
    dial(g, { x: 380, y: 380, r: 350, a0: 152 * RAD, sw: 236 * RAD, n: 8, sub: 5, lab: i => i, lr: 0.765, fs: 64, f: F.por, w: 600, tl: 0.11, ts: 0.075, tw: 8, sw2: 5, col: '#fbfbfb', red: 99 }); for (let i = 0; i <= 5; i++) line(g, [at(380, 380, 350, (152 + 236 * (7 + i / 5) / 8) * RAD), at(380, 380, i % 5 ? 324 : 312, (152 + 236 * (7 + i / 5) / 8) * RAD)], 7, '#ff2a30');
    disc(g, 380, 380, 222, '#0b0c0d'); it(g, 'turbo GT', 380, 256, 46, F.por, '#e8eaec', 'center', 600, -0.3); g.fillStyle = '#04050a'; g.beginPath(); g.moveTo(182, 514); g.quadraticCurveTo(380, 466, 578, 514); g.quadraticCurveTo(530, 650, 380, 656); g.quadraticCurveTo(230, 650, 182, 514); g.fill(); g.strokeStyle = '#6d7074'; g.lineWidth = 3; g.stroke();
  },
  live(g, s) { T(g, R0(s.v), 400, 556, 98, F.por, '#fff', 'right', 600); T(g, 'km/h', 410, 530, 28, F.por, '#dfe2e5', 'left'); T(g, num(s) || gl(s), 512, 560, 60, F.por, num(s) ? '#fff' : '#ff3a34'); T(g, s.sport ? 'SPORT PLUS' : 'NORMAL', 380, 624, 28, F.por, '#f4f6f8', 'center', 600); },
  nd: [{ x: 380, y: 380, r: 336, w: 18, c: '#f0b414', cap: 32, a: s => 152 + 236 * cl(s.rpm / 8000) }] };
K.cayL = { W: 560, H: 550, face(g) { ring(g, 280, 275, 258, 5, '#c9ced3'); dial(g, { x: 280, y: 275, r: 252, a0: 150 * RAD, sw: 240 * RAD, n: 6, sub: 5, lab: i => [0, 50, 100, 150, 200, 250, 300][i], lr: 0.76, fs: 42, f: F.por, w: 600, tl: 0.09, ts: 0.05, tw: 6, sw2: 3 }); T(g, 'km/h', 280, 170, 26, F.por, '#dfe2e5'); }, live(g, s) { needle(g, 280, 275, (150 + 240 * cl(s.v / 300)) * RAD, 40, 236, 6, 3, '#f0b414'); disc(g, 280, 275, 22, '#c4c8cc'); T(g, s.km.toFixed(1) + ' km', 280, 392, 36, F.por); T(g, R0(s.fuel * 620) + ' km', 306, 440, 34, F.por, '#dfe2e5'); pump(g, 214, 438, 1.4, '#dfe2e5'); } };
K.cayR = { W: 560, H: 550, face(g) { ring(g, 280, 275, 258, 5, '#c9ced3'); dial(g, { x: 280, y: 275, r: 252, a0: 135 * RAD, sw: 90 * RAD, n: 2, sub: 4, lab: i => ['0', '1/2', '1'][i], lr: 0.76, fs: 34, f: F.por, tl: 0.09, ts: 0.05, tw: 6, sw2: 3 }); dial(g, { x: 280, y: 275, r: 252, a0: 45 * RAD, sw: -90 * RAD, n: 2, sub: 4, lab: i => [50, 100, 150][i], lr: 0.74, fs: 34, f: F.por, tl: 0.09, ts: 0.05, tw: 6, sw2: 3 }); pump(g, 150, 275, 1.4, '#dfe2e5'); thermo(g, 420, 275, 1.4, '#dfe2e5'); }, live(g, s) { needle(g, 280, 275, (135 + 90 * cl(s.fuel)) * RAD, 196, 250, 8, 5, '#f0b414'); needle(g, 280, 275, (45 - 90 * cl((s.oil - 50) / 100)) * RAD, 196, 250, 8, 5, '#f0b414'); T(g, s.hm, 280, 160, 46, F.por); T(g, R0(s.oil) + ' °C', 280, 258, 46, F.por); T(g, (s.bo * 1.6).toFixed(1) + ' bar', 280, 330, 46, F.por); T(g, '21 °C', 280, 420, 38, F.por, '#dfe2e5'); } };
// Ferrari: огромный тахометр по центру изогнутого экрана
K.fer = { W: 1200, H: 530,
  face(g, o) {
    const x = 600, y = 272, r = 250; for (const m of [0, 1]) { const M = p => m ? mir(p, 600) : p; poly(g, M([[30, 170], [270, 110], [330, 140], [330, 440], [60, 470], [20, 380]]), lin(g, 0, 110, 0, 470, 'rgba(26,30,40,.75)', 'rgba(8,10,14,.6)')); line(g, M([[30, 168], [270, 108], [334, 138]]), 3, '#e0141e'); }
    disc(g, x, y, r + 6, '#050506'); disc(g, x, y, r, o.dk ? rad(g, x, y, 100, r, '#33363b', '#15171a') : rad(g, x, y, 90, r, '#7e7b74', '#c9c5bb', '#a5a198')); ring(g, x, y, r + 2, 5, '#e8eaec'); disc(g, x, y, 142, '#0a0c10'); ring(g, x, y, 143, 3, '#5a5e64'); const n = 10, a0 = 80 * RAD, sw = 245 * RAD;
    arc(g, x, y, r - 7, a0 + sw * o.red / n, a0 + sw, 14, '#d8121c'); dial(g, { x, y, r: r - 2, a0, sw, n, sub: 5, lab: i => i, lr: 0.775, fs: 40, f: F.m, tl: 0.09, ts: 0.05, tw: 4, sw2: 2, col: o.dk ? '#f6f7f8' : '#16181b', red: Math.ceil(o.red), rc: o.dk ? '#ff3a34' : '#d8121c' });
    T(g, 'PERFORMANCE', 178, 196, 19, F.m, '#ff9d2e'); T(g, 'km', 288, 268, 19, F.m, '#a9afb6', 'right'); T(g, 'OIL °C', 906, 196, 19, F.m, '#a9afb6', 'left'); T(g, 'WATER °C', 906, 286, 19, F.m, '#a9afb6', 'left'); pump(g, 72, 356, 1.5, '#e8eaec'); thermo(g, 1140, 206, 1.4, '#e8eaec'); thermo(g, 1140, 296, 1.4, '#e8eaec');
  },
  live(g, s) {
    const x = 600, y = 272, a = (80 + 245 * cl(s.rpm / 10000)) * RAD; box(g, 596, 176, 236, 92, 10, 'rgba(14,17,23,.96)'); box(g, 596, 274, 176, 142, 10, 'rgba(14,17,23,.96)'); needle(g, x, y, a, 0, 232, 7, 2.5, '#ff1e28'); disc(g, x, y, 20, '#0a0c10'); ring(g, x, y, 19, 4, '#ff1e28');
    T(g, R0(s.v), 762, 220, 56, F.m, '#fff', 'right'); T(g, 'km/h', 770, 232, 18, F.m, '#dfe3e7', 'left'); T(g, num(s) || s.gear, 690, 330, 84, F.m); T(g, num(s) ? 'AUTO' : '', 690, 392, 20, F.m, '#dfe3e7');
    T(g, s.km.toFixed(1), 238, 266, 34, F.m, '#fff', 'right'); T(g, R0(s.fuel * 480) + ' km', 108, 356, 30, F.m, '#ff9d2e', 'left'); g.fillStyle = 'rgba(255,157,46,.2)'; g.fillRect(60, 402, 230, 12); g.fillStyle = '#ff9d2e'; g.fillRect(60, 402, 230 * cl(s.fuel), 12); T(g, R0(s.oil), 906, 236, 36, F.m, '#fff', 'left'); T(g, R0(s.oil - 7), 906, 326, 36, F.m, '#fff', 'left'); T(g, 'RACE', 1000, 396, 26, F.m, '#ffd21c'); T(g, s.hm, 906, 452, 24, F.m, '#dfe3e7', 'left'); T(g, '21 °C', 296, 452, 24, F.m, '#dfe3e7', 'right');
  } };
// Ferrari 812: жёлтый стрелочный тахометр, окошко передачи
K.f812 = { W: 760, H: 760,
  face(g) {
    disc(g, 380, 380, 378, lin(g, 0, 0, 0, 760, '#3a3d42', '#0d0e10', '#2a2d31')); disc(g, 380, 380, 346, '#0a0a0b'); disc(g, 380, 380, 338, rad(g, 380, 380, 60, 338, '#ffb01e', '#f39a0c', '#d97f06')); arc(g, 380, 380, 214, 90 * RAD, 360 * RAD, 14, 'rgba(120,64,0,.55)');
    arc(g, 380, 380, 326, (90 + 27 * 8.9) * RAD, 360 * RAD, 20, '#d8121c'); dial(g, { x: 380, y: 380, r: 336, a0: PI / 2, sw: 1.5 * PI, n: 10, sub: 5, lab: i => i, lr: 0.79, fs: 62, f: F.m, tl: 0.09, ts: 0.05, tw: 8, sw2: 4, col: '#fffdf6', tc: '#1a1208', red: 8, rc: '#d8121c' });
    T(g, 'RPM', 520, 372, 26, F.m, '#fffdf6'); T(g, 'x 1000', 520, 402, 20, F.m, '#fffdf6'); poly(g, [[446, 440], [668, 440], [640, 530], [560, 640], [446, 596]], '#050607'); line(g, [[446, 440], [668, 440], [640, 530], [560, 640], [446, 596], [446, 440]], 6, '#6b4a10');
  },
  live(g, s) { T(g, num(s) || s.gear, 536, 526, 104, F.m); },
  nd: [{ x: 380, y: 380, r: 316, w: 24, c: '#111214', cap: 36, tail: 60, a: s => 90 + 270 * cl(s.rpm / 10000) }] };
K.ferL = { W: 600, H: 402, face(g) { porS(g, 600, 402); line(g, [[20, 40], [580, 40]], 3, '#e0141e'); T(g, 'VEHICLE', 30, 70, 24, F.m, '#ff9d2e', 'left'); T(g, 'OIL', 30, 142, 26, F.m, '#a9afb6', 'left'); T(g, 'WATER', 30, 212, 26, F.m, '#a9afb6', 'left'); T(g, 'G', 30, 282, 26, F.m, '#a9afb6', 'left'); }, live(g, s) { T(g, R0(s.oil) + ' °C', 570, 142, 40, F.m, '#fff', 'right'); T(g, R0(s.oil - 7) + ' °C', 570, 212, 40, F.m, '#fff', 'right'); T(g, (Math.hypot(s.gx, s.gy) * 1.2).toFixed(1), 570, 282, 40, F.m, '#fff', 'right'); T(g, s.hm, 30, 356, 28, F.m, '#dfe3e7', 'left'); T(g, '21 °C', 570, 356, 28, F.m, '#dfe3e7', 'right'); } };
K.ferR = { W: 600, H: 402, face(g) { porS(g, 600, 402); line(g, [[20, 40], [580, 40]], 3, '#e0141e'); T(g, 'km/h', 570, 236, 28, F.m, '#a9afb6', 'right'); pump(g, 46, 316, 1.7, '#ff9d2e'); }, live(g, s) { T(g, R0(s.v), 570, 146, 124, F.m, '#fff', 'right'); T(g, R0(s.fuel * 540) + ' km', 90, 316, 32, F.m, '#ff9d2e', 'left'); g.fillStyle = 'rgba(255,157,46,.2)'; g.fillRect(30, 356, 540, 14); g.fillStyle = s.fuel < 0.12 ? '#ff2a22' : '#ff9d2e'; g.fillRect(30, 356, 540 * cl(s.fuel), 14); } };
// Lamborghini: рубленые цифры
K.urus = { W: 1240, H: 380,
  face(g) {
    const x = 620, y = 214, r = 204; for (const m of [0, 1]) { const M = p => m ? mir(p, 620) : p; line(g, M([[20, 62], [350, 62], [424, 104]]), 3, 'rgba(120,200,220,.7)'); line(g, M([[20, 322], [330, 322], [420, 280]]), 3, 'rgba(120,200,220,.7)'); }
    disc(g, x, y, r + 4, '#04070a'); disc(g, x, y, r, rad(g, x, y, 80, r, '#0a1118', '#05080c')); arc(g, x, y, r, PI / 2, 2 * PI, 5, '#cfd8dd'); arc(g, x, y, r - 12, (90 + 270 * 6.5 / 8) * RAD, 2 * PI, 20, 'rgba(255,40,24,.6)'); dial(g, { x, y, r: r - 3, a0: PI / 2, sw: 1.5 * PI, n: 8, sub: 5, lab: i => i, lr: 0.77, fs: 40, f: F.lam, w: 700, tl: 0.11, ts: 0.055, tw: 5, sw2: 2.5, red: 7, rc: '#ff3a24' }); ring(g, x, y, 122, 2, 'rgba(150,170,180,.45)');
    thermo(g, 66, 120, 1.5, '#dfe6ea'); thermo(g, 66, 186, 1.5, '#dfe6ea'); pump(g, 66, 252, 1.4, '#dfe6ea'); for (const [t, y] of [['BOOST', 120], ['G', 186], ['TRIP', 252]]) T(g, t, 900, y, 26, F.lam, '#9fb2bb', 'left', 700);
  },
  live(g, s) {
    const x = 620, y = 214, a = (90 + 270 * cl(s.rpm / 8000)) * RAD; arc(g, x, y, 190, PI / 2, a, 22, s.rpm > 6500 ? 'rgba(255,50,30,.8)' : 'rgba(110,210,235,.45)'); needle(g, x, y, a, 124, 202, 6, 4, '#ff3a24'); g.save(); g.translate(x - 2, 178); g.transform(1, 0, -0.2, 1, 0, 0); g.font = `700 108px ${F.lam}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = '#35b9ee'; g.strokeText(num(s) || s.gear, 0, 4); g.restore();
    T(g, R0(s.v), x, 262, 70, F.lam, '#fff', 'center', 700); T(g, 'km/h', x, 306, 20, F.lam, '#cfd8dd', 'center', 700); T(g, R0(s.oil) + ' °C', 104, 120, 36, F.lam, '#fff', 'left', 700); T(g, R0(s.oil - 5) + ' °C', 104, 186, 36, F.lam, '#fff', 'left', 700); T(g, R0(s.fuel * 610) + ' km', 104, 252, 36, F.lam, '#fff', 'left', 700); T(g, (s.bo * 1.9).toFixed(1), 1190, 120, 36, F.lam, '#fff', 'right', 700); T(g, (Math.hypot(s.gx, s.gy) * 1.2).toFixed(1), 1190, 186, 36, F.lam, '#fff', 'right', 700); T(g, s.km.toFixed(1) + ' km', 1190, 252, 36, F.lam, '#fff', 'right', 700); T(g, '+21 °C', 300, 32, 27, F.lam, '#dfe6ea', 'center', 700); T(g, s.hm, 940, 32, 27, F.lam, '#dfe6ea', 'center', 700);
  } };
const HA = [204, 132], hx = (r, k) => at(600, 500, r, (HA[0] + HA[1] * k) * RAD);
K.hura = { W: 1200, H: 430,
  face(g) {
    arc(g, 600, 500, 476, HA[0] * RAD, 336 * RAD, 3, '#c9d2d8'); for (let i = 0; i <= 90; i++) { const k = i / 90; line(g, [hx(474, k), hx(i % 10 ? 462 : 448, k)], i % 10 ? 2 : 5, k > 0.93 ? '#ff3a24' : '#dfe6ea'); }
    for (let i = 0; i < 9; i++) { const a = (HA[0] + HA[1] * (i + 0.12) / 9) * RAD, b = (HA[0] + HA[1] * (i + 0.88) / 9) * RAD, e = (HA[0] + HA[1] * (i + 1) / 9) * RAD; line(g, [at(600, 500, 364, a), at(600, 500, 352, (a + b) / 2), at(600, 500, 364, b), at(600, 500, 376, e)], 2.5, i > 7 ? '#ff5a3a' : '#9fb0b8'); }
    for (let i = 0; i <= 9; i++) { const p = hx(414, i / 9); g.font = `700 50px ${F.lam}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 2.5; g.strokeStyle = i > 8 ? '#ff5a3a' : '#e8edf0'; g.strokeText(i, p[0], p[1] + 2); }
    line(g, [[60, 356], [450, 356], [500, 418], [700, 418], [750, 356], [1140, 356]], 3, '#e8edf0'); T(g, 'RPM x1000', 600, 392, 18, F.lam, '#c9d2d8', 'center', 700);
  },
  live(g, s) {
    const k = cl(s.rpm / 9000), a = (HA[0] + HA[1] * k) * RAD; g.globalAlpha = 0.55; arc(g, 600, 500, 418, HA[0] * RAD, a, 84, k > 0.92 ? '#ff3a24' : lin(g, 160, 0, 1040, 0, 'rgba(255,150,30,.25)', 'rgba(255,110,20,.9)')); g.globalAlpha = 1; line(g, [at(600, 500, 372, a), at(600, 500, 478, a)], 7, '#ff3a24');
    g.save(); g.translate(600, 240); g.transform(1, 0, -0.2, 1, 0, 0); g.font = `700 176px ${F.lam}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = '#ff9a1e'; g.strokeText(num(s) || s.gear, 0, 8); g.restore(); it(g, s.sport ? 'SPORT' : 'STRADA', 416, 280, 27, F.lam, '#ff9a1e', 'center', 700);
    it(g, R0(s.v), 925, 392, 66, F.lam, '#fff', 'right', 700); it(g, 'km/h', 941, 400, 26, F.lam, '#dfe6ea', 'left', 700); it(g, s.hm, 206, 390, 32, F.lam, '#fff', 'left', 700); it(g, R0(s.fuel * 510) + ' km', 322, 390, 32, F.lam, '#fff', 'left', 700);
  } };
// Aston Martin
K.van = { W: 760, H: 760,
  face(g) {
    disc(g, 380, 380, 376, '#050506'); ring(g, 380, 380, 370, 9, '#c8101c'); ring(g, 380, 380, 356, 3, '#5a0a10'); dial(g, { x: 380, y: 380, r: 352, a0: PI / 2, sw: 240 * RAD, n: 8, sub: 5, lab: i => i, lr: 0.79, fs: 52, f: F.hv, w: 500, tl: 0.11, ts: 0.055, tw: 8, sw2: 4, red: 7, rc: '#ff3038' }); arc(g, 380, 380, 300, 300 * RAD, 330 * RAD, 104, 'rgba(210,16,28,.6)');
    for (const i of [7, 8]) T(g, i, ...at(380, 380, 278, (90 + 30 * i) * RAD), 52, F.hv, '#fff'); ring(g, 380, 380, 214, 5, '#e6282f'); disc(g, 380, 380, 206, rad(g, 380, 360, 10, 206, '#17191d', '#08090b')); ring(g, 380, 380, 160, 4, '#b9bfc5'); T(g, 'RPM x1000', 512, 634, 23, F.hv, '#c9ced3');
  },
  live(g, s) { const a = (90 + 240 * cl(s.rpm / 8000)) * RAD; arc(g, 380, 380, 232, PI / 2, a, 26, 'rgba(255,255,255,.88)'); needle(g, 380, 380, a, 216, 350, 7, 5, '#ff3038'); T(g, R0(s.v), 380, 352, 118, F.hv); T(g, 'KM/H', 380, 424, 28, F.hv, '#c9ced3'); if (num(s)) T(g, 'D' + num(s), 380, 480, 52, F.hv); else prnd(g, s, 312, 480, 32, F.hv, 0, '#fff', '#8a9096', 45); } };
const vb = (g, y, k, c0) => { poly(g, [[60, y + 8], [68, y - 8], [340, y - 8], [332, y + 8]], 'rgba(200,205,212,.2)'); poly(g, [[60, y + 8], [68, y - 8], [68 + 272 * k, y - 8], [60 + 272 * k, y + 8]], c0); };
K.vanL = { W: 400, H: 440, face(g) { box(g, 0, 0, 400, 440, 8, '#050608'); pump(g, 30, 110, 1.3, '#dfe3e7'); thermo(g, 30, 200, 1.2, '#dfe3e7'); thermo(g, 30, 290, 1.2, '#ff8a4a'); for (const [y, L] of [[110, ['0', '1/2', '1']], [200, ['50', '100', '150']], [290, ['50', '100', '150']]]) L.forEach((t, i) => T(g, t, 64 + i * 132, y + 30, 20, F.hv, '#c9ced3')); }, live(g, s) { vb(g, 110, cl(s.fuel), s.fuel < 0.12 ? '#ff3038' : '#f4f6f8'); vb(g, 200, cl((s.oil - 56) / 100), '#f4f6f8'); vb(g, 290, cl((s.oil - 50) / 100), '#f4f6f8'); T(g, '21.0 °C', 100, 390, 32, F.hv, '#f4f6f8'); } };
K.vanR = { W: 400, H: 440, face(g) { box(g, 0, 0, 400, 440, 8, '#050608'); T(g, 'Range', 210, 70, 28, F.hv, '#9aa1a8'); T(g, 'Trip', 210, 180, 28, F.hv, '#9aa1a8'); T(g, 'Boost', 210, 290, 28, F.hv, '#9aa1a8'); }, live(g, s) { T(g, R0(s.fuel * 640) + ' km', 210, 112, 42, F.hv); T(g, s.km.toFixed(1) + ' km', 210, 222, 42, F.hv); poly(g, [[70, 340], [78, 324], [350, 324], [342, 340]], 'rgba(200,205,212,.2)'); poly(g, [[70, 340], [78, 324], [78 + 272 * s.bo, 324], [70 + 272 * s.bo, 340]], '#ff3038'); T(g, s.hm, 270, 390, 32, F.hv, '#f4f6f8'); } };
const DV = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
K.dbx = { W: 1200, H: 431,
  face(g) {
    box(g, 0, 0, 1200, 431, 70, '#000'); const L = [226, 222], R = [974, 222], r = 194;
    for (const [q, m] of [[L, 0], [R, 1]]) { for (const a of m ? [[-140, -70], [-10, 70], [100, 160]] : [[110, 190], [200, 250], [290, 320], [40, 80]]) arc(g, ...q, r + 8, a[0] * RAD, a[1] * RAD, 5, '#e01824'); }
    disc(g, ...L, r, '#050507'); dial(g, { x: L[0], y: L[1], r: r - 4, a0: 60 * RAD, sw: 241 * RAD, n: 11, sub: 5, lab: i => DV[i], lr: 0.8, fs: 27, f: F.hv, tl: 0.08, ts: 0.05, tw: 4, sw2: 2.5 }); ring(g, ...L, 126, 2.5, '#c9ced3');
    disc(g, ...R, r, '#0c0204'); for (let i = 0; i < 100; i++) { const a = (120 - 240 * i / 100) * RAD; line(g, [at(...R, r - 2, a), at(...R, 128, a)], 3.4, i % 2 ? '#5c0a12' : '#8a0f1a'); } for (let i = 0; i <= 8; i++) T(g, i, ...at(...R, 160, (120 - 30 * i) * RAD), 34, F.hv); disc(g, ...R, 126, '#060304'); ring(g, ...R, 126, 3, '#e6e9ec'); T(g, 'rpm', 846, 330, 17, F.hv, '#dfe2e5'); T(g, 'x1000', 846, 348, 17, F.hv, '#dfe2e5');
    for (const q of [L, R]) arc(g, ...q, 100, 200 * RAD, 340 * RAD, 24, 'rgba(210,16,28,.35)'); g.fillStyle = lin(g, 420, 0, 780, 0, 'rgba(240,170,90,.0)', 'rgba(255,190,110,.75)', 'rgba(240,170,90,0)'); g.fillRect(430, 56, 340, 5); g.fillRect(430, 376, 340, 5); box(g, 444, 70, 312, 296, 6, '#07090c'); pump(g, 450, 100, 0.01, '#fff'); T(g, 'DBX', 974, 142, 32, F.hv, '#e6e9ec', 'center', 700);
  },
  live(g, s) {
    const L = [226, 222], R = [974, 222], a = (120 - 240 * cl(s.rpm / 8000)) * RAD; g.globalAlpha = 0.85; arc(g, ...R, 160, 120 * RAD, a, 62, 'rgba(255,40,50,.62)'); g.globalAlpha = 1; for (let i = 0; i <= 8; i++) T(g, i, ...at(...R, 160, (120 - 30 * i) * RAD), 34, F.hv); needle(g, ...R, a, 128, 194, 5, 5, '#fff'); needle(g, ...L, (60 + 241 * cl(s.v / 330)) * RAD, 128, 190, 5, 4, '#fff');
    T(g, R0(s.v), 226, 216, 100, F.hv); T(g, 'km/h', 226, 284, 27, F.hv, '#c9ced3'); T(g, num(s) || s.gear, 974, 226, 100, F.hv); T(g, num(s) ? 'D' : '', 974, 292, 30, F.hv, '#c9ced3');
    T(g, 'Range', 600, 112, 24, F.hv, '#9aa1a8'); T(g, R0(s.fuel * 640) + ' km', 600, 150, 38, F.hv); T(g, 'Trip', 600, 206, 24, F.hv, '#9aa1a8'); T(g, s.km.toFixed(1) + ' km', 600, 244, 38, F.hv); T(g, 'Oil', 600, 298, 24, F.hv, '#9aa1a8'); T(g, R0(s.oil) + ' °C', 600, 336, 38, F.hv); T(g, '21.0 °C', 480, 32, 26, F.hv, '#c9ced3'); T(g, s.hm, 720, 32, 26, F.hv, '#c9ced3');
  } };
// BMW M6 F13: четыре стрелочных прибора
K.m6 = { W: 1240, H: 460,
  face(g) {
    g.save(); g.beginPath(); g.moveTo(20, 230); g.quadraticCurveTo(90, 20, 380, 6); g.lineTo(860, 6); g.quadraticCurveTo(1150, 20, 1220, 230); g.lineTo(1230, 460); g.lineTo(10, 460); g.closePath(); g.clip(); g.fillStyle = '#060708'; g.fillRect(0, 0, 1240, 460);
    const D = (x, y, r) => { disc(g, x, y, r, '#040506'); g.lineCap = 'butt'; arc(g, x, y, r - 5, 143 * RAD, 397 * RAD, 10, lin(g, 0, y - r, 0, y + r, '#fafbfc', '#a5abb1', '#50565c')); };
    for (const [x, t] of [[374, 0], [862, 1]]) { D(x, 209, 199); dial(g, { x, y: 209, r: 186, a0: 155 * RAD, sw: 233 * RAD, n: t ? 8 : 11, sub: t ? 5 : 3, lab: t ? i => i : i => i * 30, lr: 0.79, fs: t ? 38 : 27, f: F.hv, tl: 0.1, ts: 0.06, tw: 5, sw2: 2.5, red: t ? 7.2 : 99, rc: '#ff3a24' }); T(g, t ? '1/min x1000' : 'km/h', x, 140, 19, F.hv, '#cfd4d9'); line(g, [[x - 146, 322], [x + 146, 322]], 2.5, '#aab0b6'); }
    mStripes(g, 828, 254, 26, 10); T(g, 'M', 892, 267, 34, F.hv, '#e8ebee', 'center', 800);
    for (const [x, t] of [[99, 0], [1141, 1]]) { D(x, 309, 84); dial(g, { x, y: 309, r: 76, a0: 180 * RAD, sw: 180 * RAD, n: 2, sub: 4, lab: i => t ? [50, 100, 150][i] : ['0', '1/2', '1'][i], lr: 0.62, fs: 20, f: F.hv, tl: 0.16, ts: 0.1, tw: 4, sw2: 2 }); (t ? thermo : pump)(g, x, 356, 1, '#dfe3e7'); } g.restore();
  },
  live(g, s) { T(g, s.hm, 176, 430, 29, F.hv, '#f0f2f4', 'left'); T(g, '+21.5 °C', 1064, 430, 29, F.hv, '#f0f2f4', 'right'); box(g, 832, 338, 60, 46, 5, '#aab0b6', 2.5); T(g, num(s) ? 'D' + num(s) : s.gear, 862, 361, 32, F.hv); T(g, R0(s.v) + ' km/h', 374, 361, 34, F.hv); T(g, s.km.toFixed(1) + ' km', 618, 430, 27, F.hv, '#dfe3e7'); },
  nd: [{ x: 374, y: 209, r: 168, w: 15, c: '#ff3a1e', cap: 30, tail: 12, cc: '#1d2024', a: s => 155 + 233 * cl(s.v / 330) }, { x: 862, y: 209, r: 168, w: 15, c: '#ff3a1e', cap: 30, tail: 12, cc: '#1d2024', a: s => 155 + 233 * cl(s.rpm / 8000) }, { x: 99, y: 309, r: 62, w: 8, c: '#ff3a1e', cap: 13, tail: 5, cc: '#1d2024', a: s => 180 + 180 * cl(s.fuel) }, { x: 1141, y: 309, r: 62, w: 8, c: '#ff3a1e', cap: 13, tail: 5, cc: '#1d2024', a: s => 180 + 180 * cl((s.oil - 50) / 100) }] };

// красная зона каждой машины: обороты игры (отсечка 7200) пересчитываются в её собственные
const RED = { porsche: 9000, sf90: 8000, puro: 8250, f812: 9200, sterrato: 8500, urus: 6800, m5: 7200, m5cs: 7200, bmw: 7200, m4csl: 7200, m6: 7200, x7: 6500, escalade: 6000, b850: 6300, brabus: 6500, g63: 6800, maybach: 6500, e63: 7000, batur: 6200, bentayga: 6200, cayenne: 6800, vantage: 7000, dbx: 7000, rover: 6500, defender: 6500 };
const OPT = { puro: { dk: 1, red: 8.25 }, sf90: { red: 8 }, defender: { sp: 1 } };
let fonts = 0; const loadFonts = () => loadGaugeFonts().then(() => { fonts = 1; });
const mkCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function mkTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// стрелка — отдельная тонкая деталь: крутится каждый кадр, картинка циферблата при этом не перерисовывается
function mkNeedle(n, mat) {
  const w = n.r + (n.tail || (n.cap ? n.cap * 1.5 : 4)), h = n.w, s = new THREE.Shape(), b = -(w - n.r); s.moveTo(b, -h / 2); s.lineTo(n.r, -h / 6); s.lineTo(n.r, h / 6); s.lineTo(b, h / 2); s.closePath(); return new THREE.Mesh(new THREE.ShapeGeometry(s), mat(n.c));
}
export function rigGauges(car, id) {
  const P = GAUGE_POS[id]; if (!P || car.userData.gz) return; loadFonts();
  const root = new THREE.Group(), mats = [], scr = [], nd = [], ord = []; root.name = 'приборка';
  const mat = (c, map) => { const m = new THREE.MeshBasicMaterial({ color: c, map: map || null, transparent: true, depthWrite: true, side: THREE.DoubleSide, fog: false }); m.userData.c = new THREE.Color(c); mats.push(m); return m; };
  for (const p of P) {
    const D = K[p.k], c = mkCv(D.W, D.H), g = c.getContext('2d'), t = mkTex(c), U = new THREE.Vector3(...p.u), V = new THREE.Vector3(...p.v), hu = U.length(), hv = V.length(), X = U.clone().divideScalar(hu), Y = V.clone().divideScalar(hv), Z = new THREE.Vector3().crossVectors(X, Y), G = new THREE.Group();
    G.matrixAutoUpdate = false; const toEye = Z.z < 0 ? 1 : -1;
    G.matrix.makeBasis(X, Y, Z).setPosition(...p.c); G.matrixWorldNeedsUpdate = true;
    const geo = new THREE.PlaneGeometry(2 * hu, 2 * hv, p.q ? 32 : 1, 1); if (p.q) { const a = geo.attributes.position; for (let i = 0; i < a.count; i++) { const s = a.getX(i) / hu; const j = Math.max(0, Math.min(15, Math.floor((s + 1) * 8))), f = (s + 1) * 8 - j; a.setZ(i, toEye * (p.q[j] + (p.q[j + 1] - p.q[j]) * f)); } }
    const m = new THREE.Mesh(geo, mat('#ffffff', t)); m.name = 'приборка'; ord.push([m, 50]); G.add(m); root.add(G);
    // холст → метры: единица рисунка = 2hu/W
    const k = 2 * hu / D.W, ky = 2 * hv / D.H; (D.nd || []).forEach((n, i) => { const N = new THREE.Group(); N.position.set((n.x - D.W / 2) * k, (D.H / 2 - n.y) * ky, toEye * (0.0012 + i * 0.0002)); N.scale.set(k, ky, 1); const q = mkNeedle(n, mat); ord.push([q, 51 + i]); N.add(q); G.add(N); if (n.cap) { const cp = new THREE.Mesh(new THREE.CircleGeometry(n.cap, 28), mat(n.cc || '#c4c8cc')); cp.position.copy(N.position); cp.position.z += toEye * 0.0012; cp.scale.copy(N.scale); ord.push([cp, 60]); G.add(cp); } nd.push({ q, a: n.a, now: null }); });
    scr.push({ D, g, t, face: null, key: '' });
  }
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; o.raycast = () => {}; } });
  (car.userData.body || car).add(root);
  car.userData.gz = { root, scr, nd, mats, ord, on: null, id, T: 0, km: 0, oil: 84, bo: 0, pw: 0, ft: -1, lum: -1, free() { root.removeFromParent(); root.traverse(o => o.geometry?.dispose()); for (const m of mats) m.dispose(); for (const s of scr) { s.t.dispose(); s.g.canvas.width = s.g.canvas.height = 1; if (s.face) s.face.width = s.face.height = 1; } car.userData.gz = null; } };
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function tickGauges(car, dt, o) {
  const z = car.userData.gz; if (!z) return; const thr = o.thr || 0, v = Math.abs(o.v);
  z.km += v / 3600 * dt; z.bo += ((o.rpm > 1600 ? thr * cl((o.rpm - 1400) / 2200) : 0) - z.bo) * Math.min(1, dt * 4); z.pw += (thr * cl(0.25 + v / 140) - z.pw) * Math.min(1, dt * 5); z.oil += ((86 + 22 * cl(v / 220)) - z.oil) * Math.min(1, dt * 0.05);
  const red = RED[z.id] || 7000, rpm = o.rpm <= 0 ? 0 : 750 + Math.max(0, o.rpm - 800) * (red - 750) / 6400, s = { v, rpm, gear: o.gear, fuel: cl(o.fuel), km: z.km, bo: cl(z.bo), pw: cl(z.pw), oil: z.oil, gx: o.gx || 0, gy: o.gy || 0, sport: o.rpm > 5200 || z.sp > 0 };
  z.sp = o.rpm > 5200 ? 4 : Math.max(0, (z.sp || 0) - dt); 
  const lum = o.night > 0.5 ? 0.62 : 0.95; if (Math.abs(lum - z.lum) > 0.01) { z.lum = lum; for (const m of z.mats) m.color.copy(m.userData.c).multiplyScalar(lum); }
  // в салоне приборка рисуется после её стекла (иначе стекло её затемняет), снаружи — как обычная деталь за окнами
  if (z.on !== !!o.look) { z.on = !!o.look; for (const [m, n] of z.ord) m.renderOrder = z.on ? n : n - 90; }
  // стрелки — каждый кадр, с лёгкой инерцией
  if (o.look || z.ft !== fonts) for (const n of z.nd) { const a = -n.a(s) * RAD; n.now = n.now === null ? a : n.now + (a - n.now) * Math.min(1, dt * 14); n.q.rotation.z = n.now; }
  z.T -= dt; if (z.ft === fonts && (!o.look || z.T > 0)) return; z.T = 0.06; const D0 = new Date(); s.hm = `${D0.getHours()}:${String(D0.getMinutes()).padStart(2, '0')}`; s.day = `${DAYS[D0.getDay()]}, ${MON[D0.getMonth()]} ${D0.getDate()}`;
  const key = [R0(v), R0(rpm / 40), o.gear, R0(s.fuel * 60), s.hm, R0(z.km * 10), R0(z.oil), R0(z.bo * 24), R0(s.gx * 12), R0(s.gy * 12), s.sport].join(), full = z.ft !== fonts; z.ft = fonts; if (!full && key === z.key) return; z.key = key;
  for (const c of z.scr) { const { D, g } = c, op = OPT[z.id] || {}; if (D.all) { D.all(g, D.W, D.H, s); c.t.needsUpdate = true; continue; }
    if (!D.live && !full) continue; if (!c.face || full) { c.face ||= mkCv(D.W, D.H); const f = c.face.getContext('2d'); f.clearRect(0, 0, D.W, D.H); f.save(); D.face(f, op); f.restore(); }
    g.clearRect(0, 0, D.W, D.H); g.drawImage(c.face, 0, 0); if (D.live) { g.save(); D.live(g, s, op); g.restore(); } c.t.needsUpdate = true; }
}
