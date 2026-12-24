// Заправка: подъезжаешь к колонке и встаёшь — лючок открывается, пистолет сам перелетает в бак, бегут литры и сумма, потом всё возвращается на место.
// Система координат колонки: начало — середина колонки на земле, +x — к полосе, где стоит машина, z — вдоль полосы.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const PUMPS = [-23.705, -16.105, -8.505], PUMP_Z = 3.935;   // середины трёх колонок на участке
const V = THREE.Vector3, TANK = 60, PER_KM = 1.1, RATE = 2.9, N = 34, RAD = 0.021, TOP = [0.4, 2.74, 0.5], HOL = [0.44, 1.3, 0.505], LAMP = 0.35;
const GRADE = { 95: ['АИ-95', 12700], 98: ['АИ-98', 14900] }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ' '), num = (v, d = 1) => v.toFixed(d).replace('.', ',');
const get = () => { try { return JSON.parse(localStorage.getItem('sm-fuel')) || {}; } catch { return {}; } }, put = o => { try { localStorage.setItem('sm-fuel', JSON.stringify(o)); } catch { /* нет хранилища */ } };

// настоящий лючок на модели машины: метры от заднего края и от земли (снято с каждой модели; слева — то же место, что справа)
const CAP = { bmw: [1.04, 0.91], m6: [1.26, 0.865], m5: [1.02, 0.995], m5cs: [0.975, 0.95], maybach: [0.95, 1.19], g63: [1.04, 1.12], b850: [0.92, 0.96], ghost: [0.92, 1.0], wraith: [0.95, 0.98], e63: [0.97, 0.865], brabus: [0.84, 0.89], bentayga: [1.06, 1.025], gle: [1.08, 1.085], x7: [0.945, 1.1], f812: [0.875, 1.01], vantage: [0.835, 0.92], dbx: [1.06, 1.025], urus: [0.99, 1.065], rover: [0.84, 0.95], rrs: [0.62, 1.0], defender: [1.24, 1.08], sf90: [1.41, 0.7] };

// ---------- пистолет: носик вдоль +z (начало координат — у кузова), рукоять вниз ----------
let NOZ = null, IDLE = null, MAT = null;
const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i++) q.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const pipe = (P, r, c, n = 14, m = 10) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new V(...p))), n, r, m), c);
const slab = (w, h, d, x, y, z, c, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c);
const BLUE = 0x163a9c, BLACK = 0x111214, STEEL = 0x8d949b;
const END = [0, -0.235, -0.3];   // сюда входит шланг
function nozzle() {
  if (NOZ) return NOZ; const cap = (r, x, y, z, c) => paint(new THREE.SphereGeometry(r, 12, 8).translate(x, y, z), c);
  return NOZ = mergeGeometries([
    pipe([[0, 0, -0.06], [0, 0, 0.05], [0, -0.006, 0.13], [0, -0.035, 0.2]], 0.0125, STEEL), pipe([[0, 0, -0.075], [0, 0, -0.03]], 0.024, BLACK, 2), pipe([[0, 0, -0.028], [0, 0, -0.018]], 0.034, BLACK, 2),
    pipe([[0, 0, -0.07], [0, 0.004, -0.13], [0, -0.004, -0.2], [0, -0.03, -0.25]], 0.034, BLUE), cap(0.034, 0, 0, -0.07, BLUE), cap(0.034, 0, -0.03, -0.25, BLUE), slab(0.05, 0.03, 0.13, 0, 0.03, -0.15, BLUE, 0.03),
    pipe([[0, -0.03, -0.25], [0, -0.09, -0.28], [0, -0.16, -0.295], END], 0.026, BLACK), pipe([[0, -0.175, -0.297], END], 0.031, STEEL, 3),
    pipe([[0, -0.02, -0.1], [0, -0.1, -0.115], [0, -0.165, -0.17], [0, -0.19, -0.26], [0, -0.17, -0.295]], 0.0075, BLACK, 18, 7), pipe([[0, -0.03, -0.15], [0, -0.075, -0.17], [0, -0.12, -0.235]], 0.008, STEEL, 8, 7),
  ]);
}
// ---------- шланг: цепочка точек под своей тяжестью, концы закреплены ----------
class Hose {
  constructor() { this.p = Array.from({ length: N }, () => new V()); this.q = this.p.map(() => new V()); this.len = 3.3; }
  lay(a, b) { this.p.forEach((p, i) => { const k = i / (N - 1); p.lerpVectors(a, b, k); p.y -= Math.sin(k * Math.PI) * 0.9; this.q[i].copy(p); }); }
  step(a, da, b, db, floor, dt) {   // da, db — куда шланг выходит на концах
    const p = this.p, q = this.q, h = Math.min(0.02, dt), g = 9.8 * h * h, L = this.len / (N - 1), t = Hose.t ||= new V(); for (let i = 0; i < N; i++) { t.copy(p[i]); p[i].x += (p[i].x - q[i].x) * 0.965; p[i].y += (p[i].y - q[i].y) * 0.965 - g; p[i].z += (p[i].z - q[i].z) * 0.965; q[i].copy(t); }
    for (let k = 0; k < 26; k++) {
      p[0].copy(a); p[1].copy(a).addScaledVector(da, L); p[N - 1].copy(b); p[N - 2].copy(b).addScaledVector(db, L);
      for (let i = 1; i < N - 2; i++) { t.subVectors(p[i + 1], p[i]); const d = t.length() || 1e-6, e = (d - L) / d / 2; p[i].addScaledVector(t, e); p[i + 1].addScaledVector(t, -e); }
      for (let i = 2; i < N - 2; i++) if (p[i].y < floor) { p[i].y = floor; q[i].x += (p[i].x - q[i].x) * 0.3; q[i].z += (p[i].z - q[i].z) * 0.3; }
    }
    p[0].copy(a); p[1].copy(a).addScaledVector(da, L); p[N - 1].copy(b); p[N - 2].copy(b).addScaledVector(db, L);
  }
}
const SEG = (N - 1) * 2, RND = 8;
function hoseGeo() { const g = new THREE.BufferGeometry(), n = (SEG + 1) * RND, ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const c = new Float32Array(n * 3).fill(0.008); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); for (let i = 0; i < SEG; i++) for (let j = 0; j < RND; j++) { const a = i * RND + j, b = i * RND + (j + 1) % RND; ix.push(a, b, a + RND, b, b + RND, a + RND); } g.setIndex(ix); return g; }
function skin(H, g) {
  const p = H.p, P = g.attributes.position, M = g.attributes.normal, c = new V(), nx = new V(), T = new V(), U = new V(1, 0, 0), W = new V(), at = (i, o) => { const k = Math.floor(i / 2); if (i % 2 === 0) return o.copy(p[k]); const a = p[Math.max(0, k - 1)], b = p[k], d = p[k + 1], e = p[Math.min(N - 1, k + 2)]; return o.set((-a.x + 9 * b.x + 9 * d.x - e.x) / 16, (-a.y + 9 * b.y + 9 * d.y - e.y) / 16, (-a.z + 9 * b.z + 9 * d.z - e.z) / 16); };
  for (let i = 0; i <= SEG; i++) { at(i, c); if (i < SEG) T.copy(at(i + 1, nx)).sub(c).normalize(); U.addScaledVector(T, -U.dot(T)); if (U.lengthSq() < 1e-6) U.set(0, 0, 1).addScaledVector(T, -T.z); U.normalize(); W.crossVectors(T, U);
    for (let j = 0; j < RND; j++) { const a = j / RND * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), k = i * RND + j, X = U.x * x + W.x * y, Y = U.y * x + W.y * y, Z = U.z * x + W.z * y; M.setXYZ(k, X, Y, Z); P.setXYZ(k, c.x + X * RAD, c.y + Y * RAD, c.z + Z * RAD); } }
  P.needsUpdate = M.needsUpdate = true;
}
// поза пистолета на колонке: носик вверх и внутрь, рукоять наружу
const basis = (z, y) => { const x = new V().crossVectors(y, z).normalize(), Y = new V().crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, Y, z)); };
const HQ = basis(new V(-0.22, 0.975, 0).normalize(), new V(-1, 0, 0)), DOWN = new V(0, -1, 0);
const tail = (p, q, a, d) => { a.set(...END).applyQuaternion(q).add(p); d.set(0, -1, -0.16).normalize().applyQuaternion(q); };
function idle() {
  if (IDLE) return IDLE; const H = new Hose(), a = new V(...TOP), p = new V(...HOL), b = new V(), d = new V(); tail(p, HQ, b, d); H.lay(a, b); for (let i = 0; i < 260; i++) H.step(a, DOWN, b, d, 0.27, 0.016);
  const h = hoseGeo(); skin(H, h); const n = nozzle().clone(); n.applyMatrix4(new THREE.Matrix4().compose(p, HQ, new V(1, 1, 1))); const hh = h.toNonIndexed(); IDLE = mergeGeometries([n, hh]); return IDLE;
}
const mat = () => MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15, envMapIntensity: 0.7 });

// треугольники кузова вокруг места лючка: лучи потом перебирают тысячи, а не сотни тысяч
function near(car, f, lat, len, wid, hgt) {
  const out = [], C = car.position, box = new THREE.Box3(), p = new V(), I = new THREE.Matrix4(); for (const a of [0.02, 0.5]) for (const h of [0.4, 0.86]) for (const w of [wid / 2 - 0.45, wid / 2 + 0.25]) box.expandByPoint(p.copy(C).addScaledVector(f, -len * a).addScaledVector(lat, w).setY(C.y + hgt * h));
  car.traverseVisible(o => { const P = o.isMesh && o.geometry?.attributes.position; if (!P) return; const G = o.geometry; if (!G.boundingBox) G.computeBoundingBox(); const B = box.clone().applyMatrix4(I.copy(o.matrixWorld).invert()); if (!B.intersectsBox(G.boundingBox)) return;
    const n = P.count, X = new Float32Array(n * 3), S = new Uint8Array(n), { min: a, max: b } = B, ix = G.index, m = ix ? ix.count : n, T = []; for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); X[i * 3] = x; X[i * 3 + 1] = y; X[i * 3 + 2] = z; S[i] = (x < a.x ? 1 : x > b.x ? 2 : 0) | (y < a.y ? 4 : y > b.y ? 8 : 0) | (z < a.z ? 16 : z > b.z ? 32 : 0); }
    for (let i = 0; i < m; i += 3) { const q = ix ? ix.getX(i) : i, r = ix ? ix.getX(i + 1) : i + 1, t = ix ? ix.getX(i + 2) : i + 2; if (S[q] & S[r] & S[t]) continue; for (const k of [q, r, t]) T.push(X[k * 3], X[k * 3 + 1], X[k * 3 + 2]); } if (!T.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); const M = new THREE.Mesh(g, o.material); M.matrixWorld.copy(o.matrixWorld); out.push(M); });
  return out;
}

// дуга топлива вокруг тахометра слева (координаты — как у холста тахометра: 440 × 440, центр 220, 206): внизу пусто, вверху полный бак
const AC = (r, a) => [220 + Math.cos(a * Math.PI / 180) * r, 206 + Math.sin(a * Math.PI / 180) * r].map(v => v.toFixed(1)).join(' '), ARCP = `M${AC(244, 136)}A244 244 0 0 1 ${AC(244, 226)}`;
const ARC = `<svg viewBox="0 0 440 440"><path class="bg" d="${ARCP}"/><path class="tr" d="${ARCP}"/><path class="lv" pathLength="100" d="${ARCP}"/>${[136, 158.5, 181, 203.5, 226].map((a, i) => `<path class="tk" d="M${AC(260, a)}L${AC(i % 2 ? 266 : 272, a)}"/>`).join('')}<g transform="translate(${AC(246, 126).split(' ').map(v => v - 17).join(' ')}) scale(1.42)"><path class="ic" d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6.5 6h5v4h-5zM14 11h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V9l-3-3"/></g></svg>`;
export class Fuel {
  constructor(play) { this.play = play; this.c = play.c; this.st = 'off'; this.tank = get(); this.pos = new V(); this.q = new THREE.Quaternion(); this.ray = new THREE.Raycaster(); }
  enter() {
    this.leave(); const O = [...this.c.ed.objs.list.values()].filter(o => o.k === 'e_azs'); this.L = [];
    for (const o of O) { const c = Math.cos(o.r), s = Math.sin(o.r), S = { o, slots: [] }, m = new THREE.InstancedMesh(idle(), mat(), 6); S.m = m; m.receiveShadow = true;
      for (const x of PUMPS) for (const q of [1, -1]) { const M = new THREE.Matrix4().makeRotationY(o.r + (q < 0 ? Math.PI : 0)).setPosition(o.x + x * c + PUMP_Z * s, o.y || 0, o.z - x * s + PUMP_Z * c), w = { S, i: S.slots.length, M, I: M.clone().invert() }; m.setMatrixAt(w.i, M); S.slots.push(w); }
      m.computeBoundingSphere(); m.visible = false; this.c.scene.add(m); this.L.push(S); }
    this.gauge(true);
  }
  leave() { this.end(); for (const S of this.L || []) { this.c.scene.remove(S.m); S.m.dispose(); } this.L = []; this.gauge(false); this.say(null); if (this.dirty) { put(this.tank); this.dirty = false; } }
  // ---------- бак и надписи ----------
  get id() { return this.car?.userData.id || this.c.carId || 'car'; }
  get level() { return this.tank[this.id] ?? 24; }
  set level(v) { this.tank[this.id] = Math.round(v * 1000) / 1000; this.dirty = true; }
  gauge(on) { let e = this.g; if (!e && on) { e = this.g = document.createElement('div'); e.className = 'fuelg'; e.innerHTML = ARC; document.querySelector('#hud .gauge').append(e); this.gi = e.querySelector('.lv'); } if (e) e.hidden = !on || !this.L.length; }
  say(h, cls = '') { let b = this.el; if (h === null) { if (b) b.hidden = true; this.html = null; return; } if (!b) { b = this.el = document.createElement('div'); document.getElementById('hud').append(b); } b.hidden = false; if (h !== this.html) { this.html = h; b.className = 'cdrag cfuel ' + cls; b.innerHTML = h; } }
  // ---------- где на машине лючок: луч сбоку в заднее крыло ----------
  filler(w) {
    const car = this.car, u = car.userData, len = u.len || 4.7, wid = u.wid || 1.9, hgt = Math.min(1.95, u.hgt || 1.45), C = car.position, f = new V(Math.sin(car.rotation.y), 0, Math.cos(car.rotation.y)), out = new V(-1, 0, 0).transformDirection(w.M), lat = new V(f.z, 0, -f.x); if (lat.dot(out) < 0) lat.negate(); car.updateMatrixWorld(true);
    const key = car.uuid + (lat.x * f.z - lat.z * f.x > 0 ? 'l' : 'r'), old = (this.memo ||= new Map()).get(key); if (old) return old; let best = null; const L = near(car, f, lat, len, wid, hgt);
    // место должно быть ровным: пять лучей рядом попадают в кузов на одной глубине (не в арку, не в стекло, не на край)
    const M = o => Array.isArray(o.material) ? o.material[0] : o.material, inw = lat.clone().negate(), cast = p => { this.ray.set(p, inw); this.ray.far = 1.3; return this.ray.intersectObjects(L, false).find(q => { const m = M(q.object); return q.face && m.visible !== false && !(m.transparent && m.opacity < 0.6) && !m.transmission; }); };
const real = CAP[this.c.carId]; for (const [b, h] of [...(real ? [[0.5 - real[0] / len, real[1] / hgt]] : []), [0.29, 0.66], [0.29, 0.7], [0.27, 0.68], [0.31, 0.63], [0.25, 0.66], [0.34, 0.63], [0.29, 0.61], [0.23, 0.66], [0.2, 0.6], [0.16, 0.58]]) { const from = new V().copy(C).addScaledVector(f, -len * b).addScaledVector(lat, wid / 2 + 0.7); from.y = C.y + hgt * h; const H = cast(from); if (!H || H.distance > 1.1) continue;
      const n = H.face.normal.clone().transformDirection(H.object.matrixWorld); if (n.dot(lat) < 0) n.negate(); const at = real && h === real[1] / hgt; if (n.dot(lat) < (at ? 0.5 : 0.72)) continue; let ok = true; if (!at) for (const [x, y] of [[0.1, 0], [-0.1, 0], [0, 0.09], [0, -0.1]]) { const t = cast(from.clone().addScaledVector(f, x).add(new V(0, y, 0))); if (!t || Math.abs(t.point.clone().sub(H.point).dot(n)) > 0.022) { ok = false; break; } } if (!ok) continue;
      const m = M(H.object); best = { p: H.point, n, c: !m.map || car.userData.paints?.includes(m) ? m.color : /^#/.test(this.c.paint || '') ? new THREE.Color(this.c.paint) : null }; break; }
    if (!best) { const p = new V().copy(C).addScaledVector(f, -len * 0.3).addScaledVector(lat, wid / 2 - 0.03); p.y = C.y + hgt * 0.58; best = { p, n: lat.clone() }; }
    for (const o of L) o.geometry.dispose(); const Q = car.quaternion.clone().invert(), R = { p: car.worldToLocal(best.p.clone()), n: best.n.clone().applyQuaternion(Q), f: f.clone().applyQuaternion(Q), c: best.c }; this.memo.set(key, R); return R;
  }
  flap(F) {   // тёмная горловина, крышка и открытый лючок в цвет кузова
    const g = new THREE.Group(), dark = this.dk ||= new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.6 }), rim = this.rm ||= new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.4, metalness: 0.4 }), body = new THREE.MeshStandardMaterial({ color: F.c ? F.c.clone() : 0x23262b, roughness: 0.35, metalness: 0.2 });
    const a = new THREE.Mesh(this.g1 ||= new THREE.CircleGeometry(0.083, 28), rim), b = new THREE.Mesh(this.g2 ||= new THREE.CircleGeometry(0.034, 20), dark), r = new THREE.Mesh(this.g3 ||= new THREE.TorusGeometry(0.042, 0.008, 8, 24), dark), h = new THREE.Group(), l = new THREE.Mesh(this.g4 ||= new THREE.CylinderGeometry(0.085, 0.085, 0.008, 28).rotateX(Math.PI / 2).translate(0.088, 0, 0), body); a.position.z = 0.004; b.position.z = 0.008; r.position.z = 0.008; h.position.set(-0.088, 0, 0.007); h.add(l); g.add(a, b, r, h); g.userData = { h, body };
    const x = F.f.clone().addScaledVector(F.n, -F.f.dot(F.n)).normalize().negate(), y = new V().crossVectors(F.n, x); if (y.y < 0) { y.negate(); } const X = new V().crossVectors(y, F.n); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, y, F.n)); this.sx = X.dot(x) > 0 ? 1 : -1; if (this.sx < 0) { h.position.x = 0.088; l.scale.x = -1; l.material.side = THREE.DoubleSide; } g.position.copy(F.p); this.car.add(g); return g;
  }
  // ---------- ход заправки ----------
  begin(w, P) {
    this.end(); const F = this.F = this.filler(w); this.w = w; this.st = 'go'; this.k = 0; this.wait = 0; this.lid = this.flap(F); if (!this.noz) { this.noz = new THREE.Mesh(nozzle(), mat()); this.noz.castShadow = true; this.hg = hoseGeo(); this.hm = new THREE.Mesh(this.hg, mat()); this.hm.castShadow = true; this.hm.frustumCulled = false; }
    this.H = new Hose(); const a = new V(...TOP), p = new V(...HOL), b = new V(), d = new V(); tail(p, HQ, b, d); this.H.lay(a, b); for (let i = 0; i < 160; i++) this.H.step(a, DOWN, b, d, 0.27, 0.016);
    const G = this.grp ||= new THREE.Group(); G.add(this.noz, this.hm); G.matrixAutoUpdate = false; G.matrix.copy(w.M); this.c.scene.add(G); w.S.m.setMatrixAt(w.i, new THREE.Matrix4().makeScale(0, 0, 0)); w.S.m.instanceMatrix.needsUpdate = true; this.snd('click', 0.5); this.pose(0, 0.016);
  }
  // k: 0 — на колонке, 1 — в баке
  pose(k, dt) {
    const w = this.w, car = this.car, F = this.F; car.updateMatrixWorld(); const p = car.localToWorld(F.p.clone()).applyMatrix4(w.I), n = F.n.clone().applyQuaternion(car.quaternion).transformDirection(w.I).normalize(), z = n.clone().negate(); z.y -= 0.12; z.normalize(); const Q1 = basis(z, new V(0, 1, 0)), H0 = new V(...HOL), H1 = H0.clone().add(new V(0.3, 0.1, 0)), pre = p.clone().addScaledVector(n, 0.34), mid = H1.clone().lerp(pre, 0.5); mid.y = Math.max(H1.y, pre.y) + 0.08; if (k < 1) p.addScaledVector(n, 0); p.addScaledVector(n, 0.022);
    const path = [H0, H1, mid, pre, p], C = this.cv ||= new THREE.CatmullRomCurve3([], false, 'centripetal'); C.points = path; C.updateArcLengths?.(); C.getPoint(clamp(k, 0, 1), this.pos); this.q.slerpQuaternions(HQ, Q1, ease(clamp((k - 0.12) / 0.6, 0, 1))); this.noz.position.copy(this.pos); this.noz.quaternion.copy(this.q);
    const b = this.b ||= new V(), d = this.d ||= new V(), a = this.a ||= new V(...TOP); tail(this.pos, this.q, b, d); this.H.len = Math.max(3.3, a.distanceTo(b) * 1.12 + 0.25); for (let i = 0, m = clamp(Math.ceil(dt / 0.016), 1, 4); i < m; i++) this.H.step(a, DOWN, b, d, 0.06 + RAD, 0.016); skin(this.H, this.hg); this.hg.computeBoundingSphere();
    this.lid.userData.h.rotation.y = -this.sx * 1.95 * ease(clamp(k / 0.35, 0, 1));
  }
  end() { const w = this.w; if (!w) return; w.S.m.setMatrixAt(w.i, w.M); w.S.m.instanceMatrix.needsUpdate = true; this.c.scene.remove(this.grp); this.lid.parent?.remove(this.lid); this.lid.userData.body.dispose(); this.w = this.F = null; this.st = 'off'; }
  update(dt, x, z, P) {
    if (!this.L?.length) return; const car = P._car; if (!car) return; if (car !== this.car) { this.end(); this.car = car; this.gone = null; }
    const v = Math.abs(P.vx), s = Math.hypot(v, P.vy || 0); let L = this.level; if (v > 0.5) { L = Math.max(3, L - s * dt / 1000 * PER_KM); this.level = L; } if (this.dirty && (this.pT = (this.pT || 0) + dt) > 5) { this.pT = 0; this.dirty = false; put(this.tank); }
    const lo = L < TANK * 0.14; if ((this.gT = (this.gT || 0) - dt) < 0 || this.st === 'fill') { this.gT = 0.25; this.gi.style.strokeDasharray = `${(L / TANK * 100).toFixed(1)} 200`; this.g.classList.toggle('low', lo); this.g.classList.toggle('on', this.st === 'fill'); let near = null, nd = 1e9; for (const S of this.L) { const d = Math.hypot(S.o.x - x, S.o.z - z); S.m.visible = d < 170; if (d < nd) { nd = d; near = S; } } this.near = near; this.nd = nd; }
    if (this.w) return this.run(dt, v, P); if (this.msg > 0 && (this.msg -= dt) <= 0) this.say(null);
    if (lo && !this.low && !this.play.html) { this.low = 90; this.tip = false; this.msg = 5; this.say(`<b>Мало бензина</b><small>до заправки ${this.nd < 950 ? Math.round(this.nd / 10) * 10 + ' м' : num(this.nd / 1000) + ' км'}</small>`, 'bad'); } if (this.low) this.low = Math.max(0, this.low - dt);
    if (this.nd > 60 || P.air || P.crashed) { this.wait = 0; this.gone = null; if (this.tip) { this.tip = false; this.say(null); } return; }
    // какая колонка рядом и ровно ли стоит машина
    const p = this.tmp ||= new V(); let w = null; for (const q of this.near.slots) { p.set(x, q.M.elements[13], z).applyMatrix4(q.I); if (p.x > 1.25 && p.x < 3.9 && Math.abs(p.z) < 3.6) { w = q; break; } }
    if (!w) { this.wait = 0; this.gone = null; if (this.tip) { this.tip = false; this.say(null); } return; }
    if (this.gone === w) return; const e = w.M.elements, al = Math.abs(P._fx * e[8] + P._fz * e[10]); if (al < 0.85) { this.wait = 0; if (v < 3) { this.tip = true; this.say('<b>Встань вдоль колонки</b><small>и остановись</small>'); } return; }
    if (s > 0.35) { this.wait = 0; if (v < 9) { this.tip = true; this.say('<b>Остановись у колонки</b><small>пистолет вставится сам</small>'); } return; }
    if ((this.wait += dt) < 0.35) return; this.tip = false; if (L > TANK - 0.4) { this.gone = w; this.msg = 3; this.say('<b>Бак полный</b><small>можно ехать</small>', 'go'); return; } this.begin(w, P);
  }
  run(dt, v, P) {
    const L = this.level; if (v > 0.6 && this.st !== 'back') { this.st = 'back'; this.cut = true; this.hum(0); this.snd('click', 0.7); }
    // пока идёт заправка, на экране ничего лишнего: пистолет и так виден, а бак наполняется на указателе под спидометром
    this.say(null);
    if (this.st === 'go') { this.k = Math.min(1, this.k + dt / 2.6); if (this.k >= 1) { this.st = 'fill'; this.t = 0; this.snd('clunk', 1); } }
    else if (this.st === 'fill') { this.t += dt; const r = RATE * clamp(this.t / 0.8, 0, 1) * clamp((TANK - L) / 1.5, 0.3, 1), d = Math.min(r * dt, TANK - L); this.level = L + d; this.hum(r / RATE); if (this.level >= TANK - 0.01) { this.level = TANK; this.st = 'back'; this.cut = false; this.hold = 0.5; this.hum(0); this.snd('click', 1); } }
    else { if (this.hold > 0) this.hold -= dt; else this.k -= dt / (this.cut ? 0.9 : 2.2); if (this.k <= 0) { this.snd('clunk', 0.6); this.gone = this.w; this.end(); put(this.tank); return; } }
    const k = this.k; this.pose(k <= 0 ? 0 : k < 0.86 ? ease(k / 0.86) * 0.78 : 0.78 + ease((k - 0.86) / 0.14) * 0.22, dt);
  }
  // ---------- звук: гудит насос, щёлкает пистолет ----------
  hum(k) {
    const A = this.c.audio, c = A?.ctx; if (!c || !A.m) return; let h = this.hu; if (!h) { if (!k) return; const g = c.createGain(), f = c.createBiquadFilter(), n = c.createBufferSource(), o = c.createOscillator(), og = c.createGain(); g.gain.value = 0; n.buffer = A.noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.7; o.type = 'sawtooth'; o.frequency.value = 96; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; og.gain.value = 0.5; n.connect(f); f.connect(g); o.connect(lp); lp.connect(og); og.connect(g); g.connect(A.m); n.start(); o.start(); h = this.hu = { g, o }; }
    const t = c.currentTime, a = h.g.gain; a.cancelScheduledValues(t); a.setValueAtTime(a.value, t); if (k > 0) { a.linearRampToValueAtTime(0.16 * k, t + 0.08); h.o.frequency.setTargetAtTime(70 + 28 * k, t, 0.1); a.setValueAtTime(0.16 * k, t + 0.35); a.linearRampToValueAtTime(0, t + 0.6); } else a.linearRampToValueAtTime(0, t + 0.15);   // на паузе насос сам стихает
  }
  snd(n, k) { const A = this.c.audio, c = A?.ctx; if (!c || !A.m || !A.noise) return; const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), d = n === 'clunk' ? 0.13 : 0.045; s.buffer = A.noise; f.type = 'bandpass'; f.frequency.value = n === 'clunk' ? 420 : 2600; f.Q.value = 1.6; g.gain.setValueAtTime(0.9 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(f); f.connect(g); g.connect(A.m); s.start(t, Math.random() * 0.5, d + 0.02); }
}
// пистолеты и шланги, которые двигаются, убираем из готовой модели колонки (их рисует Fuel)
export function strip(parts) {
  const box = (P, i) => PUMPS.some(x => [1, -1].some(q => { const X = (P.getX(i) - x) * q, Y = P.getY(i), Z = (P.getZ(i) - PUMP_Z) * q; return X > 0.2 && X < 0.57 && Y > 0.24 && Y < 2.8 && Z > 0.42 && Z < 0.61; }));
  return parts.map(([g, m]) => { const P = g.attributes.position, I = g.index.array, B = new Uint8Array(P.count); for (let i = 0; i < P.count; i++) B[i] = box(P, i) ? 1 : 0; const out = []; for (let i = 0; i < I.length; i += 3) if (!(B[I[i]] && B[I[i + 1]] && B[I[i + 2]])) out.push(I[i], I[i + 1], I[i + 2]); strip.n = (strip.n || 0) + (I.length - out.length) / 3; if (out.length === I.length) return [g, m]; const h = g.clone(); h.setIndex(out); return [h, m]; });
}
