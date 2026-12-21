// Дороги Сольмары — графика: полотно с разметкой (мокрый асфальт, свет фонарей), съезды на перекрёстках,
// мосты-виадуки на опорах, тоннели с порталами и светильниками, отбойники, поребрики автодрома.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nat, clamp, ss, CELL } from './map.js';
import { TEX } from '../textures.js';
import { fogHook } from '../sky.js';
import { LAMP } from '../road.js';


// ---------- текстуры полотна (32 px на метр поперёк) ----------
function asphalt(g, W, H, base = 46, spread = 16) {
  const im = g.createImageData(W, H), d = im.data;
  for (let i = 0; i < W * H; i++) { const r = Math.random(); let v = base + (Math.random() - 0.5) * spread; if (r < 0.06) v += 8 + Math.random() * 22; else if (r < 0.1) v -= 9 + Math.random() * 8; d[i * 4] = v; d[i * 4 + 1] = v + 1; d[i * 4 + 2] = v + 3; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  for (let k = 0; k < (W * H) / 14000; k++) { const x = Math.random() * W, y = Math.random() * H, r = 30 + Math.random() * 110, gr = g.createRadialGradient(x, y, 0, x, y, r), a = Math.random() < 0.5 ? 'rgba(10,10,12,' : 'rgba(92,90,86,';
    gr.addColorStop(0, a + (0.05 + Math.random() * 0.07) + ')'); gr.addColorStop(1, a + '0)'); g.fillStyle = gr; for (const oy of [-H, 0, H]) g.fillRect(x - r, y - r + oy, r * 2, r * 2); }
}
const paintLine = (g, x0, x1, y0, y1, col = 'rgba(238,238,232,0.93)') => { g.fillStyle = col; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.fillStyle = 'rgba(30,30,30,0.22)'; for (let i = 0; i < (x1 - x0) * (y1 - y0) / 30; i++) g.fillRect(x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0), 1.6, 1.6); };
// разметка: lines — [смещение от оси, м; ширина, м; штрих 0..1 (0 — сплошная); цвет]
function roadTex(hw, lines, o = {}) {
  const PX = 32, W = Math.ceil(hw * 2 * PX / 4) * 4, Lm = o.len || 24, H = Lm * 24, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), X = m => W / 2 + m * W / (2 * hw);
  asphalt(g, W, H, o.base || 46);
  // накатанные колеи
  for (const lc of o.ruts || []) for (const t of [-0.9, 0.9]) { const x = X(lc + t), gr = g.createLinearGradient(x - 26, 0, x + 26, 0); gr.addColorStop(0, 'rgba(10,10,12,0)'); gr.addColorStop(0.5, 'rgba(10,10,12,0.22)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(x - 26, 0, 52, H); }
  if (o.side) o.side(g, W, H, X);
  for (const [m, w, dash, col] of lines) { const a = X(m - w / 2), b = X(m + w / 2); if (!dash) paintLine(g, a, b, 0, H, col); else { const per = H / (o.per || 2); for (let y = 0; y < H; y += per) paintLine(g, a, b, y, y + per * dash, col); } }
  // потёртости поверх разметки
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < W * H / 60; i++) { g.fillStyle = `rgba(40,40,42,${Math.random() * 0.5})`; g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapT = THREE.RepeatWrapping; t.wrapS = THREE.ClampToEdgeWrapping; t.userData = { len: Lm }; return t;
}
function makeTextures() {
  const T = {};
  const e = 'rgba(238,238,232,0.93)', y = 'rgba(232,186,40,0.92)';
  // автострада 3+3: разделитель (бетон), сплошные у разделителя и обочин, пунктир 6/12 м
  T.mw = roadTex(16, [[-1.35, 0.2, 0, e], [1.35, 0.2, 0, e], [-12.2, 0.25, 0, e], [12.2, 0.25, 0, e], [-4.8, 0.16, 1 / 3, e], [4.8, 0.16, 1 / 3, e], [-8.4, 0.16, 1 / 3, e], [8.4, 0.16, 1 / 3, e]],
    { len: 18, per: 1, ruts: [-3, -6.6, -10.2, 3, 6.6, 10.2], side: (g, W, H, X) => { g.fillStyle = 'rgba(150,146,138,0.55)'; g.fillRect(X(-1.2), 0, X(1.2) - X(-1.2), H); for (const s of [-1, 1]) { g.fillStyle = 'rgba(96,92,86,0.18)'; g.fillRect(Math.min(X(s * 12.4), X(s * 16)), 0, Math.abs(X(s * 16) - X(s * 12.4)), H); } } });
  // 2+2: двойная сплошная по оси, пунктир между полосами
  T.main = roadTex(8.6, [[-0.14, 0.12, 0, e], [0.14, 0.12, 0, e], [-3.75, 0.13, 0.25, e], [3.75, 0.13, 0.25, e], [-7.55, 0.18, 0, e], [7.55, 0.18, 0, e]], { len: 24, per: 2, ruts: [-1.9, -5.6, 1.9, 5.6] });
  // 1+1: прерывистая по оси, сплошные по краям
  T.local = roadTex(4.6, [[0, 0.12, 0.33, e], [-3.75, 0.14, 0, e], [3.75, 0.14, 0, e]], { len: 24, per: 2, ruts: [-1.9, 1.9], base: 48 });
  T.mtn = roadTex(4.3, [[0, 0.12, 0.5, y], [-3.55, 0.13, 0, e], [3.55, 0.13, 0, e]], { len: 24, per: 3, ruts: [-1.85, 1.85], base: 50 });
  // городская улица: полосы, парковочные карманы, бордюр и плиточный тротуар
  T.street = roadTex(9.2, [[0, 0.12, 0.4, e], [-4.1, 0.1, 0.12, e], [4.1, 0.1, 0.12, e]], { len: 24, per: 4, ruts: [-2, 2], side: (g, W, H, X) => {
    for (const s of [-1, 1]) { const a = Math.min(X(s * 6.15), X(s * 9.2)), b = Math.max(X(s * 6.15), X(s * 9.2));
      g.fillStyle = '#9a948a'; g.fillRect(a, 0, b - a, H);
      for (let yy = 0; yy < H; yy += 16) for (let xx = a; xx < b; xx += 16) { const v = 140 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(xx + 1, yy + 1, 14, 14); }
      g.fillStyle = '#c9c4ba'; g.fillRect(s < 0 ? b - 7 : a, 0, 7, H); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(s < 0 ? b : a - 2, 0, 2, H); } } });
  // трасса автодрома: широкие белые края, «резина» на траектории
  T.track = roadTex(7.2, [[-6.95, 0.3, 0, e], [6.95, 0.3, 0, e]], { len: 24, per: 1, base: 42, ruts: [-2, 2, 0], side: (g, W, H) => { for (let i = 0; i < 30; i++) { const x = W * (0.3 + Math.random() * 0.4), gr = g.createLinearGradient(x - 40, 0, x + 40, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 40, 0, 80, H); } } });
  // съезды: асфальт без разметки, в мировых координатах (плитка 8 × 8 м)
  { const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); asphalt(g, S, S, 46);
    T.link = new THREE.CanvasTexture(c); T.link.colorSpace = THREE.SRGBColorSpace; T.link.anisotropy = 8; T.link.wrapS = T.link.wrapT = THREE.RepeatWrapping; }
  // поребрики автодрома: красно-белые
  { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f2f0ea' : '#c8201c'; g.fillRect(0, i * 64, 64, 64); } g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 6, 256);
    T.kerb = new THREE.CanvasTexture(c); T.kerb.colorSpace = THREE.SRGBColorSpace; T.kerb.wrapT = THREE.RepeatWrapping; T.kerb.anisotropy = 8; }
  return T;
}
// ---------- бетон сооружений: опалубка (швы щитов 2,4 × 1,2 м, отверстия стяжек, потёки), развёртка по мировым координатам ----------
function formworkTex() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), PW = S / 2, PH = S / 4;   // 4,8 м на плитку
  for (let py = 0; py < 4; py++) for (let px = 0; px < 2; px++) { const v = 172 + (Math.random() - 0.5) * 18 | 0; g.fillStyle = `rgb(${v},${v - 2},${v - 7})`; g.fillRect(px * PW, py * PH, PW, PH); }
  const im = g.getImageData(0, 0, S, S), d = im.data;
  for (let i = 0; i < S * S; i++) { const n = (Math.random() - 0.5) * 16 + (Math.random() < 0.02 ? -22 : 0); d[i * 4] += n; d[i * 4 + 1] += n; d[i * 4 + 2] += n; }
  g.putImageData(im, 0, 0);
  for (let k = 0; k < 26; k++) { const x = Math.random() * S, y = Math.random() * S, r = 20 + Math.random() * 70, gr = g.createRadialGradient(x, y, 0, x, y, r), a = Math.random() < 0.6 ? 'rgba(70,68,62,' : 'rgba(215,212,204,';
    gr.addColorStop(0, a + (0.08 + Math.random() * 0.1) + ')'); gr.addColorStop(1, a + '0)'); g.fillStyle = gr; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) g.fillRect(x - r + ox, y - r + oy, r * 2, r * 2); }
  // потёки сверху вниз
  for (let k = 0; k < 18; k++) { const x = Math.random() * S, w = 3 + Math.random() * 10, y0 = (Math.random() * 4 | 0) * PH, h = PH * (0.4 + Math.random() * 1.4), gr = g.createLinearGradient(0, y0, 0, y0 + h);
    gr.addColorStop(0, 'rgba(60,58,52,0.22)'); gr.addColorStop(1, 'rgba(60,58,52,0)'); g.fillStyle = gr; g.fillRect(x, y0, w, h); }
  // швы щитов и отверстия стяжек
  g.fillStyle = 'rgba(40,38,34,0.42)'; for (let py = 0; py <= 4; py++) g.fillRect(0, py * PH - 1, S, 2); for (let px = 0; px <= 2; px++) g.fillRect(px * PW - 1, 0, 2, S);
  for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) { const x = (px + 0.5) * S / 4, y = (py + 0.5) * PH; g.fillStyle = 'rgba(30,28,25,0.55)'; g.beginPath(); g.arc(x, y, 3.2, 0, 6.3); g.fill(); g.fillStyle = 'rgba(230,228,220,0.3)'; g.beginPath(); g.arc(x + 1, y + 1.5, 3.2, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// развёртка текстуры по мировым координатам: стены — (x|z, y), горизонтальные грани — (x, z); у геометрии uv не нужны
function worldUV(m, sc, key) {
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    { vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz, wn = abs(normalize(mat3(modelMatrix) * normal)); vec2 wuv = (wn.y > 0.7 ? wp.xz : (wn.x > wn.z ? wp.zy : wp.xy)) * ${sc.toFixed(5)};
      #ifdef USE_MAP
      vMapUv = wuv;
      #endif
      #ifdef USE_NORMALMAP
      vNormalMapUv = wuv * 2.3;
      #endif
    }`); };
  m.customProgramCacheKey = () => 'wuv-' + key; return m;
}
// материалы сооружений Сольмары: бетон (порталы, опоры, борта мостов), парапет, отделка тоннеля
export function structMats(M) {
  const fw = formworkTex(), mk = (col, key, side = THREE.FrontSide) => worldUV(new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, map: fw, normalMap: TEX.noiseN, normalScale: new THREE.Vector2(0.45, 0.45), side }), 1 / 4.8, key);
  const tunnel = worldUV(M.tunnel.clone(), 1 / 3, 'tun'); tunnel.side = THREE.DoubleSide;
  return { concrete: mk(0xf2efe8, 'conc'), hood: mk(0xf2efe8, 'hood', THREE.DoubleSide), parapet: mk(0xfffcf4, 'par'), tunnel, tunLight: M.tunLight, rail: M.rail, post: M.post };
}

// материал полотна: мокрый асфальт (лужи), свет фонарей по длине дороги (attribute aLamp: s, поперёк, шаг, вынос)
export const WET = { value: 0 };
function roadMat(map, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.92, normalMap: TEX.noiseN, normalScale: new THREE.Vector2(0.28, 0.28), polygonOffset: true, polygonOffsetFactor: o.po ?? -1, polygonOffsetUnits: o.pu ?? -4 });
  m.onBeforeCompile = sh => {
    fogHook(sh); sh.uniforms.uWet = WET; sh.uniforms.uLamp = LAMP; sh.uniforms.macroMap = { value: TEX.macro };
    sh.vertexShader = 'attribute vec4 aLamp; varying vec4 vLamp; varying vec2 vWxz;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLamp = aLamp; vWxz = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = `uniform float uWet, uLamp; uniform sampler2D macroMap; varying vec4 vLamp; varying vec2 vWxz; float puddle = 0.0;
      float lampE(float s, float u, float sp, float lo) {
        if (sp < 1.0 || uLamp < 0.001) return 0.0;
        float k0 = floor(s / sp + 0.5), E = 0.0;
        for (int i = -2; i <= 2; i++) { float dx = s - (k0 + float(i)) * sp; for (int j = 0; j < 2; j++) { float du = u - (j == 0 ? -lo : lo); float d2 = dx * dx + du * du + 81.0; E += 900.0 / (d2 * sqrt(d2)); } }
        return E * uLamp;
      }
      ` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float mac = texture2D(macroMap, vWxz * 0.021).r, mac2 = texture2D(macroMap, vWxz * 0.0047 + 0.3).r;
        diffuseColor.rgb *= mix(0.84, 1.12, mac * 0.5 + mac2 * 0.5);
        puddle = smoothstep(0.55, 0.68, mac * 0.45 + mac2 * 0.55) * uWet;
        diffuseColor.rgb *= 1.0 - puddle * 0.35 - uWet * 0.1;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor *= mix(1.0, 0.45, uWet); roughnessFactor = mix(roughnessFactor, 0.05, puddle);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.3 + puddle * 0.6));
        { float E = lampE(vLamp.x, vLamp.y, vLamp.z, vLamp.w); vec3 lc = vec3(1.0, 0.8, 0.55) * E;
          reflectedLight.directDiffuse += diffuseColor.rgb * lc * 1.5; reflectedLight.directSpecular += lc * pow(1.0 - roughnessFactor, 2.0) * 0.8; }`);
  };
  m.customProgramCacheKey = () => 'sol-road';
  return m;
}

// ---------- геометрия ----------
export function buildRoadMeshes(W) {
  const T = W.rtex = makeTextures(), group = W.group, roads = W.roads;
  const byType = {};
  for (const R of roads) {
    const n = R.n, pos = [], uv = [], lamp = [], idx = [], hw = R.hw, tex = T[R.type] || T.local, Lm = tex.userData.len;
    const sp = R.T.lamps || (R.city ? 28 : 0), lo = hw - 0.6;
    const endLow = (i) => !R.closed && ((R.ends[0] && i * R.step < 30) || (R.ends[1] && (R.n - i) * R.step < 30));
    let s = 0;
    for (let i = 0; i <= n; i++) {
      if (i) s += R.step;
      const x = R.x[i], z = R.z[i], rx = -R.tz[i], rz = R.tx[i], y = R.y[i] + (endLow(i) ? 0.03 : R.type === 'street' ? 0.05 : 0.045);
      for (const [u, tu] of [[-hw, 0], [hw, 1]]) { pos.push(x + rx * u, y, z + rz * u); uv.push(tu, s / Lm); lamp.push(s, u, sp, lo); }
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLamp', new THREE.Float32BufferAttribute(lamp, 4)); g.setIndex(idx); g.computeVertexNormals();
    (byType[R.type] = byType[R.type] || []).push(g);
  }
  W.roadMats = {};
  for (const [type, gs] of Object.entries(byType)) { const m = W.roadMats[type] = roadMat(T[type] || T.local); const me = new THREE.Mesh(mergeGeometries(gs), m); me.receiveShadow = true; group.add(me); }
  buildLinks(W); buildPatches(W); buildBridges(W); buildTunnels(W); buildRails(W); buildKerbs(W);
}
// съезды-дуги на Т-перекрёстках: в обе стороны от примыкания
function buildLinks(W) {
  const out = [], T = W.rtex;
  for (const R of W.roads) for (const end of [0, 1]) {
    const E = R.ends[end]; if (!E || R.type === 'street' || R.type === 'track') continue; const Q = E.Q; if (Q.type === 'street' && R.type !== 'main') continue;
    const i0 = end ? R.n : 0, ib = end ? Math.max(0, R.n - Math.round(40 / R.step)) : Math.min(R.n, Math.round(40 / R.step));
    const J = { x: Q.x[E.k], z: Q.z[E.k], y: Q.y[E.k] }, B = { x: R.x[ib], z: R.z[ib] }, bl = Math.hypot(B.x - J.x, B.z - J.z), bx = (B.x - J.x) / bl, bz = (B.z - J.z) / bl;
    for (const sd of [1, -1]) {
      const dx = Q.tx[E.k] * sd, dz = Q.tz[E.k] * sd, c = dx * bx + dz * bz; if (c > 0.85 || c < -0.7) continue;
      const th = Math.acos(clamp(c, -1, 1)), Rr = (Q.hw + R.hw) * 0.9 + 14 * Math.max(1, 1 + (th - Math.PI / 2) / (Math.PI / 6)), S = [J.x - dx * Rr, J.z - dz * Rr], En = [J.x + bx * Rr, J.z + bz * Rr];
      const pts = []; for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push([(1 - u) ** 2 * S[0] + 2 * u * (1 - u) * J.x + u * u * En[0], (1 - u) ** 2 * S[1] + 2 * u * (1 - u) * J.z + u * u * En[1]]); }
      const yS = sampleY(W, Q, S[0], S[1]) ?? J.y, yE = sampleY(W, R, En[0], En[1]) ?? J.y, hw = Math.min(R.hw, 4.6), pos = [], uv = [], lamp = [], idx = [];
      for (let k = 0; k <= 10; k++) { const [x, z] = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(10, k + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / tl, rz = (b[0] - a[0]) / tl, y = yS + (yE - yS) * k / 10 + 0.02;
        for (const u of [-hw, hw]) { const px = x + rx * u, pz = z + rz * u; pos.push(px, y, pz); uv.push(px / 8, pz / 8); lamp.push(0, 0, 0, 0); }
        if (k) { const q = (k - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLamp', new THREE.Float32BufferAttribute(lamp, 4)); g.setIndex(idx); g.computeVertexNormals(); out.push(g);
      W.linkPts = W.linkPts || []; W.linkPts.push({ pts, hw: hw + 1, y0: yS, y1: yE });
    }
  }
  if (out.length) { const m = roadMat(T.link, { po: -1, pu: -2 }); const me = new THREE.Mesh(mergeGeometries(out), m); me.receiveShadow = true; W.group.add(me); }
}
function sampleY(W, R, x, z) { let b = -1, bd = 1e18; for (let i = 0; i <= R.n; i += 1) { const d = (R.x[i] - x) ** 2 + (R.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return bd < 400 ? R.y[b] : null; }
// перекрёстки городских улиц и пересечения в одном уровне: квадрат асфальта поверх разметки
function buildPatches(W) {
  const gs = [];
  const patch = (x, z, y, ax, az, a, b) => { const g = new THREE.PlaneGeometry(a * 2, b * 2).rotateX(-Math.PI / 2); g.rotateY(Math.atan2(ax, az)); g.translate(x, y + 0.075, z); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 8, p.getZ(i) / 8); g.setAttribute('aLamp', new THREE.Float32BufferAttribute(new Float32Array(p.count * 4), 4)); gs.push(g); };
  for (const c of W.crossings) { const { A, ka, B, kb } = c; if (A.type === 'mw' || B.type === 'mw' || A.br[ka] || B.br[kb]) continue;
    const y = Math.max(A.y[ka], B.y[kb]); patch(c.x, c.z, y, A.tx[ka], A.tz[ka], B.hw * 0.72, A.hw * 0.72); }
  // примыкания городских улиц
  for (const R of W.roads) if (R.type === 'street') for (const end of [0, 1]) { const E = R.ends[end]; if (!E) continue; const Q = E.Q; if (Q.type === 'mw') continue; patch(Q.x[E.k], Q.z[E.k], Q.y[E.k], Q.tx[E.k], Q.tz[E.k], R.hw * 0.72, Q.hw * 0.72); }
  if (gs.length) { const m = roadMat(W.rtex.link, { po: -2, pu: -6 }); const me = new THREE.Mesh(mergeGeometries(gs), m); me.receiveShadow = true; W.group.add(me); }
}
// мосты: плита под полотном, парапеты, опоры до земли
function buildBridges(W) {
  const deck = [], para = [], pier = [], cap = [];
  W.bridges = [];
  for (const R of W.roads) {
    const n = R.n; let i = 0;
    while (i <= n) { if (!R.br[i]) { i++; continue; } let j = i; while (j + 1 <= n && R.br[j + 1]) j++;
      const a = Math.max(0, i - 2), b = Math.min(n, j + 2), hw = R.hw + 0.5, thick = R.type === 'mw' ? 1.8 : 1.3;
      W.bridges.push({ R, i: a, j: b });
      const pos = [], idx = [];
      for (let k = a; k <= b; k++) { const x = R.x[k], z = R.z[k], rx = -R.tz[k], rz = R.tx[k], y = R.y[k];
        for (const [u, dy] of [[-hw, 0], [-hw, -thick], [hw, -thick], [hw, 0]]) pos.push(x + rx * u, y + dy, z + rz * u);
        if (k > a) { const q = (k - a - 1) * 4; for (const [p0, p1] of [[0, 1], [1, 2], [2, 3]]) idx.push(q + p0, q + p1, q + 4 + p0, q + p1, q + 4 + p1, q + 4 + p0); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); deck.push(g);
      // парапеты: низкая бетонная стенка с перилами
      for (const sd of [-1, 1]) { const pp = [], pi = []; for (let k = a; k <= b; k++) { const x = R.x[k], z = R.z[k], rx = -R.tz[k], rz = R.tx[k], y = R.y[k], u0 = sd * (hw - 0.05), u1 = sd * (hw - 0.45);
          for (const [u, dy] of [[u0, -0.2], [u0, 0.95], [u1, 0.95], [u1, 0.05]]) pp.push(x + rx * u, y + dy, z + rz * u);
          if (k > a) { const q = (k - a - 1) * 4; for (const [p0, p1] of [[0, 1], [1, 2], [2, 3]]) { if (sd > 0) pi.push(q + p0, q + 4 + p0, q + p1, q + p1, q + 4 + p0, q + 4 + p1); else pi.push(q + p0, q + p1, q + 4 + p0, q + p1, q + 4 + p1, q + 4 + p0); } } }
        const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setIndex(pi); pg.computeVertexNormals(); para.push(pg); }
      // опоры: через ~32 м, где до земли больше 2 м
      const span = R.type === 'mw' ? 36 : 28, m = Math.max(1, Math.round(span / R.step));
      for (let k = a + Math.round(m / 2); k <= b - 2; k += m) { const x = R.x[k], z = R.z[k], y = R.y[k] - thick, gy = R.g[k], H = y - gy; if (H < 2) continue;
        const cols = R.type === 'mw' ? [-R.hw * 0.55, R.hw * 0.55] : R.hw > 6 ? [-R.hw * 0.45, R.hw * 0.45] : [0], rx = -R.tz[k], rz = R.tx[k], r0 = Math.min(1.6, 0.8 + H * 0.025);
        for (const u of cols) { const c = new THREE.CylinderGeometry(r0 * 0.85, r0, H + 3, 12); c.translate(x + rx * u, gy - 3 + (H + 3) / 2, z + rz * u); pier.push(c); }
        const cg = new THREE.BoxGeometry(hw * 1.7, 1.1, 2.2); cg.rotateY(Math.atan2(R.tx[k], R.tz[k])); cg.translate(x, y - 0.55, z); cap.push(cg); }
      i = j + 1; }
  }
  const conc = W.mats.concrete;
  for (const [list, mat] of [[deck, conc], [para, W.mats.parapet], [pier, conc], [cap, conc]]) if (list.length) { const me = new THREE.Mesh(mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g)), mat); me.castShadow = true; me.receiveShadow = true; W.group.add(me); }
}
// тоннели: свод, стены, светильники, порталы
function buildTunnels(W) {
  const tube = [], lights = [], portals = [], shells = [];
  W.tunnels = [];
  for (const R of W.roads) {
    // у порталов — бетонный «козырёк» (kh образцов наружу) и крыша над первым рядом клеток рельефа (kb внутрь)
    const n = R.n, kh = Math.ceil((CELL * 1.42 + 0.3) / R.step), kb = Math.ceil((CELL * 1.5 + 0.6) / R.step); let i = 0;
    while (i <= n) { if (!R.tun[i]) { i++; continue; } let j = i; while (j + 1 <= n && R.tun[j + 1]) j++;
      const a = Math.max(0, i - kh), b = Math.min(n, j + kh);
      W.tunnels.push({ R, i, j, a, b });
      const hw = R.hw + 1.2, wallH = 5.2, archR = hw, pos = [], idx = [], NS = 14, PW = hw + 9.5, PT = wallH + archR * 0.42 + 2;
      // сечение: пол у стен, стены и пологий свод (вершины в углах продублированы — углы без сглаживания)
      const sec = [[-R.hw, -0.02], [-hw, -0.02], [-hw, -0.02], [-hw, wallH]];
      for (let q = 1; q < NS; q++) { const t = Math.PI - q / NS * Math.PI; sec.push([Math.cos(t) * archR, wallH + Math.sin(t) * archR * 0.42]); }
      sec.push([hw, wallH], [hw, -0.02], [hw, -0.02], [R.hw, -0.02]);
      const M = sec.length;
      for (let k = a; k <= b; k++) { const x = R.x[k], z = R.z[k], rx = -R.tz[k], rz = R.tx[k], y = R.y[k]; for (const [u, h] of sec) pos.push(x + rx * u, y + h, z + rz * u);
        if (k > a) { const q = (k - a - 1) * M; for (let s = 0; s < M - 1; s++) idx.push(q + s, q + M + s, q + s + 1, q + s + 1, q + M + s, q + M + s + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); tube.push(g.toNonIndexed());
      // светильники: полосы на своде через 9 м, по два ряда
      for (let k = a; k <= b; k += 3) { const x = R.x[k], z = R.z[k], rx = -R.tz[k], rz = R.tx[k], y = R.y[k] + wallH + archR * 0.36;
        for (const u of [-hw * 0.42, hw * 0.42]) { const l = new THREE.BoxGeometry(0.35, 0.12, 2.6); l.rotateY(Math.atan2(R.tx[k], R.tz[k])); l.translate(x + rx * u, y - Math.abs(u) * 0.12, z + rz * u); lights.push(l); } }
      // козырёк снаружи: боковины и крыша вдоль оси (повторяют изгиб дороги)
      for (const [k0, k1] of [[a, Math.min(n, i + kb)], [Math.max(0, j - kb), b]]) { const sp = [], S = [[-PW, -6], [-PW, PT], [PW, PT], [PW, -6]], si = [];
        for (let k = k0; k <= k1; k++) { const x = R.x[k], z = R.z[k], rx = -R.tz[k], rz = R.tx[k], y = R.y[k]; for (const [u, h] of S) sp.push(x + rx * u, y + h, z + rz * u);
          if (k > k0) { const q = (k - k0 - 1) * 4; for (let s = 0; s < 3; s++) si.push(q + s, q + s + 1, q + 4 + s, q + s + 1, q + 4 + s + 1, q + 4 + s); } }
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); const ng = sg.toNonIndexed(); ng.computeVertexNormals(); shells.push(ng); }
      // лицевая стенка козырька с проёмом по своду, рамка вокруг свода, карниз
      const arch = (off, bot) => { const p = new THREE.Path(); p.moveTo(-hw - off, bot); p.lineTo(-hw - off, wallH);
        for (let q = 1; q < NS; q++) { const t = Math.PI - q / NS * Math.PI; p.lineTo(Math.cos(t) * (archR + off), wallH + Math.sin(t) * (archR * 0.42 + off)); }
        p.lineTo(hw + off, wallH); p.lineTo(hw + off, bot); return p; };
      for (const [k, dir] of [[a, -1], [b, 1]]) {
        const x = R.x[k], z = R.z[k], y = R.y[k], V = (u, v) => new THREE.Vector2(u, v);
        const put = (geo, z0, y0 = 0) => { geo.translate(0, y0, z0); geo.rotateY(Math.atan2(R.tx[k], R.tz[k])); geo.translate(x, y, z); portals.push(geo.index ? geo.toNonIndexed() : geo); };
        const sh = new THREE.Shape([V(-PW, -6), V(PW, -6), V(PW, PT), V(-PW, PT)]); sh.holes.push(arch(0.02, -0.5));
        put(new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false, curveSegments: 1 }), dir < 0 ? -0.4 : 0);
        const fr = new THREE.Shape(arch(0.9, -0.55).getPoints()); fr.holes.push(arch(0.02, -0.5));
        put(new THREE.ExtrudeGeometry(fr, { depth: 0.45, bevelEnabled: false, curveSegments: 1 }), dir < 0 ? -0.85 : 0.4);
        put(new THREE.BoxGeometry(PW * 2 + 0.8, 0.5, 1.3), dir * 0.25, PT + 0.25);
      }
      i = j + 1; }
  }
  if (shells.length) { const me = new THREE.Mesh(mergeGeometries(shells), W.mats.hood); me.castShadow = true; me.receiveShadow = true; W.group.add(me); }
  if (tube.length) { const me = new THREE.Mesh(mergeGeometries(tube), W.mats.tunnel); me.receiveShadow = true; W.group.add(me); }
  if (lights.length) { const me = new THREE.Mesh(mergeGeometries(lights.map(g => g.toNonIndexed())), W.mats.tunLight); W.group.add(me); }
  if (portals.length) { const me = new THREE.Mesh(mergeGeometries(portals.map(g => { g.deleteAttribute('uv'); return g; })), W.mats.concrete); me.castShadow = true; me.receiveShadow = true; W.group.add(me); }
}
// отбойники: автострада (края и разделитель), горные дороги (со стороны обрыва), мосты не нужны — там парапет
// мелкие детали (отбойники, столбики) — кусками по клеткам 512 м: дальше ~1 км не рисуются, в отражении моря — тоже
const CELLS = (W) => (W._cells = W._cells || new Map());
function cellAdd(W, x, z, kind, g) { const C = CELLS(W), key = Math.floor((x + 8192) / 512) * 100 + Math.floor((z + 8192) / 512) + ':' + kind; let L = C.get(key); if (!L) C.set(key, L = { list: [], x: 0, z: 0, kind }); L.list.push(g); L.x += x; L.z += z; }
function cellFlush(W, mats, far = 1100) {
  for (const L of CELLS(W).values()) { const n = L.list.length, me = new THREE.Mesh(mergeGeometries(L.list.map(g => g.index ? g.toNonIndexed() : g)), mats[L.kind]);
    me.castShadow = L.kind === 'beam'; me.receiveShadow = true; W.group.add(me); W.big.push({ o: me, x: L.x / n, z: L.z / n, far }); W.reflHide.push(me); }
  W._cells = null;
}
function buildRails(W) {
  W.rails = []; W.big = W.big || []; W.reflHide = W.reflHide || [];
  const rail = (R, i0, i1, u, face) => {   // face: +1 — лицом в сторону +u
    for (let a = i0; a < i1; a += 60) { const b = Math.min(i1, a + 60), pos = [], idx = [];
      for (let k = a; k <= b; k++) { const x = R.x[k], z = R.z[k], rx = -R.tz[k], rz = R.tx[k], y = R.y[k];
        for (const [du, h] of [[0, 0.45], [face * 0.12, 0.6], [face * 0.12, 0.72], [0, 0.85]]) pos.push(x + rx * (u + du), y + h, z + rz * (u + du));
        if (k > a) { const q = (k - a - 1) * 4; for (let s = 0; s < 3; s++) idx.push(q + s, q + 4 + s, q + s + 1, q + s + 1, q + 4 + s, q + 4 + s + 1); }
        if ((k - i0) % 2 === 0 && (k < b || b === i1)) { const p = new THREE.BoxGeometry(0.12, 0.85, 0.12); p.translate(x + rx * (u - face * 0.12), y + 0.42, z + rz * (u - face * 0.12)); cellAdd(W, x, z, 'post', p); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = (a + b) >> 1; cellAdd(W, R.x[m], R.z[m], 'beam', g); }
  };
  for (const R of W.roads) {
    const n = R.n, ok = k => !R.br[k] && !R.tun[k] && !(R.gap && R.gap[k]);
    const span = (test, fn) => { let i = 0; while (i <= n) { if (!test(i)) { i++; continue; } let j = i; while (j + 1 <= n && test(j + 1)) j++; if (j - i >= 4) fn(i, j); i = j + 1; } };
    if (R.type === 'mw') {
      for (const sd of [-1, 1]) span(ok, (i, j) => { rail(R, i, j, sd * (R.hw - 0.7), -sd); W.rails.push({ R, i, j, u: sd * (R.hw - 0.7) }); });
      span(() => true, (i, j) => { rail(R, i, j, 0.25, 1); rail(R, i, j, -0.25, -1); });   // разделитель — сплошной, и на мостах, и в тоннелях
      W.mwMedian = W.mwMedian || []; W.mwMedian.push(R);
    } else if (R.type === 'mtn' || R.id === 'coast') {
      // со стороны, где склон уходит вниз
      for (const sd of [-1, 1]) span(k => ok(k) && (() => { const x = R.x[k] - R.tz[k] * sd * (R.hw + 7), z = R.z[k] + R.tx[k] * sd * (R.hw + 7); return nat(x, z) < R.y[k] - 3.5; })(), (i, j) => { rail(R, i, j, sd * (R.hw + 0.4), -sd); W.rails.push({ R, i, j, u: sd * (R.hw + 0.4) }); });
    }
  }
  cellFlush(W, { beam: W.mats.rail, post: W.mats.post });
}
// поребрики автодрома: в поворотах с обеих сторон
function buildKerbs(W) {
  const R = W.roadById.ring; if (!R) return;
  const gs = [];
  for (const sd of [-1, 1]) { let i = 0; const n = R.n;
    while (i <= n) { if (Math.abs(R.k[i]) < 0.12) { i++; continue; } let j = i; while (j + 1 <= n && Math.abs(R.k[j + 1]) >= 0.12) j++;
      const pos = [], uv = [], idx = []; let s = 0;
      for (let k = Math.max(0, i - 6); k <= Math.min(n, j + 6); k++) { const x = R.x[k], z = R.z[k], rx = -R.tz[k], rz = R.tx[k], y = R.y[k] + 0.06;
        for (const [u, tu, dy] of [[sd * (R.hw - 0.1), 0, 0], [sd * (R.hw + 1.1), 1, 0.06]]) { pos.push(x + rx * u, y + dy, z + rz * u); uv.push(tu, s / 4); }
        if (pos.length > 6) { const q = pos.length / 3 - 4; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } s += R.step; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); gs.push(g.toNonIndexed());
      i = j + 1; } }
  if (gs.length) { const me = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshStandardMaterial({ map: W.rtex.kerb, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 })); me.receiveShadow = true; W.group.add(me); }
}
