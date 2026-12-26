# Дубай (Даунтаун) на северо-востоке карты: план и высоты домов — OpenStreetMap (ODbL). Берег, остров и подъезды — свои.
# python3 -I tools/du/gen.py <папка с dt.json и mall.json> [картинка]  →  maps/dubai.json
import sys, json, math, base64, zlib, random
import numpy as np
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely import contains_xy
from scipy.ndimage import distance_transform_edt, gaussian_filter
D = sys.argv[1]; O = (55.2744, 25.1972); KX = math.cos(math.radians(25.19)) * 111320; KZ = 110800; BX, BZ = -150, -1880
RES, NV, GX, GZ = 4, 1051, -1968, -3168; rnd = random.Random(11)
f = lambda lon, lat: ((lon - O[0]) * KX + BX, -(lat - O[1]) * KZ + BZ)
g = lambda q: f(q['lon'], q['lat'])
poly = lambda P: Polygon(P).buffer(0)
polys = lambda q: [] if q.is_empty else [q] if q.geom_type == 'Polygon' else [k for k in getattr(q, 'geoms', []) if k.geom_type == 'Polygon']
big = lambda q: max(polys(q), key=lambda k: k.area)
r1 = lambda v: round(float(v), 1)
r2 = lambda v: round(float(v), 2)
E = json.load(open(D + '/dt.json'))['elements']; W = {e['id']: e for e in E if e.get('geometry')}
MJ = json.load(open(D + '/mall.json'))['elements']; MN = {e['id']: f(e['lon'], e['lat']) for e in MJ if e['type'] == 'node'}; MW = {e['id']: e for e in MJ if e['type'] == 'way'}; MR = {e['id']: e for e in MJ if e['type'] == 'relation'}
def rel(i):   # мультиполигон: внешние линии сшиваются в кольца
    from shapely.ops import linemerge, polygonize
    r = {'outer': [], 'inner': []}
    for m in MR[i]['members']:
        w = MW.get(m['ref'])
        if w: r['inner' if m['role'] == 'inner' else 'outer'].append(LineString([MN[n] for n in w['nodes'] if n in MN]))
    o = unary_union([p for p in polygonize(unary_union(r['outer']))]); n = unary_union([p for p in polygonize(unary_union(r['inner']))]) if r['inner'] else Polygon(); return o.difference(n)
def tag(t, k):
    try: return float(str(t.get(k, '0')).replace('m', '').strip() or 0)
    except ValueError: return 0
# ---------- дороги ----------
def mid(name, C, a0, a1, n):   # ось улицы с двумя проезжими частями: середина между внутренней и внешней
    P = [g(q) for e in E if (e.get('tags') or {}).get('name:en') == name or (e.get('tags') or {}).get('name') == name for q in [None][:0]]
    L = [LineString([g(q) for q in e['geometry']]) for e in E if (e.get('tags') or {}).get('highway') in ('primary', 'secondary') and e.get('geometry') and name in ((e['tags'].get('name:en') or e['tags'].get('name') or ''))]
    U = unary_union(L); o = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n; ray = LineString([C, (C[0] + math.cos(a) * 1400, C[1] + math.sin(a) * 1400)]); q = U.intersection(ray); p = [k for k in getattr(q, 'geoms', [q]) if k.geom_type == 'Point']
        if len(p) < 2: continue
        d = sorted(math.hypot(k.x - C[0], k.y - C[1]) for k in p); d = d[:2] if d[1] - d[0] < 60 else d[:1] * 2; r = sum(d) / 2; o.append((C[0] + math.cos(a) * r, C[1] + math.sin(a) * r))
    return o
nm = [n for n in {(e.get('tags') or {}).get('name:en') or '' for e in E} if 'Rashid Boul' in n or 'Rashed Boul' in n]; print('бульвар:', nm)
C0 = (-60, -1620); blv = mid(nm[0], C0, -.30, math.pi * 2 - 1.95, 170); print('точек бульвара', len(blv), [(round(a), round(b)) for a, b in blv[::12]])
def simp(L, st):   # узлы вдоль линии примерно через st метров
    l = LineString(L); n = max(1, round(l.length / st)); return [tuple(l.interpolate(i / n, normalized=True).coords[0]) for i in range(n + 1)]
NODES, EDGES = {}, []; nid = [0]
def node(x, z, light=0, snap=9):
    for i, q in NODES.items():
        if math.hypot(q[0] - x, q[1] - z) < snap: q[2] = q[2] or light; return i
    nid[0] += 1; NODES[nid[0]] = [x, z, light]; return nid[0]
def road(P, t, lamps=1, ends=(0, 0)):
    I = [node(x, z, ends[0] if k == 0 else ends[1] if k == len(P) - 1 else 0) for k, (x, z) in enumerate(P)]
    for a, b in zip(I, I[1:]):
        if a != b: EDGES.append([a, b, t, lamps])
    return I
def near(L, p): l = LineString(L); q = l.interpolate(l.project(Point(p))); return (q.x, q.y)
def join(P, *J):   # поставить на линию узлы в точках примыкания, соседние лишние убрать
    l = LineString(P); s = [(l.project(Point(p)), 0, p) for p in P] + [(l.project(Point(j)), 1, near(P, j)) for j in J]; s.sort(key=lambda q: q[0]); K = [q for q in s if q[1]]
    return [q[2] for q in s if q[1] or all(abs(q[0] - k[0]) > 38 for k in K)]
B = simp(blv, 62)
sq = [(-786, -2044.6), (-712, -2046), (-655, -2062), (-600, -2098), (-540, -2136), (-470, -2148), (-405, -2138), (-335, -2112), (-262, -2100), (-185, -2110), (-100, -2131), (-20, -2152), (45, -2182), (98, -2222), (150, -2284), (196, -2362), (232, -2425), (256, -2490), (270, -2570), (285, -2660), (299, -2740), (312, -2810), (318, -2868)]   # улица Аль-Мустакбаль: от города к берегу
szr = [(-560, -2738), (-440, -2676), (-320, -2612), (-200, -2546), (-80, -2480), (40, -2412), (160, -2344), (280, -2278), (400, -2212), (520, -2146), (640, -2080), (700, -2045), (752, -2002), (784, -1945)]
J = {k: near(blv, p) for k, p in dict(nw=(-262, -2092), bk=(-410, -2026), op1=(-612, -1510), op2=(-180, -1156), dm=(394, -1462), ad=(232, -1390), s=(-330, -1185)).items()}
bt = blv[0], blv[-1]; print('концы бульвара', [(round(a), round(b)) for a, b in bt])
cross = near(szr, (178, -2334)); sq2 = join(sq, (-262, -2100), cross, (-600, -2098), (-78, -2136)); szr2 = join(szr, cross)
bl2 = join(B, J['bk'], J['op1'], J['op2'], J['dm'], J['ad'], J['s'])
bl2 = bl2 if math.dist(bl2[0], szr[-1]) < math.dist(bl2[-1], szr[-1]) else bl2[::-1]
bl2 = [szr[-1]] + [p for p in bl2 if math.dist(p, szr[-1]) > 40]; e = near(sq, bl2[-1]); bl2 = [p for p in bl2 if math.dist(p, e) > 45] + [near(sq2, (-262, -2100))]
road(sq2, 'avenue', 1); road(szr2, 'hwy', 1); road(bl2, 'dbl', 1)
for p in (cross, near(sq2, (-262, -2100)), J['op1'], J['dm']): NODES[node(*p, snap=16)][2] = 1
wst = [(-600, -2098), (-618, -2180), (-640, -2290), (-650, -2400), (-642, -2520), (-615, -2640), (-560, -2738)]; road(wst, 'avenue', 1)                       # западная связка с шоссе
road([J['bk'], (-362, -2006), (-318, -1986), (-262, -2016), (-205, -2040), (-150, -2048), (-96, -2060), near(sq2, (-78, -2136))], 'street', 1)                        # подъезд к Бурдж-Халифе
road([J['op1'], (-560, -1500), (-508, -1518), (-452, -1530), (-388, -1520), (-368, -1468), (-352, -1420), (-300, -1402), (-268, -1372), (-256, -1340), (-262, -1310), (-214, -1296), (-190, -1246), J['op2']], 'street', 1)   # жилые башни у озера
road([J['dm'], (372, -1520), (352, -1582), (300, -1632), (232, -1646), (178, -1612), (168, -1556), (176, -1490), (214, -1440), J['ad']], 'street', 1)              # вокруг отеля у молла
bay = [(318, -2868), (294, -2904), (230, -2908), (140, -2904), (40, -2898), (-60, -2894), (-160, -2896), (-250, -2898)]; road(bay, 'avenue', 1); road([(-250, -2898), (-330, -2882), (-420, -2848), (-500, -2795), (-560, -2738)], 'avenue', 1)   # набережная
isl = [(-160, -2896), (-164, -2972), (-168, -3024)]; road(isl, 'street', 1)                                                                                  # дамба к отелю-парусу
BR = [J['s'], (-352, -1118), (-385, -1010), (-428, -926), (-480, -881), (-527, -840.7)]; k0 = len(EDGES); S = road(BR, 'street', 1)
HW = {'dbl': 17.2, 'avenue': 12.6, 'street': 6.6, 'hwy': 15.5}
corr = unary_union([LineString([NODES[a][:2], NODES[b][:2]]).buffer(HW[t]) for a, b, t, *_ in EDGES]); core = unary_union([LineString([NODES[a][:2], NODES[b][:2]]).buffer(HW[t] - .3) for a, b, t, *_ in EDGES])
# ---------- суша ----------
def rough(P, amp, sd, st=16):
    r = random.Random(sd); o = []; q = [r.random() * 6 for _ in range(3)]; s = 0
    for a, b in zip(P, P[1:]):
        n = max(1, int(math.dist(a, b) / st)); nx, nz = -(b[1] - a[1]), b[0] - a[0]; l = math.hypot(nx, nz) or 1
        for i in range(n): t = i / n; s += st; e = (math.sin(s / 47 + q[0]) * .5 + math.sin(s / 19 + q[1]) * .3 + math.sin(s / 120 + q[2]) * .6) * amp; o.append((a[0] + (b[0] - a[0]) * t + nx / l * e, a[1] + (b[1] - a[1]) * t + nz / l * e))
    return o
shore = [(-745, -2190), (-748, -2420), (-744, -2640), (-700, -2790), (-590, -2880), (-450, -2958), (-300, -2994), (-100, -2996), (120, -2998), (330, -2972), (440, -2866), (480, -2700), (560, -2560), (690, -2440), (810, -2300), (868, -2150), (884, -1980), (880, -1800), (858, -1600), (800, -1440), (690, -1310), (560, -1232), (430, -1190), (330, -1130), (200, -1062), (60, -1030), (-90, -1028), (-205, -1048), (-330, -1110), (-430, -1168), (-520, -1238), (-600, -1330), (-662, -1420), (-700, -1540), (-716, -1700)]
land = poly(rough(shore + [shore[0]], 3, 5)); land = land.union(box(-716, -2200, -560, -1600)).buffer(6).buffer(-6)
IS = Point(-172, -3078).buffer(1); isle = poly([(-172 + math.cos(a) * 62 * (1 + .16 * math.cos(3 * a + .4)), -3080 + math.sin(a) * 58 * (1 + .12 * math.cos(3 * a + .4))) for a in np.linspace(0, 2 * math.pi, 72)[:-1]])
caus = LineString([(-160, -2950), (-164, -2990), (-168, -3040)]).buffer(10.5); land = big(unary_union([land, isle, caus]).buffer(.5))
# ---------- вода внутри ----------
lake = unary_union([poly([g(q) for q in e['geometry']]) for e in E if (e.get('tags') or {}).get('natural') == 'water' and e.get('geometry') and len(e['geometry']) > 3]); lk = [q for q in polys(lake) if land.buffer(-20).contains(q)]; pools = [q for q in lk if q.area < 6000]; lake = big(unary_union(lk)); lake = lake.difference(corr.buffer(2)); lake = big(lake).buffer(-1).buffer(1).simplify(.25)
pools = [q for q in pools if q.area > 40 and not q.intersects(lake.buffer(1)) and not q.intersects(corr.buffer(3))]; print('озеро', round(lake.area), 'бассейнов', len(pools))
fnt = []
for m in MR[15670582]['members']:
    w = MW.get(m['ref'])
    if w: P = [MN[n] for n in w['nodes']]; fnt.append(P)
isl_in = [Polygon(h) for h in lake.interiors]
# ---------- дома ----------
SKIP = {240462845, 727330756, 496577131}; BL = []; PT = []
for e in E:
    t = e.get('tags') or {}; q = e.get('geometry')
    if not q or len(q) < 4 or not ('building' in t or 'building:part' in t): continue
    p = poly([g(k) for k in q])
    if p.is_empty: continue
    p = big(p); c = p.representative_point()
    if not land.contains(c) or p.area < 30: 
        if not ('building:part' in t and math.hypot(c.x + 174, c.y + 1881) < 90): continue
    h = tag(t, 'height') or tag(t, 'building:levels') * 3.6; pt = 'building' not in t; o = dict(id=e['id'], p=p, h=h, L=tag(t, 'building:levels'), y0=tag(t, 'min_height'), n=t.get('name:en') or t.get('name') or '', k=t.get('building', ''), pt=pt)
    (PT if pt else BL).append(o)
burj = [o for o in PT if math.hypot(o['p'].centroid.x + 174, o['p'].centroid.y + 1881) < 80 and o['id'] != 446646206]; pod = next(o for o in BL if o['id'] == 446646206); print('ступеней Бурдж-Халифы', len(burj))
gone = []
T = []   # башни и дома: [id, контур, низ, верх, вид]
seen = []
mall = rel(18195959); mall = big(mall); BL = [o for o in BL if o['id'] not in SKIP and o['id'] != 446646206 and not (mall.buffer(1).contains(o['p'].representative_point()) and o['h'] < 30)]
souk = rel(1715611); twn = rel(14562611)
for i, o in ((-2, souk), (-3, twn)): BL.append(dict(id=i, p=o, h=15, L=4, y0=0, n='souk' if i == -2 else 'town', k='x', pt=False))
BL.append(dict(id=-1, p=mall, h=20, L=4, y0=0, n='mall', k='x', pt=False))
north = lambda c: c.y < -2470 and (c.x > 262 or c.x < -300) or c.y < -2690 or c.y < -2300 and c.x > 420 or c.x > 610 and c.y < -2130   # за шоссе — пляж и парк, виллы Сатвы не нужны
for o in BL + PT:
    if o in burj: continue
    p = o['p']; c = p.representative_point()
    if north(c) and not (o['h'] > 120 and c.y > -2800) and 'Dusit' not in o['n']: continue
    if o['id'] in (240462845,): continue
    q = p.difference(corr.buffer(1.2)).difference(lake.buffer(.2) if o['id'] not in (-2,) else Polygon())
    if q.is_empty: gone.append(o['n'] or o['id']); continue
    q = big(q).buffer(-.6).buffer(.6)
    if q.is_empty or q.area < .55 * p.area and o['h'] < 60 and o['id'] > 0 or q.area < .5 * p.area and o['id'] > 0 or q.is_empty: gone.append((o['n'] or o['id'], round(o['h']), round(q.area / p.area, 2))); continue
    o = {**o, 'p': big(q).simplify(.35)}
    T.append(o)
print('домов', len(T), 'не встали:', [k for k in gone if isinstance(k, tuple) and k[1] > 60 or isinstance(k, str)][:30])
# части внутри здания: здание — цоколь; без частей — само по себе
for o in T: o['par'] = None
bd = [o for o in T if not o['pt']]
for o in T:
    if o['pt']:
        for b in bd:
            if b['p'].buffer(1).contains(o['p'].representative_point()): o['par'] = b['id']; break
par = {o['par'] for o in T if o['par']}
for o in T:
    a = o['p'].area
    if o['id'] in par and o['h'] > 40 and not o['pt']: o['h'] = 24   # у цоколя с башней записана высота башни
    if not o['h']: o['h'] = (22 if o['id'] in par else rnd.choice([14, 18, 22, 26])) if a > 600 else rnd.choice([7, 10])
    if o['pt'] and o['y0'] and not o['par']: o['y0'] = 0
T = [o for o in T if not (o['pt'] and o['h'] <= 6)]
# дома у воды стоят на набережной, а не в воде
land = big(land.union(unary_union([o['p'].buffer(9, join_style=1) for o in T if o['pt'] == False or o['h'] > 20])).buffer(14).buffer(-14))
# ---------- земля: плитка, газоны, песок ----------
BU = unary_union([o['p'] for o in T] + [pod['p']]); lawn0 = unary_union([poly([g(q) for q in e['geometry']]) for e in E if (e.get('tags') or {}).get('leisure') in ('park', 'garden') and e.get('geometry') and len(e['geometry']) > 3]); 
sand = land.buffer(-1).intersection(poly([(-700, -2990), (-700, -2800), (-590, -2830), (-430, -2876), (-250, -2917), (-60, -2914), (140, -2924), (235, -2928), (330, -2922), (384, -2850), (440, -2700), (640, -2500), (900, -2300), (900, -3200), (-700, -3200)])).difference(isle.buffer(6)).difference(corr.buffer(1))
pv = land.buffer(-2.2).difference(corr.buffer(-.05)).difference(lake).difference(sand.buffer(.01)); pv = pv.difference(unary_union(pools)) if pools else pv
town = unary_union([o['p'].buffer(26) for o in T] + [lake.buffer(34), pod['p'].buffer(70), corr.buffer(9), isle.buffer(2)]); park = pv.difference(town.buffer(10).buffer(-10)); lawn = unary_union([lawn0.intersection(pv), park.buffer(-1.5).buffer(1.5)]).difference(BU.buffer(2.6)).difference(lake.buffer(5)).buffer(-1.2).buffer(1.2); lawn = MultiPolygon([q for q in polys(lawn) if q.area > 25])
# зелёные островки на площадях: по направлению ближайшей улицы
ISL = []; free = prep(pv.difference(lawn.buffer(7)).difference(BU.buffer(5.5)).difference(lake.buffer(9)).difference(corr.buffer(4.5))); segs = [(NODES[a][:2], NODES[b][:2]) for a, b, *_ in EDGES[:k0]]
def near(x, z):
    best = (1e9, 0)
    for (ax, az), (bx, bz) in segs:
        dx, dz = bx - ax, bz - az; t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1))); d = math.hypot(x - ax - dx * t, z - az - dz * t)
        if d < best[0]: best = (d, math.atan2(dz, dx))
    return best[1]
for gx in range(-760, 900, 19):
    for gz in range(-2900, -1000, 17):
        x, z = gx + (rnd.random() - .5) * 5, gz + (rnd.random() - .5) * 4
        if not free.contains(Point(x, z)): continue
        a = near(x, z); L, W = 5.5 + rnd.random() * 2.5, 1.5 + rnd.random() * .5; c, s = math.cos(a), math.sin(a); q = Polygon([(x + c * u * (L - W) - s * v * .01, z + s * u * (L - W) + c * v * .01) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]).buffer(W, quad_segs=3)
        if free.contains(q) and all(math.hypot(x - o[1], z - o[2]) > 13 for o in ISL): ISL.append((q, x, z, a, L))
lawn = unary_union([lawn] + [o[0] for o in ISL]); print('островков', len(ISL))
# деревянный настил набережной вокруг озера, гранит у Бурдж-Халифы, крупная плитка у молла, остальное — светлая плитка
deck = lake.buffer(6.5).difference(lake).intersection(pv).difference(lawn); plz = unary_union([pod['p'].buffer(46), Point(120, -1700).buffer(60)]).intersection(pv).difference(lawn).difference(deck); old = unary_union([souk.buffer(16), twn.buffer(26), Point(60, -1420).buffer(150)]).intersection(pv).difference(lawn).difference(deck).difference(plz)
base = pv.difference(unary_union([deck, plz, old])).difference(lawn)
GR = []
def ground(kind, G, sm=.12):
    for q in polys(G):
        if q.area < 1.5: continue
        q = q.simplify(sm).buffer(0)
        for k in polys(q): GR.append([kind] + [[v for p in list(r.coords)[:-1] for v in (r1(p[0]), r1(p[1]))] for r in [k.exterior, *k.interiors] if len(r.coords) > 3])
# крупные куски режутся сеткой: рисуются только те, что рядом
def tiles(G, s=260):
    a, b, c, d = G.bounds; o = []
    for i in range(int(a // s), int(c // s) + 1):
        for j in range(int(b // s), int(d // s) + 1): q = G.intersection(box(i * s, j * s, i * s + s, j * s + s)); o += polys(q)
    return MultiPolygon(o) if o else Polygon()
for k, G in ((0, base), (1, plz), (2, old), (3, deck), (9, lawn)): ground(k, tiles(G))
# ---------- пальмы, деревья ----------
TR = []; BP = prep(BU.buffer(2.4)); CP = prep(core.buffer(.9)); LP = prep(lake.buffer(1.6)); cells = set(); LA = prep(land)
def tree(k, x, z, h, m=0):
    if not LA.contains(Point(x, z)) or BP.contains(Point(x, z)) or CP.contains(Point(x, z)) or LP.contains(Point(x, z)): return
    c = (round(x / 4), round(z / 4))
    if c in cells: return
    cells.add(c); TR.append([k, r1(x), r1(z), r2(h), r2(rnd.random() * 6.28)])
for a, b, t, *_ in EDGES[:k0]:      # вдоль тротуаров
    if t == 'hwy': continue
    A, Bb = NODES[a], NODES[b]; l = math.dist(A[:2], Bb[:2]); dx, dz = (Bb[0] - A[0]) / l, (Bb[1] - A[1]) / l; n = int(l / (11 if t == 'dbl' else 14))
    for i in range(n):
        s = (i + .5) * l / n
        for sd in (1, -1): w = HW[t] + 1.7; tree(0, A[0] + dx * s - dz * sd * w, A[1] + dz * s + dx * sd * w, 7.5 + rnd.random() * 2.5)
dg = {}
for a, b, *_ in EDGES: dg[a] = dg.get(a, 0) + 1; dg[b] = dg.get(b, 0) + 1
for a, b, t, *_ in EDGES[:k0]:      # пальмы посередине бульвара
    if t != 'dbl': continue
    A, Bb = NODES[a], NODES[b]; l = math.dist(A[:2], Bb[:2]); s0, s1 = (34 if dg[a] > 2 else 5), l - (34 if dg[b] > 2 else 5); n = int((s1 - s0) / 11)
    for i in range(max(0, n)): s = s0 + (i + .5) * (s1 - s0) / n; TR.append([0, r1(A[0] + (Bb[0] - A[0]) / l * s), r1(A[1] + (Bb[1] - A[1]) / l * s), r2(8.5 + rnd.random() * 2), r2(rnd.random() * 6.28)])
for q, x, z, a, L in ISL:      # на островке две пальмы и кусты между ними
    c, s = math.cos(a), math.sin(a)
    for u in (-.62, .62): TR.append([0 if rnd.random() < .8 else 1, r1(x + c * L * u), r1(z + s * L * u), r2(6.5 + rnd.random() * 3), r2(rnd.random() * 6.28)])
    for u in (-.95, -.02, .95): TR.append([2, r1(x + c * L * u + (rnd.random() - .5) * .5), r1(z + s * L * u + (rnd.random() - .5) * .5), r2(.8 + rnd.random() * .4), r2(rnd.random() * 6.28)])
LX = lake.buffer(8.6).exterior
for k in range(0, int(lake.exterior.length), 12): p = LX.interpolate(k); tree(0, p.x, p.y, 7 + rnd.random() * 2)
for q in polys(lawn):
    a, b, c, d = q.bounds; n = int(q.area / (190 if q.area < 9000 else 260))
    Q = prep(q.buffer(-1.5))
    for _ in range(n):
        x, z = a + rnd.random() * (c - a), b + rnd.random() * (d - b)
        if Q.contains(Point(x, z)): tree(0 if rnd.random() < .55 else 1, x, z, 6 + rnd.random() * 4)
L = sand.boundary; 
for q in polys(sand):
    a, b, c, d = q.bounds; Q = prep(q.buffer(-5))
    for _ in range(int(q.area / 420)):
        x, z = a + rnd.random() * (c - a), b + rnd.random() * (d - b)
        if Q.contains(Point(x, z)) and land.boundary.distance(Point(x, z)) > 24: tree(0, x, z, 7 + rnd.random() * 3)
print('деревьев', len(TR))
# ---------- рельеф ----------
i0, i1 = int((-1090 - GX) / RES), int((940 - GX) / RES); j0, j1 = 1, int((-700 - GZ) / RES); ni, nj = i1 - i0 + 1, j1 - j0 + 1
xs = GX + (np.arange(ni) + i0) * RES; zs = GZ + (np.arange(nj) + j0) * RES; X, Z = np.meshgrid(xs, zs); inn = contains_xy(land, X, Z); dl = distance_transform_edt(inn) * RES; dw = distance_transform_edt(~inn) * RES
snd = contains_xy(sand.buffer(3), X, Z); dl2 = np.where(inn, dl, -dw)
H = np.where(inn, 3.0, -10.0); bch = contains_xy(sand.buffer(60), X, Z)
sl = np.where(bch, 11.0, 4.6); H = np.clip(3.0 - np.maximum(0, sl - dl2) / sl * 3.6, None, 3.0); H = np.where(dl2 < 0, np.maximum(-10, -.6 + dl2 * np.where(bch, .055, .5)), H)
LKm = contains_xy(lake.buffer(-.5), X, Z); H = np.where(LKm, -2.0, H)
PVm = contains_xy(unary_union([pv, lake.buffer(1)]).buffer(-.2), X, Z) & (dl2 > 9.6)   # у края суши земля не опускается: иначе вдоль дома щель
# где рельеф меняется: суша Дубая, море вокруг неё, засыпанные русла; остальной город остаётся как был
mask = inn | (X > -400) & (Z < -1000) & (dl2 > -400) & (X > 40) | (Z < -2196); keep = ~mask
# ---------- вывод ----------
def enc(A): u = A.astype('<i2'); d = u.copy(); d[:, 1:] = (u[:, 1:].astype(np.int32) - u[:, :-1]).astype(np.int16); c = zlib.compressobj(9, 8, -15); return base64.b64encode(c.compress(d.tobytes()) + c.flush()).decode()
def rawz(b): c = zlib.compressobj(9, 8, -15); return base64.b64encode(c.compress(b) + c.flush()).decode()
Pn = np.zeros((nj, ni, 4), np.uint8); Pn[..., 3] = np.where(inn & (snd | (dl2 < 14) & bch) | (dl2 < 0) & bch, 255, 0); Pn[..., 2] = np.where(inn & ~snd, 60, 0)
rg = lambda p: [v for q in list(p.exterior.coords)[:-1] for v in (r2(q[0]), r2(q[1]))]
def ccw(p): return p
out = dict(v=1, i0=i0, j0=j0, ni=ni, nj=nj, h=enc(np.round(H * 10)), p=rawz(Pn.tobytes()), m=rawz(np.packbits(PVm.astype(np.uint8)).tobytes()), k=rawz(np.packbits(mask.astype(np.uint8)).tobytes()),
  nodes=[[i, r1(q[0]), r1(q[1]), q[2]] for i, q in NODES.items()], edges=EDGES, bridge=k0, gate=node(-786, -2044.6), south=S[-1],
  land=[v for q in list(land.simplify(.8).exterior.coords)[:-1] for v in (r1(q[0]), r1(q[1]))],
  du=dict(g=GR, lake=[[v for q in list(r.coords)[:-1] for v in (r1(q[0]), r1(q[1]))] for r in [lake.exterior, *lake.interiors]], pools=[rg(q.simplify(.2)) for q in pools], fnt=[[v for q in P for v in (r1(q[0]), r1(q[1]))] for P in fnt],
    burj=[[o['h'], rg(o['p'].simplify(.05))] for o in sorted(burj, key=lambda o: -o['h'])], pod=rg(pod['p'].simplify(.05)), b=[[o['id'], rg(o['p']), r1(o['y0']), r1(o['h']), 1 if o['pt'] else 0, o['par'] or 0, o['n'][:26], int(o['L'])] + ([[rg(Polygon(h)) for h in o['p'].interiors]] if o['p'].interiors else []) for o in T], tr=TR, isle=[-172, -3080]))
s = json.dumps(out, ensure_ascii=False, separators=(',', ':')); open('maps/dubai.json', 'w').write(s); print('файл', len(s) // 1024, 'КБ; узлов', len(NODES), 'дорог', len(EDGES), 'земля', len(GR), 'точек', sum(len(r) for q in GR for r in q[1:]) // 2)
if len(sys.argv) > 2:
    from PIL import Image, ImageDraw
    x0, z0, x1, z1 = -1090, -3168, 940, -700; im = Image.new('RGB', (x1 - x0, z1 - z0), '#20406a'); d = ImageDraw.Draw(im); q = lambda P: [(a - x0, b - z0) for a, b in P]
    d.polygon(q(land.exterior.coords), fill='#d8cdb0')
    for k, *R in GR: d.polygon(q(list(zip(R[0][::2], R[0][1::2]))), fill={0: '#e4e0d6', 1: '#c9c4bc', 2: '#d9c4a0', 3: '#b08a60', 9: '#86b060'}[k]); [d.polygon(q(list(zip(r[::2], r[1::2]))), fill='#d8cdb0') for r in R[1:]]
    d.polygon(q(lake.exterior.coords), fill='#58b0e0'); [d.polygon(q(h.coords), fill='#e4e0d6') for h in lake.interiors]
    for k, *R in GR:
        if k in (9, 3): d.polygon(q(list(zip(R[0][::2], R[0][1::2]))), fill={3: '#b08a60', 9: '#86b060'}[k])
    d.polygon(q(lake.exterior.coords), outline='#205070')
    for o in sorted(T, key=lambda o: o['h']): c = int(max(0, 215 - o['h'] * .8)); d.polygon(q(o['p'].exterior.coords), fill=(c, c, min(255, c + 40)), outline='#222')
    for o in burj: d.polygon(q(o['p'].exterior.coords), fill='#203060')
    for a, b, t, *_ in EDGES: d.line(q([NODES[a][:2], NODES[b][:2]]), fill={'dbl': '#b03030', 'avenue': '#d07020', 'street': '#606060', 'hwy': '#7030a0'}[t], width=int(HW[t] * 2))
    for k, x, z, *_ in TR: d.ellipse((x - x0 - 2, z - z0 - 2, x - x0 + 2, z - z0 + 2), fill='#107010' if k == 0 else '#0a4010')
    im.save(sys.argv[2])
