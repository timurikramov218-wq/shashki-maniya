// Конструктор карты — рельеф: сырые высоты H (их рисует игрок кистью), высоты D с дорогами (полотно срезает холмы
// и насыпает откосы, под мостами земля не трогается), раскраска земли (песок, камень, сухая трава), сетка и круг кисти,
// вода на высоте 0: цвет и прозрачность по глубине, пена у берега, рябь.
import { NT } from '../tc/mat.js';
import * as THREE from 'three';
import { fogHook } from '../sky.js';
import { TEX, PHOTO } from '../textures.js';
import { BIOMES } from '../biomes.js';
import { MEADOW, DRY, meadowUni } from '../grass.js';
import { fbm, ridged } from '../w/map.js';
import { GX, GZ, EX, EZ, RES, NV, N2, HM1, clamp, lerp, sst } from './common.js';

const DK = 14;   // глубина воды в текстуре: 0…14 м
export const TEMPLATES = { plain: 'Равнина', island: 'Остров', coast: 'Побережье', valley: 'Долина в горах' };

const VT = new THREE.Vector3(), TC = 23, tEdge = a => Math.round(a * (NV - 1) / TC), tOf = i => { let a = Math.min(TC - 1, Math.floor(i * TC / (NV - 1))); while (tEdge(a) > i) a--; while (tEdge(a + 1) <= i) a++; return a; };
// карта волн: сумма синусов случайных направлений, чем короче волна, тем она ниже, — рисунок без видимого повтора и прямых полос
function waveMap() {
  const N = 256, H = new Float32Array(N * N), sx = new Float32Array(N), cx = new Float32Array(N), sy = new Float32Array(N), cy = new Float32Array(N); let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647, X = new Float32Array(N * N), Y = new Float32Array(N * N);
  for (let w = 0; w < 110; w++) { const f = 2 + 34 * R() ** 1.7, a = (R() - 0.5) * 2.7, u = Math.round(Math.cos(a) * f), v = Math.round(Math.sin(a) * f), k = Math.hypot(u, v); if (!k) continue; const A = 1 / k ** 1.45, p = R() * 6.283, T = 6.28319 / N;
    for (let i = 0; i < N; i++) { sx[i] = Math.sin(u * i * T + p); cx[i] = Math.cos(u * i * T + p); sy[i] = Math.sin(v * i * T); cy[i] = Math.cos(v * i * T); }
    for (let y = 0, q = 0; y < N; y++) for (let x = 0; x < N; x++, q++) { const s = sx[x] * cy[y] + cx[x] * sy[y], c = cx[x] * cy[y] - sx[x] * sy[y]; H[q] += A * s; X[q] += A * u * c; Y[q] += A * v * c; } }
  let h2 = 0, g2 = 0; for (let q = 0; q < N * N; q++) { h2 += H[q] * H[q]; g2 += X[q] * X[q] + Y[q] * Y[q]; } const kh = 0.2 / Math.sqrt(h2 / N / N), kg = 0.34 / Math.sqrt(g2 / N / N / 2), D = new Uint8Array(N * N * 4), b = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let q = 0; q < N * N; q++) { const h = H[q] * kh, sh = 1 + h * 0.9; D[q * 4] = b(0.5 + X[q] * kg * sh * 0.5); D[q * 4 + 1] = b(0.5 + Y[q] * kg * sh * 0.5); D[q * 4 + 2] = 255; D[q * 4 + 3] = b(0.5 + h); }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export class EdTerrain {
  constructor(road) {
    this.H = new Float32Array(N2); this.D = new Float32Array(N2); this.P = new Uint8Array(N2 * 4);   // P: камень, горная трава, сухая земля, песок
    this.Bd = new Float32Array(N2); this.By = new Float32Array(N2); this.Bb = new Uint8Array(N2); this.Bl = new Float32Array(N2); this.Bc = new Float32Array(N2); this.Bt = new Float32Array(N2); this.hv = new Uint8Array(N2); this.holes = new Set();
    this.snow = null;   // снег Амирсоя: v(i, j) — узел сетки, at(x, z) — точка
    this.corr = [];   // полосы дорог { x0, z0, y0, x1, z1, y1, w, br } и круги перекрёстков { c: 1, x, z, y, r }
    const g = this.geo = new THREE.BufferGeometry(), pos = new Float32Array(N2 * 3), uv = new Float32Array(N2 * 2);
    for (let j = 0, k = 0; j < NV; j++) for (let i = 0; i < NV; i++, k++) { const x = GX + i * RES, z = GZ + j * RES; pos[k * 3] = x; pos[k * 3 + 2] = z; uv[k * 2] = x / 9; uv[k * 2 + 1] = z / 9; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(N2 * 3), 3, true).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aExt', new THREE.BufferAttribute(new Uint8Array(N2 * 3), 3, true).setUsage(THREE.DynamicDrawUsage));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(GX, -100, GZ), new THREE.Vector3(EX, 700, EZ)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    this.U = { uAL: { value: null }, uALr: { value: new THREE.Vector4(0, 0, 1, 1) }, uAk: { value: 0 }, uAn: NT, uFor: { value: 0 }, uGrid: { value: 1 }, uGridC: { value: new THREE.Color(1, 1, 1) }, uBrush: { value: new THREE.Vector4(0, 0, 40, 0) }, uBrushC: { value: new THREE.Color(1, 1, 1) } };
    this.mat = this.groundMat(road);
    this.group = new THREE.Group();
    // земля — 23×23 куска с общими вершинами и общим списком треугольников: за спиной не рисуется. Вдали куски рисуются по 3×3 одним вызовом (su), открытое море — всё одним (seaM)
    this.ix = new THREE.BufferAttribute(new Uint32Array((NV - 1) * (NV - 1) * 6), 1); this.tl = []; for (let b = 0; b < TC; b++) for (let a = 0; a < TC; a++) this.tl.push({ i0: tEdge(a), i1: tEdge(a + 1), j0: tEdge(b), j1: tEdge(b + 1), sea: false, cut: false });
    const part = () => { const t = new THREE.BufferGeometry(); for (const k in g.attributes) t.setAttribute(k, g.attributes[k]); t.setIndex(this.ix); t.boundingBox = new THREE.Box3(); t.boundingSphere = new THREE.Sphere(); const m = new THREE.Mesh(t, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 2; this.group.add(m); return m; };
    this.su = []; let s0 = 0; for (let b = 0; b < TC; b += 3) for (let a = 0; a < TC; a += 3) { const u = { m: part(), t: [], s0 }; for (let y = b; y < Math.min(TC, b + 3); y++) for (let x = a; x < Math.min(TC, a + 3); x++) { const t = this.tl[y * TC + x]; t.s0 = s0; t.n = t.max = (t.i1 - t.i0) * (t.j1 - t.j0) * 6; s0 += t.max; t.u = u; t.m = part(); t.g = t.m.geometry; t.g.setDrawRange(t.s0, t.n); this.full(t); u.t.push(t); } const o = u.t[0], e = u.t[u.t.length - 1]; u.i0 = o.i0; u.j0 = o.j0; u.i1 = e.i1; u.j1 = e.j1; this.su.push(u); }
    { const t = new THREE.BufferGeometry(); for (const k in g.attributes) t.setAttribute(k, g.attributes[k]); t.setIndex([0, 0, 0]); const m = this.seaM = new THREE.Mesh(t, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = m.frustumCulled = m.visible = false; m.renderOrder = 2; this.group.add(m); this.seaDirty = true; }
    // глубина воды — текстура для шейдера воды
    this.dep = new Uint8Array(N2); this.depT = new THREE.DataTexture(this.dep, NV, NV, THREE.RedFormat, THREE.UnsignedByteType);
    this.depT.magFilter = this.depT.minFilter = THREE.LinearFilter; this.depT.needsUpdate = true;
    this.water = this.makeWater(); this.group.add(this.water);
    // дно моря вокруг карты и обрыв по краю карты («стол» макета)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d3b44, roughness: 1 }));
    floor.position.y = -34; this.group.add(floor);
    this.skirtGeo = new THREE.BufferGeometry();
    const sm = new THREE.MeshStandardMaterial({ map: PHOTO.cliff_d || null, normalMap: PHOTO.cliff_n || null, color: 0x9a8f80, roughness: 0.95, side: THREE.DoubleSide });
    this.skirt = new THREE.Mesh(this.skirtGeo, sm); this.skirt.frustumCulled = false; this.group.add(this.skirt);
    this.H.fill(-10);   // высоты придут с картой
  }
  // земля: фото-слои Сольмары (трава, сухая земля, горная трава, скалы на склонах, песок у воды) + сетка + круг кисти
  groundMat(road) {
    const base = road.groundMat('sol'), m = base.clone(), bob = base.onBeforeCompile, U = this.U;
    m.onBeforeCompile = (sh, r) => {
      bob.call(m, sh, r); Object.assign(sh.uniforms, U, meadowUni());
      // слой травы — луг, снятый сверху; оттенок травы, который ниже даёт общий шейдер, здесь снимается заранее
      const TT = BIOMES.sol.tintL.map(v => (1 / (v + (1 - v) * 0.12)).toFixed(4)).join(', '), rep = (a, b) => { if (!sh.fragmentShader.includes(a)) console.warn('земля: нет строки', a); sh.fragmentShader = sh.fragmentShader.replace(a, b); };
      rep('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (uAk * uAn * sK > 0.01) reflectedLight.indirectDiffuse += textureLod(uAL, (vWP.xz - uALr.xy) * uALr.zw, 0.0).rgb * diffuseColor.rgb * uAn * 1.5;');
      rep('void main() {', MEADOW + DRY + 'void main() {'); rep('float wL = vExt.y * (1.0 - wC) * (1.0 - wR), wS', 'const float wL = 0.0; float wS'); rep('if (wB < 0.996) gc = anti(map, uS.x);', `if (wB < 0.996) gc = gMead(vWP.xz, pX.xz, pY.xz) * vec3(${TT});`); rep('if (wB < 0.996) av = textureLod(map, G * uS.x, 9.0).rgb;', `if (wB < 0.996) av = vec3(0.076, 0.108, 0.023) * gTone(vWP.xz) * vec3(${TT});`); rep('if (wB < 0.996) mapN = tx(normalMap, uS.x);', 'mapN = textureGrad(gMn, vWP.xz / 2.2, pX.xz / 2.2, pY.xz / 2.2).rgb;');
      // «сухая трава» — тот же луг, выгоревший до соломы, с проплешинами земли; край рваный, а не ровный переход
      rep('if (wB > 0.004) mapN = mix(mapN, tx(nB, uS.y), wB);', ''); rep('float eR = 1.0 - wR', `if (wB > 0.004) wB = smoothstep(0.12, 0.82, wB + (texture2D(macro, vWP.xz * 0.043 + 0.7).r - 0.5) * 0.9 * (1.0 - abs(wB * 2.0 - 1.0)));\n          float eR = 1.0 - wR`);
      rep('if (wB > 0.004) gc = mix(gc, anti(tB, uS.y), wB);', `if (wB > 0.004) { vec3 dm = gMead(vWP.xz * 1.07 + 3.7, pX.xz, pY.xz), ds = gDry(dm, vWP.xz); float dp = smoothstep(0.56, 0.74, textureLod(macro, vWP.xz * 0.061 + 0.13, 0.0).r); if (dp > 0.01) ds = mix(ds, vec3(dot(anti(tB, uS.y), vec3(0.4, 0.45, 0.15))) * vec3(1.02, 0.8, 0.55), dp * 0.5); gc = mix(gc, ds * vec3(${TT}), wB); }`);
      rep('if (wB > 0.004) av = mix(av, textureLod(tB, G * uS.y, 9.0).rgb, wB);', `if (wB > 0.004) av = mix(av, gDry(vec3(0.076, 0.108, 0.023) * gTone(vWP.xz), vWP.xz) * vec3(${TT}), wB);`);
      // песок: вблизи видны зерно, рябь и ракушки, у воды он тёмный и мокрый, на линии прибоя — полоска водорослей
      rep('if (wS > 0.004) gc = mix(gc, anti(tS, 0.038), wS);', `if (wS > 0.004) { vec2 sp = vWP.xz; float sd = length(vWP - cameraPosition), nr = 1.0 - smoothstep(18.0, 70.0, sd), s1 = textureLod(macro, sp * 0.013 + 0.31, 0.0).r, s2 = textureLod(macro, sp * 0.071 + 0.7, 0.0).r;
            vec3 sc = anti(tS, 0.038); float gr = 0.5, pb = 0.5; if (nr > 0.01) { sc *= mix(1.0, dot(tx(tS, 0.31), vec3(0.33)) / 0.42, 0.55 * nr); gr = textureGrad(macro, sp * 1.9, pX.xz * 1.9, pY.xz * 1.9).r; pb = textureGrad(macro, sp * 0.83 + 0.4, pX.xz * 0.83, pY.xz * 0.83).r; } wNr = nr; sc *= vec3(1.05, 0.985, 0.87) * mix(0.8, 1.14, s1) * mix(0.9, 1.08, s2);
            sc *= 1.0 + (gr - 0.5) * 0.5 * nr; sc = mix(sc, sc * vec3(0.5, 0.47, 0.43), smoothstep(0.7, 0.8, pb) * 0.7 * nr);
            float hy = vWP.y + (s2 - 0.5) * 0.35 + (s1 - 0.5) * 0.3; wWet = (1.0 - smoothstep(0.22, 0.6, hy)) * wS; float wr = exp(-pow((hy - 0.62) * 13.0, 2.0)) * smoothstep(0.45, 0.62, pb * 0.5 + gr * 0.5); sc = mix(sc, vec3(0.055, 0.045, 0.028), wr * 0.6); sc *= mix(vec3(1.0), vec3(0.44, 0.4, 0.37), wWet); gc = mix(gc, sc, wS); }`);
      rep('if (wS > 0.004) mapN = mix(mapN, tx(nS, 0.038) * 2.0 - 1.0, wS);', 'if (wS > 0.004) { vec3 sn = tx(nS, 0.038) * 2.0 - 1.0; sn.xy *= 1.25; if (wNr > 0.01) sn.xy += (tx(nS, 0.23).xy * 2.0 - 1.0) * 0.7 * wNr; sn.xy *= 1.0 - 0.75 * wWet; mapN = mix(mapN, sn, wS); } if (sK > 0.01) { vec3 sn = tx(nS, 0.021) * 2.0 - 1.0; sn.xy *= 0.55; mapN = mix(mapN, sn, sK); }');
      rep('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.3, wWet);
        if (uFor > 0.5 && vWP.x < -850.0 && vWP.z > -112.0) { float n = textureLod(macro, vWP.xz * 0.045, 0.0).r, n2 = textureLod(macro, vWP.xz * 0.31 + 0.4, 0.0).r, k = smoothstep(-850.0, -885.0, vWP.x) * smoothstep(-112.0, -90.0, vWP.z) * smoothstep(1.2, 3.0, vWP.y) * (1.0 - wS) * (1.0 - 0.75 * wR) * (1.0 - 0.8 * wC); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.02, 0.036, 0.011), vec3(0.05, 0.05, 0.02), n) * (0.45 + 1.2 * n2), k * 0.86); }
        { float sA = vExt.y; if (sA > 0.02) { vec2 p = vWP.xz; float ny = normalize(vON).y, sd = length(vWP - cameraPosition), n1 = textureLod(macro, p * 0.017 + 0.2, 0.0).r, n2 = textureLod(macro, p * 0.11 + 0.6, 0.0).r, gr = smoothstep(0.62, 0.94, sA), n = (n1 * 0.6 + n2 * 0.4 - 0.5) * 2.0;
          float k = smoothstep(0.05, 0.3, sA + n * 0.1) * smoothstep(0.5, 0.68, ny + n * 0.22) * (1.0 - smoothstep(0.25, 0.8, vColor.r + n * 0.5) * (1.0 - gr)); sK = k;
          vec3 c = vec3(0.4, 0.43, 0.475) * mix(0.86, 1.02, n1) * mix(0.92, 1.03, n2) * mix(vec3(0.87, 0.89, 0.925), vec3(1.12, 1.11, 1.09), gr); float nr = 1.0 - smoothstep(10.0, 60.0, sd);
          if (nr > 0.01) { float g = textureGrad(macro, p * 1.7, pX.xz * 1.7, pY.xz * 1.7).r; c *= 1.0 + (g - 0.5) * 0.12 * nr; float cd = gr * (1.0 - smoothstep(8.0, 60.0, sd)); if (cd > 0.01) { float t = p.x * 4.4, w = fwidth(t); c *= 1.0 - cd * (1.0 - smoothstep(0.3, 1.0, w)) * 0.2 * (0.5 + 0.5 * sin(t * 6.2832)); } }
          // скала: серая, слоями; вблизи — рисунок фотографии, вдали — крупные пятна вместо повторов плитки
          float fr = smoothstep(30.0, 260.0, sd), h1 = 0.5, h2 = 0.5; if (ny < 0.86) { vec3 q = vWP * vec3(1.0, 1.7, 1.0); h1 = sN(q * 0.013) * 0.6 + sN(q * 0.041 + 7.0) * 0.4; h2 = sN(q * vec3(0.11, 0.17, 0.11) + 3.0) * 0.6 + sN(q * 0.33) * 0.4 * (1.0 - smoothstep(200.0, 700.0, sd)) + 0.2 * smoothstep(200.0, 700.0, sd); } float lr = clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 7.0, 0.45, 1.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.142, 0.131, 0.122) * mix(lr, 1.0, fr) * mix(0.45, 1.5, h1) * mix(0.6, 1.4, h2) * mix(vec3(1.0), vec3(1.12, 0.98, 0.84), n1), smoothstep(0.02, 0.04, sA)); k = max(k, smoothstep(0.42, 0.6, ny + (h2 - 0.5) * 0.9 + (h1 - 0.5) * 0.35) * 0.92 * smoothstep(0.05, 0.3, sA)); sK = k;
          diffuseColor.rgb = mix(diffuseColor.rgb, c, k); roughnessFactor = mix(roughnessFactor, 0.62, k); } }
`);
      sh.fragmentShader = 'uniform float uFor; float wWet = 0.0, wNr = 0.0, sK = 0.0; uniform sampler2D uAL; uniform vec4 uALr; uniform float uAk, uAn; float sH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); } float sN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(sH(i), sH(i + vec3(1, 0, 0)), f.x), mix(sH(i + vec3(0, 1, 0)), sH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(sH(i + vec3(0, 0, 1)), sH(i + vec3(1, 0, 1)), f.x), mix(sH(i + vec3(0, 1, 1)), sH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n' + sh.fragmentShader;
      sh.fragmentShader = 'uniform float uGrid; uniform vec3 uGridC; uniform vec4 uBrush; uniform vec3 uBrushC;\n' + sh.fragmentShader.replace('#include <fog_fragment>', `{
        vec2 q = vWP.xz / 8.0, fq = max(fwidth(q), vec2(1e-4)), a = abs(fract(q - 0.5) - 0.5) / fq; float l1 = 1.0 - min(min(a.x, a.y), 1.0);
        vec2 q2 = vWP.xz / 64.0, f2 = max(fwidth(q2), vec2(1e-5)), b = abs(fract(q2 - 0.5) - 0.5) / (f2 * 1.6); float l2 = 1.0 - min(min(b.x, b.y), 1.0);
        float fine = 1.0 - smoothstep(0.12, 0.45, max(fq.x, fq.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uGridC, uGrid * (l1 * 0.14 * fine + l2 * 0.3));
        if (uBrush.w > 0.0) { float d = distance(vWP.xz, uBrush.xy), fw = max(fwidth(d) * 1.5, 0.25);
          float ring = 1.0 - smoothstep(0.0, fw, abs(d - uBrush.z)); float fill = (1.0 - smoothstep(uBrush.z - fw, uBrush.z, d)) * 0.12;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uBrushC, clamp(ring * 0.85 + fill, 0.0, 1.0) * uBrush.w); }
      }
      #include <fog_fragment>`);
    };
    m.customProgramCacheKey = () => 'med-ground';
    return m;
  }
  // вода: мелко — бирюзовая и прозрачная, глубже — синяя; пена у берега, рябь двумя слоями
  makeWater() {
    const nrm = waveMap();
    const m = new THREE.MeshStandardMaterial({ color: 0x0e4b63, roughness: 0.07, metalness: 0, transparent: true, normalMap: nrm, envMapIntensity: 1.1, depthWrite: false });
    const U = this.WU = { uDep: { value: this.depT }, uHar: { value: new THREE.Vector3(0, 0, 0) }, uT: { value: 0 }, uShal: { value: new THREE.Color(0x3c8580) }, uDeep: { value: new THREE.Color(0x0a2c3d) } };
    m.onBeforeCompile = sh => {
      fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      // волны четырёх размеров бегут в разные стороны; xy — наклон, a — высота
      sh.fragmentShader = `uniform sampler2D uDep; uniform float uT; uniform vec3 uShal, uDeep; varying vec3 vW; float wDepth, wFoam, wDist, wCalm = 0.0; uniform vec3 uHar; vec4 wA, wB, wC2, wD;\n` + sh.fragmentShader
        .replace('#include <color_fragment>', `vec2 duv = (vW.xz - vec2(${GX.toFixed(1)}, ${GZ.toFixed(1)})) / ${RES.toFixed(1)}; const float dN = ${(NV - 1).toFixed(1)};
          wDepth = (duv.x < 0.0 || duv.y < 0.0 || duv.x > dN || duv.y > dN) ? ${(DK * 2).toFixed(1)} : texture2D(uDep, (duv + 0.5) / (dN + 1.0)).r * ${DK.toFixed(1)};
          if (wDepth < 0.003) discard;   // под сушей воды нет (видно в выемках туннелей)
          wDist = length(vW - cameraPosition); vec2 p = vW.xz; mat2 r1 = mat2(0.86, 0.51, -0.51, 0.86), r2 = mat2(0.62, -0.785, 0.785, 0.62);
          vec2 gx = dFdx(p), gy = dFdy(p); wA = wB = vec4(0.5, 0.5, 1.0, 0.5); if (wDist < 140.0) wA = textureGrad(normalMap, p / 5.3 + uT * vec2(0.05, 0.031), gx / 5.3, gy / 5.3); if (wDist < 900.0) wB = textureGrad(normalMap, r1 * p / 14.7 + uT * vec2(0.033, 0.012), r1 * gx / 14.7, r1 * gy / 14.7); wC2 = texture2D(normalMap, r2 * p / 47.0 + uT * vec2(0.012, 0.019)); wD = texture2D(normalMap, r1 * p / 171.0 - uT * vec2(0.006, 0.004));
          float hh = wA.a * 0.25 + wB.a * 0.4 + wC2.a * 0.35;
          // прибой: гребни идут к берегу, у кромки рассыпаются пеной
          float wob = (wC2.a - 0.5) * 2.4 + (wD.a - 0.5) * 3.0, ph = wDepth * 1.15 + uT * 0.085 + wob * 0.4, cr = fract(ph), near = 1.0 - smoothstep(0.7, 2.6, wDepth), br = wA.a * 0.55 + wB.a * 0.45;
          float line = smoothstep(0.55, 0.97, cr) * (1.0 - smoothstep(0.97, 1.0, cr)); wFoam = line * near * smoothstep(0.42, 0.66, br + 0.22 * line);
          float edge = 0.16 + 0.1 * sin(uT * 0.55 + wob * 3.0); wFoam = max(wFoam, (1.0 - smoothstep(edge * 0.4, edge * 1.9, wDepth + (br - 0.5) * 0.4)) * smoothstep(0.3, 0.6, br + 0.12)); float calm = uHar.z > 0.0 ? 1.0 - smoothstep(uHar.z * 0.55, uHar.z, distance(p, uHar.xy)) : 0.0; wFoam *= 1.0 - calm; wCalm = calm; wFoam = max(wFoam, (1.0 - calm) * smoothstep(0.78, 0.92, hh) * 0.35 * (1.0 - smoothstep(60.0, 260.0, wDist)) * smoothstep(2.0, 6.0, wDepth));
          float ab = 1.0 - exp(-wDepth * 0.34); diffuseColor.rgb = mix(uShal, uDeep, ab) * mix(0.82, 1.2, wD.a) * mix(0.9, 1.12, hh); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.075, 0.07) * mix(0.85, 1.15, hh), wCalm * 0.75 * smoothstep(1.0, 5.0, wDepth));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.85), wFoam * 0.85);
          diffuseColor.a = min(1.0, mix(0.22, 0.97, 1.0 - exp(-wDepth * 0.62)) + wFoam * 0.7);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, 0.24, smoothstep(40.0, 900.0, wDist)), 0.8, wFoam);')
        .replace('#include <normal_fragment_maps>', `vec2 sl = (wA.xy * 2.0 - 1.0) * 0.42 * (1.0 - smoothstep(25.0, 140.0, wDist)) + (wB.xy * 2.0 - 1.0) * r1 * 0.6 * (1.0 - smoothstep(90.0, 850.0, wDist)) + (wC2.xy * 2.0 - 1.0) * r2 * 0.42 + (wD.xy * 2.0 - 1.0) * r1 * 0.2;
          sl *= mix(0.45, 1.0, smoothstep(0.0, 3.0, wDepth)) * 0.62 * (1.0 - 0.62 * wCalm); normal = normalize((viewMatrix * vec4(normalize(vec3(-sl.x, 1.0, -sl.y)), 0.0)).xyz);`);
    };
    m.customProgramCacheKey = () => 'med-water';
    // клетка мельче у карты: у двух огромных треугольников глубина считалась с ошибкой в десятки сантиметров, и днища лодок просвечивали над водой
    const X = [-30000, -9000, -4000], P = [], I = []; for (let v = -3360; v <= 2400; v += 80) X.push(v); X.push(4000, 9000, 30000); const n = X.length; for (const z of X) for (const x of X) P.push(x, 0, z); for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const g = new THREE.BufferGeometry(), k = P.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Float32Array.from({ length: k * 3 }, (_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Float32Array.from({ length: k * 2 }, (_, i) => (P[(i >> 1) * 3 + (i & 1 ? 2 : 0)] * (i & 1 ? -1 : 1) + 30000) / 40), 2)); g.setIndex(I);
    const w = new THREE.Mesh(g, m);
    w.renderOrder = 2; w.frustumCulled = false; return w;
  }
  // ---------- высоты ----------
  sample(A, x, z) { const fx = clamp((x - GX) / RES, 0, NV - 1.0001), fz = clamp((z - GZ) / RES, 0, NV - 1.0001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NV + i;
    return lerp(lerp(A[k], A[k + 1], u), lerp(A[k + NV], A[k + NV + 1], u), v); }
  h(x, z) { if (this.over) { const q = this.over.y(x, z); if (q !== undefined) return q; } return x < GX || x > EX || z < GZ || z > EZ ? -34 : this.sample(this.D, x, z); }
  hr(x, z) { return x < GX || x > EX || z < GZ || z > EZ ? -34 : this.sample(this.H, x, z); }
  surf(x, z) { return Math.max(this.h(x, z), 0); }   // то, во что упирается взгляд: земля или вода
  // заготовки новой карты: со всех сторон море, чтобы макет был «островом» на столе
  template(kind) {
    const H = this.H;
    for (let j = 0, k = 0; j < NV; j++) for (let i = 0; i < NV; i++, k++) {
      const x = GX + i * RES, z = GZ + j * RES, edge = Math.min(HM1 - Math.abs(x), HM1 - Math.abs(z)); if (edge <= 4) { H[k] = -10; continue; } const und = (fbm(x * 0.0032 + 7, z * 0.0032 - 3, 3) - 0.5) * 3;
      let h = 3 + und;
      if (kind === 'island') { const r = Math.hypot(x, z * 1.08) / 800 + (fbm(x * 0.0021 + 3, z * 0.0021, 3) - 0.5) * 0.42; h = lerp(h + 14 * sst(0.55, 0.0, r) * fbm(x * 0.004, z * 0.004, 3), -12, sst(0.9, 1.08, r)); }
      else if (kind === 'coast') { const c = z - (260 + (fbm(x * 0.0024, 7.3, 3) - 0.5) * 420); h = lerp(h + 30 * sst(-200, -900, c) * ridged(x * 0.0035, z * 0.0035, 4), -12, sst(-30, 110, c)); }
      else if (kind === 'valley') { const e = Math.max(Math.abs(x), Math.abs(z)) / HM1 + (fbm(x * 0.003, z * 0.003, 2) - 0.5) * 0.2; h += sst(0.5, 0.9, e) * (50 + 190 * ridged(x * 0.0028 + 1.7, z * 0.0028 - 2.2, 5)); }
      H[k] = lerp(-10, h, sst(4, 70, edge));
    }
    this.P.fill(0);
  }
  // ---------- дороги на рельефе: полотно срезает и насыпает, у мостов земля не трогается ----------
  derive(i0 = 0, j0 = 0, i1 = NV - 1, j1 = NV - 1) {
    const { H, D, Bd, By, Bb, Bl, Bc, Bt } = this, PAD = 46;
    for (let j = j0; j <= j1; j++) { const o = j * NV; for (let i = i0; i <= i1; i++) { Bd[o + i] = 1e9; Bc[o + i] = 1e9; Bt[o + i] = -1e9; } }
    for (const c of this.corr) {
      let x0, x1, z0, z1;
      if (c.c) { x0 = c.x - c.r; x1 = c.x + c.r; z0 = c.z - c.r; z1 = c.z + c.r; } else { x0 = Math.min(c.x0, c.x1) - c.w; x1 = Math.max(c.x0, c.x1) + c.w; z0 = Math.min(c.z0, c.z1) - c.w; z1 = Math.max(c.z0, c.z1) + c.w; }
      const ia = Math.max(i0, Math.ceil((x0 - PAD - GX) / RES)), ib = Math.min(i1, Math.floor((x1 + PAD - GX) / RES)), ja = Math.max(j0, Math.ceil((z0 - PAD - GZ) / RES)), jb = Math.min(j1, Math.floor((z1 + PAD - GZ) / RES));
      if (ia > ib || ja > jb) continue;
      const dx = c.x1 - c.x0, dz = c.z1 - c.z0, l2 = dx * dx + dz * dz || 1;
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
        const x = GX + i * RES, z = GZ + j * RES, k = j * NV + i; let d, y, side = false;
        if (c.c) { d = Math.hypot(x - c.x, z - c.z) - c.r; y = c.y; }
        else { const t0 = ((x - c.x0) * dx + (z - c.z0) * dz) / l2, t = clamp(t0, 0, 1); side = t0 > -0.05 && t0 < 1.05; d = Math.hypot(c.x0 + dx * t - x, c.z0 + dz * t - z) - c.w; y = c.y0 + (c.y1 - c.y0) * t; }
        if (c.tc) { if (d < 3) Bt[k] = Math.max(Bt[k], y + c.tc); continue; }   // над туннелем земля не опускается ниже свода
        if (side && d < 3) Bc[k] = Math.min(Bc[k], y - (c.br ? 1.7 : d < 0 ? 0.32 : 0.06) - (c.cut || 0));   // две дороги рядом на разной высоте: земля не выше нижней
        if (c.bg) continue;   // под мостом земля остаётся своей (там может идти другая дорога)
        // внутри полотна полоса дороги важнее круга перекрёстка (Bb: 1 — мост, 2 — круг)
        const pd = Bd[k], own = pd < 0 && d < 0 && !c.c !== !(Bb[k] & 2) && pd < 1e8;
        if (own ? !c.c : d < pd) { Bd[k] = d; By[k] = y; Bb[k] = (c.br ? 1 : 0) | (c.c ? 2 : 0); Bl[k] = (c.lift || 0) - (c.cut || 0); }
      }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * NV + i, h = H[k], d = Bd[k]; let v = h;
      if (d < 1e8) { const br = Bb[k] & 1, ty = br ? By[k] - 1.7 : d < 0 ? By[k] - 0.32 + Math.min(0, Bl[k]) : By[k] + Bl[k], F = clamp(Math.abs(ty - h) * 1.6, 3, 40);
        if (d < 6) v = ty; else if (d < 6 + F) v = lerp(ty, h, sst(6, 6 + F, d));
        if (br) v = Math.min(v, h); if (v > Bc[k]) v = Bc[k]; }   // под мостом землю не поднимаем, но склон, который закрыл бы полотно, срезаем
      if (v < Bt[k]) v = Math.max(v, Math.min(h, Bt[k]));
      const sk = this.over ? this.over.sunk(GX + i * RES, GZ + j * RES) : 0; if (sk) v = Math.min(v, h - (sk === 2 ? 0.16 : 1.6)); else if (this.over?.cap) { const q = this.over.cap(i, j); if (q !== undefined) v = Math.min(v, q); }   // район со своей землёй: рельеф под ней ниже
      D[k] = v;
    }
    // участки домов: ровно на высоте двора, вокруг — плавный откос; полотно дорог не трогаем
    for (const p of this.pads || []) {
      const r = Math.hypot(p.hw, p.hd) + 46, ia = Math.max(i0, Math.ceil((p.x - r - GX) / RES)), ib = Math.min(i1, Math.floor((p.x + r - GX) / RES)), ja = Math.max(j0, Math.ceil((p.z - r - GZ) / RES)), jb = Math.min(j1, Math.floor((p.z + r - GZ) / RES));
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
        const k = j * NV + i; if (Bd[k] < 0.5 || Bc[k] < p.y - 0.5) continue; const dx = GX + i * RES - p.x, dz = GZ + j * RES - p.z, a = Math.abs(dx * p.c - dz * p.s) - p.hw, b = Math.abs(dx * p.s + dz * p.c) - p.hd, d = p.L ? Math.hypot(dx, dz) - p.L.at(Math.atan2(dz, dx)) : Math.hypot(Math.max(a, 0), Math.max(b, 0)), y = p.y - (p.L && d < 0 && p.L.wet(dx, dz) ? 1.6 : p.dr || 0.12), F = clamp(Math.abs(y - D[k]) * 1.6, 3, 38);
        if (p.dk != null && D[k] < y && dx * p.s + dz * p.c < p.dk) continue;   // терраса на опорах: склон под ней остаётся
        if (d < 5) D[k] = y; else if (d < 5 + F) D[k] = lerp(y, D[k], sst(5, 5 + F, d));
      }
    }
  }
  // сетка, нормали, раскраска и глубина воды в прямоугольнике вершин
  refresh(i0 = 0, j0 = 0, i1 = NV - 1, j1 = NV - 1) {
    const D = this.D, P = this.P, A = this.geo.attributes, pos = A.position.array, nor = A.normal.array, col = A.color.array, ext = A.aExt.array, dep = this.dep;
    i0 = Math.max(0, i0 - 1); j0 = Math.max(0, j0 - 1); i1 = Math.min(NV - 1, i1 + 1); j1 = Math.min(NV - 1, j1 + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * NV + i, h = D[k], k3 = k * 3, p = k * 4;
      pos[k3 + 1] = h;
      const hl = D[i > 0 ? k - 1 : k], hr = D[i < NV - 1 ? k + 1 : k], hd = D[j > 0 ? k - NV : k], hu = D[j < NV - 1 ? k + NV : k];
      const nx = (hl - hr) / ((i > 0 && i < NV - 1 ? 2 : 1) * RES), nz = (hd - hu) / ((j > 0 && j < NV - 1 ? 2 : 1) * RES), l = Math.hypot(nx, 1, nz);
      nor[k3] = nx / l; nor[k3 + 1] = 1 / l; nor[k3 + 2] = nz / l; const sn = this.snow ? this.snow.v(i, j) : 0; if (sn && i > 1 && j > 1 && i < NV - 2 && j < NV - 2) { const ax = (D[k - 2] - D[k + 2]) / (4 * RES), az = (D[k - 2 * NV] - D[k + 2 * NV]) / (4 * RES), q = Math.hypot(ax, 1, az); nor[k3] = ax / q; nor[k3 + 1] = 1 / q; nor[k3 + 2] = az / q; }
      col[k3] = P[p]; col[k3 + 1] = Math.max(P[p + 1], sst(22, 75, h) * 225); col[k3 + 2] = P[p + 2];
      ext[k3] = Math.max(P[p + 3], (1 - sst(0.6, 2.2, Math.max(h, this.H[k]))) * 255); ext[k3 + 1] = sn; ext[k3 + 2] = 36;
      dep[k] = this.hv[k] ? 0 : clamp((0.02 - h) / DK, 0, 1) * 255;
    }
    for (const t of this.tl) if (t.i1 >= i0 && t.i0 <= i1 && t.j1 >= j0 && t.j0 <= j1) this.bounds(t);
    const s = j0 * NV, n = (j1 - j0 + 1) * NV;
    for (const [a, sz] of [[A.position, 3], [A.normal, 3], [A.color, 3], [A.aExt, 3]]) { a.addUpdateRange(s * sz, n * sz); a.needsUpdate = true; }
    this.depT.needsUpdate = true;
    if (j0 === 0 || i0 === 0 || j1 === NV - 1 || i1 === NV - 1) this.updateSkirt();
  }
  // вырезанные клетки (выемки туннелей): ключ — j * NV + i левого верхнего угла; вода в них не рисуется
  setHoles(S) {
    const D = this.D, cell = (k, on) => { const j = k / NV | 0, i = k - j * NV, t = this.tl[tOf(j) * TC + tOf(i)], I = this.ix, a = I.array; if (t.cut || t.blank) return; const q = t.s0 + ((j - t.j0) * (t.i1 - t.i0) + i - t.i0) * 6; if (on) { const c = k + 1, b = k + NV; a[q] = k; a[q + 1] = b; a[q + 2] = c; a[q + 3] = c; a[q + 4] = b; a[q + 5] = b + 1; } else for (let n = 0; n < 6; n++) a[q + n] = k; I.needsUpdate = true; t.u.ok = false; };
    let any = false; const old = this.holes; for (const k of old) if (!S.has(k)) { cell(k, true); any = true; } for (const k of S) if (!old.has(k)) { cell(k, false); any = true; }
    this.holes = S; if (!any) return;
    const V = L => { for (const k of L) for (const q of [k, k + 1, k + NV, k + NV + 1]) { this.hv[q] = L === S ? 1 : 0; this.dep[q] = L === S ? 0 : clamp((0.02 - D[q]) / DK, 0, 1) * 255; } }; V(old); V(S); this.depT.needsUpdate = true; if (this.culled) this.cull(true);
  }
  bounds(t) { const D = this.D; let a = 1e9, b = -1e9; for (let j = t.j0; j <= t.j1; j++) for (let i = t.i0, k = j * NV + i; i <= t.i1; i++, k++) { const h = D[k]; if (h < a) a = h; if (h > b) b = h; } t.g.boundingBox.min.set(GX + t.i0 * RES, a, GZ + t.j0 * RES); t.g.boundingBox.max.set(GX + t.i1 * RES, b, GZ + t.j1 * RES); t.g.boundingBox.getBoundingSphere(t.g.boundingSphere); const w = b < -9.9 && b - a < 0.01; if (t.sea !== w) { t.sea = w; this.seaDirty = true; } t.u.ok = false; }
  // треугольники куска целиком (без вырезанных клеток)
  full(t) { const a = this.ix.array; let q = t.s0; for (let j = t.j0; j < t.j1; j++) for (let i = t.i0; i < t.i1; i++) { const v = j * NV + i; if (this.holes.has(v)) { for (let n = 0; n < 6; n++) a[q++] = v; continue; } a[q++] = v; a[q++] = v + NV; a[q++] = v + 1; a[q++] = v + 1; a[q++] = v + NV; a[q++] = v + NV + 1; } t.n = t.max; t.g.setDrawRange(t.s0, t.n); t.blank = t.u.ok = false; this.ix.needsUpdate = true; }
  // открытое море — одним куском на всю карту; у морских кусков своих треугольников нет
  seaMerge() {
    this.seaDirty = false; const o = [], a = this.ix.array; for (const t of this.tl) { const s = t.sea && !t.cut; if (s) { const p = t.j0 * NV + t.i0, b = t.j1 * NV + t.i0, c = t.j0 * NV + t.i1, d = t.j1 * NV + t.i1; o.push(p, b, c, c, b, d); if (!t.blank) { a.fill(0, t.s0, t.s0 + t.max); t.n = 0; t.blank = true; t.u.ok = false; this.ix.needsUpdate = true; } } else if (t.blank) this.full(t); }
    const g = this.seaM.geometry; g.setIndex(new THREE.BufferAttribute(new Uint32Array(o), 1)); this.seaM.visible = o.length > 0;
    for (const u of this.su) { const b = u.m.geometry.boundingBox.makeEmpty(); u.n = 0; for (const t of u.t) if (t.n) { b.union(t.g.boundingBox); u.n++; } u.b = b; if (u.n) b.getBoundingSphere(u.m.geometry.boundingSphere); }
  }
  // список треугольников для дали: ровные места — веерами 12×12 и 6×6 клеток (по краям все вершины — щелей нет), остальное как есть
  coarse(u) {
    u.ok = true; const { D, hv } = this, C = this.geo.attributes.color.array, X = this.geo.attributes.aExt.array, A = this.ix.array, o = [], own = (i, j) => { const t = this.tl[tOf(Math.min(j, NV - 2)) * TC + tOf(Math.min(i, NV - 2))]; return t.cut || t.blank ? null : t; };
    const hill = !!this.snow?.v(Math.min(u.i1, NV - 2), u.j0 + u.j1 >> 1), tol = hill ? 0.5 : 0.1, dc = hill ? 80 : 26;   // на горе вдали хватает точности в полметра
    const flat = (i, j, n) => {
      if (i + n > u.i1 || j + n > u.j1 || !own(i, j) || !own(i + n - 1, j) || !own(i, j + n - 1) || !own(i + n - 1, j + n - 1)) return false; const a = j * NV + i, h = D[a], g = (D[a + n] - h) / n, f = (D[a + n * NV] - h) / n;
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { const k = a + y * NV + x; if (hv[k] || Math.abs(D[k] - h - g * x - f * y) > tol) return false; for (let q = 0; q < 3; q++) if (Math.abs(C[k * 3 + q] - C[a * 3 + q]) > dc || Math.abs(X[k * 3 + q] - X[a * 3 + q]) > dc) return false; } return true; };
    const fan = (i, j, n) => { const c = (j + n / 2) * NV + i + n / 2; for (let q = 0; q < n; q++) { const v = j * NV + i + q, d = (j + n) * NV + i + q, l = (j + q) * NV + i, r = (j + q) * NV + i + n; o.push(c, v + 1, v, c, d, d + 1, c, l, l + NV, c, r + NV, r); } };
    const cell = (i, j) => { const k = j * NV + i; if (own(i, j) && !this.holes.has(k)) o.push(k, k + NV, k + 1, k + 1, k + NV, k + NV + 1); };
    for (let j = u.j0; j < u.j1; j += 12) for (let i = u.i0; i < u.i1; i += 12) { if (flat(i, j, 12)) { fan(i, j, 12); continue; } for (let y = j; y < Math.min(u.j1, j + 12); y += 6) for (let x = i; x < Math.min(u.i1, i + 12); x += 6) { if (flat(x, y, 6)) { fan(x, y, 6); continue; } for (let b = y; b < Math.min(u.j1, y + 6); b++) for (let a = x; a < Math.min(u.i1, x + 6); a++) cell(a, b); } }
    for (const t of u.t) if (t.cut) for (let q = t.s0; q < t.s0 + t.n; q++) o.push(A[q]);
    u.m.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(o.length ? o : 3), 1));
  }
  // вблизи — отдельные куски, вдали — по девять сразу
  view(e) { if (this.seaDirty) this.seaMerge(); let k = 1; for (const u of this.su) { let far = u.n > 1 && u.b.distanceToPoint(e) > 260; if (far && !u.ok) { if (k) { k--; this.coarse(u); } else far = false; } u.m.visible = far; for (const t of u.t) t.m.visible = !far && t.n > 0; } }
  // карта со своей землёй (район): рельеф под ней не рисуется, остальное — крупными кусками, ровные места — без лишних вершин.
  // Район внутри города: трогаем только куски под ним, остальные — как были. Круг перекрёстка (Bb: 2) шире самого полотна — под ним рельеф остаётся, иначе между дорогами дыра
  cull(on) {
    const O = on ? this.over : null, { Bd, Bb, D, hv } = this, C = this.geo.attributes.color.array, X = this.geo.attributes.aExt.array;
    this.culled = !!O; this.seaDirty = true; for (const t of this.tl) if (t.cut) { t.cut = false; this.full(t); this.bounds(t); } if (!O) return;
    const V = new Uint8Array(N2), L = this.tl.filter(t => { for (let j = t.j0; j <= t.j1; j += 2) for (let i = t.i0; i <= t.i1; i += 2) if (O.has(GX + i * RES, GZ + j * RES)) return true; return false; });
    for (const [i0, j0, i1, j1] of L.map(t => [t.i0, t.j0, t.i1, t.j1])) for (let j = j0; j <= j1; j++) for (let i = i0, k = j * NV + i; i <= i1; i++, k++) { const x = GX + i * RES, z = GZ + j * RES; V[k] = O.has(x, z) && (O.cls(x, z) || Bd[k] < -0.8 && !(Bb[k] & 3)) ? 1 : 0; }
    const mid = (i, j) => { for (let b = 0.25; b < 1; b += 0.25) for (let a = 0.25; a < 1; a += 0.25) { const x = GX + (i + a) * RES, z = GZ + (j + b) * RES; if (!O.cls(x, z)) { const k = Math.round(j + b) * NV + Math.round(i + a); if (Bd[k] > -RES * 0.8 || Bb[k] & 3) return false; } } return true; };
    const A = this.ix.array; for (const t of L) { let q = t.s0; for (let j = t.j0; j < t.j1; j++) for (let i = t.i0; i < t.i1; i++) { const k = j * NV + i; if (this.holes.has(k) || V[k] && V[k + 1] && V[k + NV] && V[k + NV + 1] && mid(i, j)) continue; A[q++] = k; A[q++] = k + NV; A[q++] = k + 1; A[q++] = k + 1; A[q++] = k + NV; A[q++] = k + NV + 1; } t.n = q - t.s0; A.fill(0, q, t.s0 + t.max); t.cut = true; t.blank = t.u.ok = false; t.g.setDrawRange(t.s0, t.n); this.ix.needsUpdate = true; }
  }
  updateSkirt() {
    const D = this.D, pos = [], uv = [], idx = [], B = -34;
    const side = (k0, step, x0, z0, dx, dz) => {
      const b = pos.length / 3;
      for (let s = 0; s < NV; s++) { const k = k0 + s * step, x = x0 + dx * s * RES, z = z0 + dz * s * RES, h = Math.max(D[k], B + 0.1); pos.push(x, h, z, x, B, z); uv.push(s * RES / 12, h / 12, s * RES / 12, B / 12); }
      for (let s = 0; s < NV - 1; s++) { const a = b + s * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    };
    side(0, 1, GX, GZ, 1, 0); side(NV - 1, NV, EX, GZ, 0, 1); side(N2 - 1, -1, EX, EZ, -1, 0); side(N2 - NV, -NV, GX, EZ, 0, -1);
    const g = this.skirtGeo; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    for (let i = 0; i < g.attributes.normal.count; i++) g.attributes.normal.setXYZ(i, -g.attributes.normal.getX(i), -g.attributes.normal.getY(i), -g.attributes.normal.getZ(i));
  }
  rebuildAll() { this.derive(); this.refresh(); }
  // ---------- кисть ----------
  // op: up / down / flat / smooth / water / sand / rock / dry / grass; k — сила за этот кадр; ref — высота для «выровнять»
  brush(op, x, z, R, k, ref) {
    const i0 = Math.max(0, Math.floor((x - R - GX) / RES)), i1 = Math.min(NV - 1, Math.ceil((x + R - GX) / RES)), j0 = Math.max(0, Math.floor((z - R - GZ) / RES)), j1 = Math.min(NV - 1, Math.ceil((z + R - GZ) / RES));
    if (i0 > i1 || j0 > j1) return null;
    const H = this.H, P = this.P, paint = { rock: 0, dry: 2, sand: 3 }[op];
    let avg = null; const O = this.over;   // под Ташкент-Сити земля ровная: у его края кисть не работает
    if (op === 'smooth') { avg = new Float32Array((i1 - i0 + 1) * (j1 - j0 + 1)); for (let j = j0, q = 0; j <= j1; j++) for (let i = i0; i <= i1; i++, q++) { let s = 0, n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= NV || jj >= NV) continue; s += H[jj * NV + ii]; n++; } avg[q] = s / n; } }
    for (let j = j0, q = 0; j <= j1; j++) for (let i = i0; i <= i1; i++, q++) {
      const px = GX + i * RES, pz = GZ + j * RES, d = Math.hypot(px - x, pz - z); if (d >= R || O && O.rim(px, pz) < 14) continue;
      const f = (1 - (d / R) ** 2) ** 2, kk = j * NV + i;
      if (op === 'up') H[kk] += k * f * (0.5 + fbm(px * 0.011, pz * 0.011, 3));
      else if (op === 'down') H[kk] -= k * f * (0.5 + fbm(px * 0.011 + 5, pz * 0.011, 3));
      else if (op === 'flat') H[kk] += (ref - H[kk]) * Math.min(1, k * 0.2) * f;
      else if (op === 'smooth') H[kk] += (avg[q] - H[kk]) * Math.min(1, k * 0.35) * f;
      else if (op === 'water') H[kk] += (-6 - H[kk]) * Math.min(1, k * 0.06) * f;
      else if (paint !== undefined) { const p = kk * 4; P[p + paint] = Math.min(255, P[p + paint] + k * 260 * f); for (let c = 0; c < 4; c++) if (c !== paint) P[p + c] = Math.max(0, P[p + c] - k * 160 * f); }
      else if (op === 'grass') { const p = kk * 4; for (let c = 0; c < 4; c++) P[p + c] = Math.max(0, P[p + c] - k * 260 * f); }
      H[kk] = clamp(H[kk], -40, 600);
    }
    return [i0, j0, i1, j1];
  }
  // ---------- сохранение ----------
  packH() { const o = new Int16Array(N2); for (let k = 0; k < N2; k++) o[k] = clamp(Math.round(this.H[k] * 10), -32767, 32767); return o; }
  unpackH(a) { for (let k = 0; k < N2; k++) this.H[k] = a[k] / 10; }
}
