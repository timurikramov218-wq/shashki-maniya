# Ташкент-Сити: карта района из открытых данных OpenStreetMap (© участники OpenStreetMap, ODbL) → maps/tashkent.json
# Запуск: PYTHONPATH=<shapely> python3 gen.py <папка с выгрузкой m_*.json> <куда писать>
# Выгрузка: https://api.openstreetmap.org/api/0.6/map.json?bbox=69.2370,41.3080,69.2580,41.3210 (и полоса до 41.3245)
import json, math, sys, os, zlib, base64, random, glob
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union
from shapely import affinity, set_precision, STRtree
SRC, OUT = sys.argv[1], sys.argv[2]
E = {}
for f in sorted(glob.glob(SRC + '/m_[an]*.json')):
    try:
        for e in json.load(open(f))['elements']: E.setdefault((e['type'], e['id']), e)
    except Exception as x: print(f, x)
N = {e['id']: e for e in E.values() if e['type'] == 'node'}; W = {e['id']: e for e in E.values() if e['type'] == 'way'}; RL = {e['id']: e for e in E.values() if e['type'] == 'relation'}
LA = 41.3145; KX = 111320 * math.cos(math.radians(LA)); KY = 110574; CX, CY = 50, 235   # центр карты в метрах от точки 69.2475, 41.3145
loc = lambda lon, lat: ((lon - 69.2475) * KX, (lat - LA) * KY)
g = lambda x, y: (x - CX, CY - y)                       # местные метры (восток, север) → координаты игры (x, z)
G = lambda n: g(*loc(N[n]['lon'], N[n]['lat']))
T = lambda e: e.get('tags', {})
pts = lambda w: [G(n) for n in w['nodes'] if n in N]
def poly(w):
    p = pts(w)
    if len(p) < 4: return None
    q = Polygon(p); q = q if q.is_valid else q.buffer(0); return q if q.area > 0.3 else None

# составной контур (отношение multipolygon): внешние линии минус внутренние — дома с дворами, большие площади
def mpoly(r):
    from shapely.ops import polygonize
    L = {k: [LineString(pts(W[m['ref']])) for m in r.get('members', []) if m['type'] == 'way' and (m['role'] or 'outer') == k and m['ref'] in W and len(pts(W[m['ref']])) > 1] for k in ('outer', 'inner')}
    f = lambda q: unary_union([p.buffer(0) for p in polygonize(unary_union(q))]) if q else Polygon()
    p = f(L['outer']).difference(f(L['inner'])); return p if p.area > 0.3 else None

# ---------- улицы: узлы и перегоны (метры от точки отсчёта, x — восток, y — север) ----------
J = {'SW': (-503, -290), 'NW': (-401, 822), 'NE': (602, 740), 'SE': (494, -346), 'KS': (-414, -298), 'KP': (-43, -317), 'KY': (259, -334), 'EU': (521, -30), 'AH': (582, 634), 'EZ': (563, 395), 'NS': (-350, 824),
     'SZ': (-387, 481), 'SR': (-371, 665), 'SH': (-369, 719), 'ZW': (-137, 458), 'ZH': (241, 424), 'ZY': (328, 416), 'UP': (-12, 13), 'UY': (288, -14), 'HJ': (248, 505), 'HR': (254, 608), 'HH': (263, 659)}
S = [  # тип, точки
 ('bul', 'SW', (-504, -264), (-476, -150), (-451, 158), (-427, 468), (-404, 763), 'NW'), ('bul', 'NW', 'NS'), ('bul', 'NS', (-243, 818), (-105, 805), (92, 787), (250, 771), (460, 752), (560, 743), 'NE'),
 ('bul', 'NE', (590, 685), 'AH'), ('bul', 'AH', (572, 545), (567, 450), 'EZ'), ('bul', 'EZ', (555, 311), (525, 17), 'EU'), ('bul', 'EU', (511, -133), (506, -188), (500, -262), 'SE'),
 ('bul', 'SE', (461, -345), 'KY'), ('bul', 'KY', (187, -330), (13, -321), 'KP'), ('bul', 'KP', (-118, -313), (-240, -306), (-344, -302), 'KS'), ('bul', 'KS', 'SW'),
 ('st4', 'KS', (-424, -262), (-438, -210), (-438, -140), (-416, 90), (-403, 271), (-392, 413), 'SZ'), ('st4', 'SZ', (-378, 581), 'SR'), ('st4', 'SR', 'SH'), ('st4', 'SH', (-364, 765), 'NS'),
 ('st4', 'SZ', (-342, 477), (-250, 469), 'ZW'), ('st4', 'ZW', (-85, 454), (67, 440), (189, 429), 'ZH'), ('st4', 'ZH', 'ZY'), ('st4', 'ZY', (469, 403), 'EZ'),
 ('st4', 'ZW', (-140, 431), (-157, 253), (-175, 48), (-164, 30), (-76, 19), 'UP'), ('st4', 'UP', (119, 1), (160, -3), 'UY'), ('street', 'UY', (491, -27), 'EU'),
 ('st4', 'ZY', (326, 398), (311, 241), (304, 168), (289, 9), 'UY'), ('st4', 'UY', (286, -33), (275, -149), (260, -310), 'KY'), ('street', 'UP', (-21, -76), (-29, -154), (-42, -293), 'KP'),
 ('street', 'ZH', (244, 451), 'HJ'), ('street', 'HJ', (257, 588), 'HR'), ('street', 'HR', 'HH'), ('street', 'SR', (-276, 656), (-57, 636), 'HR'),
 ('street', 'SH', (-208, 704), (-6, 685), (63, 678), 'HH'), ('street', 'HH', (375, 649), (521, 637), 'AH'), ('street', 'HJ', (352, 495), (455, 486)),
 ('bul', 'NW', (-520, 832), (-660, 844)), ('bul', 'NW', (-396, 900), (-384, 985)), ('bul', 'NE', (606, 850), (614, 985)), ('bul', 'NE', (720, 731), (860, 720)), ('bul', 'SE', (486, -430), (480, -560)), ('bul', 'SE', (620, -352), (770, -360)),
 ('bul', 'SW', (-600, -283), (-740, -272)), ('bul', 'SW', (-552, -385), (-618, -505)), ('st4', 'KS', (-388, -345), (-384, -440), (-396, -560))]
LIT = {'SW', 'NW', 'NE', 'SE', 'KS', 'KY', 'EU', 'EZ', 'SZ', 'ZW', 'ZY', 'UY', 'NS', 'UP'}
CW = {'bul': 12.7, 'st4': 7, 'street': 3.6}; SW = {'bul': 4, 'st4': 3, 'street': 3}; RAD = {'bul': 12, 'st4': 8, 'street': 6}
nodes, edges, jid, lines = [], [], {}, []
def nd(p):
    if isinstance(p, str):
        if p not in jid: jid[p] = len(nodes) + 1; x, z = g(*J[p]); nodes.append([jid[p], round(x, 1), round(z, 1), 1 if p in LIT else 0])
        return jid[p]
    x, z = g(*p); nodes.append([len(nodes) + 1, round(x, 1), round(z, 1), 0]); return len(nodes)
for s in S:
    ids = [nd(p) for p in s[1:]]
    for a, b in zip(ids, ids[1:]): edges.append([len(edges) + 1, a, b, s[0], 1])
    lines.append((s[0], LineString([(nodes[i - 1][1], nodes[i - 1][2]) for i in ids])))
ring = [p for s in S[:11] for p in s[1:-1]]; RING = Polygon([g(*(J[p] if isinstance(p, str) else p)) for p in ring]); assert RING.is_valid
asph = unary_union([l.buffer(CW[t], cap_style='flat', join_style='round') for t, l in lines] + [Point(l.coords[i]).buffer(CW[t]) for t, l in lines for i in (0, -1)])
asph = asph.buffer(9).buffer(-9)                       # скругления на углах перекрёстков
walk = unary_union([l.buffer(CW[t] + SW[t], cap_style='flat') for t, l in lines]).union(asph.buffer(3))
REG = RING.difference(asph.buffer(1.3))                 # всё, что внутри кольца улиц (край земли прячется под тротуаром)

# ---------- слои земли ----------
def lay(w): return int(float(T(w).get('layer', 0) or 0))
def wide(w, d):
    try: return float(str(T(w).get('width', d)).split()[0])
    except Exception: return d
ways = [w for w in W.values() if len(w['nodes']) > 1]; near = REG.buffer(30)
Zone = poly(W[547234535]); Park = poly(W[749136173]); lake = poly(W[790949359]).buffer(1.2).buffer(-1.2)
bld, part = {}, {}
for w in ways:
    t = T(w); p = None
    if 'building' in t or 'building:part' in t:
        p = poly(w)
        if p is None or not RING.contains(p.centroid): continue
        (bld if 'building' in t else part)[w['id']] = (p, t)
for i, r in RL.items():                                     # дома с внутренним двором
    t = T(r)
    if t.get('type') == 'multipolygon' and ('building' in t or 'building:part' in t):
        p = mpoly(r)
        if p is not None and RING.contains(p.centroid): (bld if 'building' in t else part)[i] = (p, t)
own = unary_union([p for p, t in bld.values()])            # части без общего контура (второй ряд Boulevard) — тоже дома
solo = {i for i, (p, t) in part.items() if p.intersection(own).area < p.area * 0.4}
L = {k: [] for k in ('grass', 'flower', 'pave', 'ped', 'asph', 'park', 'cyc', 'play', 'steps', 'pool', 'court')}; bridges = []; stairs = []; tunnels = []; lots = []; shel = []; foot = []
for i, r in RL.items():                                     # площади и пешеходные улицы из составных контуров
    if T(r).get('type') == 'multipolygon' and T(r).get('highway') in ('pedestrian', 'footway'):
        a = mpoly(r)
        if a is not None and a.intersects(near): L['ped'].append(a); print('площадь', i, round(a.area), 'м²')
for w in ways:
    t = T(w); h = t.get('highway'); P = pts(w)
    if len(P) < 2 or not LineString(P).intersects(near): continue
    if 'building' in t or 'building:part' in t: continue
    closed = P[0] == P[-1] and len(P) > 3; a = poly(w) if closed else None
    if h and lay(w) < 0: tunnels.append(w['id']); continue
    if h in ('footway', 'path', 'pedestrian'):
        if t.get('indoor') == 'yes' or t.get('footway') == 'crossing': continue
        if lay(w) > 0:
            bridges.append((w['id'], a, P, wide(w, 3.2 if h == 'footway' else 6))); continue
        if not a and t.get('covered') != 'yes': foot.append((LineString(P), wide(w, 3.0), h))
        if t.get('area') == 'yes' and a: L['ped'].append(a)
        elif h == 'pedestrian': L['ped'].append(LineString(P).buffer(wide(w, 7) / 2, join_style='round'))
        else:
            q = LineString(P); inpark = Park.contains(q.interpolate(0.5, normalized=True)); L['pave'].append(q.buffer(wide(w, 3.0 if inpark else 2.4) / 2, join_style='round'))
    elif h == 'steps': q = LineString(P); L['steps'].append(q.buffer(wide(w, 3) / 2, cap_style='flat')); stairs.append((P, wide(w, 3)))
    elif h == 'cycleway':
        if w['id'] == 1472055919: continue                    # у северной улицы — ниже, вдоль проезжей части
        if lay(w) > 0: bridges.append((w['id'], None, P, 3)); continue
        L['cyc'].append(LineString(P).buffer(1.5))
    elif h in ('service', 'living_street', 'residential', 'unclassified') and not t.get('tunnel'):
        q = LineString(P)
        if any(l.buffer(6).contains(q) for _, l in lines): continue
        L['asph'].append(q.buffer(wide(w, 5.6 if h == 'service' else 6.4) / 2, join_style='round'))
    elif a:
        if t.get('landuse') == 'grass' or t.get('leisure') == 'garden': L['grass'].append(a)
        elif t.get('landuse') in ('greenery', 'flowerbed'): L['flower'].append(a)
        elif t.get('amenity') == 'parking' and lay(w) >= 0: L['park'].append(a); lots.append(a)
        elif t.get('leisure') in ('playground', 'fitness_station', 'pitch'): L['play'].append(a) if t.get('leisure') != 'pitch' else L['court'].append(a)
        elif t.get('amenity') == 'shelter': shel.append(a)
        elif t.get('natural') == 'water' or t.get('amenity') == 'fountain':
            if w['id'] != 790949359: L['pool'].append(a)
# «Бульвар»: полоса у магазинов вымощена (на фото — широкий тротуар с террасами), газоны — только те, что есть на карте
BLV = unary_union([Polygon(bld[i][0].exterior) for i in (790953463, 790953474, 790953480, 10987179, 10987180, 10987181, 10987182, 12173383, 1221686124) if i in bld])
L['ped'].append(BLV.buffer(8.6, join_style='mitre').difference(BLV).difference(unary_union(L['grass'])))
# велодорожки вдоль улиц (красные, с жёлтым кантом) и полоса кустов у южной улицы
def side(pp, off, x0, x1): l = LineString([g(*(J[q] if isinstance(q, str) else q)) for q in pp]).offset_curve(off); return l.intersection(box(x0 - CX, -999, x1 - CX, 999))
SOUTH = [(-164, 30), (-76, 19), 'UP', (119, 1), (160, -3), 'UY']; NORTH = ['ZW', (-85, 454), (67, 440), (189, 429), 'ZH']
trk = [side(SOUTH, -14.1, -122, 268), side(NORTH, 12, -122, 218)]; L['cyc'] += [l.buffer(1.3, cap_style='flat') for l in trk]
hedge = unary_union([side(SOUTH, -11.4, a, b).buffer(1.25, cap_style='flat') for a, b in ((-112, -48), (22, 74), (156, 262))])
# площадь у южного входа: цветочные полосы лучами
RAYS = [((43.7, 196.2), (50.9, 205.9)), ((52.1, 193.3), (56.2, 200.2)), ((62.3, 191.7), (63.3, 197.8)), ((71.4, 192.6), (70.1, 203.2)), ((81.7, 194.8), (79.6, 205.4)), ((91.4, 200.6), (87.6, 211.0))]
beds = unary_union([LineString(r).buffer(1.35, cap_style='flat') for r in RAYS])
# красная дорожка вокруг озера: на снимке широкая, около 8 м, — от линии карты внутрь, к воде
from shapely.ops import polygonize
_rl = [LineString(pts(w)) for w in ways if T(w).get('highway') == 'cycleway' and all(abs(x) < 190 and abs(z) < 215 for x, z in pts(w))]
RINGP = max(polygonize(unary_union(_rl)), key=lambda q: q.area, default=None); print('кольцо дорожки', RINGP and round(RINGP.area), 'м²', len(_rl))
if RINGP: L['cyc'].append(RINGP.difference(RINGP.buffer(-6.4)))
U = {k: unary_union(v).intersection(REG) if v else Polygon() for k, v in L.items()}
base = unary_union([p for p, t in bld.values()] + [part[i][0] for i in solo])
pool = U['pool'].difference(lake); water = lake.union(pool)
land = REG.difference(base).difference(water)
cl = lambda s, r=0.35: s.buffer(-r).buffer(r * 2).buffer(-r)          # убрать волоски и щели
asphY = cl(U['asph'].union(U['park'])).difference(Park.buffer(-4)).intersection(land)
cyc = U['cyc'].intersection(land).difference(asphY); play = U['play'].union(U['court']).intersection(land).difference(asphY); hedge = hedge.intersection(land).difference(cyc.buffer(.15)); beds = beds.intersection(land)
ped = U['pave'].union(U['ped']).union(U['steps']).intersection(land)
# где под ногами по умолчанию газон: парк, дворы, незастроенные участки у метро
gard = poly(W[749136174]) if 749136174 in W else None                 # дворы жилых домов: дорожка вдоль стен, остальное — газон
def yard(a, wall, road): return a.difference(base.buffer(wall, join_style='mitre')).difference(asphY.buffer(road)).buffer(-1.6).buffer(1.6)
north = Polygon([g(-366, 716), g(-208, 702), g(255, 656), g(251, 613), g(-57, 640), g(-276, 660), g(-366, 669)]).buffer(-7)
second = Polygon([g(-240, 440), g(-158, 440), g(-183, 70), g(-284, 74)])
west = Polygon([g(-346, -122), g(-196, -118), g(-196, -196), g(-203, -262), g(-122, -262), g(-122, -286), g(-346, -276)])
gz = [Park, yard(north, 5, 2), yard(second, 3.4, 1.5), yard(west, 6, 1.5)] + [yard(poly(w), 4.2, 2) for w in ways if T(w).get('landuse') == 'residential' and w['nodes'][0] == w['nodes'][-1] and poly(w) is not None and Zone.buffer(5).contains(poly(w).centroid)]
green0 = unary_union(gz).intersection(land)
for w in ways:                                                       # середина дворовых петель — газон
    if T(w).get('highway') == 'service' and w['nodes'][0] == w['nodes'][-1] and len(w['nodes']) > 6:
        a = poly(w)
        if a and a.area > 300 and Zone.contains(a): green0 = green0.union(a.buffer(-3.4))
flower = U['flower'].intersection(land)
grass = unary_union([green0, U['grass'].intersection(land)]).difference(ped).difference(asphY).difference(play).difference(cyc).difference(flower).difference(hedge.buffer(3.2))
grass = grass.buffer(-0.3).buffer(0.6, join_style='round').buffer(-0.3).intersection(land)
flower = flower.difference(ped).difference(asphY).difference(play).difference(cyc).buffer(-0.15).buffer(0.15).difference(cyc.buffer(.4)).union(hedge).union(beds)
grass = grass.difference(walk); flower = flower.difference(walk); play = play.difference(walk)      # под тротуарами улиц — только плитка
cyc = cyc.difference(play); pave = land.difference(grass).difference(flower).difference(asphY).difference(play).difference(cyc)
pave = pave.buffer(-0.05).buffer(0.05)
play1 = U['court'].intersection(play); play0 = play.difference(play1)
# мощение: у каждого квартала своя плитка (номер — рисунок в шейдере земли)
def zone(q):
    c = q.representative_point(); x, y = c.x + CX, CY - c.y
    if y < 120 and x < -120: return 3 if y < -100 or x > -185 and y < 20 else 2
    if Park.contains(c): return 0
    if y > 625: return 7                                   # полоса у Навои
    if y > 455 and x < 235: return 6                       # Gardens
    if y > 430: return 5                                   # Central Plaza
    if x > 295: return 1 if y > -20 else 5                 # молл; Nest One
    if x < -120 and y > -110: return 2                     # Boulevard
    if x < -40: return 3                                   # банки, метро
    return 4                                               # Hilton, Congress Hall, опера
LAY = {'grass': grass, 'flower': flower, 'pave': pave, 'asph': asphY, 'cyc': cyc, 'play': play0, 'court': play1}
for k, v in LAY.items(): print(k, round(v.area), 'м²')

if len(sys.argv) > 3: exec(open(sys.argv[3]).read())

# ---------- предметы: деревья, скамейки, фонари, машины ----------
random.seed(20); R = random.random; objs = []; oid = [0]
def put(k, x, z, r=0.0, sc=1.0, v=0, s=0): oid[0] += 1; objs.append([oid[0], k, round(x, 1), round(z, 1), round(r % 6.2832, 2), s, 0, 0, 0, round(sc, 2), v])
class Grid:                                              # быстрый поиск соседей
    def __init__(s, c): s.c, s.d = c, {}
    def add(s, x, z): s.d.setdefault((int(x // s.c), int(z // s.c)), []).append((x, z))
    def near(s, x, z, r):
        a, b = int(x // s.c), int(z // s.c); n = int(r // s.c) + 1
        return any((p - x) ** 2 + (q - z) ** 2 < r * r for i in range(a - n, a + n + 1) for j in range(b - n, b + n + 1) for p, q in s.d.get((i, j), ()))
from shapely.prepared import prep
from shapely import contains_xy, prepare
TG = Grid(8); hard = unary_union([asph.buffer(0.7), asphY.buffer(0.6), base.buffer(1.6), water.buffer(0.8), cyc.buffer(0.5), play.buffer(0.6), hedge, beds.buffer(.8), Point(65, 203).buffer(17)]); ped4 = ped.buffer(-0.4); base1 = base.buffer(1)
for q in (REG, hard, ped4, base1): prepare(q)
# деревья: [вид, x·10, z·10, поворот·100, высота·100]; виды — из tools/flora. Соседние деревья одной породы, как сажают в парках:
# участки по ~30 м со своей главной породой; у каждой улицы — своя
SP = ['lindenA', 'lindenB', 'elmA', 'elmB', 'planeA', 'planeB', 'oakA', 'oakB', 'birchA', 'birchB', 'plumA', 'blossomA', 'globeA', 'thujaA', 'thujaB', 'spruceA', 'spruceB', 'pineA', 'pineB', 'boxS', 'barberS', 'privetS']; trees = []
def plant(k, x, z, h): L = [q for q in SP if q.startswith(k)]; trees.append([SP.index(L[int(R() * len(L))]), round(x * 10), round(z * 10), int(R() * 628), round(h * 100)]); TG.add(x, z)
def hsh(*a): return ((math.sin(sum(v * k for v, k in zip(a, (127.1, 311.7, 74.7)))) * 43758.5453) % 1 + 1) % 1
def pick(mix, q):
    for m in mix:
        q -= m[1]
        if q <= 0: return m
    return mix[0]
def tree(x, z, mix, cell=30, seed=0):
    b = None
    for i in range(int(x // cell) - 1, int(x // cell) + 2):
        for j in range(int(z // cell) - 1, int(z // cell) + 2):
            d = math.hypot((i + hsh(i, j, seed)) * cell - x, (j + hsh(j, i, seed + 5)) * cell - z)
            if b is None or d < b[0]: b = (d, i, j)
    q = R(); m = pick(mix, hsh(b[1], b[2], seed + 9)) if q < .7 else pick(mix, hsh(b[1], b[2], seed + 13)) if q < .9 else pick(mix, R()); plant(m[0], x, z, m[2] + (m[3] - m[2]) * R())
PARKMIX = [('linden', .23, 4.6, 6.8), ('plane', .17, 5.2, 8), ('elm', .14, 4.2, 6.2), ('birch', .09, 5, 7.6), ('oak', .07, 4.8, 7), ('pine', .11, 4, 6.6), ('spruce', .05, 3.4, 6), ('thuja', .05, 2.4, 3.8), ('plum', .05, 3.2, 4.6), ('blossom', .04, 2.6, 3.8)]
for x, z in ((43.2, 195.4), (51.4, 192.2), (62.1, 190.9), (71.6, 191.9), (70.6, 199.4), (81.9, 193.9), (80.3, 201.8), (91.9, 199.4), (88.8, 207.6), (47.9, 201.8), (58.6, 203.2)): plant('globe', x, z, 3 + R() * .5)
n0 = 0
for e in N.values():
    if T(e).get('natural') != 'tree': continue
    x, z = G(e['id'])
    if not contains_xy(REG, x, z) or contains_xy(hard, x, z) or TG.near(x, z, 2.2): continue
    tree(x, z, PARKMIX); n0 += 1
STREET = [('plane', 6.4, 9), ('linden', 6, 8), ('elm', 6, 7.6), ('linden', 6, 8), ('oak', 6.2, 8.4), ('elm', 6, 7.6)]; ROW = [None]
def along(line, step, off, fn, a=6):
    n = max(1, int((line.length - 2 * a) // step))
    for i in range(n + 1):
        s = a + (line.length - 2 * a) * i / max(n, 1)
        if s < 0 or s > line.length: continue
        p, q = line.interpolate(max(0, s - .5)), line.interpolate(min(line.length, s + .5)); l = math.hypot(q.x - p.x, q.y - p.y) or 1; dx, dz = (q.x - p.x) / l, (q.y - p.y) / l
        for sd in (-1, 1): fn(line.interpolate(s).x - dz * sd * off, line.interpolate(s).y + dx * sd * off, dx, dz, sd)
def row(x, z, k=1): m = ROW[0]; plant(m[0], x, z, (m[1] + (m[2] - m[1]) * R()) * k)
def street_tree(x, z, dx, dz, sd):                        # аллеи вдоль тротуаров
    if contains_xy(hard, x, z) or TG.near(x, z, 6.2) or contains_xy(ped4, x, z) and R() < .5: return
    row(x, z, .68 if Park.distance(Point(x, z)) < 9 else 1)        # у парка деревья молодые
n1 = len(trees)
for i, (t, l) in enumerate(lines): c = l.interpolate(.5, normalized=True); ROW[0] = STREET[int(hsh(round(c.x / 90), round(c.y / 90), 3) * 6)] if t != 'bul' else STREET[1]; along(l, 9.5, CW[t] + SW[t] + 1.3, street_tree, 16)
def median(x, z, dx, dz, sd):
    if sd > 0 and not TG.near(x, z, 7) and all(Point(x, z).distance(Point(*g(*J[p]))) > 24 for p in J): row(x, z, .85)
ROW[0] = STREET[2]
for t, l in lines:
    if t == 'bul': along(l, 12, 0, median, 14)
n2 = len(trees); GP = grass.difference(Park).difference(base.buffer(4.5)).difference(ped.buffer(1)).difference(hard).buffer(-1.2)
YARD = [('linden', .28, 5.6, 8.4), ('elm', .18, 5, 7.6), ('birch', .12, 6, 9), ('oak', .07, 6, 8.4), ('spruce', .1, 4.4, 8), ('pine', .07, 5, 8), ('plum', .09, 3.4, 5), ('blossom', .09, 2.8, 4.2)]
for q in (GP.geoms if hasattr(GP, 'geoms') else [GP]):
    if q.is_empty: continue
    a = q.bounds; prepare(q)
    for _ in range(int(q.area / 95 * 3)):
        x, z = a[0] + R() * (a[2] - a[0]), a[1] + R() * (a[3] - a[1])
        if R() * 3 < 3 and contains_xy(q, x, z) and not TG.near(x, z, 6.5): tree(x, z, YARD, 24, 40)
print('деревья: на карте', n0, 'улицы', n2 - n1, 'дворы', len(trees) - n2, {k: sum(1 for t in trees if SP[t[0]] == k) for k in SP})
# скамейки: лицом к ближайшей дорожке
PL = [l for l, w, h in foot]; TR = STRtree(PL); bench = []
def facing(x, z):
    i = TR.nearest(Point(x, z)); l = PL[i]; q = l.interpolate(l.project(Point(x, z))); dx, dz = q.x - x, q.y - z; d = math.hypot(dx, dz)
    if d < .3:                                             # стоит прямо на дорожке — вдоль неё
        s = l.project(Point(x, z)); a, b = l.interpolate(max(0, s - 1)), l.interpolate(min(l.length, s + 1)); return math.atan2(-(b.y - a.y), b.x - a.x) if a != b else 0
    return math.atan2(dx, dz)
for e in N.values():
    t = T(e)
    if t.get('amenity') == 'bench':
        x, z = G(e['id'])
        if contains_xy(REG, x, z): bench.append([x, z, facing(x, z)])
bins = [G(e['id']) for e in N.values() if T(e).get('amenity') == 'waste_basket' and contains_xy(REG, *G(e['id']))]
info = [[*G(e['id']), 1 if T(e).get('information') == 'terminal' else 0] for e in N.values() if T(e).get('tourism') == 'information' and contains_xy(REG, *G(e['id']))]
# фонари вдоль дорожек парка и бульваров: через 22 м, по очереди справа и слева
LG = Grid(12); lamps = []; bad = unary_union([base1, water, asphY, asph, cyc, play]); prepare(bad)
def lampAt(x, z, r):
    if contains_xy(bad, x, z) or LG.near(x, z, 13): return
    LG.add(x, z); lamps.append([x, z, r])
for l, w, h in sorted(foot, key=lambda q: -q[1] * 100 - q[0].length):
    if l.length < 12 or not REG.contains(l.interpolate(.5, normalized=True)): continue
    n = max(1, round(l.length / 22))
    for i in range(n):
        s = l.length * (i + .5) / n; p, q = l.interpolate(max(0, s - .5)), l.interpolate(min(l.length, s + .5)); m = math.hypot(q.x - p.x, q.y - p.y) or 1; dx, dz = (q.x - p.x) / m, (q.y - p.y) / m
        for sd in ([1, -1] if h == 'pedestrian' else [1 if i % 2 else -1]):
            o = w / 2 + .45; x, z = l.interpolate(s).x - dz * sd * o, l.interpolate(s).y + dx * sd * o; lampAt(x, z, math.atan2(dz * sd, -dx * sd))
print('скамеек', len(bench), 'фонарей', len(lamps), 'урн', len(bins), 'указателей', len(info))
LIGHTC = {'m_ceed', 'm_octa', 'm_bmw4', 'm_e150', 'm_spri', 'm_f150'}      # светлые модели игра красит в любой из 8 цветов (вариант)
CARS = {'m_ceed': 5, 'm_octa': 5, 'm_bmw4': 4, 'm_cruze': 4, 'm_golf': 3, 'm_clio': 3, 'm_maz2': 3, 'm_maz3': 3, 'm_free': 3, 'm_tran': 2, 'm_e150': 1, 'm_spri': 1.5, 'm_f150': 1, 'm_chev': 1, 'm_amar': 1.5, 'm_excu': 1, 'm_sedan': 1.5, 'm_suv': 1.5, 'm_hatch': 1.5, 'm_wagon': 1.5, 'm_compact': 1.5, 'm_mini': 1, 'm_coupe': 1, 'm_off': 1, 'm_sport': .6, 'm_taxi': 1.2}
SEEN = []                                               # где уже стоит какая модель: рядом такой же не будет
def car_kind(x, z, rad=80):
    near = {}; col = set()
    for u, w, k, v in SEEN:
        d = abs(u - x) + abs(w - z)
        if d < rad * 1.4: near[k] = min(near.get(k, 1e9), math.hypot(u - x, w - z)); d < 14 and col.add(v)
    C = [(k, q) for k, q in CARS.items() if near.get(k, 1e9) > (rad * .55 if k in LIGHTC else rad)] or [max(((k, near.get(k, 1e9)) for k in CARS), key=lambda a: a[1])]
    q = R() * sum(c[1] for c in C)
    for k, w in C:
        q -= w
        if q <= 0: break
    v = 0 if k not in LIGHTC else next((c for c in (int(R() * 11) for _ in range(12)) if c not in col), 0); v = v if v < 8 else 0; SEEN.append((x, z, k, v if k in LIGHTC else -1)); return k, v
# парковки: разметка мест и машины
marks, cars = [], 0; MODEL = ['m_sedan', 'm_suv', 'm_hatch', 'm_compact', 'm_wagon', 'm_mini', 'm_coupe', 'm_off', 'm_sedan', 'm_suv']
clear = unary_union([l.buffer(2.6) for l in [LineString(pts(w)) for w in ways if T(w).get('highway') == 'service' and len(pts(w)) > 1]])
prepare(clear)
for a in lots:
    if not REG.contains(a.centroid) or a.area < 40: continue
    a6 = a.buffer(.6); prepare(a6); m = a.minimum_rotated_rectangle; c = list(m.exterior.coords); e0 = math.dist(c[0], c[1]); e1 = math.dist(c[1], c[2]); o, u, v, LL, WW = (c[0], (c[1][0] - c[0][0], c[1][1] - c[0][1]), (c[3][0] - c[0][0], c[3][1] - c[0][1]), e0, e1) if e0 > e1 else (c[1], (c[2][0] - c[1][0], c[2][1] - c[1][1]), (c[0][0] - c[1][0], c[0][1] - c[1][1]), e1, e0)
    u = (u[0] / LL, u[1] / LL); v = (v[0] / WW, v[1] / WW); W2 = a.area / LL
    at = lambda s, t: (o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t)
    if WW < 4.2: rows = [(WW / 2, 6.4, 0)]                  # вдоль бордюра
    elif WW < 11: rows = [(min(WW / 2, 2.6) if WW < 8 else 2.6, 2.6, 1)]
    else: rows = [(2.6, 2.6, 1), (WW - 2.6, 2.6, 1)] + ([(WW / 2 - 2.6, 2.6, 1), (WW / 2 + 2.6, 2.6, 1)] if WW > 24 else [])
    for t0, st, per in rows:
        n = int((LL - 1) // st)
        for i in range(n):
            s = .5 + (LL - 1 - n * st) / 2 + (i + .5) * st; x, z = at(s, t0); hl, hw = (2.5, 1.3) if per else (3.2, 1.05)
            ax = (v if per else u); q = Polygon([(x + ax[0] * hl * p + ax[1] * hw * r, z + ax[1] * hl * p - ax[0] * hw * r) for p, r in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            if not a6.contains(q) or clear.intersects(q) or base1.intersects(q): continue
            marks.append([x, z, math.atan2(ax[0], ax[1]), 1 if per else 0])
            if R() < .42: kk, vv = car_kind(x, z, 34); put(kk, x + R() * .3 - .15, z + R() * .3 - .15, math.atan2(ax[0], ax[1]) + (math.pi if R() < .5 else 0) + (R() - .5) * .04, 1, vv); cars += 1
print('мест', len(marks), 'машин', cars)
# машины у обочин: стоят вдоль бордюра по обе стороны улиц, носом по ходу движения; группами, с просветами. Не ближе 27 м от перекрёстков, не у выездов и переходов.
# Крайняя полоса таких улиц для потока закрыта (список pk): едут по внутренним
CROSS = unary_union([LineString(pts(w)).buffer(5.5) for w in ways if T(w).get('footway') == 'crossing' and len(pts(w)) > 1] + [Point(G(e['id'])).buffer(6) for e in N.values() if T(e).get('highway') == 'crossing']); YD = asphY.buffer(3.6); JP = [g(*J[p]) for p in J] + [(n[1], n[2]) for n in nodes if sum(1 for e in edges if n[0] in e[1:3]) > 2]; prepare(CROSS); prepare(YD); pk, curb_cars = set(), 0; NEARR = RING.buffer(-0.1); prepare(NEARR)
for (t, l) in lines:
    if t == 'street': continue
    eds = [(e, LineString([(nodes[e[1] - 1][1], nodes[e[1] - 1][2]), (nodes[e[2] - 1][1], nodes[e[2] - 1][2])])) for e in edges if e[3] == t]; off = CW[t] - 1.28
    for sd in (1, -1):
        a = 12.0
        while a < l.length - 12:
            blk = hsh(int(a // 46), sd, round(l.coords[0][0]) % 97, 7) if True else 0; dens = 0 if blk < .46 else .26 if blk < .8 else .5
            a += 6.5; m = l.interpolate(a); p, q = l.interpolate(a - .5), l.interpolate(a + .5); d = math.hypot(q.x - p.x, q.y - p.y) or 1; dx, dz = (q.x - p.x) / d * sd, (q.y - p.y) / d * sd; x, z = m.x - dz * off, m.y + dx * off; o = CW[t] + 1.6
            if R() > dens or any(math.hypot(m.x - u, m.y - v) < (36 if t == 'bul' else 28) for u, v in JP): continue
            if any(contains_xy(YD, m.x - dz * o + dx * k, m.y + dx * o + dz * k) for k in (-4, 0, 4)) or contains_xy(CROSS, x, z): continue
            if t == 'bul' and not contains_xy(NEARR, m.x - dz * (CW[t] + 5), m.y + dx * (CW[t] + 5)) and hsh(int(a // 46), 3) < .45: continue      # за кольцом — реже
            kk, vv = car_kind(x, z); put(kk, x + (R() - .5) * .16, z + (R() - .5) * .16, math.atan2(dx, dz) + (R() - .5) * .035, 1, vv); curb_cars += 1
            pk.add(min(eds, key=lambda e: e[1].distance(Point(m.x, m.y)))[0][0])
print('у обочин', curb_cars, 'улиц с парковкой', len(pk))

# ---------- уличная мелочь: велостоянки, самокаты, гидранты, ещё скамейки ----------
SL = [Point(p).buffer(.45) for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lamps.json')))]      # уличные фонари: их ставит игра (js/me/roads.js), точки выписаны из неё
Q = random.Random(31); TP = [(t[1] / 10, t[2] / 10) for t in trees]
OBS = [Point(p).buffer(.45) for p in TP] + [Point(l[0], l[1]).buffer(.35) for l in lamps] + [Point(b[0], b[1]).buffer(1.15) for b in bench] + [a.buffer(1.2) for a in shel] + [Point(i[0], i[1]).buffer(.9) for i in info + bins] + SL; OT = STRtree(OBS); NEW = []
OPEN = unary_union([pave.buffer(.05), walk.intersection(RING).difference(asph.buffer(.3)).difference(base)]).difference(unary_union([CROSS, YD, base.buffer(.5)])); prepare(OPEN)
def rect(x, z, r, w, d):                                  # прямоугольник w × d с поворотом модели r
    c, s = math.cos(r), math.sin(r); return Polygon([(x + c * u + s * v, z - s * u + c * v) for u, v in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))])
def free(q): return OPEN.contains(q) and not any(OBS[i].intersects(q) for i in OT.query(q)) and not any(n.intersects(q) for n in NEW)
def along(x, z):                                         # поворот «лицом к ближайшей улице»
    q, l = min(((l.distance(Point(x, z)), l) for _, l in lines), key=lambda a: a[0]); p = l.interpolate(l.project(Point(x, z))); return math.atan2(p.x - x, p.y - z)
def fit(x, z, w, d, r=None, R=9.0):                       # ближайшее к точке свободное место
    r = along(x, z) if r is None else r
    for k in range(int(R / .5) + 1):
        for a in range(max(1, k * 4)):
            t = a / max(1, k * 4) * 6.2832; u, v = x + math.cos(t) * k * .5, z + math.sin(t) * k * .5; q = rect(u, v, r, w + .7, d + .5)
            if free(q): NEW.append(q); return u, v, r
    print('  нет места:', x, z)
rack = []; bikes = 0
for x, z, n in ((-172, -201, 6), (-196, 178, 6), (246, -163, 6), (234, 30, 5), (300, -158, 7), (291, -20, 6), (291, 92, 5), (-96, 197, 5), (-152, 258, 6), (-128, 428, 5), (-48, 358, 5), (3, 268, 6), (152, 282, 5), (-214, -24, 5), (-212, 62, 5), (-300, -12, 5), (-318, 96, 4), (-50, -40, 5), (60, 200, 5), (390, -140, 5)):
    f = fit(x, z, n * .95 + .9, 2.1)
    if not f: continue
    x, z, r = f; rack.append([x, z, r, n]); c, s = math.cos(r), math.sin(r); last = -1
    for i in range(n):
        for k in (-1, 1):
            if Q.random() > .6: continue
            v = Q.choice([j for j in (0, 1, 1, 2, 3, 4, 5, 6, 7) if j != last]); last = v; u, w = (i - (n - 1) / 2) * .95 + k * .2, (Q.random() - .5) * .16 + k * .06; put('c_bike1', x + c * u + s * w, z - s * u + c * w, r + (0 if k > 0 else math.pi) + (Q.random() - .5) * .06, 1, v); bikes += 1
sct = 0
for x, z, n, v in ((-166, -204, 5, 0), (-190, 170, 6, 1), (238, -158, 5, 0), (236, 42, 4, 1), (290, -152, 5, 1), (-146, 263, 6, 0), (-122, 420, 4, 1), (-212, -12, 5, 0), (10, 268, 5, 1), (-88, 198, 4, 0), (-42, 356, 4, 0), (291, -8, 4, 0), (-298, 4, 4, 1), (-214, 74, 4, 0), (160, 282, 4, 1)):
    f = fit(x, z, n * .55, 1.5)
    if not f: continue
    x, z, r = f; c, s = math.cos(r), math.sin(r)
    for i in range(n):
        if Q.random() < .12: continue
        u = (i - (n - 1) / 2) * .55; put('c_scoot', x + c * u, z - s * u, r + .35 + (Q.random() - .5) * .16, 1, v if Q.random() < .9 else 2); sct += 1
# гидранты: у бордюра, лицом к дороге, через 110–140 м, по очереди с двух сторон
hyd = 0; LINES = unary_union([l for _, l in lines])
for (t, l) in lines:
    a, sd = 24 + Q.random() * 30, 1
    while a < l.length - 18:
        for da in (0, 4, -4, 8, -8, 12):
            m = l.interpolate(a + da); p, q = l.interpolate(a + da - .5), l.interpolate(a + da + .5); e = math.hypot(q.x - p.x, q.y - p.y) or 1; dx, dz = (q.x - p.x) / e * sd, (q.y - p.y) / e * sd; o = CW[t] + .72; x, z = m.x - dz * o, m.y + dx * o; pt = Point(x, z)
            if any(math.hypot(m.x - u, m.y - v) < CW[t] + 11 for u, v in JP) or contains_xy(CROSS, x, z) or contains_xy(YD, x, z) or asph.contains(pt) or any(OBS[i].distance(pt) < .5 for i in OT.query(pt.buffer(.5))) or any(n.distance(pt) < .6 for n in NEW): continue
            put('c_hydr', x, z, math.atan2(dz, -dx)); NEW.append(pt.buffer(.4)); hyd += 1; break
        a += 88 + Q.random() * 24; sd = -sd
# скамейки: у фонарей площадей, аллей «Бульвара» и дорожек парка, где рядом ещё нет ни одной
BG = Grid(16); [BG.add(b[0], b[1]) for b in bench]; n0 = len(bench)
for i, (x, z, r) in enumerate(lamps):
    gap = 33 if Park.contains(Point(x, z)) else 25
    if BG.near(x, z, gap): continue
    for sd in ((1, -1) if i % 2 else (-1, 1)):
        for back in (0, .35, .7, -.4):
            u, v = x + math.cos(r) * 1.75 * sd - math.sin(r) * back, z - math.sin(r) * 1.75 * sd - math.cos(r) * back; q = rect(u, v, r, 2.1, .85)
            if free(q): break
        else: continue
        bench.append([u, v, r]); BG.add(u, v); NEW.append(q.buffer(.3)); break
print('велостоянок', len(rack), 'велосипедов', bikes, 'самокатов', sct, 'гидрантов', hyd, 'скамеек стало', n0, '→', len(bench))
# ---------- тротуары вдоль улиц ----------
# У бордюра — полоса убранства: клумбы в каменных бортах, скамейки, урны, вазоны, фонари, световые щиты; за тротуаром — цветники у деревьев и ленты цветов по краю газона.
# Для прохода остаётся не меньше 1,6 м. Всё своим счётчиком случайности, чтобы остальной город не менялся
V = random.Random(52); YX = unary_union([p for p in (lambda q: q.geoms if hasattr(q, 'geoms') else [q])(asphY.intersection(walk.buffer(.15))) if p.area > 1.5]).buffer(3.4); WK = walk.difference(asph.buffer(.3)).difference(base.buffer(.5)).difference(CROSS).difference(YX); prepare(WK)
OBS += [n for n in NEW]; OT = STRtree(OBS); JR = [(u, v, max(CW[t] for t, l in lines if l.distance(Point(u, v)) < 1.5) + 13.5) for u, v in JP]
class Taken:                                              # занятые новыми предметами места — по клеткам
    def __init__(s): s.d = {}
    def cells(s, q): a, b, c, d = q.bounds; return [(i, j) for i in range(int(a // 6), int(c // 6) + 1) for j in range(int(b // 6), int(d // 6) + 1)]
    def append(s, q):
        for k in s.cells(q): s.d.setdefault(k, []).append(q)
    def hit(s, q): return any(n.intersects(q) for k in s.cells(q) for n in s.d.get(k, ()))
N2 = Taken()
def clr(q, A=WK): return A.contains(q) and not any(OBS[i].intersects(q) for i in OT.query(q)) and not N2.hit(q)      # место свободно: ни старых предметов, ни новых
def side_at(l, s, sd):                                    # точка оси, ход этой стороны (dx, dz); вправо от хода — (−dz, dx)
    m = l.interpolate(s); p, q = l.interpolate(max(0, s - .5)), l.interpolate(min(l.length, s + .5)); e = math.hypot(q.x - p.x, q.y - p.y) or 1; return m.x, m.y, (q.x - p.x) / e * sd, (q.y - p.y) / e * sd
near_j = lambda x, z: any(math.hypot(x - u, z - v) < r for u, v, r in JR)
sbed, pot, clit, tpit, rib, stop, kiosk, SF = [], [], [], [], [], [], [], {'bul': 1.35, 'st4': 1.0, 'street': .95}
# остановки: где они и есть на карте, у ближайшего проспекта; навес у дальнего края тротуара, перед ним проход
CARP = [(o[2], o[3]) for o in objs if o[1].startswith('m_')]
for px, pz, nm in ((501.3, 157.4, 'Davlat konservatoriyasi'), (529.7, 606.5, "Oʻzbekiston"), (512.9, -366.4, 'Alisher Navoiy'), (-315.8, -568, 'Milliy teatr'), (-471.3, 454.3, "Xalqlar Doʻstligi"), (-538.7, -119.6, 'Rassomchilik kolleji'), (55.5, -540.9, 'Markaziy telegraf'), (-56.6, -571.2, 'Markaziy telegraf'), (505.1, -188.2, 'Paxtakor'), (-337.4, 549.6, "Xalqlar Doʻstligi"), (436.2, -524, 'Alisher Navoiy muzeyi')):
    t, l = min(((t, l) for t, l in lines if t == 'bul'), key=lambda a: a[1].distance(Point(px, pz))); s0 = l.project(Point(px, pz)); mx, mz, dx, dz = side_at(l, s0, 1); sd = 1 if (px - mx) * -dz + (pz - mz) * dx > 0 else -1
    for k in range(0, 60):
        s = s0 + (k // 2 + 1) * (1 if k % 2 else -1) * 1.5
        if s < 16 or s > l.length - 16: continue
        mx, mz, dx, dz = side_at(l, s, sd); o = CW[t] + SW[t] - 1.02; x, z = mx - dz * o, mz + dx * o; r = math.atan2(dz, -dx); q = rect(x, z, r, 5.2, 1.75)
        if near_j(mx, mz) or not clr(q) or any(abs((a - x) * dx + (b - z) * dz) < 11 and abs((a - x) * -dz + (b - z) * dx) < 7 for a, b in CARP): continue
        stop.append([x, z, r, nm]); N2.append(q.buffer(.4)); f = CW[t] + 1; N2.append(rect(mx - dz * f, mz + dx * f, r, 9, 1.5)); break
    else: print('  нет места остановке', nm)
# киоски: на широких мощёных местах сразу за тротуаром; кофе, мороженое, цветы, вода и сладости
OP2 = OPEN.difference(walk.buffer(-.05)); prepare(OP2); KG = Grid(60); cand = []
for (t, l) in lines:
    for sd in (1, -1):
        for i in range(int(l.length / 6)):
            s = 10 + i * 6
            if s > l.length - 10: break
            mx, mz, dx, dz = side_at(l, s, sd); o = CW[t] + SW[t] + 2.3; cand.append((V.random(), mx - dz * o, mz + dx * o, math.atan2(dz, -dx), mx, mz))
for _, x, z, r, mx, mz in sorted(cand):
    if len(kiosk) >= 16: break
    if KG.near(x, z, 105) or near_j(mx, mz) or not clr(rect(x, z, r, 4.6, 4.2), OP2) or Park.distance(Point(x, z)) > 400: continue
    kiosk.append([x, z, r, len(kiosk) % 4]); KG.add(x, z); N2.append(rect(x, z, r, 3.6, 3.4))
# цветники и решётки у уличных деревьев, что стоят в плитке
for i in range(n1, n2):
    x, z = trees[i][1] / 10, trees[i][2] / 10
    if not contains_xy(OPEN, x, z): continue
    r = along(x, z); kd = 0 if hsh(round(x / 70), round(z / 70), 21) < .68 else 1; w = 1.62 if kd == 0 else 1.5; q = rect(x, z, r, w, w)
    if not OPEN.contains(q) or any(OBS[j].intersects(q) and not OBS[j].contains(Point(x, z)) for j in OT.query(q)) or N2.hit(q): continue
    tpit.append([x, z, r, w, kd, V.randrange(1000)]); N2.append(q.buffer(.1))
# полоса у бордюра
GR = grass.buffer(.04); prepare(GR)
PAT = [('B', 'S', 'U', 'L', 'P', 'S', 'B'), ('B', 'P', 'B', 'L', 'B', 'P', 'B'), ('H', 'S', 'L', 'S', 'U', 'H'), ('P', 'P', 'B', 'L', 'B', 'P', 'P'), ('B', 'C', 'B', 'L', 'S', 'U', 'B'), ('B', 'S', 'U', 'P', 'B')]; LEN = {'S': 2.05, 'U': .5, 'L': .5, 'P': 1.05, 'C': .4}; wide = {'B': 1, 'H': 1}
for (t, l) in lines:
    w = SF[t]; off0 = CW[t] + .36 + w / 2
    for sd in (1, -1):
        runs_, cur = [], None; s = 8.0
        while s < l.length - 8:                           # где вдоль бордюра подряд свободно
            mx, mz, dx, dz = side_at(l, s, sd); x, z = mx - dz * off0, mz + dx * off0; ok = not near_j(mx, mz) and clr(rect(x, z, math.atan2(dz, -dx), .62, w))
            if ok: cur = [s, s] if cur is None else [cur[0], s]
            elif cur: runs_.append(cur); cur = None
            s += .5
        if cur: runs_.append(cur)
        for a, b in runs_:
            T1 = b - a; blk = hsh(int(a // 95), sd, round(l.coords[0][0]) % 89, round(l.coords[0][1]) % 83); sch = int(blk * 997) % 8
            P0 = PAT[int(blk * 6) % 6] if T1 > 21 else ('B', 'S', 'U', 'P', 'B') if T1 > 15 else ('B', 'S', 'U') if T1 > 8 else ('B',) if T1 > 3.4 else ('P',) if T1 > 1.3 else ()
            if not P0: continue
            fix = sum(LEN.get(k, 0) for k in P0); nb = sum(k in wide for k in P0); gaps = [.55 if q == 'U' else 1.25 for q in P0[1:]]; L1 = max(2.4, min(7.6, (T1 - fix - sum(gaps)) / nb)) if nb else 0; tot = fix + L1 * nb + sum(gaps); extra = max(0, T1 - tot) / max(1, len(gaps)) if T1 > tot else 0
            if extra > 2.2: extra = 2.2
            u = a + max(0, (T1 - tot - extra * len(gaps)) / 2)
            for i, k in enumerate(P0):
                L2 = L1 if k in wide else LEN[k]
                if u + L2 > b + .4: break
                mx, mz, dx, dz = side_at(l, u + L2 / 2, sd); x, z = mx - dz * off0, mz + dx * off0; ra, rb = math.atan2(dz, -dx), math.atan2(-dz, dx); q = rect(x, z, ra, L2, w)
                if clr(q):
                    if k in wide: sbed.append([x, z, ra, L2, w, 1 if k == 'H' else 0, sch, V.randrange(1000)])
                    elif k == 'S': bench.append([x, z, rb, 1])
                    elif k == 'U': bins.append([x, z, rb, 1])
                    elif k == 'L':
                        if any(p.distance(Point(x, z)) < 7 for p in SL): u += L2 + 1.2; continue
                        lamps.append([x, z, ra])
                    elif k == 'P': pot.append([x, z, ra, sch % 3])
                    elif k == 'C': clit.append([x, z, math.atan2(-dx, -dz), V.randrange(8)])
                    N2.append(q.buffer(.05))
                u += L2 + (gaps[i] + extra if i < len(gaps) else 0)
        # ленты цветов по краю газона сразу за тротуаром
        s, cur = 6.0, []
        def flush_():
            if len(cur) > 3: rib.append([sch_[0], [[q[0], q[1]] for q in cur]])
            cur.clear()
        sch_ = [0]; run = 0
        while s < l.length - 6:
            mx, mz, dx, dz = side_at(l, s, sd); o = CW[t] + SW[t] + .5; x, z = mx - dz * o, mz + dx * o; q = rect(x, z, math.atan2(dz, -dx), 1.02, .74)
            if GR.contains(q) and not any(OBS[j].intersects(q) for j in OT.query(q)) and not N2.hit(q) and run < 17:
                if not cur: sch_[0] = int(hsh(int(s // 95), sd, round(l.coords[0][0]) % 89, round(l.coords[0][1]) % 83) * 997) % 8
                cur.append((x, z)); run += 1
            else: flush_(); run = run + 1 if 17 <= run < 19 else 0
            s += 1
        flush_()
print('тротуары: клумб', len(sbed), 'скамеек', len(bench), 'вазонов', len(pot), 'фонарей', len(lamps), 'урн', len(bins), 'щитов', len(clit), 'у деревьев', len(tpit), 'лент', len(rib), round(sum(len(q[1]) for q in rib)), 'м, остановок', len(stop), 'киосков', len(kiosk))
# ---------- запись ----------
def enc(r, k=100):                                      # кольцо: сантиметры, разности
    o = []; px = pz = 0
    for x, z in (r[:-1] if r[0] == r[-1] else r): a, b = round(x * k), round(z * k); o += [a - px, b - pz]; px, pz = a, b
    return o
def cw(r, on=True):                                     # обход по часовой на карте (z вниз): наружу смотрит (dz, −dx)
    s = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:])); return r if (s > 0) == on else r[::-1]
def polys(s): return [q for q in (s.geoms if hasattr(s, 'geoms') else [s]) if q.geom_type == 'Polygon' and q.area > .05]
def rings(p): return [enc(cw(list(p.exterior.coords)))] + [enc(cw(list(i.coords), False)) for i in p.interiors if Polygon(i).area > .05]
TILE = 150; tiles = [box(x, z, x + TILE, z + TILE) for x in range(-600, 600, TILE) for z in range(-600, 600, TILE)]
ground = {}
for k, s in LAY.items():
    s = s.simplify(.035); o = []
    for b in tiles:
        c = s.intersection(b)
        if not c.is_empty: o += [rings(p) for p in polys(c)]
    ground[k] = o
# дорожки, по которым ходят прохожие: осевые из открытой карты, разрезанные в местах пересечений (тротуары улиц добавляет сама игра)
fw = []
for l in unary_union([l for l, w, h in foot] + [LineString(P) for _, a, P, w in bridges if not a]).geoms:
    if l.length > 1.2 and l.intersects(land): fw.append(enc(list(l.simplify(.12).coords), 10))
print('дорожки', len(fw), round(sum(math.hypot(x, z) for r in fw for x, z in zip(r[2::2], r[3::2])) / 10), 'м')
cut = [Polygon([g(-600, -100), g(-215, -100), g(-190, 22), g(0, 22), g(0, -400), g(-600, -400)])]      # банки и метро — отдельно от Boulevard
blocks = [(zone(p), p) for q in polys(REG) for p in (polys(q.intersection(cut[0])) + polys(q.difference(cut[0])))]; ground['pave'] = []       # [номер плитки, кольца…]
for z, q in blocks:
    c = pave.intersection(q).simplify(.035); parts = [c.intersection(Park), c.difference(Park)] if q.intersects(Park) and z == 0 else [c]
    for i, c1 in enumerate(parts):
        for b in tiles:
            c2 = c1.intersection(b)
            if not c2.is_empty: ground['pave'] += [[z if i == 0 else 4, *rings(p)] for p in polys(c2)]
def curb(s, skip):
    b = unary_union([LineString(r) for p in polys(s.simplify(.05)) for r in [p.exterior, *p.interiors]]).difference(skip); o = []
    from shapely.ops import linemerge
    b = linemerge(b) if b.geom_type != 'LineString' else b
    for l in (b.geoms if hasattr(b, 'geoms') else [b]):
        if l.length > .6: o.append([1 if l.is_closed else 0, *enc(list(l.coords) if not l.is_closed else list(l.coords))])
    return o
edge = unary_union([base.buffer(.12), REG.boundary.buffer(.1), water.buffer(.12)])
curbs = {'g': curb(grass.union(flower), edge), 'a': curb(asphY, unary_union([edge, grass.union(flower).buffer(.06)]))}
KEEP = {'height': 'h', 'building:levels': 'l', 'name': 'n', 'min_height': 'm', 'building': 'b'}
def bt(t): return {v: (float(str(t[k]).split()[0]) if k in ('height', 'building:levels', 'min_height') else t[k]) for k, v in KEEP.items() if k in t}
B = {str(i): [rings(p.simplify(.04)), bt(t)] for i, (p, t) in bld.items()}; Pt = {str(i): [rings(p.simplify(.04)), {**bt(t), **({'solo': 1} if i in solo else {})}] for i, (p, t) in part.items()}
outer = []                                              # дома вокруг района — простым фоном
for w in ways:
    t = T(w)
    if 'building' not in t: continue
    p = poly(w)
    if p is None or p.area < 90 or RING.buffer(18).intersects(p) or walk.intersects(p): continue
    lv = float(str(t.get('building:levels') or 0).split(';')[0] or 0) or (4 if p.area > 900 else 2); outer.append([enc(cw(list(p.simplify(.5).exterior.coords)), 10), lv])
# ---------- только квадрат: дороги наружу от кольца улиц не выпускаются (последние 9 цепочек списка S; они нужны были для расчёта углов) ----------
TAIL = sum(len(q) - 2 for q in S[-9:]); STUB = {n for e in edges[-TAIL:] for n in e[1:3]}; CORN = [g(*J[k]) for k in ('SW', 'NW', 'NE', 'SE', 'KS')]; edges = edges[:-TAIL]; used = {n for e in edges for n in e[1:3]}
nodes = [[n[0], n[1], n[2], 0 if n[0] in {jid[k] for k in ('SW', 'NW', 'NE', 'SE')} else n[3]] for n in nodes if n[0] in used]; pk &= {e[0] for e in edges}
edges = [e + [0, 0, 0, 2 if e[0] in pk else 1] for e in edges]   # последнее число — улица района; 2 — у обочин стоят машины
# внешний край района: дороги кольца вместе с тротуарами — по нему игра узнаёт, где район, а где город вокруг
_el = [(e[3], LineString([nd[1:3] for i in e[1:3] for nd in nodes if nd[0] == i])) for e in edges]
_o = Polygon(unary_union(list(polygonize(unary_union([l for _, l in _el]))) + [l.buffer(CW[t] + SW[t]) for t, l in _el]).exterior).simplify(.05)
RINGO = [[round(x, 1), round(z, 1)] for x, z in _o.exterior.coords[:-1]]
KEEPR = RING.buffer(CW['bul'] + SW['bul'] + 4.5); prepare(KEEPR); prepare(RING)
def stay(x, z): return contains_xy(RING, x, z) or contains_xy(KEEPR, x, z) and all(math.hypot(x - u, z - v) > 44 for u, v in CORN)      # снаружи у углов тоже пусто: там был тротуар убранных дорог
n0 = (len(trees), len(objs), len(sbed)); trees = [t for t in trees if stay(t[1] / 10, t[2] / 10)]; objs = [o for o in objs if stay(o[2], o[3])]; rib = [q for q in rib if all(stay(x, z) for x, z in q[1])]
bench, rack, lamps, bins, sbed, pot, clit, tpit, stop, kiosk = ([q for q in A if stay(q[0], q[1])] for A in (bench, rack, lamps, bins, sbed, pot, clit, tpit, stop, kiosk))
print('квадрат: дорог убрано', TAIL, 'деревьев', n0[0] - len(trees), 'предметов', n0[1] - len(objs), 'клумб', n0[2] - len(sbed))
r1 = lambda q: [round(v, 2) for v in q]
tc = {'src': '© участники OpenStreetMap (ODbL)', 'sp': SP, 'trees': [v for t in trees for v in t], 'ring': RINGO, 'ground': ground, 'curbs': curbs, 'lake': rings(lake.simplify(.05)), 'lakeIn': [rings(p) for p in polys(lake.buffer(-5).simplify(.15))], 'pool': [rings(p) for p in polys(pool)], 'reg': [rings(p.simplify(.4)) for p in polys(REG)], 'park': rings(Park.simplify(.2)),
      'b': B, 'part': Pt, 'outer': outer, 'bridge': [[i, rings(a) if a else 0, [r1(q) for q in P], w] for i, a, P, w in bridges], 'stairs': [[[r1(q) for q in P], w] for P, w in stairs], 'shel': [rings(a) for a in shel],
      'bench': [r1(q) for q in bench], 'rack': [r1(q) for q in rack], 'lamp': [r1(q) for q in lamps], 'bins': [r1(q) for q in bins], 'info': [r1(q) for q in info], 'marks': [r1(q) for q in marks],
      'sbed': [r1(q) for q in sbed], 'pot': [r1(q) for q in pot], 'clit': [r1(q) for q in clit], 'tpit': [r1(q) for q in tpit], 'rib': [[k, enc([(a, b) for a, b in q], 100)] for k, q in rib], 'stop': [[*r1(q[:3]), q[3]] for q in stop], 'kiosk': [r1(q) for q in kiosk], 'fw': fw,
      'cyc': [[r1(q) for q in pts(w)] for w in ways if T(w).get('highway') == 'cycleway'], 'trk': [[r1(q) for q in l.coords] for l in trk], 'hedge': [rings(p) for p in polys(hedge)], 'play': [rings(a) for a in L['play']], 'court': [rings(a) for a in L['court']]}
def pack(b): c = zlib.compressobj(9, zlib.DEFLATED, -15); return 'z:' + base64.b64encode(c.compress(b) + c.flush()).decode()
NV = 513; H = bytearray()
for j in range(NV): H += (30).to_bytes(2, 'little', signed=True) + bytes(2 * (NV - 1))        # ровно 3 м
d = {'v': 1, 'app': 'shashki-mania-map', 'name': 'Ташкент-Сити', 'saved': '2026-12-23T00:00:00.000Z', 'cam': [0, 0, 900, 0, 1.0, 0, .78], 'lights': 1, 'oaks': 2, 'farm': 1, 'resort': 2, 'street': 1, 'park': 1, 'signs': 3, 'gas': 2,
     'nodes': nodes, 'edges': edges, 'objs': objs, 'h': pack(bytes(H)), 'p': pack(bytes(NV * NV * 4)), 'tc': tc}
# падел-корты у северо-западного угла молла (js/tc/padel.js): велостоянка с этого места убрана
court = lambda x, z: any(abs((x - a) * .9964 + (z - b) * .0849) < 11.5 and abs((z - b) * .9964 - (x - a) * .0849) < 6.5 for a, b in ((306.5, -156.6), (339, -153.9)))
d['objs'] = [o for o in d['objs'] if not court(o[2], o[3])]; tc['rack'] = [q for q in tc['rack'] if not court(q[0], q[1])]
T = tc['trees']; tc['trees'] = [v for i in range(0, len(T), 5) if abs(T[i + 1] - 4284) > 4 or abs(T[i + 2] + 1559) > 4 for v in T[i:i + 5]]   # липа закрывала буквы SUMMIT
s = json.dumps(d, ensure_ascii=False, separators=(',', ':')); open(OUT, 'w').write(s); print(OUT, len(s) // 1024, 'КБ, сжато', len(zlib.compress(s.encode(), 9)) // 1024, 'КБ; узлов', len(nodes), 'дорог', len(edges), 'предметов', len(objs), 'домов', len(B), len(Pt), 'вокруг', len(outer))
for k in tc: print(' ', k, len(json.dumps(tc[k], separators=(',', ':'))) // 1024, 'КБ', end=';')
