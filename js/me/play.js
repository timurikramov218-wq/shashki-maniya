// Живой город под колёсами: драг-полоса с «ёлкой» и секундомером, табло скорости, вспышка камеры, лёгкие предметы разлетаются от удара.
import * as THREE from 'three';
import { PROP, PAINT } from './props.js';
import { Body, massOf } from './phys.js';
import { TREE, TIMES, RADAR, led } from './sea.js';
import { RT } from './roads.js';
import { Fuel } from './fuel.js';
import { Wash } from './wash.js';
import { Poles } from './poles.js';
const D402 = 402.3, D201 = 201.2, AX = new THREE.Vector3(), ID = new THREE.Matrix4(), WHITE = new THREE.Color(1, 1, 1);
const sec = t => t.toFixed(3), all = v => { for (const k in TREE) TREE[k] = 0; Object.assign(TREE, v); };

export class Play {
  constructor(city) { this.c = city; this.fly = []; this.jets = []; this.poles = new Poles(this); this.st = 'off'; this.best = +localGet('drag402') || 0; led(TIMES, [['ДРАГ 402 м', '#ffb020'], ['ВСТАНЬ НА ЛИНИЮ', '#9fe870', 0.6]]); led(RADAR, [['0', '#5dff7a']]); }
  enter() {
    const e = this.c.ed, L = [...e.objs.list.values()]; this.cams = L.filter(o => o.k === 'd_cam'); this.rad = L.filter(o => o.k === 'd_radar'); this.lines = [];
    // старт: ёлки у драг-дороги; ёлка смотрит на гонщика
    for (const c of e.roads.CH) { if (c.t !== 'drag') continue; const P = c.p, len = P[P.length - 1].s, tr = L.filter(o => o.k === 'd_tree').map(o => { let b = null, bd = 14; for (const p of P) { const d = Math.hypot(p.x - o.x, p.z - o.z); if (d < bd) { bd = d; b = p; } } return b && { p: b, o }; }).filter(Boolean)[0];
      const f = tr ? (Math.sin(tr.o.r) * tr.p.dx + Math.cos(tr.o.r) * tr.p.dz < 0 ? 1 : -1) : 1, s = tr ? tr.p.s - 12 * f : 30, at = P.reduce((a, b) => Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a), k = s - at.s; if (f > 0 ? len - s < 210 : s < 210) continue; this.lines.push({ x: at.x + at.dx * k, z: at.z + at.dz * k, dx: at.dx * f, dz: at.dz * f, w: RT.drag.hwO, long: (f > 0 ? len - s : s) > D402 + 25 }); }
    this.reset(); (this.fuel ||= new Fuel(this)).enter(); (this.wash ||= new Wash(this)).enter();
  }
  leave() { this.reset(); this.poles.clear(); this.fuel?.leave(); this.wash?.leave(); while (this.fly.length) this.gone(0); this.c.phys.clear(); for (const j of this.jets) this.c.scene.remove(j.m); this.jets = []; }
  reset() { this.st = 'off'; all({}); this.show(null); }
  // строка заезда поверх игры
  show(h, cls = '') { let b = this.el; if (!b) { b = this.el = document.createElement('div'); b.className = 'cdrag'; document.getElementById('hud').append(b); } if (h === null) { b.hidden = true; this.html = null; return; } b.hidden = false; if (h !== this.html) { b.innerHTML = this.html = h; b.className = 'cdrag ' + cls; } }
  drag(dt, x, z, P) {
    const v = Math.abs(P.vx); let L = this.L; if (this.st === 'off' || this.st === 'near') { L = null; for (const q of this.lines) if (Math.abs((x - q.x) * -q.dz + (z - q.z) * q.dx) < q.w && Math.abs((x - q.x) * q.dx + (z - q.z) * q.dz) < 45 && P._fx * q.dx + P._fz * q.dz > 0.85) L = q; this.L = L; if (!L) { if (this.st === 'near') this.reset(); return; } }
    const nose = (x - L.x) * L.dx + (z - L.z) * L.dz + 2.3, off = Math.abs((x - L.x) * -L.dz + (z - L.z) * L.dx) > L.w + 3; this.tm = (this.tm || 0) + dt;
    if (off && this.st !== 'done') { this.reset(); return; }
    switch (this.st) {
      case 'off': case 'near':
        this.st = 'near'; if (nose > -3.2 && nose < 0.9) { if (v < 0.6) { this.st = 'stage'; this.tm = 0; this.n0 = nose; all({ st: 1 }); this.show('<b>Готов</b><small>жди зелёный</small>'); } else this.show('<b>Тормози на линии</b>'); } else if (nose <= -3.2) this.show(`<b>До линии ${Math.max(1, Math.round(-nose - 1.5))} м</b><small>подъезжай медленно</small>`); else if (nose > 0.9 && v < 4) this.show('<b>Сдай назад</b><small>ты за линией старта</small>'); else this.show(null); break;
      case 'stage': {
        const t = this.tm - 1.1, moved = Math.abs(nose - this.n0) > 0.35; if (moved) { if (t < 0) { this.st = 'near'; all({}); return; } this.st = 'done'; this.tm = 0; all({ r: 1 }); this.show('<b>Фальстарт</b><small>вернись на линию и попробуй ещё раз</small>', 'bad'); led(TIMES, [['ФАЛЬСТАРТ', '#ff4030']]); return; }
        all({ st: 1, a1: +(t > 0 && t < 1.5), a2: +(t > 0.5 && t < 1.5), a3: +(t > 1 && t < 1.5), g: +(t >= 1.5) }); if (t >= 1.5) { this.st = 'run'; this.T = 0; this.re = null; this.t100 = this.t201 = 0; } break; }
      case 'run': {
        this.T += dt; const d = nose - this.n0; if (this.re === null && d > 0.35) this.re = this.T; if (this.re === null) { this.show('<b>Газ!</b>', 'go'); if (this.T > 8) this.reset(); return; }
        const T = this.T - this.re, fr = v > 1 ? (nose - (this.t201 ? D402 : D201)) / v : 0; if (!this.t100 && v * 3.6 >= 100) this.t100 = T; if (!this.t201 && nose >= D201) { this.t201 = T - fr; if (!L.long) return this.finish(this.t201, v, '201 м'); }
        if (nose >= D402) return this.finish(T - (nose - D402) / Math.max(1, v), v, '402 м'); if (T > 1.5 && v < 0.5 || T > 60) { this.reset(); return; } this.show(`<b>${T.toFixed(2)}</b><small>${Math.max(0, Math.round(nose))} м</small>`, 'go'); break; }
      case 'done': if (this.tm > 9 || this.tm > 2.5 && nose < -3 && nose > -40) this.reset(); break;
    }
  }
  finish(t, v, n) {
    const rec = n === '402 м' && (!this.best || t < this.best); if (rec) { this.best = t; localSet('drag402', t.toFixed(3)); } this.st = 'done'; this.tm = 0; all({}); const km = Math.round(v * 3.6); this.last = { t, km, re: this.re, t100: this.t100, t201: this.t201 };
    this.show(`<b>${n}: ${sec(t)} с</b><small>${km} км/ч на финише · реакция ${this.re.toFixed(2)} с${this.t100 ? ' · 0–100 за ' + this.t100.toFixed(2) + ' с' : ''}</small><small>${rec ? 'Новый рекорд!' : this.best ? 'Рекорд ' + sec(this.best) + ' с' : ''}</small>`, rec ? 'rec' : 'go'); led(TIMES, [[sec(t), rec ? '#5dff7a' : '#ffb020'], [km + ' КМ/Ч', '#f4f4f0', 0.6]]);
  }
  // предмет сорвало с места: дальше он — твёрдое тело (падает, катится, ложится). Рисуется той же сеткой, что и на месте
  knock(s) {
    if (s.pole) return this.poles.knock(s); const o = s.o, e = this.c.ed, k = e.objs.props.get(o); if (s.off || !k || !e.objs.props.drop(o)) return null; s.off = true;
    const P = PROP[o.k], sc = P.sc ? o.sc || 1 : 1, B = k.box, m = massOf(o.k), hx = (B.max.x - B.min.x) / 2 * sc, hy = (B.max.y - B.min.y) / 2 * sc, hz = (B.max.z - B.min.z) / 2 * sc, g = new THREE.Group(), tint = P.pal || (P.pt ? PAINT : null);
    for (const [q, mt] of k.parts) { const a = new THREE.InstancedMesh(q, mt, 1); a.setMatrixAt(0, ID); if (tint && (!P.pal || mt.name === 'paint')) a.setColorAt(0, tint[(o.v || 0) % tint.length]); else if (tint) a.setColorAt(0, WHITE); a.castShadow = !mt.transparent; a.receiveShadow = true; if (mt.userData.depth) a.customDepthMaterial = mt.userData.depth; g.add(a); } g.scale.setScalar(sc);
    const cy = 2 * hy * (o.k[0] === 'm' ? 0.36 : hy > 1 ? 0.46 : 0.42), b = new Body(m, Math.max(hx, 0.05), hy, Math.max(hz, 0.05), cy); b.mu = o.k[0] === 'm' ? 0.5 : 0.78; b.e = o.k[0] === 'm' ? 0.1 : m < 50 ? 0.38 : 0.22; b.o = o; b.at = new THREE.Vector3((B.min.x + B.max.x) / 2 * sc, B.min.y * sc + cy, (B.min.z + B.max.z) / 2 * sc); b.q.setFromAxisAngle(AX.set(0, 1, 0), o.r); b.p.copy(b.at).applyQuaternion(b.q); b.p.x += o.x; b.p.y += o.y; b.p.z += o.z; this.c.phys.add(b);
    const f = { g, s, o, b, t: 0 }; this.set(f); this.c.scene.add(g); this.fly.push(f); if (o.k === 'c_hydr') this.jet(o); if (this.fly.length > 40) this.gone(0); return b;
  }
  set(f) { const { g, b } = f; g.quaternion.copy(b.q); g.position.copy(b.at).applyQuaternion(b.q).negate().add(b.p); }
  gone(i) { const [f] = this.fly.splice(i, 1); this.c.scene.remove(f.g); for (const a of f.g.children) a.dispose(); this.c.phys.del(f.b); this.back(f); }
  back(f) { f.s.off = false; this.c.ed.objs.props.put(f.o); }
  // сбитый гидрант бьёт водой
  jet(o) {
    const n = 220, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), r = new Float32Array(n * 2); for (let i = 0; i < n; i++) { r[i * 2] = Math.random(); r[i * 2 + 1] = Math.random(); } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(r, 2)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 7);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'attribute vec2 rnd; uniform float t, k; varying float vA; void main() { float q = fract(rnd.x + t * 0.75) * 1.35, a = rnd.y * 6.2832; vec3 p = vec3(cos(a) * q * (0.35 + rnd.x), max(0.0, (9.5 * k * q - 7.0 * q * q)), sin(a) * q * (0.35 + rnd.x)); vA = (1.0 - q / 1.35) * k; vec4 e = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(260.0 * (0.5 + q) / -e.z, 2.0, 60.0); }', fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.82, 0.9, 0.95), smoothstep(0.5, 0.1, d) * 0.4 * vA); }' });
    const p = new THREE.Points(g, m); p.position.set(o.x, o.y, o.z); p.renderOrder = 70; this.c.scene.add(p); this.jets.push({ m: p, t: 0 });
  }
  // после шага физики — поставить сбитые предметы туда, где они сейчас
  move() { this.poles.move(); for (const f of this.fly) if (!f.b.sleep || !f.set) { this.set(f); f.set = f.b.sleep; } }
  update(dt, x, z, P) {
    if (dt <= 0) return; P._fx = Math.sin(P.psi); P._fz = Math.cos(P.psi); if (this.lines?.length) this.drag(dt, x, z, P); this.fuel?.update(dt, x, z, P); this.wash?.update(dt, x, z, P); const v = Math.abs(P.vx) * 3.6;
    // табло «ваша скорость»: ближайшее впереди
    if (this.rad?.length && (this.rT = (this.rT || 0) - dt) < 0) { this.rT = 0.15; let on = false; for (const o of this.rad) { const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); if (d < 110 && dx * P._fx + dz * P._fz > 0) on = true; } const n = on ? Math.round(v) : -1; if (n !== this.rN) { this.rN = n; led(RADAR, [[n < 0 ? '--' : '' + n, n > 62 ? '#ff4030' : '#5dff7a']]); } }
    // камера снимает превышение
    this.cT = (this.cT || 0) - dt; if (this.cT < 0 && v > 72) for (const o of this.cams || []) if (Math.abs(o.x - x) < 26 && Math.abs(o.z - z) < 26 && Math.hypot(o.x - x, o.z - z) < 24) { this.cT = 8; this.flash(Math.round(v)); break; }
    this.poles.update(dt, x, z);
    // вещь возвращается на место, когда игрок уехал и не видит ни её, ни места, где она стояла
    for (let i = this.fly.length - 1; i >= 0; i--) { const f = this.fly[i], p = f.b.p; f.t += dt; if (f.t > 20 && Math.min(Math.hypot(f.o.x - x, f.o.z - z), Math.hypot(p.x - x, p.z - z)) > (f.b.m > 900 ? 130 : 80)) this.gone(i); }
    for (let i = this.jets.length - 1; i >= 0; i--) { const j = this.jets[i], u = j.m.material.uniforms; j.t += dt; u.t.value = j.t; u.k.value = Math.min(1, j.t * 3, (22 - j.t) / 3); if (j.t > 22) { this.c.scene.remove(j.m); j.m.geometry.dispose(); j.m.material.dispose(); this.jets.splice(i, 1); } }
  }
  flash(v) { const d = document.createElement('div'); d.className = 'cflash'; document.getElementById('hud').append(d); setTimeout(() => d.remove(), 420); const t = document.createElement('div'); t.className = 'toast'; t.textContent = `Камера: ${v} км/ч`; document.getElementById('hud').append(t); setTimeout(() => t.remove(), 1600); this.shots = (this.shots || 0) + 1; }
}
function localGet(k) { try { return localStorage.getItem('sm-' + k); } catch { return null; } }
function localSet(k, v) { try { localStorage.setItem('sm-' + k, v); } catch { /* нет хранилища */ } }
