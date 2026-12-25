// Физика твёрдых тел города: сбитые предметы, припаркованные машины и машины потока после удара.
// Тело — ящик с массой и центром тяжести. Оно падает, кувыркается, скользит с трением, отскакивает от стен и ложится на землю
// (или на асфальт, мост, тротуар). Удар считается по импульсам: тяжёлого трудно сдвинуть, удар мимо центра закручивает.
import * as THREE from 'three';
import { PROP } from './props.js';
import { clamp } from './common.js';
const G = 9.81, T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), T3 = new THREE.Vector3(), R1 = new THREE.Vector3(), N1 = new THREE.Vector3(), P1 = new THREE.Vector3(), VR = new THREE.Vector3(), DQ = new THREE.Quaternion(), QI = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), C = {}, CC = {};

// ---------- масса предметов, кг. Чего здесь нет — то неподвижно (дома, деревья, фонари, коровы) ----------
const MASS = {
  c_hydr: 90, c_plant: 190, c_urn: 120, c_wbin: 45, c_dump2: 260, c_meter: 40, c_hotd: 260, c_fence: 70, c_vespa: 110, c_bench: 60, c_bench2: 85, c_post: 45, c_bike1: 16, c_scoot: 24, c_news: 90, c_mail: 60, c_mail2: 55, c_vend: 280, c_ebox: 320, c_payp: 130, c_phone: 220, c_can: 40, c_bin: 40, c_lamp: 110, c_bikes: 60,
  r_picnic: 75, r_tent: 14, r_terr: 35, r_ring: 6, r_umb: 18, r_barrel: 30, r_crate: 30, h_loung: 18, h_cart: 90, h_ice: 1300, d_cone: 4, d_work: 25, d_water: 60, d_boll: 40, d_block: 1500, d_gate: 45, d_cam: 90, f_bale: 260, f_trou: 70, f_gate: 70, f_hive: 70, f_scare: 12, f_trail: 900, f_tract: 3200, i_pal: 25, p_num: 18, p_shop: 120, p_wood: 45, p_town: 60, p_street: 60, p_dir: 90, n_dead: 90, n_stump: 120,
};
const CARM = { car: 1420, suv: 2050, pickup: 2150, van: 2250, truck: 5200, semi: 14000 };
export const massOf = k => { const P = PROP[k]; if (!P) return 0; if (k[0] === 'm' && k[1] === '_') return /spri|e150|tran|excu|f150|chev|pick|amar/.test(k) ? 2200 : /suv|off|free|mini/.test(k) ? 1900 : 1420; if (P.sign) return 32; return MASS[k] || (P.knock ? 30 : 0); };
// с какой скорости предмет сдвигается с места (м/с): лёгкое — почти сразу, бетонный блок — только с разгона
export const wakeV = m => m < 60 ? 1.6 : m < 400 ? 2.6 : m < 1400 ? 1.2 : m < 3000 && m !== 1500 ? 0.9 : 5;
// мягкое: цветы и папоротник машина приминает, а не бьётся о них
export const SOFT = new Set(['n_flow', 'n_fern']);

// ---------- прямоугольники в плане: пересекаются ли, куда и насколько расталкивать, где точка удара ----------
// A, B: { x, z, fx, fz, hl, hw }; sx, sz — на сколько A сдвинулась относительно B за шаг (на скорости ось удара берётся по ходу)
const VA = [];
const cover = (A, x, z) => { const dx = x - A.x, dz = z - A.z; return Math.abs(dx * A.fx + dz * A.fz) <= A.hl + 0.03 && Math.abs(dx * A.fz - dz * A.fx) <= A.hw + 0.03; };
export function rectHit(A, B, sx, sz, o) {
  const dx = B.x - A.x, dz = B.z - A.z, r = A.hl + A.hw + B.hl + B.hw; if (dx * dx + dz * dz > r * r) return false; let best = 1e9;
  for (let k = 0; k < 4; k++) { const S = k < 2 ? A : B, ax = k & 1 ? S.fz : S.fx, az = k & 1 ? -S.fx : S.fz, d = dx * ax + dz * az, g = d < 0 ? -1 : 1, ra = A.hl * Math.abs(A.fx * ax + A.fz * az) + A.hw * Math.abs(A.fz * ax - A.fx * az), rb = B.hl * Math.abs(B.fx * ax + B.fz * az) + B.hw * Math.abs(B.fz * ax - B.fx * az), pen = ra + rb - Math.abs(d); if (pen <= 0) return false; const q = pen - Math.max(0, (sx * ax + sz * az) * g) * 1.1 + (k > 1 ? 0.02 : 0); if (q < best) { best = q; o.nx = ax * g; o.nz = az * g; o.pen = pen; } }
  let n = 0, px = 0, pz = 0; for (const [S, H] of [[A, B], [B, A]]) for (let i = 0; i < 4; i++) { const u = i & 1 ? S.hl : -S.hl, v = i & 2 ? S.hw : -S.hw, x = S.x + S.fx * u + S.fz * v, z = S.z + S.fz * u - S.fx * v; if (cover(H, x, z)) { px += x; pz += z; n++; } }
  if (n) { o.x = px / n; o.z = pz / n; } else { const rb = B.hl * Math.abs(B.fx * o.nx + B.fz * o.nz) + B.hw * Math.abs(B.fz * o.nx - B.fx * o.nz); o.x = B.x - o.nx * rb; o.z = B.z - o.nz * rb; }
  return true;
}

export class Body {
  // hx, hy, hz — половины ящика; cy — высота центра тяжести над низом
  constructor(m, hx, hy, hz, cy, car = false) {
    this.m = m; this.im = 1 / m; this.hx = hx; this.hy = hy; this.hz = hz; this.cy = cy; this.car = car; this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.q = new THREE.Quaternion(); const k = car ? 0.3 : 0.36;
    this.I = new THREE.Vector3(1 / (m * k * (hy * hy + hz * hz)), 1 / (m * k * (hx * hx + hz * hz)), 1 / (m * k * (hx * hx + hy * hy))); this.rest = 0; this.sleep = false; this.t = 0; this.up = 1; this.mu = 0.55; this.e = 0.3; this.brake = 0; this.R = { x: 0, z: 0, fx: 0, fz: 1, hl: hz, hw: hx }; this.y0 = this.y1 = 0;
    const L = this.L = [], b = -cy, t = 2 * hy - cy, add = (x, y, z, w) => { for (const i of [-1, 1]) for (const j of [-1, 1]) L.push({ x: i * x, y, z: j * z, w, r: new THREE.Vector3() }); };
    if (car) { add(hx * 0.82, b, hz * 0.6, 1); add(hx, b + 0.34, hz, 0); add(hx * 0.98, b + hy, hz * 0.95, 0); add(hx * 0.7, t, hz * 0.42, 0); } else { add(hx, b, hz, 0); add(hx, t, hz, 0); }
    this.gx = this.gz = 0; this.g0 = 0; this.gy = 1;
  }
  frame() {   // прямоугольник в плане и высоты
    const q = this.q, R = this.R, A = [[this.hx, 1, 0, 0], [this.hy, 0, 1, 0], [this.hz, 0, 0, 1]]; let b = null, bl = -1, ey = 0; for (const a of A) { T1.set(a[1], a[2], a[3]).applyQuaternion(q); a[1] = T1.x; a[2] = T1.y; a[3] = T1.z; ey += Math.abs(T1.y) * a[0]; const l = Math.hypot(T1.x, T1.z) * a[0]; if (l > bl + (this.car ? 0 : 1e-3)) { bl = l; b = a; } if (a === A[1]) this.up = T1.y; }
    if (this.car && this.up > 0.5) b = A[2]; const l = Math.hypot(b[1], b[3]) || 1; R.fx = b[1] / l; R.fz = b[3] / l; R.hl = R.hw = 0; for (const a of A) { R.hl += Math.abs(a[1] * R.fx + a[3] * R.fz) * a[0]; R.hw += Math.abs(a[1] * R.fz - a[3] * R.fx) * a[0]; }
    T1.set(0, this.hy - this.cy, 0).applyQuaternion(q); R.x = this.p.x + T1.x; R.z = this.p.z + T1.z; const cy = this.p.y + T1.y; this.y0 = cy - ey; this.y1 = cy + ey; return R;
  }
  inv(a) { return a.applyQuaternion(QI.copy(this.q).conjugate()).multiply(this.I).applyQuaternion(this.q); }   // I⁻¹·a в мировых осях
  vel(r, o) { return o.copy(this.w).cross(r).add(this.v); }
  k(r, n) { T3.copy(r).cross(n); this.inv(T3).cross(r); return this.im + T3.dot(n); }   // «податливость» точки r вдоль n
  hit(r, j) { this.v.addScaledVector(j, this.im); this.w.add(this.inv(T3.copy(r).cross(j))); }
  wake() { this.sleep = false; this.rest = 0; }
}
// удар плоской машины A { x, z, vx, vz, w, im, ii } о тело B в точке C. Возвращает, насколько изменилась скорость A
export function strike(A, B, c, y, e, mu, lift = 0) {
  N1.set(c.nx, lift, c.nz).normalize(); P1.set(c.x, y, c.z); const rx = c.x - A.x, rz = c.z - A.z, r = R1.copy(P1).sub(B.p); B.vel(r, VR); VR.x -= A.vx + A.w * rz; VR.z -= A.vz - A.w * rx; const vn = VR.dot(N1); if (vn >= 0) return 0;
  const ta = rz * N1.x - rx * N1.z, kn = A.im + A.ii * ta * ta + B.k(r, N1), j = -(1 + e) * vn / kn; T2.copy(VR).addScaledVector(N1, -vn); const tv = T2.length(); let jt = 0; if (tv > 0.05) { T2.multiplyScalar(-1 / tv); const tb = rz * T2.x - rx * T2.z; jt = Math.min(mu * j, tv / (A.im + A.ii * tb * tb + B.k(r, T2))); } else T2.set(0, 0, 0);
  const J = VR.copy(N1).multiplyScalar(j).addScaledVector(T2, jt); A.vx -= J.x * A.im; A.vz -= J.z * A.im; A.w -= (rz * J.x - rx * J.z) * A.ii; B.wake(); B.hit(r, J); return Math.hypot(J.x, J.z) * A.im;
}
const WALL = { x: 0, z: 0, vx: 0, vz: 0, w: 0, im: 0, ii: 0 };

export class Phys {
  constructor(city) { this.c = city; this.B = []; this.o = {}; this.id = 0; }
  add(b) { b.id = ++this.id; b.frame(); this.B.push(b); return b; }
  clear() { this.B.length = 0; }
  del(b) { const i = this.B.indexOf(b); if (i >= 0) this.B.splice(i, 1); }
  // машина потока получила удар: дальше её ведёт физика, а не полоса
  car(c) {
    if (c.rb) { c.rb.wake(); return c.rb; } const hy = c.hgt / 2, b = new Body((CARM[c.cls] || 1500) * clamp(c.len / 4.5, 0.75, 1.9), c.wid / 2, hy, c.len / 2, Math.min(0.62, c.hgt * 0.34), true); b.c = c; b.mu = 0.37; b.e = 0.12;
    b.q.setFromEuler(new THREE.Euler(c.pit || 0, c.yaw, 0, 'YXZ')); b.p.set(0, b.cy, 0).applyQuaternion(b.q); b.p.x += c.x; b.p.y += c.y; b.p.z += c.z; const v = c.ret ? c.ret.v * c.ret.dir : c.v; b.v.set(Math.sin(c.yaw) * v + (c.vx || 0), 0, Math.cos(c.yaw) * v + (c.vz || 0)); b.w.y = c.wy || 0; b.lx = b.lz = b.ux = b.uz = 0; b.pv = b.v.clone(); this.add(b); this.c.ed.traffic.loosen(c, b); return b;
  }
  // земля под телом — плоскость по четырём точкам
  ground(b) {
    const R = b.R, u = Math.max(0.22, R.hl * 0.8), v = Math.max(0.22, R.hw * 0.8), s = this.o, y = Math.max(b.y0 + 0.3, b.p.y - 1), h = (i, j) => { const q = this.c.surf(R.x + R.fx * i + R.fz * j, R.z + R.fz * i - R.fx * j, y, s).y; return q > b.y1 + 1.2 && b.g0 ? b.g0 : q; }, a = h(u, 0), c = h(-u, 0), d = h(0, v), e = h(0, -v), g = clamp((a - c) / (2 * u), -0.7, 0.7), k = clamp((d - e) / (2 * v), -0.7, 0.7);
    b.sx = g * R.fx + k * R.fz; b.sz = g * R.fz - k * R.fx; b.g0 = (a + c + d + e) / 4; b.gx0 = R.x; b.gz0 = R.z; const l = 1 / Math.hypot(b.sx, 1, b.sz); b.n = (b.n || new THREE.Vector3()).set(-b.sx * l, l, -b.sz * l);
  }
  step(dt) {
    const B = this.B, city = this.c, cars = city.ed.traffic.cars; for (const b of B) { b.t += dt; if (!b.sleep) { b.frame(); this.ground(b); } }
    const n = clamp(Math.ceil(dt / 0.0085), 1, 8), h = dt / n; for (let i = 0; i < n; i++) for (const b of B) if (!b.sleep) this.sub(b, h);
    for (const b of B.slice()) { if (b.sleep) continue; const R = b.frame();
      if (b.v.lengthSq() + b.w.lengthSq() * 0.3 < 0.03 && b.on > 2) { if ((b.rest += dt) > 0.4) { b.sleep = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); } } else b.rest = 0;
      // стены, столбы, деревья
      if (Math.abs(b.v.x) + Math.abs(b.v.z) > 0.15) { const r = Math.min(R.hw, R.hl), m = R.hl - r, L = m > 0.35 ? [m, 0, -m] : [0], y = b.y0 + 0.05; for (const q of L) { const x = R.x + R.fx * q, z = R.z + R.fz * q, f = (nx, nz, pen) => { const s = city.cs; city.cs = null; if (s?.pole && b.m > s.pole.K.m * 1.6 && Math.hypot(b.v.x, b.v.z) > s.pole.K.v + 0.6 && city.play.knock(s)) return; if (s?.o) { if (SOFT.has(s.o.k)) return; const ms = massOf(s.o.k), v = Math.hypot(b.v.x, b.v.z); if (ms && b.m > ms * 0.4 && v > wakeV(ms) + 0.6) { city.play.knock(s); return; } } b.p.x += nx * pen; b.p.z += nz * pen; C.nx = nx; C.nz = nz; C.x = x - nx * r; C.z = z - nz * r; WALL.x = C.x; WALL.z = C.z; const d = strike(WALL, b, C, clamp(b.p.y, b.y0, b.y1), 0.28, 0.35); return d; }; city.cs = null; city.near(x, z, r, y, f); city.cs = null; city.walls(x, z, r, y, f); } }
      // машины потока, другие тела
      if (b.v.lengthSq() > 0.04 || b.car) for (const c of cars) { if (c.rb === b || Math.abs(c.x - R.x) + Math.abs(c.z - R.z) > 13 || c.y > b.y1 || c.y + c.hgt < b.y0) continue; if (c.rb && !c.rb.sleep && c.rb.id < b.id) continue; this.meet(b, c, dt); }
      for (const a of B) { if (a === b || a.car || !a.sleep && a.id < b.id || a.y0 > b.y1 || a.y1 < b.y0) continue; if (Math.abs(a.R.x - R.x) + Math.abs(a.R.z - R.z) < 13 && a.m + b.m > 60 && rectHit(R, a.R, (b.v.x - a.v.x) * dt, (b.v.z - a.v.z) * dt, C)) this.pair(b, a); }
    }
    // едущая машина расталкивает то, что лежит на полосе
    for (const b of B) if (!b.car && b.m < 1300) for (const c of cars) if (!c.rb && !c.ret && c.v > 1 && Math.abs(c.x - b.R.x) + Math.abs(c.z - b.R.z) < 9 && c.y < b.y1 && c.y + 1.2 > b.y0) { const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), A = this.ra(c, fx, fz); if (!rectHit(A, b.R, fx * c.v * dt, fz * c.v * dt, C)) continue; Object.assign(CC, { x: c.x, z: c.z, vx: fx * c.v, vz: fz * c.v, w: 0, im: 0, ii: 0 }); strike(CC, b, C, clamp(c.y + 0.45, b.y0 + 0.03, b.y1), 0.2, 0.3, b.m < 200 ? 0.12 : 0); b.p.x += C.nx * C.pen; b.p.z += C.nz * C.pen; b.frame(); if (b.m > 200) c.v *= 0.96; }
    for (const b of B) if (b.car) this.sync(b, dt);
  }
  ra(c, fx, fz) { const A = this.A ||= {}; A.x = c.x; A.z = c.z; A.fx = fx; A.fz = fz; A.hl = c.len / 2; A.hw = c.wid / 2; return A; }
  // тело встретило машину потока: сильный удар выбивает из полосы и её
  meet(b, c, dt) {
    let a = c.rb; if (!a) { const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), v = c.ret ? c.ret.v * c.ret.dir : c.v; if (!rectHit(b.R, this.ra(c, fx, fz), (b.v.x - fx * v) * dt, (b.v.z - fz * v) * dt, C)) return; const cl = (b.v.x - fx * v) * C.nx + (b.v.z - fz * v) * C.nz; if (cl < 0.35 || b.m < 300) { if (b.m >= 300) { b.p.x -= C.nx * C.pen; b.p.z -= C.nz * C.pen; if (cl > 0) { b.v.x -= cl * C.nx; b.v.z -= cl * C.nz; } } return; } a = this.car(c); c.stop = Math.max(c.stop, 1.2 + Math.min(2, cl * 0.12)); }
    else if (!rectHit(b.R, a.R, (b.v.x - a.v.x) * dt, (b.v.z - a.v.z) * dt, C)) return; this.pair(b, a);
  }
  pair(b, a) {   // b толкает a (нормаль C — от b к a)
    const y = clamp((Math.max(a.y0, b.y0) + Math.min(a.y1, b.y1)) / 2, a.y0, a.y1), r = P1.set(C.x, y, C.z).clone().sub(b.p), s = P1.clone().sub(a.p), n = new THREE.Vector3(C.nx, 0, C.nz), va = a.vel(s, new THREE.Vector3()), vb = b.vel(r, new THREE.Vector3()), v = va.sub(vb), vn = v.dot(n), M = a.m + b.m; if (a.sleep && a.m > 400 && vn > -0.25) { b.p.x -= n.x * C.pen; b.p.z -= n.z * C.pen; } else { a.wake(); a.p.addScaledVector(n, C.pen * b.m / M); b.p.addScaledVector(n, -C.pen * a.m / M); } if (vn >= 0) return;
    a.wake(); b.wake(); const j = -1.18 * vn / (a.k(s, n) + b.k(r, n)), t = v.addScaledVector(n, -vn), tl = t.length(), J = n.multiplyScalar(j); if (tl > 0.05) { t.multiplyScalar(-1 / tl); J.addScaledVector(t, Math.min(0.35 * j, tl / (a.k(s, t) + b.k(r, t)))); } a.hit(s, J); b.hit(r, J.multiplyScalar(-1)); a.frame(); b.frame();
  }
  sub(b, h) {
    const wet = b.p.y < -0.3; b.v.y -= G * h * (wet ? 0.35 : 1); if (wet) { const k = Math.exp(-h * 2.4); b.v.multiplyScalar(k); b.w.multiplyScalar(k); }
    b.p.addScaledVector(b.v, h); const w = b.w.length(); if (w > 22) b.w.multiplyScalar(22 / w); if (w > 1e-4) b.q.premultiply(DQ.setFromAxisAngle(T1.copy(b.w).divideScalar(w), Math.min(w, 22) * h)).normalize();
    // касания земли
    const n = b.n, X = b.L; let deep = 0, on = 0; for (const c of X) { c.r.set(c.x, c.y, c.z).applyQuaternion(b.q); const d = (b.g0 + (b.p.x + c.r.x - b.gx0) * b.sx + (b.p.z + c.r.z - b.gz0) * b.sz - b.p.y - c.r.y) * n.y; c.d = d; if (d > -0.004) { on++; if (d > deep) deep = d; } c.j = 0; c.b = 0; if (d > -0.004) { b.vel(c.r, VR); const vn = VR.dot(n); if (vn < -0.9) c.b = -vn * b.e; } }
    b.on = on; if (!on) return; const up = b.car && T1.copy(UP).applyQuaternion(b.q).y > 0.6; if (up) { T2.set(0, 0, 1).applyQuaternion(b.q); T2.addScaledVector(n, -T2.dot(n)).normalize(); } const fx = T2.x, fy = T2.y, fz = T2.z;
    for (let it = 0; it < 5; it++) for (const c of X) { if (c.d <= -0.004) continue; const r = c.r; b.vel(r, VR); const vn = VR.dot(n); let j = (c.b - vn) / b.k(r, n); const j0 = c.j; c.j = Math.max(0, j0 + j); j = c.j - j0; if (j) b.hit(r, T1.copy(n).multiplyScalar(j)); if (it < 2 || !c.j) continue;
      // трение: у машины на колёсах вдоль — качение или тормоз, поперёк — скольжение шин
      b.vel(r, VR).addScaledVector(n, -VR.dot(n)); const cap = c.j / 2.6; if (up && c.w) { N1.set(fx, fy, fz); const vl = VR.dot(N1); let q = clamp(-vl / b.k(r, N1), -cap * b.brake, cap * b.brake); b.hit(r, R1.copy(N1).multiplyScalar(q)); VR.addScaledVector(N1, -vl); } const vt = VR.length(); if (vt < 1e-3) continue; N1.copy(VR).multiplyScalar(-1 / vt); b.hit(r, R1.copy(N1).multiplyScalar(Math.min(vt / b.k(r, N1), cap * (up || !b.car ? b.mu : 0.38)))); }
    if (deep > 0.004) b.p.y += Math.min(deep - 0.004, 0.25) * (deep > 0.06 ? 0.6 : 0.3); b.w.multiplyScalar(Math.exp(-h * (b.car ? 0.7 : 1.6)));
  }
  // машина потока едет за своим телом; кузов качается на пружинах
  sync(b, dt) {
    const c = b.c; T1.set(0, -b.cy, 0).applyQuaternion(b.q); c.x = b.p.x + T1.x; c.y = b.p.y + T1.y; c.z = b.p.z + T1.z; T2.set(0, 0, 1).applyQuaternion(b.q); c.yaw = Math.atan2(T2.x, T2.z); c.pit = Math.asin(clamp(-T2.y, -1, 1)); c.vw = b.v.dot(T2);
    if (dt > 0) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), ax = clamp((b.v.x - b.pv.x) / dt, -60, 60), az = clamp((b.v.z - b.pv.z) / dt, -60, 60), al = ax * s + az * k, at = ax * k - az * s; b.pv.copy(b.v); let q = Math.min(dt, 0.05); for (let i = 0; i < 2; i++) { q = Math.min(dt, 0.05) / 2; b.ux += (clamp(-al * 0.0042, -0.07, 0.07) * 90 - b.lx * 90 - b.ux * 7) * q; b.lx += b.ux * q; b.uz += (clamp(at * 0.006, -0.1, 0.1) * 90 - b.lz * 90 - b.uz * 7) * q; b.lz += b.uz * q; } if (b.up < 0.7) b.lx = b.lz = 0; }
    b.brake = b.t > 0.45 ? 0.34 : 0.04;   // сначала катится по инерции, потом водитель жмёт на тормоз
  }
}
