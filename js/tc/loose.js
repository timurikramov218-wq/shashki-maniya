// Клумбы, вазоны и кадки, которые сбиваются машиной вместе с цветами. Вещь — часть общих сеток района, поэтому в момент удара
// из них вырезаются вершины внутри её прямоугольника: на месте они прячутся, а копия летит твёрдым телом (js/me/poles.js, phys.js).
// Цветы — отдельные экземпляры (beds.js, flora.js): их места пересчитываются вслед за телом. Потом всё возвращается.
import * as THREE from 'three';
import { unlit } from '../me/poles.js';
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), OFF = -9999;
export class Loose {
  // o: x, y, z, r — место; w, h, d — размеры; m — масса; v — скорость срыва; sets — [[набор, номер], …] (D.many)
  constructor(D, o) { Object.assign(this, o); this.D = D; this.K = { m: o.m, h: o.h, v: o.v, arm: [o.w / 2, o.w / 2], ah: o.h, R: 0, box: [o.w / 2, o.h / 2, o.d / 2] }; this.co = Math.cos(o.r); this.si = Math.sin(o.r); this.down = false; }
  at(x, z) { const a = x - this.x, b = z - this.z; return [this.co * a - this.si * b, this.si * a + this.co * b]; }
  // вершины сеток внутри прямоугольника; сетки — те, у которых в памяти остались данные
  cut(m) {
    const g = m.geometry, p = g.attributes.position, b = g.boundingBox, R = Math.hypot(this.w, this.d) / 2; if (!p?.array || !g.index?.array || b && (b.min.x > this.x + R || b.max.x < this.x - R || b.min.z > this.z + R || b.max.z < this.z - R)) return null;
    const A = p.array, I = g.index.array, W = this.w / 2 + 0.02, H = this.d / 2 + 0.02, n = new Map(), y0 = this.y - 0.05, y1 = this.y + this.h + 0.5; for (let i = 0; i < p.count; i++) { const o = i * 3, y = A[o + 1]; if (y < y0 || y > y1 || Math.abs(A[o] - this.x) > R + 0.1 || Math.abs(A[o + 2] - this.z) > R + 0.1) continue; const [u, v] = this.at(A[o], A[o + 2]); if (Math.abs(u) < W && Math.abs(v) < H) n.set(i, n.size); } if (!n.size) return null;
    const J = []; for (let i = 0; i < I.length; i += 3) { const a = n.get(I[i]), b2 = n.get(I[i + 1]), c = n.get(I[i + 2]); if (a !== undefined && b2 !== undefined && c !== undefined) J.push(a, b2, c); } if (!J.length) return null;
    const q = new THREE.BufferGeometry(), ix = [...n.keys()]; for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, B = new a.array.constructor(ix.length * s); ix.forEach((i, j) => { for (let e = 0; e < s; e++) B[j * s + e] = a.array[i * s + e]; if (k === 'position') { const [u, v] = this.at(B[j * s], B[j * s + 2]); B[j * s] = u; B[j * s + 1] -= this.y; B[j * s + 2] = v; } else if (k === 'normal') { const x = B[j * s], z = B[j * s + 2]; B[j * s] = this.co * x - this.si * z; B[j * s + 2] = this.si * x + this.co * z; } }); q.setAttribute(k, new THREE.BufferAttribute(B, s, a.normalized)); }
    q.setIndex(J); q.computeBoundingSphere(); const Y = ix.map(i => A[i * 3 + 1]); return { m, p, ix, Y, q, lo: Math.min(...ix), hi: Math.max(...ix) };
  }
  parts() {
    const D = this.D, P = this.P = []; for (const m of D.looseM || []) { const e = this.cut(m); if (e) P.push(e); }
    // цветы и кусты
    const B = D.beds, C = this.C = [], T = this.T = [], W = this.w / 2 + 0.3, H = this.d / 2 + 0.3; if (B) for (const L of B.C.values()) { if (Math.abs(L.x - this.x) > this.w / 2 + 6 || Math.abs(L.z - this.z) > this.w / 2 + 6) continue; for (let i = 0, a = L.a; i < a.length; i += 10) { const [u, v] = this.at(a[i], a[i + 2]), y = a[i + 1] - this.y; if (Math.abs(u) < W && Math.abs(v) < H && y > -0.2 && y < this.h + 1.2) C.push([L, i, u, y, v, a[i], a[i + 1], a[i + 2]]); } }
    for (const f of [D.flora]) if (f) for (const v of Object.values(f.V)) for (const it of v.items) { if (Math.abs(it.x - this.x) > W + 1 || Math.abs(it.z - this.z) > W + 1 || it.s * v.t.H > 2.6) continue; const [a, b] = this.at(it.x, it.z), y = it.y - this.y; if (Math.abs(a) < W && Math.abs(b) < H && y > -0.2 && y < this.h + 0.6) T.push([it, a, y, b, it.x, it.z, it.m.slice()]); }
    return [...P.map(e => [e.q, e.m.material]), ...(this.sets || []).map(([s]) => [unlit(s.g), s.m])];
  }
  hide(on) {
    for (const [s, i] of this.sets || []) this.D.hide1(s, i, on); for (const e of this.P || []) { const A = e.p.array; e.ix.forEach((i, j) => { A[i * 3 + 1] = on ? OFF : e.Y[j]; }); e.p.clearUpdateRanges(); e.p.addUpdateRange(e.lo * 3, (e.hi - e.lo + 1) * 3); e.p.needsUpdate = true; if (!on) e.q.dispose(); }
    if (!on) { this.grown(); this.P = this.C = this.T = null; }
  }
  fresh() { const { beds: b, flora: f } = this.D; if (b && this.C?.length) b.x = 1e9; if (f && this.T?.length) f.x = 1e9; }
  // цветы вслед за телом
  follow(g) {
    for (const [L, i, u, y, v] of this.C || []) { V.set(u, y, v).applyQuaternion(g.quaternion).add(g.position); L.a[i] = V.x; L.a[i + 1] = V.y; L.a[i + 2] = V.z; }
    for (const [it, u, y, v] of this.T || []) { V.set(u, y, v).applyQuaternion(g.quaternion).add(g.position); it.x = V.x; it.z = V.z; Q.copy(g.quaternion).multiply(Q2.setFromAxisAngle(UP, it.r - this.r)); M.compose(V, Q, S.setScalar(it.s)).toArray(it.m); } this.fresh();
  }
  // снова на месте
  grown() { for (const [L, i, , , , x, y, z] of this.C || []) { L.a[i] = x; L.a[i + 1] = y; L.a[i + 2] = z; } for (const [it, , , , x, z, m] of this.T || []) { it.x = x; it.z = z; it.m.set(m); } this.fresh(); }
}
