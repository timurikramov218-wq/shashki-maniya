// Столбы, которые падают от удара: уличные фонари, старинные фонари, парковые столбики-светильники. Светофоры не сбиваются.
// Столб — твёрдое тело (phys.js): срывается с основания, падает, лежит. Его свет гаснет. Через время обломок уходит в землю,
// а на прежнем месте вырастает целый столб — свет загорается снова.
import * as THREE from 'three';
import { Body } from './phys.js';
import { SI } from '../tc/mat.js';
const AX = new THREE.Vector3(0, 1, 0), ID = new THREE.Matrix4(), DARK = new WeakMap(), OFFG = new WeakMap(), LIE = 18, SINK = 1.3, RISE = 0.9;
// вид: m — масса, h — высота, arm — вынос ламп в стороны [по x слева, справа], ah — высота выноса, v — скорость, с которой срывает (м/с), R — где искать огни
// az — то же, но рука смотрит вперёд, к дороге: [назад, вперёд]
export const KINDS = { d_lamp1: { m: 170, h: 8.4, az: [0.15, 2.6], ah: 8.3, v: 4.2, R: 3.4 }, d_lampM: { m: 210, h: 9.7, az: [1.1, 2.7], ah: 8.6, v: 4.4, R: 3.6 }, d_lamp: { m: 230, h: 10.4, arm: [2.9, 2.9], ah: 10, v: 4.6, R: 3.4 }, c_lamp: { m: 95, h: 4, arm: [0.3, 0.3], ah: 3.6, v: 3, R: 0.6 }, tc: { m: 110, h: 4.9, arm: [0.6, 0.6], ah: 4.4, v: 3.4, R: 0.4 }, tcB: { m: 190, h: 6.8, arm: [1.7, 1.7], ah: 6.2, v: 4.4, R: 0.4 }, bol: { m: 48, h: 2.5, arm: [0.15, 0.15], ah: 2.4, v: 2.2, R: 0.4 }, low: { m: 14, h: 0.8, arm: [0.06, 0.06], ah: 0.75, v: 1.6, R: 0.4 } };
// погасшая копия материала
export function dark(m) { let d = DARK.get(m); if (!d) { d = m.clone(); d.onBeforeCompile = m.onBeforeCompile; d.customProgramCacheKey = m.customProgramCacheKey; if (d.emissive) { d.emissive.setRGB(0, 0, 0); d.emissiveIntensity = 0; } DARK.set(m, d); } return d; }
// у геометрии района светящиеся детали становятся матовым стеклом
export function unlit(g) { let q = OFFG.get(g); if (q) return q; const K = g.attributes.aK, C = g.attributes.aC, on = new Set([SI.glow, SI.warm, SI.glowS]); q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); if (g.index) q.setIndex(g.index); if (K) { const k = K.array.slice(), c = C.array.slice(); for (let i = 0; i < K.count; i++) if (on.has(k[i * 4])) { k[i * 4] = SI.smooth; c[i * 4] = 150; c[i * 4 + 1] = 148; c[i * 4 + 2] = 140; } q.setAttribute('aK', new THREE.BufferAttribute(k, 4, false)); q.setAttribute('aC', new THREE.BufferAttribute(c, 4, true)); } OFFG.set(g, q); return q; }
export class Pole {
  // parts() → [[сетка, материал], …]; hide(да/нет) — убрать с места; light(да/нет) — свет вокруг
  constructor(k, x, y, z, r, parts, hide, light) { this.K = KINDS[k]; this.x = x; this.y = y; this.z = z; this.r = r; this.parts = parts; this.hide = hide; this.light = light; this.down = false; this.s = null; }
}
export class Poles {
  constructor(play) { this.p = play; this.L = []; }
  knock(s) {
    const o = s.pole, K = o.K, P = !o.down && o.parts(); if (!P) return null; o.down = s.off = true; o.s = s; o.hide(true); o.light?.(false);
    const g = new THREE.Group(); for (const [q, m] of P) { const a = new THREE.InstancedMesh(q, m, 1); a.setMatrixAt(0, ID); a.castShadow = !m.transparent; a.receiveShadow = true; g.add(a); }
    const hy = K.h / 2, b = K.box ? new Body(K.m, K.box[0], hy, K.box[2], hy * 0.85) : new Body(K.m, 0.13, hy, 0.13, hy * 0.92); b.pole = o; b.mu = 0.7; b.e = 0.16; if (!K.box) { b.L = []; for (const j of [-0.16, 0.16]) for (const i of [-0.16, 0.16]) b.L.push({ x: i, y: -b.cy, z: j, w: 0, r: new THREE.Vector3() }); for (const e of K.az ? [-K.az[0], K.az[1]] : [-K.arm[0], K.arm[1]]) for (const j of [-0.14, 0.14]) b.L.push({ x: K.az ? j : e, y: K.ah - b.cy, z: K.az ? e : j, w: 0, r: new THREE.Vector3() }); for (const i of [-0.1, 0.1]) b.L.push({ x: i, y: K.h - b.cy, z: 0, w: 0, r: new THREE.Vector3() }); }
    b.at = new THREE.Vector3(0, b.cy, 0); b.q.setFromAxisAngle(AX, o.r); b.p.set(o.x, o.y + b.cy, o.z); this.p.c.phys.add(b); const f = { g, s, o, b, t: 0, st: 0 }; this.p.set(f); this.p.c.scene.add(g); this.L.push(f); if (this.L.length > 26) this.back(0); return b;
  }
  free(f) { this.p.c.scene.remove(f.g); for (const a of f.g.children) a.dispose(); if (f.b) { this.p.c.phys.del(f.b); f.b = null; } }
  back(i) { const [f] = this.L.splice(i, 1); this.free(f); f.o.down = false; if (f.o.s) f.o.s.off = false; f.o.hide(false); f.o.light?.(true); }
  clear() { while (this.L.length) this.back(0); }
  move() { for (const f of this.L) if (f.b && !f.st && (!f.b.sleep || !f.set)) { this.p.set(f); f.o.follow?.(f.g); f.set = f.b.sleep; } }
  // место свободно: ни игрока, ни машин потока
  clearAt(f, x, z) { const o = f.o, H = (f.o.K.az || f.o.K.arm)[1] + 1.2; if (Math.hypot(o.x - x, o.z - z) < 5 + H * 0.3) return false; for (const c of this.p.c.ed.traffic.cars) if (Math.abs(c.x - o.x) + Math.abs(c.z - o.z) < 5) return false; return true; }
  update(dt, x, z) {
    for (let i = this.L.length - 1; i >= 0; i--) { const f = this.L[i], o = f.o; f.t += dt;
      // короткий столбик, который машина толкает перед собой стоя, всё равно заваливается: по ходу движения, а если встал — куда попало
      if (!f.st && !o.K.box && f.b.up > 0.72 && f.t > 0.12) { const b = f.b, v = Math.hypot(b.v.x, b.v.z), a = v > 0.4 ? Math.atan2(b.v.x, b.v.z) : (f.a ??= o.x * 7.3 + o.z), k = Math.min(dt, 0.05) * 9; b.sleep = false; b.rest = 0; b.w.x += Math.cos(a) * k; b.w.z -= Math.sin(a) * k; f.set = false; }
      if (!f.st) { const p = f.b.p, d = Math.min(Math.hypot(o.x - x, o.z - z), Math.hypot(p.x - x, p.z - z)); if (f.t > 6 && d > 130) { this.back(i); continue; } if (f.t > LIE && this.clearAt(f, x, z)) { f.st = 1; f.t = 0; f.y0 = f.g.position.y; this.p.c.phys.del(f.b); f.b = null; } }
      else if (f.st === 1) { f.g.position.y = f.y0 - (f.t / SINK) ** 2 * 1.1; o.follow?.(f.g); if (f.t > SINK) { f.st = 2; f.t = 0; f.g.quaternion.setFromAxisAngle(AX, o.r); f.g.position.set(o.x, o.y, o.z); f.g.scale.set(1, 0.01, 1); o.grown?.(); } }
      else { const k = Math.min(1, f.t / RISE), e = 1 - (1 - k) ** 3; f.g.scale.set(1, Math.max(0.01, e), 1); if (k >= 1) this.back(i); }
    }
  }
}
