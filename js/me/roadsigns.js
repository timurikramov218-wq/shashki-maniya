// Знаки, таблички и щиты над дорогой по всей карте: главная/уступи, переходы, скорость, повороты, спуски, туннели, километровые столбы,
// названия улиц, указатели и рамки с направлениями. Направления настоящие — по кратчайшему пути до мест, которые есть на карте.
import { RT } from './roads.js';
import { clamp } from './common.js';
import { plan } from './park.js';

const AVE = ['Морской просп.', 'Липовый просп.', 'Звёздный просп.', 'Садовый просп.', 'Южный просп.', 'Северный просп.', 'Солнечный просп.', 'Речной просп.', 'Кленовый просп.', 'Янтарный просп.'];
const STR = ['ул. Садовая', 'ул. Лесная', 'ул. Виноградная', 'ул. Вишнёвая', 'ул. Школьная', 'ул. Рассветная', 'ул. Тихая', 'ул. Сиреневая', 'ул. Берёзовая', 'ул. Каштановая', 'ул. Озёрная', 'ул. Мельничная', 'ул. Полевая', 'ул. Весенняя', 'ул. Цветочная', 'ул. Ореховая', 'ул. Кедровая', 'ул. Луговая'];
const SPD = { st4: 3, bul: 4, dbl: 3, street: 2, amr: 3, avenue: 4, road: 7, dirt: 2, hwy: 8 }, RANK = { hwy: 5, bul: 4.6, dbl: 4.3, avenue: 4, st4: 3.5, road: 3, street: 2, amr: 2, dirt: 1, drag: 0 }, LED = ['ДЕРЖИ ДИСТАНЦИЮ', 'ПРИСТЕГНИ РЕМЕНЬ', 'СКОРОСТЬ 110'];
const wr = a => Math.atan2(Math.sin(a), Math.cos(a));

// места, до которых есть смысл показывать дорогу
function places(W) {
  const L = [...W.values()], P = [], mid = (n, f, min = 1, pick) => { let A = L.filter(f); if (A.length < min) return; if (pick) { let b = null; for (const o of A) { const k = A.filter(q => Math.hypot(q.x - o.x, q.z - o.z) < 160).length; if (!b || k > b[0]) b = [k, o]; } A = A.filter(q => Math.hypot(q.x - b[1].x, q.z - b[1].z) < 160); if (A.length < min) return; } P.push({ n, x: A.reduce((s, o) => s + o.x, 0) / A.length, z: A.reduce((s, o) => s + o.z, 0) / A.length }); };
  const box = (n, x, z, r, min) => { const k = L.filter(o => /^(e_|b_(modern|brick|chalet|wood)|house|villa|shop|palazzo)/.test(o.k) && Math.hypot(o.x - x, o.z - z) < r).length; if (k >= min) P.push({ n, x, z }); };
  mid('Центр', o => /^(b_sky|b_ztow|tower|apt)/.test(o.k), 4, true); mid('Замок', o => o.k === 'castle'); mid('Маяк', o => o.k === 'b_light'); mid('Ферма', o => /^f_(mill|comb|silo|green)/.test(o.k), 4, true); mid('Парк', o => o.k === 'g_park'); mid('Пляж', o => o.k === 'r_umb', 5, true); mid('Стадион', o => o.k === 'k_foot');
  box('Посёлок', 110, 180, 230, 6); box('Старая деревня', 800, -760, 170, 4); mid('Перевал', o => o.k === 'p_wood' && /перевал/i.test(o.t || '')); mid('Озеро', o => o.k === 'r_pier' && Math.hypot(o.x + 80, o.z - 370) < 90); return P;
}

// zone(c) — только дороги районов (Ташкент-Сити, Мирабад, Дубай, Амирсой): одни знаки, без щитов и указателей; такие знаки ставятся при каждой загрузке и в карту не записываются
export function signsUp(ed, tools, zone) {
  const { PROP, NAT, BLD, kitReady, kitOf, dims } = tools, R = ed.roads, W = ed.objs.list, CH = R.CH.filter(c => c.p.length > 1 && RT[c.t] && (zone || !c.z)), IN = c => !zone || zone(c); if (!CH.length) return 0;
  const len = c => c.p[c.p.length - 1].s, C0 = 12, cell = (x, z) => Math.floor(x / C0) + ':' + Math.floor(z / C0), J = id => R.isJ(id);
  // точка на дороге: сторона dir = 1 — по ходу цепочки, −1 — навстречу; s считается от начала пути водителя
  const at = (c, dir, s) => { const p = c.p, S = clamp(dir > 0 ? s : len(c) - s, 0, len(c)); let a = 0, b = p.length - 1; while (b - a > 1) { const m = a + b >> 1; if (p[m].s <= S) a = m; else b = m; } const A = p[a], B = p[b], f = clamp((S - A.s) / Math.max(1e-3, B.s - A.s), 0, 1), l = Math.hypot(B.x - A.x, B.z - A.z) || 1; return { x: A.x + (B.x - A.x) * f, z: A.z + (B.z - A.z) * f, y: A.y + (B.y - A.y) * f, hx: (B.x - A.x) / l * dir, hz: (B.z - A.z) / l * dir, bad: !!(A.tu || B.tu || A.br || B.br), tu: !!(A.tu || B.tu) }; };
  // что уже стоит
  const G = new Map(), BG = new Map(), TG = new Map(), KG = [], hash = (M, x, z, r, v) => { for (let a = Math.floor((x - r) / C0); a <= Math.floor((x + r) / C0); a++) for (let b = Math.floor((z - r) / C0); b <= Math.floor((z + r) / C0); b++) { const k = a + ':' + b; let L = M.get(k); if (!L) M.set(k, L = []); L.push(v); } };
  const mark = (x, z, r) => hash(G, x, z, r + 1, [x, z, r]), free = (x, z, r) => !(G.get(cell(x, z)) || []).some(([a, b, q]) => (a - x) ** 2 + (b - z) ** 2 < (q + Math.min(r, 0.9)) ** 2);
  for (const o of W.values()) { const P = PROP[o.k]; if (P?.park) { const L = plan(o.t); for (const a of L.E) for (const d of [2, 5]) mark(o.x + Math.cos(a) * (L.at(a) + d), o.z + Math.sin(a) * (L.at(a) + d), 3); }   // вход в парк не загораживаем
    if (P?.field || P?.park || o.k === 'h_pave') continue; if (NAT[o.k]) { mark(o.x, o.z, o.k === 'bush' ? 0.9 : 0.8); if (o.k !== 'bush') hash(TG, o.x, o.z, 4, [o.x, o.z]); } else if (BLD[o.k] || P?.bld || P?.pad) { const [w, d] = dims(o), r = Math.hypot(w, d) + 1; hash(BG, o.x, o.z, r, [o.x, o.z, w + 0.3, d + 0.3, Math.cos(o.r), Math.sin(o.r)]); } else if (P) { if (P.side === 'over') { const c = Math.cos(o.r) * (o.w || 16) / 2, s = Math.sin(o.r) * (o.w || 16) / 2; mark(o.x + c, o.z - s, 0.6); mark(o.x - c, o.z + s, 0.6); } else { const [w, d] = dims(o); mark(o.x, o.z, Math.min(4, Math.max(w, d))); } if (P.sign || P.c === 'plate') KG.push([o.k, o.x, o.z, -Math.sin(o.r), -Math.cos(o.r)]); } }
  for (const [x, z] of R.lampPts || []) mark(x, z, 0.35); for (const n of R.nodes.values()) for (const [x, z] of n.posts || []) mark(x, z, 0.4);
  if (zone) for (const D of [ed.tc, ...ed.tc.subs]) for (const [x, z, r] of D.circ) mark(x, z, Math.min(r, 1.2) + 0.1); const solid = (x, z) => { if (!zone) return false; const D = ed.tc.sub(x, z); return D ? D.busy?.(x, z) || D.sunk?.(x, z) || D.cls?.(x, z) === 8 : ed.tc.has(x, z) && ed.tc.busy?.(x, z); };
  const inBox = (x, z, r) => (BG.get(cell(x, z)) || []).some(([a, b, w, d, c, s]) => { const X = x - a, Z = z - b; return Math.abs(X * c - Z * s) < w + r && Math.abs(X * s + Z * c) < d + r; });
  const PG = new Map(); for (const c of CH) for (const p of c.p) hash(PG, p.x, p.z, RT[c.t].hwC + 1, [p.x, p.z, RT[c.t].hwC, c, p.y]); const other = (x, z, c, y, m = 0.7) => (PG.get(cell(x, z)) || []).some(p => p[3] !== c && Math.hypot(p[0] - x, p[1] - z) < p[2] + m && Math.abs(p[4] - y) < 6);
  const tree = (x, z, r) => (TG.get(cell(x, z)) || []).some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < r * r), same = (k, x, z, hx, hz, r) => KG.some(([q, a, b, c, d]) => q === k && Math.abs(a - x) < r && Math.abs(b - z) < r && c * hx + d * hz > 0.6);
  const add = [], TRY = [0, 2, -2, 4, -4, 6, -6, 9, -9];
  // знак справа (или слева, sd = −1) от водителя; места нет — чуть дальше или ближе
  const put = (k, c, dir, s, o = {}) => { const P = PROP[k], T = RT[c.t], L = len(c), sd = o.sd || 1, hw = P.make ? Math.min(3, { p_dir: 1.65, p_town: 1.3, p_street: 1.2, p_wood: 1.1, p_chev: 0.6, p_num: 0.3, p_board: 3 }[k] || 0.8) : 0.4;
    for (const t of o.fix ? TRY.slice(0, 3) : TRY) { const S = s + t; if (S < 1.5 || S > L - 1.5) continue; const q = at(c, dir, S); if (q.bad) continue; const u = (T.sw > 0 ? T.hwC + 0.55 + (P.make ? hw * 0.5 : 0) : T.hwO + 0.5 + hw) * sd, x = q.x - q.hz * u, z = q.z + q.hx * u;
      if (same(k, q.x, q.z, q.hx, q.hz, o.gap || 30)) return false; if (!free(x, z, hw + 0.3) || solid(x, z) || inBox(x, z, 0.4) || other(x, z, c, q.y) || k !== 'p_chev' && add.some(a => a.k !== 's_zebra' && a.k !== 'p_chev' && Math.abs(a.x - x) < 6 && Math.abs(a.z - z) < 6 && Math.hypot(a.x - x, a.z - z) < 6) || ed.ter.h(x, z) < 0.15) continue;
      mark(x, z, Math.max(0.5, Math.min(1.6, hw))); KG.push([k, x, z, q.hx, q.hz]); add.push({ k, x, z, r: Math.atan2(-q.hx, -q.hz), s: 0, w: 0, d: 0, f: 0, sc: 1, v: o.v || 0, ...(o.t ? { t: o.t } : {}) }); return true; } return false; };
  // рамка над дорогой: ноги за тротуаром, крона дерева не должна закрывать щиты
  const over = (k, c, dir, s, t, v = 0, gap = 90) => { const T = RT[c.t], L = len(c), w = clamp(Math.ceil(T.hwO + 0.4) * 2, 8, 44); for (const d of [0, 3, -3, 6, -6, 9, -9, 12, 16, 20, 25]) { const S = s - d; if (S < 24 || S > L - 14) continue; const q = at(c, dir, S); if (q.bad || same(k, q.x, q.z, q.hx, q.hz, gap)) continue; let ok = 1; for (const e of [-1, 1]) { const x = q.x - q.hz * e * w / 2, z = q.z + q.hx * e * w / 2; if (!free(x, z, 0.5) || inBox(x, z, 0.4) || other(x, z, c, q.y, 1) || ed.ter.h(x, z) < 0.15 || Math.abs(ed.ter.h(x, z) - q.y) > 2.2) { ok = 0; break; } }
      for (let e = -w / 2; ok && e <= w / 2; e += 2) if (tree(q.x - q.hz * e, q.z + q.hx * e, 3)) ok = 0; if (!ok) continue;
      for (const e of [-1, 1]) mark(q.x - q.hz * e * w / 2, q.z + q.hx * e * w / 2, 0.7); KG.push([k, q.x, q.z, q.hx, q.hz]); add.push({ k, x: q.x, z: q.z, r: Math.atan2(-q.hx, -q.hz), s: 0, w, d: 0, f: 0, sc: 1, v, t }); return true; } return false; };
  const proj = (x, z, r) => { let b = null, bd = r * r; for (const c of CH) for (const p of c.p) { if (p.tu) continue; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = { c, p }; } } if (!b) return null; const l = Math.hypot(b.p.dx, b.p.dz) || 1; return { c: b.c, s: b.p.s, d: Math.sqrt(bd), u: (-(x - b.p.x) * b.p.dz + (z - b.p.z) * b.p.dx) / l }; };

  // ---------- кто куда ведёт ----------
  const ADJ = new Map(), arm = (id, c, dir) => { let L = ADJ.get(id); if (!L) ADJ.set(id, L = []); L.push({ c, dir, to: dir > 0 ? c.nb : c.na }); }; for (const c of CH) { arm(c.na, c, 1); arm(c.nb, c, -1); }
  const PLC = places(W).map(P => { const q = proj(P.x, P.z, 240); if (!q) return null; const D = new Map([[q.c.na, q.s]]); D.set(q.c.nb, Math.min(D.get(q.c.nb) ?? 1e9, len(q.c) - q.s)); const O = new Set(D.keys()); while (O.size) { let u = null, m = 1e9; for (const k of O) if (D.get(k) < m) { m = D.get(k); u = k; } O.delete(u); for (const a of ADJ.get(u) || []) { const v = m + len(a.c); if (v < (D.get(a.to) ?? 1e9)) { D.set(a.to, v); O.add(a.to); } } } return { ...P, q, D }; }).filter(Boolean);
  // c, dir — по какой дороге подъезжаем; ответ: [поворот, место, метры]
  const heads = (c, dir) => { const id = dir > 0 ? c.nb : c.na, L = len(c), h = at(c, dir, L), out = []; for (const P of PLC) { let b = null; for (const a of ADJ.get(id) || []) { const back = a.c === c && a.dir === -dir, on = P.q.c === a.c ? (a.dir > 0 ? P.q.s : len(a.c) - P.q.s) : 1e9, v = Math.min(on, len(a.c) + (P.D.get(a.to) ?? 1e9)); if (!b || v < b.v) b = { a, v, back }; } if (!b || b.back || b.v < 40 || b.v > 6000) continue; const g = at(b.a.c, b.a.dir, 3), t = wr(Math.atan2(g.hz, g.hx) - Math.atan2(h.hz, h.hx)); out.push([Math.abs(t) < 0.7 ? 0 : t < 0 ? -1 : 1, P.n, b.v, b.a]); } return out.sort((a, b) => a[2] - b[2]); };

  // ---------- названия улиц ----------
  const NM = new Map(), F = CH.filter(c => RT[c.t].city).sort((a, b) => len(b) - len(a)); { let ai = 0, si = 0; const nx = (c, id, dir) => { const e = at(c, dir, len(c)); let b = null; for (const a of ADJ.get(id) || []) { if (a.c === c || NM.has(a.c) || a.c.t !== c.t) continue; const g = at(a.c, a.dir, 2), k = e.hx * g.hx + e.hz * g.hz; if (k > 0.8 && (!b || k > b.k)) b = { ...a, k }; } return b; };
    for (const c of F) { if (NM.has(c)) continue; const A = c.t === 'avenue'; if (!A && len(c) < 26) { NM.set(c, ''); continue; } const nm = A ? AVE[ai++ % AVE.length] : STR[si++ % STR.length]; NM.set(c, nm); for (const d of [1, -1]) { let q = { c, dir: d, to: d > 0 ? c.nb : c.na }; for (let i = 0; i < 12; i++) { const n = nx(q.c, q.to, q.dir); if (!n) break; NM.set(n.c, nm); q = n; } } } }

  // ---------- перекрёстки ----------
  for (const n of R.nodes.values()) { if (!J(n.id)) continue; const A = (ADJ.get(n.id) || []).map(a => ({ ...a, k: RANK[a.c.t], g: at(a.c, a.dir, 2) })); if (A.length < 3) continue; const top = Math.max(...A.map(a => a.k)), T = A.filter(a => a.k === top), Q = T.length > 1 ? T : A; let pr = null; for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) { const d = Q[i].g.hx * Q[j].g.hx + Q[i].g.hz * Q[j].g.hz; if (!pr || d < pr.d) pr = { d, a: Q[i], b: Q[j] }; }
    for (const a of A) { if (!IN(a.c)) continue; const c = a.c, L = len(c), dir = -a.dir, city = RT[c.t].city, main = a === pr.a || a === pr.b, hw = c.t === 'hwy'; if (L < 18) continue;   // подъезжаем по этой дороге
      if (city && !n.tl) put('s_zebra', c, dir, L - 5.2, { fix: true, gap: 12 }); if (!(hw && main)) put(main ? 's_main' : c.t === 'dirt' && top > 2 ? 's_stop' : 's_yield', c, dir, L - (city && !n.tl ? 11 : 8), { gap: 14 });
      if (n.tl && L > 130 && !(city && c.t === 'street')) put('s_lights', c, dir, L - 60, { gap: 50 }); else if (!n.tl && !city && main && L > 130) put('s_cross', c, dir, L - (hw ? 90 : 55), { gap: 60 });
      if (zone) { if (n.tl && L > 40) put('s_main', c, dir, L - 26, { gap: 40 }); if (L > 60) put('s_nostop', c, a.dir, 12, { gap: 50 }); continue; }
      if (NM.get(c) && L > 30) put('p_street', c, a.dir, 9, { t: NM.get(c), gap: 40, v: 0 });
      // куда ведут дороги: над широкими — рамка, у просёлков — стрелка
      const H = heads(c, dir); if (!H.length) continue; const pick = [-1, 0, 1].map(t => { const l = H.filter(h => h[0] === t); return l.length ? [t, [...new Set(l.map(h => h[1]))].slice(0, 2)] : null; }).filter(Boolean);
      if ((c.t === 'avenue' || c.t === 'hwy') && L > 95) { const t = pick.map(([d, l]) => (d < 0 ? '← ' : d > 0 ? '' : '↑ ') + l.join(', ') + (d > 0 ? ' →' : '')).join('|').slice(0, 80); over('p_gantry', c, dir, L - (hw ? 110 : 48), t, hw ? 0 : 1); }
      else if ((c.t === 'road' || c.t === 'dirt') && L > 50) { const h = H.find(h => h[0]) || null; if (h) c.t === 'dirt' ? put('p_wood', c, dir, L - 20, { t: (h[0] < 0 ? '← ' : '') + h[1] + (h[0] > 0 ? ' →' : ''), gap: 40 }) : put('p_dir', c, dir, L - 24, { t: h[1], v: (h[0] < 0 ? 1 : 0) + 2, gap: 40 }); } } }

  // ---------- вдоль дорог ----------
  let km = 0, led = 0; for (const c of [...CH].sort((a, b) => len(b) - len(a))) { const L = len(c), T = RT[c.t], hwy = c.t === 'hwy'; if (c.t === 'drag' || !IN(c)) continue;
    if (zone && T.city && L > 120) for (let k = 1, m = Math.max(1, Math.round(L / 170)); k <= m; k++) { const s = L * (k - 0.5) / m; if (s > 40 && s < L - 40 && put('s_zebra', c, 1, s, { gap: 40 })) put('s_zebra', c, -1, L - s, { gap: 12, fix: true }); }
    for (const dir of [1, -1]) { const from = dir > 0 ? c.na : c.nb, to = dir > 0 ? c.nb : c.na, arms = id => (ADJ.get(id) || []).filter(a => a.c !== c);
      if (L > 100) for (let s = 24; s < L - 60; s += hwy ? 620 : zone ? 200 : 420) put('s_speed', c, dir, s, { v: SPD[c.t], gap: 60 });
      if (hwy && L > 250 && arms(from).some(a => a.c.t !== 'hwy')) put('s_mway', c, dir, 44, { gap: 90 });
      if (zone && T.city && L > 90) { put('s_park', c, dir, L * 0.36, { gap: 160 }); if (L > 200) put('s_kids', c, dir, L * 0.62, { gap: 400 }); }
      // начало и конец города
      if (!zone && !T.city && L > 150) { const ctr = PLC[0]?.n === 'Центр' ? PLC[0] : null, q = at(c, dir, L); if (ctr && arms(to).some(a => RT[a.c.t].city) && Math.hypot(q.x - ctr.x, q.z - ctr.z) < 650) { put('p_town', c, dir, L - 34, { t: 'Сольмара', v: 0, gap: 120 }); put('p_town', c, -dir, 34, { t: 'Сольмара', v: 1, gap: 120 }); } }
      if (!ADJ.get(to) || ADJ.get(to).length === 1 && !J(to)) if (L > 70) put('s_dead', c, dir, 16, { gap: 40 });
      // повороты
      const B = [], st = 5, lim = { hwy: 150, road: 75, avenue: 60, street: 30, amr: 30, dirt: 34 }[c.t], hd = s => { const q = at(c, dir, s); return Math.atan2(q.hz, q.hx); }; let cur = null; for (let s = 10; s < L - 10; s += st) { const t = wr(hd(s + st) - hd(s - st)) / (2 * st), sg = Math.abs(t) > 1 / lim ? Math.sign(t) : 0; if (sg && cur && cur.sg === sg && s - cur.b < 16) { cur.b = s; cur.t += wr(hd(s + st / 2) - hd(s - st / 2)); } else if (sg) { cur = { sg, a: s, b: s, t: wr(hd(s + st / 2) - hd(s - st / 2)) }; B.push(cur); } }
      const V = B.filter(b => Math.abs(wr(hd(b.b + 6) - hd(b.a - 6))) > (T.city ? 0.75 : 0.5)); let skip = -1; V.forEach((b, i) => { const w = hwy ? 70 : T.city ? 32 : 42; if (b.a > skip) { let n = i; while (n + 1 < V.length && V[n + 1].a - V[n].b < 90) n++; if (n - i >= 2) { put('s_wind', c, dir, b.a - w, { gap: 60 }); skip = V[n].b; } else put(b.sg > 0 ? 's_curver' : 's_curvel', c, dir, b.a - w, { gap: 30 }); }
      });
      // крутой спуск, туннель, скала над дорогой
      let dn = 0; for (let s = 10; s + 40 < L; s += 10) { const g = (at(c, dir, s).y - at(c, dir, s + 40).y) / 40; if (g > 0.075) { if (!dn) put('s_steep', c, dir, Math.max(6, s - 20), { gap: 120 }); dn = 1; } else if (g < 0.03) dn = 0; }
      let tu = false; for (let s = 5; s < L; s += 5) { const q = at(c, dir, s).tu; if (q && !tu) put('s_tun', c, dir, Math.max(4, s - 38), { gap: 80 }); tu = q; }
      if (!T.city) for (let s = 40; s < L - 40; s += 20) { const q = at(c, dir, s); if (q.bad) continue; const u = T.hwO + 9; if (ed.ter.h(q.x - q.hz * u, q.z + q.hx * u) - q.y > 5) { put('s_stones', c, dir, s, { gap: 260 }); s += 260; } }
      if (!T.city && L > 320) for (let s = 180; s < L - 120; s += 560) { const q = at(c, dir, s); let k = 0; for (let e = -36; e <= 36; e += 12) for (let f = -36; f <= 36; f += 12) k += (TG.get(cell(q.x + e, q.z + f)) || []).length; if (k > 22) put('s_deer', c, dir, s, { gap: 200 }); }
      if (hwy && L > 700) for (let s = dir > 0 ? 420 : 520; s < L - 300; s += 1300) if (over('p_led', c, dir, s, LED[led % LED.length], 0, 200)) led++; }
    if (hwy && L > 400) for (let s = 250; s < L - 50; s += 500) { km++; put('p_num', c, 1, s, { t: String(km), gap: 60 }); } }

  // ---------- у нужных мест ----------
  if (zone) { for (const k of new Set(add.map(a => a.k))) if (!kitReady(PROP[k])) ed.needKit(kitOf(PROP[k])); for (const o of add) ed.objs.add({ i: ed.oid++, tmp: 1, ...o }); return add.length; }
  const svc = { e_azs: 's_fuel', b_gast: 's_food', k_foot: 's_kids', k_swing: 's_kids', g_tower: 's_kids', g_pic: 's_food' }; for (const o of W.values()) { const k = svc[o.k] || (/^d_(park|lot)/.test(o.k) ? 's_park' : /^c_(bus|stop)/.test(o.k) ? 's_bus' : /^d_bump/.test(o.k) ? 's_bump' : null); if (!k) continue; const q = proj(o.x, o.z, 75); if (!q) continue; const L = len(q.c); for (const dir of k === 's_bump' ? [1, -1] : [q.u > 0 ? 1 : -1]) put(k, q.c, dir, Math.max(12, (dir > 0 ? q.s : L - q.s) - (k === 's_bus' || k === 's_park' ? 6 : 28)), { gap: 70 }); }
  if (add.length < 3) return 0; ed.push(); for (const k of new Set(add.map(a => a.k))) if (!kitReady(PROP[k])) ed.needKit(kitOf(PROP[k])); for (const o of add) ed.objs.add({ i: ed.oid++, ...o }); ed.changed(); return add.length;
}
