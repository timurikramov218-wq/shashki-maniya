// Живой город под колёсами: драг-полоса с «ёлкой» и секундомером, табло скорости, вспышка камеры, лёгкие предметы разлетаются от удара.
import * as THREE from 'three';
import { PROP } from './props.js';
import { TREE, TIMES, RADAR, led } from './sea.js';
import { RT } from './roads.js';
import { Fuel } from './fuel.js';
const D402 = 402.3, D201 = 201.2, Q = new THREE.Quaternion(), AX = new THREE.Vector3();
const sec = t => t.toFixed(3), all = v => { for (const k in TREE) TREE[k] = 0; Object.assign(TREE, v); };

export class Play {
  constructor(city) { this.c = city; this.fly = []; this.jets = []; this.st = 'off'; this.best = +localGet('drag402') || 0; led(TIMES, [['ДРАГ 402 м', '#ffb020'], ['ВСТАНЬ НА ЛИНИЮ', '#9fe870', 0.6]]); led(RADAR, [['0', '#5dff7a']]); }
  enter() {
    const e = this.c.ed, L = [...e.objs.list.values()]; this.cams = L.filter(o => o.k === 'd_cam'); this.rad = L.filter(o => o.k === 'd_radar'); this.lines = [];
    // старт: ёлки у драг-дороги; ёлка смотрит на гонщика
    for (const c of e.roads.CH) { if (c.t !== 'drag') continue; const P = c.p, len = P[P.length - 1].s, tr = L.filter(o => o.k === 'd_tree').map(o => { let b = null, bd = 14; for (const p of P) { const d = Math.hypot(p.x - o.x, p.z - o.z); if (d < bd) { bd = d; b = p; } } return b && { p: b, o }; }).filter(Boolean)[0];
      const f = tr ? (Math.sin(tr.o.r) * tr.p.dx + Math.cos(tr.o.r) * tr.p.dz < 0 ? 1 : -1) : 1, s = tr ? tr.p.s - 12 * f : 30, at = P.reduce((a, b) => Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a), k = s - at.s; if (f > 0 ? len - s < 210 : s < 210) continue; this.lines.push({ x: at.x + at.dx * k, z: at.z + at.dz * k, dx: at.dx * f, dz: at.dz * f, w: RT.drag.hwO, long: (f > 0 ? len - s : s) > D402 + 25 }); }
    this.reset(); (this.fuel ||= new Fuel(this)).enter();
  }
  leave() { this.reset(); this.fuel?.leave(); for (const f of this.fly) this.c.scene.remove(f.g); for (const f of this.fly) this.back(f); this.fly = []; for (const j of this.jets) this.c.scene.remove(j.m); this.jets = []; }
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
  // удар по лёгкому предмету: он улетает, машина почти не теряет ход
  hit(s, nx, nz, v) {
    const o = s.o, e = this.c.ed, k = e.objs.props.get(o); s.off = true; if (!k || !e.objs.props.drop(o)) return; const g = new THREE.Group(); const pal = PROP[o.k].pal; for (const [q, m0] of k.parts) { let m = m0; if (pal && o.v && m.name === 'paint') { m = m0.clone(); m.color.multiply(pal[o.v % pal.length]); } const a = new THREE.Mesh(q, m); a.castShadow = !m.transparent; g.add(a); } const sc = PROP[o.k].sc ? o.sc || 1 : 1, h = (k.box.max.y - Math.max(0, k.box.min.y)) * sc; g.scale.setScalar(sc); g.position.set(o.x, o.y, o.z); g.rotation.y = o.r; this.c.scene.add(g);
    const a = Math.min(26, v); this.fly.push({ g, s, o, y: o.y, r: Math.min(h * 0.35, 0.5), v: new THREE.Vector3(nx * a * 0.75, Math.min(7, 1.2 + a * 0.22), nz * a * 0.75), ax: new THREE.Vector3(nz, 0.3 * (Math.random() - 0.5), -nx).normalize(), w: Math.min(11, 2 + a * 0.45), t: 0 });
    if (o.k === 'c_hydr') this.jet(o); if (this.fly.length > 24) { const f = this.fly.shift(); this.c.scene.remove(f.g); this.back(f); }
  }
  back(f) { f.s.off = false; this.c.ed.objs.props.put(f.o); }
  // сбитый гидрант бьёт водой
  jet(o) {
    const n = 220, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), r = new Float32Array(n * 2); for (let i = 0; i < n; i++) { r[i * 2] = Math.random(); r[i * 2 + 1] = Math.random(); } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(r, 2)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 7);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'attribute vec2 rnd; uniform float t, k; varying float vA; void main() { float q = fract(rnd.x + t * 0.75) * 1.35, a = rnd.y * 6.2832; vec3 p = vec3(cos(a) * q * (0.35 + rnd.x), max(0.0, (9.5 * k * q - 7.0 * q * q)), sin(a) * q * (0.35 + rnd.x)); vA = (1.0 - q / 1.35) * k; vec4 e = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(260.0 * (0.5 + q) / -e.z, 2.0, 60.0); }', fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.82, 0.9, 0.95), smoothstep(0.5, 0.1, d) * 0.4 * vA); }' });
    const p = new THREE.Points(g, m); p.position.set(o.x, o.y, o.z); p.renderOrder = 70; this.c.scene.add(p); this.jets.push({ m: p, t: 0 });
  }
  update(dt, x, z, P) {
    if (dt <= 0) return; P._fx = Math.sin(P.psi); P._fz = Math.cos(P.psi); if (this.lines?.length) this.drag(dt, x, z, P); this.fuel?.update(dt, x, z, P); const v = Math.abs(P.vx) * 3.6;
    // табло «ваша скорость»: ближайшее впереди
    if (this.rad?.length && (this.rT = (this.rT || 0) - dt) < 0) { this.rT = 0.15; let on = false; for (const o of this.rad) { const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); if (d < 110 && dx * P._fx + dz * P._fz > 0) on = true; } const n = on ? Math.round(v) : -1; if (n !== this.rN) { this.rN = n; led(RADAR, [[n < 0 ? '--' : '' + n, n > 62 ? '#ff4030' : '#5dff7a']]); } }
    // камера снимает превышение
    this.cT = (this.cT || 0) - dt; if (this.cT < 0 && v > 72) for (const o of this.cams || []) if (Math.abs(o.x - x) < 26 && Math.abs(o.z - z) < 26 && Math.hypot(o.x - x, o.z - z) < 24) { this.cT = 8; this.flash(Math.round(v)); break; }
    for (let i = this.fly.length - 1; i >= 0; i--) { const f = this.fly[i], g = f.g; f.t += dt; if (!f.rest) { f.v.y -= 9.8 * dt; g.position.addScaledVector(f.v, dt); g.quaternion.premultiply(Q.setFromAxisAngle(AX.copy(f.ax), f.w * dt)); const y = this.c.ground(g.position.x, g.position.z), r = {}, yy = Math.max(this.c.road(g.position.x, g.position.z, g.position.y, r) ? r.y : y, y) + f.r; if (g.position.y < yy) { g.position.y = yy; if (Math.abs(f.v.y) < 1.2 && Math.hypot(f.v.x, f.v.z) < 0.8) f.rest = true; f.v.y = Math.abs(f.v.y) * 0.32; f.v.x *= 0.62; f.v.z *= 0.62; f.w *= 0.55; } }
      if (f.t > 20 && Math.hypot(f.o.x - x, f.o.z - z) > 70) { this.c.scene.remove(g); this.back(f); this.fly.splice(i, 1); } }
    for (let i = this.jets.length - 1; i >= 0; i--) { const j = this.jets[i], u = j.m.material.uniforms; j.t += dt; u.t.value = j.t; u.k.value = Math.min(1, j.t * 3, (22 - j.t) / 3); if (j.t > 22) { this.c.scene.remove(j.m); j.m.geometry.dispose(); j.m.material.dispose(); this.jets.splice(i, 1); } }
  }
  flash(v) { const d = document.createElement('div'); d.className = 'cflash'; document.getElementById('hud').append(d); setTimeout(() => d.remove(), 420); const t = document.createElement('div'); t.className = 'toast'; t.textContent = `Камера: ${v} км/ч`; document.getElementById('hud').append(t); setTimeout(() => t.remove(), 1600); this.shots = (this.shots || 0) + 1; }
}
function localGet(k) { try { return localStorage.getItem('sm-' + k); } catch { return null; } }
function localSet(k, v) { try { localStorage.setItem('sm-' + k, v); } catch { /* нет хранилища */ } }
