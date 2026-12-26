// Вмятины: место, направление и сила каждого удара хранятся списком, а мнёт кузов видеокарта — все детали по одному закону,
// поэтому железо, фары, стёкла и номер сдвигаются вместе и щелей не остаётся. Краска сдирается до грунта и металла, стекло трескается.
import * as THREE from 'three';
export const NMAX = 10;
// шум общий с грязью (js/dirt.js): dn(vec3) 0…1
export const DENT_FN = `
  uniform int uDe; uniform vec4 uDa[${NMAX}], uDb[${NMAX}]; uniform float uDs[${NMAX}];
  // сдвиг точки кузова; uDa: центр и ширина, uDb: направление × глубина и высота, uDs: сила царапин
  vec3 dentAt(vec3 p, float fine, out float scr) {
    vec3 D = vec3(0.0); scr = 0.0;
    for (int i = 0; i < ${NMAX}; i++) { if (i >= uDe) break;
      float dp = length(uDb[i].xyz); vec3 n = uDb[i].xyz / dp, q = p - uDa[i].xyz; float z = dot(q, n); vec3 t = q - n * z;
      float e = (dot(t, t) - t.y * t.y) / (uDa[i].w * uDa[i].w) + t.y * t.y / (uDb[i].w * uDb[i].w); if (e >= 1.0) continue;
      float w = (1.0 - e) * (1.0 - e), k = 1.0 - clamp(z / max(0.42, dp * 3.2), 0.0, 1.0), f = w * k * sqrt(k), cr = smoothstep(0.03, 0.13, dp), o = float(i) * 7.3;
      float a = dn(p * vec3(4.0, 5.5, 4.0) + o), b = 1.0 - abs(2.0 * dn(p * vec3(6.5, 8.5, 6.5) - o) - 1.0); f *= 1.0 + cr * ((a - 0.5) * 0.9 - (b - 0.55) * 0.5 + fine * (dn(p * 19.0) - 0.5) * 0.06);
      D += uDb[i].xyz * f; D.y += dp * f * cr * step(0.6, abs(n.z)) * smoothstep(0.6, 0.85, p.y) * (a - 0.3) * 1.1;   // край капота и багажника задирает
      scr = max(scr, w * uDs[i] * smoothstep(0.35, 0.05, z)); }
    float wh = min(length(p.zy - vec2(uDw[0], 0.36)), length(p.zy - vec2(uDw[1], 0.36))), L = length(D); D *= smoothstep(0.3, 0.62, wh) * min(1.0, 0.38 / max(L, 1e-4)); return D;
  }`;
export const DENT_VERT = 'if (uDe > 0) { float ds; transformed += inverse(mat3(q)) * dentAt(vDp, 0.0, ds); }';
// нормаль — по тому же закону, что и сдвиг: блики ломаются на вмятине, даже если сетка модели редкая
export const DENT_NORM = `
  if (uDe > 0) { float s0; vec3 n0 = normalize(vDn), a0 = normalize(cross(n0, abs(n0.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b0 = cross(n0, a0), d0 = dentAt(vDp, 1.0, s0);
    vec3 d1 = dentAt(vDp + a0 * 0.012, 1.0, s0) - d0, d2 = dentAt(vDp + b0 * 0.012, 1.0, s0) - d0; vec3 dd = normalize(cross(a0 + clamp(d1 / 0.012, -0.8, 0.8), b0 + clamp(d2 / 0.012, -0.8, 0.8))) - n0;
    dd = (viewMatrix * vec4(uDr * dd, 0.0)).xyz * faceDirection; normal = normalize(normal + dd);
    #ifdef USE_CLEARCOAT
    clearcoatNormal = normalize(clearcoatNormal + dd);
    #endif
  }`;
export const DENT_PAINT = `
  float dSc = 0.0; if (uDe > 0) { float s0; dentAt(vDp, 0.0, s0); if (s0 > 0.02) { vec3 q = vDp + (dn(vDp * 3.0) - 0.5) * 0.03; float st = dn(q * vec3(38.0, 120.0, 2.6)), bl = dn(vDp * 7.5), ed = dn(vDp * 60.0);
    dSc = max(smoothstep(0.80, 0.84, bl * 0.72 + s0 * 0.34 + (ed - 0.5) * 0.12), smoothstep(0.74, 0.82, st * 0.8 + s0 * 0.16) * smoothstep(0.38, 0.6, bl + s0 * 0.2) * smoothstep(0.05, 0.25, s0) * 0.75);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.075), vec3(0.3, 0.3, 0.31), smoothstep(0.35, 0.75, st)), dSc); } }`;
export const DENT_GLASS = `
  if (uDe > 0) for (int i = 0; i < ${NMAX}; i++) { if (i >= uDe) break; float dp = length(uDb[i].xyz); if (dp < 0.045) continue;
    vec3 n = uDb[i].xyz / dp, q = vDp - uDa[i].xyz; float z = dot(q, n); vec3 t = q - n * z, h = cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)), v = cross(h, n); vec2 g = vec2(dot(t, h), dot(t, v)); float l = length(g) / (uDa[i].w * 1.15); if (l > 1.0 || z > (abs(n.y) > 0.6 ? 0.9 : 0.3)) continue;
    float an = atan(g.y, g.x) * 2.55 + (dn(vec3(g * 6.0, 1.0)) - 0.5) * 0.4, rg = l * 5.0 + (dn(vec3(g * 4.0, 7.0)) - 0.5) * 0.35, fa = abs(fract(an) - 0.5) / max(fwidth(an), 1e-4), fr = abs(fract(rg) - 0.5) / max(fwidth(rg), 1e-4);
    float c = max(1.0 - smoothstep(0.2, 0.95, fa), (1.0 - smoothstep(0.15, 0.85, fr)) * smoothstep(0.42, 0.55, dn(vec3(g * 13.0, 3.0)))) * smoothstep(1.0, 0.5, l) * smoothstep(0.04, 0.09, dp); c = max(c, smoothstep(0.16, 0.02, l) * 0.6 * dn(vec3(g * 70.0, 5.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.87), c * 0.7); diffuseColor.a = max(diffuseColor.a, c * 0.45); }`;
export const dentUniforms = () => ({ n: { value: 0 }, a: { value: Array.from({ length: NMAX }, () => new THREE.Vector4()) }, b: { value: Array.from({ length: NMAX }, () => new THREE.Vector4(0, 0, 1e-3, 1)) }, s: { value: new Array(NMAX).fill(0) }, r: { value: new THREE.Matrix3() } });

const V = [0, 1, 2].map(() => new THREE.Vector3()), RAY = new THREE.Ray(), HP = new THREE.Vector3(), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), r2 = x => Math.round(x * 1000) / 1000;
// точка на кузове по лучу снаружи внутрь: по лёгкому силуэту машины (он же отбрасывает тень)
function skin(car, o, d) {
  let best = 9; RAY.origin.copy(o); RAY.direction.copy(d);
  for (const h of car.userData.hulls || []) { if (h.parent !== car.userData.body && h.parent !== car) continue; const P = h.geometry.attributes.position, I = h.geometry.index, n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) V[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k); if (RAY.intersectTriangle(V[0], V[1], V[2], false, HP)) best = Math.min(best, HP.distanceTo(o)); } }
  return best < 9 ? best : -1;
}
const KIND = { wall: [0.95, 0.5], car: [0.78, 0.4], pole: [0.3, 0.95], roof: [0.75, 0.75], rub: [0.75, 0.14] };
export class Dents {
  constructor() { this.L = []; this.ver = 0; this.t = 0; this.v0 = 0; }
  clear(car) { this.L.length = 0; this.ver++; this.v0 = 0; if (car) this.put(car); }
  // удар: l — откуда бьют, в осях машины (x — влево, y — вверх, z — вперёд; длина 1), v — скорость удара, м/с; at — вдоль борта/бампера, м
  hit(car, lx, ly, lz, v, kind = 'car', at = null, now = performance.now()) {
    const rub = kind === 'rub'; if (!rub && v < 1.7) return false; const u = car.userData, hl = (u.len || 4.7) / 2, hw = (u.wid || 1.9) / 2, hh = u.hgt || 1.4; if (now - this.t < (rub ? 180 : 130) && v < this.v0 * 1.3) return false; this.t = now; this.v0 = v;
    const roof = Math.abs(ly) > 0.6, side = !roof && Math.abs(lx) * hl > Math.abs(lz) * hw * 1.35, rnd = () => Math.random() - 0.5, d = new THREE.Vector3(-lx, -ly, -lz), c = new THREE.Vector3();
    if (roof) c.set(clamp(at?.[0] ?? rnd() * hw, -hw * 0.6, hw * 0.6), hh * Math.sign(ly) + 0.6 * Math.sign(ly), clamp(at?.[1] ?? rnd(), -hl * 0.35, hl * 0.2));
    else if (side) { d.z *= 0.35; c.set(Math.sign(lx) * (hw + 0.6), (rub ? 0.62 : 0.64) + rnd() * 0.16, clamp(at?.[1] ?? lz * hl, -hl * 0.86, hl * 0.86)); }
    else { d.x *= 0.5; c.set(clamp(at?.[0] ?? lx * hw, -hw * 0.82, hw * 0.82), 0.54 + rnd() * 0.1, Math.sign(lz) * (hl + 0.6)); }
    d.normalize(); if (!roof) { d.y = kind === 'pole' ? 0 : -0.08 * Math.random(); d.normalize(); } const s = side ? new THREE.Vector3(-Math.sign(lx), 0, 0) : roof ? new THREE.Vector3(0, -Math.sign(ly), 0) : new THREE.Vector3(0, 0, -Math.sign(lz)), g = skin(car, c, s); c.addScaledVector(s, g > 0 && g < 1.7 ? g : 0.62);
    const lim = rub ? 0.012 : side ? 0.14 : roof ? 0.15 : 0.31, dep = rub ? 0.006 : lim * (1 - Math.exp(-(v - 1.4) * 0.085)), [r, ry] = KIND[kind] || KIND.car, w = rub ? r : r * (0.62 + Math.min(0.5, v * 0.03)), h = rub ? ry : kind === 'pole' ? ry : ry * (0.7 + Math.min(0.45, v * 0.03));
    this.add({ c, d, dep, w, h, s: rub ? 0.72 : clamp(0.25 + v * 0.06, 0, 1), rub, lim }); this.put(car); return true;
  }
  add(q) {
    let b = null, bd = 1e9; for (const o of this.L) { if (o.rub !== q.rub || o.d.dot(q.d) < 0.6) continue; const e = o.c.distanceTo(q.c) / (o.w * (o.rub ? 1.1 : 0.6)); if (e < bd) { bd = e; b = o; } }
    if (b && bd < 1) {   // туда же: глубже и шире
      const k = q.dep / (b.dep + q.dep); if (q.rub) { const z0 = Math.min(b.c.z - b.w, q.c.z - q.w), z1 = Math.max(b.c.z + b.w, q.c.z + q.w); b.c.z = (z0 + z1) / 2; b.w = Math.min(1.7, (z1 - z0) / 2); b.s = Math.min(1, b.s + 0.05); }
      else { b.c.lerp(q.c, k * 0.5); b.d.lerp(q.d, k * 0.5).normalize(); b.dep = Math.min(b.lim, Math.max(b.dep, q.dep) + Math.min(b.dep, q.dep) * 0.35); b.w = Math.min(1.15, Math.max(b.w, q.w) + 0.03); b.h = Math.min(1, Math.max(b.h, q.h) + 0.02); b.s = Math.min(1, Math.max(b.s, q.s) + 0.1); }
    } else { if (this.L.length >= NMAX) { let m = 0; this.L.forEach((o, i) => { if (o.dep < this.L[m].dep) m = i; }); this.L.splice(m, 1); } this.L.push(q); } this.ver++;
  }
  put(car) { const D = car?.userData.dirt?.e; if (!D) return; D.n.value = this.L.length; this.L.forEach((o, i) => { D.a.value[i].set(o.c.x, o.c.y, o.c.z, o.w); D.b.value[i].set(o.d.x * o.dep, o.d.y * o.dep, o.d.z * o.dep, o.h); D.s.value[i] = o.s; }); }
  pack() { return this.L.map(o => [o.c.x, o.c.y, o.c.z, o.w, o.d.x * o.dep, o.d.y * o.dep, o.d.z * o.dep, o.h, o.s].map(r2)); }
}
// вмятины машины друга, пришли по сети
export function dentsFrom(car, L) { const D = car?.userData.dirt?.e; if (!D) return; L = (Array.isArray(L) ? L : []).filter(a => Array.isArray(a) && a.length === 9 && a.every(Number.isFinite) && Math.hypot(a[4], a[5], a[6]) > 1e-4 && Math.hypot(a[4], a[5], a[6]) < 0.4 && a[3] > 0.05 && a[7] > 0.05).slice(0, NMAX); L.forEach((a, i) => { D.a.value[i].set(a[0], a[1], a[2], a[3]); D.b.value[i].set(a[4], a[5], a[6], a[7]); D.s.value[i] = clamp(a[8], 0, 1); }); D.n.value = L.length; }
// перед кадром: где сейчас кузов
export function dentSync(car) { const D = car?.userData.dirt; if (!D || !D.e.n.value) return; const b = car.userData.body || car; b.updateWorldMatrix(true, false); D.m.value.copy(b.matrixWorld).invert(); D.e.r.value.setFromMatrix4(b.matrixWorld); }
