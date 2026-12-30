// Конструктор карты — предметы: дорожные знаки, таблички со своим текстом, дорожное и городское оборудование, машины,
// готовые модели зданий и природы. Всё рисуется экземплярами (одна модель — сколько угодно копий), мелочь вдали не
// рисуется. Модели предметов (models/w_*.glb, trackkit) качаются, когда понадобились; общие наборы игры — при запуске.
import { roadPad } from '../roadtex.js';
import * as THREE from 'three';
import { real, NOISE } from './real.js';
import { fogHook } from '../sky.js';
import { leaves, PETAL } from './leaf.js';
import { isLamp, lampLod } from './lamplod.js';
import { lighter, welded, blocky, tris, seen, shut, turned, turn, shadowFirst, shadowOnly, setShadow, part, hull, SHM } from './lod.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MODELS, MODEL_ERR, loadModels, prefetchModel, buildNPC } from '../cars.js';
import { TEX, PHOTO } from '../textures.js';
import { SIGNS, signParts } from './signs.js';
import { FIELDS, fieldOf, fieldSample } from './fields.js';
import { more } from './more.js';
import { sea } from './sea.js';
import { live, glow, LIVE } from './anim.js';
import { HOUSES, regroup } from './houses.js';
import { villa, Lots } from './villa.js';
import { azs } from './azs.js';
import { look } from './look.js';
import { park } from './park.js';
import { clamp } from './common.js';
import { PHONE, leanGeo } from '../mem.js';

export const CATS = [['sign', 'Знаки'], ['plate', 'Таблички'], ['road', 'Дорога'], ['city', 'Город'], ['field', 'Поля'], ['farm', 'Ферма'], ['car', 'Машины'], ['park', 'Парк'], ['rest', 'Отдых'], ['resort', 'Курорт'], ['sport', 'Спорт и детям'], ['ind', 'Стройка и завод'], ['water', 'На воде']];
const car = (n, id, pt) => ({ n, c: 'car', src: 'npc:' + id, side: 'car', ...(pt ? { pt } : {}) });
// краска светлых машин: у каждой свой цвет (вариант), красится только светлый кузов — стёкла, фары и резина остаются как есть
// рамы велосипедов: первая — как у модели, остальные — во сколько раз отличаются от неё
const BIKE = [0x63c9b0, 0x1d2024, 0xb4232b, 0xece9e0, 0x1f4a94, 0xe2761b, 0x8d9ba4, 0xe0b62a].map(c => new THREE.Color(c)).map((c, i, L) => new THREE.Color(c.r / L[0].r, c.g / L[0].g, c.b / L[0].b)).map((c, i) => i ? c : c.setRGB(1, 1, 1));
export const PAINT = [[1, 1, 1], [0.56, 0.58, 0.6], [0.13, 0.14, 0.16], [0.034, 0.035, 0.04], [0.06, 0.15, 0.42], [0.4, 0.028, 0.035], [0.045, 0.17, 0.16], [0.74, 0.6, 0.42]].map(c => new THREE.Color(...c));
const painted = new Map(), paintMat = m => { let q = painted.get(m); if (!q) { q = m.clone(); q.userData = { ...m.userData }; const f = m.onBeforeCompile, ck = m.customProgramCacheKey; q.onBeforeCompile = (sh, r) => { f.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR\n { vec3 q = diffuseColor.rgb; float a = max(q.r, max(q.g, q.b)), b = min(q.r, min(q.g, q.b)); diffuseColor.rgb = mix(q, q * vColor.rgb, smoothstep(0.07, 0.2, a) * (1.0 - smoothstep(0.16, 0.4, (a - b) / max(a, 0.01)))); }\n#endif'); }; q.customProgramCacheKey = () => ck.call(m) + '|paint'; painted.set(m, q); } return q; };
// n — название, c — раздел (bld и nat — в палитрах «Здания» и «Природа»), src — модель (или список вариантов), rot — разворот
// модели фасадом к +z, side — как встать у дороги: sign — справа лицом к водителям, car — по полосе, along — вдоль, cross — поперёк
// на всю ширину, over — рамка над дорогой, face — лицом к дороге; txt — текст по умолчанию, w — [мин, макс, обычно, шаг]
export const PROP = {
  // таблички
  p_street: { n: 'Название улицы', c: 'plate', make: 'street', txt: 'ул. Морская', v: 3, side: 'sign' },
  p_town: { n: 'Начало города', c: 'plate', make: 'town', txt: 'Сольмара', v: 3, vn: ['въезд', 'выезд', 'синяя'], side: 'sign' },
  p_dir: { n: 'Указатель', c: 'plate', make: 'dir', txt: 'Центр', v: 6, side: 'sign' },
  p_gantry: { n: 'Рамка над дорогой', c: 'plate', make: 'gantry', txt: 'Центр ↑|Аэропорт ↗', v: 2, side: 'over', w: [8, 44, 16, 2] },
  p_led: { n: 'Электронное табло', c: 'plate', make: 'led', txt: 'ПРОБКА 2 КМ', side: 'over', w: [8, 44, 16, 2] },
  p_board: { n: 'Рекламный щит', c: 'plate', make: 'board', txt: 'ШАШКИ МАНИЯ', v: 5, side: 'sign', off: 4 },
  p_wood: { n: 'Деревянная табличка', c: 'plate', make: 'wood', txt: 'Смотровая площадка', side: 'sign' },
  p_shop: { n: 'Вывеска на стойке', c: 'plate', make: 'pylon', txt: 'КАФЕ', v: 5, side: 'sign', off: 2 },
  p_num: { n: 'Километровый столб', c: 'plate', make: 'km', txt: '12', side: 'sign' },
  p_chev: { n: 'Стрелки на повороте', c: 'plate', make: 'chev', v: 2, vn: ['направо', 'налево'], side: 'sign' },
  // дорога
  d_tlight: { n: 'Светофор над дорогой', c: 'road', src: 'prop:tlight', side: 'sign' },
  d_plight: { n: 'Светофор на столбе', c: 'road', src: 'prop:plight', side: 'sign' },
  d_lamp1: { n: 'Фонарь', c: 'road', src: 'prop:lamp1', side: 'face', sc: [0.7, 1.5, 1] },
  d_lampM: { n: 'Фонарь с двойной дугой', c: 'road', src: 'prop:lampM', side: 'face', sc: [0.6, 1.3, 1] },
  d_lamp: { n: 'Фонарь двойной', c: 'road', src: 'prop:lamp', side: 'face' },
  d_cone: { n: 'Конус', c: 'road', src: 'wkit:cone' },
  d_block: { n: 'Бетонный блок', c: 'road', src: ['prop:block0', 'prop:block1', 'prop:block2', 'prop:block3', 'prop:block4'], side: 'along' },
  d_barr: { n: 'Бетонный отбойник', c: 'road', src: 'wkit:barrierA', side: 'along' },
  d_jersey: { n: 'Отбойник с сеткой', c: 'road', src: 'prop:jersey', side: 'along' },
  d_rail: { n: 'Металлический отбойник', c: 'road', make: 'rail', side: 'along' },
  d_work: { n: 'Ограждение работ', c: 'road', make: 'work', side: 'cross1' },
  d_bump: { n: 'Лежачий полицейский', c: 'road', make: 'bump', side: 'cross', w: [3, 30, 7, 1] },
  d_gate: { n: 'Шлагбаум', c: 'road', make: 'gate', side: 'sign' },
  d_cam: { n: 'Камера скорости', c: 'road', make: 'cam', side: 'sign' },
  d_boll: { n: 'Столбик', c: 'road', make: 'boll' },
  d_tyres: { n: 'Стена из шин', c: 'road', src: 'trackkit:tyres', side: 'along' },
  d_tecpro: { n: 'Блок безопасности', c: 'road', src: 'trackkit:tecpro', side: 'along' },
  d_fence: { n: 'Высокая сетка', c: 'road', src: 'trackkit:fence', side: 'along' },
  d_mast: { n: 'Мачта освещения', c: 'road', src: 'trackkit:mast' },
  d_park: { n: 'Парковка', c: 'road', make: 'park', pad: true, side: 'face', w: [3, 30, 8, 1] },
  // город
  c_stop: { n: 'Остановка', c: 'city', src: 'wkit:busstop', side: 'face' },
  c_bench: { n: 'Скамейка', c: 'city', src: 'wkit:bench', side: 'face' },
  c_lamp: { n: 'Старинный фонарь', c: 'city', src: 'wkit:lamp', side: 'face' },
  c_bin: { n: 'Урна', c: 'city', make: 'bin' },
  c_plant: { n: 'Клумба', c: 'city', make: 'planter', side: 'along' },
  c_kiosk: { n: 'Киоск', c: 'city', make: 'kiosk', txt: 'КОФЕ', v: 4, side: 'face' },
  c_fount: { n: 'Фонтан', c: 'city', make: 'fountain' },
  c_obel: { n: 'Памятник', c: 'city', make: 'obelisk', side: 'face' },
  c_flag: { n: 'Флаг', c: 'city', make: 'flag', v: 6 },
  c_hydr: { n: 'Гидрант', c: 'city', make: 'hydrant' },
  c_fence: { n: 'Деревянный забор', c: 'city', src: 'wkit:fence', rot: Math.PI / 2, side: 'along' },
  c_heli: { n: 'Вертолётная площадка', c: 'city', make: 'heli', pad: true },
  // машины
  m_sedan: car('Седан', 'P_Sedan'), m_sport: car('Спорткар', 'P_Sport'), m_coupe: car('Купе', 'P_Coupe'), m_suv: car('Внедорожник', 'P_Suv'), m_off: car('Джип', 'P_Offroad'), m_hatch: car('Хэтчбек', 'P_Hatch'), m_compact: car('Малыш', 'P_Compact'),
  m_wagon: car('Универсал', 'P_Wagon'), m_mini: car('Минивэн', 'P_Minivan'), m_pick: car('Пикап', 'P_Pickup'), m_ceed: car('Хэтчбек 2', 'Kia_Ceed', 1), m_octa: car('Лифтбек', 'Skoda_Octavia', 1), m_bmw4: car('Купе 2', 'Bmw4', 1), m_e150: car('Фургон', 'Ford_E150', 1), m_spri: car('Фургон большой', 'Mb_Sprinter', 1), m_f150: car('Пикап большой', 'Ford_F150', 1), m_cruze: car('Седан 2', 'Cruze'), m_golf: car('Хэтчбек 3', 'Golf7'), m_maz3: car('Седан 3', 'Mazda3'), m_maz2: car('Малыш 2', 'Mazda2'), m_clio: car('Хэтчбек 4', 'Clio'), m_free: car('Внедорожник 2', 'Freelander'), m_excu: car('Внедорожник большой', 'Ford_Excursion'), m_chev: car('Пикап 2', 'Chevy'), m_amar: car('Пикап 3', 'Vw_Amorak'), m_tran: car('Фургончик', 'Ford_Transit'), m_taxi: car('Такси', 'C_Taxi'), m_police: car('Полиция', 'C_Police'), m_amb: car('Скорая', 'C_Ambulance'), m_fire: car('Пожарная', 'C_Firetruck'),
  m_bus: car('Автобус', 'C_Citybus'), m_school: car('Школьный автобус', 'C_Schoolbus'), m_garb: car('Мусоровоз', 'C_Garbage'), m_tow: car('Эвакуатор', 'C_Towtruck'), m_post: car('Почта', 'C_Postvan'), m_serv: car('Аварийная служба', 'C_Service'), m_semi: car('Фура', 'Scania'),
  // отдых
  r_picnic: { n: 'Стол для пикника', c: 'rest', src: 'wkit:picnic' }, r_terr: { n: 'Столик кафе', c: 'rest', src: 'wkit:terrace' }, r_umb: { n: 'Зонт', c: 'rest', make: 'umbrella', v: 5 }, r_tent: { n: 'Палатка', c: 'rest', make: 'tent', v: 4 },
  r_fire: { n: 'Кострище', c: 'rest', src: 'wkit:firepit' }, r_barrel: { n: 'Бочка', c: 'rest', src: 'wkit:barrel' }, r_crate: { n: 'Ящик', c: 'rest', src: 'wkit:crate' }, r_ring: { n: 'Спасательный круг', c: 'rest', src: 'wkit:lifebuoy', water: true },
  r_pier: { n: 'Пирс', c: 'rest', src: 'wkit:pier', water: true, deck: 1.1 }, r_cow: { n: 'Корова', c: 'rest', src: 'wkit:cow' }, r_stand: { n: 'Трибуна', c: 'rest', src: 'trackkit:stand', bld: true }, r_stadium: { n: 'Большая трибуна', c: 'rest', src: 'trackkit:stadium', bld: true },
  // здания-модели
  b_gas: { n: 'Заправка', c: 'off', src: 'wkit:gasstation', bld: true }, b_modern: { n: 'Современная вилла', c: 'bld', src: 'wkit:modern', bld: true }, b_town: { n: 'Старый дом', c: 'bld', src: 'wkit:townhouse', rot: -39 / 57.2958, bld: true }, b_gast: { n: 'Фахверковый дом', c: 'bld', src: 'wkit:gasthaus', rot: -27 / 57.2958, bld: true },
  b_chalet: { n: 'Альпийское шале', c: 'bld', src: 'wkit:chalet', rot: -11 / 57.2958, bld: true }, b_brick: { n: 'Кирпичный дом', c: 'bld', src: 'wkit:house_brick', bld: true }, b_wood: { n: 'Деревянный дом', c: 'bld', src: 'wkit:house_wood', bld: true }, b_barn: { n: 'Амбар', c: 'bld', src: 'wkit:barn', bld: true },
  b_light: { n: 'Маяк', c: 'bld', src: 'wkit:lighthouse', bld: true, water: true }, b_pit: { n: 'Боксы гонщиков', c: 'bld', src: 'trackkit:garage', bld: true },
  b_low: { n: 'Офисный дом', c: 'bld', src: 'bld:lowrise', bld: true }, b_zres: { n: 'Жилой комплекс', c: 'bld', src: 'bld:zres', bld: true }, b_ztow: { n: 'Бизнес-центр', c: 'bld', src: 'bld:ztower', bld: true },
  b_sky1: { n: 'Небоскрёб 1', c: 'bld', src: 'bld:hirise', bld: true }, b_sky2: { n: 'Небоскрёб 2', c: 'bld', src: 'bld:singapore', bld: true }, b_sky3: { n: 'Небоскрёб 3', c: 'bld', src: 'bld:atlanta', bld: true }, b_sky4: { n: 'Небоскрёб 4', c: 'bld', src: 'bld:wtc3', bld: true }, b_sky5: { n: 'Небоскрёб 5', c: 'bld', src: 'bld:boc', bld: true },
  // природа
  n_fir: { n: 'Ель', c: 'nat', src: ['wkit:fir1_m', 'wkit:fir2_m', 'wkit:fir3_m', 'wkit:fir4_m', 'wkit:fir5_m', 'wkit:fir6_m'], rnd: true, sc: [0.4, 1.5, 0.8] },
  n_fir2: { n: 'Ёлочка', c: 'nat', src: ['wkit:fir7', 'wkit:fir8'], rnd: true, sc: [0.4, 1.6, 1] },
  n_leaf: { n: 'Дерево у моря', c: 'nat', src: ['wkit:itree_m', 'wkit:stree_m'], rnd: true, sc: [0.5, 1.6, 1] },
  n_quiver: { n: 'Драконово дерево', c: 'nat', src: 'nature:quiver_tree_02', rnd: true, sc: [1, 7, 3.2] },
  n_dead: { n: 'Сухой ствол', c: 'nat', src: 'nature:dead_tree_trunk_02', rnd: true, sc: [0.5, 2.5, 1] },
  n_stump: { n: 'Пень', c: 'nat', src: 'wkit:stump', rnd: true, sc: [0.6, 2, 1] },
  n_flow: { n: 'Цветы', c: 'nat', src: ['wkit:flowersA', 'wkit:flowersB', 'wkit:yellowA', 'wkit:yellowB'], rnd: true, sc: [0.6, 3, 1.6] },
  n_fern: { n: 'Папоротник', c: 'nat', src: ['wkit:fernA', 'wkit:fernB'], rnd: true, sc: [0.6, 3, 1.4] },
};
{ const s = {}; for (const [k, d] of Object.entries(SIGNS)) s[k] = { n: d.name, c: 'sign', sign: true, side: 'sign', v: d.v, d: d.d, vals: d.vals }; Object.assign(PROP, s); }
const LATE = { trackkit: 'models/trackkit.glb' };
// модели 'wkit:имя' лежат маленькими файлами — по одному на предмет (models/w_<первое имя>.glb): грузится только то, что нужно
export const srcOf = (P, v = 0) => Array.isArray(P.src) ? P.src[v % P.src.length] : P.src;
// общие наборы игры: обычно уже есть, но если при запуске не скачались — догружаются так же
const BASE = Object.fromEntries(['trees', 'nature', 'palm', 'buildings', 'props', 'npc', 'npc2'].map(k => [k, 'models/' + k + '.glb'])), SRCK = { bld: 'buildings', prop: 'props' };
export const kitOf = P => { if (!P.src) return P.kit || null; const [s, n] = srcOf(P).split(':'), k = s === 'npc' ? (/^[PC]_/.test(n) ? 'npc2' : 'npc') : SRCK[s] || s; return LATE[k] || BASE[k] ? k : null; };
export const kitErr = k => MODEL_ERR.get(k) || '';
export const kitReady = P => { const k = kitOf(P); return !k || MODELS.has(k); };
const busy = {};
// (три попытки — внутри loadModels)
export function loadKit(k) {
  return busy[k] || (busy[k] = (async () => { if (!MODELS.has(k)) await loadModels([[k, LATE[k] || BASE[k]]]); if (!MODELS.has(k)) { busy[k] = null; throw new Error('не загрузилось'); } })());
}
// заранее, по одному, скачать всё, что ещё не открывали
export async function prefetchKits() { for (const k in LATE) if (!MODELS.has(k) && !busy[k]) try { await prefetchModel(k, LATE[k]); } catch {} }

// ---------- готовые модели → [[геометрия, материал], …] в метрах, основание в нуле, середина в начале координат ----------
const GF = ['getX', 'getY', 'getZ', 'getW'];
function flatten(node, keep) {
  node.updateWorldMatrix(true, true); const by = new Map();
  node.traverse(o => { if (!o.isMesh || (keep && !keep(o))) return; const g = new THREE.BufferGeometry(), m = o.material;
    const list = ['position', 'normal', 'uv']; if (m.vertexColors) list.push('color');
    for (const k of list) { const a = o.geometry.attributes[k], sz = k === 'uv' ? 2 : 3, n = o.geometry.attributes.position.count, f = new Float32Array(n * sz); if (k === 'color' && !a) f.fill(1); if (a) for (let i = 0; i < n; i++) for (let c = 0; c < sz; c++) f[i * sz + c] = a[GF[c]](i); g.setAttribute(k, new THREE.BufferAttribute(f, sz)); }
    const ix = o.geometry.index; g.setIndex(ix ? Array.from(ix.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(o.matrixWorld); if (o.geometry.attributes.normal) g.normalizeNormals(); else g.computeVertexNormals();
    let L = by.get(m.uuid); if (!L) by.set(m.uuid, L = [m, []]); L[1].push(g); });
  return [...by.values()].map(([m, L]) => [L.length > 1 ? mergeGeometries(L) : L[0], m]);
}
const OWN = new Map(), own = m => { let c = OWN.get(m); if (!c) { c = m.clone(); c.userData = { ...m.userData }; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; OWN.set(m, c); } return c; };   // краска зданий, собранных кодом: своя, чтобы штукатурка не легла на скамейки и фонари
const boxOf = parts => { const b = new THREE.Box3(); for (const [g] of parts) { g.computeBoundingBox(); b.union(g.boundingBox); } return b; };
function wk(parts) { for (const [, m] of parts) if (!m.userData.wk) { m.userData.wk = 1; m.envMapIntensity = 0.55; if (m.userData.glass) { m.transparent = true; m.opacity = 0.35; } if (!m.map && m.color.r > 0.75 && m.color.g > 0.75 && m.color.b > 0.75) m.color.multiplyScalar(0.68);   // белые крыши не слепят
      if (m.map) m.map.anisotropy = 8; if (m.alphaTest > 0 || (m.transparent && !/glass/i.test(m.name))) { m.alphaTest = 0.5; m.transparent = false; m.side = THREE.DoubleSide; } } return parts; }
export const raw = (kit, name) => { const n = MODELS.get(kit)?.getObjectByName(name); return n ? wk(flatten(n)) : null; };   // часть набора как есть, без сдвига к середине
// однотонные части модели (без картинок) — одна часть с цветом в вершинах: вместо пяти вызовов рисования один
function fuse(parts, key) {
  const A = parts.filter(([g, m]) => !m.map && !m.transparent && !m.alphaTest && !m.emissiveMap); if (A.length < 2) return parts; let ro = 0, me = 0, T = 0;
  const L = A.map(([g, m]) => { const q = g.index ? g.toNonIndexed() : g.clone(), n = q.attributes.position.count, c = new Float32Array(n * 3), o = q.attributes.color; for (let i = 0; i < n; i++) { c[i * 3] = m.color.r * (m.vertexColors && o ? o.getX(i) : 1); c[i * 3 + 1] = m.color.g * (m.vertexColors && o ? o.getY(i) : 1); c[i * 3 + 2] = m.color.b * (m.vertexColors && o ? o.getZ(i) : 1); } for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); if (!q.attributes.normal) q.computeVertexNormals(); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); ro += m.roughness * n; me += m.metalness * n; T += n; return q; });
  const g = mergeGeometries(L); if (!g) return parts; return [[g, mat('fuse-' + key, { vertexColors: true, roughness: ro / T, metalness: Math.min(0.35, me / T), side: A.some(([, m]) => m.side === THREE.DoubleSide) ? THREE.DoubleSide : THREE.FrontSide })], ...parts.filter(p => !A.includes(p))];
}
function model(road, src, rot, pt) {
  const [kit, name] = src.split(':'); let parts = null;
  if (kit === 'npc') { const g = buildNPC(name); if (!g) return null; parts = flatten(g, o => o.material.isMeshStandardMaterial); if (pt) parts = parts.map(([g, m]) => [g, paintMat(m)]); }
  else if (kit === 'prop') parts = road.propKit()?.[name]?.parts.map(([g, m]) => [g.clone(), m]);
  else if (kit === 'bld') { const K = road.bldKit()?.[name]; parts = K && (K.lo || K.hi).map(([g, m]) => [g.clone(), m]); }
  else { const n = MODELS.get(kit)?.getObjectByName(name); if (!n) return null; parts = flatten(n);
    wk(parts); }
  if (!parts || !parts.length) return null;
  if (rot) for (const [g] of parts) g.rotateY(rot);
  if (name === 'tlight' || name === 'lamp1' || name === 'lampM') return parts;   // стойка в начале координат, стрела над дорогой
  const b = boxOf(parts), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2; for (const [g] of parts) g.translate(-cx, -b.min.y, -cz);
  return parts;
}

// ---------- предметы, собранные кодом ----------
const MT = {};
const mat = (k, o) => MT[k] || (MT[k] = new THREE.MeshStandardMaterial(o));
const asphM = () => MT.asph || (MT.asph = roadPad(new THREE.MeshStandardMaterial(), 1.15));
// у предметов одного цвета нет картинки, и вблизи они выглядели пластмассовыми: добавлены потёртости, разводы и пыль у земли
const VC = () => { const old = MT.vc, m = mat('vc', { vertexColors: true, roughness: 0.7, metalness: 0.05 }); if (!old) { m.onBeforeCompile = sh => { fogHook(sh);
  sh.vertexShader = 'varying vec3 vPl, vPn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPl = position; vPn = normal;');
  sh.fragmentShader = 'varying vec3 vPl, vPn; float pWear = 0.5;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { vec3 a = abs(vPn); vec2 q = a.y > a.x && a.y > a.z ? vPl.xz : a.x > a.z ? vPl.zy : vPl.xy; float df = 1.0 - smoothstep(12.0, 45.0, length(vViewPosition)), n1 = rN(q * 2.3 + 1.7), n2 = rN(q * vec2(17.0, 6.0) + 9.1), n3 = rN(q * 71.0); pWear = mix(0.5, n1 * 0.5 + n2 * 0.3 + n3 * 0.2, df);
      diffuseColor.rgb *= 1.0 + (pWear - 0.5) * 0.42; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.6, 0.52), exp(-max(vPl.y, 0.0) * 4.0) * (0.35 + 0.4 * n1) * (1.0 - a.y * 0.6)); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (pWear - 0.5) * 0.5, 0.2, 1.0);'); }; m.customProgramCacheKey = () => 'vc-wear'; m.userData.wear = 1; } return m; };
const CCC = new THREE.Color();
class Kit {
  constructor() { this.L = []; }
  add(g, c) { CCC.setHex(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = CCC.r; a[i * 3 + 1] = CCC.g; a[i * 3 + 2] = CCC.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i)); this.L.push(g); return g; }
  box(w, h, d, x, y, z, c, ry = 0, rx = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return this.add(g.translate(x, y, z), c); }
  cyl(r0, r1, h, x, y, z, c, s = 14) { return this.add(new THREE.CylinderGeometry(r1, r0, h, s).translate(x, y + h / 2, z), c); }   // снизу вверх от y
  rod(r, ax, ay, az, bx, by, bz, c, s = 8) { const a = new THREE.Vector3(ax, ay, az), d = new THREE.Vector3(bx, by, bz).sub(a), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, s).translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.add(g.translate(ax, ay, az), c); }
  out() { return [mergeGeometries(this.L), VC()]; }
}
const blink = m => { if (!m.userData.bl) { m.userData.bl = 1; LIVE.push(t => { m.emissiveIntensity = t * 1.4 % 1 < 0.5 ? 3 : 0.1; }); } return m; };
const FONT = (px, w = 700) => `${w} ${px}px "Arial Narrow", Arial, "Helvetica Neue", sans-serif`;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
// строка по центру, ужимается под ширину; длинная — в две строки
function fit(g, s, x, y, w, h, c, wt = 700) {
  g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; let L = [s]; g.font = FONT(100, wt);
  if (g.measureText(s).width / 100 * h * 0.72 > w * 1.35 && s.includes(' ')) { const W = s.split(' '); let best = 1e9; for (let i = 1; i < W.length; i++) { const a = W.slice(0, i).join(' '), b = W.slice(i).join(' '), m = Math.max(g.measureText(a).width, g.measureText(b).width); if (m < best) { best = m; L = [a, b]; } } }
  const wm = Math.max(...L.map(q => g.measureText(q).width)) / 100, px = Math.min(h * (L.length > 1 ? 0.42 : 0.72), w / Math.max(0.1, wm)); g.font = FONT(px, wt); L.forEach((q, i) => g.fillText(q, x, y + (i - (L.length - 1) / 2) * px * 1.08 + px * 0.05));
}
// строка со стрелкой («← Центр, Озеро»): крупная стрелка сбоку, места — друг под другом
const ARW = { '←': Math.PI, '↑': -Math.PI / 2, '→': 0, '↗': -Math.PI / 4, '↖': -Math.PI * 0.75, '↘': Math.PI / 4, '↙': Math.PI * 0.75 };
function way(g, s, w, h, c) {
  const k = [...s].find(q => ARW[q] !== undefined); if (!k) return false; const L = s.replace(k, '').split(',').map(q => q.trim()).filter(Boolean).slice(0, 3); if (!L.length) return false; const rt = k === '→' || k === '↗' || k === '↘', a = Math.min(h * 0.62, w * 0.24), ax = rt ? w - h * 0.12 - a / 2 : h * 0.12 + a / 2;
  g.save(); g.translate(ax, h / 2); g.rotate(ARW[k]); g.fillStyle = c; g.beginPath(); for (const [x, y] of [[0.5, 0], [0.02, 0.42], [0.02, 0.15], [-0.5, 0.15], [-0.5, -0.15], [0.02, -0.15], [0.02, -0.42]]) g.lineTo(x * a, y * a); g.closePath(); g.fill(); g.restore();
  const tw = w - a - h * 0.34, n = L.length; g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = FONT(100); const px = Math.min(h * (n > 1 ? 0.8 / n : 0.5), tw / (Math.max(...L.map(q => g.measureText(q).width)) / 100)); g.font = FONT(px); L.forEach((q, i) => g.fillText(q, rt ? h * 0.12 + tw / 2 : w - h * 0.12 - tw / 2, h / 2 + (i - (n - 1) / 2) * px * 1.12 + px * 0.05)); return true;
}
// щит с текстом: лицо к +z, draw(ctx, w, h)
function face(w, h, x, y, z, draw, o = {}) {
  const k = Math.min(512 / Math.max(w, h * 1.0), o.px || 256), c = document.createElement('canvas'); c.width = Math.max(16, Math.round(w * k)); c.height = Math.max(16, Math.round(h * k)); const g = c.getContext('2d'); draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.05, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: o.glow ?? 0.1, alphaTest: o.alpha ? 0.5 : 0 }); m.userData.own = true;
  return [new THREE.PlaneGeometry(w, h).translate(x, y, z), m];
}
const POST = 0x8f9499, DARK = 0x2b2f34;
const SIGNC = [['#0a7a43', '#fff'], ['#0b57a4', '#fff'], ['#f4f5f2', '#15181c']];
const ADS = [['#ffcf1a', '#14161a'], ['#c8102e', '#fff'], ['#101820', '#ffd24a'], ['#0b6e63', '#fff'], ['#f2efe6', '#b3201c']];
const CLOTH = [0xd23a2e, 0x2f6fb5, 0xf0c22e, 0x2f8a57, 0xf0ece2];
const MAKE = {
  street(o) { const K = new Kit(), W = Math.min(2.7, Math.max(1.7, String(o.t).length * 0.165)); K.cyl(0.045, 0.045, 2.95, 0, 0, 0, POST); K.box(W, 0.42, 0.04, 0, 2.72, 0, POST); const [bg, fg] = [['#12468a', '#fff'], ['#f5f5f1', '#15181c'], ['#0a6b3c', '#fff']][o.v % 3];
    const d = (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = h * 0.05; rr(g, h * 0.08, h * 0.08, w - h * 0.16, h * 0.84, h * 0.12); g.stroke(); fit(g, o.t, w / 2, h / 2, w * 0.86, h * 0.86, fg); };
    const a = face(W, 0.42, 0, 2.72, 0.022, d), b = [a[0].clone().rotateY(Math.PI), a[1]]; return [K.out(), a, b]; },
  town(o) { const K = new Kit(), v = o.v % 3; for (const x of [-0.95, 0.95]) K.cyl(0.05, 0.05, 2.9, x, 0, -0.05, POST); K.box(2.6, 0.8, 0.05, 0, 2.45, 0, POST); const bg = v === 2 ? '#0b57a4' : '#fbfbf8', fg = v === 2 ? '#fff' : '#111418';
    return [K.out(), face(2.6, 0.8, 0, 2.45, 0.028, (g, w, h) => { g.fillStyle = fg; g.fillRect(0, 0, w, h); g.fillStyle = bg; rr(g, h * 0.035, h * 0.035, w - h * 0.07, h * 0.93, h * 0.08); g.fill(); fit(g, o.t, w / 2, h / 2, w * 0.86, h * 0.95, fg); if (v === 1) { g.strokeStyle = '#d0121b'; g.lineWidth = h * 0.12; g.beginPath(); g.moveTo(w * 0.04, h * 0.94); g.lineTo(w * 0.96, h * 0.06); g.stroke(); } })]; },
  dir(o) { const K = new Kit(), [bg, fg] = SIGNC[(o.v >> 1) % 3], lf = o.v & 1; for (const x of [-1, 1]) K.cyl(0.06, 0.06, 3.1, x, 0, -0.07, POST); K.box(3.1, 0.84, 0.05, 0, 2.7, -0.03, POST);
    return [K.out(), face(3.3, 0.9, 0, 2.7, 0.01, (g, w, h) => { if (lf) { g.translate(w, 0); g.scale(-1, 1); } const p = m => { g.beginPath(); g.moveTo(m, m); g.lineTo(w - h * 0.42, m); g.lineTo(w - m * 1.4, h / 2); g.lineTo(w - h * 0.42, h - m); g.lineTo(m, h - m); g.closePath(); }; p(1); g.fillStyle = fg; g.fill(); p(h * 0.05); g.fillStyle = bg; g.fill(); if (lf) { g.translate(w, 0); g.scale(-1, 1); } fit(g, o.t, w / 2 + (lf ? 1 : -1) * h * 0.14, h / 2, w * 0.74, h * 0.92, fg); }, { alpha: true })]; },
  gantry(o, led) { const K = new Kit(), W = o.w / 2, H = 6.1, c = 0x9aa0a5, L = String(o.t).split('|').slice(0, 4), n = L.length, out = []; for (const x of [-W, W]) { K.box(0.34, H + 1.2, 0.34, x, (H + 1.2) / 2, 0, c); K.box(0.8, 0.5, 0.8, x, 0.2, 0, 0xb9b5ac); }
    for (const y of [H, H + 1]) for (const z of [-0.3, 0.3]) K.box(o.w, 0.1, 0.1, 0, y, z, c); const m = Math.round(o.w / 1.6); for (let i = 0; i < m; i++) { const x0 = -W + i * o.w / m, x1 = x0 + o.w / m; K.rod(0.03, x0, i & 1 ? H + 1 : H, 0.3, x1, i & 1 ? H : H + 1, 0.3, c, 5); K.rod(0.03, x0, i & 1 ? H + 1 : H, -0.3, x1, i & 1 ? H : H + 1, -0.3, c, 5); }
    const hw = o.w / 2 - 0.6, pw = Math.min(led ? 9 : 5.4, hw / n - 0.3), ph = led ? 1.5 : /,/.test(o.t) ? 2.4 : 1.9, [bg, fg] = SIGNC[o.v % 2];
    L.forEach((s, i) => { const x = o.w / 4 + (i - (n - 1) / 2) * (pw + 0.3), y = H + 0.55;   // щиты над своей половиной дороги
      K.box(pw, ph, 0.12, x, y, 0.42, led ? 0x15171a : 0x7c8288);
      out.push(face(pw, ph, x, y, 0.49, led ? (g, w, h) => { g.fillStyle = '#07080a'; g.fillRect(0, 0, w, h); fit(g, s.trim(), w / 2, h / 2, w * 0.9, h * 0.8, '#ffb21a', 700); g.fillStyle = 'rgba(0,0,0,0.42)'; for (let a = 0; a < w; a += 5) g.fillRect(a, 0, 1.6, h); for (let a = 0; a < h; a += 5) g.fillRect(0, a, w, 1.6); }
        : (g, w, h) => { g.fillStyle = fg; g.fillRect(0, 0, w, h); g.fillStyle = bg; rr(g, h * 0.03, h * 0.03, w - h * 0.06, h * 0.94, h * 0.08); g.fill(); if (!way(g, s, w, h, fg)) fit(g, s.trim(), w / 2, h / 2, w * 0.86, h * 0.62, fg); }, { glow: led ? 1.6 : 0.12 })); });
    return [K.out(), ...out]; },
  led(o) { return MAKE.gantry(o, true); },
  board(o) { const K = new Kit(), [bg, fg] = ADS[o.v % 5]; K.cyl(0.28, 0.24, 5, 0, 0, -0.25, 0x5d646b); K.box(6.3, 3.3, 0.35, 0, 6.4, -0.2, 0x4a5056); for (const x of [-2.2, 0, 2.2]) K.rod(0.03, x, 4.75, 0, x, 4.7, 0.95, DARK);
    return [K.out(), face(6, 3, 0, 6.4, -0.018, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.globalAlpha = 0.12; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w * 0.42, h); g.fill(); g.globalAlpha = 1; fit(g, o.t, w / 2, h / 2, w * 0.86, h * 0.8, fg, 800); }, { glow: 0.22 })]; },
  wood(o) { const K = new Kit(), w0 = 0x7a5533; for (const x of [-0.8, 0.8]) K.box(0.12, 1.9, 0.12, x, 0.95, -0.08, 0x5e4026); K.box(2.1, 0.7, 0.07, 0, 1.45, 0, w0); K.box(2.3, 0.08, 0.3, 0, 1.94, -0.04, 0x5e4026);
    return [K.out(), face(2.1, 0.7, 0, 1.45, 0.037, (g, w, h) => { g.fillStyle = '#83592f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${i & 1 ? '40,22,8' : '190,140,90'},0.12)`; g.fillRect(0, (i * 37 % 100) / 100 * h, w, 1 + i % 3); } g.fillStyle = 'rgba(30,16,6,0.6)'; g.fillRect(0, h * 0.5, w, 2); if (!way(g, o.t, w, h, '#fbeccb')) fit(g, o.t, w / 2, h / 2, w * 0.88, h * 0.86, '#fbeccb', 700); })]; },
  pylon(o) { const K = new Kit(), [bg, fg] = ADS[o.v % 5]; for (const x of [-0.9, 0.9]) K.box(0.14, 5.4, 0.14, x, 2.7, 0, 0x3a3f45); K.box(2.6, 1.5, 0.3, 0, 4.6, 0, 0x24282d); const a = face(2.5, 1.4, 0, 4.6, 0.155, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); fit(g, o.t, w / 2, h / 2, w * 0.86, h * 0.8, fg, 800); }, { glow: 0.5 }); return [K.out(), a, [a[0].clone().rotateY(Math.PI), a[1]]]; },
  km(o) { const K = new Kit(); K.cyl(0.04, 0.04, 1.75, 0, 0, 0, POST); K.box(0.6, 0.4, 0.03, 0, 1.6, 0, POST); const a = face(0.6, 0.4, 0, 1.6, 0.017, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#0b57a4'; rr(g, h * 0.05, h * 0.05, w - h * 0.1, h * 0.9, h * 0.1); g.fill(); fit(g, o.t, w / 2, h / 2, w * 0.8, h * 1.05, '#fff'); }, { px: 400 }); return [K.out(), a, [a[0].clone().rotateY(Math.PI), a[1]]]; },
  chev(o) { const K = new Kit(); for (const x of [-1, 1]) K.cyl(0.05, 0.05, 1.7, x, 0, -0.06, POST); K.box(2.6, 0.62, 0.05, 0, 1.4, 0, POST);
    return [K.out(), face(2.6, 0.62, 0, 1.4, 0.028, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); if (o.v & 1) { g.translate(w, 0); g.scale(-1, 1); } g.fillStyle = '#d0121b'; for (let i = 0; i < 4; i++) { const x = i * w / 4 + w * 0.02, a = w * 0.12, q = h * 0.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + a, 0); g.lineTo(x + a + q * 0.7, h / 2); g.lineTo(x + a, h); g.lineTo(x, h); g.lineTo(x + q * 0.7, h / 2); g.fill(); } })]; },
  rail() { const K = new Kit(), c = 0xb4bac0; for (const x of [-2, 0, 2]) K.box(0.12, 0.8, 0.14, x * 0.98, 0.36, -0.1, 0x8b9197); for (const [y, z, r] of [[0.68, 0.045, 0.5], [0.6, 0.045, -0.5], [0.5, 0.045, 0.5], [0.42, 0.045, -0.5]]) K.box(4, 0.1, 0.02, 0, y, z, c, 0, r); K.box(4, 0.04, 0.03, 0, 0.55, 0.01, c); return [K.out()]; },
  work() { const K = new Kit(); for (const x of [-0.85, 0.85]) { K.box(0.07, 1.1, 0.07, x, 0.55, 0, 0xd8dade); K.box(0.1, 0.08, 0.7, x, 0.04, 0, DARK); } for (const y of [0.95, 0.55]) for (let i = 0; i < 8; i++) K.box(0.25, 0.22, 0.05, -0.875 + i * 0.25, y, 0.04, i & 1 ? 0xf4f4f0 : 0xd8241f); const l = new THREE.SphereGeometry(0.1, 12, 8).translate(0.85, 1.2, 0); return [K.out(), [l, blink(mat('amber', { color: 0xffa000, emissive: 0xff8a00, emissiveIntensity: 1.6 }))]]; },
  bump(o) { const K = new Kit(), n = Math.max(2, Math.round(o.w / 0.5)); for (let i = 0; i < n; i++) { const x = -o.w / 2 + (i + 0.5) * o.w / n, c = i & 1 ? 0xf2c21a : 0x202225, a = new THREE.CylinderGeometry(1, 1, o.w / n, 16).rotateZ(Math.PI / 2).scale(1, 0.07, 0.3); K.add(a.translate(x, 0, 0), c); } return [K.out()]; },
  // шлагбаум: up 0…3 — насколько поднята стрела (перед машинами поднимается сам)
  gate({ up = 0 }) { const K = new Kit(), A = new Kit(), a = up * 0.47; K.box(0.42, 1.1, 0.36, 0, 0.55, 0, 0xf0b81a); K.box(0.46, 0.08, 0.4, 0, 1.13, 0, DARK); for (let i = 0; i < 10; i++) A.box(0.5, 0.1, 0.06, -0.45 - i * 0.5, 0, 0.21, i & 1 ? 0xf4f4f0 : 0xd8241f); K.box(0.08, 0.95, 0.08, -5.1, 0.47, 0.12, POST); const g = A.out()[0]; g.rotateZ(-a); g.translate(0, 0.95, 0); return [K.out(), [g, VC()]]; },
  cam() { const K = new Kit(); K.cyl(0.09, 0.07, 4.4, 0, 0, 0, 0x6d747a); K.rod(0.05, 0, 4.25, 0, -1.3, 4.35, 0, 0x6d747a); K.box(0.32, 0.3, 0.6, -1.3, 4.25, 0.05, 0xe6e8ea); K.box(0.4, 0.05, 0.75, -1.3, 4.43, 0.08, 0xc9ccd0); K.cyl(0, 0, 0.01, 0, 0, 0, DARK); K.add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 14).rotateX(Math.PI / 2).translate(-1.3, 4.25, 0.37), 0x0c0e11); K.box(0.4, 0.6, 0.25, 0, 1.6, 0.12, 0xd5d8db); return [K.out()]; },
  boll() { const K = new Kit(); K.cyl(0.09, 0.09, 0.95, 0, 0, 0, 0x2d3136); K.cyl(0.095, 0.095, 0.12, 0, 0.72, 0, 0xf2f2ee); K.cyl(0.11, 0.05, 0.06, 0, 0.95, 0, 0x2d3136); return [K.out()]; },
  park(o) { const n = o.w, W = n * 2.7, D = 12, K = new Kit(), y = 0.12; K.box(W + 0.5, 1.6, D + 0.5, 0, y - 0.82, 0, 0xbab5a9); const as = new THREE.BoxGeometry(W, 0.1, D).translate(0, y - 0.045, 0), uv = as.attributes.uv, p = as.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 8, p.getZ(i) / 8);
    const m = new Kit(); for (let i = 0; i <= n; i++) m.box(0.12, 0.02, 5.2, -W / 2 + i * 2.7 + (i === 0 ? 0.1 : i === n ? -0.1 : 0), y + 0.012, -D / 2 + 2.75, 0xf2f2ec); m.box(W, 0.02, 0.12, 0, y + 0.012, -D / 2 + 0.12, 0xf2f2ec);
    return [K.out(), [as, asphM()], m.out()]; },
  heli() { const K = new Kit(), y = 0.14; K.cyl(10.2, 10.2, 1.8, 0, y - 1.82, 0, 0x8b8d8f, 48); K.cyl(9.9, 9.9, 0.04, 0, y - 0.03, 0, 0x45494e, 48); const ring = new THREE.RingGeometry(8.4, 9, 56).rotateX(-Math.PI / 2).translate(0, y + 0.03, 0); K.add(ring, 0xf4f4ee); K.box(0.9, 0.02, 7, -2, y + 0.02, 0, 0xf4f4ee); K.box(0.9, 0.02, 7, 2, y + 0.02, 0, 0xf4f4ee); K.box(4, 0.02, 0.9, 0, y + 0.02, 0, 0xf4f4ee); return [K.out()]; },
  bin() { const K = new Kit(); K.cyl(0.24, 0.27, 0.75, 0, 0.08, 0, 0x2f4a3b); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; K.box(0.05, 0.68, 0.03, Math.sin(a) * 0.275, 0.46, Math.cos(a) * 0.275, 0x24392d, a); } K.cyl(0.3, 0.3, 0.05, 0, 0.83, 0, 0x1c2b23); K.cyl(0.3, 0.12, 0.14, 0, 0.98, 0, 0x1c2b23); for (const s of [-1, 1]) K.cyl(0.02, 0.02, 0.16, s * 0.24, 0.86, 0, 0x1c2b23); return [K.out()]; },
  planter() { const K = new Kit(), s = 0xb9b3a6; K.box(2.4, 0.5, 0.9, 0, 0.25, 0, s); K.box(2.5, 0.08, 0.1, 0, 0.5, 0.45, 0xc6c0b3); K.box(2.5, 0.08, 0.1, 0, 0.5, -0.45, 0xc6c0b3); for (const q of [-1, 1]) K.box(0.1, 0.08, 1, q * 1.2, 0.5, 0, 0xc6c0b3); K.box(2.3, 0.06, 0.8, 0, 0.49, 0, 0x33271c);
    const L = [], F = [['petunia', PETAL.pink], ['petunia', PETAL.white], ['salvia', PETAL.violet], ['petunia', PETAL.red]]; for (let i = 0; i < 5; i++) L.push([-0.92 + i * 0.46, 0.5, Math.sin(i * 2.1) * 0.05, 1.05 + (i % 2) * 0.2, i % 2 ? 'shrub' : 'aster', i % 2 ? undefined : PETAL.lilac]); for (let i = 0; i < 14; i++) { const [k, c] = F[(i * 3 + (i >> 2)) % 4]; L.push([((i >> 1) / 6 - 0.5) * 2.02 + Math.sin(i * 5.3) * 0.05, 0.47, (i & 1 ? 0.24 : -0.24) + Math.sin(i * 3.7) * 0.04, 0.68 + (i * 0.618 % 1) * 0.22, k, c]); } return [K.out(), leaves(L, 2)]; },
  kiosk(o) { const K = new Kit(), c = [0x2f5d4a, 0x8c2f2a, 0x25466e, 0xd9a02e][o.v % 4]; K.box(2.8, 0.15, 2.2, 0, 0.07, 0, 0x8d8a84); K.box(2.6, 1.05, 2, 0, 0.67, 0, c); K.box(2.6, 1.15, 0.1, 0, 1.75, -0.95, c); for (const s of [-1, 1]) { K.box(0.1, 1.15, 2, s * 1.25, 1.75, 0, c); } K.box(2.9, 0.18, 2.4, 0, 2.95, 0, c); K.box(2.6, 0.55, 2, 0, 2.58, 0, 0xf2eee4); K.box(2.4, 0.06, 0.45, 0, 1.22, 1.15, 0xe9e4d8); for (let i = 0; i < 8; i++) K.box(0.34, 0.03, 0.95, -1.19 + i * 0.34, 2.22, 1.42, i & 1 ? 0xf6f2e8 : c, 0, 0.32); for (let i = 0; i < 7; i++) K.box(0.22, 0.3, 0.2, -0.95 + i * 0.32, 1.55, -0.75, [0xd06a3a, 0xe8c25a, 0x7a9c58][i % 3]);
    return [K.out(), face(2.5, 0.5, 0, 2.59, 1.02, (g, w, h) => { g.fillStyle = '#f2eee4'; g.fillRect(0, 0, w, h); fit(g, o.t, w / 2, h / 2, w * 0.9, h, '#1c1f23', 800); }, { glow: 0.35 })]; },
  fountain() { const K = new Kit(), s = 0xd6cebf; const lathe = (P, c) => K.add(new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), 40), c); lathe([[0, 0], [4.6, 0], [4.6, 0.2], [4.3, 0.25], [4.3, 0.75], [4.5, 0.8], [4.5, 0.95], [4, 0.95], [4, 0.3], [0, 0.3]], s); lathe([[0.55, 0.3], [0.35, 0.6], [0.3, 1.7], [0.5, 1.9], [1.7, 2.15], [1.85, 2.35], [1.7, 2.35], [0.3, 2.1], [0.2, 2.9], [0.35, 3.05], [0.85, 3.2], [0.92, 3.34], [0.8, 3.34], [0, 3.2]], 0xe2dbcd);
    const w = mat('fw', { color: 0x6fb7c9, roughness: 0.08, transparent: true, opacity: 0.82, envMapIntensity: 1.2 }), W = [new THREE.CircleGeometry(4.02, 40).rotateX(-Math.PI / 2).translate(0, 0.78, 0), new THREE.CircleGeometry(1.72, 32).rotateX(-Math.PI / 2).translate(0, 2.3, 0), new THREE.CircleGeometry(0.82, 24).rotateX(-Math.PI / 2).translate(0, 3.3, 0)], J = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, P = []; for (let t = 0; t <= 8; t++) { const q = t / 8, r = 1.8 + q * 1.3; P.push(new THREE.Vector3(Math.cos(a) * r, 2.36 + q * 0.5 - q * q * 2.1, Math.sin(a) * r)); } J.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 8, 0.035, 5)); } J.push(new THREE.CylinderGeometry(0.03, 0.07, 1.5, 8).translate(0, 4.05, 0));
    return [K.out(), [mergeGeometries(W), w], [mergeGeometries(J), live(mat('fj', { color: 0xe8f6fa, roughness: 0.2, transparent: true, opacity: 0.6 }), 'jet')]]; },
  obelisk() { const K = new Kit(), g = 0xb9b2a6; for (const [w, y, h] of [[6, 0, 0.3], [4.8, 0.3, 0.3], [3.6, 0.6, 0.3]]) K.box(w, h, w, 0, y + h / 2, 0, 0xcac3b6); K.box(2.2, 2.2, 2.2, 0, 2, 0, g); K.box(2.6, 0.25, 2.6, 0, 3.2, 0, 0xd4cdbf); const o = new THREE.CylinderGeometry(0.5, 0.9, 10, 4, 1).rotateY(Math.PI / 4).translate(0, 8.3, 0).toNonIndexed(); o.computeVertexNormals(); K.add(o, g); const t = new THREE.ConeGeometry(0.5, 0.9, 4).rotateY(Math.PI / 4).translate(0, 13.75, 0).toNonIndexed(); t.computeVertexNormals(); K.add(t, 0xd8b45a); K.box(1.4, 0.8, 0.06, 0, 2.1, 1.12, 0x8a6a34); return [K.out()]; },
  flag(o) { const K = new Kit(), F = new Kit(), P = [[0xd23a2e], [0x2f6fb5], [0xf0c22e], [0xf4f4f0, 0x2f6fb5, 0xd23a2e], [0x2f8a57, 0xf4f4f0, 0xd23a2e], [0x16191d, 0xf4f4f0]][o.v % 6], n = P.length; K.cyl(0.09, 0.05, 9, 0, 0, 0, 0xd9dcdf); K.cyl(0.35, 0.3, 0.3, 0, 0, 0, 0xb9b5ac); K.add(new THREE.SphereGeometry(0.11, 12, 8).translate(0, 9.05, 0), 0xe0b84a);
    P.forEach((c, i) => { const h = 1.7 / n, g = new THREE.PlaneGeometry(2.7, h, 14, 1).translate(1.4, 8.85 - h * (i + 0.5), 0), p = g.attributes.position; for (let q = 0; q < p.count; q++) { const x = p.getX(q); p.setZ(q, 0); } g.computeVertexNormals(); F.add(g, c); const b = g.clone(); b.index.array.reverse(); b.computeVertexNormals(); F.add(b, c); }); return [K.out(), [F.out()[0], live(mat('lv-flag', { vertexColors: true, roughness: 0.7 }), 'flag')]]; },
  hydrant() { const K = new Kit(), r = 0xc62a20; K.cyl(0.2, 0.2, 0.06, 0, 0, 0, r); K.cyl(0.13, 0.13, 0.55, 0, 0.05, 0, r); K.cyl(0.17, 0.17, 0.05, 0, 0.56, 0, r); K.cyl(0.15, 0.05, 0.15, 0, 0.61, 0, r); K.cyl(0.03, 0.03, 0.06, 0, 0.76, 0, 0xd8b45a); K.rod(0.06, -0.24, 0.42, 0, 0.24, 0.42, 0, r, 10); K.rod(0.07, 0, 0.36, 0, 0, 0.36, 0.22, r, 10); return [K.out()]; },
  umbrella(o) { const K = new Kit(), c = [0xa8332a, 0x2c5480, 0xc99a3a, 0x37674b, 0xe4ddcd][o.v % 5], N = 48, RG = [[0.02, 2.72], [0.45, 2.66], [0.9, 2.52], [1.3, 2.33], [1.62, 2.12], [1.63, 1.97]], P = [], C = [], I = []; K.cyl(0.32, 0.3, 0.07, 0, 0, 0, 0x77736b); K.cyl(0.05, 0.05, 0.3, 0, 0.06, 0, 0x8d8a83); K.cyl(0.026, 0.024, 2.68, 0, 0, 0, 0x8a6a48); K.cyl(0.03, 0.005, 0.12, 0, 2.7, 0, 0x8a6a48);
    const A = new THREE.Color(c), B = new THREE.Color(0xddd5c4); RG.forEach(([r, y], k) => { for (let i = 0; i <= N; i++) { const a = i / N * 6.28319, f = (i % 6) / 6, sg = Math.sin(f * Math.PI), q = r * (1 - 0.045 * sg * (k > 1 ? 1 : 0)), yy = y - 0.05 * sg * r * (k < 5 ? 1 : 0.6) + (k === 5 ? 0.035 * Math.abs(Math.sin(f * 2 * Math.PI)) : 0); P.push(Math.cos(a) * q, yy, Math.sin(a) * q); const w = Math.floor((i === N ? N - 1 : i) / 6) & 1 ? B : A; C.push(w.r, w.g, w.b); } });
    // граница полос — по спице: у соседних клиньев свои вершины
    const Q = { p: [], c: [] }, W = N + 1; for (let k = 0; k + 1 < RG.length; k++) for (let i = 0; i < N; i++) { const a = k * W + i, b = a + 1, d = a + W, e = d + 1, w = Math.floor(i / 6) & 1 ? B : A; for (const v of [a, b, e, a, e, d]) { Q.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); Q.c.push(w.r, w.g, w.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(Q.p.length / 3 * 2), 2)); const sm = mergeVertices(g, 1e-3); sm.computeVertexNormals(); { const nm = sm.attributes.normal, ix = sm.index.array, n = Q.p.length / 3, a = new Float32Array(n * 3); for (let v = 0; v < n; v++) { a[v * 3] = nm.getX(ix[v]); a[v * 3 + 1] = nm.getY(ix[v]); a[v * 3 + 2] = nm.getZ(ix[v]); } g.setAttribute('normal', new THREE.BufferAttribute(a, 3)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(Q.c, 3)); const u = g.clone(), n = Q.p.length / 3; { const a = g.attributes.normal.array; let up = 0; for (let v = 0; v < n; v++) up += a[v * 3 + 1]; const F = Array.from({ length: n }, (_, v) => v), Rv = F.map((_, v) => v - v % 3 + [0, 2, 1][v % 3]); if (up < 0) for (let v = 0; v < n * 3; v++) a[v] = -a[v]; g.setIndex(up < 0 ? Rv : F); u.setIndex(up < 0 ? F : Rv); const b = u.attributes.normal.array; for (let v = 0; v < n * 3; v++) b[v] = -a[v]; }
    return [K.out(), [mergeGeometries([g, u]), mat('cloth', { vertexColors: true, roughness: 0.95, envMapIntensity: 0.4 })]]; },
  tent(o) { const K = new Kit(), c = [0xb0622e, 0x49664c, 0x3d5f82, 0xa58c5e][o.v % 4], T = (P, cc) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length * 2), 2)); g.computeVertexNormals(); K.add(g, cc); };
    const a = [-1.1, 0, 1.3], b = [1.1, 0, 1.3], t = [0, 1.5, 1.2], a2 = [-1.1, 0, -1.3], b2 = [1.1, 0, -1.3], t2 = [0, 1.35, -1.2]; const D = 0x2a2520; T([a2, a, t, a2, t, t2], c); T([b, b2, t2, b, t2, t], c); T([b2, a2, t2], c); T([a, [-0.4, 0, 1.31], t], c); T([[0.4, 0, 1.31], b, t], c); T([[-0.4, 0, 1.28], [0.4, 0, 1.28], t], D); K.rod(0.02, 0, 1.5, 1.2, 0, 0, 2.3, 0xe8e4d8, 4); K.rod(0.02, 0, 1.35, -1.2, 0, 0, -2.2, 0xe8e4d8, 4); return [K.out()]; },
};

// ферма, спорт, стройка, вода и остальное — в more.js; поля — в fields.js
{ const X = more({ Kit, mat, face, fit }); Object.assign(MAKE, X.MAKE); const Y = sea({ Kit, mat, raw, fuse }); Object.assign(MAKE, Y.MAKE); const Z = villa({ Kit, mat, raw, fuse }); Object.assign(MAKE, Z.MAKE); const AZ = azs({ Kit, mat, raw, H: Z.H }); Object.assign(MAKE, AZ.MAKE); const LK = look({ Kit, mat, H: Z.H }); Object.assign(MAKE, LK.MAKE); const Q = park({ Kit, mat, raw }); Object.assign(MAKE, Q.MAKE); Object.assign(PROP, X.PROPS, Y.PROPS, HOUSES, Z.PROPS, AZ.PROPS, LK.PROPS, Q.PROPS, FIELDS); regroup(PROP); PROP.c_hydr = { n: 'Гидрант', c: 'city', src: 'r_hydrant:hydrant', knock: 1, near: 1, side: 'sign' }; PROP.r_cow.c = 'farm'; PROP.c_bike1.pal = BIKE; PROP.a_gard.kit = 'trees'; }
for (const P of Object.values(PROP)) if (Array.isArray(P.src)) P.v = P.src.length;
for (const P of Object.values(PROP)) if (P.src) { const L = [].concat(P.src); if (!L[0].startsWith('wkit:')) continue; const k = 'w_' + L[0].slice(5), S = L.map(q => q.replace('wkit', k)); LATE[k] = 'models/' + k + '.glb'; P.src = Array.isArray(P.src) ? S : S[0]; }
for (const P of Object.values(PROP)) { const k = P.kit || (typeof P.src === 'string' && P.src.split(':')[0]); if (k && k.startsWith('r_')) { LATE[k] = 'models/' + k + '.glb'; P.kitR = !P.make && !P.full; } }
for (const k of ['d_cone', 'c_bin', 'r_barrel', 'r_crate', 'd_work', 'r_umb', 'r_terr', 'c_mail', 'd_water', 'f_scare', 'c_plant', 'd_boll', 'i_pal', 'p_num', 'p_shop']) if (PROP[k]) PROP[k].knock = 1;   // лёгкое: машина это сбивает
// дальность, с которой знак или табличку ещё можно разглядеть: дальше не рисуем, у каждой надписи свой вызов отрисовки
for (const [k, d] of Object.entries({ p_street: 130, p_num: 110, p_wood: 170, p_dir: 230, p_town: 210, p_gantry: 480, p_led: 480 })) PROP[k].lim = d; for (const P of Object.values(PROP)) if (P.sign) P.lim = 210;

// ---------- слой экземпляров ----------
const ID = new THREE.Matrix4(), SH2 = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), VP = new THREE.Vector3(), VS = new THREE.Vector3();
// вдали колёса, стёкла и фары берут цвет из текстуры кузова (тёмная точка — резина и стекло, светлая — фары): вся машина одним вызовом
function oneSkin(L) {
  const B = L.find(([, m]) => m.map && !m.transparent && !/wheel|optic/i.test(m.name)) || L[0], im = B[1].map?.image; if (!im || L.length < 2) return L; let dk = null, lt = null;
  try { const c = document.createElement('canvas'), n = 64; c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n, n); const D = g.getImageData(0, 0, n, n).data; let a = 1e9, b = -1; for (let i = 0; i < n * n; i++) { const r = D[i * 4], q = D[i * 4 + 1], e = D[i * 4 + 2], v = r + q + e, s = Math.max(r, q, e) - Math.min(r, q, e), y = B[1].map.flipY ? n - 1 - (i / n | 0) : i / n | 0, uv = [(i % n + 0.5) / n, (y + 0.5) / n]; if (v + s * 2 < a) { a = v + s * 2; dk = uv; } if (v - s * 3 > b) { b = v - s * 3; lt = uv; } } c.width = 0; } catch (e) { return L; }
  const G = L.filter(([, m]) => !/decal/i.test(m.name)).map(p => { const q = p[0].index ? p[0].toNonIndexed() : p[0].clone(); for (const k in q.attributes) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); if (p !== B) { const u = /optic/i.test(p[1].name) ? lt : dk, a = q.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u[0], u[1]); } return q; }), r = mergeGeometries(G); return r ? [[r, B[1]]] : L;
}
// машина потока вдали: одна лёгкая сетка на вид, начало координат — как у buildNPC
const FARC = new Map();
export function farCar(key) {
  if (FARC.has(key)) return FARC.get(key); const g = buildNPC(key); if (!g) return null; const L = flatten(g, o => o.material.isMeshStandardMaterial), T = L.reduce((s, [q]) => s + tris(q), 0), r = oneSkin(L.map(([q, m]) => [T > 6000 ? blocky(q, 0.13) : lighter(q, 0.35, 0.02), m])); for (const [q] of r) if (!q.boundingSphere) q.computeBoundingSphere(); FARC.set(key, r); return r;
}
const DUST = 900;
export class PropLayer {
  constructor(ed) { this.ed = ed; this.group = new THREE.Group(); this.K = new Map(); this.eye = new THREE.Vector3(1e9, 0, 0); this.plinth = { items: [], im: null, cap: 0 }; this.lots = new Lots(); this.group.add(this.lots.group); }
  key(o) { const P = PROP[o.k]; return o.k + (P.v ? '#' + (o.v || 0) % P.v : '') + (P.w && !P.field ? '#w' + o.w : '') + (P.txt || P.poly ? '#' + (o.t ?? P.txt ?? P.poly) : '') + (o.up ? '#u' + o.up : ''); }
  // модель предмета: части, габариты; null — набор ещё не загружен
  get(o) {
    const key = this.key(o); let k = this.K.get(key); if (k) return k;
    const P = PROP[o.k], v = P.v ? (o.v || 0) % P.v : 0; if (!kitReady(P)) return null;
    let parts = null; try { parts = P.field ? this.field(P, v) : P.sign ? signParts(o.k, v) : P.make ? MAKE[P.make]({ v, up: o.up, w: o.w, t: o.t ?? P.txt ?? P.poly }) : model(this.ed.road, srcOf(P, v), P.rot || 0, P.pt); if (parts && P.kitR) parts = fuse(parts, key); if (parts && P.dip) for (const [g] of parts) g.translate(0, -P.dip, 0); if (parts && P.src) for (const [, m] of parts) { if (P.live) live(m, P.live[0], [0, 0, 0], P.live[1]); if (P.glow) glow(m, P.glow); } if (parts && P.bld) parts = parts.map(([g, m]) => [g, P.src ? real(m, P, /^bld:/.test(srcOf(P, v))) : m.userData.nl || m.transparent ? m : real(own(m), P)]); } catch (e) { console.warn('prop', o.k, e); }
    if (!parts) return null;
    const box = boxOf(parts), size = P.reach ? P.reach * 2 : box.getSize(new THREE.Vector3()).length(); for (const [g] of parts) g.computeBoundingSphere();
    this.K.set(key, k = { key, parts, box, size, fb: P.foot ? new THREE.Box3(new THREE.Vector3(-P.foot[0], box.min.y, -P.foot[1]), new THREE.Vector3(P.foot[0], box.max.y, P.foot[1])) : box, far: P.lim ? P.lim : P.near ? clamp(size * 75, 85, 200) : clamp(size * 130, 170, 9000), items: [], im: null, cap: 0, txt: !!(P.txt || P.poly) }); return k;
  }
  // образец поля для картинки (в саду — ещё и деревья)
  field(P, v) { const L = fieldSample(P, v), C = fieldOf(P, v); if (C.trees) { const T = this.ed.objs?.trees.K[C.trees.k]; if (!T) return null; for (const [g, m] of T.tiers[0][0]) L.push([mergeGeometries([-3, 3].flatMap(x => [-3, 3].map(z => g.clone().rotateY(x + z).scale(C.trees.s, C.trees.s, C.trees.s).translate(x, 0, z)))), m]); } return L; }
  // пятно предмета на земле (половины, м): у мельницы, крана и ветряка — только опора, без крыльев и стрелы
  dims(o) { const P = PROP[o.k]; if (P.field) return [o.w * 2, o.d * 2]; const k = this.get(o), s = P.sc ? o.sc || 1 : 1; if (!k) return [1.5, 1.5]; const b = k.fb; return [Math.max(0.3, -b.min.x, b.max.x) * s, Math.max(0.3, -b.min.z, b.max.z) * s]; }
  set(list) {
    for (const k of this.K.values()) k.items.length = 0; this.plinth.items.length = 0;
    for (const o of list) { if (PROP[o.k].field || o.k === 'd_tlight') continue; const k = this.get(o); if (!k) continue; k.items.push(o);   // светофоры рисует signals.js
      if (o.fd > 0.35 && PROP[o.k].bld) this.plinth.items.push([o, k]); }
    for (const [key, k] of this.K) if (k.txt && !k.items.length && k.im) { for (const im of [...k.im, ...k.lo, ...k.ti, ...k.du, ...k.shM]) { this.group.remove(im); im.dispose(); } for (const [g, m] of k.parts) { g.dispose(); if (m.userData.own) { m.map?.dispose(); m.dispose(); } } this.K.delete(key); }   // старые надписи не копятся
    this.eye.x = 1e9;
  }
  drop(o) { const k = this.K.get(this.key(o)), i = k ? k.items.indexOf(o) : -1; if (i >= 0) { k.items.splice(i, 1); this.eye.x = 1e9; } return i >= 0; }
  put(o) { const k = this.get(o); if (k && !k.items.includes(o)) { k.items.push(o); this.eye.x = 1e9; } }
  setUp(o, up) { const on = this.drop(o); o.up = up; if (on) this.put(o); }
  mesh(L, g, m, cap, shadow = true) { const im = new THREE.InstancedMesh(g, m, cap); im.castShadow = shadow && !m.transparent; im.receiveShadow = true; im.matrixAutoUpdate = false; im.count = 0; if (m.userData.depth) im.customDepthMaterial = m.userData.depth; this.group.add(im); L.push(im); }
  syncLots() { const L = []; for (const k of this.K.values()) { const id = k.items.length && PROP[k.items[0].k].lot; if (id) for (const o of k.items) L.push([o, id]); } if (L.length || this.lots.L.length) this.lots.sync(L); }
  // кого рисовать: по расстоянию до глаза и только в кадре (w — клин обзора); дальше D1 — лёгкая копия, в тень — только ближние
  refresh(ex, ey, ez, w = null) {
    if (Math.hypot(ex - this.eye.x, ey - this.eye.y, ez - this.eye.z) < 6 && !turned(w, this.w) || !turn(this, w, this.w)) return; this.eye.set(ex, ey, ez); this.w = w; this.syncLots(); this.lots.see(ex, ey, ez);
    for (const k of this.K.values()) {
      const n = k.items.length, all = k.im ? [...k.im, ...k.lo, ...k.ti, ...k.du, ...k.shM] : []; if (!n) { for (const im of all) im.count = 0, im.visible = false, im.userData.on = false; continue; }
      if (n > k.cap) { for (const im of all) { this.group.remove(im); im.dispose(); } k.im = []; k.lo = []; k.ti = []; k.du = []; k.shM = []; k.cap = Math.max(4, 2 ** Math.ceil(Math.log2(n)));
        const P1 = PROP[k.key.split('#')[0]]; if (!k.lite) { const T = k.parts.reduce((s, [g]) => s + tris(g), 0); const LD = PROP[k.key.split('#')[0]].lod; k.lite = LD ? k.parts.map(([g, m]) => { const q = lighter(g, ...LD); return [q === g && P1.kit === 'boats' && tris(g) > 3000 ? blocky(g, 0.03) : q, m]; }) : isLamp(k.key) ? lampLod(k.key, k.parts, 1) : T < 3000 && k.key.startsWith('m_') ? k.parts.map(([g, m]) => [lighter(g, 0.6, 0.01), m]) : T > 700 && !PROP[k.key.split('#')[0]].full ? k.parts.map(([g, m]) => { let q = lighter(g, T > 12000 ? 0.12 : 0.25, T > 12000 ? 0.04 : 0.025); if (q === g && !m.map && !m.vertexColors && tris(g) > 600) q = welded(g, 0.1, 0.03); return [q, m]; }) : k.parts; k.same = k.lite.every((p, i) => p[0] === k.parts[i][0]);
          const big = k.lite.reduce((s, [g]) => s + tris(g), 0) > 2500; k.tiny = isLamp(k.key) ? lampLod(k.key, k.parts, 2) : P1.kit === 'boats' ? (k.size < 78 && k.lite.reduce((s, [g]) => s + tris(g), 0) > 6000 ? k.lite.map(([g, m]) => [m.transparent || tris(g) < 300 ? g : blocky(g, Math.min(0.1, Math.max(0.045, k.size * 0.004))), m]) : null) : !k.same && k.size < 9 && PROP[k.key.split('#')[0]].kit !== 'boats' && (big || PROP[k.key.split('#')[0]].c === 'cars' || k.key.startsWith('m_')) ? oneSkin(big ? k.parts.map(([g, m]) => [blocky(g, /wheel/i.test(m.name) ? 0.2 : 0.15), m]) : k.parts.map(([g, m]) => [lighter(g, 0.3, 0.022), m])) : null; k.big = !k.tiny && P1.kit !== 'boats' && k.lite.reduce((s, [g]) => s + tris(g), 0) > 1500; if (k.big) k.tiny = k.lite.map(([g, m]) => [m.transparent || m.alphaTest > 0 || tris(g) < 200 ? g : blocky(g, clamp(k.size * 0.009, 0.1, 0.4)), m]); }   // машины на стоянках и большие дома: третья копия для дальнего плана
        // телефон: сетки предметов нужны только видеокарте
        if (PHONE) { const f = L => L && L.map(([g, m]) => [leanGeo(g), m]); k.parts = f(k.parts); k.lite = f(k.lite); if (k.tiny) k.tiny = f(k.tiny); }
        for (const [g, m] of k.parts) this.mesh(k.im, g, m, k.cap, k.same); if (k.same) k.im.forEach(shadowFirst); else { const BT = P1.kit === 'boats' && k.size < 78, cut = m => !BT && (m.alphaTest > 0 || m.userData.depth), sm = (g, m) => { const im = shadowOnly(g, m, k.cap); if (m.userData.depth) im.customDepthMaterial = m.userData.depth; this.group.add(im); k.shM.push(im); }; for (const [g, m] of k.lite) { this.mesh(k.lo, g, m, k.cap, false); if (!m.transparent && cut(m)) sm(g, m); } const H = k.lite.filter(([, m]) => !m.transparent && !cut(m)); if (H.length) { sm(k.sil ||= BT ? hull(H.map(([g]) => [g, ID]), 0.08, 0.012) : hull(H.map(([g]) => [g, ID]), 0.5, 0.004), H.some(([, m]) => m.side === THREE.DoubleSide) ? SH2 : SHM); const w = BT && H.find(([, m]) => m.userData.depth); if (w) k.shM[k.shM.length - 1].customDepthMaterial = w[1].userData.depth; } } if (k.tiny) for (const [g, m] of k.tiny) this.mesh(k.ti, g, m, k.cap, false);
        // дальше 900 м — четвёртая, самая простая копия: детали мельче полутора точек экрана там всё равно не видны
        k.dust ??= k.tiny && P1.kit !== 'boats' && k.far > DUST && k.tiny.reduce((s, [g]) => s + tris(g), 0) > 1200 ? k.tiny.map(([g, m]) => [m.transparent || m.alphaTest > 0 || tris(g) < 60 ? g : blocky(g, 0.75), m]) : false; if (k.dust) for (const [g, m] of k.dust) this.mesh(k.du, g, m, k.cap, false); }
      const P0 = PROP[k.key.split('#')[0]], pt = P0.pal || (P0.pt ? PAINT : null), R = k.size / 2, D1 = P0.d1 || Math.min(95, 22 + k.size * (k.key.startsWith('m_') && tris(k.parts[0][0]) < 2200 ? 3.4 : 1.2)), D2 = k.big ? 480 : k.tiny ? P0.kit === 'boats' ? Math.max(72, D1 + 20) : 72 : 1e9, DS = 80 + R, L = []; for (const o of k.items) { const s = PROP[o.k].sc ? o.sc || 1 : 1, d = Math.hypot(o.x - ex, o.y - ey, o.z - ez); if (d < k.far * s) L.push([d, o]); } L.sort((a, b) => a[0] - b[0]);
      k.br ??= Math.hypot(Math.max(-k.box.min.x, k.box.max.x), Math.max(-k.box.min.z, k.box.max.z)); let c = 0, l = 0, y = 0, u = 0, sh = 0; for (const [d, o] of L) { const near = d < DS, s = PROP[o.k].sc ? o.sc || 1 : 1; this.m4(o); if (near && !k.same) { for (const im of k.shM) im.setMatrixAt(sh, M4); sh++; } if (!(near && k.same) && d > 25 + R && (!seen(w, o.x, o.z, R + 3) || shut(w, o.x, o.z, k.br * s, o.y + k.box.max.y * s))) continue; if (k.big ? d < D2 && (k.same || d < D1) : k.same || d < D1) { for (const im of k.im) im.setMatrixAt(c, M4); if (pt) for (const im of k.im) if (!P0.pal || im.material.name === 'paint') im.setColorAt(c, pt[(o.v || 0) % 8]); c++; if (near && k.same) sh = c; } else if (d < D2) { for (const im of k.lo) im.setMatrixAt(l, M4); if (pt) for (const im of k.lo) if (!P0.pal || im.material.name === 'paint') im.setColorAt(l, pt[(o.v || 0) % 8]); l++; } else if (k.dust && d > DUST + R) { for (const im of k.du) im.setMatrixAt(u, M4); if (pt) for (const im of k.du) if (!P0.pal || im.material.name === 'paint') im.setColorAt(u, pt[(o.v || 0) % 8]); u++; } else { for (const im of k.ti) im.setMatrixAt(y, M4); if (pt) for (const im of k.ti) im.setColorAt(y, pt[(o.v || 0) % 8]); y++; } }
      const put = (Q, n) => { for (const im of Q) { im.count = n; im.visible = n > 0; if (!n) continue; part(im.instanceMatrix, n * 16); if (pt && im.instanceColor) part(im.instanceColor, n * 3); im.computeBoundingSphere(); } }; put(k.im, c); put(k.lo, l); put(k.ti, y); put(k.du, u); if (k.same) for (const im of k.im) im.userData.sh = sh; else for (const im of k.shM) setShadow(im, sh);
    }
    const L = this.plinth, n = L.items.length;   // цоколи под домами на склоне
    if (n > L.cap) { if (L.im) { this.group.remove(L.im); L.im.dispose(); } const a = []; L.cap = Math.max(8, n * 2); this.mesh(a, new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), mat('plinth', { map: PHOTO.concrete_d || null, normalMap: PHOTO.concrete_n || null, color: 0xd8d2c6, roughness: 0.92 }), L.cap); L.im = a[0]; }
    if (L.im) { L.items.forEach(([o, k], i) => { const b = k.fb, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, cs = Math.cos(o.r), sn = Math.sin(o.r); M4.compose(VP.set(o.x + cx * cs + cz * sn, o.y + 0.02, o.z - cx * sn + cz * cs), Q.setFromAxisAngle(UP, o.r), VS.set(b.max.x - b.min.x, o.fd + 0.6, b.max.z - b.min.z)); L.im.setMatrixAt(i, M4); }); L.im.count = n; L.im.visible = n > 0; L.im.instanceMatrix.needsUpdate = true; if (n) L.im.computeBoundingSphere(); }
  }
  m4(o) { const s = PROP[o.k].sc ? o.sc || 1 : 1; return M4.compose(VP.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, o.r), VS.set(s, s, s)); }
}
