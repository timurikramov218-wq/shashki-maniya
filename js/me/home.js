// Дома внутри: комнаты и мебель (models/home.glb — белая вилла, home2.glb — дом с одним гаражом; собирает tools/prep_home.mjs, свет считает tools/bake_home.py) и прогулка пешком.
// Модель одна на все дома этого вида: она стоит в том, что ближе к камере. Свет по вершинам: _bake = лампы r, g, b и небо из окон (корень, лампы — от 0 до 4)
import * as THREE from 'three';
import { MODELS, prefetchModel, loadModels } from '../cars.js';
import { INNER } from './villa.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const U = { uDay: { value: new THREE.Color(1, 1, 1) }, uLamp: { value: 1 }, uEnvK: { value: 1 }, uEx: { value: 1 } };
const LOOK = {
  oak: { r: 0.42, env: 0.8 }, walnut: { r: 0.45, env: 0.7 }, marb: { r: 0.14, env: 1 }, mark: { r: 0.12, env: 1.1 }, paint: { r: 0.9, env: 0.3, side: 2, back: 1 }, gloss: { r: 0.24, env: 0.9 }, metal: { r: 0.3, metal: 1, env: 1.3 }, mirror: { r: 0.03, metal: 1, env: 1.5, c: 0xe9edf0 },
  glow: { em: 2.6 }, neon: { em: 3 }, shade: { em: 0.85, r: 1, side: 2 }, lampglow: { em: 2 }, screen: { em: 1.05, r: 0.35, map: 1 }, pic: { r: 0.6, env: 0.5 }, linen: { env: 0.4 }, boucle: { env: 0.35 }, rug: { env: 0.2 }, leather: { r: 0.45, env: 0.7 },
  glass: { r: 0.04, op: 0.22, env: 1.6 }, pane: { r: 0.03, op: 0.07, env: 0.9 }, water: { r: 0.03, op: 0.5, env: 1.4 }, sheer: { r: 1, op: 0.42, env: 0.2, side: 2, thin: 1 },
};
function finish(m, g) {
  const k = m.name, q = LOOK[k] || {}, own = !!LOOK[k], col = !!g.attributes._col; m.vertexColors = false; if (own) { m.roughness = q.r ?? m.roughness; m.metalness = q.metal || 0; if (q.c) m.color.setHex(q.c); } m.envMapIntensity = q.env ?? 0.8; if (q.side) m.side = THREE.DoubleSide;
  if (q.op) { m.transparent = true; m.opacity = q.op; m.depthWrite = false; } if (/ceiling_lamp_01_glass|ceiling_globe/.test(k)) { m.transparent = true; m.opacity = 0.35; m.depthWrite = false; } if (m.normalScale) m.normalScale.setScalar(own ? 0.8 : 1);
  for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4;
  const em = q.em || (/arm_01_light|ceiling_globe/.test(k) ? 1.6 : 0);
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _bake; varying vec4 vBake;' + (col ? 'attribute vec3 _col; varying vec3 vCol;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = _bake * _bake * vec4(4., 4., 4., 1.);' + (col ? 'vCol = _col * _col;' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBake; uniform vec3 uDay; uniform float uLamp, uEnvK, uEx;' + (col ? 'varying vec3 vCol;' : ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (col ? 'diffuseColor.rgb *= vCol;' : ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (em ? `totalEmissiveRadiance += diffuseColor.rgb * ${em.toFixed(2)} * ${k === 'screen' ? '1.' : '(.3 + .7 * uLamp)'};` : ''))
      // рассеянный свет — готовый; отражения слабеют там, где темно; солнце — только там, где видно небо
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 hl = uDay * vBake.a + vBake.rgb * uLamp; hl = hl / (1. + max(max(hl.r, hl.g), hl.b) * .3); reflectedLight.indirectDiffuse = material.diffuseColor * hl${q.thin ? ' * 1.6' : ''}; reflectedLight.indirectSpecular *= clamp(dot(hl, vec3(.33)) * 1.1 + .05, 0., 1.4) * uEnvK; float sk = smoothstep(.006, .05, vBake.a); reflectedLight.directDiffuse *= sk; reflectedLight.directSpecular *= sk; ${q.back ? 'if (!gl_FrontFacing) { reflectedLight.indirectDiffuse = material.diffuseColor * uDay * .12; reflectedLight.indirectSpecular *= 0.; reflectedLight.directDiffuse *= 0.; reflectedLight.directSpecular *= 0.; } ' : ''}reflectedLight.indirectDiffuse *= uEx; reflectedLight.indirectSpecular *= uEx; totalEmissiveRadiance *= uEx; }`); };
  m.customProgramCacheKey = () => 'home' + (col ? 1 : 0) + em + (k === 'screen') + (q.thin || 0) + (q.back || 0) + 'b'; return m;
}

const ENV = { t: null };
// отражения комнаты: снимок зала лежит в модели картинкой (корень яркости, до 4)
function envOf(tex, R) { const i = tex.image, c = document.createElement('canvas'), w = c.width = i.width, h = c.height = i.height, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, w, h).data, f = new Uint16Array(w * h * 4); for (let j = 0; j < w * h; j++) for (let k = 0; k < 4; k++) f[j * 4 + k] = THREE.DataUtils.toHalfFloat(k === 3 ? 1 : (d[((h - 1 - (j / w | 0)) * w + j % w) * 4 + k] / 255) ** 2 * 4); const t = new THREE.DataTexture(f, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const P = new THREE.PMREMGenerator(R), r = P.fromEquirectangular(t).texture; t.dispose(); P.dispose(); return r; }

// какой дом — какая модель
export const KIND = { vila6: 'home', vila2: 'home2' };
const TEX = new Map();   // одинаковые картинки двух домов — один раз в видеопамяти
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), ease = t => t * t * (3 - 2 * t);
export class Home {
  constructor(renderer) { this.R = renderer; this.group = new THREE.Group(); this.group.visible = false; this.on = false; this.e = null; this.yaw = this.pitch = 0; this.p = new THREE.Vector3(); this.mv = [0, 0]; this.bob = 0; this.K = {}; this.busy = {}; this.seat = null; }
  build(id = 'vila6') {
    const o = MODELS.get(KIND[id]); if (!o || this.K[id]) return; let env = null; const k = { o }; o.updateMatrixWorld(true);
    o.traverse(q => { if (q.userData.plan) k.plan = JSON.parse(q.userData.plan); if (!q.isMesh) return; const m = q.material, uv = m.userData.uv; if (m.emissiveMap) { env = m.emissiveMap; m.emissiveMap = null; m.emissive.setHex(0); } if (!m.userData.k) { m.userData.k = 1; for (const t of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[t]) { const n = m.name + t, a = TEX.get(n); if (a) { if (a !== m[t].source) { m[t].source.data?.close?.(); m[t].source = a; m[t].needsUpdate = true; } } else TEX.set(n, m[t].source); if (uv && !/ness/.test(t)) { const c = m[t] = m[t].clone(); c.repeat.set(uv, uv); c.wrapS = c.wrapT = THREE.RepeatWrapping; } } } finish(m, q.geometry); q.castShadow = false; q.receiveShadow = !m.transparent; q.matrixAutoUpdate = false; if (m.transparent) q.renderOrder = 2; });
    if (env) { const t = envOf(env, this.R); o.traverse(q => { if (q.isMesh) q.material.envMap = t; }); } o.visible = false; this.group.add(o); this.K[id] = k; this.po = null;
  }
  get ready() { return !!(this.e && this.K[this.e.id]); }
  get plan() { return this.K[this.e.id].plan; }
  // камера x, y, z и дома карты: ближайший дом получает комнаты
  sync(L, x, y, z, night) {
    let b = null, d = 1e9; for (const e of L) if (KIND[e.id]) { const q = Math.hypot(e.o.x - x, e.o.z - z); if (q < d) { d = q; b = e; } }
    if (b && d < 260 && !this.K[b.id] && !this.busy[b.id]) { const k = b.id, n = KIND[k]; this.busy[k] = true; (async () => { try { await loadModels([[n, 'models/' + n + '.glb']]); this.build(k); } catch (e) { console.warn('home', e); } if (!this.K[k]) setTimeout(() => { this.busy[k] = false; }, 15000); })(); }
    if (!this.on && b) this.e = b; const e = this.e; this.d = d; const v = !!(this.ready && e && (this.on || (d < (this.group.visible ? 60 : 54) && Math.abs(y - e.o.y) < 40))); this.group.visible = v; INNER.value.set(0, -1e6, 0); if (!v) return; for (const k in this.K) this.K[k].o.visible = k === e.id; INNER.value.set(e.o.x, e.o.y, e.o.z);
    this.group.position.set(e.o.x, e.o.y, e.o.z); this.group.rotation.y = e.o.r; this.light(night);
  }
  // ночью камера «открыта» сильнее и свечение ярче — в комнатах держим дневные, иначе всё белое
  glow(L, dt) { U.uEx.value = Math.min(1, 0.84 / L.exposure); const w = this.on || (this.ready && this.group.visible && this.d < 9) ? 1 : 0; if (w !== this.po) { this.po = w; this.group.traverse(o => { if (o.isMesh) { const m = o.material; m.polygonOffset = !!w; m.polygonOffsetFactor = -0.5; m.polygonOffsetUnits = -150; } }); } this.gk = (this.gk || 0) + (w - (this.gk || 0)) * Math.min(1, dt * 4); return L.bloom + (Math.min(L.bloom, 0.2) - L.bloom) * this.gk; }
  light(n) { this.n = n; const k = 1 - n; U.uDay.value.setRGB(0.05 * n + 3.1 * k, 0.065 * n + 3.25 * k, 0.1 * n + 3.5 * k); U.uLamp.value = 0.62 + 0.12 * n; U.uEnvK.value = 1; }
  // координаты участка ↔ мира
  toLot(x, z, e = this.e) { const a = x - e.o.x, b = z - e.o.z; return [a * e.c - b * e.s, a * e.s + b * e.c]; }
  toWorld(u, v, e = this.e) { return [e.o.x + u * e.c + v * e.s, e.o.z - u * e.s + v * e.c]; }
  // машина стоит в гараже этой виллы
  parked(x, z, v) { if (!this.ready || !this.e || this.on || Math.abs(v) > 0.6 || this.d > 60) return false; const [a, b] = this.toLot(x, z), r = this.e.W.room; return a > r[0] && a < r[2] && b > r[1] && b < r[3]; }
  height(u, v) { const S = this.plan.steps, F = this.plan.F, G = 0.066, r = this.e.W.room; if (u > S.x0 && v > S.z0 - 0.3 && v < S.z1 + 0.3 && u < S.x1) return F + (G - F) * clamp((u - S.x0) / (S.x1 - S.x0), 0, 1); return u >= S.x1 - 0.01 && v > r[1] ? G : u > r[0] && v > r[1] && !(v > S.z0 && v < S.z1) ? G : F; }
  can(u, v) {
    const r = 0.22, P = this.plan, G = this.garage; const inn = (a, b) => P.free.some(q => a >= q[0] && a <= q[2] && b >= q[1] && b <= q[3]) || (a >= G[0] && a <= G[2] && b >= G[1] && b <= G[3]);
    if (!inn(u, v)) return false; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (!inn(u + Math.cos(a) * r, v + Math.sin(a) * r)) return false; }
    const hit = q => u > q[0] - r && u < q[2] + r && v > q[1] - r && v < q[3] + r; return !P.solid.some(hit) && !this.cars.some(hit);
  }
  // выйти из машины: встаём у ступеней в дом, лицом к гостиной
  enter(x, z) { const [a, b] = this.toLot(x, z), r = this.e.W.room; this.garage = [r[0] + 0.02, r[1] + 0.65, r[2] - 0.75, r[3] - 0.05]; this.cars = [[a - 1.0, b - 2.35, a + 1.0, b + 2.35]]; const S = this.plan.start || [4.5, 7.1, Math.PI / 2], st = this.plan.steps; [this.u, this.v] = S; if (!this.can(this.u, this.v)) for (let i = 0, m = 1e9; i < 900; i++) { const u = S[0] - 1.2 + (i % 30) * 0.1, v = S[1] - 1.5 + (i / 30 | 0) * 0.1, d = Math.hypot(u - S[0], v - S[1]); if (d < m && u > r[0] && v > r[1] && this.can(u, v)) { m = d; this.u = u; this.v = v; } } this.seat = null; this.up = false; this.yaw = S[2]; this.pitch = -0.03; this.vu = this.vv = 0; this.y = this.height(this.u, this.v); this.bob = 0; this.on = true; }
  leave() { this.on = false; this.seat = null; this.up = false; this.mv[0] = this.mv[1] = 0; }
  // палец вправо — голова вправо (лёжа и сидя — тоже, но не дальше плеча)
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.2, 1.2); const s = this.seat; if (s) this.yaw = s[4] + clamp(wrap(this.yaw - s[4]), -2.1, 2.1); }
  turn(a) { this.look(a, 0); }
  // место рядом, где можно сесть или лечь: [вид, x, y, z, поворот]
  near() { if (this.seat || !this.on) return null; let b = null, m = 1.35; for (const q of this.plan.seats || []) { const x = q[1] - this.u, z = q[3] - this.v, d = Math.hypot(x, z); if (d > 1.7) continue; const a = Math.abs(wrap(Math.atan2(-x, -z) - this.yaw)), k = d + (d < 0.7 ? 0.2 : 0.55) * a; if (k < m) { m = k; b = q; } } return b; }
  // сесть, лечь; встать — туда, где стоял
  take(q) { if (!q || this.seat) return; this.back = [this.u, this.v, this.yaw]; this.seat = q; this.t = 0; this.from = [this.u, this.y + 1.66, this.v, this.yaw, this.pitch]; this.vu = this.vv = 0; const l = q[0] !== 's', S = Math.sin(q[4]), C = Math.cos(q[4]), b = q[0] === 'l' ? 0 : l ? 0.1 : 0.06; this.to = [q[1] + S * b, q[2] + (q[0] === 'l' ? 0.3 : l ? 0.62 : 0.74), q[3] + C * b, q[4], q[0] === 'l' ? 0.12 : l ? -0.12 : -0.04]; }
  rise() { if (!this.seat) return; const c = this.pos(); this.from = [...c, this.yaw, this.pitch]; [this.u, this.v] = this.back; const y = this.height(this.u, this.v); this.y = y; this.to = [this.u, y + 1.66, this.v, this.yaw, -0.03]; this.t = 0; this.seat = null; this.up = true; }
  // глаза, пока садимся, сидим и встаём
  pos() { const k = ease(clamp(this.t, 0, 1)), a = this.from, b = this.to; return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k); }
  // f — вперёд, s — вправо (−1…1)
  step(dt, f, s, run) {
    if (this.seat || this.up) { const t0 = this.t; this.t = Math.min(1, t0 + dt / 0.85); if (t0 < 1) { const g = (ease(this.t) - ease(t0)) / (1 - ease(t0) || 1); this.yaw += wrap(this.to[3] - this.yaw) * g; this.pitch += (this.to[4] - this.pitch) * g; } else if (this.up) this.up = false; else if (Math.max(Math.abs(f), Math.abs(s)) > 0.6) { this.hold = (this.hold || 0) + dt; if (this.hold > 0.25) { this.hold = 0; this.rise(); } } else this.hold = 0; return; }
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; } const sp = run ? 4.2 : 2.5, S = Math.sin(this.yaw), C = Math.cos(this.yaw), tu = (-S * f + C * s) * sp, tv = (-C * f - S * s) * sp, k = 1 - Math.exp(-dt * 11); this.vu += (tu - this.vu) * k; this.vv += (tv - this.vv) * k;
    const n = Math.max(1, Math.ceil(Math.hypot(this.vu, this.vv) * dt / 0.06)), a = this.vu * dt / n, b = this.vv * dt / n; for (let i = 0; i < n; i++) { if (this.can(this.u + a, this.v + b)) { this.u += a; this.v += b; } else if (this.can(this.u + a, this.v)) { this.u += a; this.vv *= 0.5; } else if (this.can(this.u, this.v + b)) { this.v += b; this.vu *= 0.5; } else { this.vu = this.vv = 0; break; } }
    const v = Math.hypot(this.vu, this.vv); this.bob += v * dt; this.y += (this.height(this.u, this.v) - this.y) * (1 - Math.exp(-dt * 14)); this.amp = (this.amp || 0) + (Math.min(1, v / 2) - (this.amp || 0)) * Math.min(1, dt * 6);
  }
  camera(cam) { const e = this.e, q = this.seat || this.up ? this.pos() : [this.u, this.y + 1.66 + Math.sin(this.bob * 4.6) * 0.018 * (this.amp || 0), this.v], [x, z] = this.toWorld(q[0], q[2]), y = e.o.y + q[1]; cam.position.set(x, y, z); cam.rotation.set(this.pitch, this.yaw + e.o.r, 0, 'YXZ'); const f = innerWidth > innerHeight ? 66 : 80; if (cam.fov !== f || cam.near !== 0.08) { cam.fov = f; this.nr ??= cam.near; cam.near = 0.08; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); }
  restore(cam) { if (this.nr != null) { cam.near = this.nr; this.nr = null; cam.updateProjectionMatrix(); } }
}
export { prefetchModel };
