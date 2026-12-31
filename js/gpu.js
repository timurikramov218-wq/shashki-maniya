// Дешевле каждая точка экрана — картинка та же. Правит общие куски шейдеров three.js; подключается раньше всех материалов.
import * as THREE from 'three';
const C = THREE.ShaderChunk, fix = (k, a, b) => { if (!C[k].includes(a)) { console.warn('gpu: нет строки', k); return; } C[k] = C[k].split(a).join(b); };
// 1) выключенные лампы (днём фары и салон светят с силой ноль) раньше считались в каждой точке целиком, как включённые
{ const k = 'lights_fragment_begin', q = C[k], i = q.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), R = 'RE_Direct( directLight,'; if (i > 0 && q.includes(R)) C[k] = q.slice(0, i).split(R).join('if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.0002 ) ' + R) + q.slice(i); else console.warn('gpu: лампы'); }
// 2) мягкая тень: сперва шесть проб — углы пятна и его середина. Все на свету или все в тени — ответ готов; полный расчёт (16 проб) — только на самой кромке
fix('shadowmap_pars_fragment', 'uv -= f * texelSize;', `uv -= f * texelSize;
			float q6 = texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + 2.0 * texelSize, shadowCoord.z ) + texture2DCompare( shadowMap, uv, shadowCoord.z ) + texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z );
			if ( q6 < 0.5 ) return 0.0; if ( q6 > 5.5 ) return 1.0;`);
// 3) отражение неба на шершавом (асфальт, трава, штукатурка, листва) — это размытое небо, а его цвет уже посчитан для рассеянного света: второй раз не считаем
fix('lights_fragment_maps', 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV ) && defined( RE_IndirectDiffuse )
		if ( material.roughness > 0.8 ) radiance += iblIrradiance * RECIPROCAL_PI; else
		#endif
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`);
// 4) чёткость картинок под острым углом: на Retina-экране 3 проб хватает, 16 — это впятеро больше работы на каждую точку дороги
export const ANISO = matchMedia('(pointer: coarse)').matches ? 3 : 8;
export function capAniso(renderer) { const c = renderer.capabilities, f = c.getMaxAnisotropy; c.getMaxAnisotropy = () => Math.min(ANISO, f.call(c)); }
// 5) листва. Карточки листьев лежат десятками друг за другом, и видеокарта полностью (свет, тени, рельеф) считала каждый слой, хотя виден один верхний: на iPad это самое тяжёлое.
// Теперь сначала дешёвый проход — одна картинка на точку — отмечает, какой лист ближе всех, а полный расчёт идёт только для него. Кадр получается тот же.
export const LEAF = { on: true, n: 0 };
export function leafPass(renderer) {
  const f = renderer.renderBufferDirect, P = renderer.properties, M = new WeakMap(), Q = [];
  const need = (m, o) => m.isMeshStandardMaterial && !m.transparent && (m.alphaToCoverage || m.alphaTest > 0) && m.depthWrite && m.colorWrite && (o.isInstancedMesh ? o.count > 0 : o.geometry.index?.count > 6000) && !o.isSkinnedMesh;
  const make = (m, o) => { const p = m.clone(); p.name = 'лист'; p.colorWrite = false; p.polygonOffset = true; p.polygonOffsetFactor = 0.5; p.polygonOffsetUnits = 2; p.defines = { ...m.defines };
    p.onBeforeCompile = (sh, r) => { m.onBeforeCompile(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <alphahash_fragment>', '#include <alphahash_fragment>\n if (true) { gl_FragColor = vec4(0.0, 0.0, 0.0, diffuseColor.a); return; }'); };
    p.customProgramCacheKey = () => 'лист' + m.customProgramCacheKey(); m.addEventListener('dispose', () => p.dispose()); const e = { p, ok: false }; M.set(m, e); Q.push([o, e]); return e; };
  renderer.renderBufferDirect = function (cam, sc, g, m, o, gr) {
    if (!LEAF.on || !need(m, o)) return f.call(this, cam, sc, g, m, o, gr); const e = M.get(m) || make(m, o); if (!e.ok) return f.call(this, cam, sc, g, m, o, gr);
    const p = e.p; p.map = m.map; p.alphaTest = m.alphaTest; p.side = m.side; LEAF.n++; f.call(this, cam, sc, g, p, o, gr); m.depthWrite = false; try { f.call(this, cam, sc, g, m, o, gr); } finally { m.depthWrite = true; }
  };
  // листва — после домов и земли: то, что за домом, отбрасывается сразу
  const leafy = m => !m.transparent && (m.alphaToCoverage || m.alphaTest > 0) ? 1 : 0; renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || leafy(a.material) - leafy(b.material) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
  // шейдер дешёвого прохода собирается в фоне; пока не готов — рисуем по-старому, без рывка
  let busy = 0; return compile => { if (busy || !Q.length) return; const [o, e] = Q.shift(), t = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, e.p, 1) : new THREE.Mesh(o.geometry, e.p); if (o.instanceColor) t.instanceColor = o.instanceColor; t.receiveShadow = o.receiveShadow; busy = 1; const done = ok => { busy = 0; e.ok = ok; t.dispose?.(); };
    Promise.resolve(compile(t)).then(() => done(true), () => done(false)); };
}
// 6) двустороннее стекло three.js рисует в два захода и каждый раз заново собирает настройки шейдера: 50 пустых сборок на кадр. Для наклеек и простых стёкол хватает одного захода, стёкла машин в два захода рисует variants()
const two = m => m.isMeshPhysicalMaterial && m.transparent && m.side === THREE.DoubleSide;
Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', { configurable: true, get() { return true; }, set() {} });
// 7) один материал бывает и у штучных предметов, и у размноженных (в тенях — вообще один на всех). three.js помнит для материала только одну настройку шейдера и на каждом переключении собирал её заново,
// по 20–40 раз за кадр. Теперь у каждого вида предмета своя запись; сами значения (цвет, картинки, время) общие
export const VAR = { on: true, n: 0 };
export function variants(renderer) {
  const P = renderer.properties, get = P.get, R = new WeakMap(), f = renderer.renderBufferDirect; let cur = null, rec = null;
  P.get = x => x === cur ? rec : get(x);
  const pick = (m, k) => { let v = R.get(m); if (!v) R.set(m, v = new Map()); let r = v.get(k); if (!r) { const a = get(m); r = {}; Object.defineProperty(r, 'uniforms', { get: () => a.uniforms, set: u => { a.uniforms = u; } }); v.set(k, r); VAR.n++; m.addEventListener('dispose', () => R.delete(m)); } return r; };
  const draw = (self, cam, sc, g, m, o, gr, side) => { const A = g.attributes, k = !VAR.on ? 0 : (o.isInstancedMesh ? o.instanceColor ? 2 : 1 : 0) + (o.isSkinnedMesh ? 4 : 0) + (m.vertexColors && A.color?.itemSize === 4 ? 8 : 0) + (A.tangent ? 16 : 0) + side * 32; if (!k) return f.call(self, cam, sc, g, m, o, gr); const c0 = cur, r0 = rec; rec = pick(m, k); cur = m; try { return f.call(self, cam, sc, g, m, o, gr); } finally { cur = c0; rec = r0; } };
  renderer.renderBufferDirect = function (cam, sc, g, m, o, gr) {
    if (!two(m)) return draw(this, cam, sc, g, m, o, gr, 0); m.side = THREE.BackSide; try { draw(this, cam, sc, g, m, o, gr, 1); m.side = THREE.FrontSide; draw(this, cam, sc, g, m, o, gr, 2); } finally { m.side = THREE.DoubleSide; }
  };
}
