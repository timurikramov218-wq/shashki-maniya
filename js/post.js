// Постобработка без лишней работы. Сцена рисуется один раз в HDR-буфер со сглаживанием 4×, дальше буферы обычные (без сглаживания:
// у полноэкранных проходов ему нечего сглаживать, а памяти и времени он съедал вчетверо больше). Порядок и картинка прежние:
// сцена → свечение → тон ACES → «киношная» обработка. Холст всегда в полной чёткости экрана, подстраивается только размер буферов.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// «битый» пиксель (деление на ноль на видеокарте): через свечение он гасил весь экран. Проверяются сами биты числа — такую проверку видеокарта не выкинет
// (счёт — обязательно в 32 битах, highp: в 16 битах, как на многих телефонах, «битой» выходила бы каждая точка)
const OK = 'bool bad(highp vec3 c) { highp uvec3 b = floatBitsToUint(c) & uvec3(0x7f800000u); return b.x == 0x7f800000u || b.y == 0x7f800000u || b.z == 0x7f800000u; }';
const HIGH = `uniform sampler2D tDiffuse; uniform vec3 defaultColor; uniform float defaultOpacity, luminosityThreshold, smoothWidth; varying vec2 vUv; ${OK}
  void main() { vec4 t = texture2D(tDiffuse, vUv); t = bad(t.rgb) ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(clamp(t.rgb, 0.0, 400.0), 1.0); float v = dot(t.rgb, vec3(0.299, 0.587, 0.114)); gl_FragColor = mix(vec4(defaultColor, defaultOpacity), t, smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v)); }`;
const VS3 = 'precision highp float; in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const VS = 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// свечение: тот же проход, но итог остаётся в своей текстуре, а не дорисовывается в буфер сцены
class Glow extends UnrealBloomPass {
  constructor(...a) { super(...a); this.materialHighPassFilter.fragmentShader = HIGH; }
  make(r, tex) {
    const Q = this.fsQuad, go = (m, t) => { Q.material = m; r.setRenderTarget(t); Q.render(r); };
    this.highPassUniforms.tDiffuse.value = tex; this.highPassUniforms.luminosityThreshold.value = this.threshold; go(this.materialHighPassFilter, this.renderTargetBright); let inp = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) { const m = this.separableBlurMaterials[i], u = m.uniforms; u.colorTexture.value = inp.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; go(m, this.renderTargetsHorizontal[i]); u.colorTexture.value = this.renderTargetsHorizontal[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY; go(m, this.renderTargetsVertical[i]); inp = this.renderTargetsVertical[i]; }
    const u = this.compositeMaterial.uniforms; u.bloomStrength.value = this.strength; u.bloomRadius.value = this.radius; u.bloomTintColors.value = this.bloomTintColors; go(this.compositeMaterial, this.renderTargetsHorizontal[0]); return this.renderTargetsHorizontal[0].texture;
  }
}

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.view = { scene, camera }; this.w = this.h = 4; this.pr = 1;
    this.renderTarget1 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    const o = { depthBuffer: false, type: THREE.UnsignedByteType }; this.ldr = new THREE.WebGLRenderTarget(4, 4, o); this.str = new THREE.WebGLRenderTarget(4, 4, o);
    this.bloom = new Glow(new THREE.Vector2(256, 256), 0.6, 0.5, 0.9); this.quad = new FullScreenQuad(null);
    this.tone = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, toneMappingExposure: { value: 1 }, uT: { value: 0 } }, vertexShader: VS3,
      fragmentShader: `precision highp float; precision highp int; uniform highp sampler2D tDiffuse, tBloom; uniform float uT;
        #include <tonemapping_pars_fragment>
        #include <colorspace_pars_fragment>
        in vec2 vUv; out vec4 oC; ${OK}
        void main() { vec4 b = texture(tBloom, vUv); vec3 c = texture(tDiffuse, vUv).rgb;
          if (bad(c)) { vec2 e = 1.0 / vec2(textureSize(tDiffuse, 0)); vec3 s = vec3(0.0); float n = 0.0; for (int i = 0; i < 16; i++) { float a = float(i) * 0.7854; vec3 q = texture(tDiffuse, vUv + vec2(cos(a), sin(a)) * e * (i < 8 ? 2.0 : 5.0)).rgb; if (!bad(q)) { s += min(q, vec3(4.0)); n += 1.0; } } c = n > 0.0 ? s / n : vec3(0.0); }
          c = max(c, vec3(0.0)) + b.rgb * b.a; c = ACESFilmicToneMapping(c); c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
          oC = vec4(c + (fract(sin(dot(gl_FragCoord.xy + uT, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0); }` });   // лёгкий шум вместо полос на плавном небе
    // анаморфные полосы от ярких точек: они и так размыты вбок, поэтому считаются в четверть размера
    this.streak = new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
      fragmentShader: `precision highp float; uniform sampler2D tDiffuse; varying vec2 vUv; float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        void main() { float st = 0.0; for (int i = 1; i <= 10; i++) { float o = float(i) * 0.011, w = 1.0 - float(i) / 11.0; st += (max(lum(texture2D(tDiffuse, vUv + vec2(o, 0.0)).rgb) - 0.82, 0.0) + max(lum(texture2D(tDiffuse, vUv - vec2(o, 0.0)).rgb) - 0.82, 0.0)) * w; } gl_FragColor = vec4(vec3(st / 2.0), 1.0); }` });
    this.grade = null;
  }
  setSamples(n) { const r = this.renderTarget1; if (r.samples !== n) { r.samples = n; r.dispose(); } }
  setSize(w, h, pr) {
    const a = Math.max(2, Math.round(w * pr)), b = Math.max(2, Math.round(h * pr)); if (a === this.w && b === this.h) return; this.w = a; this.h = b;
    this.renderTarget1.setSize(a, b); this.ldr.setSize(a, b); this.str.setSize(Math.max(1, a >> 2), Math.max(1, b >> 2));
    const k = Math.min(1, 1500 / a); this.bloom.setSize(Math.round(a * k), Math.round(b * k));   // свечение размытое: выше 1500 точек по ширине разницы не видно
  }
  render() {
    const r = this.renderer, Q = this.quad, G = this.grade, go = (m, t) => { Q.material = m; r.setRenderTarget(t); Q.render(r); };
    r.setRenderTarget(this.renderTarget1); r.clear(); r.render(this.view.scene, this.view.camera);
    const ac = r.autoClear; r.autoClear = false;
    const T = this.tone.uniforms; T.tBloom.value = this.bloom.make(r, this.renderTarget1.texture); T.tDiffuse.value = this.renderTarget1.texture; T.toneMappingExposure.value = r.toneMappingExposure; T.uT.value = (T.uT.value + 1.37) % 97; go(this.tone, this.ldr);
    if (G.uniforms.uStreak.value > 0.01) { this.streak.uniforms.tDiffuse.value = this.ldr.texture; go(this.streak, this.str); }
    G.uniforms.tDiffuse.value = this.ldr.texture; G.uniforms.tStreak.value = this.str.texture; go(G, null); r.autoClear = ac;
  }
}
