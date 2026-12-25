#!/usr/bin/env python3
# Mirabad Avenue: план квартала → maps/mirabad.json. Запуск: python3 tools/tashkent/mir.py
# Контуры и размеры корпусов — OpenStreetMap (ODbL), расстановка дворов — план архитекторов и спутниковый снимок.
# Местные координаты: x — поперёк квартала (к улице Мирабад), z — вдоль него; весь квартал повёрнут так, что улица идёт вдоль берега у Ташкент-Сити.
import json, math, os, random
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, linemerge
from shapely.prepared import prep
CX, CZ = -680, 60; rnd = random.Random(66); R = rnd.random
CW = {'bul': 12.7, 'street': 3.6}; SW = {'bul': 4, 'street': 3}
XE, XW = 98, -86; Z = [-252, -134, -33, 70, 254]          # улица Мирабад, «третья линия» и проезды между блоками
# ---------- корпуса: [x0, z0, x1, z1] крыльев и середины ----------
def small(f0, b0, bl, m1, m2): return {'f': [f0, f0 + 78], 'b': [b0, b0 + bl], 'm': [m1, m2]}
BL = {'D': small(-223, -239, 92, [-231, -213], [-165, -147]), 'C': small(-121, -124, 80, [-121, -103], [-62, -44]), 'B': small(-19, -22, 80, [-19, -1], [40, 58]), 'A': {'f': [82, 242], 'b': [83, 235], 'm': [[82, 100.5], [216, 234]]}}
XF, XB, XM = (31, 63), (-60, -29), (-13.5, 21.5)          # спереди назад: первая линия, вторая линия, дома внутри
WING = 19.5; SPAN = [(Z[i], Z[i + 1]) for i in range(4)]
base = []
for k, b in BL.items():
    f0, f1 = b['f']; b0, b1 = b['b']
    base += [box(XF[0], f0, XF[1], f0 + WING), box(XF[0], f1 - WING, XF[1], f1), box(44, f0, 62.6, f1), box(-57.5, b0, XB[1], b0 + WING), box(-57.5, b1 - WING, XB[1], b1), box(XB[0], b0 + WING, -41, b1 - WING)] + [box(XM[0], a, XM[1], b) for a, b in b['m']]
HALL = box(-25, 102, 42.5, 146); GATE = box(21.5, 80.5, 31, 102)   # мойка Black Star: зал и въезд
base = unary_union(base); solid = base.union(HALL).union(GATE)
# ---------- дороги ----------
nodes, edges = [], []; N = {}
for i, z in enumerate(Z):
    for x in (XW, XE): N[x, i] = len(nodes) + 1; nodes.append([len(nodes) + 1, x + CX, z + CZ, 1 if x == XE and i in (0, 3, 4) else 0])
def E(a, b, t): edges.append([len(edges) + 1, a, b, t, 1, 0, 0, 0, 1])
for i in range(4): E(N[XE, i], N[XE, i + 1], 'bul'); E(N[XW, i], N[XW, i + 1], 'street')
for i in range(5): E(N[XW, i], N[XE, i], 'street')
L = [('bul', LineString([(XE, Z[0]), (XE, Z[-1])])), ('street', LineString([(XW, Z[0]), (XW, Z[-1])]))] + [('street', LineString([(XW, z), (XE, z)])) for z in Z]
asph = unary_union([l.buffer(CW[t], cap_style='square') for t, l in L]).buffer(9).buffer(-9)
walk = asph.buffer(3).union(unary_union([l.buffer(CW[t] + SW[t], cap_style='square') for t, l in L]))
REG = box(XW, Z[0], XE, Z[-1]).difference(asph.buffer(1.3)); ring = box(XW - 6.6, Z[0] - 6.6, XE + 16.7, Z[-1] + 6.6).buffer(-6).buffer(6)
# ---------- дворы ----------
grass, flower, asphY, play, deck, pool = [], [], [], [], [], []; foot, trees, bench, lamps, bins, poolsJ = [], [], [], [], [], []
SPN = json.load(open('maps/tashkent.json'))['tc']['sp']
def tree(k, x, z, h): s = [i for i, n in enumerate(SPN) if n.startswith(k)]; trees.append([s[int(R() * len(s))], round((x + CX) * 10), round((z + CZ) * 10), int(R() * 628), round(h * 100)])
courts = {'D': (-209, -169), 'C': (-99, -66), 'B': (3, 36), 'A': (150, 212)}
def P(*q): return Polygon(q)
meta = []
for k, (z0, z1) in courts.items():
    b = BL[k]; c = (z0 + z1) / 2; w = (z1 - z0) / 2
    # газон двора: от задней линии до первой, вырезаны дорожки
    G = box(-37, z0, 40, z1).buffer(-4).buffer(4)
    path = [LineString([(-41, c - 3), (-20, c + w * .55), (4, c - w * .15), (22, c + w * .5), (43, c)]), LineString([(-20, z0 + 3), (-12, c - w * .2), (-20, c + w * .55), (-18, z1 - 3)]), LineString([(27, z0 + 3), (28, c - w * .3), (22, c + w * .5), (26, z1 - 3)])]
    W = unary_union([p.buffer(1.7, join_style='round') for p in path])
    # бассейн с фонтанами: острые углы, вокруг деревянный настил с подсветкой; над водой — павильон с водопадом
    px, pz = 5, c - w * .28; s = 1.0 if k != 'A' else 1.35
    q = lambda *a: P(*[(px + u * s, pz + v * s) for u, v in a]); po = q((-11, -5), (-3, -8), (6, -6.5), (12, -1), (9, 5), (1, 3), (-6, 6.5), (-12, 2)); dk = po.buffer(2.6, join_style='mitre').difference(po)
    pool.append(po); deck.append(dk); meta.append({'k': k, 'pool': [[round(a + CX, 2), round(e + CZ, 2)] for a, e in po.exterior.coords[:-1]], 'c': [round(px + CX, 2), round(pz + CZ, 2)], 's': s})
    pl = Point(-27, c - w * .35).buffer(5.2).union(Point(-31, c + w * .1).buffer(4)).buffer(-1).buffer(1); play.append(pl)
    keep = unary_union([W, po.buffer(3.0), pl.buffer(.8)]); g = G.difference(keep).difference(solid.buffer(1.8)).buffer(-.9).buffer(.9)
    fl = unary_union([x.exterior.buffer(1.0) for x in (g.geoms if hasattr(g, 'geoms') else [g])]).intersection(g).intersection(unary_union([box(-37, z0, 40, z0 + 2.2), box(-37, z1 - 2.2, 40, z1), W.buffer(1.5)])).buffer(-.25).buffer(.25)
    flower.append(fl); grass.append(g.difference(fl.buffer(.02))); foot += [list(p.coords) for p in path]
    # зелень двора: сосны, туи, сливы, шары
    gp = prep(g.buffer(-1.1)); TG = []
    for i in range(3000):
        x, z = -37 + 77 * R(), z0 + (z1 - z0) * R()
        if not gp.contains(Point(x, z)) or any((x - u) ** 2 + (z - v) ** 2 < 4.6 ** 2 for u, v in TG): continue
        TG.append((x, z)); m = R(); tree('pine' if m < .34 else 'thuja' if m < .5 else 'plum' if m < .62 else 'spruce' if m < .7 else 'birch' if m < .82 else 'globe', x, z, 5.5 + 3 * R() if m < .34 else 3.2 + R() if m < .5 else 4.5 + 1.5 * R())
        if len(TG) > (70 if k == 'A' else 32): break
    for i in range(1, 6):
        for p in path[:1]: q0 = p.interpolate(i / 6, normalized=True); lamps.append([q0.x, q0.y + 2.2, 0])
# пространство между домами и проездами — зелёные полосы
front = []
for k, b in BL.items():
    for z0, z1 in b['m']:
        for a, e in (((z1 + 1.6, z1 + 4.4),) if [z0, z1] == b["m"][0] else ((z0 - 4.4, z0 - 1.6),)):   # только со стороны двора: у проездов — террасы
            if all(not (a < s[1] + 7 and e > s[1] - 7) for s in [(0, zz) for zz in Z]): grass.append(box(-11, a, 19, e).difference(solid.buffer(1.2)))
# вторая линия снаружи: аллея и цветники между рядом машин и улицей
for i, (a, e) in enumerate(SPAN):
    z = a + 14
    while z < e - 14: tree('linden' if i % 2 else 'plane', -76.2, z, 7.5 + 1.5 * R()); flower.append(box(-77.2, z + 1.6, -75.2, min(z + 6.6, e - 13))); z += 8.4
# проезды между блоками: стройные деревья у края тротуара, не против ворот и въезда на мойку
for zz in Z:
    for sd in (-1, 1):
        if (zz == Z[0] and sd < 0) or (zz == Z[-1] and sd > 0): continue
        for i, x in enumerate(range(-56, 60, 11)):
            if -30 < x < -12.5 or 17 < x < 36: continue
            tree(('elm', 'linden', 'plane')[(i + int(abs(zz))) % 3], x + 1.5 * sd, zz + sd * 6.15, 6.2 + 1.4 * R())
# первая линия: деревья у проезжей части, самшит в кадках ставит игра
for i, (a, e) in enumerate(SPAN):
    z = a + 24
    while z < e - 24: grass.append(box(79.4, z - 4.4, 81.8, z + 4.4)); tree('plane' if R() < .5 else 'elm', 80.6, z, 8 + 2.5 * R()); z += 13
grass = unary_union(grass).difference(asph.buffer(3.05)); flower = unary_union(flower).difference(walk).difference(solid.buffer(.5)); pool = unary_union(pool); deck = unary_union(deck); play = unary_union(play)
grass = grass.difference(flower).difference(pool.buffer(3)).difference(solid.buffer(.3))
for a, e in SPAN: foot += [[(68, a + 9), (68, e - 9)], [(-63.4, a + 9), (-63.4, e - 9)]]
# вокруг квартала, за улицами, земля обычная — её рисует рельеф
pave = REG.difference(grass).difference(flower).difference(pool).difference(play)
hall = HALL.union(GATE); IN = [(17.2 - 5.4 * i, 106.1, math.pi) for i in (1, 4)] + [(17.2 - 5.4 * i, 120.9, 0) for i in (1, 4)] + [(17.8 - 3.6 * i, 128, math.pi) for i in (0, 1, 3, 4, 7, 10)] + [(-3.1, 142.4, 0)]   # машины внутри мойки: на постах, готовые, в детейлинге
# ---------- машины у первой линии и вдоль проездов ----------
objs = []; CARS = ['m_ceed', 'm_octa', 'm_bmw4', 'm_cruze', 'm_golf', 'm_maz3', 'm_free', 'm_suv', 'm_sedan', 'm_coupe', 'm_off', 'm_excu', 'm_e150', 'm_wagon', 'm_mini']; LC = {'m_ceed', 'm_octa', 'm_bmw4', 'm_e150'}; last = []; marks = []
def car(x, z, r):
    for _ in range(9):
        k = rnd.choice(CARS)
        if k not in last[-5:]: break
    last.append(k); objs.append([0, k, round(x + CX + R() * .2 - .1, 1), round(z + CZ + R() * .2 - .1, 1), round((r + R() * .05 - .025) % 6.2832, 3), 0, 0, 0, 0, 1, int(R() * 8) if k in LC else 0])
for x, z, r in IN: car(x, z, r)
portal = {'D': [-184], 'C': [-82], 'B': [20], 'A': [122, 162, 202]}
PZ = [z for v in portal.values() for z in v]
for i, (a, e) in enumerate(SPAN):
    z = a + 16
    while z < e - 16:
        if all(abs(z - p) > 9 for p in PZ):
            marks.append([75.6 + CX, z + CZ, math.pi / 2, 1])
            if R() < .5: car(75.6, z, math.pi / 2 if R() < .7 else -math.pi / 2)
        z += 2.75
for a, e in SPAN:   # ряд машин у витрин второй линии
    z = a + 16
    while z < e - 16:
        marks.append([-70.2 + CX, z + CZ, math.pi / 2, 1])
        if R() < .5: car(-70.2, z, math.pi / 2 if R() < .7 else -math.pi / 2)
        z += 2.75
# ---------- запись ----------
def enc(r, k=100):
    o = []; px = pz = 0
    for x, z in (r[:-1] if r[0] == r[-1] else r): a, b = round((x + CX) * k), round((z + CZ) * k); o += [a - px, b - pz]; px, pz = a, b
    return o
def cw(r, on=True): s = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:])); return r if (s > 0) == on else r[::-1]
def polys(s): return [q for q in (s.geoms if hasattr(s, 'geoms') else [s]) if q.geom_type == 'Polygon' and q.area > .05]
def rings(p): return [enc(cw(list(p.exterior.coords)))] + [enc(cw(list(i.coords), False)) for i in p.interiors if Polygon(i).area > .05]
T = 60; tiles = [box(x, z, x + T, z + T) for x in range(-120, 121, T) for z in range(-300, 300, T)]
def cut(s, z=None):
    o = []; s = s.simplify(.03)
    for b in tiles:
        c = s.intersection(b)
        if not c.is_empty: o += [([z] if z is not None else []) + rings(p) for p in polys(c)]
    return o
inner = unary_union([box(-41, a + 9, 44, e - 9) for a, e in SPAN]).difference(hall)      # двор — светлая плитка, вокруг — тёмный гранит
g = {'grass': cut(grass), 'flower': [rings(p) for p in polys(flower)], 'asph': [], 'cyc': [], 'play': cut(play), 'court': [], 'pave': cut(pave.difference(inner), 5) + cut(pave.intersection(inner), 3)}
def curb(s, skip):
    b = unary_union([LineString(r) for p in polys(s.simplify(.05)) for r in [p.exterior, *p.interiors]]).difference(skip); b = linemerge(b) if b.geom_type != 'LineString' else b
    return [[1 if l.is_closed else 0, *enc(list(l.coords))] for l in (b.geoms if hasattr(b, 'geoms') else [b]) if l.length > .6]
r2 = lambda q: [round(v, 2) for v in q]
out = {'src': '© участники OpenStreetMap (ODbL)', 'nodes': nodes, 'edges': edges, 'objs': objs, 'links': [[N[XE, 0], -582, -281], [N[XE, 3], -501, 77], [N[XE, 4], -526, 385]],
 'tc': {'ring': [[round(x + CX, 1), round(z + CZ, 1)] for x, z in ring.simplify(.1).exterior.coords[:-1]], 'ground': g, 'curbs': {'g': curb(grass.union(flower), solid.buffer(.2)), 'a': []}, 'pool': [rings(p) for p in polys(pool)], 'trees': [v for t in trees for v in t], 'marks': [r2(m) for m in marks], 'fw': [enc(f, 10) for f in foot]},
 'mir': {'c': [CX, CZ], 'bl': BL, 'portal': portal, 'z': Z, 'xe': XE, 'xw': XW, 'pools': meta, 'deck': [rings(p) for p in polys(deck)]}}
json.dump(out, open('maps/mirabad.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('деревьев', len(trees), 'машин', len(objs), 'мест', len(marks), 'байт', os.path.getsize('maps/mirabad.json'), 'кольцо', out['tc']['ring'][:3], ring.bounds, [ (k, len(v)) for k, v in g.items()])
from PIL import Image, ImageDraw
if os.environ.get('PNG'):
    K = 4; im = Image.new('RGB', (560 * K, 230 * K), (90, 90, 95)); d = ImageDraw.Draw(im); t = lambda p: ((p[1] + 280) * K, (115 - p[0]) * K)
    for s, c in ((walk, (160, 160, 160)), (asph, (60, 60, 65)), (pave, (205, 200, 190)), (grass, (110, 170, 80)), (flower, (230, 110, 160)), (deck, (170, 110, 60)), (pool, (60, 160, 200)), (play, (240, 180, 40)), (base, (235, 225, 200)), (hall, (40, 40, 40))):
        for p in polys(s):
            d.polygon([t(q) for q in p.exterior.coords], fill=c)
            if s in (walk, asph, pave):
                for i in p.interiors: d.polygon([t(q) for q in i.coords], fill=(110, 130, 110) if s is not pave else (150, 150, 150))
    for q in trees: x, z = t((q[1] / 10 - CX, q[2] / 10 - CZ)); d.ellipse([x - 5, z - 5, x + 5, z + 5], fill=(20, 90, 30))
    for q in objs: x, z = t((q[2] - CX, q[3] - CZ)); d.rectangle([x - 3, z - 6, x + 3, z + 6], fill=(200, 0, 0))
    im.save(os.environ['PNG'])
