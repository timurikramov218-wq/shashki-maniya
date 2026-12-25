import * as THREE from 'three';
import { MODELS, loadModels } from './cars.js';

// Механик в тюнинге: стоит у машины рядом с мотором. Нажали Stage — подходит к крылу, наклоняется и крутит трещоткой болты на моторе.
// Модель и движения — Microsoft Rocketbox (MIT); наклон, руки на ключе и сам ключ считаются здесь.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), a4 = V();
const setWorld = (b, q) => { b.parent.getWorldQuaternion(q0).invert(); b.quaternion.copy(q0.multiply(q)); b.updateMatrixWorld(true); };
const turn = (b, axis, ang) => { b.getWorldQuaternion(q1); q2.setFromAxisAngle(axis, ang).multiply(q1); setWorld(b, q2); };

function wrench() {   // трещотка с удлинителем: ноль — на гранях болта, вверх — y, ручка — вдоль +x
  const g = new THREE.Group(), st = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.24 }), rb = new THREE.MeshStandardMaterial({ color: 0xb3121a, metalness: 0, roughness: 0.5 }), H = 0.1;
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const socket = add(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), st, 0, 0.014, 0); const bar = add(new THREE.CylinderGeometry(0.0065, 0.0065, 1, 10), st, 0, 0.06, 0);
  add(new THREE.CylinderGeometry(0.019, 0.019, 0.024, 20), st, 0, H, 0); add(new THREE.CylinderGeometry(0.0075, 0.009, 0.1, 10).rotateZ(Math.PI / 2), st, 0.066, H, 0); add(new THREE.CapsuleGeometry(0.0135, 0.1, 4, 12).rotateZ(Math.PI / 2), rb, 0.17, H, 0);
  // рукоятка остаётся в руке, а до низко стоящего болта достаёт длинный удлинитель
  g.userData = { H, grip: 0.168, socket, reach(L) { socket.position.y = H - L + 0.014; bar.scale.y = L - 0.02; bar.position.y = H - (L - 0.02) / 2; } }; g.userData.reach(H); return g;
}

const LEAN = 0.75;
export function makeMechanic({ scene, click }) {
  let R = null, B, mix, act = {}, tool, car = null, st = 'idle', k = 0, lean = 0, leanT = 0, yaw = 0, bolts = [], bi = 0, bt = 0, left = 0, home = V(), spot = V(), sx = -1, toolIn, hand = {}, w = { idle: 1, walk: 0, work: 0 }, seq = 0, lastHalf = 0, H = 0, rest = null;
  const pos = V(), root = new THREE.Group();

  function build() {
    R = MODELS.get('mechanic'); if (!R) return false; B = {}; R.traverse(o => { if (o.isBone) B[o.name] = o; if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    R.updateMatrixWorld(true);
    // кисти: вперёд — пальцы, a — к указательному, p — ладонь; пальцы сжаты вокруг ручки
    for (const s of ['L', 'R']) {
      const h = B[s + '_Hand'], P = n => B[s + '_Finger' + n].getWorldPosition(V()), H = h.getWorldPosition(V()), f = P(2).sub(H).normalize(), a = P(1).sub(P(4)); a.addScaledVector(f, -a.dot(f)).normalize(); const p = V().crossVectors(f, a); if (s === 'R') p.negate();
      const iq = h.getWorldQuaternion(new THREE.Quaternion()).invert(), im = h.matrixWorld.clone().invert();
      hand[s] = { h, basis: new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(f.clone().applyQuaternion(iq), p.clone().negate().applyQuaternion(iq), V().crossVectors(f, p.clone().negate()).applyQuaternion(iq))), palm: H.clone().addScaledVector(f, 0.082).addScaledVector(p, s === 'R' ? 0.03 : 0.034).applyMatrix4(im), fing: [] };
      const ax = V().crossVectors(f, p).normalize();
      for (const n of [1, 2, 3, 4]) [['', 0.95], ['1', 1.15], ['2', 0.75]].forEach(([j, an]) => { const b = B[s + '_Finger' + n + j]; if (!b) return; const o = b.quaternion.clone(); turn(b, ax, s === 'R' ? an : an * 0.62); hand[s].fing.push([b, o, b.quaternion.clone()]); });
      ['', '1', '2'].forEach((j, i) => { const b = B[s + '_Finger0' + j]; if (!b) return; const o = b.quaternion.clone(); turn(b, a, (s === 'R' ? 1 : -1) * [0.35, 0.35, 0.4][i]); hand[s].fing.push([b, o, b.quaternion.clone()]); });
    }
    // ключ в правой кисти: головка — у мизинца или у большого пальца, как удобнее при работе (сторона указательного)
    tool = wrench(); const h = hand.R, tq = new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));   // ось x ключа = z базиса кисти
    toolIn = new THREE.Group(); toolIn.quaternion.copy(h.basis).multiply(tq); toolIn.position.copy(h.palm).sub(V(tool.userData.grip, tool.userData.H, 0).applyQuaternion(toolIn.quaternion)); toolIn.add(tool); h.h.add(toolIn);
    mix = new THREE.AnimationMixer(R); for (const c of R.userData.clips) { act[c.name] = mix.clipAction(c); act[c.name].play(); act[c.name].setEffectiveWeight(c.name === 'idle' ? 1 : 0); }
    root.add(R); return true;
  }

  // где стоять и какие болты крутить — по самой машине: борт кузова и верх мотора
  const rc = new THREE.Raycaster();
  function plan() {
    const T = car.userData.tune, E = T?.parts.engine; bolts = []; if (!E) return; sx = E.side;   // с дальней от камеры стороны: лицом к игроку
    const body = car.userData.body, own = []; car.updateMatrixWorld(true);
    const skip = new Set([...T.under, ...Object.values(T.parts).map(p => p.pivot)]); const walk = o => { if (skip.has(o) || o.isSprite) return; if (o.isMesh && o.geometry.attributes.position && !(o.material.transparent && o.material.opacity < 0.4)) own.push(o); for (const c of o.children) walk(c); };
    if (T.bay) T.bay.traverse(o => o.isMesh && own.push(o)); else walk(body);
    const cast = (x, y, z, dx, dy, dz, far, list) => { rc.set(car.localToWorld(V(x, y, z)), V(dx, dy, dz).transformDirection(car.matrixWorld)); rc.far = far; const h = rc.intersectObjects(list, false)[0]; return h ? car.worldToLocal(h.point.clone()) : null; };
    const side = []; for (const c of [body]) c.traverse(o => { if (o.isMesh && !o.isSprite && o.geometry.attributes.position && (car.userData.paints || []).includes([].concat(o.material)[0])) side.push(o); });
    let W = 0; for (const y of [0.62, 0.78]) { const h = cast(sx * 2, y, E.z, -sx, 0, 0, 2, side); if (h) W = Math.max(W, Math.abs(h.x)); } if (W < 0.7) W = 0.97;
    let far = false; for (let i = 0; i < 3; i++) { const dz = 0.11 - i * 0.11; let best = null; for (const x of far ? [0.44, 0.5, 0.56] : [0.26, 0.32, 0.38]) { const h = cast(sx * x, E.y + 0.12, E.z + dz, 0, -1, 0, 0.75, own); if (h && (!best || h.y + x * 0.25 > best.y + Math.abs(best.x) * 0.25 + 0.01)) best = h; } if (best && best.y > 1.1 && !far) { far = true; bolts = []; i = -1; continue; } if (best) bolts.push(best); }   // у высоких машин берёт ближний край: иначе пришлось бы лечь на мотор
    // болты — на одной высоте: рабочая высота рук не прыгает, один ключ достаёт до всех
    const top = Math.max(...bolts.map(b => b.y)); bolts = bolts.filter(b => b.y > top - 0.09);
    // левая рука опирается на крыло рядом с проёмом
    const fend = own.length && !T.bay ? own : []; if (T.bay) { const keep = own.splice(0); walk(body); fend.push(...own.splice(0)); own.push(...keep); }
    rest = null; for (const dz of [0.3, 0.38, 0.22]) for (const d of [0.07, 0.11, 0.04]) if (!rest) { const h = cast(sx * (W - d), 1.75, (bolts[1] || bolts[0] || E).z + sx * dz, 0, -1, 0, 1.2, fend); if (h && h.y > 0.72 && h.y < 1.3) rest = h; }
    if (!bolts.length) bolts.push(V(sx * 0.3, E.y - 0.16, E.z));
    const zc = bolts.reduce((s, b) => s + b.z, 0) / bolts.length; spot.set(sx * (W + 0.15), 0, zc + sx * 0.1); home.set(sx * (W + 0.95), 0, E.z + (E.back ? -0.7 : 0.75));
  }
  const face = (x, z) => Math.atan2(x - pos.x, z - pos.z);

  function show(c) {
    car = c; if (!R && !build()) return; plan(); st = 'idle'; k = lean = left = 0; w = { idle: 1, walk: 0, work: 0 }; pos.copy(home); yaw = face(0, spot.z); H = 0; sync(); scene().add(root); update(0);
  }
  function hide() { root.removeFromParent(); car = null; }
  function free() { hide(); if (!R) return; mix.stopAllAction(); R.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const t in o.material) o.material[t]?.isTexture && o.material[t].dispose(); o.material.dispose(); } }); root.clear(); R = null; act = {}; hand = {}; MODELS.delete('mechanic'); }
  function work() { if (!car || !R || !bolts.length) return; left = 3; seq++; if (st === 'idle' || st === 'back') { st = 'go'; bi = 0; bt = 0; } }
  function stop() { left = 0; }
  const sync = () => { root.position.copy(car.position); root.quaternion.copy(car.quaternion); };

  function ik(s, target, hq, pole, kk) {   // плечо–локоть–кисть до цели, кисть — в нужном повороте
    const u = B[s + '_UpperArm'], f = B[s + '_Forearm'], h = B[s + '_Hand'], keep = [u, f, h].map(b => b.quaternion.clone()), S = u.getWorldPosition(a0), E = f.getWorldPosition(a1), H = h.getWorldPosition(a2), la = S.distanceTo(E), lb = E.distanceTo(H);
    const d = a3.copy(target).sub(S), L = clamp(d.length(), 0.08, (la + lb) * 0.995); d.normalize(); const ca = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1), pl = a4.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), E2 = S.clone().addScaledVector(d, la * ca).addScaledVector(pl, la * Math.sqrt(1 - ca * ca)), T2 = S.clone().addScaledVector(d, L);
    u.getWorldQuaternion(q1); setWorld(u, q2.setFromUnitVectors(E.clone().sub(S).normalize(), E2.clone().sub(S).normalize()).multiply(q1));
    f.getWorldQuaternion(q1); setWorld(f, q2.setFromUnitVectors(h.getWorldPosition(V()).sub(f.getWorldPosition(V())).normalize(), T2.sub(f.getWorldPosition(V())).normalize()).multiply(q1));
    // половину разворота кисти берёт на себя предплечье
    const ax = h.getWorldPosition(V()).sub(f.getWorldPosition(V())).normalize(), dq = hq.clone().multiply(h.getWorldQuaternion(new THREE.Quaternion()).invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); turn(f, ax, Math.atan2(V(dq.x, dq.y, dq.z).dot(ax), dq.w)); setWorld(h, hq);
    [u, f, h].forEach((b, i) => { b.quaternion.copy(keep[i].slerp(b.quaternion, kk)); b.updateMatrixWorld(true); });
  }

  function update(dt) {
    if (!car || !R) return; sync(); const E = car.userData.tune?.parts.engine;
    // --- что делает
    let mv = 0; if (left && E && !E.tgt) left = 0;
    const goTo = (x, z, dt) => { const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz), v = Math.min(1.25, d * 3.2 + 0.12); if (d < 0.03) return true; const a = Math.atan2(dx, dz); let e = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)); yaw += clamp(e, -5.5 * dt, 5.5 * dt); const s = Math.min(d, v * dt) * clamp(1.4 - Math.abs(e), 0, 1); pos.x += dx / d * s; pos.z += dz / d * s; mv = dt ? s / dt : 0; return false; }, look = (x, z) => { const a = face(x, z), e = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)); yaw += clamp(e, -4 * dt, 4 * dt); return Math.abs(e) < 0.06; };
    if (st === 'go') { if (goTo(spot.x, spot.z, dt)) st = 'turn'; }
    else if (st === 'turn') { if (look(0, spot.z)) st = left ? 'work' : 'back'; }
    else if (st === 'work') { look(0, spot.z); if (left) k = Math.min(1, k + dt / 0.7); else { k = Math.max(0, k - dt / 0.6); if (!k) st = 'back'; }
      if (left && k === 1) { bt += dt; if (bt > 2.6) { bt = 0; left--; if (left) bi = (bi + 1) % bolts.length; } } }
    else if (st === 'back') { if (left) { st = 'go'; } else if (goTo(home.x, home.z, dt)) st = 'idle'; }
    else look(0, spot.z);
    // --- движения
    const tw = { idle: 0, walk: 0, work: 0 }, m = clamp(mv / 0.9, 0, 1); tw.walk = m; tw[st === 'work' ? 'work' : 'idle'] = 1 - m; let sum = 0; for (const n in w) { w[n] += (tw[n] - w[n]) * Math.min(1, dt * 9); sum += w[n]; } for (const n in w) act[n]?.setEffectiveWeight(w[n] / sum);
    act.walk.timeScale = clamp(mv / 1.4, 0.35, 1.1); mix.update(dt); R.position.set(pos.x, 0, pos.z); R.rotation.y = yaw; for (const s of ['L', 'R']) for (const [b, o, c] of hand[s].fing) b.quaternion.copy(o).slerp(c, s === 'R' ? 1 : 0.25); root.updateMatrixWorld(true);
    if (!k) return;
    // --- наклон к мотору: ровно настолько, чтобы руки доставали
    const e = ease(k), P = bolts[bi], pb = bolts[(bi + bolts.length - 1) % bolts.length], mvb = seq && bt < 0.5 && left < 3 ? ease(bt / 0.5) : 1, tgt = V().lerpVectors(pb, P, mvb); tgt.y += Math.sin(mvb * Math.PI) * 0.06; const wT = root.localToWorld(tgt.clone());
    const fw = V(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(root.quaternion), rt = V().crossVectors(fw, UP), sh = B.R_UpperArm.getWorldPosition(V()), hp = B.Spine.getWorldPosition(V()), arm = 0.53, far = (w, n) => sh.clone().sub(hp).applyAxisAngle(rt, -n).add(hp).distanceTo(w.clone().addScaledVector(rt, 0.08).addScaledVector(fw, -0.17).addScaledVector(UP, H));
    // ниже LEAN не наклоняется: голова остаётся над руками, а до болта достаёт удлинитель — его длина одна на все болты
    if (!H) { H = tool.userData.H; for (const b of bolts) { const q = root.localToWorld(b.clone()); while (H < 0.4 && far(q, LEAN) > arm) { const d = far(q, LEAN); H += 0.02; if (far(q, LEAN) >= d) { H -= 0.02; break; } } } tool.userData.reach(H); }
    let need = 0; while (need < LEAN && far(wT, need) > arm) need += 0.05; wT.y += H - tool.userData.H;
    leanT = need; lean += (leanT - lean) * Math.min(1, dt * 5 || 1); for (const n of ['Spine', 'Spine1', 'Spine2']) turn(B[n], rt, -lean * e / 3); turn(B.Neck, rt, lean * e * 0.3);
    // --- трещотка: рабочий ход и обратный
    const c = (bt % 0.86) / 0.86, sw = c < 0.6 ? ease(c / 0.6) : 1 - ease((c - 0.6) / 0.4), busy = k === 1 && mvb === 1, ang = (busy ? sw : 0) * 0.9 + 0.25; if (busy && dt) { const n = Math.floor(sw * 6); if (c >= 0.6 && n !== lastHalf) click?.(); lastHalf = n; tool.userData.socket.rotation.y = -ang; }
    const X = rt.clone().applyAxisAngle(UP, -ang).addScaledVector(UP, 0.05).normalize(), Z = V().crossVectors(X, UP).normalize(), Y = V().crossVectors(Z, X), tq = new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(X, Y, Z)), hq = tq.clone().multiply(toolIn.quaternion.clone().invert()), wrist = wT.clone().sub(toolIn.position.clone().applyQuaternion(hq));
    ik('R', wrist, hq, rt.clone().multiplyScalar(0.8).addScaledVector(UP, -0.5).addScaledVector(fw, -0.5), e);
    // левая рука лежит на крыле; если опереться не на что — придерживает головку ключа
    const lx = fw.clone().addScaledVector(rt, rest ? -0.35 : 0.45).normalize(), hl = new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(lx, UP, V().crossVectors(lx, UP))).multiply(hand.L.basis.clone().invert()), pl = rest ? root.localToWorld(rest.clone()).addScaledVector(UP, 0.012) : wT.clone().addScaledVector(Y, 0.128).addScaledVector(rt, -0.012);
    ik('L', pl.sub(hand.L.palm.clone().applyQuaternion(hl)), hl, rt.clone().multiplyScalar(-0.9).addScaledVector(UP, 0.1).addScaledVector(fw, -0.6), e);
  }
  return { load: () => loadModels([['mechanic', 'models/mechanic.glb']]).then(() => MODELS.has('mechanic')), show, hide, free, work, stop, update, get state() { return { st, k, left, lean, H: +H.toFixed(2), rest: rest?.toArray().map(v => +v.toFixed(2)), pos: pos.toArray(), spot: spot.toArray(), bolts: bolts.map(b => b.toArray().map(v => +v.toFixed(2))) }; } };
}
