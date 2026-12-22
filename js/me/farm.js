// Ферма на острове: было — россыпь полей, теплиц и мельниц без дорожек; стало — хозяйство с планом. Всё, что стояло, осталось
// (поля, теплицы, мельницы, ветряки, техника), только расставлено ровно, а вокруг достроены дорожки, двор, сад, ограды и аллеи.
// Срабатывает один раз и только на карте, где эта ферма стоит на своих местах; отменяется кнопкой ↶.
const HP = Math.PI / 2;
// что стояло на острове: вид, x, z — по этому списку ферма узнаётся и убирается
const OLD = `a_wheat -56 -335 a_sun 173 -219 a_rice 269 -157 a_vine 274 -412 a_lav 74 -370 a_corn 284 -246 a_corn 400 -260 a_plough 404 -98 a_plough 399 -182 a_hay 185 -412 a_past 96 -289 a_gard 406 -346 a_gard 27 -292
f_silo 160 -292 f_silo 178 -349 f_silo 493 -336 f_silo 485 -362 f_silo 460 -344 f_silo 465 -314 f_green 208 -304 f_green 218 -320 f_green 225 -336 f_green 232 -348 f_green 240 -360 f_green 238 -292 f_green 245 -309 f_green 256 -323 f_green 264 -334 f_green 271 -349
f_turb 345 -323 f_turb 338 -200 f_turb 326 -122 f_turb 203 -171 f_turb 76 -225 f_tract 459 -106 f_tract 446 -184 f_tract 456 -277 f_tract 410 -310 f_comb 452 -390 f_comb 337 -279 f_comb 117 -401 f_comb 370 -413 f_trail 410 -405
f_bale 362 -387 f_bale 376 -389 f_bale 368 -397 f_bale 361 -401 f_bale 368 -390 f_bale 360 -397 f_bale 363 -398 f_bale 363 -394 f_bale 362 -392 f_bale 370 -394 f_bale 371 -397 f_bale 365 -394 f_bale 367 -391
f_coop 308 -354 f_coop 316 -356 f_coop 321 -350 f_coop 315 -347 f_coop 307 -345 f_hive 335 -351 f_hive 340 -347 f_hive 337 -344 f_hive 332 -346 f_wtow 297 -365 f_trou 303 -330 f_trou 318 -332 f_trou 333 -331 f_mill 462 -169 f_mill 464 -253 f_mill 465 -83 f_post 464 -207 f_post 458 -137`.split(/\s+/);

// дорожки: точки и связи (грунтовка), e — въезд с моста (конец проспекта)
const ROAD = {
  n: { a: [404, -386], b: [330, -378], c: [200, -378], d: [58, -377], f: [-10, -366], g: [-34, -338], h: [-28, -300], i: [14, -262], j: [70, -232], k: [200, -222], l: [330, -222], m: [332, -128], o: [350, -74], p: [392, -60], q: [436, -76], r: [449, -130], s: [449, -222], t: [448, -300], u: [438, -362], v: [330, -318], w: [278, -318], x: [200, -300] },
  e: 'ea ab bc cd df fg gh hi ij jk kl lm mo op pq qr rs st tu ua bv vl ls vw cx xk'.split(' '),
};
// поля: вид, x, z (центр), ширина, глубина (м), вариант
const FIELD = [
  ['a_hay', 98, -415, 80, 52], ['a_wheat', 188, -415, 84, 52], ['a_vine', 278, -415, 84, 52], ['a_mead', 360, -414, 60, 44, 2],
  ['a_gard', 18, -335, 68, 52, 1], ['a_lav', 94, -342, 64, 52], ['a_sun', 162, -342, 64, 52], ['a_gard', 40, -288, 44, 32, 0], ['a_mead', 96, -272, 52, 56, 0], ['a_past', 160, -266, 68, 72, 0],
  ['a_corn', 389, -337, 92, 60], ['a_wheat', 389, -264, 96, 64, 1], ['a_plough', 390, -182, 96, 60], ['a_cab', 390, -116, 88, 52],
  ['a_rice', 272, -188, 96, 48], ['a_tulip', 288, -126, 64, 48], ['a_corn', 182, -194, 56, 32], ['a_cab', 298, -252, 40, 40], ['a_plough', 390, -78, 60, 12],
];

// свой размер у каждого дерева: у кипариса это рост в метрах
const SC = { cypress: 12, olive: 0.55, bush: 1.7 };

export function farmPlan() {
  const L = [], add = (k, x, z, r = 0, o = {}) => L.push({ k, x, z, r, s: 0, w: 0, d: 0, f: 0, sc: 1, v: 0, ...o }); let seed = 77; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, jit = a => (rnd() - 0.5) * 2 * a;
  for (const [k, x, z, w, d, v = 0] of FIELD) add(k, x, z - d / 2, 0, { w: w / 4, d: d / 4, v, field: d });
  // ограда из секций по 4 м: от точки к точке, gate — проём (м от начала)
  const fence = (k, x0, z0, x1, z1, gaps = []) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 4), ux = (x1 - x0) / l, uz = (z1 - z0) / l, r = Math.atan2(-uz, ux); for (let i = 0; i < n; i++) { const s = (i + 0.5) * l / n; if (gaps.some(g => Math.abs(s - g) < 4.2)) continue; add(k, x0 + ux * s, z0 + uz * s, r); } };
  const row = (k, x0, z0, x1, z1, gap, o = {}) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / gap)); for (let i = 0; i <= n; i++) add(k, x0 + (x1 - x0) * i / n + jit(o.j ?? 0.5), z0 + (z1 - z0) * i / n + jit(o.j ?? 0.5), rnd() * 6.28, { sc: (o.sc ?? 1) * (SC[k] ?? 1) * (0.9 + rnd() * 0.2), v: o.vs ? rnd() * o.vs | 0 : 0, wood: 1 }); };

  // ---------- двор ----------
  // дом хозяев с палисадником, колодцем и беседкой
  add('b_chalet', 224, -350, 0); add('m_pick', 236, -340, 0.1); add('f_well', 212, -333, 0.3); add('c_gaz', 214, -362, 0); add('r_picnic', 222, -334, 0.4); add('c_bench', 224, -341.2, 0);
  fence('c_hedge', 207, -370, 240, -370); fence('c_hedge', 207, -370, 207, -326, []); for (const [x, z] of [[217, -341], [231, -341], [215, -345], [233, -347], [210, -352], [210, -344], [218, -328], [226, -328]]) add('n_flow', x + jit(0.6), z + jit(0.6), rnd() * 6, { sc: 1.5 + rnd() * 0.6 });
  // амбары, силосы, водонапорная башня
  add('b_barn', 256, -352, 0); add('b_barn', 272, -352, 0); add('b_barn', 288, -352, 0); for (const [x, z] of [[304, -364], [317, -364], [304, -354], [317, -354], [304, -344], [317, -344]]) add('f_silo', x, z, 0, { v: z < -360 ? 1 : 0 }); add('f_wtow', 246, -366, 0);
  // площадка техники вокруг конца дорожки
  add('f_tract', 262, -330, HP); add('f_tract', 262, -324, HP, { v: 1 }); add('f_trail', 262, -312, HP); add('f_comb', 268, -304, HP); add('r_barrel', 249, -345, 0); add('r_barrel', 250, -344, 1); add('r_crate', 263.8, -344.5, 0.2); add('r_crate', 280, -344.6, 0.5);
  for (let i = 0; i < 5; i++) add('f_bale', 290 + i * 2, -336, 0); for (let i = 0; i < 4; i++) add('f_bale', 291 + i * 2, -334, 0); for (let i = 0; i < 4; i++) add('f_bale', 290.4 + i * 2, -331.8, 0.2); add('f_stack', 302, -333, 0); add('f_stack', 308, -331, 1);
  // птичий двор за забором
  for (const [x, z, r] of [[216, -308, 0], [224, -308, 0], [232, -308, 0], [220, -299, 0], [229, -299, 0]]) add('f_coop', x, z, r); add('f_trou', 238, -302, HP); fence('c_fence', 208, -316, 244, -316, [32]); fence('c_fence', 208, -292, 244, -292); fence('c_fence', 208, -316, 208, -292); fence('c_fence', 244, -316, 244, -292);
  // теплицы: два ровных ряда по пять
  for (let i = 0; i < 5; i++) for (const z of [-270, -246]) add('f_green', 214 + i * 13, z, 0);
  add('f_well', 276, -284, 0); add('r_barrel', 274, -258, 0); add('r_barrel', 274, -256.6, 1);
  // старинные фонари: двор и главные перекрёстки
  for (const [x, z, r] of [[240, -330, 0], [282, -327, 0], [300, -323, 0], [256, -340, 0], [325, -372, 0], [205, -372, 0], [325, -228, 0], [205, -228, 0], [205, -294, 0], [324, -312, 0], [444, -228, 0], [417, -390.5, 0], [340, -132, 0], [64, -370, 0]]) add('c_lamp', x, z, r);

  // ---------- въезд ----------
  add('p_wood', 409.5, -406.5, 2.55, { t: 'Ферма' }); add('f_gate', 415.4, -393.5, -0.59); add('f_gate', 406.6, -399.5, -0.59);
  // ---------- скот ----------
  for (const [x, z] of [[140, -292], [150, -284], [146, -270], [158, -276], [170, -290], [180, -280], [176, -262], [164, -252], [148, -250], [136, -258], [184, -246], [170, -240], [154, -238], [138, -276]]) add('r_cow', x + jit(2), z + jit(2), rnd() * 6.28); add('f_trou', 188, -270, HP); add('f_trou', 188, -262, HP); add('f_hive', 128, -304, 0); 
  // пасека между лавандой и лугом
  for (let i = 0; i < 4; i++) add('f_hive', 74 + i * 9, -307, 0);
  // ---------- поля: пугала, техника, стога ----------
  for (const [x, z] of [[162, -330], [372, -108], [404, -330], [182, -190], [298, -262]]) add('f_scare', x, z, rnd() * 0.6); add('f_comb', 206, -424, HP); add('f_comb', 372, -250, HP); add('f_comb', 74, -404, -HP); add('f_tract', 372, -176, HP); add('f_tract', 382, -76, HP, { v: 1 }); for (const [x, z] of [[66, -428], [82, -394], [128, -432]]) add('f_stack', x, z, rnd() * 3);
  // ---------- мельницы вдоль восточного берега, ветряки — на южном ----------
  add('f_mill', 465, -272, 1.57); add('f_post', 464, -236, 1.57); add('f_mill', 465, -196, 1.57); add('f_post', 463, -160, 1.57); add('f_mill', 464, -106, 1.57);
  for (const [x, z, r] of [[62, -214, 0.3], [128, -200, 0.45], [214, -176, 0.6], [252, -104, 0.7], [364, -42, 0.9]]) add('f_turb', x, z, r); add('f_pump', 212, -238 + 4, 0.4);

  // ---------- зелень: аллея к дому, ряды у дорожек, рощицы по краям ----------
  for (const s of [-1, 1]) { row('linden', 392, -379 + s * 7, 216, -378 + s * 7.5, 22, { sc: 0.85, vs: 2 }); row('cypress', 330 + s * 7, -366, 330 + s * 7, -232, 15, { sc: 0.9 }); }
  row('birch', 60, -386, 180, -386, 20, { sc: 0.7, vs: 3 }); row('birch', 208, -214, 208, -168, 15, { sc: 0.7, vs: 3 }); row('linden', 128, -368, 128, -238, 18, { sc: 0.75, vs: 2 }); row('linden', 192, -366, 192, -318, 16, { sc: 0.75, vs: 2 });
  row('cypress', 441.5, -292, 441.5, -232, 12, { sc: 0.85 }); row('cypress', 441.5, -212, 441.5, -140, 12, { sc: 0.85 }); row('birch', 342, -146, 436, -146, 16, { sc: 0.65, vs: 3 }); row('bush', 346, -299, 432, -299, 6, { vs: 4 }); row('bush', 62, -311, 124, -311, 6, { vs: 4 }); row('bush', 240, -156, 318, -156, 6, { vs: 4 });
  for (const [x, z, n, R, k] of [[-14, -388, 6, 12, 'birch'], [30, -412, 6, 14, 'oak'], [472, -356, 7, 10, 'birch'], [470, -322, 6, 9, 'oak'], [330, -168, 5, 5, 'bush'], [424, -46, 7, 12, 'birch'], [92, -218, 7, 10, 'olive'], [-54, -318, 6, 10, 'olive'], [242, -78 - 50, 5, 9, 'olive'], [160, -172 - 6, 6, 8, 'olive'], [320, -92, 6, 10, 'oak']])
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rnd(), q = R * (0.35 + 0.65 * rnd()); add(k, x + Math.cos(a) * q, z + Math.sin(a) * q, rnd() * 6.28, { sc: (0.7 + rnd() * 0.35) * (SC[k] ?? 1), v: rnd() * 3 | 0, wood: 1 }); }
  return L;
}

// заменить старую россыпь на план; d — редактор
export function farmUp(ed, tools) {
  const { PROP, NAT, kitReady, kitOf, dims } = tools, W = ed.objs.list, cut = []; let hit = 0; const free = [...W.values()].filter(o => /^[af]_/.test(o.k) && o.x > -130 && o.x < 520 && o.z > -450 && o.z < -20);
  for (let i = 0; i < OLD.length; i += 3) { const k = OLD[i], x = +OLD[i + 1], z = +OLD[i + 2], j = free.findIndex(o => o.k === k && Math.hypot(o.x - x, o.z - z) < 2.5); if (j >= 0) { hit++; cut.push(free.splice(j, 1)[0]); } }
  if (hit < OLD.length / 3 * 0.7) return 0;   // ферму уже переделали руками — не трогаем
  const R = ed.roads, end = R.nearestNode(423, -414, 6); for (const e of R.edges.values()) { const A = R.nodes.get(e.a), B = R.nodes.get(e.b); for (const n of [A, B]) if (n !== end && n.x > -60 && n.x < 470 && n.z > -440 && n.z < -40) return 0; }   // свои дороги на острове — тоже
  if (end) for (const o of W.values()) if ((o.k === 'linden' || o.k === 'palmhi') && Math.hypot(o.x - end.x, o.z - end.z) < 12) cut.push(o);   // липа с разделителя закрывала въезд
  ed.push(); for (const o of cut) ed.objs.remove(o.i);
  const N = {}; for (const [k, [x, z]] of Object.entries(ROAD.n)) N[k] = R.addNode(x, z).id; if (end) N.e = end.id; for (const q of ROAD.e) if (N[q[0]] && N[q[1]]) R.addEdge(N[q[0]], N[q[1]], 'dirt', false);
  // поставленное руками сверх старой фермы не задеваем
  const keep = [...W.values()].filter(o => o.x > -130 && o.x < 520 && o.z > -470 && o.z < -20 && !NAT[o.k]), T = ed.ter, segs = ROAD.e.filter(q => N[q[0]]).map(q => [ROAD.n[q[0]] || [end.x, end.z], ROAD.n[q[1]]]), road = (x, z) => segs.reduce((m, [a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.min(m, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)); }, 1e9);
  let n = 0; for (const { field, wood, ...o } of farmPlan()) {
    if (wood && (T.h(o.x, o.z) < 1 || road(o.x, o.z) < 5)) continue; if (!field && keep.some(q => Math.hypot(q.x - o.x, q.z - o.z) < 4)) continue;
    const D = PROP[o.k] || NAT[o.k]; if (!D) continue; if (field) o.z += field / 2; if (!kitReady(D)) ed.needKit(kitOf(D)); ed.objs.add({ i: ed.oid++, ...o }); n++;
  }
  R.dirty = true; ed.changed(); return n;
}
