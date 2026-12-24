// Водитель за рулём машины игрока. Модель models/drivers.glb (tools/drivers) — мужчина в чёрном, уже сидит с руками на руле;
// под каждую машину руки и ноги подгоняются на месте: кисти — на обод именно этого руля, ступни — на пол.
import * as THREE from 'three';
import { loadModels, MODELS } from './cars.js';

const WHO = 'navy';
// руль в координатах кузова: x (влево), y, z центра, наклон, радиус обода — измерено по моделям салонов
export const WHEEL = {
  porsche: [0.346, 0.772, 0.26, 0.3, 0.163], sf90: [0.35, 0.73, 0.31, 0.252, 0.164], f812: [0.4, 0.806, -0.094, 0.3, 0.17], batur: [0.39, 0.856, 0.362, 0.324, 0.171], brabus: [0.398, 0.932, 0.312, 0.375, 0.162],
  bentayga: [0.394, 1.084, 0.438, 0.474, 0.175], bmw: [0.374, 0.874, 0.302, 0.39, 0.163], maybach: [0.4, 1.18, 0.632, 0.48, 0.171], g63: [0.405, 1.256, 0.432, 0.48, 0.171], e63: [0.394, 0.854, 0.446, 0.324, 0.175],
  m6: [0.401, 0.886, 0.3, 0.39, 0.171], m5: [0.4, 0.956, 0.398, 0.4, 0.168], m5cs: [0.367, 0.906, 0.3925, 0.4, 0.166], x7: [0.414, 1.12, 0.558, 0.48, 0.175], vantage: [0.368, 0.822, -0.054, 0.3, 0.171],
  cayenne: [0.394, 1.086, 0.328, 0.39, 0.171], dbx: [0.394, 1.091, 0.34, 0.376, 0.162], urus: [0.394, 1.084, 0.386, 0.404, 0.168], sterrato: [0.36, 0.78, 0.3, 0.3, 0.168], m4csl: [0.375, 0.919, 0.345, 0.384, 0.168],
  puro: [0.4, 1.038, 0.124, 0.305, 0.162], rover: [0.42, 1.2, 0.426, 0.504, 0.163], rrs: [0.435, 1.155, 0.4, 0.38, 0.182], gle: [0.42, 1.166, 0.5, 0.36, 0.1775], defender: [0.436, 1.208, 0.656, 0.603, 0.178], b850: [0.398, 0.94, 0.514, 0.458, 0.156], ghost: [0.4, 0.946, 0.556, 0.247, 0.183], wraith: [0.399, 0.975, 0.431, 0.382, 0.182], escalade: [0.44, 1.352, 0.632, 0.45, 0.182],
};
const LOW = { sterrato: 0.05 };   // низкая крыша: водителя садим чуть глубже
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
let man = null, seatNow = null, asked = false;

// две кости от сустава a через b к c: конец — в точку t, локоть или колено смотрит в сторону pole; без растяжения
function bend(B, R, a, b, c, t, pole, tilt) {
  const A = R[a].p, l1 = R[b].p.distanceTo(A), l2 = R[c].p.distanceTo(R[b].p), v = t.clone().sub(A), L = Math.min(v.length(), l1 + l2 - 0.004), u = v.normalize(), k = THREE.MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), o = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  const E = A.clone().addScaledVector(u, l1 * k).addScaledVector(o, l1 * Math.sqrt(1 - k * k)), T = A.clone().addScaledVector(u, L), q1 = Q().setFromUnitVectors(R[b].p.clone().sub(A).normalize(), E.clone().sub(A).normalize()), q2 = Q().setFromUnitVectors(R[c].p.clone().sub(R[b].p).normalize(), T.clone().sub(E).normalize());
  B[a].position.copy(A); B[a].quaternion.copy(q1); B[b].position.copy(E); B[b].quaternion.copy(q2); if (B[c]) { B[c].position.copy(T); if (tilt) B[c].quaternion.copy(tilt); }
}
function pose(m, id, S) {
  const { B, R, e } = m, W = WHEEL[id], wc = V().fromArray(W), eye = V().fromArray(e.eye), w0 = V().fromArray(e.wheel), dt = Q().setFromAxisAngle(X, W[3] - e.tilt), off = V().set(S.side, S.y - (LOW[id] || 0), S.z).sub(eye); off.x = (S.side + W[0]) / 2 - eye.x;
  const k = W[4] / e.rim, hand = h => R[h].p.clone().sub(w0).multiply(V().set(k, 1, 1)).applyQuaternion(dt).add(wc), LR = [['LU', 'LF', 'LH', 1], ['RU', 'RF', 'RH', -1]];
  // далеко до руля — подвигается вперёд, как настоящий водитель
  const z0 = off.z; for (let i = 0; i < 40; i++) { const far = Math.max(...LR.map(([a, , c]) => hand(c).sub(off).distanceTo(R[a].p))); if (far < 0.53) break; off.z += 0.01; }
  m.dz = off.z - z0; m.root.position.copy(off); const ax = V().set(0, Math.sin(W[3]), -Math.cos(W[3]));
  // кисти на руле; a — поворот руля (у машин, где он крутится): руки идут вместе с ним
  m.hands = a => { const q = Q().setFromAxisAngle(ax, a), t = q.clone().multiply(dt); for (const [x, y, c, s] of LR) bend(B, R, x, y, c, hand(c).sub(wc).applyQuaternion(q).add(wc).sub(off), V().set(s * 0.62, -1, -0.1), t); }; m.ha = 0; m.hands(0);
  for (const [a, b, i] of [['LT', 'LC', 0], ['RT', 'RC', 1]]) { const f = V().fromArray(e.foot[i]), y = Math.max(0.24, S.y - 1.0) - off.y, h = R[a].p, dy = h.y - y, z = Math.min(Math.sqrt(Math.max(0.05, 0.77 * 0.77 - dy * dy)), wc.z + 0.42 - off.z - h.z); R.foot = { p: f }; bend(B, R, a, b, 'foot', V().set(f.x * 0.9, y, h.z + Math.max(0.35, z)), V().set(0, 1, 0.35)); }
}
function build(name) {
  const src = MODELS.get('drivers')?.getObjectByName(name); if (!src) return null; const B = {}, R = {}, root = new THREE.Group(); root.name = 'водитель'; root.add(src); src.position.set(0, 0, 0);
  src.traverse(o => { if (o.isBone) { const k = o.name.slice(name.length + 1); B[k] = o; R[k] = { p: (o.userData.rest ||= o.position.clone()).clone() }; } if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; for (const m of [].concat(o.material)) { m.envMapIntensity = 0.9; if (m.map) m.map.anisotropy = 4; } } });
  for (const b of Object.values(B)) root.add(b);   // кости — рядом, без вложенности: каждая ставится сама
  for (const b of Object.values(B)) { b.position.copy(b.userData.rest); b.quaternion.identity(); } return { name, root, B, R, e: src.userData };
}
// посадить (или высадить) водителя: car — машина игрока, S — место глаз из SEAT
export function seatDriver(car, id, S) {
  seatNow = { car, id, S }; if (man) man.root.removeFromParent(); if (!car || !S || !WHEEL[id]) return;
  if (!MODELS.has('drivers')) { if (!asked) { asked = true; loadModels([['drivers', 'models/drivers.glb']]).then(() => { asked = false; if (seatNow && MODELS.has('drivers')) seatDriver(seatNow.car, seatNow.id, seatNow.S); }); } return; }
  man ||= build(WHO); if (!man) return; pose(man, id, S); (car.userData.body || car).add(man.root); man.head = 0;
}
// каждый кадр: seat — камера «Салон», мы смотрим глазами водителя: головы не видно, руки на руле остаются; снаружи голова чуть поворачивается в поворот
export function tickDriver(dt, seat, steer) { if (!man?.root.parent) return; const h = man.B.head; h.scale.setScalar(seat ? 0.001 : 1); if (seat) return; man.head += (THREE.MathUtils.clamp(steer, -1, 1) * 0.42 - man.head) * (1 - Math.exp(-dt * 5)); h.rotation.set(0, man.head, 0); }
export const driverInfo = () => man && { name: man.name, on: !!man.root.parent, pos: man.root.position.toArray() };
// насколько водитель подвинулся к рулю: камера «Салон» стоит в его глазах
export const eyeShift = () => man?.root.parent ? man.dz : 0;
export function turnHands(a) { if (!man?.root.parent || Math.abs(a - man.ha) < 0.002) return; man.ha = a; man.hands(a); }
