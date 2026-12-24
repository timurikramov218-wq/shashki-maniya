// Поворот руля у машин игрока. В моделях руль слит с салоном: tools/wheels находит его треугольники, список лежит в wheels-data.js.
// Здесь эти треугольники отделяются в свою группу на оси рулевой колонки; вершины остаются общими, память почти не растёт.
import * as THREE from 'three';
import { DATA } from './wheels-data.js';

const unpack = (s, on) => { let p = 0, k = 0; for (const x of s.split(' ')) { const n = parseInt(x, 36); if (k ^= 1) p += n; else { on.fill(1, p, p + n); p += n; } } };   // пропуск, длина, пропуск, длина…
export function rigWheel(car, id, W) {
  if (globalThis.__WHEELCAP) return globalThis.__WHEELCAP(car, id, W, THREE);
  const D = DATA[id], body = car.userData.body || car; if (!D || !W) return null; const L = []; car.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) L.push(o); });
  const cnt = g => (g.index ? g.index.count : g.attributes.position.count) / 3; if (D.some(([i, n]) => !L[i] || cnt(L[i].geometry) !== n)) return null;   // модель сменилась — руль просто неподвижен
  car.updateMatrixWorld(true); const pv = new THREE.Group(), at = new THREE.Matrix4().makeTranslation(-W[0], -W[1], -W[2]).multiply(body.matrixWorld.clone().invert()), M = new THREE.Matrix4(), own = []; pv.name = 'руль'; pv.position.set(W[0], W[1], W[2]);
  for (const [i, n, runs] of D) {
    const m = L[i], g = m.geometry, I = g.index, on = new Uint8Array(n); unpack(runs, on); let k = 0; for (let t = 0; t < n; t++) k += on[t]; M.multiplyMatrices(at, m.matrixWorld); let w = m;
    if (k < n) {
      const A = I && I.array instanceof Uint16Array ? Uint16Array : I || g.attributes.position.count > 65535 ? Uint32Array : Uint16Array, a = new A(k * 3), b = new A((n - k) * 3); let p = 0, q = 0; for (let t = 0; t < n; t++) for (let j = 0; j < 3; j++) { const v = I ? I.getX(t * 3 + j) : t * 3 + j; if (on[t]) a[p++] = v; else b[q++] = v; }
      const part = x => { const h = new THREE.BufferGeometry(); for (const c in g.attributes) h.setAttribute(c, g.attributes[c]); h.setIndex(new THREE.BufferAttribute(x, 1)); h.boundingSphere = g.boundingSphere?.clone() || null; own.push(h); return h; };
      w = new THREE.Mesh(part(a), m.material); m.geometry = part(b); w.name = m.name; w.castShadow = m.castShadow; w.receiveShadow = m.receiveShadow; w.renderOrder = m.renderOrder; w.visible = m.visible;
    }
    pv.add(w); w.matrixAutoUpdate = true; M.decompose(w.position, w.quaternion, w.scale);
  }
  body.add(pv); const ax = new THREE.Vector3(0, Math.sin(W[3]), -Math.cos(W[3])); return { turn: a => pv.quaternion.setFromAxisAngle(ax, a), free: () => own.forEach(h => h.dispose()) };
}
// угол руля на экране: мягкая «пружина» без рывков; даже при полном вывороте — около 35°, руки остаются на ободе
let ang = 0, vel = 0; const MAX = 0.62, SOFT = 5.2;
export function swing(steer, dt, rest) {
  if (rest) return ang = vel = 0; const to = MAX * Math.tanh(steer * 1.7 / MAX), n = Math.max(1, Math.ceil(dt / 0.008)), h = Math.min(dt, 0.1) / n;
  for (let i = 0; i < n; i++) { vel += (SOFT * SOFT * (to - ang) - 2 * SOFT * vel) * h; ang += vel * h; } return ang;
}
