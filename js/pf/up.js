// Портофино — на месте двух островов к югу от города. Данные — maps/portofino.json (tools/pf/gen.py). pfUp один раз добавляет его
// в карту игрока: землю на месте островов, дороги, мост с большой земли, деревья и лодки. Остальное на карте не меняется.
import { GX, GZ, GZ2, NV, RES } from '../me/common.js';

export const raw = async s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); };
// высоты строками, в каждой строке — разница с соседом слева
export const grid = async (s, n) => { const u = await raw(s), v = new Int16Array(u.buffer, 0, u.length >> 1), o = new Int16Array(v.length); for (let i = 0; i < v.length; i++) o[i] = i % n ? o[i - 1] + v[i] : v[i]; return o; };
export async function pfOpen(j) { if (!j.H) { j.H = await grid(j.h, j.ni); j.P = await raw(j.p); j.M = await raw(j.m); j.j0 += (GZ2 - GZ) / RES; j.pf.SG = await grid(j.pf.sg[4], j.pf.sg[2]); j.h = j.p = j.pf.sg[4] = ''; } return j; }
export function pfUp(d, g, j) {
  const H = g.H.slice(), P = g.P.slice(); for (let b = 0; b < j.nj; b++) for (let a = 0; a < j.ni; a++) { const k = (j.j0 + b) * NV + j.i0 + a, q = b * j.ni + a; H[k] = j.H[q]; for (let c = 0; c < 4; c++) P[k * 4 + c] = j.P[q * 4 + c]; }
  const N = d.nodes.map(n => n.slice()), E = d.edges.map(e => e.slice()), n0 = N.reduce((q, n) => Math.max(q, n[0]), 0); let eid = E.reduce((q, e) => Math.max(q, e[0]), 0) + 1, oid = d.objs.reduce((q, o) => Math.max(q, o[0]), 0) + 1, nid = n0 + j.nodes.length + 1;
  // мост: от ближайшей дороги на берегу (кроме тупиков и съездов) — к береговой дороге
  const end = j.nodes.find(n => n[0] === j.north), deg = new Map(); for (const e of E) for (const i of [e[1], e[2]]) deg.set(i, (deg.get(i) || 0) + 1);
  let best = null, bs = 420; for (const n of N) { const s = Math.hypot(n[1] - end[1], n[2] - end[2]) + (deg.get(n[0]) === 2 ? 0 : 60); if (n[2] < end[2] - 60 && s < bs) { bs = s; best = n; } }
  for (const [i, x, z, l] of j.nodes) N.push([n0 + i, x, z, l]); for (const [a, b, t, l] of j.edges) E.push([eid++, n0 + a, n0 + b, t, l]);
  if (best) { best[3] = 1; const dx = best[1] - end[1], dz = best[2] - end[2], l = Math.hypot(dx, dz), m = [nid++, Math.round((best[1] - dx / l * 34) * 10) / 10, Math.round((best[2] - dz / l * 34) * 10) / 10, 0]; N.push(m); E.push([eid++, n0 + j.north, m[0], 'pfr', 1, 0, 6, 8], [eid++, m[0], best[0], 'pfr', 1]); }
  const x1 = GX + (j.i0 + j.ni) * RES, O = d.objs.filter(o => !(o[2] < x1 && o[3] > -100)); for (const [k, x, z, r, s, v] of j.objs) O.push([oid++, k, x, z, r, 0, 0, 0, 0, s, v]);
  return [{ ...d, nodes: N, edges: E, objs: O, pf: 1 }, { H, P }];
}
