// Ташкент-Сити — кто какой дом строит. Дома без своей модели получают вид по назначению.
import { H0, clamp, rng, walls, sweep, flat, parapet, obb, hip, off, cen, area, inside } from './kit.js';
import { def } from './mat.js';
import { lake, bridges, islands, fountains, amphi, play, fun, furniture, medians } from './park.js';
import { pavilions, PAV } from './pav.js';
import { details } from './plaza.js';
import { posts } from './post.js';
import { dec } from './district.js';
import { hilton, congress, opera } from './hilton.js';
import { nest, nestOffice } from './nest.js';
import { aloqa, sqb, asaka, bomi, metro } from './banks.js';
import { mall, officeTower, hotelTowers } from './mall.js';
import { boulevard, boulBC } from './boul.js';
import { street } from './street.js';
import { shops, holiday } from './shops.js';
import { novikov, NOV } from './novikov.js';
import { mari } from './mari.js';
import { magnit } from './magnit.js';
import { padel } from './padel.js';
import { gardens, northEast, hotel2, decor, roofKit2 } from './gard.js';

def('sovW', 'win', { mx: 0.95, si: 0.95, tp: 0.55, dep: 0.22, nx: 2, tr: 0.7, fr: 0xe8e4da, sc: 0xd8d0c0, sw: 0.12, bh: 0, lit: 0.45, cur: 0.7 });
def('sovG', 'win', { mx: 0.5, si: 0.5, tp: 0.5, dep: 0.3, nx: 3, tr: 0.75, fr: 0x3b3a38, lit: 0.8, cur: 0.1, lc: 0xffe2b8, le: 1.4 });
def('cwBlue', 'glass', { mv: 0.06, mh: 0.06, sp: 0.95, f0: 0.3, tilt: 0.014, fr: 0x9aa7b2, sc: 0x2d4257 });
const WALL = [0xd9cdb8, 0xcfc4b2, 0xe0d8c8, 0xc9b79c, 0xd6c6a8, 0xbfb5a6, 0xd2bda0];

// простой многоэтажный дом: цоколь, этажи, карниз, плоская крыша
export function block(G, b, o = {}) {
  const r = rng(b.id % 99991), R = b.R, fh = o.fh || 3.3, n = o.n || clamp(Math.round(b.t.l || (b.t.h ? b.t.h / fh : 2)), 1, 60), g = o.g ?? 4, y = H0 + 0.1, top = y + g + (n - 1) * fh, w = o.wall ?? WALL[r() * WALL.length | 0];
  G.s(o.gs || 'sovG', w, 3.6, g, r() * 255); walls(G, R, y - 0.6, y, { nv: 0.01 }); walls(G, R, y, y + g, { nv: 1, cw: 3.6 }); G.s(o.ws || 'sovW', w, 3.2, fh, r() * 255); if (n > 1) walls(G, R, y + g, top, { nv: n - 1, cw: o.cw || 3.2 });
  G.s('plain', 0xe6dfd0); sweep(G, R, [[0, y + g - 0.12], [0.14, y + g - 0.05], [0.14, y + g + 0.1], [0, y + g + 0.18]]); sweep(G, R, [[0, top - 0.3], [0.45, top - 0.05], [0.45, top + 0.2], [0, top + 0.24]]); G.s('plain', w); parapet(G, R, top + 0.2, 0.7); G.s('gravel', 0x8d8a84); flat(G, off(R, -0.25), top + 0.3); return top;
}
// дома вокруг района: только общий вид
function outer(D) {
  const T = new Map(); let i = 0; for (const [r, lv] of D.d.outer) { const R = dec(r, 10).reverse(); if (area(R) < 0) R.reverse(); const c = cen(R), k = Math.floor((c[0] + 1100) / 370) * 10 + Math.floor((c[1] + 1100) / 370); let p = T.get(k); if (!p) T.set(k, p = D.part('outer')); const G = p.core, q = rng(++i * 77), w = WALL[q() * WALL.length | 0], n = Math.max(1, lv), y = H0 - 0.2, h = n * 3.2 + 0.6; G.s('sovW', w, 3.3, 3.2, q() * 255); walls(G, R, y, y + h, { nv: h / 3.2, cw: 3.3 }); if (n < 3 && R.length < 7) { const o = obb(R); G.s('seam', [0x7d4a3a, 0x5d6a72, 0x8a8f94, 0x74564a][q() * 4 | 0], 1, 1); hip(G, o.x, o.z, o.c, o.s, o.w, o.h, y + h, Math.min(o.h * 0.28, 3.4), 0.5); } else { G.s('plain', w); parapet(G, R, y + h, 0.6); G.s('gravel', 0x85827c); flat(G, off(R, -0.3), y + h + 0.05); } if (Math.abs(c[0]) < 1000) D.outS = (D.outS || []).concat([R]); }
}
const DONE = new Set();
export async function buildAll(D, step) {
  const own = async (f, ...ids) => { for (const i of ids) DONE.add(i); f(D); await step('Строю Ташкент-Сити…'); };
  await own(hilton, 791039194, 663102409); await own(congress, 1076824766); await own(opera, 1330692190); await own(nest, 878651866); await own(nestOffice, 897512592);
  await own(aloqa, 1091887670); await own(sqb, 1091887669); await own(asaka, 1091887668); await own(bomi, 1330404732); await own(metro, 340877443);
  await own(mall, 1056268200); await own(officeTower, 1061009060); await own(hotelTowers, 1347392721, 1076824768);
  await own(boulevard, 790953463, 790953474, 790953480, 10987179, 10987180, 10987181, 10987182); await own(boulBC, 1221686124); await own(holiday, 12173383);
  await own(gardens, 791023420, 791023421, 791023422, 791023423, 791023424, 791023425, 791023426, 791023427, 791023428, 791023429, 791023430, 791023431, 791023432); await own(northEast, 1454552784, 1056268201, 1056268204, 1347392732, 1454302807, 1056268203); await own(hotel2, 1042608517);
  await own(pavilions, ...PAV); await own(novikov, NOV);
  for (const f of [lake, bridges, islands, fountains, amphi, play, fun, furniture, medians, details, posts, street, mari, magnit, padel, shops]) { f(D); await step('Строю Ташкент-Сити: парк…'); }
  if (D.solo) outer(D); await step('Строю Ташкент-Сити: дома вокруг…');
  for (const b of D.B.values()) { if (b.t.b === 'roof' || DONE.has(b.id)) continue; const p = D.part('b' + b.id); if ((b.t.h || 0) > 40) { const G = p.core, h = b.t.h, n = Math.round(h / 4); G.s('cwBlue', 0x6f9cc4, 1.5, h / n, b.id); walls(G, b.R, H0, H0 + h, { nv: n, cw: 1.5 }); G.s('plain', 0xd0d4d8); parapet(G, b.R, H0 + h, 1.4); G.s('gravel', 0x8d8a84); flat(G, off(b.R, -0.3), H0 + h + 0.1); } else { const n = clamp(Math.round(b.t.l || (b.t.h ? b.t.h / 3.3 : 2)), 1, 60), top = block(p.core, b); decor(p, b.R, H0 + 0.1, 4, n, 3.3, b.id % 97, { bal: b.t.b === 'apartments' }); if (area(b.R) > 250) roofKit2(p, b.R, top + 0.3, 5, b.id % 91); } await step('Строю Ташкент-Сити: дома…'); }
  for (const b of D.P.values()) if (b.t.solo && !DONE.has(b.id)) { block(D.part('p' + b.id).core, b); await step('Строю Ташкент-Сити: дома…'); }
}
