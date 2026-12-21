// Море Сольмары: отражающая вода (Reflector) с картой глубины — у берега бирюзовая и прозрачная, пена у кромки,
// вдали тёмно-синяя; рябь из нескольких слоёв, блик солнца. Отражение считается только когда камера у моря.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { TEX } from '../textures.js';
import { HALF, SEA_Y, coastZ } from './map.js';
import { gH } from './terrain.js';

export function buildSea(W, renderer) {
  const Z1 = -1950, x0 = -HALF, z0 = -HALF, bw = 2 * HALF, bd = Z1 + HALF;          // карта глубины: вся ширина, от южного края до самого северного берега
  const PW = 2 * HALF + 20000, PD = 12000 + Z1 + HALF, cz = Z1 - PD / 2;            // сама вода — до горизонта
  const NX = 1024, NZ = 256, dep = new Uint8Array(NX * NZ * 4);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = x0 + (i + 0.5) / NX * bw, z = z0 + (j + 0.5) / NZ * bd, d = Math.max(0, Math.min(30, SEA_Y - gH(W, x, z))), k = (j * NX + i) * 4;
    dep[k] = Math.round(Math.sqrt(d / 30) * 255); dep[k + 3] = 255; }
  const dt = new THREE.DataTexture(dep, NX, NZ); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true;
  const U = THREE.UniformsUtils;
  const shader = { name: 'SeaWater',
    uniforms: U.merge([THREE.UniformsLib.fog, { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tNorm: { value: null }, tDepth: { value: null }, uBox: { value: new THREE.Vector4(x0, z0, bw, bd) },
      uT: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.5, 0.55, 0.6) }, uSunI: { value: 1 },
      uDeep: { value: new THREE.Color(0x04314f) }, uShallow: { value: new THREE.Color(0x2fb3b0) }, uRefl: { value: 1 }, uSky: { value: new THREE.Color(0xb8cfe4) }, uRain: { value: 0 } }]),
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
      #include <fog_pars_vertex>
      void main() { vUv = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D tDiffuse, tNorm, tDepth; uniform vec4 uBox; uniform float uT, uSunI, uRefl, uRain; uniform vec3 uSunDir, uSunC, uAmb, uDeep, uShallow, uSky; uniform vec3 color;
      varying vec4 vUv; varying vec3 vW;
      #include <fog_pars_fragment>
      vec2 wv(vec2 p, float s, vec2 v) { return texture2D(tNorm, p * s + uT * v).xy * 2.0 - 1.0; }
      void main() {
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        vec2 p = vW.xz;
        vec2 s = wv(p, 0.011, vec2(0.0032, 0.0047)) * 0.4 + wv(p, 0.029, vec2(-0.0041, 0.0062)) * 0.33 + wv(p, 0.083, vec2(0.0088, -0.0049)) * 0.22 + wv(p, 0.27, vec2(-0.013, -0.01)) * 0.14;
        s += wv(p, 0.9, vec2(0.02, 0.03)) * 0.25 * uRain;
        float near = 1.0 - smoothstep(60.0, 1600.0, dist);
        float amp = 0.06 + 0.22 * near + 0.1 * uRain;
        vec3 N = normalize(vec3(s.x * amp, 1.0, s.y * amp));
        vec2 dq = (p - uBox.xy) / uBox.zw; float dp = 30.0;
        if (dq.x > 0.0 && dq.x < 1.0 && dq.y > 0.0 && dq.y < 1.0) { dp = texture2D(tDepth, dq).r; dp = dp * dp * 30.0; }
        float cosV = max(dot(N, V), 0.0), F = 0.02 + 0.98 * pow(1.0 - cosV, 5.0);
        vec2 ruv = vUv.xy / vUv.w + N.xz * (0.045 * near + 0.006);
        vec3 refl = texture2D(tDiffuse, ruv).rgb;
        vec3 lit = uAmb + uSunC * uSunI * max(uSunDir.y, 0.0) * 0.55;
        vec3 body = mix(uShallow, uDeep, 1.0 - exp(-dp * 0.16)) * lit;
        body += uShallow * uSunC * uSunI * 0.07 * pow(max(dot(V, -uSunDir) * 0.5 + 0.5, 0.0), 3.0) * (0.5 + 0.5 * s.x);
        vec3 col = mix(body, refl * uRefl + uSky * (1.0 - uRefl), F);
        vec3 H = normalize(uSunDir + V); float nh = max(dot(N, H), 0.0);
        col += uSunC * uSunI * (pow(nh, 900.0) * 6.0 + pow(nh, 120.0) * 0.25) * step(0.0, uSunDir.y) * (1.0 - uRain * 0.8);
        // пена у кромки: полосы набегают волной
        float fn = texture2D(tNorm, p * 0.33 + vec2(uT * 0.01, 0.0)).z, foam = (1.0 - smoothstep(0.02, 0.22, dp)) * smoothstep(0.58, 0.9, fn + 0.25 * sin(uT * 0.8 - dp * 18.0)) * 0.6;
        col = mix(col, lit * 0.95, foam);
        float a = max(0.45 + 0.55 * smoothstep(0.0, 2.6, dp) + F * 0.1, foam);
        gl_FragColor = vec4(col, clamp(a + 0.05, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` };
  const q = renderer ? Math.min(768, Math.max(384, Math.round(renderer.domElement.width * 0.38))) : 640;
  const w = new Reflector(new THREE.PlaneGeometry(PW, PD), { shader, textureWidth: q, textureHeight: Math.round(q * 0.6), clipBias: 0.002, multisample: 0 });
  w.rotation.x = -Math.PI / 2; w.position.set(0, SEA_Y, cz);
  const m = w.material; m.fog = true; m.transparent = true; m.depthWrite = false;
  if (TEX.noiseN) TEX.noiseN.wrapS = TEX.noiseN.wrapT = THREE.RepeatWrapping;
  m.uniforms.tNorm.value = TEX.noiseN; m.uniforms.tDepth.value = dt;
  // отражение — только когда камера над водой и недалеко от берега (вдали — вода цвета глубины и неба)
  const draw = w.onBeforeRender;
  w.onBeforeRender = (r, sc, cam) => { const u = m.uniforms.uRefl, on = cam.position.y > SEA_Y + 0.2 && W.reflOn && (cam.position.z < coastZ(cam.position.x) + 900 || W.mapOn);
    u.value = on ? 1 : 0; if (!on) return;
    // в отражении — рельеф, дороги, дома и пальмы; деревья, кусты и отбойники не рисуем (дорого, а в ряби не видно)
    const hid = []; for (const o of W.reflHide || []) if (o.visible) { o.visible = false; hid.push(o); }
    draw(r, sc, cam); for (const o of hid) o.visible = true; };
  w.renderOrder = 2; W.reflOn = true; W.sea3 = w; W.group.add(w);
}
export function waterSync(W, t, sunDir, sunC, sunI, amb, fogC, rain) {
  const u = W.sea3?.material.uniforms; if (!u) return;
  u.uT.value = t; u.uSunDir.value.copy(sunDir); u.uSunC.value.copy(sunC); u.uSunI.value = sunI / 3; u.uAmb.value.copy(amb); if (fogC) u.uSky.value.copy(fogC); u.uRain.value = rain || 0;
}
