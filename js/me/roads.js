// Конструктор карты — дороги. Граф: узлы и прямые отрезки; профиль идёт по рельефу (сглажен, над водой — мост
// с пандусами). Узел с двумя дорогами одного типа — поворот дугой; с тремя и больше — перекрёсток: асфальт,
// скруглённые бордюры, тротуары за углом, зебры, стоп-линии, светофоры; с одной — тупик с разворотом.
// Разметка, фонари (и свет от них на асфальте ночью), мосты с парапетами и опорами. Под дорогами рельеф
// срезается и подсыпается (полосы и круги для рельефа).
import { lawnMat } from '../grass.js';
import * as THREE from 'three';
import { PropLayer, PROP } from './props.js';
import { Signals } from './signals.js';
import { tiles, slim, LQ, lodOk } from './lod.js';
import { TEX, PHOTO, normalFrom } from '../textures.js';
import { fogHook } from '../sky.js';
import { LAMP, NIGHT } from '../road.js';
import { Pole, dark } from './poles.js';
import { CityLight } from './citylight.js';
import { bufGeo } from './models.js';
import { TUN, Tunnels, dive, classify } from './tunnel.js';
import { buildBridge, rise, BGAP } from './bridge.js';
import { chainMarks, junctionMarks, signMarks, lanesOf } from './marks.js';
import { ROADG, roadU } from '../roadtex.js';
import { clamp, lerp, sst } from './common.js';

export const RT = {
  street: { name: 'Улица', cw: 3.6, med: 0, sw: 3, sh: 0, R: 6, bend: 16, lamp: 30, lamps: true, city: true },
  avenue: { name: 'Проспект', cw: 7, med: 1.6, sw: 4, sh: 0, R: 8, bend: 26, lamp: 32, lamps: true, city: true },
  road: { name: 'Дорога', cw: 3.75, med: 0, sw: 0, sh: 1.4, R: 10, bend: 45, lamp: 40, lamps: false },
  hwy: { name: 'Автострада', cw: 11.25, med: 1.6, sw: 0, sh: 2.6, R: 18, bend: 140, lamp: 44, lamps: true },
  dirt: { name: 'Грунтовка', cw: 2.6, med: 0, sw: 0, sh: 0, R: 7, bend: 14, lamp: 0, lamps: false, dirt: true },
  // только для карты Ташкент-Сити (в конструкторе не предлагаются): улица в 4 полосы без разделителя и широкий проспект по 3 полосы в сторону
  st4: { name: 'Улица, 4 полосы', cw: 7, med: 0, sw: 3, sh: 0, R: 8, bend: 22, lamp: 30, lamps: true, city: true, hid: true },
  bul: { name: 'Широкий проспект', cw: 10.5, med: 2.2, sw: 4, sh: 0, R: 12, bend: 46, lamp: 32, lamps: true, city: true, hid: true },
  drag: { name: 'Драг-полоса', cw: 6, med: 0, sw: 0, sh: 2.4, R: 10, bend: 60, lamp: 44, lamps: true, drag: true },   // прямая для гонок: поток сюда не заезжает
};
for (const t of Object.values(RT)) { t.hwC = t.med + t.cw; t.hwO = t.hwC + Math.max(t.sw, t.sh); t.lift = t.sw > 0 ? 0.1 : -0.05; }
const SMOOTH = { drag: 8, hwy: 10, road: 5, avenue: 4, bul: 4, st4: 3, street: 3, dirt: 3 };
const SIGNS = new Set(['c_stop', 's_stop', 's_kids', 's_zebra', 's_bump']), WHITE = [255, 255, 255], CURB = [222, 216, 204], POLE = [40, 43, 46];

// светофоры: зелёный 10.5 с, жёлтый 2.7 с, секунда — всем красный; у каждого перекрёстка свой сдвиг. 2 — зелёный, 1 — жёлтый, 0 — красный
const sigOff = (grp, id) => grp + (id * 0.37) % 2;
export { sigOff };
export const sigState = (t, grp, id) => { const q = (((t + sigOff(grp, id) * 14) % 28) + 28) % 28; return q < 10.5 ? 2 : q < 13.2 ? 1 : 0; };

// ---------- сборщик геометрии ----------
class GB {
  constructor(extra) { this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; this.X = extra ? [] : null; this.xs = extra || 0; this.n = 0; }
  v(x, y, z, nx, ny, nz, u, w, c = WHITE, x4) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.U.push(u, w); this.C.push(c[0], c[1], c[2]); if (this.X) for (let i = 0; i < this.xs; i++) this.X.push(x4 ? x4[i] : 0); return this.n++; }
  // треугольник лицом к нормали (nx, ny, nz): порядок вершин проверяется
  t(a, b, c, nx, ny, nz) {
    if (nx !== undefined) { const P = this.P, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
      if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz < 0) { this.I.push(a, c, b); return; } }
    this.I.push(a, b, c);
  }
  // четырёхугольник p0..p3 (по кругу) лицом к нормали
  q(p0, p1, p2, p3, n, uv, c, x4) {
    const a = this.v(...p0, ...n, uv[0], uv[1], c, x4), b = this.v(...p1, ...n, uv[2], uv[3], c, x4), d = this.v(...p2, ...n, uv[4], uv[5], c, x4), e = this.v(...p3, ...n, uv[6], uv[7], c, x4);
    this.t(a, b, d, ...n); this.t(a, d, e, ...n);
  }
  geo(name) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.C), 3, true));
    if (this.X) g.setAttribute(name, new THREE.Float32BufferAttribute(this.X, this.xs));
    g.setIndex(this.n > 65000 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingSphere(); return g;
  }
}
// лента вдоль пути: рельсы (u0, y0) и (u1, y1) — смещение вбок и вверх; нормаль — (рельс1 − рельс0) × направление
export function rib(B, path, u0, y0, u1, y1, o = {}) {
  const us = o.us || 4, c = o.c || WHITE, k0 = o.k0 || 0, k1 = o.k1 ?? path.length - 1;
  let flip = null;
  for (let k = k0; k <= k1; k++) {
    const p = path[k], nx = -p.dz, nz = p.dx, ya = p.y + y0, yb = p.y + y1;
    const ax = p.x + nx * u0, az = p.z + nz * u0, bx = p.x + nx * u1, bz = p.z + nz * u1;
    const ex = bx - ax, ey = yb - ya, ez = bz - az, dl = Math.hypot(1, p.dy || 0), dx = p.dx / dl, dy = (p.dy || 0) / dl, dz = p.dz / dl;
    let qx = ey * dz - ez * dy, qy = ez * dx - ex * dz, qz = ex * dy - ey * dx; const l = Math.hypot(qx, qy, qz) || 1; qx /= l; qy /= l; qz /= l;
    if (o.f !== undefined) { const D = o.f === 'u' ? [0, 1, 0] : o.f === 'd' ? [0, -1, 0] : [nx * o.f, 0, nz * o.f]; if (qx * D[0] + qy * D[1] + qz * D[2] < 0) { qx = -qx; qy = -qy; qz = -qz; } }
    const va = o.v0 ?? (o.vy ? ya : u0) / us, vb = o.v1 ?? (o.vy ? yb : u1) / us, su = (o.world ? null : p.s / us), L = o.lamp && [p.s + (o.so || 0) - o.lamp[0] / 2, u0, o.lamp[0], o.lamp[1]], U = o.uvc;
    const a = B.v(ax, ya, az, qx, qy, qz, U ? U[0] : o.world ? ax / us : su, U ? U[1] : o.world ? az / us : va, c, L);
    const b = B.v(bx, yb, bz, qx, qy, qz, U ? U[0] : o.world ? bx / us : su, U ? U[1] : o.world ? bz / us : vb, c, L && [L[0], u1, L[2], L[3]]);
    if (k > k0) {
      if (flip === null) { const P = B.P, i = a - 2, j = b - 2; const ux = P[j * 3] - P[i * 3], uy = P[j * 3 + 1] - P[i * 3 + 1], uz = P[j * 3 + 2] - P[i * 3 + 2], vx = P[a * 3] - P[i * 3], vy = P[a * 3 + 1] - P[i * 3 + 1], vz = P[a * 3 + 2] - P[i * 3 + 2];
        flip = (uy * vz - uz * vy) * qx + (uz * vx - ux * vz) * qy + (ux * vy - uy * vx) * qz < 0; }
      if (flip) { B.I.push(a - 2, a, b - 2, a, b, b - 2); } else { B.I.push(a - 2, b - 2, a, a, b - 2, b); }
    }
  }
}
// точка пути на расстоянии s от начала
export function at(path, s) {
  let k = 0; while (k < path.length - 2 && path[k + 1].s < s) k++;
  const a = path[k], b = path[k + 1] || a, f = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0;
  return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), y: lerp(a.y, b.y, f), dx: a.dx + (b.dx - a.dx) * f, dz: a.dz + (b.dz - a.dz) * f, dy: a.dy || 0, s, lm: a.lm, br: a.br };
}
// отрезок пути [s0, s1] со всеми точками внутри (штрихи и полосы повторяют изгибы и перегибы дороги)
const piece = (path, s0, s1) => { const out = [at(path, s0)]; for (const p of path) if (p.s > s0 + 0.05 && p.s < s1 - 0.05) out.push(p); out.push(at(path, s1));
  for (const q of [out[0], out[out.length - 1]]) { const l = Math.hypot(q.dx, q.dz) || 1; q.dx /= l; q.dz /= l; } return out; };
function segX(A, B, P, Q) {
  const rx = B.x - A.x, rz = B.z - A.z, sx = Q.x - P.x, sz = Q.z - P.z, d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) return null;
  const qx = P.x - A.x, qz = P.z - A.z, s = (qx * sz - qz * sx) / d, u = (qx * rz - qz * rx) / d;
  if (s <= 0 || s >= 1 || u <= 0 || u >= 1) return null;
  return { s, u, x: A.x + rx * s, z: A.z + rz * s };
}
// ящик: центр, ось a (горизонтальная, единичная), полуразмеры вдоль a, вверх, вдоль b = a × вверх
export function box(B, cx, cy, cz, ax, az, ha, hh, hb, c) {
  const bx = -az, bz = ax, P = (sa, sy, sb) => [cx + ax * ha * sa + bx * hb * sb, cy + hh * sy, cz + az * ha * sa + bz * hb * sb];
  const uv = [0, 0, 1, 0, 1, 1, 0, 1];
  B.q(P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), [0, 1, 0], uv, c);
  B.q(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [0, -1, 0], uv, c);
  B.q(P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1), [ax, 0, az], uv, c);
  B.q(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), [-ax, 0, -az], uv, c);
  B.q(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [bx, 0, bz], uv, c);
  B.q(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), [-bx, 0, -bz], uv, c);
}

// ---------- материалы ----------
// кладка из тёсаных блоков (каменный мост): 5 м на плитку, 10 рядов
function stoneTex(an) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); let sd = 4211; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#8d8271'; g.fillRect(0, 0, S, S); const H = S / 10;
  for (let r = 0; r < 10; r++) { const n = 5, w = S / n, o = r & 1 ? w / 2 : 0; for (let i = 0; i <= n; i++) { const v = 0.86 + ((i % n) * 7 + r * 13) % 11 / 11 * 0.2, x = i * w - o + 2, y = r * H + 2; g.fillStyle = `rgb(${190 * v | 0},${177 * v | 0},${152 * v | 0})`; g.fillRect(x, y, w - 4, H - 4);
    g.fillStyle = 'rgba(255,248,230,0.22)'; g.fillRect(x, y, w - 4, 3); g.fillStyle = 'rgba(50,40,28,0.22)'; g.fillRect(x, y + H - 8, w - 4, 4); } }
  for (let k = 0; k < 5000; k++) { g.fillStyle = rnd() < 0.5 ? 'rgba(60,50,38,0.12)' : 'rgba(255,250,236,0.12)'; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 4, 1 + rnd() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; return t;
}
// краска на асфальте: чуть вытерта колёсами и временем, ночью подсвечена лампами так же, как и всё вокруг
function paintMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xeeeee8, vertexColors: true, roughness: 0.66, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => {
    fogHook(sh); roadU(sh);
    sh.vertexShader = 'varying vec2 vWxz;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWxz = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = 'uniform sampler2D rdM; uniform highp sampler2DArray rdT; varying vec2 vWxz;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { float a = texture2D(rdM, vWxz * 0.11).r, b = texture2D(rdM, vWxz * 0.73 + 0.4).r, c = texture2D(rdM, vWxz * 0.013 + 0.7).r, g = texture(rdT, vec3(vWxz / 1.9, 0.0)).r - 0.5, k = texture(rdT, vec3(vWxz.yx / 9.0, 1.0)).r;
          float w = smoothstep(0.42, 0.66, a * 0.5 + b * 0.4 + (c - 0.5) * 0.45 + g * 0.8); w = max(w * 0.5, smoothstep(0.2, 0.6, k) * smoothstep(0.4, 0.6, c) * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.86, 1.0, b) * (1.0 + g * 0.35), vec3(0.066, 0.0665, 0.068) * (1.0 + g), w); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.25));');   // разметка не слепит в свете фар
  };
  m.customProgramCacheKey = () => 'med-paint'; return m;
}
// щебень обочин: с пылью у асфальта и пятнами по длине, чтобы рисунок не повторялся
function gravelMat(map, normalMap) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.95, vertexColors: false });
  m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.macroMap = { value: TEX.macro };
    sh.vertexShader = 'varying vec2 vWxz;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWxz = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = 'uniform sampler2D macroMap; varying vec2 vWxz;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { float a = texture2D(macroMap, vWxz * 0.031).r, b = texture2D(macroMap, vWxz * 0.23 + 0.3).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.145), smoothstep(0.5, 0.85, a * 0.6 + b * 0.5) * 0.55) * mix(0.82, 1.12, a); }`); };
  m.customProgramCacheKey = () => 'med-gravel'; return m;
}
// полотно: живой асфальт (roadtex.js) в осях дороги; uv — ось полос, число полос и «город» одним числом + ширина полосы (0 — перекрёсток)
export const LN = (R, x) => x ? [R ? 1000 : 0, 0] : [(R.city ? 1000 : 0) + lanesOf(R) * 100 + R.med, R.cw / lanesOf(R)];
function roadMat(key) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  m.onBeforeCompile = sh => {
    fogHook(sh); roadU(sh); sh.uniforms.uLamp = LAMP;
    sh.vertexShader = 'attribute vec4 aLamp; varying vec4 vLamp; varying vec2 vWxz; flat varying vec4 vLn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLamp = aLamp; vWxz = (modelMatrix * vec4(position, 1.0)).xz; { float c = step(999.5, uv.x), n = floor((uv.x - c * 1000.0 + 0.01) / 100.0); vLn = vec4(uv.x - c * 1000.0 - n * 100.0, uv.y, n, c); }');
    sh.fragmentShader = `#define NO_CLM
 uniform float uLamp; varying vec4 vLamp; varying vec2 vWxz; flat varying vec4 vLn;
      ${ROADG}
      float lampE(float s, float u, float sp, float lo) {
        if (sp < 1.0 || uLamp < 0.001) return 0.0;
        float k0 = floor(s / sp + 0.5), E = 0.0;
        for (int i = -2; i <= 2; i++) { float dx = s - (k0 + float(i)) * sp; for (int j = 0; j < 2; j++) { float du = u - (j == 0 ? -lo : lo); float d2 = dx * dx + du * du + 81.0; E += 900.0 / (d2 * sqrt(d2)); } }
        return E * uLamp;
      }
      ` + sh.fragmentShader
      .replace('#include <map_fragment>', 'roadA(vWxz, vLamp.xy, vLn); diffuseColor.rgb = rdC;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rdR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rdN.x, 0.0, rdN.y, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.3));
        { float E = uCLr.w > 0.001 ? cityE(cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, 1.0) : lampE(vLamp.x, vLamp.y, vLamp.z, vLamp.w); vec3 lc = vec3(1.0, 0.8, 0.55) * E;
          reflectedLight.directDiffuse += diffuseColor.rgb * lc * (uCLr.w > 0.001 ? 1.05 : 1.5); reflectedLight.directSpecular += lc * pow(1.0 - roughnessFactor, 2.0) * 0.8; }`);
  };
  m.customProgramCacheKey = () => 'med-road-' + key;
  return m;
}

// флаги участка: { tun } — туннель, { bs, bh } — мост: вид и высота (true — просто туннель), { z } — улица Ташкент-Сити (2 — вдоль неё стоят машины)
const XF = v => v && typeof v === 'object' ? v : { tun: !!v };

// квартал Mirabad Avenue: своя уличная мебель
export const inMir = (m, x, z) => !!m && Math.abs(x - m.c[0] + 65) < 200 && Math.abs(z - m.c[1]) < 285;
export class EdRoads {
  constructor(ed) {
    this.ed = ed; this.nodes = new Map(); this.edges = new Map(); this.nid = 1; this.eid = 1;
    this.group = new THREE.Group(); this.meshes = []; this.signM = []; this.corr = new Map(); this.dirty = true; this.SIGT = { value: 0 };
    const an = Math.min(16, ed.renderer.capabilities.getMaxAnisotropy()), ph = n => PHOTO[n + '_d'] || null, pn = n => PHOTO[n + '_n'] || null;
    this.M = {
      asph: roadMat('a'),
      dirt: new THREE.MeshStandardMaterial({ map: ph('dryground'), normalMap: pn('dryground'), color: 0xd8c4a4, roughness: 0.97 }),
      mark: paintMat(),
      grass: lawnMat(),
      gravel: gravelMat(ph('gravel') || ph('rocks'), pn('gravel') || pn('rocks')),
      conc: new THREE.MeshStandardMaterial({ map: ph('concrete'), normalMap: pn('concrete'), color: 0xe8e4dc, roughness: 0.9 }),
      pole: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 }),
      steel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 }),
      stone: new THREE.MeshStandardMaterial({ map: stoneTex(an), normalMap: pn('concrete'), color: 0xffffff, roughness: 0.94 }),
    };
    for (const m of [this.M.grass, this.M.gravel, this.M.conc, this.M.dirt, this.M.stone]) for (const t of [m.map, m.normalMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    this.bm = ed.objs.M; this.W = ed.objs.W; this.CH = []; this.tun = new Tunnels(ed, this.M.conc); this.lampL = new PropLayer(ed); this.group.add(this.lampL.group); this.sig = new Signals(ed, this.SIGT); this.group.add(this.sig.group); this.group.add(this.tun.group); this.light = new CityLight(); this.group.add(this.light.pts);
  }
  // два светофора с короткой улицей между ними переключаются вместе — иначе перемычка запирается
  twins() { if (!this.ed.tc) return; for (const n of this.nodes.values()) n.sid = n.id; for (const c of this.CH) { if (!c.z) continue; const a = this.nodes.get(c.na), b = this.nodes.get(c.nb); if (!a?.tl || !b?.tl || a === b || Math.hypot(a.x - b.x, a.z - b.z) > 110) continue; a.sid = b.sid = Math.min(a.sid, b.sid); } }
  // светофоры на перекрёстках и те, что поставлены предметом (они работают вместе с ближайшим перекрёстком)
  signals(e, w) {
    if (this.sigDirty) { this.sigDirty = false; const L = this.sigL.slice(), id = o => o.i % 97;
      for (const o of this.ed.objs.list.values()) { if (o.k !== 'd_tlight') continue; let b = null, bd = 45; for (const n of this.nodes.values()) if (n.tl && n.L?.length >= 3) { const d = Math.hypot(n.x - o.x, n.z - o.z); if (d < bd) { bd = d; b = n; } }
        let so = id(o) * 0.37 % 2; if (b) { let g = 0, m = -1; for (const l of b.L) { const q = Math.abs(l.dx * Math.sin(o.r) + l.dz * Math.cos(o.r)); if (q > m) { m = q; g = l.grp || 0; } } so = sigOff(g, b.id); } L.push({ x: o.x, y: o.y, z: o.z, r: o.r, so }); }
      this.sig.set(L); }
    // фонари улиц: одиночные, рука над дорогой; у Mirabad Avenue — свои, как там
    { const m = this.ed.tc?.d?.mir || null; if (m !== this.mirD) { this.mirD = m; this.lampDirty = true; } }
    if (this.lampDirty && this.ed.road.propKit()) { this.lampDirty = false; this.lampI = (this.lampPts || []).map(([x, z, y, fx, fz, big]) => { const own = inMir(this.mirD, x, z); return { k: own ? 'd_lampM' : 'd_lamp1', x, y, z, r: Math.atan2(fx, fz), sc: own ? (big ? 1 : 0.74) : big || 0.94 }; }); this.lampL.set(this.lampI.filter((_, i) => !this.PL?.[i]?.down)); this.lightDirty = true; }
    this.glow(); this.light.tick(NIGHT.value, this.ed.renderer.domElement.height, this.ed.scene.fog?.far || 3000);
    if (this.markDirty) { this.markDirty = false; this.signPaint(); }
    this.ed.ter.view(e);
    this.lodSwap(e);
    for (const m of this.meshes) if (m.far) m.visible = m.geometry.boundingSphere.center.distanceTo(e) < m.far * LQ.k;   // разметка и бордюры вдали мельче точки экрана
    this.lampL.refresh(e.x, e.y, e.z, w); this.sig.refresh(e, w);
  }
  // полотно вдали — та же дорога из длинных кусков: сетка через каждые пару метров там не видна
  lodSwap(e) {
    let k = lodOk() && (this.lk = (this.lk || 0) + 1) % 3 === 0 ? 1 : 0; for (const m of this.meshes) { const g = m.g0 || m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere, d = Math.hypot(s.center.x - e.x, s.center.z - e.z) - s.radius, far = d > (m.g1 && m.geometry === m.g1 ? 290 : 320) * LQ.k; if (!far) { if (m.g0) m.geometry = m.g0; continue; }
      if (m.g1 === undefined) { if (!k || !g.index) continue; k--; this.farTile(m); } if (m.g1) m.geometry = m.g1; }
  }
  farTile(m) {
    const g = m.geometry, P = g.attributes.position, L = g.attributes.aLamp; m.g0 = g; m.g1 = null; if (g.index.count < 1500 || P.isInterleavedBufferAttribute || !P.array) return; const I = slim(g.index.array, P.array, { err: 0.12, col: L?.itemSize <= 4 ? L.array : null, cs: L?.itemSize || 1, cw: 0.15 }); if (I.length > g.index.count * 0.8) return;
    const o = m.g1 = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(new THREE.BufferAttribute(I, 1)); o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere;
  }
  async ready() { let q = performance.now(); for (const m of this.meshes) if (m.g1 === undefined && m.geometry.index) { this.farTile(m); if (performance.now() - q > 60) { await new Promise(r => setTimeout(r)); q = performance.now(); } } }
  // столбы, которые можно сбить: фонари улиц, фонари и светофоры предметом, светофоры перекрёстков
  poles() {
    if (this.plF !== this.lampPts) { this.plF = this.lampPts; this.PL = []; } const ed = this.ed, off = L => L && L.map(([g, m]) => [g, dark(m)]), cut = (x, z, R) => on => this.light.cut(x, z, R, on), W = this.PO ||= new WeakMap();
    return {
      lamp: i => { const [x, z, y, fx, fz] = this.lampPts[i], X = ed.tc?.lampX?.get(x + '|' + z); return this.PL[i] ||= new Pole(inMir(ed.tc?.d?.mir, x, z) ? 'd_lampM' : 'd_lamp1', x, y, z, Math.atan2(fx, fz), () => { const o = this.lampI?.[i], k = o && this.lampL.get(o); return k ? [...off(k.parts), ...(X ? X.parts : [])] : null; }, h => { const o = this.lampI[i]; if (h) this.lampL.drop(o); else this.lampL.put(o); X?.hide(h); }, cut(x, z, 3.6)); },
      obj: o => { let p = W.get(o); if (p && p.x === o.x && p.z === o.z && p.r === o.r) return p; p = new Pole(o.k, o.x, o.y, o.z, o.r, () => off(ed.objs.props.get(o)?.parts), h => { if (h) ed.objs.props.drop(o); else ed.objs.props.put(o); }, cut(o.x, o.z, /^d_/.test(o.k) ? 3.6 : 0.6)); W.set(o, p); return p; } };
  }
  // лампы города: фонари улиц и поставленные предметом (двойной и старинный). Карта света пересчитывается, только если что-то поменялось
  glow() {
    const O = []; for (const o of this.ed.objs.list.values()) if (/^d_lamp/.test(o.k) || o.k === 'c_lamp') O.push(o); if (!this.lightDirty && O.length === this.lightN) return; this.lightDirty = false; this.lightN = O.length;
    const L = [], two = (x, y, z, dx, dz) => { for (const s of [-2.9, 2.9]) L.push([x + dx * s, y, z + dz * s, 10.7, 1.35, 34, 1.5]); };
    // одиночный: один плафон над дорогой; мирабадский — ещё маленький к тротуару
    const one = o => { const s = o.sc || 1, dx = Math.sin(o.r), dz = Math.cos(o.r), M = o.k === 'd_lampM', a = (M ? 2.62 : 2.52) * s, h = (M ? 9.68 : 8.32) * s; L.push([o.x + dx * a, o.y, o.z + dz * a, h, 2.3, 36, 1.5]); if (M) L.push([o.x - dx * 1.08 * s, o.y, o.z - dz * 1.08 * s, 7.4 * s, 0.5, 16, 0.7]); };
    for (const o of this.lampI || []) one(o); for (const o of O) if (o.k === 'd_lamp') two(o.x, o.y, o.z, Math.sin(o.r), Math.cos(o.r)); else if (o.k === 'c_lamp') L.push([o.x, o.y, o.z, 3.9, 0.9, 15, 0.9]); else one(o); this.light.set(L);
  }
  // разметка, которая зависит от знаков и предметов: цифры скорости, «СТОП», остановки, зебры, места стоянки. Меняется вместе с ними
  signPaint() {
    const L = [], tc = this.ed.tc, V = PROP.s_speed.vals; for (const o of this.ed.objs.list.values()) { const k = o.k; if (k === 's_speed') L.push({ k, x: o.x, y: o.y, z: o.z, r: o.r, n: V[(o.v || 0) % V.length] }); else if (SIGNS.has(k)) L.push({ k, x: o.x, y: o.y, z: o.z, r: o.r }); else if (tc && k.startsWith('m_') && tc.has(o.x, o.z)) L.push({ k: 'car', x: o.x, y: o.y, z: o.z, r: o.r }); }
    const key = this.CH.length + JSON.stringify(L); if (key === this.signKey && this.signV === this.meshes) return; this.signKey = key; this.signV = this.meshes;
    for (const m of this.signM) { this.group.remove(m); m.geometry.dispose(); } this.signM = []; const M = new GB(); signMarks(M, this, L, tc ? { gate: (x, z) => tc.cls(x, z) === 4 } : {}); const g0 = M.geo(); if (!g0) return;
    for (const g of tiles(g0, 1600)) { const m = new THREE.Mesh(g, this.M.mark); m.receiveShadow = true; m.castShadow = m.matrixAutoUpdate = false; this.group.add(m); this.signM.push(m); }
  }
  // ---------- граф ----------
  addNode(x, z, id) { const n = { id: id ?? this.nid++, x, z, tl: false }; this.nid = Math.max(this.nid, n.id + 1); this.nodes.set(n.id, n); this.dirty = true; return n; }
  addEdge(a, b, t, lamps, id, tun) {
    if (a === b) return null;
    for (const e of this.edges.values()) if ((e.a === a && e.b === b) || (e.a === b && e.b === a)) return null;
    const e = { id: id ?? this.eid++, a, b, t, lamps: lamps ?? RT[t].lamps, tun: !!XF(tun).tun, bs: XF(tun).bs || 0, bh: XF(tun).bh || 7, z: XF(tun).z || 0 }; this.eid = Math.max(this.eid, e.id + 1); this.edges.set(e.id, e); this.dirty = true; return e;
  }
  deg(id) { let k = 0; for (const e of this.edges.values()) if (e.a === id || e.b === id) k++; return k; }
  nearestNode(x, z, r, skip) { let best = null, bd = r; for (const n of this.nodes.values()) { if (n.id === skip) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } } return best; }
  nearestEdge(x, z, r) {
    let best = null, bd = r;
    for (const e of this.edges.values()) { const A = this.nodes.get(e.a), B = this.nodes.get(e.b), dx = B.x - A.x, dz = B.z - A.z, l2 = dx * dx + dz * dz || 1, t = clamp(((x - A.x) * dx + (z - A.z) * dz) / l2, 0, 1), px = A.x + dx * t, pz = A.z + dz * t, d = Math.hypot(px - x, pz - z) - RT[e.t].hwC;
      if (d < bd) { bd = d; best = { e, t, x: px, z: pz, d, len: Math.sqrt(l2) }; } }
    return best;
  }
  splitEdge(e, x, z) { const n = this.addNode(x, z); this.edges.delete(e.id); this.addEdge(e.a, n.id, e.t, e.lamps, undefined, e); this.addEdge(n.id, e.b, e.t, e.lamps, undefined, e); return n; }
  // точка привязки: узел рядом, точка на дороге (дорога разрезается), иначе новый узел
  snap(x, z, r, make = true) {
    const n = this.nearestNode(x, z, r); if (n) return n;
    const q = this.nearestEdge(x, z, r * 0.5);
    if (q) { const A = this.nodes.get(q.e.a), B = this.nodes.get(q.e.b); if (q.t * q.len < 5) return A; if ((1 - q.t) * q.len < 5) return B; return make ? this.splitEdge(q.e, q.x, q.z) : { x: q.x, z: q.z }; }
    return make ? this.addNode(x, z) : null;
  }
  // соединить узлы a и b; пересечённые дороги разрезаются — на пересечениях перекрёстки
  // (туннель проходит под другими дорогами, мост — над ними, без перекрёстка)
  link(a, b, t, tun) { const D = this.junc3(), out = this.link0(a, b, t, tun); this.lightsAll(n => !D.has(n.id)); return out; }   // новый перекрёсток — сразу со светофором
  junc3() { const k = new Map(), D = new Set(); for (const e of this.edges.values()) for (const id of [e.a, e.b]) { const q = (k.get(id) || 0) + 1; k.set(id, q); if (q === 3) D.add(id); } return D; }
  link0(a, b, t, tun) {
    const over = XF(tun).tun || XF(tun).bs;
    const A = this.nodes.get(a), B = this.nodes.get(b), len = Math.hypot(B.x - A.x, B.z - A.z), hits = [], out = [];
    if (len < 2) return out;
    for (const e of this.edges.values()) { if (over || e.tun || e.bs || e.a === a || e.b === a || e.a === b || e.b === b) continue; const h = segX(A, B, this.nodes.get(e.a), this.nodes.get(e.b)); if (h) hits.push({ e, ...h }); }
    hits.sort((p, q) => p.s - q.s);
    const chain = [a];
    for (const h of hits) {
      if (h.s * len < 4 || (1 - h.s) * len < 4 || !this.edges.has(h.e.id)) continue;
      let n = this.nearestNode(h.x, h.z, 4);
      if (!n) { const P = this.nodes.get(h.e.a), Q = this.nodes.get(h.e.b), el = Math.hypot(Q.x - P.x, Q.z - P.z); n = h.u * el < 4 ? P : (1 - h.u) * el < 4 ? Q : this.splitEdge(h.e, h.x, h.z); }
      if (n.id !== a && n.id !== b && chain[chain.length - 1] !== n.id) chain.push(n.id);
    }
    chain.push(b);
    for (let i = 0; i + 1 < chain.length; i++) { const e = this.addEdge(chain[i], chain[i + 1], t, undefined, undefined, tun); if (e) out.push(e); }
    return out;
  }
  // линия пальцем → дорога: сглаживаем дрожание, оставляем только нужные точки; к старым дорогам прилипают концы
  // (и середина, если линия идёт прямо по дороге), друг к другу точки линии не прилипают
  addRoad(pts, t, r, tun) {
    const R = RT[t], over = XF(tun).tun || XF(tun).bs, old = new Set(this.nodes.keys()); let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const L = tidy(pts, clamp(R.hwO * 0.3, 1.5, 4), clamp(R.bend * 0.9, 16, 70)), ids = [], near = over ? 0 : Math.min(r, R.hwC + 3);
    L.forEach(([x, z], i) => {
      const end = i === 0 || i === L.length - 1, d = end ? r : near; let n = null, bd = d;
      for (const m of this.nodes.values()) { if (!old.has(m.id) && !(i === L.length - 1 && L.length > 3 && m.id === ids[0] && len > r * 3)) continue; const q = Math.hypot(m.x - x, m.z - z); if (q < bd) { bd = q; n = m; } }
      if (!n && (end || !over)) { const q = this.nearestEdge(x, z, end ? r * 0.5 : 0);
        if (q) { const A = this.nodes.get(q.e.a), B = this.nodes.get(q.e.b); n = q.t * q.len < 5 ? A : (1 - q.t) * q.len < 5 ? B : this.splitEdge(q.e, q.x, q.z); old.add(n.id); } }
      if (!n) n = this.addNode(x, z);
      if (ids[ids.length - 1] !== n.id) ids.push(n.id);
    });
    const out = []; for (let i = 0; i + 1 < ids.length; i++) out.push(...this.link(ids[i], ids[i + 1], t, tun));
    this.prune(); return out;
  }
  // кисть «удалить»: вырезать из дорог всё, что внутри круга; вернуть true, если что-то удалено. before() — перед первым удалением
  // Туннель и мост — цельные: туннель убирается, если задет вход, мост до 500 м — если задета любая часть
  eraseCircle(x, z, r, before) {
    let hit = false; const N = this.nodes, go = () => { if (!hit) { hit = true; before(); } }, near = (p, q) => (p.x - x) ** 2 + (p.z - z) ** 2 < q * q, whole = new Set(), kept = new Set(); for (const e of this.edges.values()) if (e.z) kept.add(e);   // улицы Ташкент-Сити кисть не стирает
    for (const c of this.CH) { const q = r + RT[c.t].hwC; let runs = null;
      if (c.cov && c.edges.some(e => e.tun)) { const T = c.edges.filter(e => e.tun); if (c.p.some(p => p.tn && p.tu !== 2 && near(p, q))) T.forEach(e => whole.add(e)); else T.forEach(e => kept.add(e)); }
      if (c.edges.some(e => e.bs) && c.p.some(p => p.bs && near(p, q))) { runs = []; for (const e of c.edges) { if (!e.bs) { runs.push([]); continue; } if (!runs.length) runs.push([]); runs[runs.length - 1].push(e); }
        for (const L of runs) if (L.length && L.every(e => this.edges.has(e.id)) && L.reduce((s, e) => s + e.len, 0) <= 500 && L.some(e => this.segD(e, x, z) < q)) L.forEach(e => whole.add(e)); } }
    for (const e of whole) if (this.edges.has(e.id)) { go(); this.edges.delete(e.id); }
    // скругление поворота: видимая дуга лежит в стороне от узла
    for (const n of N.values()) { if (n.kind !== 'bend' || !n.L.every(l => this.edges.has(l.e.id) && !kept.has(l.e))) continue; const q = r + n.L[0].R.hwC; if (Math.hypot(n.x - x, n.z - z) > q + n.Lt || !this.arc(n, n.L[0].e).some(p => near(p, q))) continue;
      go(); for (const l of n.L) this.cut(l.e, l.end === 'a' ? -1 : l.e.len - n.Lt, l.end === 'a' ? n.Lt : l.e.len + 1); n.kind = 'none'; }
    for (const e of [...this.edges.values()]) { if (kept.has(e)) continue; const A = N.get(e.a), B = N.get(e.b), len = Math.hypot(B.x - A.x, B.z - A.z) || 0.01, dx = (B.x - A.x) / len, dz = (B.z - A.z) / len;
      const s0 = A.kind === 'bend' ? Math.min(A.Lt, len / 2) : 0, s1 = len - (B.kind === 'bend' ? Math.min(B.Lt, len / 2) : 0), m = (x - A.x) * dx + (z - A.z) * dz, s = clamp(m, s0, s1), d = Math.hypot(A.x + dx * s - x, A.z + dz * s - z); if (d >= r + RT[e.t].hwC) continue;
      const w = Math.max(Math.sqrt(Math.max(0, r * r - d * d)), r * 0.6); go(); this.cut(e, s - w, s + w); }
    if (hit) this.prune(); return hit;
  }
  segD(e, x, z) { const A = this.nodes.get(e.a), B = this.nodes.get(e.b), dx = B.x - A.x, dz = B.z - A.z, t = clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(A.x + dx * t - x, A.z + dz * t - z); }
  // убрать из прямого участка кусок [s0, s1] (м от начала); огрызки короче 8 м тоже убираются
  cut(e, s0, s1) {
    if (!this.edges.delete(e.id)) return; const A = this.nodes.get(e.a), B = this.nodes.get(e.b), len = Math.hypot(B.x - A.x, B.z - A.z) || 0.01, at = s => this.addNode(A.x + (B.x - A.x) * s / len, A.z + (B.z - A.z) * s / len); this.dirty = true;
    if (s0 > 8) this.addEdge(e.a, at(s0).id, e.t, e.lamps, undefined, e); if (len - s1 > 8) this.addEdge(at(s1).id, e.b, e.t, e.lamps, undefined, e);
  }
  removeEdge(id) { if (this.edges.delete(id)) { this.prune(); this.dirty = true; } }
  removeNode(id) { for (const e of [...this.edges.values()]) if (e.a === id || e.b === id) this.edges.delete(e.id); this.nodes.delete(id); this.prune(); this.dirty = true; }
  prune() { const used = new Set(); for (const e of this.edges.values()) { used.add(e.a); used.add(e.b); } for (const id of [...this.nodes.keys()]) if (!used.has(id)) this.nodes.delete(id); this.dirty = true; }
  // узел, брошенный на другой узел, сливается с ним
  merge(id, into) {
    for (const e of [...this.edges.values()]) { if (e.a === id) e.a = into; if (e.b === id) e.b = into; if (e.a === e.b) this.edges.delete(e.id); }
    const seen = new Set(); for (const e of [...this.edges.values()]) { const k = Math.min(e.a, e.b) + ':' + Math.max(e.a, e.b); if (seen.has(k)) this.edges.delete(e.id); else seen.add(k); }
    this.nodes.delete(id); this.prune();
  }
  clear() { this.nodes.clear(); this.edges.clear(); this.dirty = true; }
  pack() { return { nodes: [...this.nodes.values()].map(n => [n.id, Math.round(n.x * 10) / 10, Math.round(n.z * 10) / 10, n.tl ? 1 : 0]), edges: [...this.edges.values()].map(e => [e.id, e.a, e.b, e.t, e.lamps ? 1 : 0, ...(e.z ? [e.tun ? 1 : 0, e.bs, e.bh, e.z] : e.bs ? [0, e.bs, e.bh] : e.tun ? [1] : [])]) }; }
  unpack(d) { this.clear(); for (const [id, x, z, tl] of d.nodes || []) this.addNode(x, z, id).tl = !!tl; for (const [id, a, b, t, l, tn, bs, bh, z] of d.edges || []) if (this.nodes.has(a) && this.nodes.has(b) && RT[t]) this.addEdge(a, b, t, !!l, id, { tun: !!tn, bs: bs || 0, bh, z }); this.prune(); }

  // ---------- пересборка ----------
  // возвращает прямоугольник рельефа, который поменялся (или null)
  rebuild() {
    if (!this.dirty) return null;
    this.dirty = false;
    const T = this.ed.ter, nodes = this.nodes, adj = new Map();
    for (const n of nodes.values()) adj.set(n.id, []);
    for (const e of this.edges.values()) { const A = nodes.get(e.a), B = nodes.get(e.b); e.len = Math.max(0.01, Math.hypot(B.x - A.x, B.z - A.z)); e.dx = (B.x - A.x) / e.len; e.dz = (B.z - A.z) / e.len; e.ta = 0; e.tb = 0; adj.get(e.a).push(e); adj.get(e.b).push(e); }
    for (const n of nodes.values()) {
      let s = 0; for (const [a, b] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]]) s += T.hr(n.x + a, n.z + b);
      const g = s / 5; n.y = g < 0.4 ? 6.5 : Math.max(g, 0.6);
      const L = adj.get(n.id).map(e => { const o = e.a === n.id, dx = o ? e.dx : -e.dx, dz = o ? e.dz : -e.dz; return { e, end: o ? 'a' : 'b', dx, dz, nx: -dz, nz: dx, th: Math.atan2(dz, dx), R: RT[e.t] }; }).sort((p, q) => p.th - q.th);
      n.L = L; if (!L.length) { n.kind = 'none'; continue; } n.kind = L.length === 1 ? 'end' : 'junc';
      if (L.length === 2 && L[0].e.t === L[1].e.t && !L[0].e.z === !L[1].e.z) {
        let ga = L[1].th - L[0].th; if (ga > Math.PI) ga = 2 * Math.PI - ga;
        const dev = Math.PI - ga, R = L[0].R;
        if (dev < 0.035) n.kind = 'straight';
        else { const Lt = Math.min(R.bend * Math.tan(dev / 2), 0.45 * Math.min(L[0].e.len, L[1].e.len)), Rc = Lt / Math.tan(dev / 2);
          if (Rc >= R.hwO + 1) { n.kind = 'bend'; n.Lt = Lt; n.Rc = Rc; n.ga = ga; for (const l of L) this.trim(l, Lt); } }
      }
      if (n.kind === 'junc' || n.kind === 'end') this.junction(n);
    }
    const chains = this.CH = this.chains(); chains.forEach(c => { c.done = false; }); this.twins(); for (const c of [...chains].sort((p, q) => p.edges.some(e => e.bs) - q.edges.some(e => e.bs))) { this.profile(c); c.done = true; }   // мосты — последними: они знают высоту дорог под собой
    // геометрия
    const G = { asph: new GB(4), dirt: new GB(), mark: new GB(), pave: new GB(), trim: new GB(), grass: new GB(), gravel: new GB(), conc: new GB(), pole: new GB(), steel: new GB(), stone: new GB() };
    this.medL = []; const corr = new Map(), lamps = []; this.sigL = []; if (this.ed.tc) this.ed.tc.med = [];
    for (const c of chains) { const cr = [], na = this.isJ(c.na), nb = this.isJ(c.nb), E = c.edges; this.strip(G, c.p, RT[c.t], { lamps, corr: cr, mk: { na, nb, la: na?.L.find(l => l.e === E[0]), lb: nb?.L.find(l => l.e === E[E.length - 1]), yc: !c.z && !RT[c.t].it, pk: c.pk, z: c.z } });
      for (let i = 0; i < cr.length; i += 16) corr.set('c' + c.id + ':' + i, cr.slice(i, i + 16)); }
    for (const n of nodes.values()) {
      if (n.kind === 'none') continue;
      if (n.kind === 'junc' || n.kind === 'end') this.junctionGeo(G, n, corr.set('n' + n.id, []).get('n' + n.id));
    }
    // фонари — модели из набора зданий
    this.lampPts = this.ed.hasTc ? lamps.filter(([x, z]) => Math.abs(x + 652.6) > 5.5 || Math.abs(z - 133) > 9) : lamps; this.sigDirty = this.markDirty = true;
    const parts = [];
    this.lampDirty = true;   // сами фонари рисует PropLayer
    for (const m of this.meshes) { this.group.remove(m); (m.g0 || m.geometry).dispose(); m.g1?.dispose(); }
    this.meshes = [];
    const add = (g0, mat, shadow = true) => { if (!g0) return; for (const g of tiles(g0, shadow || mat === this.M.mark ? 380 : 700)) { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = shadow; m.matrixAutoUpdate = false; if (!shadow) m.renderOrder = 1; if (mat === this.M.mark || mat === this.bm.trim) { g.boundingSphere || g.computeBoundingSphere(); m.far = 620 + g.boundingSphere.radius; } this.group.add(m); this.meshes.push(m); } };   // полотно и земля рисуются после домов: закрытое ими не считается зря
    add(G.asph.geo('aLamp'), this.M.asph, false); add(G.dirt.geo(), this.M.dirt, false); add(G.mark.geo(), this.M.mark, false); add(G.pave.geo(), this.bm.pave, false); add(G.trim.geo(), this.bm.trim);   // тень бордюра даёт его вертикальная грань
    add(G.grass.geo(), this.M.grass, false); add(G.gravel.geo(), this.M.gravel, false); add(G.conc.geo(), this.M.conc); add(G.pole.geo(), this.M.pole); add(G.steel.geo(), this.M.steel); add(G.stone.geo(), this.M.stone);
    for (const [g, m, sh] of parts) add(g, m, sh);
    // рельеф: что поменялось в полосах
    return this.corridors(corr);
  }
  // светофоры на перекрёстки: где сходятся хотя бы три асфальтовые дороги. Короткий заезд к дому (тупик до 65 м)
  // за дорогу не считается, если не попросили «везде» (all)
  lightsAll(only, all) {
    const A = new Map(); for (const e of this.edges.values()) for (const id of [e.a, e.b]) { let q = A.get(id); if (!q) A.set(id, q = []); q.push(e); } const own = L => L.every(e => e.z);   // внутри Ташкент-Сити светофоры стоят, как в жизни
    const stub = (id, e) => { let l = 0; for (let q = 0; q < 40; q++) { const o = e.a === id ? e.b : e.a, a = this.nodes.get(id), b = this.nodes.get(o); l += Math.hypot(a.x - b.x, a.z - b.z); if (l > 65) return false; const L = A.get(o); if (L.length !== 2) return L.length === 1; e = L[0] === e ? L[1] : L[0]; id = o; } return false; };
    let k = 0; for (const n of this.nodes.values()) { const L = A.get(n.id); if (n.tl || !L || L.length < 3 || own(L) || only && !only(n)) continue; if (L.filter(e => e.t !== 'dirt' && !e.tun && (all || !stub(n.id, e))).length < 3) continue; n.tl = true; k++; } if (k) this.dirty = true; return k;
  }
  isJ(id) { const n = this.nodes.get(id); return n && n.kind === 'junc' && n.L.length >= 3 ? n : null; }
  trim(l, T) { if (l.end === 'a') l.e.ta = T; else l.e.tb = T; }
  // перекрёсток: обрезка дорог (по скруглениям бордюров) и углы
  junction(n) {
    const L = n.L, k = L.length;
    for (const l of L) { l.w = l.R.hwC; l.sw = Math.max(l.R.sw, l.R.sh); l.T = k >= 3 ? 1.5 : 0; }
    n.C = [];
    for (let i = 0; i < k; i++) {
      const a = L[i], b = L[(i + 1) % k]; let g = b.th - a.th; if (k === 1) g = 2 * Math.PI; else if (g <= 0) g += 2 * Math.PI;
      const C = { a, b, g, kind: 'flat' };
      if (g < Math.PI - 0.12) {
        const rx = -a.nx * a.w - b.nx * b.w, rz = -a.nz * a.w - b.nz * b.w, det = -a.dx * b.dz + b.dx * a.dz;
        const t = (-rx * b.dz + b.dx * rz) / det, s = (a.dx * rz - rx * a.dz) / det, lim = Math.min(0.45 * a.e.len, 0.45 * b.e.len, 80);
        if (t > 0 && s > 0 && t < lim && s < lim) {
          let R = Math.max(Math.min(a.R.R, b.R.R), Math.max(a.R.sw, b.R.sw) + 0.6), tt = R / Math.tan(g / 2);
          if (Math.max(t, s) + tt > lim) { tt = Math.max(0, lim - Math.max(t, s)); R = tt * Math.tan(g / 2); }
          Object.assign(C, { kind: 'in', t, s, R, tt });
          a.T = Math.max(a.T, t + tt + (k >= 3 ? 0.6 : 0.2)); b.T = Math.max(b.T, s + tt + (k >= 3 ? 0.6 : 0.2));
        }
      } else if (g > Math.PI + 0.12) C.kind = 'out';
      n.C.push(C);
    }
    for (const l of L) { l.T = Math.min(l.T, 0.45 * l.e.len); this.trim(l, l.T); }
  }
  // цепочки: дорога через все повороты от перекрёстка до перекрёстка — одна непрерывная лента
  chains() {
    const seen = new Set(), out = [], thru = id => { const k = this.nodes.get(id).kind; return k === 'bend' || k === 'straight'; };
    const next = (e, id) => { const L = this.nodes.get(id).L; return L[0].e === e ? L[1].e : L[0].e; }, other = (e, id) => e.a === id ? e.b : e.a;
    for (const e0 of this.edges.values()) {
      if (seen.has(e0.id)) continue;
      let e = e0, na = e0.a; while (thru(na)) { const q = next(e, na); if (q === e0) break; e = q; na = other(e, na); }   // начало цепочки (или кольцо)
      const c = { id: e.id, t: e.t, na, edges: [], p: [] }, P = c.p; let id = na;
      const put = (x, z, dx, dz, lm, e) => { const l = P[P.length - 1]; if (l && Math.hypot(l.x - x, l.z - z) < 0.05) { const m = Math.hypot(l.dx + dx, l.dz + dz) || 1; l.dx = (l.dx + dx) / m; l.dz = (l.dz + dz) / m; return; } P.push({ x, z, dx, dz, lm, tn: e.tun, bs: e.tun ? 0 : e.bs, bh: e.bh, tu: 0, y: 0, br: 0, s: l ? l.s + Math.hypot(l.x - x, l.z - z) : 0 }); };
      for (;;) {
        seen.add(e.id); c.edges.push(e);
        const f = e.a === id, A = this.nodes.get(id), sg = f ? 1 : -1, s0 = f ? e.ta : e.tb, s1 = e.len - (f ? e.tb : e.ta), m = Math.max(1, Math.ceil((s1 - s0) / 3));
        for (let i = 0; i <= m; i++) { const s = s0 + (s1 - s0) * i / m; put(A.x + e.dx * sg * s, A.z + e.dz * sg * s, e.dx * sg, e.dz * sg, e.lamps, e); }
        id = other(e, id); if (!thru(id)) break;
        const q = next(e, id), n = this.nodes.get(id); if (n.kind === 'bend') for (const a of this.arc(n, e)) put(a.x, a.z, a.dx, a.dz, e.lamps, e); n.at = P.length - 1; n.ch = c;
        if (seen.has(q.id)) { c.loop = q === c.edges[0]; break; } e = q;
      }
      c.nb = id; c.z = c.edges.some(e => e.z) ? 1 : 0; c.pk = c.edges.some(e => e.z === 2); out.push(c);
    }
    return out;
  }
  // профиль цепочки: рельеф, сглаженный дважды; над водой — мост на 6.5 м с пандусами; у перекрёстков плавно выходит на их
  // высоту. Мост на суше — только над глубоким и длинным провалом, иначе насыпь: дорога не дробится
  profile(c) {
    const T = this.ed.ter, P = c.p, n = P.length, len = P[n - 1].s, A = this.nodes.get(c.na), B = this.nodes.get(c.nb), W = (SMOOTH[c.t] || 3) * 4;
    const g = P.map(p => T.hr(p.x, p.z)); let y = g.map(v => Math.max(v, 0.6));
    for (let k = 0; k < 2; k++) { const o = new Array(n); let a = 0, b = 0, S = 0; for (let i = 0; i < n; i++) { while (b < n && P[b].s <= P[i].s + W) S += y[b++]; while (P[a].s < P[i].s - W) S -= y[a++]; o[i] = S / (b - a); } y = o; }
    // туннель: самая низкая и самая высокая земля поперёк дороги
    const U = TUN(RT[c.t]), tn = P.map(p => p.tn), hasT = tn.some(v => v), gm = g.slice(), gx = g.slice();
    if (hasT) P.forEach((p, i) => { if (tn[i]) for (const u of [-1, -0.5, 0.5, 1]) { const v = T.hr(p.x - p.dz * u * (U.hi + 0.6), p.z + p.dx * u * (U.hi + 0.6)); gm[i] = Math.min(gm[i], v); gx[i] = Math.max(gx[i], v); } });
    // мост: какие дороги проходят внизу и на какой высоте
    const hasB = P.some(p => p.bs), need = new Float32Array(n).fill(-1e9);
    if (hasB) for (const d of this.CH) { if (!d.done || d === c) continue; const Rd = RT[d.t].hwO, sh = [d.na, d.nb];
      P.forEach((p, i) => { if (!p.bs || (sh.includes(c.na) && p.s < 24) || (sh.includes(c.nb) && len - p.s < 24)) return; let q = null, bd = 7.3; for (const v of d.p) { if (v.tu === 2) continue; const k = (v.x - p.x) ** 2 + (v.z - p.z) ** 2; if (k < bd) { bd = k; q = v; } } if (!q) return;
        for (let j = i; j >= 0 && p.s - P[j].s < Rd + 4; j--) need[j] = Math.max(need[j], q.y + BGAP); for (let j = i; j < n && P[j].s - p.s < Rd + 4; j++) need[j] = Math.max(need[j], q.y + BGAP); }); }
    const dW = new Array(n); let lw = -1e6; for (let i = 0; i < n; i++) { if (g[i] < 0.4 && !tn[i] && !P[i].bs) lw = P[i].s; dW[i] = P[i].s - lw; }
    lw = 1e6; for (let i = n - 1; i >= 0; i--) { if (g[i] < 0.4 && !tn[i] && !P[i].bs) lw = P[i].s; dW[i] = Math.min(dW[i], lw - P[i].s); }
    y = y.map((v, i) => Math.max(v, 6.5 - 0.085 * dW[i]));
    if (hasT) dive(P, y, gm, tn, U, A.kind === 'junc' ? A.y : null, B.kind === 'junc' ? B.y : null);
    if (hasB) rise(P, y, need, A.kind === 'junc' ? A.y : null, B.kind === 'junc' ? B.y : null);
    const Dv = Math.max(A.kind === 'junc' ? Math.abs(A.y - y[0]) : 0, B.kind === 'junc' ? Math.abs(B.y - y[n - 1]) : 0), Le = Math.min(len, Math.max(36, Dv * 10)) || 1; let ya = A.kind === 'junc' ? A.y : null, yb = B.kind === 'junc' ? B.y : null; if (c.loop) ya = yb = (y[0] + y[n - 1]) / 2;
    for (let i = 0; i < n; i++) { const v = y[i], s = P[i].s, wa = ya === null ? 0 : 1 - sst(0, Le, s), wb = yb === null ? 0 : 1 - sst(0, Le, len - s); P[i].y = v + ((ya ?? 0) - y[0]) * wa + ((yb ?? 0) - y[n - 1]) * wb; }
    // выравнивание с закреплёнными концами: без резких перегибов у перекрёстков (над водой ниже моста не опускаемся)
    for (let k = 0; k < 30; k++) for (let j = 1; j < n - 1; j++) { const i = k & 1 ? n - 1 - j : j, a = P[i - 1], b = P[i], q = P[i + 1], u = (b.s - a.s) / Math.max(0.01, q.s - a.s); b.y = Math.max(b.y * 0.4 + lerp(a.y, q.y, u) * 0.6, dW[i] < 12 ? Math.min(b.y, 6.4) : -99); }
    const tu = hasT ? classify(P, gm, gx, tn, U) : null; if (tu) P.forEach((p, i) => { p.tu = tu[i]; if (tu[i]) p.lm = false; });
    // мосты: вода или провал глубже 16 м; короткие куски на суше — насыпь, мосты рядом сливаются
    const wet = g.map((v, i) => v < 0.4 && !P[i].tu), br = P.map((p, i) => wet[i] || (!p.tu && (p.y - g[i] > (p.bs ? 2.6 : 16) || need[i] > 0)));
    const runs = f => { const o = []; for (let i = 0; i < n; i++) if (f(i)) { const l = o[o.length - 1]; if (l && l[1] === i - 1) l[1] = i; else o.push([i, i]); } return o; };
    for (const [a, b] of runs(i => !br[i])) if (a > 0 && b < n - 1 && P[b].s - P[a].s < 20) { let t = false; for (let i = a; i <= b; i++) t = t || P[i].tu; if (!t) for (let i = a; i <= b; i++) br[i] = true; }
    for (const [a, b] of runs(i => br[i])) { let w = false; for (let i = a; i <= b; i++) w = w || wet[i] || P[i].bs; if (!w && P[b].s - P[a].s < 40) for (let i = a; i <= b; i++) br[i] = false; }
    P.forEach((p, i) => { p.br = br[i] ? 1 : 0; }); slopes(P);
    c.cov = !!tu && tu.includes(2); for (const e of c.edges) { e.br = br.some(v => v); e.cov = c.cov; }
    if (hasB) { let up = 0, miss = 0; P.forEach((p, i) => { if (p.bs) { up = Math.max(up, p.y - Math.max(g[i], 0)); if (need[i] > 0) miss = Math.max(miss, need[i] - p.y); } }); for (const e of c.edges) if (e.bs) { e.up = up; e.low = miss > 1.2 || up < Math.min(e.bh, 6) * 0.75; } }
    if (A.kind === 'end') A.y = P[0].y; if (B.kind === 'end') B.y = P[n - 1].y;
    for (const e of c.edges) for (const id of [e.a, e.b]) { const q = this.nodes.get(id); if (q.ch === c && (q.kind === 'bend' || q.kind === 'straight')) q.y = P[Math.min(q.at, n - 1)].y; }
  }
  // поворот: дуга по центру дороги, от дороги from к другой
  arc(n, from) {
    const [l0, l1] = n.L[0].e === from ? n.L : [n.L[1], n.L[0]], bx = l0.dx + l1.dx, bz = l0.dz + l1.dz, bl = Math.hypot(bx, bz) || 1, D = n.Rc / Math.sin(n.ga / 2);
    const ox = n.x + bx / bl * D, oz = n.z + bz / bl * D, p1 = [n.x + l0.dx * n.Lt, n.z + l0.dz * n.Lt], p2 = [n.x + l1.dx * n.Lt, n.z + l1.dz * n.Lt];
    const f1 = Math.atan2(p1[1] - oz, p1[0] - ox); let df = Math.atan2(p2[1] - oz, p2[0] - ox) - f1; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
    const m = Math.max(2, Math.ceil(Math.abs(df) * n.Rc / 3), Math.ceil(Math.abs(df) / 0.14)), sg = Math.sign(df), out = [];
    for (let i = 0; i <= m; i++) { const f = f1 + df * i / m; out.push({ x: ox + Math.cos(f) * n.Rc, z: oz + Math.sin(f) * n.Rc, dx: -Math.sin(f) * sg, dz: Math.cos(f) * sg }); }
    return out;
  }
  // полотно вдоль пути: асфальт, разметка, бордюры и тротуары (обочины), разделитель, мосты, фонари, зебры
  strip(G, p, R, o) {
    const len = p[p.length - 1].s, hw = R.hwC, ho = R.hwO, md = R.med;
    // асфальт (со светом фонарей) или грунт
    if (R.dirt) { rib(G.dirt, p, -hw, -0.04, hw, -0.04, { world: true, us: 5, f: 'u' }); for (const sd of [-1, 1]) rib(G.dirt, p, sd * hw, -0.04, sd * hw, -0.8, { vy: true, us: 5, f: sd }); }
    else for (let k0 = 0; k0 < p.length - 1;) { let k1 = k0 + 1; while (k1 < p.length - 1 && p[k1].lm === p[k0].lm) k1++;
      rib(G.asph, p, -hw, 0, hw, 0, { k0, k1, f: 'u', uvc: LN(R), so: ((Math.abs(p[0].x * 7 + p[0].z * 13) | 0) % 60) * (R.lamp || 40) + (p[k0].lm ? R.lamp / 2 : 0), lamp: p[k0].lm ? [R.lamp, R.sw > 0 ? hw - 0.4 : ho - 0.6] : [0, 0] }); k0 = k1; }
    // мосты: участки подряд
    const runs = []; for (let k = 0; k < p.length; k++) { const b = p[k].br; if (!runs.length || runs[runs.length - 1].b !== b) runs.push({ b, k0: Math.max(0, k - (k ? 1 : 0)), k1: k }); else runs[runs.length - 1].k1 = k; }
    const top = R.sw > 0 ? 0.15 : R.dirt ? -0.04 : -0.03;
    for (const r of runs) {
      const k0 = r.k0, k1 = Math.min(p.length - 1, r.k1 + 1); if (k1 <= k0) continue;
      for (const sd of [-1, 1]) {
        const u = sd * ho;
        if (!r.b && !R.dirt) rib(R.sw > 0 ? G.trim : G.gravel, p, u, top, u, -1.2, { k0, k1, vy: true, c: CURB, f: sd });
      }
      if (r.b) { let st = 1; for (let k = k0; k <= k1; k++) if (p[k].bs) { st = p[k].bs; break; }
        buildBridge(G, p, k0, k1, R, st, { top, ground: (x, z) => this.ed.ter.hr(x, z), hit: (x, z, y, q) => this.under(x, z, y, q) }); }
    }
    // тротуары: бордюр (лицом к дороге), плитка; или обочины
    for (const sd of [-1, 1]) {
      if (R.sw > 0) { rib(G.trim, p, sd * hw, 0, sd * hw, top, { vy: true, c: CURB, f: -sd }); rib(G.trim, p, sd * hw, top, sd * (hw + 0.25), top, { c: CURB, f: 'u' }); rib(G.pave, p, sd * (hw + 0.25), top, sd * ho, top, { f: 'u' }); }
      else if (R.sh > 0) rib(G.gravel, p, sd * hw, -0.03, sd * ho, -0.03, { us: 1.3, f: 'u' });
    }
    // разделитель: газон на бордюре (проспект), бетонный отбойник (автострада)
    if (R.city && md > 0) { { for (let a = 0; a + 1 < p.length;) { const cv = p[a].tu > 0; let b = a + 1; while (b + 1 < p.length && (p[b].tu > 0) === cv) b++; if (o.mk?.z && this.ed.tc && !cv) this.ed.tc.med.push([p.slice(a, b + 1), md, a === 0 && !!o.mk?.na, b === p.length - 1 && !!o.mk?.nb]); else { if (!cv) this.medL.push([p.slice(a, b + 1), md]); rib(cv ? G.pave : G.grass, p.slice(a, b + 1), -md, 0.15, md, 0.15, { world: true, us: 3, f: 'u' }); } a = b; } }   // в туннеле посередине плитка, а не газон
      for (const sd of [-1, 1]) rib(G.trim, p, sd * md, 0.15, sd * md, 0, { vy: true, c: CURB, f: sd }); }
    else if (md > 0) { rib(G.conc, p, -0.3, 0.01, -0.12, 0.9); rib(G.conc, p, -0.12, 0.9, 0.12, 0.9); rib(G.conc, p, 0.12, 0.9, 0.3, 0.01); }
    if (!R.dirt) chainMarks(G.mark, p, R, o.mk);
    // фонари: с обеих сторон напротив друг друга (так же считается свет на асфальте)
    if (o.lamps && R.lamp) for (let s = R.lamp / 2; s < len - 2; s += R.lamp) { const q = at(p, s); if (!q.lm) continue; const l = Math.hypot(q.dx, q.dz) || 1, dx = q.dx / l, dz = q.dz / l;
      for (const sd of [-1, 1]) { const u = R.sw > 0 ? sd * (hw + 0.55) : sd * (q.br ? ho - 0.15 : ho + 0.4); o.lamps.push([q.x - dz * u, q.z + dx * u, q.y + (R.sw > 0 ? top : q.br ? 0.3 : -0.03), dz * sd, -dx * sd, R.sw > 0 ? (R.cw > 5 ? 1 : 0) : 1.2]); } }
    // полосы для рельефа
    if (o.corr) for (let k = 0; k + 1 < p.length;) {
      const t = p[k].tu || p[k + 1].tu ? (p[k].tu === 2 && p[k + 1].tu === 2 ? 2 : 1) : 0;
      if (t === 1) { k++; continue; }   // выемка туннеля: рельеф не трогаем, клетки вырезаны
      const e = t === 2 ? (p[k + 2]?.tu === 2 ? k + 2 : k + 1) : p[k + 2] && !p[k + 2].tu ? k + 2 : k + 1, a = p[k], b = p[e]; k = e;
      if (t === 2) { const U = TUN(R); o.corr.push({ x0: a.x, z0: a.z, y0: a.y, x1: b.x, z1: b.z, y1: b.y, w: U.hi + 0.5, br: 0, lift: 0, tc: U.H + 0.4 }); continue; }
      o.corr.push({ x0: a.x, z0: a.z, y0: a.y, x1: b.x, z1: b.z, y1: b.y, w: ho, br: a.br && b.br ? 1 : 0, bg: a.br && b.br && a.bs && b.bs ? 1 : 0, lift: R.lift, cut: Math.min(0.5, Math.abs(b.y - a.y) / Math.max(1, b.s - a.s) * 0.8), hc: hw, top });
    }
  }
  // внизу под точкой (x, z) проходит дорога (опору моста ставить нельзя)
  under(x, z, y, r) { for (const c of this.CH) { const w = RT[c.t].hwO + r, w2 = w * w; for (const p of c.p) if (p.y < y - 3.5 && p.tu !== 2 && (p.x - x) ** 2 + (p.z - z) ** 2 < w2) return true; } return false; }
  // асфальт перекрёстка (веер от центра), углы тротуаров, светофоры
  junctionGeo(G, n, cl) {
    const L = n.L, k = L.length, y = n.y, P = [], sq = []; n.poly = P; n.sq = sq; n.posts = null; n.cr = [];
    const pt = (l, t, u) => [n.x + l.dx * t + l.nx * u, n.z + l.dz * t + l.nz * u];
    const corners = [];
    for (let i = 0; i < k; i++) {
      const C = n.C[i], a = C.a, b = C.b, q = [pt(a, a.T, a.w)];
      if (C.kind === 'in') {
        const cx = n.x + a.dx * C.t + a.nx * a.w, cz = n.z + a.dz * C.t + a.nz * a.w;
        if (C.R > 0.3) { const p1 = pt(a, C.t + C.tt, a.w), p2 = pt(b, C.s + C.tt, -b.w), bx = a.dx + b.dx, bz = a.dz + b.dz, bl = Math.hypot(bx, bz) || 1, D = C.R / Math.sin(C.g / 2), ox = cx + bx / bl * D, oz = cz + bz / bl * D;
          const f1 = Math.atan2(p1[1] - oz, p1[0] - ox); let df = Math.atan2(p2[1] - oz, p2[0] - ox) - f1; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI;
          const m = Math.max(2, Math.ceil(Math.abs(df) / 0.18)); for (let j = 0; j <= m; j++) { const f = f1 + df * j / m; q.push([ox + Math.cos(f) * C.R, oz + Math.sin(f) * C.R]); } }
        else q.push([cx, cz]);
      } else if (C.kind === 'out') { const f0 = Math.atan2(a.nz, a.nx), df = C.g - Math.PI, m = Math.max(2, Math.ceil(df / 0.2));
        for (let j = 0; j <= m; j++) { const f = f0 + df * j / m, w = lerp(a.w, b.w, j / m); q.push([n.x + Math.cos(f) * w, n.z + Math.sin(f) * w]); } }
      q.push(pt(b, b.T, -b.w));
      corners.push(q);
      P.push(pt(a, a.T, -a.w)); for (const v of q) P.push(v);
    }
    // асфальт: веер (у перекрёстка нет света фонарей по длине — только общий)
    // сошлись одни грунтовки — перекрёсток тоже грунтовый
    const dirt = L.every(l => l.R.dirt), A = dirt ? G.dirt : G.asph, us = dirt ? 5 : 8, ya = dirt ? y - 0.04 : y, X4 = dirt ? undefined : [0, 0, 0, 0], J = dirt ? null : LN(L.some(l => l.R.city), 1), c = A.v(n.x, ya, n.z, 0, 1, 0, J ? J[0] : n.x / us, J ? J[1] : n.z / us, WHITE, J ? [n.x, n.z, 0, 0] : X4);
    const ids = P.map(v => A.v(v[0], ya, v[1], 0, 1, 0, J ? J[0] : v[0] / us, J ? J[1] : v[1] / us, WHITE, J ? [v[0], v[1], 0, 0] : X4));
    for (let i = 0; i < ids.length; i++) A.t(c, ids[(i + 1) % ids.length], ids[i], 0, 1, 0);
    // углы: тротуар (бордюр, плитка, стенка вниз) или обочина
    for (let i = 0; i < k; i++) {
      const C = n.C[i], a = C.a, b = C.b, q = corners[i], m = q.length; if (m < 2) continue;
      const swA = a.R.sw > 0 ? a.R.sw : a.R.sh, swB = b.R.sw > 0 ? b.R.sw : b.R.sh, city = a.R.sw > 0 || b.R.sw > 0; if (swA + swB < 0.1) continue;
      const out = q.map((v, j) => { if (j === 0) return [a.nx, a.nz]; if (j === m - 1) return [-b.nx, -b.nz];
        const p0 = q[j - 1], p1 = q[j + 1], tx = p1[0] - p0[0], tz = p1[1] - p0[1], l = Math.hypot(tx, tz) || 1; return [tz / l, -tx / l]; });
      n.cr.push({ q, out, city }); const wd = q.map((v, j) => lerp(swA, swB, j / (m - 1)));
      const top = city ? 0.15 : -0.03, Bt = city ? G.pave : G.gravel;
      for (let j = 0; j + 1 < m; j++) {
        const i0 = q[j], i1 = q[j + 1], o0 = [i0[0] + out[j][0] * wd[j], i0[1] + out[j][1] * wd[j]], o1 = [i1[0] + out[j + 1][0] * wd[j + 1], i1[1] + out[j + 1][1] * wd[j + 1]];
        if (Math.hypot(i1[0] - i0[0], i1[1] - i0[1]) < 0.01 && Math.hypot(o1[0] - o0[0], o1[1] - o0[1]) < 0.01) continue;
        const uv = [i0[0] / 4, i0[1] / 4, i1[0] / 4, i1[1] / 4, o1[0] / 4, o1[1] / 4, o0[0] / 4, o0[1] / 4];
        sq.push([i0, i1, o1, o0, top]);
        Bt.q([i0[0], y + top, i0[1]], [i1[0], y + top, i1[1]], [o1[0], y + top, o1[1]], [o0[0], y + top, o0[1]], [0, 1, 0], uv);
        const fx = -(out[j][0] + out[j + 1][0]) / 2, fz = -(out[j][1] + out[j + 1][1]) / 2;
        if (city) G.trim.q([i0[0], y, i0[1]], [i1[0], y, i1[1]], [i1[0], y + top, i1[1]], [i0[0], y + top, i0[1]], [fx, 0, fz], [0, 0, 1, 0, 1, 0.1, 0, 0.1], CURB);
        (city ? G.trim : G.gravel).q([o0[0], y + top, o0[1]], [o1[0], y + top, o1[1]], [o1[0], y - 1.2, o1[1]], [o0[0], y - 1.2, o0[1]], [-fx, 0, -fz], [0, 0, 1, 0, 1, 0.3, 0, 0.3], CURB);
      }
    }
    // светофоры: на каждом въезде справа по ходу, у широких дорог — ещё и над полосами; две группы направлений
    if (n.tl && k >= 3) {
      const ref = L[0];
      for (const l of L) {
        const grp = Math.abs(l.dx * ref.dx + l.dz * ref.dz) > 0.7 ? 0 : 1, so = sigOff(grp, n.sid ?? n.id), t = l.T + 1.3, u = -(l.w + 0.75), px = n.x + l.dx * t + l.nx * u, pz = n.z + l.dz * t + l.nz * u, py = y + (l.R.sw > 0 ? 0.15 : 0);
        l.grp = grp; (n.posts ||= []).push([px, pz]); this.sigL.push({ x: px, y: py, z: pz, r: Math.atan2(-l.dx, -l.dz), so });   // модель: стрела — влево по ходу, над полосами
      }
    }
    if (k >= 3 && !dirt) junctionMarks(G.mark, n, { yc: !L.some(l => l.e.z || RT[l.e.t].it) });
    // рельеф: круг под асфальтом и «спицы» до начала дорог
    let r = 0; for (const l of L) r = Math.max(r, Math.hypot(l.T, l.w));
    cl.push({ c: 1, x: n.x, z: n.z, y, r: Math.max(r, 2), lift: Math.max(...L.map(l => l.R.lift)) });
    for (const l of L) if (l.T > 0.5) cl.push({ x0: n.x, z0: n.z, y0: y, x1: n.x + l.dx * l.T, z1: n.z + l.dz * l.T, y1: y, w: l.R.hwO, br: 0, lift: l.R.lift });
    if (k === 1) cl.push({ c: 1, x: n.x, z: n.z, y, r: L[0].R.hwO, lift: L[0].R.lift });
  }
  // полосы рельефа: сравниваем с прошлой сборкой, перестраиваем рельеф только там, где что-то поменялось
  corridors(corr) {
    const T = this.ed.ter, PAD = 50, box = [1e9, 1e9, -1e9, -1e9], grow = c => { if (c.c) { box[0] = Math.min(box[0], c.x - c.r); box[1] = Math.min(box[1], c.z - c.r); box[2] = Math.max(box[2], c.x + c.r); box[3] = Math.max(box[3], c.z + c.r); } else { box[0] = Math.min(box[0], c.x0 - c.w, c.x1 - c.w); box[1] = Math.min(box[1], c.z0 - c.w, c.z1 - c.w); box[2] = Math.max(box[2], c.x0 + c.w, c.x1 + c.w); box[3] = Math.max(box[3], c.z0 + c.w, c.z1 + c.w); } };
    const sig = L => L.map(c => c.c ? [c.x, c.z, c.y, c.r, c.lift].map(v => v.toFixed(2)).join() : [c.x0, c.z0, c.y0, c.x1, c.z1, c.y1, c.w, c.br, c.lift, c.cut || 0, c.tc || 0, c.bg || 0].map(v => v.toFixed(2)).join()).join('|');
    let any = false; const next = new Map();
    for (const [k, L] of corr) { const s = sig(L), old = this.corr.get(k); next.set(k, { L, s }); if (!old || old.s !== s) { any = true; L.forEach(grow); if (old) old.L.forEach(grow); } }
    for (const [k, old] of this.corr) if (!next.has(k)) { any = true; old.L.forEach(grow); }
    this.corr = next;
    T.corr = []; for (const { L } of next.values()) for (const c of L) T.corr.push(c);
    if (!any) return null;
    return [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD];
  }
  // туннели: после пересчёта рельефа (портал и края выемки стоят на готовой земле)
  after() { this.tun.build(this.CH, RT); }
  // высота дороги или тротуара в точке; null — дороги здесь нет
  surf(x, z) {
    let best = null;
    for (const c of this.ed.ter.corr) { if (c.tc) continue; let y = null;
      if (c.c) { if (Math.abs(x - c.x) < c.r && Math.hypot(x - c.x, z - c.z) < c.r) y = c.y; }
      else { if (x < Math.min(c.x0, c.x1) - c.w || x > Math.max(c.x0, c.x1) + c.w || z < Math.min(c.z0, c.z1) - c.w || z > Math.max(c.z0, c.z1) + c.w) continue; const dx = c.x1 - c.x0, dz = c.z1 - c.z0, l2 = dx * dx + dz * dz || 1, t = ((x - c.x0) * dx + (z - c.z0) * dz) / l2; if (t < -0.02 || t > 1.02) continue; const d = Math.abs((x - c.x0) * dz - (z - c.z0) * dx) / Math.sqrt(l2); if (d < c.w) y = c.y0 + (c.y1 - c.y0) * clamp(t, 0, 1) + (d > (c.hc ?? c.w) ? c.top ?? 0 : 0); }
      if (y !== null && (best === null || y > best)) best = y; }
    return best;
  }
  // ближайшая точка дороги (с учётом поворотов): направление, смещение вбок (u > 0 — справа по ходу), тип
  near(x, z, r) {
    let best = null, bd = r * r;
    for (const c of this.CH) for (const p of c.p) { if (p.tu === 2) continue; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { p, R: RT[c.t] }; } }
    if (best) { const { p } = best, l = Math.hypot(p.dx, p.dz) || 1; best.dx = p.dx / l; best.dz = p.dz / l; const ex = x - p.x, ez = z - p.z, s = ex * best.dx + ez * best.dz; best.u = -ex * best.dz + ez * best.dx; best.x = p.x + best.dx * s; best.z = p.z + best.dz * s; }
    return best;
  }
  // ровная линия дороги рядом с домом: направление, усреднённое на ±w метров (рука рисует с дрожью), на крутом повороте — ближняя из двух сторон.
  // (tx, tz) — вдоль дороги, (nx, nz) — от дороги к дому, (x, z) — точка на оси напротив дома, a — расстояние до оси, out — насколько полотно выступает к дому
  line(x, z, r, hw = 0, w = 15) {
    let c = null, i = 0, bd = r; for (const q of this.CH) { const h = RT[q.t].hwC; for (let k = 0; k < q.p.length; k++) { const p = q.p[k]; if (p.tu === 2) continue; const d = Math.hypot(p.x - x, p.z - z) - h; if (d < bd) { bd = d; c = q; i = k; } } }
    if (!c) return null; const P = c.p, p = P[i], R = RT[c.t]; let a = i, b = i; while (a > 0 && p.s - P[a - 1].s <= w) a--; while (b < P.length - 1 && P[b + 1].s - p.s <= w) b++;
    const A = P[a], B = P[b]; let O = p, tx = B.x - A.x, tz = B.z - A.z; const dot = (u, v) => u.dx * v.dx + u.dz * v.dz;
    if (dot(A, B) < 0.9) { O = dot(A, p) >= dot(B, p) ? A : B; tx = O.dx; tz = O.dz; } else if (a === b) { tx = p.dx; tz = p.dz; } else O = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; let nx = -tz, nz = tx, u = (x - O.x) * nx + (z - O.z) * nz; if (u < 0) { nx = -nx; nz = -nz; u = -u; }
    // дом стоит прямо за концом дороги — лицом к её торцу
    const e = i === 0 ? c.na : i === P.length - 1 ? c.nb : null; if (e != null && !c.loop && this.deg(e) === 1) { const g = i === 0 ? -1 : 1, s = ((x - p.x) * p.dx + (z - p.z) * p.dz) * g; if (s > 1 && u < R.hwO) return { R, tx: -p.dz, tz: p.dx, nx: p.dx * g, nz: p.dz * g, x: x - p.dx * g * s, z: z - p.dz * g * s, a: s + R.hwO, out: -R.hwO, d: bd }; }
    let out = 0; const fx = x - nx * u, fz = z - nz * u; while (a > 0 && p.s - P[a - 1].s <= hw + 4) a--; while (b < P.length - 1 && P[b + 1].s - p.s <= hw + 4) b++;
    for (let k = a; k <= b; k++) { const q = P[k]; if (Math.abs(q.dx * tx + q.dz * tz) > 0.7 && Math.abs((q.x - fx) * tx + (q.z - fz) * tz) <= hw + 2) out = Math.max(out, (q.x - fx) * nx + (q.z - fz) * nz); }
    return { R, tx, tz, nx, nz, x: fx, z: fz, a: u, out, d: bd };
  }
  // сдвиг вдоль (tx, tz), чтобы прямоугольник hw×hd не залез на поперечную дорогу; 0 — и так свободно или места нет
  slide(x, z, tx, tz, hw, hd) {
    const F = [0, 0]; for (const c of this.CH) { const W = RT[c.t].hwO + 0.6; for (const q of c.p) { if (q.tu === 2) continue; const u = (q.x - x) * tx + (q.z - z) * tz, v = (q.x - x) * -tz + (q.z - z) * tx; if (Math.abs(v) > hd || Math.abs(u) > hw + W) continue; if (u > 0) F[0] = Math.min(F[0], u - hw - W); else F[1] = Math.max(F[1], u + hw + W); } }
    return F[0] && F[1] ? 0 : F[0] || F[1];
  }
  // для выбора: ближайшая дорога или узел под точкой
  hit(x, z) {
    const n = this.nearestNode(x, z, 8); if (n) return { node: n };
    const q = this.nearestEdge(x, z, 2); if (q) return { edge: q.e };
    return null;
  }
}
// сглаживание и прореживание нарисованной линии: eps — допустимое отклонение, gap — самое короткое звено
function tidy(pts, eps, gap) {
  let P = pts.map(p => [p[0], p[1]]);
  for (let k = 0; k < 2; k++) P = P.map((p, i) => i === 0 || i === P.length - 1 ? p : [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4]);
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]];
  while (st.length) { const [a, b] = st.pop(), dx = P[b][0] - P[a][0], dz = P[b][1] - P[a][1], l2 = dx * dx + dz * dz || 1e-6; let m = -1, md = eps;
    for (let i = a + 1; i < b; i++) { const f = clamp(((P[i][0] - P[a][0]) * dx + (P[i][1] - P[a][1]) * dz) / l2, 0, 1), d = Math.hypot(P[a][0] + dx * f - P[i][0], P[a][1] + dz * f - P[i][1]); if (d > md) { md = d; m = i; } }
    if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); } }
  const Q = P.filter((p, i) => keep[i]), out = [Q[0]], last = Q[Q.length - 1];
  for (let i = 1; i < Q.length - 1; i++) { const o = out[out.length - 1]; if (Math.hypot(Q[i][0] - o[0], Q[i][1] - o[1]) >= gap && Math.hypot(Q[i][0] - last[0], Q[i][1] - last[1]) >= gap) out.push(Q[i]); }
  out.push(last); return out;
}
function slopes(p) { for (let i = 0; i < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)]; p[i].dy = (b.y - a.y) / Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z)); } return p; }
