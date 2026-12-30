// Ташкент-Сити — материалы. Все стены района рисует один шейдер: вид стены берётся из таблицы стилей по номеру в вершине.
// Рисунок считается в метрах по формуле, поэтому он чёткий вблизи и не рябит вдали (каждая линия сглажена по размеру пикселя),
// а окна, рёбра и узорные решётки — с настоящей глубиной (сдвиг по лучу взгляда), тенью от солнца и комнатами за стеклом.
import { ROADG, RD } from '../roadtex.js';
import * as THREE from 'three';
import { fogHook } from '../sky.js';
import { PHOTO, TEX } from '../textures.js';

export const NT = { value: 0 }, TM = { value: 0 }, LM = { uLM: { value: null }, uLMr: { value: new THREE.Vector4(0, 0, 1, 1) }, uLMh: { value: 0 } };   // ночь 0…1, время, карта ночного света
export const BED = { tC: { value: null }, tN: { value: null } };   // плитки посадок и газона (beds.js): слоями, последним — газон
const T = { plain: 0, panel: 1, glass: 2, win: 3, lat: 4, roof: 5, led: 6, slat: 7, mos: 8, cut: 9 };
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const SI = {}, ROWS = [];
// ---------- стили ----------
// общие: r — шероховатость, m — металл, g — зернистость фактуры
function def(name, t, o = {}) {
  const d = { r: 0.8, m: 0, g: 0.5, ...o }, R = [[T[t], d.r, d.m, d.g]];
  // plain и panel: j — ширина шва, jd — темнота шва, of — сдвиг рядов (0.5 — перевязка), tv — разница тона плит; bv — фаска, hz — только горизонтальные швы
  if (t === 'plain' || t === 'panel') R.push([d.j || 0, d.jd ?? 0.5, d.of || 0, d.tv ?? 0.06], [d.bv || 0, d.hz || 0, d.glow || 0, d.st ?? 0.4]);
  // glass: mv, mh — толщина вертикальных и горизонтальных линий; sp — глухая полоса у перекрытия; tr — ещё одна линия на этой высоте; tilt — разброс наклона стёкол;
  // bl — доля жалюзи; lit — доля светящихся окон ночью; fd, fw, fn — рёбра: вынос, толщина, штук на ячейку; fr, sc — цвет рамы и глухой полосы; f0 — зеркальность; dk — темнота; int — что за стеклом: 0 ничего, 1 комнаты, 2 вестибюль, 3 магазин, 4 кафе; rd — глубина комнаты; hh — высота зала, если он выше одной ячейки (без рёбер fd)
  if (t === 'glass') R.push([d.mv ?? 0.07, d.mh ?? 0.07, d.sp ?? 0.9, d.tr || 0], [d.tilt ?? 0.012, d.bl ?? 0.25, d.lit ?? 0.35, d.fd || 0], [...lin(d.fr ?? 0x8b9299), d.hh || d.fw || 0], [...lin(d.sc ?? 0x33424e), d.fn || 1], [d.dk ?? 0.35, d.f0 ?? 0.22, d.int ?? 1, d.rd ?? 6], [...lin(d.lc ?? 0xffdcae), d.le ?? 1]);
  // win: mx — простенок до проёма; si — подоконник над полом; tp — от верха проёма до верха ячейки; arc — арка (1 — полукруг, 0 — прямой верх); dep — глубина; fw — рама; nx — створок; tr — фрамуга (доля высоты)
  // sw — ширина наличника, fr — рама, sc — наличник, bh — высота ряда камня, bw — ширина камня
  if (t === 'win') R.push([d.mx ?? 0.8, d.si ?? 0.9, d.tp ?? 0.6, d.arc || 0], [d.dep ?? 0.25, d.fw ?? 0.07, d.nx ?? 2, d.tr ?? 0.72], [...lin(d.fr ?? 0x3a3632), d.sw ?? 0], [...lin(d.sc ?? 0xe8dfcc), d.rail || 0], [d.lit ?? 0.35, d.cur ?? 0.5, d.bh || 0, d.bw || 0.9], [...lin(d.lc ?? 0xffd9a4), d.le ?? 1]);
  // lat: pat — узор (1 — восьмиконечные звёзды, 2 — шестиконечные, 3 — ромбы, 4 — звёзды с лучами), w — толщина полос (доля ячейки), dep — глубина, bk — фон: 0 глухой, 1 стекло; gl — подсветка ночью
  if (t === 'lat') R.push([d.pat || 1, d.w ?? 0.07, d.dep ?? 0.15, d.bk || 0], [d.gl || 0, d.f0 ?? 0.12, 0, 0], [...lin(d.lc ?? 0xffc983), 0], [...lin(d.sc ?? 0x23282d), 0]);
  // roof: k — 0 черепица, 1 фальц, 2 гравий и мембрана
  if (t === 'roof') R.push([d.k || 0, d.tw ?? 0.3, d.th ?? 0.34, 0]);
  // led: md — 0 ровный свет, 1 волна цвета флага, 2 флаг, 3 живая картинка, 4 бегущие точки; e — яркость ночью; dy — яркость днём
  if (t === 'led') R.push([d.md || 0, d.e ?? 2, d.dy ?? 0.05, d.sp ?? 1], [...lin(d.da ?? 0x8a9096), d.dm ?? 1]);
  // slat: рейки: p — шаг, gp — доля просвета, dep — глубина, hz — горизонтальные; sc — цвет в просвете
  if (t === 'slat') R.push([d.p ?? 0.15, d.gp ?? 0.4, d.dep ?? 0.08, d.hz || 0], [d.gl || 0, 0, 0, 0], [...lin(d.sc ?? 0x1c1a18), 0]);
  // cut: перила насквозь: md 0 — кованые прутья с кольцами, 1 — балясины, 2 — сетка, 3 — тонкие прутья, 4 — цветы, 5 — ажурная каменная решётка
  if (t === 'cut') R.push([d.md || 0, d.st2 ?? 0.12, d.w ?? 0.018, 0]);
  // mos: мозаика панелей: md 0 — треугольники, 1 — трапеции, 2 — пирамидки; a, b — доли второго и третьего цвета; rl — рельеф
  if (t === 'mos') R.push([d.md || 0, d.a ?? 0.15, d.b ?? 0.25, d.rl ?? 0.2], [...lin(d.c1 ?? 0xcccccc), d.j ?? 0.012], [...lin(d.c2 ?? 0xaaaaaa), 0]);
  while (R.length < 7) R.push([0, 0, 0, 0]); SI[name] = ROWS.length; ROWS.push(R); return name;
}
def('plain', 'plain'); def('smooth', 'plain', { r: 0.45, g: 0.15 }); def('white', 'plain', { r: 0.55, g: 0.2 }); def('metal', 'plain', { r: 0.32, m: 0.85, g: 0.15 }); def('dark', 'plain', { r: 0.5, m: 0.4, g: 0.1 }); def('gold', 'plain', { r: 0.28, m: 1, g: 0.1 }); def('wood', 'plain', { r: 0.6, g: 0.9 });
def('iron', 'cut', { md: 0, r: 0.5, m: 0.3, g: 0 }); def('balus', 'cut', { md: 1, r: 0.6, g: 0 }); def('mesh', 'cut', { md: 2, r: 0.5, m: 0.4, g: 0 }); def('rods', 'cut', { md: 3, r: 0.4, m: 0.6, g: 0 });
def('stone', 'panel', { j: 0.012, jd: 0.45, of: 0.5, tv: 0.09, bv: 0.4, g: 0.8 }); def('stoneS', 'panel', { j: 0.008, jd: 0.35, tv: 0.05, g: 0.6 }); def('panel', 'panel', { j: 0.02, jd: 0.6, tv: 0.05, g: 0.2, r: 0.5, bv: 0.5 }); def('alu', 'panel', { j: 0.015, jd: 0.6, tv: 0.035, g: 0.06, r: 0.34, m: 0.35, bv: 0.3 }); def('conc', 'panel', { j: 0.03, jd: 0.3, tv: 0.08, g: 1.1, r: 0.9 }); def('brick', 'panel', { j: 0.012, jd: 0.35, of: 0.5, tv: 0.2, g: 0.9, bv: 0.5 }); def('louver', 'panel', { j: 0.05, jd: 0.75, hz: 1, tv: 0, g: 0.1, r: 0.5, m: 0.3, bv: 1 }); def('ribs', 'slat', { p: 0.4, gp: 0.45, dep: 0.18, sc: 0x4a5058, r: 0.5, g: 0.2 });
def('tile', 'roof', { k: 0, r: 0.75 }); def('seam', 'roof', { k: 1, r: 0.45, m: 0.3, tw: 0.5 }); def('gravel', 'roof', { k: 2, r: 0.95 });
def('triW', 'mos', { md: 0, a: 0.09, b: 0.17, c1: 0xd3d3ce, c2: 0xbdbdb8, rl: 0.45, r: 0.6, g: 0.15 }); def('triG', 'mos', { md: 0, a: 0.28, b: 0.6, c1: 0x5d6b60, c2: 0x8f9591, rl: 0, r: 0.5, g: 0.1 }); def('trapB', 'mos', { md: 1, a: 0.3, b: 0.5, c1: 0x7a6856, c2: 0xb9b0a0, rl: 0.05, r: 0.6, g: 0.4 }); def('trapW', 'mos', { md: 1, a: 0.45, b: 0.72, c1: 0xdcdedd, c2: 0xb4b8ba, rl: 0.12, r: 0.55, g: 0.2 }); def('pyr', 'mos', { md: 2, rl: 0.75, r: 0.38, m: 0.7, g: 0.05 }); def('shing', 'panel', { j: 0.02, jd: 0.65, of: 0.5, tv: 0.14, bv: 1.1, g: 0.25, r: 0.6 });
def('glow', 'led', { md: 0, e: 2.2, dy: 0.1, da: 0xdadcd8 }); def('glowS', 'led', { md: 0, e: 1.1, dy: 0.1, da: 0xd0d2d0 }); def('rib', 'led', { md: 0, e: 1.7, dy: 0, da: 0xaeb6bc, r: 0.35 }); def('wave', 'led', { md: 1, e: 1.7, dy: 0, da: 0xc4cacf }); def('flag', 'led', { md: 2, e: 0.85, dy: 0.05, da: 0x30363c }); def('screen', 'led', { md: 3, e: 1.5, dy: 0.7, da: 0x121417 }); def('sea', 'led', { md: 5, e: 2.4, dy: 0, da: 0xd3d8db }); def('flagD', 'led', { md: 2, e: 0.8, dy: 0.55, da: 0x202428 }); def('run', 'led', { md: 4, e: 2.6, dy: 0, da: 0xb8bec4 });
export { def };

const HEAD = /* glsl */`
uniform highp sampler2D uSty; \n#define NO_CLM\nuniform sampler2D uLM, uDt, uDn; \n#ifdef PF\nuniform sampler2D uRf;\n#endif\nuniform vec4 uLMr; uniform float uNt, uTm, uLMh;   // uLMh: место не плоское — высота земли лежит в прозрачности карты света
flat varying vec4 vK; varying vec2 vU; varying vec4 vC; varying vec3 vWp; varying vec3 vWn;
vec4 st(int i){ return texelFetch(uSty, ivec2(i, int(vK.x + 0.5)), 0); }
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031 + vK.w * 0.0137); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
// доля пикселя, закрытая линиями с шагом 1 и толщиной w (точный фильтр: вдали линии плавно переходят в средний тон)
float gl(float x, float w, float f){ f = max(f, 1e-5); float a = x + 0.5 * (w + f), b = x + 0.5 * (w - f); return clamp((floor(a) * w + min(fract(a), w) - floor(b) * w - min(fract(b), w)) / f, 0.0, 1.0); }
float bnd(float x, float a, float b, float f){ return clamp((min(b, x + 0.5 * f) - max(a, x - 0.5 * f)) / max(f, 1e-5), 0.0, 1.0); }
// комната за стеклом: p — точка на стекле, R — размеры, V — луч (внутрь положительно); day — свет из окна, lit — лампы
vec3 room(vec2 p, vec3 R, vec3 V, vec2 id, float day, float lit, vec3 lc){
  vec3 d = vec3(V.xy, max(V.z, 0.06)); d.xy = sign(d.xy) * max(abs(d.xy), 1e-3); vec3 o = vec3(clamp(p, vec2(0.01), R.xy - 0.01), 0.0), t = (step(0.0, d) * R - o) / d; float tm = min(t.x, min(t.y, t.z)); vec3 q = o + d * tm; float dp = q.z / R.z, a = h1(id + 5.3), b = h1(id + 9.1);
  vec3 wl = mix(vec3(0.66, 0.6, 0.52), vec3(0.5, 0.53, 0.56), a), c = wl; float lamp = 0.0;
  if (tm == t.y) { if (d.y > 0.0) { c = vec3(0.75); lamp = step(0.62, fract(q.z * 0.42 + a)) * step(0.3, abs(fract(q.x * 0.33 + b) - 0.5) * 2.0); } else c = mix(vec3(0.2, 0.14, 0.1), vec3(0.24, 0.24, 0.25), b); }
  else { float fx = tm == t.z ? q.x : q.z, hh = 0.7 + 1.2 * h1(id + floor(fx * 0.9) + 2.0); if (h1(id + floor(fx * 0.9)) > 0.45) c = mix(c, vec3(0.2, 0.17, 0.15) * (0.6 + a), step(q.y, hh)); if (tm == t.x) c *= 0.8; else if (b > 0.6 && abs(fract(q.x * 0.4) - 0.5) < 0.18 && abs(q.y - R.y * 0.58) < 0.35) c = mix(c, vec3(0.55, 0.35, 0.25) * (0.5 + a), 0.8); }
  return c * (day * mix(0.5, 0.06, sqrt(dp)) + lit * lc * mix(0.75, 0.42, dp)) + lamp * lit * lc * 1.6;
}
// зал за стеклом, свет горит и днём: kd 2 — вестибюль (без боковых стен), 3 — магазин (полки, манекены, вешалки), 4 — кафе (столики, бар, лампы); f — размер точки экрана, м
float crc(vec2 p, float r, float f){ return clamp(0.5 + (r - length(p)) / f, 0.0, 1.0); }
vec3 hue(float k){ return 0.5 + 0.38 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + k)); }
vec3 wear(float k){ k = fract(k); return k < 0.18 ? vec3(0.07, 0.1, 0.2) : k < 0.34 ? vec3(0.72, 0.71, 0.68) : k < 0.48 ? vec3(0.5, 0.39, 0.27) : k < 0.6 ? vec3(0.045) : k < 0.7 ? vec3(0.34, 0.06, 0.08) : k < 0.8 ? vec3(0.2, 0.23, 0.12) : k < 0.92 ? vec3(0.17, 0.29, 0.46) : vec3(0.62, 0.42, 0.1); }
vec3 hall(vec2 p, vec3 R, vec3 V, vec2 id, float day, float lit, vec3 lc, float kd, float f){
  vec3 d = vec3(V.xy, max(V.z, 0.06)); d.xy = sign(d.xy) * max(abs(d.xy), 1e-3); vec3 o = vec3(p.x, clamp(p.y, 0.01, R.y - 0.01), 0.0); float ty = ((d.y > 0.0 ? R.y : 0.0) - o.y) / d.y, tz = R.z / d.z, tx = kd > 2.5 ? ((d.x > 0.0 ? R.x : 0.0) - o.x) / d.x : 1e5, tm = min(tx, min(ty, tz)), a = h1(id + 5.3), b = h1(id + 9.1), li = 0.0; vec3 q = o + d * tm, c; f = max(f * 1.5, 1e-3);
  if (tm == ty) { if (d.y > 0.0) { if (kd < 2.5) { c = vec3(0.74, 0.72, 0.68); li = gl(q.x / 2.6, 0.06, f / 2.6) * 1.5; } else { c = kd < 3.5 ? vec3(0.55) : vec3(0.17, 0.12, 0.08); li = crc((fract(q.xz / 1.5) - 0.5) * 1.5, 0.1, max(f, 0.02)) * 2.6; } }
    else { float w = kd < 2.5 ? 1.2 : kd < 3.5 ? 0.9 : 0.15; c = kd < 2.5 ? vec3(0.55, 0.52, 0.47) : kd < 3.5 ? mix(vec3(0.6, 0.58, 0.54), vec3(0.45, 0.32, 0.2), step(0.6, b)) : vec3(0.36, 0.23, 0.14); c *= 1.0 - 0.3 * max(gl(q.x / w, 0.02 / w, f / w), kd < 3.5 ? gl(q.z / w, 0.02 / w, f / w) : 0.0); c *= 1.0 + (h1(floor(q.xz / w) + id) - 0.5) * 0.18; } }
  else { float x = tm == tz ? q.x : q.z + 3.1, y = q.y;
    if (kd < 2.5) { float u = fract(x / 8.4) * 8.4, k = h1(vec2(floor(x / 8.4), 3.0)), e = max(bnd(u, 2.0, 3.2, f), bnd(u, 4.4, 5.6, f)) * step(0.4, k); c = k < 0.55 ? vec3(0.5, 0.31, 0.17) : vec3(0.68, 0.62, 0.53); c *= 1.0 - gl(x / 0.7, 0.035, f / 0.7) * 0.45; c *= 1.0 - gl(y / 2.6, 0.012, f / 2.6) * 0.5; c = mix(c, vec3(0.46, 0.48, 0.5) * (0.6 + 0.2 * y), e * bnd(y, 0.0, 2.5, f)); li = bnd(y, R.y - 0.5, R.y - 0.28, f) * 1.3 + bnd(y, 2.62, 2.7, f) * e * 1.4; }
    else if (kd < 3.5) { float ry = y / 0.58, rw = floor(ry), fy = fract(ry) * 0.58, xx = x / 0.27 + rw * 0.37, it = floor(xx), hr = h1(vec2(it, rw) + id * 3.0), fx = fract(xx) * 0.27; vec3 ac = hue(a); if (y < 2.32) { c = mix(vec3(0.4, 0.34, 0.28), mix(mix(ac, vec3(0.5), 0.35), wear(hr * 1.7), 0.65), bnd(fy, 0.04, 0.16 + 0.3 * h1(vec2(it, rw) + 4.0), f) * bnd(fx, 0.02, 0.25, f) * step(0.14, hr)); c = mix(c, vec3(0.8), bnd(fy, 0.0, 0.035, f)); li = bnd(fy, 0.52, 0.58, f) * 0.4; } else { c = mix(vec3(0.74), ac, 0.16); li = bnd(y, 2.34, 2.46, f) * 0.75; } }
    else { c = mix(vec3(0.42, 0.25, 0.17), vec3(0.52, 0.47, 0.39), step(0.5, b)); c *= 1.0 - 0.3 * max(gl(y / 0.08, 0.1, f / 0.08), gl(x / 0.25 + 0.5 * mod(floor(y / 0.08), 2.0), 0.03, f / 0.25)); if (tm == tz) { c = mix(c, vec3(0.3, 0.18, 0.1) * (1.0 - 0.4 * gl(x / 0.14, 0.08, f / 0.14)), bnd(y, 0.0, 1.1, f)); c = mix(c, vec3(0.78, 0.74, 0.68), bnd(y, 1.08, 1.14, f)); float ry = (y - 1.3) / 0.4, rw = floor(ry), it = floor(x / 0.11), hr = h1(vec2(it, rw) + id); if (ry > 0.0 && ry < 3.0) { c = mix(vec3(0.2, 0.13, 0.08), hr < 0.3 ? vec3(0.1, 0.26, 0.12) : hr < 0.6 ? vec3(0.52, 0.26, 0.08) : vec3(0.6, 0.6, 0.56), bnd(fract(ry) * 0.4, 0.03, 0.29, f) * bnd(fract(x / 0.11) * 0.11, 0.02, 0.09, f)); li = bnd(fract(ry) * 0.4, 0.35, 0.4, f) * 0.7; } } else { float u = fract(x / 1.7) * 1.7; c = mix(c, mix(hue(h1(vec2(floor(x / 1.7), a))), vec3(0.4, 0.33, 0.25), 0.6) * 0.7, bnd(u, 0.35, 1.35, f) * bnd(y, 1.2, 2.1, f)); } } }
  for (int i = 1; i >= 0; i--) { float I = float(i), z = kd < 2.5 ? 3.4 + 3.2 * I : kd < 3.5 ? 0.9 + 1.8 * I : 1.2 + 1.9 * I, t = z / d.z, k = 0.0, l = 0.0; if (t > tm) continue; vec2 m = (o + d * t).xy; vec3 oc = vec3(0.3);
    if (kd < 2.5) { float w = 7.0, s = floor(m.x / w + 0.5 * I), u = (fract(m.x / w + 0.5 * I) - 0.5) * w, r = h1(vec2(s, 7.0 + I)); if (i == 1) { k = bnd(u, -0.42, 0.42, f); oc = vec3(0.7, 0.66, 0.6) * (1.0 - 0.45 * abs(u) / 0.42); float v = abs(u - 2.0) - 1.25; if (r > 0.45) { float dk = clamp(0.5 - v / f, 0.0, 1.0) * bnd(m.y, 0.0, 1.1, f); oc = mix(oc, vec3(0.44, 0.27, 0.15), dk); l = dk * bnd(m.y, 0.96, 1.0, f) * 1.3; k = max(k, dk); } } else if (r > 0.35) { vec2 g = vec2(u, m.y - 1.15); float fo = clamp(0.5 + (0.62 - length(g * vec2(1.35, 1.0)) - 0.3 * n1(m * 9.0)) / max(f, 0.03), 0.0, 1.0), pt = bnd(u, -0.26, 0.26, f) * bnd(m.y, 0.0, 0.5, f); k = max(fo, pt); oc = mix(vec3(0.07, 0.17, 0.05) * (0.6 + 1.1 * n1(m * 17.0)), vec3(0.62, 0.6, 0.56), pt); } }
    else if (kd < 3.5) { if (i == 0) { float w = 1.35, s = floor(m.x / w), u = (fract(m.x / w) - 0.5) * w, r = h1(vec2(s, 3.0) + id); if (r > 0.42) { float tr = bnd(abs(u), -1.0, 0.13 + 0.06 * smoothstep(0.95, 1.38, m.y), f) * bnd(m.y, 0.82, 1.42, f), sk = bnd(abs(u), -1.0, 0.13 + 0.14 * step(0.7, r) * (0.9 - m.y), f) * bnd(m.y, 0.12, 0.84, f), hd = max(crc(vec2(u, m.y - 1.62) * vec2(1.25, 1.0), 0.125, f), bnd(abs(u), -1.0, 0.035, f) * bnd(m.y, 1.4, 1.56, f)), bs = bnd(abs(u), -1.0, 0.22, f) * bnd(m.y, 0.0, 0.06, f); k = max(max(tr, sk), max(hd, bs)); oc = mix(mix(vec3(0.82), wear(r * 3.1), sk), wear(r * 5.7 + 0.2), tr); oc *= 1.0 - 0.35 * smoothstep(0.0, 0.2, abs(u)); } } else { float w = 2.5, u = (fract(m.x / w + 0.2) - 0.5) * w, it = floor(m.x / 0.075), r = h1(vec2(it, 5.0) + id), cl = bnd(abs(u), -1.0, 0.85, f) * bnd(m.y, 0.6 + 0.25 * r, 1.52, f), rl = bnd(abs(u), -1.0, 0.9, f) * bnd(m.y, 1.56, 1.6, f), lg = bnd(abs(u), 0.86, 0.9, f) * bnd(m.y, 0.0, 1.6, f); k = max(cl, max(rl, lg)); oc = mix(vec3(0.12), wear(r * 2.3) * (0.6 + 0.6 * h1(vec2(it, 8.0))), cl); } }
    else { float w = 2.1, s = floor(m.x / w + 0.5 * I), u = (fract(m.x / w + 0.5 * I) - 0.5) * w, au = abs(u), sd = sign(u), v = au - 0.64, r = h1(vec2(s, 4.0 + I + sd) + id); float tb = max(max(bnd(au, -1.0, 0.4, f) * bnd(m.y, 0.71, 0.75, f), bnd(au, -1.0, 0.03, f) * bnd(m.y, 0.0, 0.72, f)), bnd(au, -1.0, 0.2, f) * bnd(m.y, 0.0, 0.03, f)), ch = max(max(bnd(v, -0.2, 0.2, f) * bnd(m.y, 0.42, 0.47, f), bnd(v, 0.16, 0.2, f) * bnd(m.y, 0.42, 0.9, f)), max(bnd(v, -0.19, -0.16, f), bnd(v, 0.17, 0.2, f)) * bnd(m.y, 0.0, 0.44, f)); k = max(tb, ch); oc = mix(vec3(0.12, 0.09, 0.07), vec3(0.6, 0.45, 0.3), step(0.7, m.y)); if (r > 0.5) { float bd = bnd(v, -0.13 - 0.05 * smoothstep(1.05, 0.9, m.y), 0.15, f) * bnd(m.y, 0.47, 1.06, f), hd = crc(vec2(v + 0.02, m.y - 1.2) * vec2(1.15, 1.0), 0.115, f); oc = mix(oc, wear(r * 7.7), bd); oc = mix(oc, mix(vec3(0.5, 0.34, 0.25), vec3(0.06, 0.045, 0.04), step(1.21 + 0.25 * v, m.y)), hd); k = max(k, max(bd, hd)); } float lp = crc(vec2(u, m.y - 2.12), 0.13, f), wr = bnd(au, -1.0, 0.008, f) * bnd(m.y, 2.2, 9.0, f); oc = mix(oc, vec3(0.05), wr); oc = mix(oc, vec3(0.9, 0.75, 0.5), lp); l = lp * 2.2; k = max(k, max(lp, wr)); }
    c = mix(c, oc * (1.0 + 0.35 * (1.0 - z / R.z)), k); li = mix(li, l, k); q.z = mix(q.z, z, k); }
  float dp = clamp(q.z / R.z, 0.0, 1.0); return c * (day * mix(0.62, 0.1, sqrt(dp)) + (day * 0.5 + lit * mix(0.8, 0.5, dp)) * lc) + li * lc * (day * 0.9 + lit * 1.15);
}
float box2(vec2 p, vec2 b){ vec2 d = abs(p) - b; return max(d.x, d.y); }
// узоры-гирихи: расстояние до полосы, ячейка 1 × 1
float pat(vec2 p, float k){
  if (k < 1.5) { vec2 q = fract(p) - 0.5; vec2 r = vec2(q.x + q.y, q.x - q.y) * 0.70710678; float a = 0.35355; return abs(min(box2(q, vec2(a)), box2(r, vec2(a)))); }
  if (k < 2.5) { float d = 1.0; for (int i = 0; i < 3; i++) { float a = float(i) * 1.0471976; float x = dot(p, vec2(cos(a), sin(a))) * 1.1547; d = min(d, abs(fract(x) - 0.5)); } return d * 0.866; }
  if (k < 3.5) { vec2 r = vec2(p.x + p.y, p.x - p.y); vec2 q = abs(fract(r) - 0.5); return min(q.x, q.y) * 0.7071; }
  if (k > 4.5) { vec2 e = 0.5 - abs(fract(p) - 0.5); return e.x + e.y; }
  vec2 q = fract(p) - 0.5; vec2 r = vec2(q.x + q.y, q.x - q.y) * 0.70710678; float a = 0.29, s = abs(min(box2(q, vec2(a)), box2(r, vec2(a)))); vec2 g = abs(q); float o = max(max(g.x, g.y), (g.x + g.y) * 0.70710678); float l = min(min(g.x, g.y), abs(g.x - g.y) * 0.7071); return min(s, max(l, 0.40 - o)); }
float mapSun(vec3 N){ return 1.0; }
`;
// главный расчёт: цвет, шероховатость, металл, нормаль, тень, свечение
const BODY = /* glsl */`
vec3 Nw = normalize(vWn), Tw = abs(Nw.y) > 0.995 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(Nw.z, 0.0, -Nw.x)), Bw = cross(Nw, Tw), Vv = normalize(vWp - cameraPosition), Vt = vec3(dot(Vv, Tw), dot(Vv, Bw), max(-dot(Vv, Nw), 0.03));
vec2 cs = vK.yz * 0.05, dU = vec2(length(vec2(dFdx(vU.x), dFdy(vU.x))), length(vec2(dFdx(vU.y), dFdy(vU.y)))), px = dU * cs; vec2 ce = floor(vU), fr = vU - ce; vec4 S0 = st(0), S1 = st(1), S2 = st(2);
vec3 cc = pow(vC.rgb, vec3(2.2)), alb = cc, emi = vec3(0.0), nrm = Nw; float rgh = S0.y, mtl = S0.z, occ = 1.0, f0 = 0.0, aoK = vC.a, glz = 0.0, det = S0.w, pat1 = S2.w > 0.9 ? 1.0 : 0.0; vec3 Ls = vec3(0.0, 1.0, 0.0);
#if NUM_DIR_LIGHTS > 0
Ls = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
#endif
vec3 Lt = vec3(dot(Ls, Tw), dot(Ls, Bw), dot(Ls, Nw)); vec2 mw = abs(Nw.y) > 0.995 ? vec2(vWp.x, -vWp.z) : vec2(dot(vWp, Tw), abs(Nw.y) > 0.6 ? dot(vWp, Bw) : vWp.y); float far = smoothstep(0.02, 0.12, max(px.x, px.y)); int ty = int(S0.x + 0.5);
float day = (1.0 - uNt) * 0.9 + 0.02, gY = uLMh > 0.5 ? texture2D(uLM, (vWp.xz + Nw.xz * 1.6 - uLMr.xy) * uLMr.zw).a * 128.0 : 3.0;
if (ty == 1) {   // плиты, камень, кирпич
  float row = ce.y, x = vU.x + S1.z * mod(row, 2.0), w = S1.x; vec2 id = vec2(floor(x), row); float tv = 1.0 - smoothstep(0.3, 1.2, max(dU.x, dU.y)); if (S2.y > 0.5) { id.x = 0.0; tv = 0.0; }
  float jx = S2.y > 0.5 ? 0.0 : gl(x, w / cs.x, dU.x), jy = gl(vU.y, w / cs.y, dU.y), j = max(jx, jy);
  alb *= 1.0 + (h1(id) - 0.5) * 2.0 * S1.w * tv; alb *= 1.0 - j * S1.y; vec2 q = vec2(fract(x), fr.y); if (S2.x > 0.0 && tv > 0.0) { vec2 e = vec2(q.x * cs.x, q.y * cs.y), g = vec2(cs) - e; float bw = w * 1.5 + 0.004; nrm = normalize(nrm + S2.x * tv * (Tw * (S2.y > 0.5 ? 0.0 : step(g.x, bw) - step(e.x, bw)) + Bw * (step(g.y, bw) - step(e.y, bw)))); }
} else if (ty == 2) {   // стеклянный фасад
  vec4 S3 = st(3), S4 = st(4), S5 = st(5), S6 = st(6); float fd = S2.w, per = 1.0, fcov = 0.0, fs = 0.0; vec2 U = vU;
  if (fd > 0.001) { per = cs.x / S4.w; float s = Vt.x / Vt.z * fd / per, w = S3.w / per, xf = vU.x * S4.w; fcov = gl(xf, w, dU.x * S4.w); float as = min(abs(s), 1.0); fs = as + w >= 1.0 ? 1.0 - fcov : (1.0 - fcov) * min(1.0, gl(xf + sign(s) * (w + as) * 0.5, as, dU.x * S4.w) / max(1.0 - fcov * 0.0, 1e-3)); U += Vt.xy / Vt.z * fd / cs;
    if (Lt.z > 0.02) { float ls = Lt.x / Lt.z * fd / per, al = min(abs(ls), 1.0); occ *= 1.0 - gl(U.x * S4.w + sign(ls) * (w + al) * 0.5, min(al, 1.0), dU.x * S4.w) * 0.85; } else occ = 0.0; }
  ce = floor(U); fr = U - ce; vec2 m = fr * cs; float sp = S1.z, dm = max(dU.x, dU.y), nearK = 1.0 - smoothstep(0.25, 0.7, dm);
  float V = gl(U.x, S1.x / cs.x, dU.x), H = gl(U.y, S1.y / cs.y, dU.y); if (sp > 0.0) H = max(H, bnd(m.y, sp - S1.y * 0.5, sp + S1.y * 0.5, px.y)); if (S1.w > 0.0) H = max(H, bnd(m.y, S1.w - S1.y * 0.5, S1.w + S1.y * 0.5, px.y));
  float spk = sp > 0.0 ? mix(sp / cs.y, bnd(m.y, 0.0, sp, px.y), 1.0 - smoothstep(0.7, 1.5, dU.y)) : 0.0, mu = max(V, H); vec2 pid = vec2(ce.x, ce.y * 2.0 + step(sp, m.y));
  vec2 tl = (vec2(h1(pid), h1(pid + 17.0)) - 0.5) * S2.x * nearK + (fr - 0.5) * S2.x * 0.7 * nearK; tl += (vec2(n1(mw * 0.55), n1(mw * 0.55 + 31.0)) - 0.5) * S2.x * 0.8; vec3 gn = normalize(Nw + Tw * tl.x + Bw * tl.y);
  float fre = pow(1.0 - clamp(dot(-Vv, gn), 0.0, 1.0), 5.0), kr = S5.y + (1.0 - S5.y) * fre; float lit = step(1.0 - S2.z, h1(vec2(floor(ce.x * 0.5), ce.y) + 41.0)); lit = mix(S2.z, lit, nearK); float br = uNt * lit * S6.w * (0.5 + 0.9 * h1(ce + 3.7));
  vec3 inn; if (S5.z > 1.5) { float hn = S3.w > 0.5 ? S3.w : cs.y, n = S5.z > 2.5 ? max(1.0, floor(7.2 / cs.x + 0.5)) : 1e5, rx = floor(U.x / n), g = uNt * S6.w; inn = vec3(0.34, 0.29, 0.23) * (day * 0.42 + g * S6.rgb * 0.62); if (nearK > 0.01) inn = mix(inn, hall(vec2((U.x - rx * n) * cs.x, S3.w > 0.5 ? U.y * cs.y : m.y), vec3(n * cs.x, hn, S5.w), Vt, vec2(rx, 0.0), day * 0.55, g, S6.rgb, S5.z, max(px.x, px.y)), nearK); } else if (nearK > 0.01 && S5.z > 0.0) { vec2 rid = vec2(floor(ce.x * 0.5), ce.y); vec2 rp = vec2(m.x + mod(ce.x, 2.0) * cs.x, m.y); inn = room(rp, vec3(cs.x * 2.0, cs.y, S5.w), Vt, rid, day * 0.55, br, S6.rgb); float bl = step(1.0 - S2.y, h1(ce + 8.8)) * (0.25 + 0.75 * h1(ce + 2.2)); float bk = step(cs.y - bl * (cs.y - sp), m.y); vec3 bc = vec3(0.62, 0.61, 0.58) * (day * 0.5 + br * S6.rgb * 0.55) * (0.88 + 0.12 * gl(m.y / 0.06, 0.5, px.y / 0.06)); inn = mix(inn, bc, bk * 0.92); inn = mix(vec3(0.14) * day + br * S6.rgb * 0.42, inn, nearK * S5.z); } else inn = vec3(0.13) * day + br * S6.rgb * 0.42;
  vec3 tint = cc / max(max(cc.r, max(cc.g, cc.b)), 0.05); emi = inn * mix(tint, vec3(1.0), 0.35) * (1.0 - spk) * (1.0 - kr) * (1.0 - S5.x); alb = cc * mix(1.0 - S5.x, 0.35, 0.5); f0 = S5.y; rgh = mix(rgh, 0.05, 1.0); rgh = 0.05 + S0.y * 0.1; mtl = 0.0; glz = 1.0; nrm = gn;
  alb = mix(alb * 0.25, S4.rgb, spk); f0 = mix(f0, f0 * 0.6, spk); rgh = mix(rgh, 0.16, spk);
  alb = mix(alb, S3.rgb, mu); f0 = mix(f0, 0.08, mu); rgh = mix(rgh, 0.38, mu); emi *= 1.0 - mu; glz = 1.0 - mu; nrm = normalize(mix(nrm, Nw, mu)); f0 *= mix(vec3(1.0), tint, 0.0).x;
  if (fd > 0.001) { float a = clamp(fcov + fs, 0.0, 1.0); alb = mix(alb, S3.rgb, a); emi *= 1.0 - a; f0 = mix(f0, 0.05, a); rgh = mix(rgh, 0.42, a); glz *= 1.0 - a; vec3 sn = Tw * -sign(Vt.x); nrm = normalize(mix(mix(nrm, sn * 0.9 + Nw * 0.45, clamp(fs, 0.0, 1.0)), Nw, fcov)); occ = mix(occ, 1.0, a); aoK *= 1.0 - 0.25 * fs; }
} else if (ty == 3) {   // стена с окном
  vec4 S3 = st(3), S4 = st(4), S5 = st(5), S6 = st(6); vec2 m = fr * cs; float dm = max(px.x, px.y), x0 = min(S1.x, cs.x * 0.34), x1 = cs.x - x0, y0 = S1.y, y1 = max(cs.y - S1.z, y0 + 0.3), hw = max((x1 - x0) * 0.5, 0.05), cx = cs.x * 0.5, ar = S1.w * hw, dep = S2.x;
  #define SDW(p) (S1.w > 0.0 && (p).y > y1 - ar ? (length(vec2((p).x - cx, ((p).y - (y1 - ar)) / S1.w)) - hw) : max(max(abs((p).x - cx) - hw, y0 - (p).y), (p).y - y1))
  float wp = 0.0, sd = SDW(m), ins = clamp(0.5 - sd / max(dm, 1e-4), 0.0, 1.0), avg = smoothstep(0.12, 0.4, max(dU.x, dU.y)); ins = mix(ins, (hw * 2.0 * (y1 - y0) / (cs.x * cs.y)), avg);
  vec2 q = m + Vt.xy / Vt.z * dep; float sq = SDW(q); float bh = S5.z;
  vec3 wa = cc; if (bh > 0.0) { float ry = vWp.y / bh, rx = mw.x / S5.w + 0.5 * mod(floor(ry), 2.0); float jj = max(gl(ry, 0.014 / bh, px.y / bh), gl(rx, 0.012 / S5.w, px.x / S5.w)); wa *= 1.0 - jj * 0.4; wa *= 1.0 + (h1(vec2(floor(rx), floor(ry))) - 0.5) * 0.12 * (1.0 - far); }
  float tw = S3.w; if (tw > 0.0) { float tk = clamp(0.5 - (sd - tw) / max(dm, 1e-4), 0.0, 1.0) * (1.0 - avg * 0.6); wa = mix(wa, S4.rgb, tk); float ed = clamp(1.0 - abs(sd - tw) / max(0.025, dm), 0.0, 1.0) * (1.0 - avg); wa *= 1.0 - ed * 0.45; }
#ifdef PF
  // роспись по штукатурке: 1 — рамка с тенью, 2 — пояса и филёнки, 3 — нарисованный сандрик над окном
  float dc = S5.w; vec3 tc = S4.rgb; if (dc > 1.5 && dc < 2.5) { float e = min(m.x, cs.x - m.x), b1 = max(bnd(m.y, -1.0, 0.2, px.y), bnd(m.y, cs.y - 0.12, cs.y + 1.0, px.y)), b2 = bnd(e, -1.0, 0.15, px.x), b = max(b1, b2); wa = mix(mix(wa, mix(cc, S4.rgb, (0.55 + b * 0.0)), b), mix(cc, S4.rgb, (0.35 + b2 * 0.0) / cs.x), avg * 0.0); float ln = max(bnd(m.y, 0.2, 0.225, px.y) * step(0.15, e), bnd(e, 0.15, 0.175, px.x) * step(0.2, m.y) * step(m.y, cs.y - 0.12)); wa *= 1.0 - ln * 0.38 * (1.0 - avg); wa = mix(wa, S4.rgb, clamp(0.5 - (sd - tw) / max(dm, 1e-4), 0.0, 1.0) * (1.0 - avg)); }
  if (dc > 2.5) { float ax = abs(m.x - cx), w3 = hw + tw + 0.16, y3 = y1 + tw, h3 = bnd(m.y, y3 + 0.06, y3 + 0.24, px.y) * bnd(ax, -1.0, w3, px.x), rs = bnd(m.y, y3 + 0.24, y3 + 0.24 + 0.2 * (1.0 - ax / w3), px.y) * step(ax, w3), sb = bnd(m.y, y0 - 0.42, y0 - 0.12, px.y) * bnd(ax, -1.0, hw, px.x); wa = mix(wa, tc, max(max(h3, rs), sb) * (1.0 - avg)); wa *= 1.0 - (bnd(m.y, y3, y3 + 0.06, px.y) * bnd(ax, -1.0, w3, px.x) * 0.42 + bnd(m.y, y3 + 0.215, y3 + 0.24, px.y) * step(ax, w3) * 0.3 + bnd(abs(max(ax - hw + 0.1, abs(m.y - y0 + 0.27) - 0.07)), -1.0, 0.012, px.x) * sb * 0.35 + bnd(ax, w3, w3 + 0.05, px.x) * bnd(m.y, y3 + 0.02, y3 + 0.2, px.y) * step(m.x, cx) * 0.25) * (1.0 - avg); }
#endif
  if (S4.w < -0.5) {   // ставни-жалюзи: закрыты, снизу откинуты, распахнуты или старые выцветшие (номер ячейки от 100 — вид задан снаружи)
    float r0 = h1(ce + 23.0), st4 = ce.x > 99.5 ? floor(ce.x - 100.0 + 0.5) : r0 < 0.5 ? 0.0 : r0 < 0.62 ? 1.0 : r0 < 0.84 ? 2.0 : 3.0, od = step(1.5, st4) * step(st4, 2.5) * (1.0 - avg), cl = 1.0 - od, ax = abs(m.x - cx), yb = bnd(m.y, y0 - 0.02, y1 + 0.02, px.y), mid = mix(y0, y1, 0.5); if (st4 > 0.5 && st4 < 1.5) yb = mix(bnd(m.y, mid, y1 + 0.02, px.y), yb, avg);
    float op = bnd(ax, hw + 0.03, hw * 2.0, px.x), pn = yb * mix(bnd(ax, -1.0, hw, px.x), op, od), u = od < 0.5 ? ax / hw : (ax - hw - 0.03) / (hw - 0.03), v = (m.y - y0) / (y1 - y0), lw = hw * u;
    vec3 sc = (S4.w > -1.5 ? mix(vec3(0.012, 0.098, 0.062), vec3(0.02, 0.075, 0.034), h1(vec2(vK.w, 3.0))) : S4.w > -2.5 ? vec3(0.1, 0.115, 0.12) : vec3(0.1, 0.05, 0.028)) * (0.82 + 0.36 * h1(ce + 2.0)); if (st4 > 2.5) sc = mix(sc, vec3(0.24, 0.27, 0.13), 0.55); sc *= 0.86 + 0.28 * n1(vec2(m.x * 9.0, m.y * 1.7) + ce * 3.0);
    float bd = step(0.13, u) * step(u, 0.9) * step(0.055, v) * step(v, 0.95) * step(0.028, abs(v - 0.5)), lx = m.y / 0.062, lf = fract(lx), lb = 1.0 - smoothstep(0.35, 0.9, px.y / 0.062); sc *= mix(1.1, mix(0.72, mix(0.28, 1.25, smoothstep(0.0, 0.75, lf)), lb), bd * (1.0 - avg) + avg * 0.5); sc *= 1.0 - (gl(ax, 0.02, px.x) * step(ax, 0.02) * cl + bnd(abs(u - 0.13), -1.0, 0.012, px.x / hw) * 0.4 + bnd(abs(u - 0.9), -1.0, 0.012, px.x / hw) * 0.4) * (1.0 - avg);
    nrm = normalize(nrm + Bw * (0.45 - lf * 0.35) * bd * lb * pn * (1.0 - avg));
    if (Lt.z > 0.0) { vec2 so2 = Lt.xy / max(Lt.z, 0.15) * 0.07; float rs = max(bnd(m.y, y1 - max(so2.y, 0.0), y1 + 0.02, px.y), bnd(m.x, so2.x > 0.0 ? x1 - so2.x : x0 - 1.0, so2.x > 0.0 ? x1 : x0 - so2.x, px.x)); sc *= 1.0 - 0.6 * rs * cl * (1.0 - avg); }
    wa *= 1.0 - 0.4 * yb * bnd(ax, hw * 2.0, hw * 2.0 + 0.05, px.x) * (1.0 - avg) * od; pn = mix(pn, 2.0 * hw * (y1 - y0) / (cs.x * cs.y) * 0.92, avg); wa = mix(wa, sc, pn); wp = pn; ins *= 1.0 - mix(pn * cl, 0.85, avg); }
  if (S4.w > 0.0 && dm < 0.5) { float yb = y1 + tw, ww = hw + tw + 0.12, ax = abs(m.x - cx), pk = S4.w * (1.0 - 0.75 * ax / ww), k = bnd(m.y, yb, yb + 0.1 + pk, px.y) * step(ax, ww) * (1.0 - avg); wa = mix(wa, S4.rgb * (m.y < yb + 0.1 || m.y > yb + pk ? 1.0 : 0.8), k); wa *= 1.0 - bnd(m.y, yb - 0.07, yb, px.y) * step(ax, ww) * 0.45 * (1.0 - avg); }
  if (y0 > 0.3 && dm < 0.15) { float sl = bnd(m.y, y0 - 0.09, y0, px.y) * step(abs(m.x - cx), hw + 0.1); wa = mix(wa, S4.rgb, sl); wa *= 1.0 - bnd(m.y, y0 - 0.16, y0 - 0.09, px.y) * step(abs(m.x - cx), hw + 0.1) * 0.4; }
  float lit = step(1.0 - S5.x, h1(ce + 41.0)); lit = mix(lit, S5.x, avg); float br = uNt * lit * S6.w * (0.55 + 0.8 * h1(ce + 3.7)); vec2 tl = (vec2(h1(ce), h1(ce + 17.0)) - 0.5) * 0.02 * (1.0 - avg); vec3 gn = normalize(Nw + Tw * tl.x + Bw * tl.y); float fre = pow(1.0 - clamp(dot(-Vv, gn), 0.0, 1.0), 5.0), kr = 0.1 + 0.9 * fre;
  vec3 inn = vec3(0.08) * day + br * S6.rgb * 0.45; if (avg < 0.99) { vec3 ri = room(q - vec2(x0, 0.0), vec3(hw * 2.0, cs.y, 4.5), Vt, ce, day * 0.5, br, S6.rgb); float cu = step(1.0 - S5.y, h1(ce + 8.8)); float cw = hw * (0.25 + 0.7 * h1(ce + 4.4)), ck = cu * step(hw - cw, abs(q.x - cx)); vec3 fc = mix(vec3(0.72, 0.69, 0.63), vec3(0.55, 0.45, 0.38), step(0.75, h1(ce + 6.6))) * (0.8 + 0.2 * sin(q.x * 42.0)) * (day * 0.42 + br * S6.rgb * 0.6); ri = mix(ri, fc, ck); inn = mix(ri, inn, avg); }
  // рама: по краю проёма, створки, фрамуга
  float fw = S2.y, fm = clamp(0.5 + (sq + fw) / max(dm, 1e-4), 0.0, 1.0); if (S2.z > 1.5) fm = max(fm, gl((q.x - x0) / (hw * 2.0) * S2.z, fw * 0.8 / (hw * 2.0) * S2.z, px.x / (hw * 2.0) * S2.z) * step(abs(q.x - cx), hw - fw)); if (S2.w > 0.0) { float yt = mix(y0, y1, S2.w); fm = max(fm, bnd(q.y, yt - fw * 0.45, yt + fw * 0.45, px.y)); } fm = mix(fm, 0.22, avg);
  float so = 1.0; if (Lt.z > 0.02) { vec2 qs = q + Lt.xy / Lt.z * dep; float ss = SDW(qs); so = clamp(0.5 - ss / max(dm, 0.02), 0.0, 1.0); } else so = 0.0; so = mix(so, 0.6, avg);
  float rev = clamp(0.5 + sq / max(dm, 1e-4), 0.0, 1.0) * (1.0 - avg); vec3 rn = q.y > y1 - ar * 0.5 ? (S1.w > 0.0 ? normalize(-Bw - Tw * (q.x - cx) / hw) : -Bw) : q.y < y0 ? Bw : Tw * sign(cx - q.x);
  float ge = clamp((q.y - y0) / 0.5, 0.0, 1.0); vec3 ga = S3.rgb; alb = mix(wa, mix(mix(vec3(0.018, 0.022, 0.026), ga, fm), cc * 0.92, rev), ins); emi = inn * ins * (1.0 - fm) * (1.0 - rev) * (1.0 - kr); f0 = ins * (1.0 - rev) * mix(0.1, 0.04, fm); rgh = mix(rgh, mix(mix(0.05, 0.45, fm), 0.85, rev), ins); glz = ins * (1.0 - rev) * (1.0 - fm); nrm = normalize(mix(Nw, mix(gn, rn, rev), ins)); occ = mix(1.0, mix(so, mix(so, 1.0, 0.35), rev), ins); aoK *= mix(1.0, mix(1.0, 0.62, rev), ins); det *= 1.0 - ins; pat1 = (1.0 - wp * 0.8) * step(0.01, det); rgh = mix(rgh, 0.55, wp);
} else if (ty == 4) {   // узорная решётка поверх стекла или глухой стены
  vec4 S3 = st(3), S4 = st(4); float w = S1.y * 0.5, k = S1.x, f = max(dU.x, dU.y), avg = smoothstep(0.12, 0.45, f), a0 = clamp(0.5 + (w - pat(vU, k)) / max(f, 1e-4), 0.0, 1.0), side = 0.0; vec2 sh = Vt.xy / Vt.z * S1.z / cs; float ln = length(sh); if (ln > 1.2) sh *= 1.2 / ln; if (avg < 0.98) for (int i = 1; i <= 4; i++) side = max(side, clamp(0.5 + (w - pat(vU + sh * float(i) * 0.25, k)) / max(f, 1e-4), 0.0, 1.0));
  float ac = clamp((k < 1.5 ? 5.2 : k < 2.5 ? 3.46 : k < 3.5 ? 2.83 : 6.4) * S1.y, 0.0, 0.92); a0 = mix(a0, ac, avg); side = mix(side * (1.0 - a0), (1.0 - ac) * min(0.7, S1.z / cs.x * 3.0 * abs(Vt.x) / Vt.z), avg); float bk = clamp(1.0 - a0 - side, 0.0, 1.0), so = 1.0;
  if (Lt.z > 0.02) { vec2 ls = Lt.xy / Lt.z * S1.z / cs; so = 1.0 - mix(clamp(0.5 + (w - pat(vU + sh + ls, k)) / max(f, 0.01), 0.0, 1.0), ac, avg); } else so = 0.0;
  float gls = S1.w; vec3 bc = S4.rgb; alb = cc * a0 + cc * 0.7 * side + bc * bk; emi = S3.rgb * S2.x * uNt * (bk + side * 0.35) * (0.75 + 0.25 * n1(vU * 0.7)) + gls * bk * vec3(0.05) * day; f0 = gls * bk * S2.y; rgh = mix(rgh, 0.07, gls * bk); glz = gls * bk; occ = mix(1.0, so, bk); nrm = normalize(Nw + (Tw * -Vt.x - Bw * Vt.y) * side * 1.2); mtl *= a0; aoK *= 1.0 - side * 0.3;
} else if (ty == 5) {   // крыши: черепица, фальц, мембрана
  vec2 p = vec2(vU.x * cs.x, vU.y * cs.y); if (S1.x < 0.5) { float ry = p.y / S1.z, row = floor(ry), rx = p.x / S1.y + 0.5 * mod(row, 2.0); vec2 id = vec2(floor(rx), row); float a = 1.0 - smoothstep(0.3, 1.0, max(px.x / S1.y, px.y / S1.z)); alb *= 1.0 + (h1(id) - 0.5) * 0.3 * a; float e = fract(ry); alb *= mix(1.0, mix(0.45, 1.05, smoothstep(0.0, 0.16, e)), a); alb *= 1.0 - gl(rx, 0.06, px.x / S1.y) * 0.4 * a; nrm = normalize(nrm + (Tw * cos(fract(rx) * 6.2832) * 0.35 - Bw * (e - 0.5) * 0.5) * a); }
  else if (S1.x < 1.5) { float x = p.x / S1.y, l = gl(x, 0.07, px.x / S1.y); alb *= 1.0 - l * 0.3; float g = fract(x + 0.5) - 0.5; nrm = normalize(nrm + Tw * (abs(g) < 0.06 ? sign(g) * 0.8 : 0.0) * (1.0 - smoothstep(0.1, 0.5, px.x / S1.y))); }
  else { alb *= 0.8 + 0.35 * n1(vWp.xz * 0.35) * n1(vWp.xz * 2.1) + 0.12 * n1(vWp.xz * 9.0) * (1.0 - far); }
} else if (ty == 6) {   // свет: ленты, экраны
  float md = S1.x, k = mix(S1.z, S1.y, uNt); vec3 c = cc; if (md < 0.5) {} else if (md < 1.5) { float a = fract(vU.x * 0.13 + vU.y * 0.07 - uTm * 0.045 * S1.w); vec3 A = vec3(0.05, 0.32, 1.0), B = vec3(1.0), C = vec3(0.08, 0.85, 0.25); c = a < 0.33 ? mix(A, B, smoothstep(0.2, 0.33, a)) : a < 0.66 ? mix(B, C, smoothstep(0.53, 0.66, a)) : mix(C, A, smoothstep(0.86, 1.0, a)); }
  else if (md < 2.5) { float v = fract(vU.y) + sin(vU.x * 1.6 - uTm * 1.7) * 0.018; c = v > 0.68 ? vec3(0.0, 0.32, 0.72) : v > 0.655 ? vec3(0.85, 0.04, 0.06) : v > 0.345 ? vec3(0.95) : v > 0.32 ? vec3(0.85, 0.04, 0.06) : vec3(0.02, 0.5, 0.12); vec2 q = vec2(vU.x - 0.5, (v - 0.84) * 3.1); if (v > 0.69) { float a = length(q) - 0.3, b = length(q - vec2(0.1, 0.0)) - 0.27; if (a < 0.0 && b > 0.0) c = vec3(1.0); vec2 s = vec2(q.x - 0.62, q.y); vec2 g = fract(s * vec2(4.0, 4.0)) - 0.5; if (s.x > 0.0 && s.x < 1.25 && abs(s.y) < 0.37 && s.x > (0.37 - s.y) * 0.62 - 0.02 && length(g) < 0.24) c = vec3(1.0); } c *= 0.85 + 0.15 * sin(vU.x * 3.0 - uTm * 1.7); }
  else if (md < 3.5) { vec2 q = vU * vec2(1.0, 1.0); float a = n1(q * 0.35 + vec2(uTm * 0.12, -uTm * 0.05)), b = n1(q * 0.8 - vec2(uTm * 0.2, uTm * 0.07)); c = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + a * 0.9 + uTm * 0.02)); c = mix(c * vec3(0.5, 0.75, 1.0), vec3(1.0, 0.85, 0.5), smoothstep(0.55, 0.8, b)); c *= 0.55 + 0.6 * b; }
  else if (md > 4.5) { vec2 q = vec2(dot(vWp, Tw), vWp.y) * 0.022; float a = n1(q * 2.0 + vec2(uTm * 0.10, uTm * 0.03)), b = n1(q * 5.0 + a * 3.0 - vec2(uTm * 0.16, 0.0)), w = smoothstep(0.42, 0.75, a * 0.6 + b * 0.5); c = mix(cc * 0.55, vec3(0.75, 0.9, 1.0), w) * (0.35 + 0.9 * b); }
  else { float s = fract(vU.x * 0.5 + vU.y - uTm * 0.35 * S1.w); c *= 0.12 + smoothstep(0.86, 1.0, s) * 1.3 + smoothstep(0.3, 1.0, s) * 0.25; }
  emi = c * k; alb = mix(cc * 0.35, S2.rgb, S2.w); rgh = S0.y;
} else if (ty == 7) {   // рейки и рёбра
  vec4 S3 = st(3); float hz = S1.w, x = (hz > 0.5 ? vU.y * cs.y : vU.x * cs.x) / S1.x, f = (hz > 0.5 ? px.y : px.x) / S1.x, w = 1.0 - S1.y, vx = hz > 0.5 ? Vt.y : Vt.x, s = vx / Vt.z * S1.z / S1.x, as = min(abs(s), S1.y); vec3 ax = hz > 0.5 ? Bw : Tw; float a = gl(x, w, f), b = min(1.0 - a, gl(x + sign(s) * (w + as) * 0.5, as, f)), c = clamp(1.0 - a - b, 0.0, 1.0), ls = (hz > 0.5 ? Lt.y : Lt.x) / max(Lt.z, 0.02) * S1.z / S1.x; float so = Lt.z > 0.02 ? 1.0 - clamp(abs(ls) / max(S1.y, 0.05), 0.0, 1.0) * 0.8 : 0.0;
  alb = cc * (a + b * 0.85) + S3.rgb * c; alb *= 1.0 + (h1(vec2(floor(x + 0.5), 7.0)) - 0.5) * 0.16 * (1.0 - smoothstep(0.3, 1.0, f)); nrm = normalize(mix(Nw, ax * -sign(vx) + Nw * 0.3, b)); occ = mix(1.0, so, c); emi = S3.rgb * 0.0 + cc * S2.x * uNt * c; aoK *= 1.0 - c * 0.35;
} else if (ty == 8) {   // мозаика: треугольники, трапеции, пирамидки
  vec4 S3 = st(3); float f = max(dU.x, dU.y), av = smoothstep(0.3, 1.1, f), a = S1.y, b = S1.z, id, ed = 1.0; vec2 i = floor(vU), e = vU - i; vec3 nn = vec3(0.0);
  if (S1.x < 0.5) { float o = mod(i.x + i.y, 2.0), s = o < 0.5 ? step(e.x, e.y) : step(1.0 - e.x, e.y), dg = o < 0.5 ? abs(e.x - e.y) : abs(1.0 - e.x - e.y); id = h1(i + s * 17.3); ed = min(min(min(e.x, 1.0 - e.x), min(e.y, 1.0 - e.y)), dg * 0.707) * cs.x; if (id < b) { float q = h1(i + s * 31.1 + 3.0) * 6.2832; nn = (Tw * cos(q) + Bw * sin(q)) * S1.w; } }
  else if (S1.x < 1.5) { float k = i.x; float t = 1.0 - 2.0 * e.y, l0 = (h1(vec2(k, i.y)) - 0.5) * 0.75 * t, l1 = 1.0 + (h1(vec2(k + 1.0, i.y)) - 0.5) * 0.75 * t; if (e.x < l0) k -= 1.0; else if (e.x > l1) k += 1.0; id = h1(vec2(k, i.y) + 5.0); ed = min(min(abs(e.x - l0), abs(e.x - l1)) * cs.x, min(e.y, 1.0 - e.y) * cs.y); nn = Tw * (h1(vec2(k, i.y) + 9.0) - 0.5) * S1.w; }
  else { vec2 g = e - 0.5; nn = (abs(g.x) > abs(g.y) ? Tw * sign(g.x) : Bw * sign(g.y)) * S1.w; id = 1.0; ed = min(0.5 - max(abs(g.x), abs(g.y)), 9.0) * cs.x; occ = 1.0; }
  vec3 cm = id < a ? S2.rgb : id < b ? S3.rgb : cc, cv = S1.x > 1.5 ? cc : cc * (1.0 - b) + S2.rgb * a + S3.rgb * (b - a); alb = mix(cm, cv, av); alb *= 1.0 - (1.0 - smoothstep(0.5, 1.0, ed / max(S2.w, max(px.x, px.y)))) * 0.35 * (1.0 - av); nrm = normalize(Nw + nn * (1.0 - av)); if (S1.x > 1.5) alb *= mix(1.0, 0.8, av);
}
#ifdef CUT
else if (ty == 9) {   // перила
  vec2 m = vU * cs; float md = S1.x, a = 0.0, h = cs.y, y = fr.y; if (vU.y >= 0.999) y = 0.999; float yy = y * h;
  if (md < 0.5) { a = max(bnd(yy, h - 0.05, h, px.y), bnd(yy, 0.05, 0.08, px.y)); a = max(a, gl(m.x / 0.12, 0.15, px.x / 0.12)); vec2 q = vec2((fract(m.x / 0.48) - 0.5) * 0.48, yy - h * 0.52); float r = abs(length(q) - 0.17); a = max(a, clamp(0.5 + (0.014 - r) / max(px.x, 1e-3), 0.0, 1.0) * step(px.x, 0.06)); a = max(a, bnd(yy, h * 0.52 - 0.012 + 0.17, h * 0.52 + 0.012 + 0.17, px.y)); a = max(a, bnd(yy, h * 0.52 - 0.012 - 0.17, h * 0.52 + 0.012 - 0.17, px.y)); }
  else if (md < 1.5) { float t = clamp((yy - 0.12) / (h - 0.24), 0.0, 1.0), w = 0.036 + 0.034 * sin(3.1416 * pow(1.0 - t, 1.5)) + 0.016 * step(abs(t - 0.96), 0.045) + 0.02 * step(t, 0.07), x = (fract(m.x / 0.21) - 0.5) * 0.21; a = max(bnd(yy, h - 0.12, h, px.y), bnd(yy, 0.0, 0.12, px.y)); float b = clamp(0.5 + (w - abs(x)) / max(px.x, 1e-3), 0.0, 1.0); b = mix(b, 0.5, smoothstep(0.05, 0.2, px.x)); if (a < 0.5 && px.x < 0.1) { float k = clamp(x / w, -0.95, 0.95); nrm = normalize(Tw * k + Nw * sqrt(1.0 - k * k)); } a = max(a, b); }
  else if (md < 2.5) { a = max(gl(m.x / 0.08, 0.09, px.x / 0.08), gl(yy / 0.08, 0.09, px.y / 0.08)); a = max(a, bnd(yy, h - 0.05, h, px.y)); }
  else if (md < 3.5) { a = max(bnd(yy, h - 0.05, h, px.y), gl(m.x / S1.y, S1.z / S1.y, px.x / S1.y)); a = max(a, bnd(yy, 0.08, 0.11, px.y)); }
  else if (md > 4.5) { float W = 1.06, x = (fract(m.x / W) - 0.5) * W, c = yy - h * 0.5, e = max(px.x, 1e-3), r = length(vec2(x, c)), b = clamp(0.5 + (0.03 - abs(r - 0.21)) / e, 0.0, 1.0); b = max(b, clamp(0.5 + (0.024 - abs(abs(x) * 0.62 - abs(c) * 0.78)) / e, 0.0, 1.0) * step(0.2, r)); b = max(b, clamp(0.5 + (0.02 - abs(abs(x) + abs(c) - 0.12) * 0.707) / e, 0.0, 1.0)); b = mix(b, 0.42, smoothstep(0.05, 0.16, px.x)); a = max(max(bnd(yy, h - 0.13, h, px.y), bnd(yy, 0.0, 0.12, px.y)), max(b, clamp(0.5 + (abs(x) - W * 0.5 + 0.07) / e, 0.0, 1.0))); }
  else { vec2 q = vec2(vU.x, clamp(vU.y, 0.0, 1.0)); vec3 gc = vec3(0.045, 0.12, 0.022); alb = gc; for (int i = 0; i < 12; i++) { float k = float(i), r1 = h1(vec2(k, vK.w)), r2 = h1(vec2(k + 5.0, vK.w)), r3 = h1(vec2(k + 9.0, vK.w)), x0 = 0.12 + 0.76 * r1, tp = 0.45 + 0.42 * r2, xc = x0 + (r3 - 0.5) * 0.5 * q.y * q.y, w = 0.022 * (1.0 - q.y / tp) + (i > 7 ? 0.045 * sin(clamp(q.y / tp, 0.0, 1.0) * 3.14) : 0.006); if (q.y < tp && abs(q.x - xc) < w + px.x * 0.4) { a = 1.0; alb = gc * (0.6 + 0.9 * r2 + q.y * 0.5); } vec2 c = q - vec2(x0 + (r3 - 0.5) * 0.5 * tp * tp, tp); if (i < 8 && dot(c, c * vec2(1.0, 1.6)) < 0.0042) { a = 1.0; alb = cc * (0.65 + 0.5 * r1) * (dot(c, c) < 0.0006 ? vec3(1.2, 0.9, 0.3) : vec3(1.0)); } } nrm = normalize(vec3(0.0, 1.0, 0.0) + Nw * 0.35); }
  if (a < 0.12) discard; diffuseColor.a = a;
}
#endif
if (ty < 2 && S2.z > 0.0) emi += alb * S2.z * mix(vec3(day), vec3(1.0, 0.84, 0.62) * 1.15, uNt);
#ifdef PF
if (ty > 0 && ty != 3) pat1 = 0.0; if (ty == 0 || ty == 3) if (pat1 > 0.0 && abs(Nw.y) < 0.6) {   // выгоревшая краска: пятна, потёки, сырость у земли, отставшая штукатурка (снимки Poly Haven)
  vec3 t1 = texture2D(uDt, mw / 2.9).rgb, t2 = texture2D(uDt, mw / 8.3 + vec2(0.37, 0.11)).rgb; float lo = n1(mw * vec2(0.17, 0.12) + 4.0), y = vWp.y - gY, k = pat1; float fd = smoothstep(0.42, 0.95, t1.g * 0.38 + t2.g * 0.5 + lo * 0.42 - 0.02);
  float lm = dot(alb, vec3(0.3, 0.59, 0.11)); vec3 pl = mix(alb, vec3(lm) * vec3(1.2, 1.0, 0.8), 0.42) * vec3(1.13, 1.06, 1.0) + vec3(0.06, 0.03, 0.015); alb = mix(alb, pl, fd * 0.78 * k); alb *= mix(1.0, clamp(t1.r * 2.0, 0.35, 1.5) * clamp(t2.b * 2.0, 0.6, 1.35), 0.8 * k);
  float sk = smoothstep(0.52, 0.9, n1(vec2(mw.x * 2.6, vWp.y * 0.1)) * 0.65 + n1(vec2(mw.x * 7.0, vWp.y * 0.3) + 9.0) * 0.35); alb *= 1.0 - sk * vec3(0.26, 0.29, 0.31) * k;
  float dm2 = exp(-max(y - 0.25 - n1(vec2(mw.x * 0.9, 2.0)) * 0.7, 0.0) * 2.4) * step(-3.0, y); alb = mix(alb, alb * vec3(0.62, 0.6, 0.57) + 0.008, dm2 * 0.75 * k); float pe = smoothstep(0.72, 0.8, t2.g * 0.45 + t1.g * 0.2 + n1(mw * 0.8 + 3.0) * 0.4 + exp(-max(y, 0.0) * 0.7) * 0.16); alb = mix(alb, vec3(0.4, 0.34, 0.27) * (0.6 + t1.r * 0.8), pe * 0.42 * k); nrm = normalize(nrm + (Tw * dFdx(pe) + Bw * dFdy(pe)) * -0.6 * k);
}
if (ty == 5 && S1.x < 0.5) {   // сланцевая плитка
  vec2 ru = vec2(vU.x * cs.x, vU.y * cs.y) / 6.6; vec4 r0 = texture2D(uRf, ru); float e = 0.0025, hx = texture2D(uRf, ru + vec2(e, 0.0)).a - r0.a, hy = texture2D(uRf, ru + vec2(0.0, e)).a - r0.a; float n = n1(mw * 0.5) * 0.6 + n1(mw * 2.3) * 0.4; alb = cc * r0.rgb / vec3(0.285, 0.243, 0.184) * mix(0.5, 0.86, n); alb = mix(alb, vec3(0.5, 0.42, 0.24) * r0.r * 3.0, smoothstep(0.66, 0.9, n1(mw * 1.3 + 20.0)) * 0.3); nrm = normalize(Nw - (Tw * hx + Bw * hy) * 5.0 * (1.0 - far)); det = 0.0; rgh = 0.92; }
#endif
if (det > 0.0) { // мелкая фактура, потёки, пыль у земли
  float up = abs(Nw.y), k = det * (1.0 - glz); vec2 du = mw * 0.5; vec3 d = texture2D(uDt, du).rgb; float l = dot(d, vec3(0.333)) / 0.386; 
#ifdef PF
 l = mix(d.r * 2.0, 1.0, pat1);
#endif
 alb *= mix(1.0, l, 0.5 * min(k, 1.0)); if (far < 1.0) { vec2 dn = texture2D(uDn, du).xy * 2.0 - 1.0; nrm = normalize(nrm + (Tw * dn.x + Bw * dn.y) * 0.55 * k * (1.0 - far)); } if (up < 0.5) { float s = smoothstep(0.55, 0.95, n1(vec2(mw.x * 1.7, vWp.y * 0.09))); alb *= 1.0 - s * 0.1 * min(k, 1.0); float gr = exp(-max(vWp.y - gY, 0.0) * 1.9); alb *= 1.0 - gr * 0.28 * min(k, 1.0); } alb *= 0.94 + 0.12 * n1(mw * 0.23); }
diffuseColor.rgb = alb * mix(0.55, 1.0, aoK);
`;
let styT = null;
// таблица стилей — текстура: 7 точек на стиль
function styTex() { if (styT && styT.image.height === ROWS.length) return styT; const h = ROWS.length, a = new Float32Array(7 * h * 4); ROWS.forEach((R, j) => R.slice(0, 7).forEach((v, i) => a.set(v, (j * 7 + i) * 4))); styT = new THREE.DataTexture(a, 7, h, THREE.RGBAFormat, THREE.FloatType); styT.needsUpdate = true; return styT; }
export function facMat(cut = false, L = LM) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, ...(cut ? { alphaToCoverage: true, side: THREE.DoubleSide } : {}) }), U = { uSty: { value: styTex() }, uDt: { value: PHOTO.wplas_d || TEX.plaster }, uDn: { value: PHOTO.wplas_n || TEX.plasterN }, uNt: NT, uTm: TM, ...L };
  m.onBeforeCompile = sh => {
    fogHook(sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec2 aU; attribute vec4 aC, aK; flat varying vec4 vK; varying vec2 vU; varying vec4 vC; varying vec3 vWp; varying vec3 vWn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vU = aU; vC = aC; vK = aK; vec4 wq = vec4(position, 1.0); vec3 wn = normal;
      #ifdef USE_INSTANCING
      wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn; vK.w = mod(aK.w + float(gl_InstanceID) * 7.0, 255.0);
      #endif
      vWp = (modelMatrix * wq).xyz; vWn = mat3(modelMatrix) * wn;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <map_fragment>', BODY)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mtl;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(nrm, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += emi;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = max(material.specularColor, vec3(f0));')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n reflectedLight.directDiffuse *= occ; reflectedLight.directSpecular *= occ;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( RE_IndirectSpecular )
        if (glz > 0.02) { // в стёклах отражается город: силуэт домов и земля под небом
          vec3 R = reflect(Vv, nrm); float az = atan(R.x, R.z) * 9.0, e = R.y / max(length(R.xz), 0.05), sk = 0.05 + 0.16 * h1(vec2(floor(az), 3.0)) * step(0.35, h1(vec2(floor(az), 9.0))) + 0.05 * h1(vec2(floor(az * 3.1), 5.0)); float cm = 1.0 - smoothstep(sk - 0.006, sk + 0.006, e); vec3 cr = mix(vec3(0.42, 0.44, 0.45), vec3(0.3, 0.33, 0.28), step(e, 0.03)) * (0.8 + 0.3 * h1(vec2(floor(az * 6.0), floor(e * 90.0)))); radiance = mix(radiance, radiance * cr, cm * glz * 0.85); }
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= 1.0 - 0.52 * uNt; reflectedLight.directDiffuse *= 1.0 - 0.45 * uNt; if (uNt > 0.01) reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(40.0, 0.22, min(uNt * 1.6, 1.0))));   // луна в стёклах — мягкий блик, а не прожектор
        { vec3 lm = texture2D(uLM, (vWp.xz + Nw.xz * 1.6 - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm * diffuseColor.rgb * uNt * 1.5 * exp(-max(vWp.y - gY - 0.2, 0.0) * 0.3) * (0.55 + 0.45 * (1.0 - abs(Nw.y))); }`);
  };
  const pf = !!L.uRf; if (cut || pf) m.defines = { ...m.defines, ...(cut ? { CUT: 1 } : {}), ...(pf ? { PF: 1 } : {}) }; m.customProgramCacheKey = () => (cut ? 'tc-cut' : 'tc-fac') + (pf ? '-pf' : ''); return m;
}
// прозрачное стекло: перила, навесы, козырьки (тот же буфер вершин)
export function glsMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.04, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.2 });
  m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uNt = NT; sh.vertexShader = 'attribute vec4 aC; varying vec4 vC;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC;'); sh.fragmentShader = 'uniform float uNt; varying vec4 vC;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = pow(vC.rgb, vec3(2.2)); diffuseColor.a = vC.a * 0.5;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (uNt > 0.01) reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(40.0, 0.22, min(uNt * 1.6, 1.0))));'); };
  m.customProgramCacheKey = () => 'tc-gls'; return m;
}

// газон: травинки сверху (снято tools/flora), два масштаба против повторов, полосы от косилки, выгоревшие места. Тот же цвет — у травы рядом с камерой
const TURF = `vec3 turf(vec2 p) { vec2 w = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 2.9 + 0.37; return mix(texture(bC, vec3(p / 1.24, 6.0)).rgb, texture(bC, vec3(w, 6.0)).rgb, (0.25 + 0.35 * smoothstep(0.35, 0.65, texture2D(mac, p * 0.021).r)) * smoothstep(0.004, 0.018, min(length(dFdx(p)), length(dFdy(p))))); }`;
export const LAWN = `vec3 lawn(vec2 p, vec3 g) { float mc = texture2D(mac, p * 0.006).r, m2 = texture2D(mac, p * 0.031 + 0.37).r; g *= vec3(1.0, 1.05, 0.95) * mix(0.8, 1.22, mc) * mix(0.82, 1.18, m2) * (0.72 + 0.75 * texture2D(gd, p * 0.11).g) * (0.955 + 0.09 * smoothstep(-0.3, 0.3, sin(dot(p, vec2(0.8, 0.6)) * 2.6))); return mix(g, g * vec3(1.3, 1.08, 0.75), smoothstep(0.55, 0.8, m2) * 0.5); }`;
// ---------- земля ----------
// aK: вид (0 газон, 1 цветник, 2 плитка, 3 асфальт, 4 велодорожка, 5 резина площадки, 6 корт, 7 бордюр, 8 разметка), номер рисунка
export function gndMat(L = LM) {
  const P = PHOTO, m = new THREE.MeshStandardMaterial({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), U = { gd: { value: P.grass_d }, gn: { value: P.grass_n }, cd: { value: P.concrete_d }, cn: { value: P.concrete_n }, mac: { value: TEX.macro }, rdT: RD, bC: BED.tC, bN: BED.tN, uNt: NT, uTm: TM, ...L };
  m.onBeforeCompile = sh => {
    fogHook(sh); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec4 aK; flat varying vec4 vK; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vK = aK; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      \n#define NO_CLM\nuniform sampler2D gd, gn, cd, cn, mac, uLM; uniform highp sampler2DArray bC, bN; uniform vec4 uLMr; uniform float uNt, uTm; flat varying vec4 vK; varying vec3 vWp;
      float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      float gl(float x, float w, float f){ f = max(f, 1e-5); float a = x + 0.5 * (w + f), b = x + 0.5 * (w - f); return clamp((floor(a) * w + min(fract(a), w) - floor(b) * w - min(fract(b), w)) / f, 0.0, 1.0); }
      ${ROADG.replace('uniform sampler2D rdM;', '').replaceAll('rdM', 'mac')}
      ${TURF}
      ${LAWN}
      // плитка a × b м со сдвигом рядов: шов (y) и тон (x)
      vec2 tl(vec2 p, vec2 s, float o, float f){ vec2 q = p / s; q.x += o * floor(q.y); vec2 g = vec2(f) / s; float j = max(gl(q.x, 0.012 / s.x, g.x), gl(q.y, 0.012 / s.y, g.y)); return vec2(mix(0.5, h1(floor(q)), 1.0 - smoothstep(0.3, 1.1, max(g.x, g.y))), j); }`)
      .replace('#include <map_fragment>', `vec2 p = vWp.xz; float f = max(length(dFdx(p)), length(dFdy(p))) * 0.8 + 1e-4, k = vK.x, rgh = 0.88; vec3 alb = vec3(0.5); vec2 nt = vec2(0.0); float mc = texture2D(mac, p * 0.006).r, m2 = texture2D(mac, p * 0.031 + 0.37).r;
        if (k < 0.5) { // газон
          vec2 u = p / 1.24; alb = lawn(p, turf(p)); nt = (texture(bN, vec3(u, 6.0)).xy * 2.0 - 1.0) * vec2(1.0, -1.0) * 0.9; rgh = 0.93; }
        else if (k < 1.5) { vec2 u = p * 0.9; vec3 g = texture2D(gd, u).rgb; float l = dot(g, vec3(0.4, 0.4, 0.2)); alb = mix(vec3(0.028, 0.019, 0.012), vec3(0.12, 0.078, 0.046), clamp(l * 3.0, 0.0, 1.0)) * mix(0.75, 1.2, m2); nt = (texture2D(gn, u).xy * 2.0 - 1.0) * 1.3; rgh = 0.96; }                                  // земля под цветами
        else if (k < 2.5) { float z = vK.y; vec3 a, b; vec2 t; vec3 cq = texture2D(cd, p * 0.21).rgb; float cl = dot(cq, vec3(0.333)) * 2.0; nt = (texture2D(cn, p * 0.35).xy * 2.0 - 1.0) * 0.35;
          if (z < 0.5) { t = tl(p, vec2(0.6, 0.3), 0.5, f); a = vec3(0.5, 0.47, 0.42); b = vec3(0.42, 0.395, 0.35); vec2 r = vec2(p.x * 0.94 + p.y * 0.34, -p.x * 0.34 + p.y * 0.94) / vec2(1.8, 0.9); r.x += 0.5 * mod(floor(r.y), 2.0); vec2 e = abs(fract(r) - 0.5) * vec2(1.8, 0.9); float g = max(f, 0.004), ds = clamp((0.3 - e.x) / g + 0.5, 0.0, 1.0) * clamp((0.075 - e.y) / g + 0.5, 0.0, 1.0); ds = mix(ds, 0.055, smoothstep(0.2, 0.6, f)); a = mix(a, vec3(0.13, 0.12, 0.11), ds * 0.85); b = mix(b, vec3(0.12, 0.11, 0.1), ds * 0.85); }                                  // парк: светлая бетонная плитка
          else if (z < 1.5) { vec2 r = vec2(p.x * 0.996 + p.y * 0.087, -p.x * 0.087 + p.y * 0.996); t = tl(r, vec2(1.2, 0.6), 0.33, f); float s = gl(r.x / 9.6, 0.0625, f / 9.6); a = mix(vec3(0.42, 0.42, 0.415), vec3(0.17, 0.175, 0.18), s); b = a * 0.86; }   // молл: серый гранит с тёмными полосами
          else if (z < 2.5) { vec2 r = vec2(p.x * 0.996 + p.y * 0.087, -p.x * 0.087 + p.y * 0.996); vec2 c = abs(fract(r / 6.0) - 0.5) * 6.0; float br = step(2.55, max(c.x, c.y)); t = tl(br > 0.5 ? r.yx : r, vec2(0.45, 0.45), 0.0, f); a = mix(vec3(0.52, 0.46, 0.37), vec3(0.3, 0.2, 0.15), br * (1.0 - smoothstep(0.3, 2.0, f) * 0.6)); b = a * 0.88; }   // Boulevard: бежевые квадраты с коричневой рамкой
          else if (z < 3.5) { t = tl(p, vec2(0.8, 0.4), 0.5, f); a = vec3(0.4, 0.4, 0.4); b = vec3(0.32, 0.325, 0.33); }
          else if (z < 4.5) { vec2 r = vec2(p.x * 0.996 + p.y * 0.087, -p.x * 0.087 + p.y * 0.996); t = tl(r, vec2(0.9, 0.9), 0.0, f); a = vec3(0.47, 0.45, 0.42); b = vec3(0.41, 0.395, 0.37); }
          else if (z < 5.5) { t = tl(p, vec2(1.0, 0.5), 0.5, f); a = vec3(0.31, 0.31, 0.315); b = vec3(0.25, 0.25, 0.26); }
          else if (z > 8.5) { vec2 r = vec2(p.x * 0.86 + p.y * 0.51, -p.x * 0.51 + p.y * 0.86); float w = gl(r.y / 2.6, 0.34, f / 2.6); t = mix(tl(r, vec2(0.16, 0.13), 0.5, f), tl(r, vec2(0.24, 0.055), 0.5, f), step(0.5, w)); a = mix(vec3(0.4, 0.385, 0.355), vec3(0.4, 0.2, 0.125), w); b = a * 0.68; }   // улочки Портофино: булыжник и полоса кирпича на ребро
          else if (z > 7.5) { t = tl(p.yx, vec2(1.3, 0.62), 0.37, f); a = vec3(0.46, 0.44, 0.405); b = vec3(0.345, 0.335, 0.315); }   // набережная: большие плиты
          else if (z > 6.5) { vec2 r = vec2(p.x * 0.77 + p.y * 0.64, -p.x * 0.64 + p.y * 0.77); vec2 g = abs(fract(r / vec2(6.4, 4.6)) - 0.5) * vec2(6.4, 4.6); float w = clamp(0.5 + (max(g.x - 2.98, g.y - 2.08)) / max(f, 0.01), 0.0, 1.0) * (1.0 - 0.7 * smoothstep(0.4, 2.5, f)); vec2 c = r * 7.6 + 0.35 * vec2(n1(r * 3.0), n1(r * 3.0 + 9.0)); t = mix(tl(c / 7.6, vec2(0.13, 0.13), 0.5, f), tl(r, vec2(0.5, 0.5), 0.0, f), w); a = mix(vec3(0.42, 0.4, 0.37), vec3(0.5, 0.47, 0.42), w); b = a * mix(0.66, 0.88, w); }   // Пьяцетта: мелкий булыжник в раме из плит
          else { t = tl(p.yx, vec2(0.3, 0.3), 0.0, f); a = mix(vec3(0.44, 0.42, 0.39), vec3(0.42, 0.26, 0.2), step(0.5, fract(p.x / 2.4 + 0.1)) * step(0.5, fract(p.y / 2.4)) * 0.6); b = a * 0.85; }
          alb = mix(b, a, t.x) * (1.0 - t.y * 0.42) * mix(1.0, cl, 0.55) * mix(0.86, 1.1, mc); rgh = 0.72; }
        else if (k < 3.5) { roadA(p, p, vec4(0.0, 0.0, 0.0, 1.0)); alb = rdC * 1.15; rgh = rdR; nt = rdN; }
        else if (k < 4.5) { alb = vec3(0.4, 0.075, 0.05) * mix(0.85, 1.15, mc) * (0.9 + 0.2 * h1(floor(p * 50.0)) * (1.0 - smoothstep(0.01, 0.05, f))); rgh = 0.85; }
        else if (k < 5.5) { vec2 q = p * 0.11; float w = n1(q * 1.3 + 3.0) + 0.5 * n1(q * 2.7), s = fract(w * 2.3); alb = s < 0.36 ? vec3(0.03, 0.2, 0.55) : s < 0.62 ? vec3(0.05, 0.42, 0.62) : s < 0.84 ? vec3(0.78, 0.5, 0.05) : vec3(0.62, 0.07, 0.06); alb *= 0.88 + 0.24 * h1(floor(p * 70.0)) * (1.0 - smoothstep(0.01, 0.05, f)); rgh = 0.92; }
        else if (k < 6.5) { alb = vec3(0.04, 0.13, 0.4); rgh = 0.8; } else if (k < 7.5) { alb = vec3(0.46, 0.45, 0.43) * mix(0.85, 1.1, m2); rgh = 0.8; } else { alb = vec3(0.68) * mix(0.75, 1.0, m2); rgh = 0.7; }
        float ff = 1.0 - smoothstep(0.02, 0.09, f); nt *= ff; diffuseColor.rgb = alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(nt.x, 1.0, nt.y)), 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= 1.0 + (vK.x < 1.5 ? 1.7 : vK.x < 2.5 ? -0.42 : -0.25) * uNt; reflectedLight.directDiffuse *= 1.0 + (vK.x < 1.5 ? 0.9 : vK.x < 2.5 ? -0.3 : 0.0) * uNt; { vec3 lm = texture2D(uLM, (vWp.xz - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm * diffuseColor.rgb * uNt * 2.3; }`);
  };
  m.customProgramCacheKey = () => 'tc-gnd'; return m;
}

// ---------- вода озера и фонтанов: рябь, отражение неба и берегов, светлое дно у берега ----------
export function watMat(nrm, L = LM, o = {}) {   // o: at, dp — цвет у берега и в глубине
  const m = new THREE.MeshStandardMaterial({ color: 0x0f4a55, roughness: 0.05, metalness: 0, normalMap: nrm, envMapIntensity: 1.15 });
  m.onBeforeCompile = sh => {
    fogHook(sh); Object.assign(sh.uniforms, { uTm: TM, uNt: NT, ...L });
    sh.vertexShader = 'attribute vec2 aW; varying vec2 vW2; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW2 = aW; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n uniform float uTm, uNt; \n#define NO_CLM\nuniform sampler2D uLM; uniform vec4 uLMr; varying vec2 vW2; varying vec3 vWp;')
      .replace('#include <map_fragment>', `float e = smoothstep(0.0, 6.0, vW2.x); vec3 dp = mix(vec3(${o.at || '0.045, 0.13, 0.125'}), vec3(${o.dp || '0.007, 0.038, 0.046'}), e); float g = max(gl2(vWp.x), gl2(vWp.z)) * (1.0 - e); diffuseColor.rgb = dp * (1.0 - g * 0.25);`)
      .replace('#include <common>', '#include <common>\n float gl2(float x){ float q = abs(fract(x) - 0.5); return smoothstep(0.46, 0.5, q); }')
      .replace('#include <normal_fragment_maps>', `vec3 mn = (texture2D(normalMap, vWp.xz * 0.11 + uTm * vec2(0.02, 0.013)).xyz * 2.0 - 1.0) + (texture2D(normalMap, vWp.xz * 0.037 - uTm * vec2(0.012, 0.017)).xyz * 2.0 - 1.0); normal = normalize((viewMatrix * vec4(normalize(vec3(mn.x * 0.11, 1.0, mn.y * 0.11)), 0.0)).xyz);`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = vec3(0.035);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 lm = texture2D(uLM, (vWp.xz - uLMr.xy) * uLMr.zw).rgb; reflectedLight.indirectDiffuse += lm * vec3(0.03, 0.12, 0.16) * uNt * 1.5; }`);
  };
  m.customProgramCacheKey = () => 'tc-wat' + (o.at || ''); return m;
}
