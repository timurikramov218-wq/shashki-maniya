// Дубай — на северо-востоке карты, на месте прежнего посёлка, фермы и курорта. Данные — maps/dubai.json (tools/du/gen.py).
// duUp один раз добавляет его в карту игрока: землю, дороги, мост с юга. Остальной город не меняется.
import { NV, RES, GX, GZ } from '../me/common.js';
import { grid, raw } from '../pf/up.js';

const bits = (u, n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = u[i >> 3] >> (7 - (i & 7)) & 1; return o; };
export async function duOpen(j) { if (!j.H) { const n = j.ni * j.nj; j.H = await grid(j.h, j.ni); j.P = await raw(j.p); j.M = bits(await raw(j.m), n); j.K = bits(await raw(j.k), n); j.h = j.p = j.m = j.k = ''; } return j; }
// что убирается: всё, что стояло на месте Дубая
export const gone = (x, z) => x > -640 && z < -1590 || x > -1080 && z < -1165 && z > -1700 && !(x < -1000 && z > -1400) || x > -330 && z < -960;
const inR = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) if (R[i + 1] > z !== R[j + 1] > z && x < (R[j] - R[i]) * (z - R[i + 1]) / (R[j + 1] - R[i + 1]) + R[i]) c = !c; return c; };
export const onLand = (j, x, z) => inR(j.land, x, z);
export function duUp(d, g, j) {
  const H = g.H.slice(), P = g.P.slice(); for (let b = 0; b < j.nj; b++) for (let a = 0; a < j.ni; a++) { const q = b * j.ni + a; if (!j.K[q]) continue; const k = (j.j0 + b) * NV + j.i0 + a; H[k] = j.H[q]; for (let c = 0; c < 4; c++) P[k * 4 + c] = j.P[q * 4 + c]; }
  const out = new Set(d.nodes.filter(n => gone(n[1], n[2])).map(n => n[0])), E = d.edges.filter(e => !out.has(e[1]) && !out.has(e[2])).map(e => e.slice());
  // перекрёстки, у которых не осталось дорог, тоже уходят
  const used = new Set(E.flatMap(e => [e[1], e[2]])), had = new Set(d.edges.flatMap(e => [e[1], e[2]])), N = d.nodes.filter(n => !out.has(n[0]) && (used.has(n[0]) || !had.has(n[0]))).map(n => n.slice());
  const n0 = d.nodes.reduce((q, n) => Math.max(q, n[0]), 0); let eid = d.edges.reduce((q, e) => Math.max(q, e[0]), 0) + 1;
  // въезды: с запада и с юга — к ближайшим узлам города
  const id = new Map(), pick = (i, lim) => { const p = j.nodes.find(n => n[0] === i); let b = null, bs = lim; for (const n of N) { const s = Math.hypot(n[1] - p[1], n[2] - p[2]); if (s < bs) { bs = s; b = n; } } if (b) { id.set(i, b[0]); if (E.filter(e => e[1] === b[0] || e[2] === b[0]).length > 1) b[3] = 1; } }; pick(j.gate, 70); pick(j.south, 70);
  for (const [i, x, z, l] of j.nodes) if (!id.has(i)) { id.set(i, n0 + i); N.push([n0 + i, x, z, l]); }
  const BR = []; j.edges.forEach(([a, b, t, l], k) => { const br = k > j.bridge && k < j.edges.length - 1; E.push(br ? [eid++, id.get(a), id.get(b), t, l, 0, 4, 9] : [eid++, id.get(a), id.get(b), t, l]); if (k >= j.bridge) BR.push([a, b].map(i => j.nodes.find(n => n[0] === i))); });
  const seg = (x, z) => BR.some(([a, b]) => { const dx = b[1] - a[1], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[1]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(a[1] + dx * t - x, a[2] + dz * t - z) < 11; });
  const wild = /^(birch|bush|oak|linden|palm|palmhi|olive|rock|pine|n_fern|n_flow)$/, dry = (x, z) => H[Math.round((z - GZ) / RES) * NV + Math.round((x - GX) / RES)] > 6;   // деревья на пустом берегу рядом остаются
  const O = d.objs.filter(o => (!gone(o[2], o[3]) || wild.test(o[1]) && dry(o[2], o[3])) && !inR(j.land, o[2], o[3]) && !seg(o[2], o[3]));
  let oid = d.objs.reduce((q, o) => Math.max(q, o[0]), 0) + 1; for (const [k, x, z, h, r] of j.du.tr) O.push([oid++, ['datep', 'olive', 'bush'][k], x, z, r, 0, 0, 0, 0, k > 1 ? h : k ? +Math.max(0.36, Math.min(0.62, h / 14)).toFixed(2) : +(h / 9.6).toFixed(2), Math.abs(Math.round(x * 7 + z * 3)) % (k ? 1 : 2)]);
  return [{ ...d, nodes: N, edges: E, objs: O, du: 1 }, { H, P }];
}
