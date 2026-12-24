// маленький набор для построения салона: поверхности, скруглённые коробки, трубки, наклейки; всё собирается по материалам
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const parts = { body: {}, wheel: {} }; let into = 'body';
export const target = t => { into = t; };
export function add(mat, g, M) { if (M) g.applyMatrix4(M); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); (parts[into][mat] ||= []).push(g); return g; }
// сетка f(u,v) → точка; повтор точки в ряду профиля даёт острый край
export function surf(mat, nu, nv, f, M, uvf) {
  const P = [], U = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); P.push(p.x, p.y, p.z); const q = uvf ? uvf(i / nu, j / nv) : [0, 0]; U.push(q[0], q[1]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; const q = (x, y, z) => { const A = V().fromArray(P, x * 3), B = V().fromArray(P, y * 3), C = V().fromArray(P, z * 3); if (B.sub(A).cross(C.sub(A)).length() > 1e-10) I.push(x, y, z); }; q(a, b, c); q(b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  // замкнутая поверхность: на стыке начала и конца — общая нормаль, без шва
  { const N = g.attributes.normal, a = V(), b = V(); let same = nu > 3; for (let j = 0; j <= nv && same; j++) { const i = j * (nu + 1) * 3, k = i + nu * 3; same = Math.hypot(P[i] - P[k], P[i + 1] - P[k + 1], P[i + 2] - P[k + 2]) < 1e-6; } if (same) for (let j = 0; j <= nv; j++) { const i = j * (nu + 1), k = i + nu; a.fromBufferAttribute(N, i).add(b.fromBufferAttribute(N, k)).normalize(); N.setXYZ(i, a.x, a.y, a.z); N.setXYZ(k, a.x, a.y, a.z); } }
  return add(mat, g, M);
}
// профиль (список [z,y] или [x,y]) вдоль оси: pts(t) → [[a,b],…]; сглаживание Катмулла-Рома между точками, sharp — двойная точка
export function smooth(pts, n = 4) { const out = []; const seg = []; let cur = [pts[0]]; for (let i = 1; i < pts.length; i++) { if (pts[i][0] === pts[i - 1][0] && pts[i][1] === pts[i - 1][1]) { seg.push(cur); cur = [pts[i]]; } else cur.push(pts[i]); } seg.push(cur);
  for (const s of seg) { if (s.length < 3) { out.push(...s); continue; } for (let i = 0; i < s.length - 1; i++) { const p0 = s[Math.max(0, i - 1)], p1 = s[i], p2 = s[i + 1], p3 = s[Math.min(s.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map(c => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t))); } } out.push(s[s.length - 1]); } return out; }
export function sweepX(mat, x0, x1, nx, prof, n = 4) { const L = [...Array(nx + 1)].map((_, i) => smooth(prof(lerp(x0, x1, i / nx)), n)), m = L[0].length - 1; return surf(mat, nx, m, (u, v) => { const i = Math.round(u * nx), q = L[i][Math.round(v * m)]; return V(lerp(x0, x1, u), q[1], q[0]); }, null, (u, v) => { const q = L[Math.round(u * nx)][Math.round(v * m)]; return [lerp(x0, x1, u), q[0] - q[1]]; }); }
export function sweepZ(mat, s, z0, z1, nz, prof, n = 4) { const L = [...Array(nz + 1)].map((_, i) => smooth(prof(lerp(z0, z1, i / nz)), n)), m = L[0].length - 1; return surf(mat, nz, m, (u, v) => { const q = L[Math.round(u * nz)][Math.round(v * m)]; return V(s * q[0], q[1], lerp(z0, z1, u)); }, null, (u, v) => { const q = L[Math.round(u * nz)][Math.round(v * m)]; return [lerp(z0, z1, u), q[0] - q[1]]; }); }
export const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1));
const solid = g => { g.userData.closed = true; return g; };   // сплошное тело: лицевая сторона уже верная
export const rbox = (mat, w, h, d, r, M, seg = r < 0.0035 ? 1 : r < 0.012 ? 2 : 3) => solid(add(mat, new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), M));
export const cyl = (mat, r, h, M, n = 32, r2 = r) => solid(add(mat, new THREE.CylinderGeometry(r2, r, h, n), M));
export const ring = (mat, R, r, M, n = 40, m = 6) => solid(add(mat, new THREE.TorusGeometry(R, r, m, n), M));
export const tube = (mat, pts, r, M, n = 24, m = 6, closed = false) => solid(add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)), closed, 'centripetal'), n, r, m, closed), M));
export const extr = (mat, shape, depth, bevel, M, seg = 2) => solid(add(mat, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 10 }), M));
// наклейка w×h в плоскости XY (лицом к +Z), кусок атласа r=[x,y,w,h] в долях; dome — выпуклость
export function decal(mat, w, h, r, M, dome) { return surf(mat, dome ? 10 : 1, dome ? 4 : 1, (u, v) => V((u - 0.5) * w, (0.5 - v) * h, dome ? dome((u - 0.5) * w, (0.5 - v) * h) : 0), M, (u, v) => [r[0] + r[2] * u, r[1] + r[3] * v]); }
export function rshape(w, h, r) { const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; }
export function poly(pts) { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); return s; }
// строчка: стежки вдоль ломаной
export function stitch(pts, step = 0.0075, r = 0.0011) { const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)), false, 'centripetal'), L = c.getLength(), n = Math.floor(L / step), b = new THREE.CylinderGeometry(r, r, step * 0.62, 3, 1, true).rotateX(Math.PI / 2), G = []; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = c.getPointAt(t), d = c.getTangentAt(t), m = new THREE.Matrix4().lookAt(p, p.clone().sub(d), Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).setPosition(p); G.push(b.clone().applyMatrix4(m)); } if (G.length) add('st', mergeGeometries(G)); }
export { THREE, mergeGeometries, mergeVertices, toCreasedNormals };
