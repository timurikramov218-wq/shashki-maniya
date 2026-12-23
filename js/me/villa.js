// Дома с участком: дом-модель (models/r_vila*.glb, готовит tools/prep_resort.mjs), вокруг — двор, забор, сад; ворота в заборе и гараж
// открываются перед машиной игрока и закрываются за ней. Начало координат — середина участка, улица со стороны +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PHOTO } from '../textures.js';
import { LIVE, live } from './anim.js';
import { AZS } from './azs.js';

const HP = Math.PI / 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ramp = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x < P[i][0]) { const [a, b] = P[i - 1], [c, d] = P[i]; return b + (d - b) * (x - a) / (c - a); } return P[P.length - 1][1]; };

// hw, hd — половины участка; h — высота двора над его основанием; gate — ворота в заборе; doors — гаражные (x, z — середина проёма, y — порог, w, h);
// room — гараж внутри [x0, z0, x1, z1]; clear — где машина ездит свободно (сетка столкновений туда не попадает)
export const LOTS = {
  azs: AZS,
  vila6: { hw: 18, hd: 24.5, wall: 0x8d9196, slat: 0x3b2a1e, pil: 0xf1efea, door: 0x8a6444, top: 4.4, fz: 24.1,
    h: (x, z) => x > 3.87 && x < 12.9 && z > 4.3 && z < 14.6 ? ramp([[7, 1], [8.5, 0.96], [10, 0.8], [11.5, 0.58], [13, 0.19], [14.5, 0]], z) : 0,
    gate: { x: 8.4, w: 8.4, h: 1.75, dir: -1 }, wicket: -3.2,
    doors: [{ x: 6.08, z: 14.2, y: 0, w: 4.42, h: 3.42 }, { x: 10.88, z: 14.2, y: 0, w: 4.42, h: 3.42 }], room: [3.9, 4.4, 12.9, 14.2],
    clear: [[4.1, 5.7, 12.7, 13.9], [3.95, 13.9, 8.2, 15.4], [8.76, 13.9, 13.0, 15.4], [3.8, 15.2, 13.2, 24.5]] },
  vila2: { hw: 15, hd: 14, wall: 0xf1efe9, slat: 0xc99f63, pil: 0xf4f2ec, door: 0x7d8288, top: 2.5, fz: 13.6,
    h: (x, z) => (x > 4.6 && x < 11 && z > -1.7 ? 0 : 0.3 * sst(-1.5, -6.5, z)),
    gate: { x: 7.8, w: 6.4, h: 1.35, dir: -1 }, wicket: 1.9,
    doors: [{ x: 7.8, z: 3.93, y: 0, w: 5.06, h: 2.24 }], room: [4.8, -1.5, 10.8, 3.9],
    clear: [[5.2, -0.9, 10.4, 5.2], [4.7, 5, 10.9, 14]] },
};

export function villa({ Kit, mat, raw, fuse }) {
  const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
  // куст или туя: неровный шар, вытянутый вверх
  const bush = (K, x, y, z, r, h, c, s = 0) => { const g = new THREE.SphereGeometry(1, 16, 12), p = g.attributes.position, u = g.attributes.uv, v = new THREE.Vector3(), C = new Float32Array(p.count * 3), q = new THREE.Color(c), tall = h > r * 2.4;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 0.93 + 0.1 * Math.sin(v.x * 5 + s * 3.1) * Math.cos(v.z * 5 - s) + 0.06 * Math.sin(v.y * 9 + s * 1.7 + v.x * 4), t = tall ? 1 - 0.6 * Math.max(0, v.y) ** 1.6 : 1, k = 0.66 + 0.5 * clamp((v.y + 1) / 2, 0, 1); p.setXYZ(i, v.x * n * r * t, (v.y * n + 0.92) * h / 1.95, v.z * n * r * t); C[i * 3] = q.r * k; C[i * 3 + 1] = q.g * k; C[i * 3 + 2] = q.b * k; u.setXY(i, u.getX(i) * Math.max(2, Math.round(r * 5)), u.getY(i) * Math.max(1, h * 1.1) + s * 0.37); }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); K.B.push(g.translate(x, y, z)); };
  // листва: мелкие листья разного тона — картинка рисуется один раз
  let LT = null; const leaves = () => { if (!LT) { const c = document.createElement('canvas'), n = 256; c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, n, n); for (let i = 0; i < 2600; i++) { const a = (i * 0.618034 % 1) * n, b = (i * 0.754878 % 1) * n, k = 95 + (i / 2600) * 120 + (i * 37 % 40), l = 5 + i % 4; g.fillStyle = `rgb(${k * 0.96 | 0},${k | 0},${k * 0.8 | 0})`; for (const dx of [0, n, -n]) for (const dy of [0, n, -n]) { if (Math.abs(a + dx - n / 2) > n / 2 + 9 || Math.abs(b + dy - n / 2) > n / 2 + 9) continue; g.beginPath(); g.ellipse(a + dx, b + dy, l, l * 0.42, i * 2.4, 0, 7); g.fill(); } } LT = new THREE.CanvasTexture(c); LT.wrapS = LT.wrapT = THREE.RepeatWrapping; LT.colorSpace = THREE.SRGBColorSpace; LT.anisotropy = 8; } return mat('lotleaf', { map: LT, bumpMap: LT, bumpScale: 2.5, vertexColors: true, roughness: 0.85 }); };
  const GREEN = [0x6f9c4e, 0x7daa58, 0x5f8f4a];
  // клумба: земля и яркие шарики цветов
  const bed = (K, x, z, w, d, y, F, s = 1) => { K.box(w, 0.16, d, x, y + 0.05, z, 0x4b3625); K.box(w + 0.16, 0.12, 0.1, x, y + 0.06, z + d / 2, 0xb9b2a4); K.box(w + 0.16, 0.12, 0.1, x, y + 0.06, z - d / 2, 0xb9b2a4); for (const q of [-1, 1]) K.box(0.1, 0.12, d, x + q * w / 2, y + 0.06, z, 0xb9b2a4); const n = Math.round(w * d * 9); for (let i = 0; i < n; i++) { const a = x + ((i * 0.618 + s * 0.13) % 1 - 0.5) * (w - 0.35), b = z + ((i * 0.377 + s * 0.31) % 1 - 0.5) * (d - 0.3), h = 0.2 + (i * 0.71 % 1) * 0.16; K.add(ico(0.13, 0).translate(a, y + h * 0.7, b), GREEN[i % 3]); K.add(ico(0.075, 0).translate(a + 0.03, y + h + 0.09, b), F[i % F.length]); } };
  const uvXZ = (g, k, up) => { const u = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < u.count; i++) { const ny = Math.abs(n.getY(i)) > 0.5, nx = Math.abs(n.getX(i)) > 0.5; u.setXY(i, (nx ? p.getZ(i) : p.getX(i)) / k, (ny ? p.getZ(i) : p.getY(i)) / k); } return g; };
  const grass = () => mat('lotgrass', { map: PHOTO.grass_d || null, normalMap: PHOTO.grass_n || null, color: new THREE.Color().setRGB(1, 2.5, 1.7), roughness: 0.95 });   // тот же оттенок, что у земли вокруг
  const tile = () => mat('lottile', { map: PHOTO.concrete_d || null, normalMap: PHOTO.concrete_n || null, color: 0xd9d4c8, roughness: 0.85 });
  // стены, пол и потолок гаража: ночью их освещают лампы
  const inner = () => { const m = mat('lotin', { vertexColors: true, roughness: 0.75, emissive: 0xffe6c0, emissiveIntensity: 0 }); if (!m.userData.nl) { m.userData.nl = 1; LIVE.push((t, n) => { m.emissiveIntensity = 0.05 + n * 0.3; }); } return m; };
  // свет ламп на полу и стене-модели: тёплое пятно, видно только ночью
  const pool = (W, wall) => { const [x0, z0, x1, z1] = W.room, g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 4, 12).rotateX(-HP).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.09 + W.h(clamp(p.getX(i), x0 + 0.05, x1 - 0.05), clamp(p.getZ(i), z0 + 0.05, z1 - 0.05))); const L = [g]; if (wall) L.push(new THREE.PlaneGeometry(z1 - z0, 5).rotateY(HP).translate(x0 + 0.06, 3, (z0 + z1) / 2)); let m = MP; if (!m) { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), r = q.createRadialGradient(32, 32, 4, 32, 32, 44); r.addColorStop(0, '#fff'); r.addColorStop(1, '#555'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); m = MP = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffd6a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); LIVE.push((t, n) => { m.opacity = n * 0.2; m.visible = n > 0.02; }); } return [mergeGeometries(L.map(g => g.toNonIndexed())), m]; };
  let MP = null; const night = (k, c, e) => { const m = mat(k, { color: c, emissive: c, emissiveIntensity: 0, roughness: 0.4 }); if (!m.userData.nl) { m.userData.nl = 1; LIVE.push((t, n) => { m.emissiveIntensity = 0.12 + n * e; }); } return m; };
  // газон с уклоном: сетка, под домом она спрятана
  const lawn = (L, W) => { const g = new THREE.PlaneGeometry(W.hw * 2, W.hd * 2, Math.round(W.hw), Math.round(W.hd)).rotateX(-HP), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.04 + (L.flat ? 0 : W.h(p.getX(i), p.getZ(i)))); g.computeVertexNormals(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 5, p.getZ(i) / 5); return g; };
  // плитка: плиты 1×1 м со швами
  const pave = (T, K, x0, z0, x1, z1, y = 0.07) => { T.push(uvXZ(new THREE.BoxGeometry(x1 - x0, 0.3, z1 - z0).translate((x0 + x1) / 2, y - 0.15, (z0 + z1) / 2), 3)); const c = 0x9d968a, nx = Math.round((x1 - x0) / 1.05), nz = Math.round((z1 - z0) / 1.05); for (let i = 1; i < nx; i++) K.box(0.025, 0.012, z1 - z0, x0 + (x1 - x0) * i / nx, y + 0.002, (z0 + z1) / 2, c); for (let i = 1; i < nz; i++) K.box(x1 - x0, 0.012, 0.025, (x0 + x1) / 2, y + 0.002, z0 + (z1 - z0) * i / nz, c); for (const q of [x0, x1]) K.box(0.14, 0.32, z1 - z0, q, y - 0.13, (z0 + z1) / 2, 0xc3bcae); };
  // пролёт забора между двумя точками вдоль x или z: цоколь, столбы, доски
  const run = (K, W, a, b, at, ax, H, pil = true) => { const l = b - a, n = Math.max(1, Math.round(l / 3)), B = (w, h, d, u, y, v, c) => ax === 'x' ? K.box(w, h, d, u, y, at + v, c) : K.box(d, h, w, at + v, y, u, c); B(l, 0.62, 0.26, (a + b) / 2, 0.05, 0, W.wall); for (let i = 0; i < n; i++) { const c = a + (i + 0.5) * l / n, w = l / n - 0.42, m = Math.round((H - 0.42) / 0.19); for (let k = 0; k < m; k++) B(w, 0.14, 0.05, c, 0.5 + k * 0.19, 0, W.slat); for (const q of [-0.3, 0.3]) B(0.06, H - 0.4, 0.05, c + q * w, 0.36 + (H - 0.4) / 2, -0.05, 0x2b2e31); }
    if (pil) for (let i = 0; i <= n; i++) post(K, W, ...(ax === 'x' ? [a + i * l / n, at] : [at, a + i * l / n]), H); };
  const post = (K, W, x, z, H, s = 0.44) => { K.box(s, H + 0.35, s, x, (H + 0.05) / 2 - 0.1, z, W.pil); K.box(s + 0.12, 0.09, s + 0.12, x, H + 0.12, z, 0x7d8084); };
  const fence = (K, G, W, H) => { const { hw, gate: g, wicket: w, fz } = W, bz = -W.hd + 0.4, sx = hw - 0.4, a = g.x - g.w / 2, b = g.x + g.w / 2; run(K, W, bz, fz, -sx, 'z', H); run(K, W, bz, fz, sx, 'z', H); run(K, W, -sx, sx, bz, 'x', H); run(K, W, -sx, w - 0.75, fz, 'x', H); run(K, W, w + 0.75, a - 0.25, fz, 'x', H); if (sx - b > 0.8) run(K, W, b + 0.25, sx, fz, 'x', H);
    for (const x of [a - 0.25, b + 0.25]) { post(K, W, x, fz, H + 0.35, 0.56); G.push(new THREE.BoxGeometry(0.26, 0.24, 0.26).translate(x, H + 0.65, fz)); }
    // калитка с козырьком и почтовый ящик
    for (let k = 0; k < Math.round((H - 0.2) / 0.19); k++) K.box(1.1, 0.14, 0.05, w, 0.22 + k * 0.19, fz, W.slat); K.box(0.05, 0.22, 0.12, w + 0.42, 1, fz + 0.05, 0xc9ccd0); for (const q of [-0.72, 0.72]) K.box(0.26, 2.45, 0.3, w + q, 1.2, fz, W.pil); K.box(2.1, 0.16, 1.1, w, 2.48, fz, W.pil); K.box(0.4, 0.3, 0.2, w - 1.2, 1.15, fz + 0.24, 0x2b2e31); };
  const lampPost = (K, G, x, z, y = 0) => { K.cyl(0.05, 0.05, 0.75, x, y, z, 0x2b2e31, 8); G.push(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 10).translate(x, y + 0.83, z)); K.cyl(0.12, 0.12, 0.03, x, y + 0.93, z, 0x2b2e31, 10); };
  const lounger = (K, x, z, r) => { const c = Math.cos(r), s = Math.sin(r), P = (u, v) => [x + u * c + v * s, z - u * s + v * c], B = (w, h, d, u, y, v, k, rx = 0) => { const [a, b] = P(u, v); K.box(w, h, d, a, y, b, k, r, rx); }; B(0.68, 0.07, 1.3, 0, 0.34, 0.3, 0xf4f1e8); B(0.68, 0.07, 0.75, 0, 0.52, -0.66, 0xf4f1e8, 0.55); for (const u of [-0.28, 0.28]) for (const v of [-0.3, 0.85]) B(0.06, 0.32, 0.06, u, 0.16, v, 0x7a5533); };
  // верстак, шкаф с инструментом, шины, лампы — у задней стены гаража
  const shop = (K, G, x0, x1, z, y, top) => { const w = x1 - x0; K.box(2.2, 0.08, 0.6, x0 + 1.3, y + 0.92, z + 0.32, 0x8a6238); for (const q of [0.35, 2.2]) K.box(0.08, 0.9, 0.55, x0 + q, y + 0.45, z + 0.32, 0x3a3f45); K.box(0.9, 0.9, 0.5, x0 + 1.5, y + 0.46, z + 0.3, 0xb3261e); for (let i = 0; i < 4; i++) K.box(0.8, 0.03, 0.03, x0 + 1.5, y + 0.18 + i * 0.21, z + 0.56, 0xd9dcdf); K.box(2.2, 0.9, 0.04, x0 + 1.3, y + 1.6, z + 0.03, 0x51606b); for (let i = 0; i < 7; i++) K.box(0.05, 0.34 + (i % 3) * 0.1, 0.04, x0 + 0.45 + i * 0.28, y + 1.62, z + 0.07, i & 1 ? 0xd8b03a : 0xc9ccd0); K.box(1, 1.9, 0.5, x1 - 2.1, y + 0.95, z + 0.3, 0x5f666d); K.box(0.02, 1.8, 0.52, x1 - 2.1, y + 0.95, z + 0.31, 0x2b2e31); for (let i = 0; i < 4; i++) K.add(new THREE.TorusGeometry(0.24, 0.1, 8, 18).rotateX(HP).translate(x1 - 0.75, y + 0.12 + i * 0.2, z + 0.5), 0x17181a); for (const q of [0.3, 0.7]) for (const d of [1.6, 3.6]) G.push(new THREE.BoxGeometry(1.3, 0.05, 0.16).translate(x0 + w * q, top - 0.05, z + d)); };

  const base = (id, W, extra) => { const H = raw('r_' + id, id); if (!H) return null; const K = new Kit(), I = new Kit(), T = [], G = []; K.B = []; const X = extra(K, T, G, I) || []; return [...fuse(H, id), [lawn({ flat: id === 'vila6' }, W), grass()], [mergeGeometries(T), tile()], K.out(), [mergeGeometries(I.L), inner()], [mergeGeometries(K.B), leaves()], [mergeGeometries(G.map(g => g.index ? g.toNonIndexed() : g)), night('lotlamp', 0xffe2ae, 2.6)], ...X]; };
  const MAKE = {
    vila6: () => base('vila6', LOTS.vila6, (K, T, G, I) => { const W = LOTS.vila6, w = 0xf1efea; fence(K, G, W, 1.75);
      pave(T, K, 3.6, 14.25, 13.4, 24.3); pave(T, K, -4.1, 7.8, -2.3, 24.3); pave(T, K, -2.3, 7.8, 3.6, 9.6);
      // гараж из навеса: перемычка с деревом, столб между створками, стены, дверь в дом
      K.box(9.3, 1.62, 0.24, 8.48, 4.2, 14.3, W.door); for (let i = 0; i < 8; i++) K.box(9.3, 0.02, 0.26, 8.48, 3.5 + i * 0.2, 14.3, 0x24170e); K.box(0.38, 3.45, 0.42, 8.48, 1.7, 14.3, w); K.box(0.16, 3.45, 0.4, 3.86, 1.7, 14.3, w); K.box(0.16, 3.45, 0.4, 13.1, 1.7, 14.3, w); I.box(0.14, 5.9, 9.9, 12.98, 2.95, 9.2, 0xd9d5cc); I.box(9.2, 5, 0.14, 8.4, 3.45, 4.33, 0xd9d5cc); K.box(1.05, 2.15, 0.1, 4.9, 2.07, 4.45, W.door); K.box(0.05, 0.05, 0.12, 5.25, 2.0, 4.54, 0xd9dcdf); shop(K, G, 6.2, 12.8, 4.4, 1, 5.6);
      // бассейн с настилом и лежаками
      const x = -9.6, z = 19.4; T.push(uvXZ(new THREE.BoxGeometry(9.4, 0.36, 5.8).translate(x, 0.02, z), 3)); K.box(7.5, 0.1, 3.9, x, 0.2, z, 0xe9e5da); K.box(7.1, 0.1, 3.5, x, 0.215, z, 0x2f93ad); const wt = [new THREE.PlaneGeometry(7.1, 3.5).rotateX(-HP).translate(x, 0.285, z), mat('lotpool', { color: 0x59c3d6, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.86, envMapIntensity: 1.3, emissive: 0x0f5f74, emissiveIntensity: 0.25 })];
      for (const s of [-0.3, 0.3]) { K.rod(0.025, x + 3.2 + s * 0, 0.2, z + s, x + 3.2, 0.95, z + s, 0xd9dcdf); K.rod(0.025, x + 3.2, 0.95, z + s, x + 3.75, 0.95, z + s, 0xd9dcdf); K.rod(0.025, x + 3.75, 0.2, z + s, x + 3.75, 0.95, z + s, 0xd9dcdf); }
      for (let i = 0; i < 3; i++) lounger(K, x - 2.4 + i * 1.7, z - 4.3, 0); K.cyl(0.03, 0.03, 2.4, x + 2.7, 0, z - 4.3, 0xe5e1d6, 8); K.add(new THREE.ConeGeometry(1.5, 0.55, 10).translate(x + 2.7, 2.45, z - 4.3), 0xf3e9d2);
      for (let i = 0; i < 15; i++) bush(K, -16.6, 0, -22 + i * 3.1, 0.75, 3 + (i * 0.37 % 1) * 0.7, GREEN[i % 3], i); for (let i = 0; i < 11; i++) bush(K, -13.6 + i * 2.75, 0, -23.1, 0.7, 2.8 + (i * 0.53 % 1) * 0.6, GREEN[(i + 1) % 3], i + 20); for (let i = 0; i < 9; i++) bush(K, 16.7, 0, -19 + i * 4.6, 0.65, 2.7 + (i * 0.41 % 1) * 0.6, GREEN[i % 3], i + 40);
      bed(K, -9.6, 22.95, 9, 0.75, 0.04, [0xe0405a, 0xf6d04a, 0xf4f1ee], 3); bed(K, 0.6, 22.9, 4.4, 0.9, 0.04, [0xb767d6, 0xf4f1ee, 0xe0405a], 5); for (const [a, b] of [[1.1, 20.4], [2.3, 12.6], [-0.4, 16.6]]) bush(K, a, 0, b, 0.62, 1.05, GREEN[1], a);
      for (const [a, b] of [[-4.6, 22], [-4.6, 17.5], [-4.6, 13], [3.1, 21.5], [3.1, 16.5], [13.9, 21.5], [13.9, 16.5]]) lampPost(K, G, a, b); for (const a of [3.4, 13.4]) G.push(new THREE.BoxGeometry(0.12, 0.3, 0.12).translate(a, 2.6, 14.62)); return [wt, pool(W, true)]; }),
    vila2: () => base('vila2', LOTS.vila2, (K, T, G, I) => { const W = LOTS.vila2, w = 0xf1efe9; fence(K, G, W, 1.35);
      pave(T, K, 4.6, 4.05, 11, 13.8); pave(T, K, 1.05, 7.1, 2.75, 13.8);
      I.box(6.2, 0.1, 5.5, 7.8, 2.72, 1.15, w); I.box(6.1, 0.06, 5.6, 7.8, 0.045, 1.22, 0x8b8d8f); I.box(6.1, 2.7, 0.06, 7.8, 1.35, -1.5, w); I.box(0.05, 2.7, 5.4, 4.8, 1.35, 1.2, w); I.box(0.05, 2.7, 5.4, 10.8, 1.35, 1.2, w); I.box(6, 0.32, 0.08, 7.8, 2.42, 3.8, w); for (const q of [-1, 1]) I.box(0.42, 2.7, 0.08, 7.8 + q * 2.8, 1.35, 3.8, w); shop(K, G, 4.95, 10.7, -1.45, 0.02, 2.68);
      for (let i = 0; i < 10; i++) bush(K, 13.7, 0.05 + W.h(13.7, -12.6 + i * 2.6), -12.6 + i * 2.6, 0.62, 2.5 + (i * 0.37 % 1) * 0.6, GREEN[i % 3], i); for (let i = 0; i < 12; i++) bush(K, -13.2 + i * 2.35, 0.3, -12.8, 0.6, 2.4 + (i * 0.53 % 1) * 0.6, GREEN[(i + 1) % 3], i + 20); for (let i = 0; i < 6; i++) bush(K, -13.7, W.h(0, -10 + i * 3.6), -10 + i * 3.6, 0.62, 2.5 + (i * 0.41 % 1) * 0.6, GREEN[i % 3], i + 40);
      bed(K, -7.6, 12.3, 9.6, 0.8, 0.04, [0xe0405a, 0xf6d04a, 0xf4f1ee], 3); bed(K, -1, 5, 3, 0.9, 0.04, [0xb767d6, 0xf4f1ee, 0xf6d04a], 5); bed(K, 3.6, 5.8, 1.1, 2.6, 0.04, [0xf4f1ee, 0xe0405a], 7); for (const [a, b, r] of [[-11.2, 6.2, 0.9], [-9.4, 7.6, 0.6], [-6.4, 6.4, 0.7], [12.3, 10.4, 0.6], [12.3, 6.6, 0.6]]) bush(K, a, 0, b, r, r * 1.7, GREEN[1], a);
      for (const [a, b] of [[0.6, 12.4], [0.6, 9.2], [3.4, 12.4], [11.5, 12.4], [11.5, 8.5], [-11.6, -3]]) lampPost(K, G, a, b, W.h(a, b)); for (const a of [4.95, 10.65]) G.push(new THREE.BoxGeometry(0.12, 0.28, 0.12).translate(a, 1.9, 4.28)); return [pool(W)]; }),
  };
  const PROPS = {
    e_vila6: { n: 'Белая вилла, гараж', c: 'lot', make: 'vila6', kit: 'r_vila6', lot: 'vila6', bld: true, full: true },
    e_vila2: { n: 'Дом с беседкой, гараж', c: 'lot', make: 'vila2', kit: 'r_vila2', lot: 'vila2', bld: true, full: true },
  };
  return { MAKE, PROPS, H: { bush, bed, leaves, night, GREEN } };
}

// ---------- ворота ----------
let SM = null; const smat = () => SM || (SM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }));
const boxC = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(c); for (let i = 0; i < n; i++) q.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const GEO = {};
// секция гаражных ворот (середина в нуле) и сдвижные ворота (середина створки, низ в нуле)
const panel = (id, D) => GEO[id + D.w] || (GEO[id + D.w] = (() => { const n = Math.ceil(D.h / 0.56), h = D.h / n, c = LOTS[id].door; return { n, h, g: mergeGeometries([boxC(D.w, h + 0.004, 0.05, 0, 0, 0, c), boxC(D.w - 0.02, 0.014, 0.012, 0, h / 2 - 0.007, 0.024, 0x17181a), boxC(D.w - 0.1, 0.018, 0.012, 0, h * 0.16, 0.027, 0x17181a), boxC(D.w - 0.1, 0.018, 0.012, 0, -h * 0.17, 0.027, 0x17181a)]) }; })());
const leaf = (id, g) => GEO['g' + id] || (GEO['g' + id] = mergeGeometries([boxC(g.w, 0.12, 0.09, 0, 0.16, 0, 0x2b2e31), boxC(g.w, 0.08, 0.09, 0, g.h, 0, 0x2b2e31), ...[-0.5, -0.17, 0.17, 0.5].map(k => boxC(0.09, g.h - 0.1, 0.09, k * (g.w - 0.09), g.h / 2 + 0.06, 0, 0x2b2e31)), ...Array.from({ length: Math.round((g.h - 0.4) / 0.17) }, (_, i) => boxC(g.w - 0.1, 0.12, 0.04, 0, 0.32 + i * 0.17, 0, LOTS[id].slat))]));
const R = 0.32;
// где секция: сначала вверх по направляющей, потом по дуге под потолок
function pose(m, D, s) { const H = D.h + 0.02 - R * 0.3, a = R * HP; if (s <= H) { m.position.set(D.x, D.y + s, D.z); m.rotation.x = 0; } else if (s < H + a) { const t = (s - H) / R; m.position.set(D.x, D.y + H + Math.sin(t) * R, D.z - (1 - Math.cos(t)) * R); m.rotation.x = -t; } else { m.position.set(D.x, D.y + H + R, D.z - R - (s - H - a)); m.rotation.x = -HP; } }
function parts(id) { const W = LOTS[id], L = []; if (W.open) return L; for (const D of W.doors) { const P = panel(id, D); for (let i = 0; i < P.n; i++) { const m = new THREE.Mesh(P.g, smat()); m.userData.D = D; m.userData.s = (i + 0.5) * P.h; pose(m, D, m.userData.s); L.push(m); } } const g = new THREE.Mesh(leaf(id, W.gate), smat()); g.position.set(W.gate.x, 0, W.fz - 0.2); L.push(g); for (const m of L) m.castShadow = m.receiveShadow = true; return L; }
// закрытые ворота — для картинки в палитре
export const still = id => parts(id).map(m => { m.updateMatrix(); return [m.geometry.clone().applyMatrix4(m.matrix), m.material]; });

export class Lots {
  constructor() { this.group = new THREE.Group(); this.M = new Map(); this.L = []; this.dim = 0; }
  // дома на карте → ворота к ним; items — [предмет, id участка]
  sync(items) {
    const S = new Set(); for (const [o, id] of items) { S.add(o); let e = this.M.get(o); if (!e) { const g = new THREE.Group(), L = parts(id), W = LOTS[id]; for (const m of L) g.add(m); this.M.set(o, e = { o, id, W, g, D: [...W.doors.map(D => ({ D, u: 0, w: 0, L: L.filter(m => m.userData.D === D), v: 1 / 2.4 })), ...(W.open ? [] : [{ gate: true, D: W.gate, u: 0, w: 0, L: [L[L.length - 1]], v: 1 / 2.6 }])], rest: 9 }); this.group.add(g); } e.c = Math.cos(o.r); e.s = Math.sin(o.r); e.g.position.set(o.x, o.y, o.z); e.g.rotation.y = o.r; }
    for (const [o, e] of this.M) if (!S.has(o)) { this.group.remove(e.g); this.M.delete(o); } this.L = [...this.M.values()];
  }
  // высота двора под точкой (или g, если точка не на участке)
  y(x, z, g) { for (const e of this.L) { const dx = x - e.o.x, dz = z - e.o.z; if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue; const a = dx * e.c - dz * e.s, b = dx * e.s + dz * e.c, m = Math.min(e.W.hw - Math.abs(a), e.W.hd - Math.abs(b)); if (m <= 0) continue; const y = e.o.y + 0.06 + e.W.h(a, b); return g + (y - g) * Math.min(1, m / 0.9); } return g; }
  // преграды: закрытые створки
  solids(put) { for (const e of this.L) for (const d of e.D) { const D = d.D, z = d.gate ? e.W.fz - 0.2 : D.z, y = e.o.y + (D.y || 0); d.solid = { x: e.o.x + D.x * e.c + z * e.s, z: e.o.z - D.x * e.s + z * e.c, hw: D.w / 2, hd: 0.1, c: e.c, n: e.s, y0: y - 0.4, y1: y + D.h, off: d.u > 0.6 }; put(d.solid, D.w / 2 + 0.2); } }
  // P — машина игрока: x, y, z, v, thr; без неё всё закрывается
  step(dt, P) {
    let dim = 0;
    for (const e of this.L) { if (e.W.open) continue; let a = 1e9, b = 1e9; if (P && Math.abs(P.x - e.o.x) < 60 && Math.abs(P.z - e.o.z) < 60 && Math.abs(P.y - e.o.y) < 5) { const dx = P.x - e.o.x, dz = P.z - e.o.z; a = dx * e.c - dz * e.s; b = dx * e.s + dz * e.c; }
      const W = e.W, r = W.room, inside = a > r[0] && a < r[2] && b > r[1] && b < r[3] - 1.9; if (a > r[0] && a < r[2] && b > r[1] && b < r[3] + 14) dim = Math.sqrt(Math.min(1, (r[3] + 14 - b) / 12)); e.rest = inside && Math.abs(P.v) < 0.4 && !P.go ? e.rest + dt : 0;
      for (const d of e.D) { const D = d.D; if (d.gate) d.w = Math.abs(a - D.x) < D.w / 2 + 3 && Math.abs(b - W.fz) < 12 ? 1 : 0; else d.w = inside ? (e.rest > 1.6 ? 0 : Math.abs(a - D.x) < D.w / 2 + 0.4 ? 1 : 0) : Math.abs(a - D.x) < D.w / 2 + 1.2 && b > r[1] && b < D.z + 9 ? 1 : 0;
        if (d.u === d.w) continue; d.u = d.w > d.u ? Math.min(1, d.u + dt * d.v) : Math.max(0, d.u - dt * d.v); const k = d.u * d.u * (3 - 2 * d.u); if (d.gate) d.L[0].position.x = D.x + D.dir * k * (D.w - 0.1); else for (const m of d.L) pose(m, D, m.userData.s + k * (D.h + 0.1)); if (d.solid) d.solid.off = d.u > 0.6; } }
    this.dim += (dim - this.dim) * (1 - Math.exp(-dt * 3));
  }
  // камера, когда машина в гараже: не выходит за стены и потолок; p — где хочет стоять, c — машина. Возвращает 0…1: насколько тесно
  room(c, p) {
    for (const e of this.L) { const dx = c.x - e.o.x, dz = c.z - e.o.z; if (e.W.open || Math.abs(dx) > 31 || Math.abs(dz) > 31 || Math.abs(c.y - e.o.y) > 4) continue; const r = e.W.room, a = dx * e.c - dz * e.s, b = dx * e.s + dz * e.c; if (a < r[0] || a > r[2] || b < r[1] || b > r[3]) continue;
      const t = sst(r[3] - 0.4, r[3] - 2.2, b), q = 0.75 * t, X = p.x - c.x, Z = p.z - c.z, C = Math.cos(q), S = Math.sin(q), x = X * C + Z * S, z = Z * C - X * S; let u = a + x * e.c - z * e.s, v = b + x * e.s + z * e.c; const D = e.D.find(d => !d.gate && d.u > 0.85 && Math.abs(a - d.D.x) < d.D.w / 2);
      if (D && v > r[3] - 0.4) { const m = D.D.w / 2 - 0.35; u += (clamp(u, D.D.x - m, D.D.x + m) - u); p.y = Math.min(p.y, e.o.y + D.D.y + D.D.h - 0.35); } else { v = clamp(v, r[1] + 0.35, r[3] - 0.4); u = clamp(u, r[0] + 0.35, r[2] - 0.35); p.y = Math.min(p.y, e.o.y + e.W.top); }
      p.x = e.o.x + u * e.c + v * e.s; p.z = e.o.z - u * e.s + v * e.c; return t; }
    return 0;
  }
  see(x, y, z) { for (const e of this.L) e.g.visible = Math.hypot(e.o.x - x, e.o.y - y, e.o.z - z) < 900; }
}
