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
