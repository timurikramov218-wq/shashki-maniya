// Растительность и камни Сольмары. Кипарисы (свои модели), оливы (дубы EZ-Tree, серебристая листва, меньше ростом),
// сосновые леса в предгорьях, дубы и ясени, кусты маквиса, пальмы у моря и на набережной, скалы на обрывах и в горах.
// Вблизи — полные модели (сколько-то ближайших), дальше — картинки (скрещённые плоскости), прячутся там, где стоят модели.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, SEA_Y, fbm, ss, hash, rng, coastD, cliffAt, CITY, FEST, RING, TOWNS } from './map.js';
import { gH, distAt, villageW } from './terrain.js';
import { WIND } from '../road.js';
import { fogHook } from '../sky.js';
import { TEX } from '../textures.js';

export const OLIVE = `{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l) * vec3(0.8, 0.9, 0.72) * 1.3, 0.7); }`;
export const tinted = (m, glsl, key) => { const c = m.clone(), base = m.onBeforeCompile, k0 = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  c.onBeforeCompile = (sh, r) => { if (base) base.call(c, sh, r); else fogHook(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + glsl); };
  c.customProgramCacheKey = () => k0 + '-' + key; return c; };
// кипарис: вытянутая «свеча» с комковатой хвоей; near — подробный, far — упрощённый
export function cypressGeo(seg, rings, seed) {
  const r = rng(seed), pos = [], col = [], idx = [], H = 1, c = new THREE.Color();
  for (let j = 0; j <= rings; j++) { const t = j / rings, prof = Math.pow(Math.sin(Math.PI * (0.05 + 0.95 * t) * 0.5 + Math.PI * 0.5 * t), 0.6) * (1 - t) ** 0.55 * (t < 0.06 ? 0.55 + t * 7 : 1);
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, n = 1 + (seg > 6 ? 0.16 * Math.sin(a * 5 + t * 23 + r() * 0.5) + 0.1 * Math.sin(a * 9 - t * 41) : 0), rr = 0.11 * prof * n;
      pos.push(Math.cos(a) * rr, t * H, Math.sin(a) * rr); const v = 0.75 + 0.25 * Math.sin(a * 3 + t * 30) * (seg > 6 ? 1 : 0) + t * 0.15; c.setRGB(0.12 * v, 0.2 * v, 0.1 * v); col.push(c.r, c.g, c.b); } }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const uv = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) uv.push(i / seg * 3, j / rings * 14); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function cypressMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, normalMap: TEX.noiseN, normalScale: new THREE.Vector2(1.6, 1.6), envMapIntensity: 0.35 });
  m.onBeforeCompile = sh => { fogHook(sh); sh.uniforms.uWind = WIND;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
      #else
        float ph = 0.0;
      #endif
      transformed.x += sin(uWind * 1.1 + ph) * position.y * position.y * 0.012; transformed.z += cos(uWind * 0.9 + ph) * position.y * position.y * 0.009;`); };
  m.customProgramCacheKey = () => 'cypress'; return m;
}

export function buildFlora(W) {
  const R = W.road, TK = R.treeKit(), PK = R.palmKit(), RK = R.rockKit(), r = rng(4242), rr = (a, b) => a + r() * (b - a);
  const K = {}, kind = (name, tiers, far, trunk, cap) => (K[name] = { tiers, far, trunk, items: [] });
  if (TK) {
    // вблизи — модели (их немного: каждая — тысячи треугольников), дальше — картинки; кусты — только вблизи
    for (const n of ['oakA', 'oakB', 'ash', 'pineA', 'pineB', 'pineC', 'bush']) { const T = TK[n]; if (!T) continue; const parts = [T.bark, T.leaf], pine = n.startsWith('pine');
      kind(n, n === 'bush' ? [[parts, 42, 60]] : [[parts, pine ? 62 : 56, pine ? 16 : 10]], n === 'bush' ? [] : [T.imp], n === 'bush' ? 0 : pine ? 0.42 : 0.5); }
    const T = TK.oakA; if (T) { const leaf = tinted(T.leaf[1], OLIVE, 'olive'), imp = tinted(T.imp[1], OLIVE, 'olive-imp');
      kind('olive', [[[T.bark, [T.leaf[0], leaf]], 56, 24]], [[T.imp[0], imp]], 0.32); }
  }
  if (PK) kind('palm', [[PK, 85, 24]], R.palmImp ? [R.palmImp] : [], 0.3);
  { const m = cypressMat(), near = [cypressGeo(10, 12, 7), m], far = [cypressGeo(5, 4, 9), m];
    kind('cypress', [[[near], 170, 140]], [far], 0.45); K.cypress.farAll = true; }
  if (RK) for (const n of ['rock_face_01', 'boulder_02', 'namaqualand_boulder_05', 'coast_rocks_05', 'drone_rock_01', 'mountainside']) if (RK[n]) { kind(n, [[RK[n].hi, 60, 14], [RK[n].lo, 420, 120]], [], 0); K[n].rk = RK[n]; }
  const has = n => !!K[n];
  W.col = W.col || [];
  const put = (name, x, z, sc, o = {}) => {
    if (!has(name)) return false; const k = K[name], y = gH(W, x, z);
    let s = sc; if (k.rk && o.h) s = o.h / k.rk.size.y;
    k.items.push({ x, y: y - (k.rk ? 0.3 * s : 0.1), z, ry: o.ry ?? r() * 6.28, sc: s });
    const cr = k.trunk ? k.trunk * s : k.rk ? Math.max(k.rk.size.x, k.rk.size.z) * s * 0.33 : 0;
    if (cr > 0.2) W.col.push({ x, z, r: cr });
    return true;
  };
  W.floraPut = put;
  // ---------- зоны ----------
  const ellD = (x, z, c, a, b) => Math.hypot((x - c.x) / a, (z - c.z) / b);
  const inCity = (x, z) => x > CITY.x0 - 120 && x < CITY.x1 + 120 && z < CITY.z1 + 90 && coastD(x, z) > -10;
  const blocked = (x, z) => inCity(x, z) || ellD(x, z, FEST, 720, 520) < 1 || ellD(x, z, RING, 560, 420) < 1 || (W.noFlora && W.noFlora(x, z));
  const S = 9;
  for (let z = -HALF + 30; z < HALF - 30; z += S) for (let x = -HALF + 30; x < HALF - 30; x += S) {
    const px = x + rr(-3.8, 3.8), pz = z + rr(-3.8, 3.8), u = r();
    const d = distAt(W, px, pz); if (d < 3.2) continue;
    const y = gH(W, px, pz); if (y < SEA_Y + 1.2) continue;
    const dc = coastD(px, pz); if (dc < 70 && y < SEA_Y + 4.5) continue;   // пляж
    if (blocked(px, pz)) continue;
    const vw = villageW(px, pz); if (vw > 0.72) continue;
    const hl = gH(W, px - 3, pz), hr = gH(W, px + 3, pz), hd = gH(W, px, pz - 3), hu = gH(W, px, pz + 3), slope = Math.hypot(hr - hl, hu - hd) / 6;
    const big = d > 6.5;
    if (slope > 0.95) { if (u < 0.022 && d > 25) put(r() < 0.5 ? 'rock_face_01' : 'boulder_02', px, pz, 1, { h: rr(3, 7) }); continue; }
    if (y > 330) { const k = 1 - ss(430, 620, y); if (u < 0.05 * k && big) put(r() < 0.6 ? 'pineC' : 'pineA', px, pz, rr(0.7, 1.05)); else if (u < 0.05 * k + 0.012) put(r() < 0.5 ? 'boulder_02' : 'namaqualand_boulder_05', px, pz, 1, { h: rr(1.2, 4) }); continue; }
    const fw = ss(0.5, 0.64, fbm(px * 0.0021 + 5, pz * 0.0021 - 3, 3)) * ss(1300, 1900, pz) * (1 - vw);
    const cl = dc < 320 ? cliffAt(px) : 0;
    if (fw > 0.05) {   // сосновый лес
      if (u < 0.5 * fw && big) put(r() < 0.45 ? 'pineA' : r() < 0.6 ? 'pineB' : 'pineC', px, pz, rr(0.75, 1.2));
      else if (u < 0.5 * fw + 0.08) put('bush', px, pz, rr(1, 2.2));
      else if (u < 0.5 * fw + 0.09) put('namaqualand_boulder_05', px, pz, 1, { h: rr(0.8, 2) });
      continue; }
    if (cl > 10 && dc < 280) {   // плато над обрывами: приморские сосны, кусты, камни
      if (u < 0.07 && big) put('pineC', px, pz, rr(0.8, 1.15)); else if (u < 0.2) put('bush', px, pz, rr(1.1, 2.4)); else if (u < 0.215 && dc < 90) put('coast_rocks_05', px, pz, 1, { h: rr(1.5, 3.5) });
      continue; }
    // оливковые рощи: ровные ряды на пологих склонах холмов
    const grove = ss(0.63, 0.68, fbm(px * 0.0032 + 21, pz * 0.0032 - 4, 2)) * (1 - ss(0.25, 0.45, slope)) * (1 - ss(200, 280, y));
    if (grove > 0.5) { if (u < 0.55 && d > 5) put('olive', x + rr(-0.6, 0.6), z + rr(-0.6, 0.6), rr(0.36, 0.48)); else if (u < 0.6) put('bush', px, pz, rr(0.7, 1.2)); continue; }
    // холмы: маквис, отдельные оливы, дубы, кипарисы
    const rocky = ss(0.55, 0.75, fbm(px * 0.007 + 9, pz * 0.007, 2));
    if (u < 0.05 + 0.07 * rocky) put('bush', px, pz, rr(0.9, 2.3));
    else if (u < 0.07 + 0.07 * rocky && big) put('olive', px, pz, rr(0.38, 0.55));
    else if (u < 0.082 + 0.07 * rocky && big) put(r() < 0.6 ? 'oakA' : r() < 0.5 ? 'oakB' : 'ash', px, pz, rr(0.65, 0.95));
    else if (u < 0.086 + 0.07 * rocky && big) put('cypress', px, pz, rr(10, 16));
    else if (u < 0.089 + 0.07 * rocky) put('namaqualand_boulder_05', px, pz, 1, { h: rr(0.6, 1.8) });
  }
  // деревья у построек: кипарисы у церквей и хуторов, пальмы на бульваре и у собора, сосны у крепости
  for (const t of W.extraTrees || []) put(t.k, t.x, t.z, t.s);
  // аллеи кипарисов вдоль дорог (у деревень и на винной дороге), пальмы на набережной и у пляжей
  for (const Rd of W.roads) {
    const alley = { vine: 1, vmon: 1, vvin: 1, voli: 1, vros: 1, ridge: 0.35, lav: 0.5, forest: 0.25, north: 0.4, east: 0.3, cape: 0.6 }[Rd.id] || 0;
    const palms = Rd.id === 'coast' || Rd.id === 'vine2' || Rd.id === 'fest';
    if (!alley && !palms) continue;
    for (let i = 4; i <= Rd.n - 4; i += 4) { if (Rd.br[i] || Rd.tun[i]) continue;
      const s = i * Rd.step, x0 = Rd.x[i], z0 = Rd.z[i];
      for (const sd of [-1, 1]) { const off = Rd.hw + (palms ? 3.2 : 4.5), x = x0 - Rd.tz[i] * sd * off, z = z0 + Rd.tx[i] * sd * off;
        if (distAt(W, x, z) < 2.5 || gH(W, x, z) < SEA_Y + 1.5) continue;
        if (palms) { const near = coastD(x, z) < 260 || Rd.id === 'fest' && s > Rd.len - 500; if (near && hash(i, sd + 7) < 0.8 && !(Rd.id === 'coast' && coastD(x, z) < 15) && !(W.noFlora && W.noFlora(x, z))) put('palm', x, z, rr(0.85, 1.15)); continue; }
        const seg = fbm(s * 0.004 + Rd.n, sd * 3.1, 2);
        if (seg > 1 - alley * 0.75 && hash(i * 3, sd + 11) < 0.9 && !blocked(x, z)) put('cypress', x, z, rr(11, 15)); } } }
  // ---------- меши ----------
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sv = new THREE.Vector3();
  W.hides = []; W.kinds = []; W.big = W.big || []; W.reflHide = W.reflHide || [];
  const hideMat = (m, RN) => {
    const c = m.clone(), base = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '', U = { value: new THREE.Vector3(0, 0, RN - 4) };
    c.onBeforeCompile = (sh, rd) => { if (base) base.call(c, sh, rd); else fogHook(sh); sh.uniforms.uHideC = U;
      sh.vertexShader = 'uniform vec3 uHideC;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\n if (distance(vec2(instanceMatrix[3].x, instanceMatrix[3].z), uHideC.xy) < uHideC.z) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);\n#endif'); };
    c.customProgramCacheKey = () => key + '-whide'; W.hides.push(U); hu.push(U); return c;
  };
  const TS = 2 * HALF / 4;
  let hu = [];
  for (const [name, k] of Object.entries(K)) {
    if (!k.items.length) continue;
    hu = [];
    const RH = k.tiers[k.tiers.length - 1][1];
    // дальние картинки — участками 2 × 2 км (4 × 4 на карту): сзади отсекаются камерой
    const tl = new Map(); for (const it of k.items) { const key = Math.min(3, Math.floor((it.x + HALF) / TS)) * 100 + Math.min(3, Math.floor((it.z + HALF) / TS)); let L = tl.get(key); if (!L) tl.set(key, L = []); L.push(it); }
    for (const [g, m] of k.far) { const fm = hideMat(m, RH);
      for (const L of tl.values()) { const im = new THREE.InstancedMesh(g, fm, L.length); let cx = 0, cz = 0; const c = new THREE.Color();
        L.forEach((it, i) => { im.setMatrixAt(i, m4.compose(v.set(it.x, it.y, it.z), q.setFromEuler(e.set(0, it.ry, 0)), name === 'cypress' ? sv.set(it.sc * 0.9, it.sc, it.sc * 0.9) : sv.setScalar(it.sc))); cx += it.x / L.length; cz += it.z / L.length;
          const h = hash(Math.round(it.x), Math.round(it.z)); im.setColorAt(i, c.setRGB(0.8 + h * 0.24, 0.82 + h * 0.2, 0.76 + h * 0.2)); });
        im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); W.group.add(im); W.big.push({ o: im, x: cx, z: cz, far: 4200 }); W.reflHide.push(im); } }
    const tiers = k.tiers.map(([parts, RN, cap0], ti) => { const cap = Math.min(k.items.length, cap0); return { RN, cap, meshes: parts.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.castShadow = ti === 0; im.receiveShadow = true; im.frustumCulled = false; W.group.add(im); if (name !== 'palm') W.reflHide.push(im); return im; }) }; });
    const grid = new Map(); k.items.forEach((it, i) => { const key = Math.floor((it.z + HALF) / 64) * 200 + Math.floor((it.x + HALF) / 64); let L = grid.get(key); if (!L) grid.set(key, L = []); L.push(i); });
    W.kinds.push({ name, k, tiers, grid, RH, cyp: name === 'cypress', hu });
  }
  W.floraCounts = Object.fromEntries(Object.entries(K).map(([n, k]) => [n, k.items.length]));
}
// ближние модели вокруг точки (x, z)
export function refreshFlora(W, x, z) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sv = new THREE.Vector3();
  const gi = Math.floor((x + HALF) / 64), gj = Math.floor((z + HALF) / 64);
  for (const { k, tiers, grid, RH, cyp, hu } of W.kinds) {
    const gr = Math.ceil(RH / 64), cnt = tiers.map(() => 0);
    // ближние — первыми (по кольцам), чтобы предел числа моделей не съели дальние
    const cand = [];
    for (let j = gj - gr; j <= gj + gr; j++) for (let i = gi - gr; i <= gi + gr; i++) { const L = grid.get(j * 200 + i); if (!L) continue;
      for (const idx of L) { const it = k.items[idx], d2 = (it.x - x) ** 2 + (it.z - z) ** 2; if (d2 < RH * RH) cand.push(d2, idx); } }
    const ord = []; for (let c = 0; c < cand.length; c += 2) ord.push(c); ord.sort((a, b) => cand[a] - cand[b]);
    let cover = RH;   // докуда стоят модели: дальше — картинки (если моделей не хватило — картинки начинаются ближе)
    for (const c of ord) { const d2 = cand[c], it = k.items[cand[c + 1]];
      let ti = 0; while (ti < tiers.length - 1 && (d2 > tiers[ti].RN * tiers[ti].RN || cnt[ti] >= tiers[ti].cap)) ti++;
      const T = tiers[ti]; if (cnt[ti] >= T.cap || d2 > T.RN * T.RN) { if (cover === RH) cover = Math.sqrt(d2); continue; }
      m4.compose(v.set(it.x, it.y, it.z), q.setFromEuler(e.set(0, it.ry, 0)), cyp ? sv.set(it.sc * 0.9, it.sc, it.sc * 0.9) : sv.setScalar(it.sc)); for (const im of T.meshes) im.setMatrixAt(cnt[ti], m4); cnt[ti]++; }
    tiers.forEach((T, ti) => { for (const im of T.meshes) { im.count = cnt[ti]; im.instanceMatrix.needsUpdate = true; } });
    for (const U of hu) U.value.set(x, z, cover - 0.3);
  }
}
