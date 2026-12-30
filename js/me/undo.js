// Портофино, Дубай и Амирсой убраны из города. В уже сохранённых городах они могли остаться: здесь такой город возвращается к виду без них.
// Клетки 64 м, где районы меняли карту, берутся из общего города (base), остальное — как у игрока.
import { EX, EZ, GX, GZ, NV, RES } from './common.js';

const W = 51, M = Uint8Array.from(atob('AAB/////4AAH/////AAA/////4AAD/////AAAf////4AAD/////AAAf////4AAD/////AAAf////4AAP/////AAH/////4AA////+/AAD////34AAH///+/AADf///j4AAE///wfAAAB//wD4AAAD/8AfAAAAn+AB4AAAMIAAPAAADAAAAYAAAQAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAH//wAAAAA//+AAAAAAA='), c => c.charCodeAt(0)), ROADS = new Set(['pfr', 'pfl', 'dbl', 'amr']), KINDS = /^(datep|snowfir|acacia|b_(myacht|yacht2|sloop|open|schoon|cruise|rib|gozzo|mbuoy|fish|row))$/;
const was = (x, z) => { const i = Math.floor((x - GX) / 64), j = Math.floor((z - GZ) / 64); if (x > EX || z > EZ || i < 0 || j < 0 || i >= W || j >= W) return true; const k = j * W + i; return (M[k >> 3] & 128 >> (k & 7)) > 0; };
export const hasOld = d => !!(d.pf || d.du || d.am);
export function districtsOff(d, g, base, gb) {
  const H = g.H.slice(), P = g.P.slice(); for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) if (was(GX + i * RES, GZ + j * RES)) { const k = j * NV + i; H[k] = gb.H[k]; P.set(gb.P.subarray(k * 4, k * 4 + 4), k * 4); }
  const by = L => new Map(L.map(o => [o[0], o])), same = (a, b, x) => !!b && a[x] === b[x] && a[x + 1] === b[x + 1];
  // перекрёстки и дороги
  const BN = by(base.nodes), had = new Set(d.edges.flatMap(e => [e[1], e[2]])), N = new Map(); for (const n of d.nodes) if (!was(n[1], n[2]) || same(n, BN.get(n[0]), 1)) N.set(n[0], n.slice());
  const back = new Set(); for (const n of base.nodes) if (!N.has(n[0]) && was(n[1], n[2])) { N.set(n[0], n.slice()); back.add(n[0]); }
  const E = [], pair = new Set(), ids = new Set(), key = e => Math.min(e[1], e[2]) + ':' + Math.max(e[1], e[2]), cutN = new Set(); for (const e of d.edges) { if (!N.has(e[1]) || !N.has(e[2]) || back.has(e[1]) || back.has(e[2]) || ROADS.has(e[3])) { cutN.add(e[1]); cutN.add(e[2]); continue; } E.push(e.slice()); pair.add(key(e)); ids.add(e[0]); }
  let eid = [...d.edges, ...base.edges].reduce((q, e) => Math.max(q, e[0]), 0) + 1; for (const e of base.edges) if (N.has(e[1]) && N.has(e[2]) && !pair.has(key(e)) && (back.has(e[1]) || back.has(e[2]) || was(...N.get(e[1]).slice(1, 3)) && was(...N.get(e[2]).slice(1, 3)))) { const q = e.slice(); if (ids.has(q[0])) q[0] = eid++; ids.add(q[0]); E.push(q); }
  for (const i of cutN) if (same(N.get(i) || [], BN.get(i), 1)) N.get(i)[3] = BN.get(i)[3];   // перекрёсток, к которому подходил мост, снова как был
  const use = new Set(E.flatMap(e => [e[1], e[2]])); for (const i of [...N.keys()]) if (!use.has(i) && had.has(i)) N.delete(i);
  // предметы
  const BO = by(base.objs), O = d.objs.filter(o => !KINDS.test(o[1]) && (!was(o[2], o[3]) || same(o, BO.get(o[0]), 2))), have = new Set(O.map(o => o[0])); let oid = [...d.objs, ...base.objs].reduce((q, o) => Math.max(q, o[0]), 0) + 1; const taken = new Set(d.objs.filter(o => !was(o[2], o[3])).map(o => o[0]));
  for (const o of base.objs) if (was(o[2], o[3]) && !have.has(o[0])) { const q = o.slice(); if (taken.has(q[0])) q[0] = oid++; O.push(q); }
  const { pf, du, am, ...r } = d; void [pf, du, am]; return [{ ...r, nodes: [...N.values()], edges: E, objs: O }, { H, P }];
}
