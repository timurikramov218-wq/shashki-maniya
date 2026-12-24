// Конструктор карты — рельеф: сырые высоты H (их рисует игрок кистью), высоты D с дорогами (полотно срезает холмы
// и насыпает откосы, под мостами земля не трогается), раскраска земли (песок, камень, сухая трава), сетка и круг кисти,
// вода на высоте 0: цвет и прозрачность по глубине, пена у берега, рябь.
import * as THREE from 'three';
import { fogHook } from '../sky.js';
import { TEX, PHOTO, normalFrom } from '../textures.js';
import { BIOMES } from '../biomes.js';
import { MEADOW, DRY, meadowUni } from '../grass.js';
import { fbm, ridged } from '../w/map.js';
import { GX, GZ, EX, EZ, RES, NV, N2, HM1, clamp, lerp, sst } from './common.js';

const DK = 14;   // глубина воды в текстуре: 0…14 м
export const TEMPLATES = { plain: 'Равнина', island: 'Остров', coast: 'Побережье', valley: 'Долина в горах' };

const VT = new THREE.Vector3(), TC = 18, tEdge = a => Math.round(a * (NV - 1) / TC), tOf = i => { let a = Math.min(TC - 1, Math.floor(i * TC / (NV - 1))); while (tEdge(a) > i) a--; while (tEdge(a + 1) <= i) a++; return a; };
export class EdTerrain {
  constructor(road) {
    this.H = new Float32Array(N2); this.D = new Float32Array(N2); this.P = new Uint8Array(N2 * 4);   // P: камень, горная трава, сухая земля, песок
    this.Bd = new Float32Array(N2); this.By = new Float32Array(N2); this.Bb = new Uint8Array(N2); this.Bl = new Float32Array(N2); this.Bc = new Float32Array(N2); this.Bt = new Float32Array(N2); this.hv = new Uint8Array(N2); this.holes = new Set();
    this.corr = [];   // полосы дорог { x0, z0, y0, x1, z1, y1, w, br } и круги перекрёстков { c: 1, x, z, y, r }
    const g = this.geo = new THREE.BufferGeometry(), pos = new Float32Array(N2 * 3), uv = new Float32Array(N2 * 2);
    for (let j = 0, k = 0; j < NV; j++) for (let i = 0; i < NV; i++, k++) { const x = GX + i * RES, z = GZ + j * RES; pos[k * 3] = x; pos[k * 3 + 2] = z; uv[k * 2] = x / 9; uv[k * 2 + 1] = z / 9; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(N2 * 3), 3, true).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aExt', new THREE.BufferAttribute(new Uint8Array(N2 * 3), 3, true).setUsage(THREE.DynamicDrawUsage));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(GX, -100, GZ), new THREE.Vector3(EX, 700, EZ)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    this.U = { uGrid: { value: 1 }, uGridC: { value: new THREE.Color(1, 1, 1) }, uBrush: { value: new THREE.Vector4(0, 0, 40, 0) }, uBrushC: { value: new THREE.Color(1, 1, 1) } };
    this.mat = this.groundMat(road);
    this.group = new THREE.Group();
    // земля — 18×18 кусков с общими вершинами: за спиной не рисуется; открытое море — по одному квадрату на кусок (q)
    this.tl = []; for (let b = 0; b < TC; b++) for (let a = 0; a < TC; a++) { const i0 = tEdge(a), i1 = tEdge(a + 1), j0 = tEdge(b), j1 = tEdge(b + 1), idx = new Uint32Array((i1 - i0) * (j1 - j0) * 6); let q = 0; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const v = j * NV + i; idx[q++] = v; idx[q++] = v + NV; idx[q++] = v + 1; idx[q++] = v + 1; idx[q++] = v + NV; idx[q++] = v + NV + 1; }
      const t = new THREE.BufferGeometry(); for (const k in g.attributes) t.setAttribute(k, g.attributes[k]); t.setIndex(new THREE.BufferAttribute(idx, 1)); t.boundingBox = new THREE.Box3(); t.boundingSphere = new THREE.Sphere(); const m = new THREE.Mesh(t, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); const e = [j0 * NV + i0, j1 * NV + i0, j0 * NV + i1, j1 * NV + i1]; this.tl.push({ i0, i1, j0, j1, idx: t.index, q: new THREE.BufferAttribute(new Uint32Array([e[0], e[1], e[2], e[2], e[1], e[3]]), 1), g: t, m }); }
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
      rep('void main() {', MEADOW + DRY + 'void main() {'); rep('float wL = vExt.y * (1.0 - wC) * (1.0 - wR), wS', 'const float wL = 0.0; float wS'); rep('if (wB < 0.996) gc = anti(map, uS.x);', `if (wB < 0.996) gc = gMead(vWP.xz, pX.xz, pY.xz) * vec3(${TT});`); rep('if (wB < 0.996) av = textureLod(map, G * uS.x, 9.0).rgb;', `if (wB < 0.996) av = vec3(0.076, 0.108, 0.023) * gTone(vWP.xz) * vec3(${TT});`); rep('if (wB < 0.996) mapN = tx(normalMap, uS.x);', 'mapN = textureGrad(gMn, vWP.xz / 2.2, pX.xz / 2.2, pY.xz / 2.2).rgb;');
      // «сухая трава» — тот же луг, выгоревший до соломы, с проплешинами земли; край рваный, а не ровный переход
      rep('if (wB > 0.004) mapN = mix(mapN, tx(nB, uS.y), wB);', ''); rep('float eR = 1.0 - wR', `if (wB > 0.004) wB = smoothstep(0.12, 0.82, wB + (texture2D(macro, vWP.xz * 0.043 + 0.7).r - 0.5) * 0.9 * (1.0 - abs(wB * 2.0 - 1.0)));\n          float eR = 1.0 - wR`);
      rep('if (wB > 0.004) gc = mix(gc, anti(tB, uS.y), wB);', `if (wB > 0.004) { vec3 dm = gMead(vWP.xz * 1.07 + 3.7, pX.xz, pY.xz), ds = gDry(dm, vWP.xz); float dp = smoothstep(0.56, 0.74, textureLod(macro, vWP.xz * 0.061 + 0.13, 0.0).r); if (dp > 0.01) ds = mix(ds, vec3(dot(anti(tB, uS.y), vec3(0.4, 0.45, 0.15))) * vec3(1.02, 0.8, 0.55), dp * 0.5); gc = mix(gc, ds * vec3(${TT}), wB); }`);
      rep('if (wB > 0.004) av = mix(av, textureLod(tB, G * uS.y, 9.0).rgb, wB);', `if (wB > 0.004) av = mix(av, gDry(vec3(0.076, 0.108, 0.023) * gTone(vWP.xz), vWP.xz) * vec3(${TT}), wB);`);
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
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), img = g.createImageData(256, 256);
    const W = [[3, 1, 0.5, 0.1], [1, 4, 0.35, 1.3], [5, -2, 0.25, 2.1], [-2, 7, 0.18, 0.7], [9, 3, 0.12, 3.3], [-6, 11, 0.08, 4.1]];
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let h = 0; for (const [a, b, amp, ph] of W) h += amp * Math.sin((a * x + b * y) / 256 * Math.PI * 2 + ph); const v = 128 + h * 120, i = (y * 256 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    const nrm = normalFrom(c, 3.2);
    const m = new THREE.MeshStandardMaterial({ color: 0x0e4b63, roughness: 0.06, metalness: 0, transparent: true, normalMap: nrm, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.1, depthWrite: false });
    const U = this.WU = { uDep: { value: this.depT }, uT: { value: 0 }, uShal: { value: new THREE.Color(0x2fa8a4) }, uDeep: { value: new THREE.Color(0x0b3d58) } };
    m.onBeforeCompile = sh => {
      fogHook(sh); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = `uniform sampler2D uDep; uniform float uT; uniform vec3 uShal, uDeep; varying vec3 vW; float wDepth, wFoam;\n` + sh.fragmentShader
        .replace('#include <color_fragment>', `vec2 duv = (vW.xz - vec2(${GX.toFixed(1)}, ${GZ.toFixed(1)})) / ${RES.toFixed(1)}; const float dN = ${(NV - 1).toFixed(1)};
          wDepth = (duv.x < 0.0 || duv.y < 0.0 || duv.x > dN || duv.y > dN) ? ${(DK * 2).toFixed(1)} : texture2D(uDep, (duv + 0.5) / (dN + 1.0)).r * ${DK.toFixed(1)};
          if (wDepth < 0.003) discard;   // под сушей воды нет (видно в выемках туннелей)
          float nz = texture2D(normalMap, vW.xz * 0.05 + uT * vec2(0.013, 0.009)).r;
          wFoam = (1.0 - smoothstep(0.0, 0.55, wDepth + (nz - 0.5) * 0.5)) * step(0.004, wDepth);
          diffuseColor.rgb = mix(uShal, uDeep, smoothstep(0.0, 9.0, wDepth));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.96), wFoam * 0.75);
          diffuseColor.a = mix(0.3, 0.93, smoothstep(0.0, 4.0, wDepth)) + wFoam * 0.5;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.7, wFoam);')
        .replace('#include <normal_fragment_maps>', `vec3 mapN = (texture2D(normalMap, vW.xz * 0.045 + uT * vec2(0.021, 0.012)).xyz * 2.0 - 1.0) + (texture2D(normalMap, vW.xz * 0.017 - uT * vec2(0.011, 0.016)).xyz * 2.0 - 1.0);
          mapN.xy *= normalScale; normal = normalize(tbn * normalize(mapN));`);
    };
    m.customProgramCacheKey = () => 'med-water';
    const w = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2), m);
    w.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 60000 / 40; });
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
      if (this.over && this.over.sunk(GX + i * RES, GZ + j * RES)) v = Math.min(v, h - 1.6);   // район со своей землёй: рельеф под ней ниже
      D[k] = v;
    }
    // участки домов: ровно на высоте двора, вокруг — плавный откос; полотно дорог не трогаем
    for (const p of this.pads || []) {
      const r = Math.hypot(p.hw, p.hd) + 46, ia = Math.max(i0, Math.ceil((p.x - r - GX) / RES)), ib = Math.min(i1, Math.floor((p.x + r - GX) / RES)), ja = Math.max(j0, Math.ceil((p.z - r - GZ) / RES)), jb = Math.min(j1, Math.floor((p.z + r - GZ) / RES));
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
        const k = j * NV + i; if (Bd[k] < 0.5 || Bc[k] < p.y - 0.5) continue; const dx = GX + i * RES - p.x, dz = GZ + j * RES - p.z, a = Math.abs(dx * p.c - dz * p.s) - p.hw, b = Math.abs(dx * p.s + dz * p.c) - p.hd, d = p.L ? Math.hypot(dx, dz) - p.L.at(Math.atan2(dz, dx)) : Math.hypot(Math.max(a, 0), Math.max(b, 0)), y = p.y - (p.L && d < 0 && p.L.wet(dx, dz) ? 1.6 : 0.12), F = clamp(Math.abs(y - D[k]) * 1.6, 3, 38);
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
      nor[k3] = nx / l; nor[k3 + 1] = 1 / l; nor[k3 + 2] = nz / l;
      col[k3] = P[p]; col[k3 + 1] = Math.max(P[p + 1], sst(22, 75, h) * 225); col[k3 + 2] = P[p + 2];
      ext[k3] = Math.max(P[p + 3], (1 - sst(0.6, 2.2, Math.max(h, this.H[k]))) * 255); ext[k3 + 1] = 0; ext[k3 + 2] = 36;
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
    const D = this.D, cell = (k, on) => { const j = k / NV | 0, i = k - j * NV, t = this.tl[tOf(j) * TC + tOf(i)], I = t.idx, a = I.array, q = ((j - t.j0) * (t.i1 - t.i0) + i - t.i0) * 6; if (on) { const c = k + 1, b = k + NV; a[q] = k; a[q + 1] = b; a[q + 2] = c; a[q + 3] = c; a[q + 4] = b; a[q + 5] = b + 1; } else for (let n = 0; n < 6; n++) a[q + n] = k; I.needsUpdate = true; };
    let any = false; const old = this.holes; for (const k of old) if (!S.has(k)) { cell(k, true); any = true; } for (const k of S) if (!old.has(k)) { cell(k, false); any = true; }
    this.holes = S; if (!any) return;
    const V = L => { for (const k of L) for (const q of [k, k + 1, k + NV, k + NV + 1]) { this.hv[q] = L === S ? 1 : 0; this.dep[q] = L === S ? 0 : clamp((0.02 - D[q]) / DK, 0, 1) * 255; } }; V(old); V(S); this.depT.needsUpdate = true; if (this.culled) this.cull(true);
  }
  bounds(t) { const D = this.D; let a = 1e9, b = -1e9; for (let j = t.j0; j <= t.j1; j++) for (let i = t.i0, k = j * NV + i; i <= t.i1; i++, k++) { const h = D[k]; if (h < a) a = h; if (h > b) b = h; } t.g.boundingBox.min.set(GX + t.i0 * RES, a, GZ + t.j0 * RES); t.g.boundingBox.max.set(GX + t.i1 * RES, b, GZ + t.j1 * RES); t.g.boundingBox.getBoundingSphere(t.g.boundingSphere); const w = b < -9.9 && b - a < 0.01; if (t.sea !== w) { t.sea = w; if (t.g.index === t.idx || t.g.index === t.q) t.g.setIndex(w ? t.q : t.idx); } }
  // карта со своей землёй (район): рельеф под ней не рисуется, остальное — крупными кусками, ровные места — без лишних вершин.
  // Район внутри города: трогаем только куски под ним, остальные — как были
  cull(on) {
    const O = on ? this.over : null, { Bd, Bb, D, hv } = this, C = this.geo.attributes.color.array, X = this.geo.attributes.aExt.array;
    this.culled = !!O; if (!O) { for (const t of this.tl) if (t.g.index !== t.idx && t.g.index !== t.q) { t.g.setIndex(t.sea ? t.q : t.idx); t.m.visible = true; this.bounds(t); } return; }
    const V = new Uint8Array(N2), L = O.solo ? null : this.tl.filter(t => { for (let j = t.j0; j <= t.j1; j += 2) for (let i = t.i0; i <= t.i1; i += 2) if (O.has(GX + i * RES, GZ + j * RES)) return true; return false; });
    for (const [i0, j0, i1, j1] of L ? L.map(t => [t.i0, t.j0, t.i1, t.j1]) : [[0, 0, NV - 1, NV - 1]]) for (let j = j0; j <= j1; j++) for (let i = i0, k = j * NV + i; i <= i1; i++, k++) { const x = GX + i * RES, z = GZ + j * RES; V[k] = (O.solo || O.has(x, z)) && (O.cls(x, z) || Bd[k] < -0.8 && !(Bb[k] & 1)) ? 1 : 0; }
    const mid = (i, j) => { for (let b = 0.25; b < 1; b += 0.25) for (let a = 0.25; a < 1; a += 0.25) { const x = GX + (i + a) * RES, z = GZ + (j + b) * RES; if (!O.cls(x, z)) { const k = Math.round(j + b) * NV + Math.round(i + a); if (Bd[k] > -RES * 0.8 || Bb[k] & 1) return false; } } return true; };
    if (L) { for (const t of L) { const o = []; for (let j = t.j0; j < t.j1; j++) for (let i = t.i0; i < t.i1; i++) { const k = j * NV + i; if (this.holes.has(k) || V[k] && V[k + 1] && V[k + NV] && V[k + NV + 1] && mid(i, j)) continue; o.push(k, k + NV, k + 1, k + 1, k + NV, k + NV + 1); } t.m.visible = o.length > 0; t.g.setIndex(new THREE.BufferAttribute(new Uint32Array(o.length ? o : 3), 1)); } return; }
    const flat = (i, j, n) => { const a = j * NV + i, h = D[a], c = [C[a * 3], C[a * 3 + 1], C[a * 3 + 2], X[a * 3], X[a * 3 + 1], X[a * 3 + 2]]; for (let y = j; y <= j + n; y++) for (let x = i; x <= i + n; x++) { const k = y * NV + x; if (V[k] || hv[k] || Math.abs(D[k] - h) > 0.35) return false; for (let q = 0; q < 3; q++) if (Math.abs(C[k * 3 + q] - c[q]) > 10 || Math.abs(X[k * 3 + q] - c[q + 3]) > 10) return false; }
      const g = (D[a + n] - h) / n, f = (D[a + n * NV] - h) / n; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) if (Math.abs(D[a + y * NV + x] - h - g * x - f * y) > 0.05) return false; return true; };
    const G = 3, S = 6, W = TC / G; for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) { const T = []; for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) T.push(this.tl[(b * G + y) * TC + a * G + x]);
      const i0 = T[0].i0, j0 = T[0].j0, i1 = T[G * G - 1].i1, j1 = T[G * G - 1].j1, o = [], one = (i, j) => { const k = j * NV + i; if (this.holes.has(k) || V[k] && V[k + 1] && V[k + NV] && V[k + NV + 1] && mid(i, j)) return; o.push(k, k + NV, k + 1, k + 1, k + NV, k + NV + 1); };
      for (let j = j0; j < j1; j += S) for (let i = i0; i < i1; i += S) { if (i + S <= i1 && j + S <= j1 && flat(i, j, S)) { const c = (j + S / 2) * NV + i + S / 2; for (let q = 0; q < S; q++) { const u = j * NV + i + q, d = (j + S) * NV + i + q, l = (j + q) * NV + i, r = (j + q) * NV + i + S; o.push(c, u + 1, u, c, d, d + 1, c, l, l + NV, c, r + NV, r); } } else for (let y = j; y < Math.min(j1, j + S); y++) for (let x = i; x < Math.min(i1, i + S); x++) one(x, y); }
      T.forEach((t, q) => { t.m.visible = !q && o.length > 0; if (q && (t.g.index === t.idx || t.g.index === t.q)) t.g.setIndex(new THREE.BufferAttribute(new Uint32Array(3), 1)); }); const t = T[0]; t.g.setIndex(new THREE.BufferAttribute(new Uint32Array(o), 1)); const bx = t.g.boundingBox.makeEmpty(); for (const k of o) bx.expandByPoint(VT.fromBufferAttribute(this.geo.attributes.position, k)); if (o.length) bx.getBoundingSphere(t.g.boundingSphere); }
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
    let avg = null; const O = this.over && !this.over.solo ? this.over : null;   // под Ташкент-Сити земля ровная: у его края кисть не работает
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
