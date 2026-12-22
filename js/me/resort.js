// Курорт на восточном берегу и драг-полоса рядом с ним; отдельно — уличная мелочь на тротуарах города.
// И то, и другое ставится один раз и только на свободное место; отменяется кнопкой ↶.
import { HM, NV, clamp } from './common.js';
import { RT } from './roads.js';
const HP = Math.PI / 2, PI = Math.PI, PIER = [-166, -120, -72];
// драг-полоса: ось x, старт у развилки проспекта, 402 м, дальше торможение
export const DRAG = { x: 905, z0: -442, start: -392, z1: 206 };
const FIN = DRAG.start + 402.3;
const ROAD = {
  n: { a: [737, -470], b: [737, -200], c: [737, 34], d: [776, 92], e: [842, 142], f: [892, 176], g: [DRAG.x, DRAG.z1], p: [640, -318], q: [840, -200], r: [840, -330], s: [772, -330] },
  e: [['N', 'a', 'avenue'], ['a', 'P', 'avenue'], ['P', 'b', 'avenue'], ['b', 'c', 'avenue'], ['c', 'd', 'road'], ['d', 'e', 'road'], ['e', 'f', 'road'], ['f', 'g', 'road'], ['P', 'p', 'street'], ['b', 'q', 'street'], ['q', 'r', 'street'], ['r', 'P', 'street'], ['S', 'g', 'drag']],
};
const SC = { bush: 1.6, olive: 0.5 };

// sh(z) — где у реки начинается суша
export function resortPlan(sh) {
  const L = [], add = (k, x, z, r = 0, o = {}) => L.push({ k, x, z, r, s: 0, w: 0, d: 0, f: 0, sc: 1, v: 0, ...o }); let seed = 41; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, jit = a => (rnd() - 0.5) * 2 * a;
  const tree = (k, x, z, sc = 1, o = {}) => add(k, x + jit(0.6), z + jit(0.6), rnd() * 6.28, { sc: sc * (SC[k] ?? 1) * (0.9 + rnd() * 0.2), v: rnd() * 3 | 0, wood: 1, ...o }), row = (k, x0, z0, x1, z1, gap, sc) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / gap)); for (let i = 0; i <= n; i++) tree(k, x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, sc); };
  const E = HP, W = -HP, S = 0, N = PI;   // куда смотрит лицо предмета: восток, запад, юг, север
  // ---------- набережная вдоль реки ----------
  for (let z = -492; z <= 24; z += 12) add('h_pave', 636, z, 0); for (let x = 648; x <= 660; x += 12) add('h_pave', x, -156, 0);
  for (let z = -486; z <= 18; z += 24) { add('c_lamp', 641.4, z, 0); if (z % 48) add('c_bench2', 641.2, z + 9, W); else add('c_urn', 641.4, z + 9, 0); add('c_plant', 631, z + 12, HP); }
  row('palmhi', 645.5, -480, 645.5, -340, 14, 0.95); row('palmhi', 645.5, -296, 645.5, 20, 14, 0.95);
  // ---------- пляж ----------
  for (let z = -486; z <= -20; z += 11.5) { const x0 = sh(z) + 13; for (let x = x0; x < Math.min(621, x0 + 45); x += 13) { if (Math.abs(z + 236) < 13 && x > 600 || PIER.some(p => Math.abs(z - p) < 6) && x < x0 + 5 || z > -190 && rnd() < 0.4) continue; add('h_paras', x + jit(0.7), z + jit(0.8), rnd() * 6, { beach: 1 }); add('h_loung', x - 0.6, z - 2, W + jit(0.12), { beach: 1 }); add('h_loung', x - 0.6, z + 2, W + jit(0.12), { beach: 1 }); } }
  for (const z of [-430, -372, -290, -202, -52]) add('h_guard', sh(z) + 6, z, W, { beach: 1 }); add('h_bar', 618, -236, W); add('h_board', 607, -226, 0.5); add('h_board', 603, -248, W + 0.4); add('h_board', 616, -396, W); for (let i = 0; i < 5; i++) add('r_terr', 606 + (i % 2) * 4, -241 + i * 3, rnd() * 6);
  for (const z of [-452, -400, -344, -282, -210]) tree('palm', 622 + jit(3), z, 0.9); add('h_cart', 634, -300, W); add('h_cart', 634, -420, W);
  // ---------- причал и лодки ----------
  for (const z of PIER) for (let i = 0; i < 6; i++) add('r_pier', sh(z) + 2 - i * 6, z, HP, { sea: 1 });
  const [p0, p1, p2] = PIER; add('v_cat', sh(p0) - 16, p0 - 5, W, { sea: 1 }); add('v_cat', sh(p0) - 27, p0 - 5, W, { sea: 1 }); add('v_motor', sh(p0) - 18, p0 + 4.5, W, { sea: 1 }); add('v_motor', sh(p1) - 16, p1 - 4.5, E, { sea: 1 }); add('v_boat', sh(p1) - 24, p1 + 4, W, { sea: 1 }); add('v_sail', sh(p1) - 28, p1 - 5, W, { sea: 1 }); add('v_motor', sh(p2) - 14, p2 - 4.5, W, { sea: 1 }); add('v_yacht', 486, 72, 0.5, { sea: 1 }); add('v_yacht', 566, 158, 2.4, { sea: 1 }); for (const z of [-330, -338, -346]) add('v_jet', sh(z) - 7, z, W + jit(0.3), { sea: 1 });
  add('h_ride', 540, 118, 0, { sea: 1 }); add('h_ride', 560, 230, 0, { v: 1, sea: 1 }); add('h_ride', 700, 330, 1, { v: 2, sea: 1 }); for (const z of [-460, -400, -350, -280, -220]) add('v_buoy', sh(z) - 13, z, 0, { sea: 1 });
  // ---------- отели вдоль проспекта ----------
  add('h_louis', 692, -438, E); add('h_plaza', 699, -368, E); add('h_monte', 704, -272, E); add('h_monte', 673.4, -272, W); add('b_modern', 706, -226, E); for (let z = -536; z <= 16; z += 14) if (Math.abs(z + 330) > 17 && Math.abs(z + 200) > 17) add('palmhi', 737, z, rnd() * 6, { sc: 0.9 + rnd() * 0.15 });
  add('k_pool', 657, -438, 0); add('k_pool', 660, -370, 0); add('k_pool', 668, -224, 0); for (const [x, z] of [[657, -438], [660, -370], [668, -224]]) for (const s of [-1, 1]) for (let i = -1; i < 2; i++) { add('h_loung', x + s * 9.6, z + i * 5 - 1, s > 0 ? W : E); if (i) add('h_paras', x + s * 9.8, z + i * 5 + 1.4, 0); }
  for (const [x, z] of [[718, -462], [718, -414], [718, -392], [718, -346], [720, -294], [720, -250], [654, -296], [654, -248], [718, -206]]) tree('palm', x, z, 0.85); for (const z of [-468, -408, -396, -340, -203]) for (let i = 0; i < 3; i++) add('c_hedge', 688 - i * 4, z, 0);
  add('c_lion', 717.5, -376, E); add('c_lion', 717.5, -360, E); for (const [x, z] of [[721, -278], [721, -266], [655, -266], [655, -278]]) add('c_urn', x, z, 0); for (const z of [-448, -443, -433, -428]) add('c_flag', 719.5, z, HP);
  for (const [x, z] of [[672, -318 - 12], [680, -330], [688, -330]]) add('r_terr', x, z, rnd() * 6); add('h_ice', 664, -311.6, HP); add('c_market', 676, -328, S); add('c_market', 682, -328, S);
  // ---------- парк развлечений ----------
  add('h_ferr', 688, -52, HP); add('h_carou', 700, -108, 0); add('c_fount', 668, -156, 0); add('k_stage', 690, 8, S + PI); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) add('c_bench2', 684 + i * 4, -8 - j * 3.2 - 2, 0);
  for (const [x, z] of [[688, -52], [676, -52], [700, -52], [688, -64], [676, -64], [700, -64], [676, -76], [688, -76], [700, -76], [700, -88], [688, -88], [676, -88], [688, -100], [700, -100], [712, -100], [688, -112], [700, -112], [712, -112], [676, -100], [676, -112], [664, -112], [652, -112], [648, -112], [664, -76], [652, -76]]) add('h_pave', x, z, 0, { v: 1 });
  add('c_hotd', 678, -84, E); add('h_cart', 712, -90, N); add('c_kiosk', 668, -96, E); add('c_vend', 668, -90, E); add('c_wc', 660, 10, E); add('c_xmas', 662, -30, 0); add('k_swing', 662, -132, 0); add('k_slide', 672, -130, 0); for (const [x, z] of [[682, -96], [718, -96], [682, -118], [718, -120], [716, -66], [716, -38], [672, -40], [672, -64]]) add('c_lamp', x, z, 0);
  for (const [x, z] of [[664, -58], [716, -80], [716, -126], [660, -118], [674, -140], [686, -140], [712, -146], [716, -20], [716, 10], [664, -12]]) tree('palm', x, z, 0.85);
  // ---------- восточнее проспекта: спорт, парковки, виллы ----------
  add('d_park', 768, -352, S, { w: 9 }); add('d_park', 800, -352, S, { w: 9 }); add('d_park', 800, -302, N, { w: 9 }); for (const [k, x, z] of [['m_coupe', 760.6, -353], ['m_suv', 768.8, -352], ['m_sport', 777.6, -352], ['m_sedan', 795, -352], ['m_mini', 806, -352.4], ['m_wagon', 803.4, -302]]) add(k, x, z, z > -330 ? 0 : PI);
  add('k_ten', 772, -272, 0); add('k_ten', 794, -272, 0); add('k_bask', 772, -232, 0); add('k_foot', 0, 0, 0, { skip: 1 });
  let v = 3; for (const z of [-304, -272, -240]) add('villa', 862, z, W, { w: 4, d: 3, f: 2, s: v++ * 977 }); for (const x of [764, 790, 816]) add('villa', x, -178, N, { w: 4, d: 3, f: 2, s: v++ * 977 }); for (const [x, z] of [[850, -288], [850, -256], [850, -224], [778, -188], [803, -188], [830, -188]]) tree('palm', x, z, 0.8);
  // ---------- поле с воздушными шарами и цветами ----------
  add('h_ball', 800, -60, 0); add('h_ball', 836, 6, 0); add('h_ball', 776, 6, 0); for (let i = 0; i < 26; i++) add('n_flow', 800 + jit(46), -40 + jit(60), rnd() * 6, { sc: 1.5 + rnd() * 0.8 }); for (const [x, z] of [[766, -120], [780, -134], [842, -128], [852, -96], [760, -34], [850, -36], [762, 48], [856, 60], [820, 66]]) for (let i = 0; i < 4; i++) tree(i ? 'bush' : 'linden', x + jit(5), z + jit(5), i ? 1 : 0.75);
  // парк: дорожка из плитки от проспекта, беседки, пикники, рощицы
  for (let i = 0; i < 8; i++) { add('h_pave', 757 + i * 12, -66, 0, { v: 1 }); if (i % 2) { add('c_lamp', 757 + i * 12, -58.8, 0); add('c_bench2', 751 + i * 12, -73, 0); } } add('h_pave', 805, -54, 0, { v: 1 }); add('h_pave', 805, -78, 0, { v: 1 }); add('c_fount', 805, -96, 0); add('c_gaz', 776, -96, 0); add('c_gaz', 836, -92, 0); for (const [x, z] of [[768, -44], [782, -28], [822, -28], [846, -24], [764, 22], [812, 32], [838, 40]]) add('r_picnic', x, z, rnd() * 3);
  for (const [x, z, n, k] of [[758, -98, 5, 'linden'], [822, -114, 5, 'birch'], [858, 20, 6, 'linden'], [786, 44, 6, 'birch'], [824, 88, 5, 'linden'], [764, -16, 5, 'olive'], [866, 90, 6, 'palmhi'], [700, 52, 6, 'palm'], [676, 40, 5, 'palm'], [768, -458, 6, 'palm'], [806, -430, 6, 'linden'], [772, -404, 5, 'linden'], [840, -404, 6, 'palm'], [846, -458, 5, 'olive'], [866, -350, 5, 'palm'], [874, -204, 5, 'palm'], [816, -262, 5, 'linden'], [756, -220, 4, 'palm']]) for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rnd(), q = 4 + rnd() * 9; tree(k, x + Math.cos(a) * q, z + Math.sin(a) * q, k === 'linden' || k === 'birch' ? 0.75 : 0.9); if (i < 3) tree('bush', x + Math.cos(a + 0.6) * q * 0.7, z + Math.sin(a + 0.6) * q * 0.7, 1); }
  for (let i = 0; i < 2; i++) add('apt', 774 + i * 0, -442 + i * 34, W, { w: 6, d: 4, f: 5 + i, s: 311 + i * 97 }); add('shop', 822, -468, S + PI, { w: 5, d: 4, f: 3, s: 77, skip: 1 });
  // ---------- драг-полоса ----------
  const X = DRAG.x, z0 = DRAG.start; add('d_line', X, z0, PI, { v: 0 }); add('d_line', X, FIN, PI, { v: 1 }); add('d_line', X, z0 + 201.2, PI, { v: 0 }); add('d_line', X, z0 + 20, PI, { v: 2 }); add('d_line', X, z0 + 62, PI, { v: 2 });
  for (const s of [-1, 1]) add('d_tree', X + s * 7.4, z0 + 12, PI); add('p_gantry', X, z0 + 26, PI, { w: 18, t: 'ДРАГ-ПОЛОСА 402 м' }); add('p_gantry', X, FIN + 3, PI, { w: 18, t: 'ФИНИШ' }); add('d_times', X + 11.5, z0 + 18, PI); add('d_times', X + 11.5, FIN + 14, PI); add('d_radar', X - 10.2, FIN + 60, PI);
  for (const [i, m] of [[0, 50], [1, 100], [2, 150], [3, 200]]) add('d_brk', X + 10.4, DRAG.z1 - 22 - m, PI, { v: i }); for (let z = z0 + 36; z < DRAG.z1 - 24; z += 4) for (const s of [-1, 1]) add('d_rail', X + s * 9.2, z, s > 0 ? W : E);
  for (let i = 0; i < 3; i++) { add('r_stadium', X + 21, z0 + 60 + i * 31, W); if (i < 2) add('r_stadium', X - 21, z0 + 76 + i * 31, E); } add('r_stadium', X + 21, FIN - 30, W); for (const z of [z0 + 10, z0 + 150, z0 + 240, FIN + 6, FIN + 100]) for (const s of [-1, 1]) add('d_mast', X + s * 13.5, z, s > 0 ? W : E);
  add('b_pit', X - 44, -118, E); add('p_shop', X - 24, -84, E, { t: 'ПАДДОК', v: 2 }); for (const z of [z0 - 4, z0 + 4]) for (const s of [-1, 1]) add('d_cone', X + s * 8.6, z, 0); for (let i = 0; i < 3; i++) add('c_flag', X - 11.5, z0 + 4 + i * 5, 0); add('c_hotd', X - 14, z0 + 44, E); add('c_wc', X - 14.5, z0 + 52, E);
  row('palmhi', 952, -404, 952, 200, 20, 0.95); row('palmhi', 880, -180, 880, 130, 20, 0.95);
  // ---------- въезд ----------
  add('p_town', 724, -522, PI, { t: 'Курорт «Лагуна»', v: 0 }); add('p_shop', 886, -430, PI, { t: 'ДРАГ 402 м', v: 1 });
  return L.filter(o => !o.skip);
}

export function resortUp(ed, tools) {
  const { PROP, NAT, BLD, kitReady, kitOf, dims } = tools, R = ed.roads, T = ed.ter, W = ed.objs.list, IN = (x, z, m = 0) => x > 580 - m && x < 962 && z > -430 && z < 236;
  const Nn = R.nearestNode(737, -555, 8), A = R.nearestNode(923, -442, 8), B = R.nearestNode(892, -443, 8); if (!Nn || !A || !B || T.h(737, -300) < 1 || T.h(900, 60) < 1) return 0;   // другая карта
  const ab = [...R.edges.values()].find(e => e.a === A.id && e.b === B.id || e.a === B.id && e.b === A.id); if (!ab) return 0;
  for (const n of R.nodes.values()) if (IN(n.x, n.z)) return 0; for (const o of W.values()) if (IN(o.x, o.z) && !NAT[o.k]) return 0;   // место уже занято своим
  ed.push(); const t = ab.t, id = {}; R.edges.delete(ab.id); id.S = R.addNode(DRAG.x, DRAG.z0).id; R.addEdge(A.id, id.S, t, true); R.addEdge(id.S, B.id, t, true); id.N = Nn.id; id.P = R.addNode(737, -330).id;
  for (const [k, [x, z]] of Object.entries(ROAD.n)) if (k !== 's') id[k] = R.addNode(x, z).id; for (const [a, b, y] of ROAD.e) R.addEdge(id[a], id[b], y, RT[y].lamps);
  const XY = { N: [Nn.x, Nn.z], S: [DRAG.x, DRAG.z0], P: [737, -330], ...ROAD.n }, seg = ROAD.e.map(([a, b, y]) => [XY[a], XY[b], RT[y].hwO]), road = (x, z) => seg.reduce((m, [a, b, w]) => { const dx = b[0] - a[0], dz = b[1] - a[1], q = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.min(m, Math.hypot(a[0] + dx * q - x, a[1] + dz * q - z) - w); }, 1e9);
  const sh = z => { let x = 700; while (x > 470 && T.h(x, z) > 0.25) x -= 2; return x; };
  // новое не ставится на дорогу; дикие деревья на месте построек убираются
  const put = [], solid = []; for (const { wood, sea, beach, ...o } of resortPlan(sh)) { const D = PROP[o.k] || NAT[o.k] || BLD[o.k]; if (!D) continue; const h = T.h(o.x, o.z); if (sea ? h > 0.2 && o.k !== 'r_pier' : h < (beach ? 0.7 : 1)) continue; if (wood && (road(o.x, o.z) < 1.5 || solid.some(([x, z, r]) => Math.hypot(x - o.x, z - o.z) < r))) continue; put.push(o); if (!NAT[o.k] && !sea) solid.push([o.x, o.z, /^h_(louis|plaza|monte)/.test(o.k) ? 24 : /villa|k_|stad|park|ferr/.test(o.k) ? 12 : 3]); }
  for (const o of [...W.values()]) if (NAT[o.k] && o.x > 560 && o.x < 965 && o.z > -560 && o.z < 240 && (road(o.x, o.z) < 2 || solid.some(([x, z, r]) => Math.hypot(x - o.x, z - o.z) < r))) ed.objs.remove(o.i);
  for (const o of put) { const D = PROP[o.k] || NAT[o.k]; if (D && !kitReady(D)) ed.needKit(kitOf(D)); ed.objs.add({ i: ed.oid++, ...o }); }
  // песок на пляже и у воды: отдельный шаг отмены
  const G = v => clamp(Math.round((v + HM) / 4), 0, NV - 1), i0 = G(556), i1 = G(972), j0 = G(-508), j1 = G(250), w = i1 - i0 + 1, H = new Float32Array(w * (j1 - j0 + 1)), Pb = new Uint8Array(w * (j1 - j0 + 1) * 4);
  for (let j = j0; j <= j1; j++) { H.set(T.H.subarray(j * NV + i0, j * NV + i1 + 1), (j - j0) * w); Pb.set(T.P.subarray((j * NV + i0) * 4, (j * NV + i1 + 1) * 4), (j - j0) * w * 4); }
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * 4 - HM, z = j * 4 - HM, k = (j * NV + i) * 4, e = 4 * Math.sin(z * 0.06) + 3 * Math.sin(z * 0.17), u = clamp((z + 30) / 110, 0, 1), s = x < 634 + (sh(z) + 16 + e - 634) * u * u * (3 - 2 * u) && z < 200 ? 1 : x > 944 + e && z > -430 ? 1 : 0; if (s) { T.P[k + 3] = 255; T.P[k] = T.P[k + 1] = T.P[k + 2] = 0; } }
  ed.undoS.push({ ter: [i0, j0, i1, j1], H, P: Pb }); T.derive(i0, j0, i1, j1); T.refresh(i0, j0, i1, j1);
  R.dirty = true; ed.changed(); return put.length;
}

// ---------- уличная мелочь: скамейки, гидранты, урны, паркоматы, велосипеды… вдоль тротуаров ----------
// у дома (дальний край тротуара) и у бордюра; два ряда не мешают ни друг другу, ни проходу
const WALL = ['c_bench2', 'c_urn', 'c_bench2', 'c_wbin', 'c_news', 'c_bench2', 'c_ebox', 'c_urn', 'c_payp', 'c_bench2', 'c_can', 'c_mail2', 'c_bike1', 'c_bench2', 'c_dump2', 'c_urn', 'c_hotd', 'c_vend'];
const CURB = ['c_meter', 'c_hydr', 'c_meter', 'c_post', 'c_meter', 'c_bike1', 'c_meter', 'c_vespa', 'c_hydr', 'c_post'];
export function streetUp(ed, tools) {
  const { PROP, NAT, BLD, kitReady, kitOf, dims } = tools, R = ed.roads, G = new Map(), cell = (x, z) => Math.floor(x / 12) + ':' + Math.floor(z / 12); let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const mark = (x, z, r) => { for (let a = Math.floor((x - r) / 12); a <= Math.floor((x + r) / 12); a++) for (let b = Math.floor((z - r) / 12); b <= Math.floor((z + r) / 12); b++) { const k = a + ':' + b; let L = G.get(k); if (!L) G.set(k, L = []); L.push([x, z, r]); } }, box = [], free = (x, z, r) => !(G.get(cell(x, z)) || []).some(([a, b, q]) => (a - x) ** 2 + (b - z) ** 2 < (q + r) ** 2);
  for (const o of ed.objs.list.values()) { if (PROP[o.k]?.field || o.k === 'h_pave') continue; if (BLD[o.k] || PROP[o.k]?.bld || PROP[o.k]?.pad || PROP[o.k]?.c === 'road') { const [w, d] = dims(o); box.push([o.x, o.z, w + 0.35, d + 0.35, Math.cos(o.r), Math.sin(o.r)]); } else { const [w, d] = NAT[o.k] ? [0.7, 0.7] : dims(o); mark(o.x, o.z, Math.min(5, Math.max(w, d))); } }
  for (const [x, z] of R.lampPts || []) mark(x, z, 0.5); const BG = new Map(); for (const b of box) { const r = Math.hypot(b[2], b[3]); for (let i = Math.floor((b[0] - r) / 12); i <= Math.floor((b[0] + r) / 12); i++) for (let j = Math.floor((b[1] - r) / 12); j <= Math.floor((b[1] + r) / 12); j++) { const k = i + ':' + j; let L = BG.get(k); if (!L) BG.set(k, L = []); L.push(b); } }
  const inBox = (x, z, r) => (BG.get(cell(x, z)) || []).some(([a, b, w, d, c, s]) => { const X = x - a, Z = z - b; return Math.abs(X * c - Z * s) < w + r && Math.abs(X * s + Z * c) < d + r; });
  // тротуар другой дороги рядом (перекрёсток, съезд) — мимо
  const PT = []; for (const c of R.CH) for (let i = 0; i < c.p.length; i += 2) PT.push([c.p[i].x, c.p[i].z, RT[c.t].hwC, c]); const PG = new Map(); for (const p of PT) { const k = cell(p[0], p[1]); let L = PG.get(k); if (!L) PG.set(k, L = []); L.push(p); } const other = (x, z, c) => { const a = Math.floor(x / 12), b = Math.floor(z / 12); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of PG.get((a + i) + ':' + (b + j)) || []) if (p[3] !== c && Math.hypot(p[0] - x, p[1] - z) < p[2] + 1.6) return true; return false; };
  const add = [], kinds = new Set(); let wi = 0, ci = 0;
  for (const c of R.CH) { const T = RT[c.t], p = c.p; if (!T.city || p.length < 2) continue; const len = p[p.length - 1].s, m0 = 15, m1 = len - 15;
    for (const sd of [-1, 1]) for (const row of [0, 1]) { let i = 0; const step = row ? 15 : 13; for (let s = m0 + (row ? 6 : 2) + rnd() * 4 + (sd > 0 ? step / 2 : 0); s < m1; s += step * (0.8 + rnd() * 0.5)) {
      while (i < p.length - 2 && p[i + 1].s < s) i++; const a = p[i], b = p[i + 1], f = clamp((s - a.s) / Math.max(1e-3, b.s - a.s), 0, 1); if (a.tu || b.tu || a.br || b.br) continue; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, rx = -uz * sd, rz = ux * sd, X = a.x + dx * f, Z = a.z + dz * f;
      const k = row ? CURB[ci++ % CURB.length] : WALL[wi++ % WALL.length], P = PROP[k]; if (!P) continue; const along = k === 'c_bike1' || k === 'c_vespa', big = { c_ebox: 1.7, c_hotd: 1.3, c_bench2: 1.1, c_news: 1 }[k] || (along ? 0.95 : 0.5), dep = { c_hotd: 1.25, c_dump2: 0.55, c_bench2: 0.45, c_vend: 0.5 }[k] || 0.35, d = row ? T.hwC + (along ? 0.75 : 0.5) : T.hwO - dep - 0.2, x = X + rx * d, z = Z + rz * d;
      if (k === 'c_hotd' && T.sw < 4) continue; if (!free(x, z, big) || inBox(x, z, 0.3) || other(x, z, c)) continue; mark(x, z, big + (row ? 0.4 : 0.8));
      add.push({ k, x, z, r: along ? Math.atan2(ux, uz) + (rnd() - 0.5) * 0.25 : row ? Math.atan2(-rx, -rz) : Math.atan2(-rx, -rz), s: 0, w: 0, d: 0, f: 0, sc: 1, v: 0 }); kinds.add(k); } } }
  if (add.length < 8) return 0; ed.push(); for (const k of kinds) if (!kitReady(PROP[k])) ed.needKit(kitOf(PROP[k])); for (const o of add) ed.objs.add({ i: ed.oid++, ...o }); ed.changed(); return add.length;
}
