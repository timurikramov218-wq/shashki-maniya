# Портофино на месте двух островов: план из OpenStreetMap (ODbL), высоты — Terrain Tiles (AWS), цвета домов набережной — по фотографиям.
# python3 tools/pf/gen.py <папка с plan.json и dem.py> [картинка]  →  maps/portofino.json
import sys, json, math, base64, zlib, random
import numpy as np
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box, LinearRing
from shapely.ops import unary_union, split, linemerge
from shapely.prepared import prep
from shapely import contains_xy
from scipy.ndimage import distance_transform_edt, gaussian_filter
D = sys.argv[1]; sys.path.insert(0, D)
import os; os.chdir(D) if False else None
_c = os.getcwd(); os.chdir(D); from dem import H as DEM; os.chdir(_c)
pl = json.load(open(D + '/plan.json')); WAY = {str(w[0]): w for w in pl['ways']}; way = lambda i: [tuple(p) for p in WAY[str(i)][1]]
RES, NV, GX, GZ = 4, 809, -1968, -2200; CX, CZ = -1540, 450; rnd = random.Random(7)
T = lambda x, z: (CX + (x if x <= 500 else 500 + (x - 500) * .55), CZ + z)
Tl = lambda L: [T(*p) for p in L]
poly = lambda P: Polygon(P).buffer(0)
big = lambda g: max(g.geoms, key=lambda q: q.area) if g.geom_type != 'Polygon' else g
polys = lambda g: [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon']
# ---------- суша ----------
coast = max((w for w in pl['ways'] if w[2].get('natural') == 'coastline'), key=lambda w: len(w[1]))[1]; coast = [tuple(p) for p in coast]
# западный и северный края — свои: там в игре кончается остров
W0, N0 = -424, -556
bx = box(W0, N0, 760, 560); ln = LineString(coast); parts = [p for p in split(Polygon([(-2000, -2000), (2000, -2000), (2000, 2000), (-2000, 2000)]), LineString([(coast[0][0] + (coast[0][0] - coast[1][0]) * 1e3, coast[0][1] + (coast[0][1] - coast[1][1]) * 1e3)] + coast + [(coast[-1][0] + (coast[-1][0] - coast[-2][0]) * 1e3, coast[-1][1] + (coast[-1][1] - coast[-2][1]) * 1e3)])).geoms] if False else None
land = None
for sgn in (1, -1):
    c = ln.intersection(bx); c = max(c.geoms, key=lambda q: q.length) if c.geom_type != 'LineString' else c
C = [tuple(p) for p in c.coords]
# край рамки: изрезанный берег вместо прямой линии
def rough(a, b, amp, sd):
    r = random.Random(sd); n = max(2, int(math.dist(a, b) / 22)); nx, nz = -(b[1] - a[1]), b[0] - a[0]; l = math.hypot(nx, nz); o = []
    for i in range(1, n): t = i / n; e = (math.sin(t * 17 + sd) * .5 + math.sin(t * 41 + sd * 2) * .3 + (r.random() - .5) * .7) * amp; o.append((a[0] + (b[0] - a[0]) * t + nx / l * e, a[1] + (b[1] - a[1]) * t + nz / l * e))
    return o
e0, e1 = C[0], C[-1]
nw = (W0 + 26, N0 + 26); south, north = (C[0], C[-1]) if C[0][1] > C[-1][1] else (C[-1], C[0])
if C[0] is not north and C[0] != north: C = C[::-1]
land = poly(C + rough(C[-1], nw, 9, 3) + [nw] + rough(nw, C[0], 9, 5)); land = big(land)
print('суша', round(land.area), [round(v) for v in land.bounds])
# ---------- дома ----------
B = [[str(w[0]), poly(w[1]), w[2]] for w in pl['ways'] if 'building' in w[2] and len(w[1]) > 3]
B = [b for b in B if b[1].area > 9 and land.buffer(-3).contains(b[1].centroid)]
BU = unary_union([b[1] for b in B])
# ---------- дороги и дорожки ----------
ss = way(23798042)[::-1][::-1]; A, Z = way(23798042), way(500981203); ss = A + Z[1:]                                   # от пьяцца Либерта вокруг мыса на север
k = next(i for i, p in enumerate(ss) if i > 40 and p[1] < -488 and p[0] < 212); ss = ss[:k]
fon = way(546857602)[::-1] + way(38580700)[::-1][1:]                                                              # вверх к Фондако
lib = [(-178, -100), (-160, -84), (-147, -72)]; lib2 = way(319325786)
bar1, bar2 = way(59287634), way(405367624); bar2 = bar2[min(range(len(bar2)), key=lambda i: math.dist(bar2[i], bar1[-1])) + 1:]                                                                        # виале Баратта: серпантин к отелю
cal, mol, sg, rom = way(33852554), way(33852101)[::-1], way(1248154405) + way(33852078)[1:] + way(501683854)[1:], way(319325792)
chi = way(59287459)
# линии с известной высотой: точки (x, z, y)
def lin(L, ys, st=2.0):
    L = LineString(L); n = max(2, int(L.length / st)); o = []; m = len(ys) - 1
    for i in range(n + 1):
        t = i / n; s = t * L.length; p = L.interpolate(s)
        if isinstance(ys[0], tuple):
            for a, b in zip(ys, ys[1:]):
                if a[0] <= t <= b[0]: y = a[1] + (b[1] - a[1]) * (t - a[0]) / max(1e-6, b[0] - a[0]); break
        else: u = min(m - 1e-6, t * m); j = int(u); y = ys[j] + (ys[j + 1] - ys[j]) * (u - j)
        o.append((p.x, p.y, y))
    return o
def grade(L, y0, y1=None, g=.11, st=3.0, k=1.0):
    # высота дороги: по рельефу, но не круче g
    L = LineString(L); n = int(L.length / st); P = [L.interpolate(i * L.length / n) for i in range(n + 1)]; X = np.array([p.x for p in P]); Zz = np.array([p.y for p in P]); y = np.maximum(DEM(X, Zz) * k, 4); d = L.length / n
    y = np.convolve(np.pad(y, 12, 'edge'), np.ones(25) / 25, 'valid')
    for _ in range(400):
        y[0] = y0
        if y1 is not None: y[-1] = y1
        for i in range(1, n + 1): y[i] = np.clip(y[i], y[i - 1] - g * d, y[i - 1] + g * d)
        if y1 is not None: y[-1] = y1
        for i in range(n - 1, -1, -1): y[i] = np.clip(y[i], y[i + 1] - g * d, y[i + 1] + g * d)
        if abs(y[0] - y0) < .01: break
    y[0] = y0; w = np.convolve(np.pad(y, 3, 'edge'), np.ones(7) / 7, 'valid'); return list(zip(X, Zz, w))
sst = LineString(ss).length
S1 = lin(ss, [(0, 13), (95 / sst, 14.2), (160 / sst, 13.4), (235 / sst, 12.4), (330 / sst, 11.6), (420 / sst, 11), (520 / sst, 10), (640 / sst, 10.5), (800 / sst, 11.5), (1000 / sst, 12.5), (1200 / sst, 11), (1, 9)])
S2 = lin(fon, [13, 16, 19, 24, 30, 36]); S3 = lin(lib, [13, 11.8, 10.6]) + lin(lib2, [10.6, 11.6, 12.4])
sj = min(S1, key=lambda p: math.dist(p[:2], (103, -262))); bar = [sj[:2]] + bar1[:] ; bar = bar1 + bar2
S4 = grade([(100, -258)] + bar, sj[2], None, .115)
quay = lin(cal, [2.1, 1.75, 1.7, 1.7, 1.7, 1.8]) + lin([(1, -10), (8, 12), (4, 30), (12, 42)], [1.6, 1.25, 1.35, 1.7]) + lin([(12, 42), (62, 95), (80, 148), (103, 156), (150, 127), (232, 141), (243, 138), (255, 109)], [1.7, 1.6, 1.7, 1.8, 1.8, 2, 2.2, 3]) + lin([(44, 66), (76, 62)], [1.6, 1.6]) + lin([(158, 128), (170, 96)], [1.7, 1.7])
alley = lin([(-15, -24), (-30, -17), (-42, 0), (-26, 14), (-12, 40)], [2.3, 2.5, 2.7, 2.5, 2.2]) + lin(rom[::-1] if rom[0][0] < -100 else rom, [3.2, 5.2, 7.8, 10.6]) + lin(sg, [(0, 2.2), (.12, 3.2), (.22, 5), (.5, 14), (.62, 19), (.86, 28), (1, 33)]) + lin(chi, [2.3, 5, 9.3]) + lin([(-26, -54), (-20, -66), (-30, -76)], [9.5, 11, 11.5])
castle = grade(max((w for w in pl['ways'] if w[2].get('highway') in ('footway', 'path', 'steps') and False), key=lambda w: 0, default=[0, [(110, 188), (150, 181), (200, 184), (262, 183), (318, 178), (345, 186), (352, 168), (346, 150)]])[1], 33.5, 48, .16)
CTRL = np.array(S1 + S2 + S3 + quay + alley); ROAD = np.array(S1 + S2 + S3 + S4 + castle)
def S(x, z):
    d2 = (CTRL[:, 0] - x) ** 2 + (CTRL[:, 1] - z) ** 2; i = np.argpartition(d2, 14)[:14]; w = 1 / (d2[i] + .3) ** 2; return float((w * CTRL[i, 2]).sum() / w.sum())
# ---------- мощёное ----------
ssC, foC, baC = LineString(ss), LineString(fon), LineString([(100, -258)] + bar); WR = 3.3
ped = [LineString(cal).buffer(9.5), Polygon([(16, -24), (-14, -27), (-32, -20), (-46, -2), (-34, 18), (-14, 46), (8, 46), (30, 20)]), LineString([(-6, 34), (8, 40), (62, 95), (80, 148), (103, 156), (150, 127), (232, 141), (243, 138), (252, 116)]).buffer(6.5), Polygon([(-34, 14), (-4, 20), (0, 50), (-12, 56), (-22, 56)]), box(36, 58, 80, 72), box(150, 88, 178, 128), LineString(rom).buffer(5), LineString(lib).buffer(9.5), LineString(lib2).buffer(6), LineString(chi).buffer(2.4), LineString(sg).buffer(2.2), poly(way(319325818)).buffer(1.5), poly(way(205323440)).buffer(2.5), poly(way(319325788)).buffer(1)]
vb = box(-215, -112, 178, 100); near = LineString([(-190, -112), (-60, -40), (-10, 10), (60, 95)]).buffer(62).union(LineString(cal).buffer(26))
for w in pl['ways']:
    h = w[2].get('highway')
    if h in ('footway', 'steps', 'path', 'pedestrian') and len(w[1]) > 1 and w[2].get('area') != 'yes':
        q = LineString(w[1]).intersection(near.intersection(vb))
        if not q.is_empty: ped.append(q.buffer(1.5))
vil = [b for b in B if near.contains(b[1].centroid) and vb.contains(b[1].centroid)]; VU = unary_union([b[1] for b in vil])
pv = unary_union(ped + [VU.buffer(.6)]); pv = pv.buffer(2.6, join_style=2).buffer(-2.6, join_style=2)
upper = Polygon([(-215, -108), (-150, -100), (-60, -96), (-30, -84), (0, -57), (40, -34), (75, -24), (115, -32), (150, -62), (162, -90), (200, -90), (200, -400), (-215, -400)])
pv = pv.difference(ssC.buffer(WR + .2)).difference(foC.buffer(WR + .2)).difference(upper.difference(poly(way(319325818)).buffer(3))).intersection(land.buffer(.01))
pv = [q for q in polys(pv) if q.area > 60]
PV = unary_union(pv); core = PV.union(VU).buffer(1.5).buffer(-1.5)
print('мощение', len(pv), round(PV.area))
# ---------- рельеф ----------
i0, i1, j0, j1 = 0, (-884 - GX) // RES, (-112 - GZ) // RES, NV - 6
X = GX + np.arange(i0, i1 + 1) * RES; Zz = GZ + np.arange(j0, j1 + 1) * RES
ux = np.where(X - CX <= 500, X - CX, 500 + (X - CX - 500) / .55); PX, PZ = np.meshgrid(ux.astype(float), (Zz - CZ).astype(float)); sh = PX.shape; fx, fz = PX.ravel(), PZ.ravel()
inl = contains_xy(land, fx, fz)
def dist_to(line, x, z, st=3):
    L = [line] if line.geom_type in ('LineString', 'LinearRing') else list(line.geoms); P = np.array([(q.x, q.y) for l in L for q in (l.interpolate(s) for s in np.arange(0, l.length, st))]); from scipy.spatial import cKDTree; return cKDTree(P).query(np.c_[x, z])[0]
dc = dist_to(land.exterior, fx, fz); cut = LineString([(W0 + 10, 700), (W0 + 10, N0 + 10), (760, N0 + 10)]); 
dem = DEM(fx, fz); w = np.clip((fx - W0 - 12), 0, 999); n = np.clip((fz - N0 - 10), 0, 999); nz = np.where(fx > 60, 999, n)
h = np.minimum(dem, 2 + np.minimum(w, nz) * 1.05)
h = np.minimum(h, 1.0 + dc * 1.35)                                                                              # к морю — обрыв
h = np.maximum(h, np.minimum(3 + dc * .25, 6))
from scipy.spatial import cKDTree
def env(P, wid, up, dn):
    lo = np.full(len(fx), -1e9); hi = np.full(len(fx), 1e9)
    for i in range(0, len(P), 1):
        x, z, y = P[i]; m = (abs(fx - x) < 170) & (abs(fz - z) < 170); d = np.hypot(fx[m] - x, fz[m] - z); e = np.maximum(0, d - wid); hi[m] = np.minimum(hi[m], y + up * e); lo[m] = np.maximum(lo[m], y - dn * e)
    return lo, hi
lo, hi = env(np.array(list(map(tuple, CTRL)) + S4 + castle), 6, .62, .8)
bad = lo > hi; mid = (lo + hi) / 2; h = np.where(bad, mid, np.clip(h, lo, hi))
h = np.minimum(h, 1.0 + dc * 1.7)
hh = h.reshape(sh); hs = gaussian_filter(hh, .8); h = hs.ravel()
# под мостовой и домами у неё — чуть ниже плитки
cb = PV.buffer(4.2).union(VU.buffer(.5)).difference(ssC.buffer(7)).difference(foC.buffer(7)); inc = contains_xy(cb, fx, fz) & inl
for i in np.nonzero(inc)[0]: h[i] = S(fx[i], fz[i]) + 1.3
quayz = inc & (dc < 5.5); h[quayz] = np.minimum(h[quayz], .7)
# море: у набережных сразу глубоко, у скал — склон
hv = contains_xy(PV.buffer(9), fx, fz)
sea = np.where(hv, -3 - dc * .35, -1.2 - dc * .42); sea = np.maximum(sea, -10); h = np.where(inl, np.maximum(h, np.where(quayz, -9, .7)), sea)
nzr = np.array([[math.sin(a * 1.7 + b * .9) + math.sin(a * .6 - b * 1.3) for a in range(sh[1])] for b in range(sh[0])]).ravel(); h = np.where(inl & ~contains_xy(cb.buffer(8), fx, fz) & (dist_to(LineString([p[:2] for p in S1]), fx, fz) > 9), h + nzr * .28, h)
Hm = np.round(h * 10).astype(np.int16).reshape(sh)
# краска земли: скала, скала с травой, сухая земля, песок
gy, gx = np.gradient(h.reshape(sh), RES); sl = np.hypot(gx, gy).ravel(); clip = lambda v: np.clip(v, 0, 1); rock = clip((sl - .75) / .5) * inl; rock = np.maximum(rock, clip(1 - (dc - 3) / 9) * inl * (~inc)); gr = clip((sl - .45) / .35) * inl * (1 - rock) * .7; dry = clip(.35 + .3 * nzr / 2) * inl * (1 - rock) * .5; P4 = np.stack([rock * 255, gr * 255, dry * 255, np.where(inl, 0, 60)], -1).astype(np.uint8)
# пляжики
for w in pl['ways']:
    if w[2].get('natural') == 'beach' and len(w[1]) > 3:
        b = poly(w[1]).buffer(2); m = contains_xy(b, fx, fz); P4[m] = [0, 0, 0, 255]
def Hat(x, z):
    a = T(x, z); u = (a[0] - GX) / RES - i0; v = (a[1] - GZ) / RES - j0; i, j = int(u), int(v); f, g = u - i, v - j; i = min(max(i, 0), sh[1] - 2); j = min(max(j, 0), sh[0] - 2); M = Hm; return float((M[j, i] * (1 - f) + M[j, i + 1] * f) * (1 - g) + (M[j + 1, i] * (1 - f) + M[j + 1, i + 1] * f) * g) / 10
# ---------- высоты мощёного: сетка 2 м ----------
SX0, SZ0, SN, SM = -232, -122, 252, 182
def sgrid():
    from scipy.spatial import cKDTree
    gx, gz = np.meshgrid(SX0 + np.arange(SN) * 2.0, SZ0 + np.arange(SM) * 2.0); q = np.c_[gx.ravel(), gz.ravel()]; d, i = cKDTree(CTRL[:, :2]).query(q, 14); w = 1 / (d ** 2 + .3) ** 2; v = (w * CTRL[i, 2]).sum(1) / w.sum(1); v = gaussian_filter(v.reshape(SM, SN), .8); return v
SG = sgrid()
def Sg(x, z): u = (x - SX0) / 2; v = (z - SZ0) / 2; i = min(max(int(u), 0), SN - 2); j = min(max(int(v), 0), SM - 2); f, g = u - i, v - j; return float((SG[j, i] * (1 - f) + SG[j, i + 1] * f) * (1 - g) + (SG[j + 1, i] * (1 - f) + SG[j + 1, i + 1] * f) * g)
# ---------- фасады набережных: порядок и цвет домов — как на фотографиях ----------
# [цвет, этажей, вид]; вид: t — терраса наверху, l — лоджия с арками, p — роспись, b — кирпичный низ, m — медальон
ROW = [['200437780', [['#e0a663', 5, '']]], ['200437953', [['#ead9ab', 6, '']]], ['200438139', [['#e6a06f', 5, 't']]], ['200438018', [['#e2ae62', 5, 't']]], ['200438276', [['#dcc366', 4, ''], ['#e0ac33', 4, '']]], ['200437548', [['#dc6c4b', 5, '']]],
       ['200438166', [['#e2b878', 5, '']]], ['200437564', [['#dfae52', 5, 't'], ['#ecc893', 5, ''], ['#e08e70', 5, '']]], ['200437542', [['#e4bb5f', 4, ''], ['#dfc08f', 4, ''], ['#efd8bf', 5, ''], ['#f0e4c3', 5, '']]], ['200437515', [['#d26f55', 5, ''], ['#dfa73c', 5, 't']]], ['200438149', [['#c9484c', 6, '']]],
       ['200437562', [['#c9484c', 4, ''], ['#e5aca0', 4, ''], ['#dedad0', 4, 'b'], ['#e7bf5c', 4, 'o']]], ['200437616', [['#edbdb8', 5, 'm']]], ['200438183', [['#e6c46c', 4, '']]], ['200437609', [['#e8c457', 4, 'r'], ['#d2543f', 4, 't']]], ['200437637', [['#dba46a', 4, '']]], ['200438221', [['#ddb870', 6, 'l'], ['#efd47d', 6, 'l']]], ['200438214', [['#e4c184', 5, '']]], ['200438164', [['#dccfb4', 5, 't']]], ['200437875', [['#eed998', 5, '']]], ['200438219', [['#efcb79', 5, 'p'], ['#e6aa5f', 5, 'p'], ['#e6aa5f', 5, 'p']]], ['35961732', [['#eedfb0', 2, '']]],
       ['200438113', [['#dfc592', 4, '']]], ['200437642', [['#ecdfb2', 4, '']]], ['200437684', [['#eadcae', 4, '']]], ['200437902', [['#c94a52', 4, '']]], ['200437917', [['#ecd98e', 4, '']]], ['200437832', [['#cbcdb8', 4, '']]], ['200437957', [['#cf4f45', 4, '']]], ['200437557', [['#cf4f45', 3, 'h']]], ['200437512', [['#8d8676', 1, 'v']]],
       ['200437576', [['#cf5c66', 4, 't'], ['#ece4da', 4, ''], ['#efdcb4', 4, 't']]], ['200437754', [['#e9dcc4', 4, '']]], ['200438008', [['#dd7a62', 4, 'c']]], ['200437528', [['#de6f4a', 5, 'ct']]], ['200438274', [['#e4d8b2', 5, '']]], ['200438150', [['#e6d3a0', 5, '']]], ['200438243', [['#d99a8e', 5, '']]], ['200437558', [['#efdb86', 4, '']]], ['200437556', [['#e9cf92', 4, '']]], ['200437550', [['#e3a066', 4, '']]], ['200437546', [['#e6b55c', 5, ''], ['#d98270', 4, ''], ['#ead7a6', 5, '']]], ['200437567', [['#e9cd8a', 4, ''], ['#d9705a', 4, '']]], ['200437978', [['#efe3bd', 2, 'o']]], ['200438124', [['#e4b264', 3, ''], ['#d57564', 3, '']]]]
ROW = dict(ROW); PAL = ['#e6bd6a', '#efd68c', '#e2a35f', '#d98067', '#cf6350', '#ecdcb0', '#e6b9a4', '#dcc48e', '#e4cf9b', '#d9905f', '#efe2c0', '#c95b50', '#e5c078', '#dfb0a0']
front = LineString(cal).union(LineString([(-1, -16), (-26, 14), (-4, 36), (8, 39), (62, 95)])).union(LineString(rom)); out = []
def cutrow(g, n, L):
    # длинный дом — на n узких, поперёк набережной
    if n == 1: return [g]
    m = g.minimum_rotated_rectangle; c = list(m.exterior.coords)[:4]; e = [(math.dist(c[i], c[(i + 1) % 4]), i) for i in range(4)]; ctr = g.centroid; s = L.project(ctr); a, b = L.interpolate(s - 4), L.interpolate(s + 4); dx, dz = b.x - a.x, b.y - a.y; l = math.hypot(dx, dz); dx /= l; dz /= l
    i = max(range(4), key=lambda i: abs((c[(i + 1) % 4][0] - c[i][0]) * dx + (c[(i + 1) % 4][1] - c[i][1]) * dz) / math.dist(c[i], c[(i + 1) % 4])); q = ((c[(i + 1) % 4][0] - c[i][0]), (c[(i + 1) % 4][1] - c[i][1])); l = math.hypot(*q); ex, ez = q[0] / l, q[1] / l
    if ex * dx + ez * dz < 0: ex, ez = -ex, -ez
    pr = [p[0] * ex + p[1] * ez for p in g.exterior.coords]; u0, u1 = min(pr), max(pr); o = []
    for k in range(n):
        a, b = u0 + (u1 - u0) * k / n, u0 + (u1 - u0) * (k + 1) / n; r = Polygon([(ex * a - ez * -900, ez * a + ex * -900), (ex * b - ez * -900, ez * b + ex * -900), (ex * b - ez * 900, ez * b + ex * 900), (ex * a - ez * 900, ez * a + ex * 900)]); o.append(big(g.intersection(r)))
    return o
for i, g, t in B:
    r = ROW.get(i); L = LineString(cal) if g.distance(LineString(cal)) < 14 else LineString(rom) if g.distance(LineString(rom)) < g.distance(LineString([(8, 39), (62, 95)])) else LineString([(8, 39), (62, 95)])
    if i in ('200437576',): L = LineString([(-44, -4), (-24, -24)])
    if r: gs = cutrow(g, len(r), L)
    else:
        n = 1; lng = max(math.dist(*q) for q in zip(list(g.minimum_rotated_rectangle.exterior.coords), list(g.minimum_rotated_rectangle.exterior.coords)[1:]))
        if near.contains(g.centroid) or g.distance(foC) < 45: n = max(1, round(lng / 13)) if lng > 19 and g.area > 150 and t.get('building') != 'church' and i not in ('200437978',) else 1
        gs = cutrow(g, n, L if near.contains(g.centroid) else foC) if n > 1 else [g]; lv = int(float(t.get('building:levels', 0)) or 0); lv = lv + (1 if lv > 2 else 0) or (2 if g.area < 45 else 3 if near.contains(g.centroid) or g.distance(foC) < 45 else 2); r = [[PAL[(int(i) * 7 + k * 5) % len(PAL)], lv, ''] for k in range(n)]
    for k, (q, o) in enumerate(zip(gs, r)): out.append(dict(id=i + ('' if len(gs) == 1 else '-%d' % k), g=q.simplify(.12), c=o[0], n=o[1], k=o[2], t=t, r=g.distance(front)))
# особые здания: у них своя модель
SPEC = {'1472631837': 'mart', '204694290': 'sgio', '200438108': 'cast', '200437568': 'splen', '200437869': 'low'}
G = [o['g'] for o in out]; tree = __import__('shapely').STRtree(G); bl = []
wls = []; ssd = np.array(S1 + S2)
for n, o in enumerate(out):
    g = big(o['g']); R = [tuple(p) for p in g.exterior.coords][:-1]
    if g.exterior.is_ccw: R = R[::-1]
    g = Polygon(R); e = []; incore = PV.distance(g) < 2.5
    for a, b in zip(R, R[1:] + R[:1]):
        l = math.dist(a, b); nx, nz = (b[1] - a[1]) / max(l, 1e-6), -(b[0] - a[0]) / max(l, 1e-6); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if g.contains(Point(m[0] + nx * .3, m[1] + nz * .3)): nx, nz = -nx, -nz
        hit = 0; pt = [Point(a[0] + (b[0] - a[0]) * f + nx * .7, a[1] + (b[1] - a[1]) * f + nz * .7) for f in (.2, .5, .8)]
        for j in tree.query(LineString([(p.x, p.y) for p in pt]).buffer(.1)):
            if j != n: hit = max(hit, sum(G[j].buffer(.45).contains(p) for p in pt))
        op = PV.distance(Point(m[0] + nx * 1.2, m[1] + nz * 1.2)) < .4; clear = not BU.intersects(LineString([(m[0] + nx * .9, m[1] + nz * .9), (m[0] + nx * 3.4, m[1] + nz * 3.4)])); e.append(2 if hit > 1 else (0 if op and clear else 1))
    hs = [Sg(*p) if PV.distance(Point(p)) < 1.5 else Hat(*p) for p in R]; hp = [Sg(*p) for p in R if PV.distance(Point(p)) < 2.5]
    y = min(hp) if hp and incore else sorted(hs)[len(hs) // 3]; y = max(y, 1.3)
    bl.append([o['id'], [[round(v, 2) for v in T(*p)] for p in R], round(y, 2), round(min(hs) - 1.5, 1), o['n'], int(o['c'][1:], 16), o['k'], e, SPEC.get(o['id'], ''), round(o['r'], 1)])
print('домов', len(bl))
# ---------- дороги игры ----------
nodes, edges = [], []; nid = [0]
def node(p, tl=0, z=0): nid[0] += 1; a = T(*p); nodes.append([nid[0], round(a[0], 1), round(a[1], 1), tl]); return nid[0]
def chain(L, t, a=None, b=None, tol=1.1, lamps=1):
    q = list(LineString(L).simplify(tol).coords); ids = []; q2 = [q[0]]
    for p in q[1:-1]:
        if math.dist(p, q2[-1]) > 9 and math.dist(p, q[-1]) > 7: q2.append(p)
    q2.append(q[-1]); ids = [a or node(q2[0])] + [node(p) for p in q2[1:-1]] + [b or node(q2[-1])]
    for u, v in zip(ids, ids[1:]): edges.append([u, v, t, lamps])
    return ids
J = node((-178, -100)); jb = min(range(len(ss)), key=lambda i: math.dist(ss[i], (100, -258)))
s1 = chain(ss[:jb + 1], 'pfr', a=J); s2 = chain(ss[jb:], 'pfr', a=s1[-1]); chain(fon, 'pfr', a=J); chain([ss[jb]] + bar, 'pfl', a=s1[-1])
north = [s2[-1]]
# ---------- подпорные стены ----------
def side(L, d, st=3):
    q = LineString(L).parallel_offset(abs(d), 'left' if d > 0 else 'right', join_style=1); q = q if q.geom_type == 'LineString' else max(q.geoms, key=lambda v: v.length); return q
walls = []; yr = cKDTree(ssd[:, :2])
def wallrun(L, d, top, par, skip=None):
    q = side(L, d); n = int(q.length / 2.5); cur = []
    P = [q.interpolate(i * q.length / n) for i in range(n + 1)]
    for p in P:
        y = ssd[yr.query([p.x, p.y])[1]][2]; o = (p.x - 0, p.y); v = q.project(p); a = q.interpolate(v + .5); b = q.interpolate(v - .5); dx, dz = a.x - b.x, a.y - b.y; l = math.hypot(dx, dz) or 1; best = min(((Hat(p.x - dz / l * 5, p.y + dx / l * 5)), (-dz / l, dx / l)), ((Hat(p.x + dz / l * 5, p.y - dx / l * 5)), (dz / l, -dx / l)), key=lambda e: math.dist((p.x + e[1][0], p.y + e[1][1]), (0, 0)) if False else -ssC.distance(Point(p.x + e[1][0], p.y + e[1][1]))); low = best[0]
        ok = not (skip and skip(p)) and y - low > .6 and not VU.buffer(.2).contains(p)
        if ok: cur.append([*[round(e, 2) for e in T(p.x, p.y)], round(y + top, 2), round(min(low, Hat(p.x, p.y)) - 1.6, 2)])
        if (not ok or p is P[-1]) and len(cur) > 1: walls.append([par, cur]); cur = []
        elif not ok: cur = []
wallrun(ss, -(WR + .45), .0, 1, lambda p: math.dist((p.x, p.y), (-178, -100)) < 12); wallrun(ss, (WR + .45), .0, 1, lambda p: math.dist((p.x, p.y), (-178, -100)) < 12)
# набережная: стенка у воды
lr = land.exterior; quays = []; cur = []; pvb = PV.buffer(.5); n = int(lr.length / 1.0)
pts = [q for q in lr.coords]
seg = lr.intersection(pvb); seg = linemerge(seg) if seg.geom_type != 'LineString' else seg
for l in ([seg] if seg.geom_type == 'LineString' else [q for q in seg.geoms if q.geom_type == 'LineString']):
    if l.length < 4: continue
    c = list(l.coords); m = l.interpolate(.5, normalized=True); m2 = l.interpolate(.5 * l.length + .3); dx, dz = m2.x - m.x, m2.y - m.y; s = land.contains(Point(m.x - dz * 3, m.y + dx * 3)); c = c if s else c[::-1]; quays.append([[*[round(v, 2) for v in T(*p)], round(Sg(*p), 2)] for p in c])
print('стенки', len(walls), 'причалы', len(quays), [len(q) for q in quays])
# ---------- лес ----------
occ = unary_union([BU.buffer(3.2), PV.buffer(1.8), ssC.buffer(6.2), foC.buffer(6), baC.buffer(5.4), LineString([p[:2] for p in castle]).buffer(3.4), LineString(lib2).buffer(5)] + [poly(w[1]).buffer(1) for w in pl['ways'] if w[2].get('leisure') in ('swimming_pool', 'pitch') and len(w[1]) > 3]); po = prep(occ); pin = prep(land.buffer(-5)); objs = []; cell = {}
def free(x, z, r):
    a, b = int(x // 6), int(z // 6)
    return all(math.hypot(x - p[0], z - p[1]) >= (r + p[2]) * .5 for u in range(a - 2, a + 3) for v in range(b - 2, b + 3) for p in cell.get((u, v), ()))
def put(kind, x, z, s, r): a = T(x, z); objs.append([kind, round(a[0], 1), round(a[1], 1), round(rnd.random() * 6.283, 3), round(s, 2), rnd.randrange(5)]); cell.setdefault((int(x // 6), int(z // 6)), []).append((x, z, r))
for _ in range(110000):
    x = rnd.uniform(-420, 720); z = rnd.uniform(-550, 520); q = math.sin(x * .021 + 1) + math.sin(z * .027 + x * .008); 
    if x > 500 and rnd.random() > .55: continue
    if not pin.contains(Point(x, z)) or po.contains(Point(x, z)): continue
    y = Hat(x, z)
    if y < 2: continue
    u = rnd.random(); k, r = ('olive', 7) if q > .55 and u < .6 else ('oak', 8.6) if u < .5 else ('pine', 8.2) if u < .68 else ('acacia', 13) if u < .7 else ('cypress', 4) if u < .77 else ('bush', 4.4)
    if not free(x, z, r): continue
    put(k, x, z, {'olive': rnd.uniform(.46, .7), 'oak': rnd.uniform(.68, 1.08), 'pine': rnd.uniform(.7, 1.05), 'acacia': rnd.uniform(.85, 1.15), 'cypress': rnd.uniform(9, 15), 'bush': rnd.uniform(1.8, 3.4)}[k], r)
    if len(objs) > 7600: break
print('деревья', len(objs))
b64 = lambda a: base64.b64encode(zlib.compress(a.tobytes(), 9)[2:-4]).decode()
dh = Hm.copy(); dh[:, 1:] -= Hm[:, :-1]; SGi = np.round(SG * 100).astype(np.int16); dg = SGi.copy(); dg[:, 1:] -= SGi[:, :-1]
rings = lambda g: [[round(v, 2) for p in list(r.coords)[:-1] for v in T(*p)] for r in [g.exterior, *g.interiors]]
def kind(g):
    c = g.centroid; return 0
pzz = Polygon([(18, -8), (2, -16), (-28, -14), (-40, -2), (-28, 18), (-14, 46), (6, 40), (14, 30), (40, 20), (30, -4)]); qz = LineString(cal).buffer(13).union(LineString([(-4, 36), (8, 40), (62, 95), (80, 148), (103, 156), (150, 127), (232, 141), (243, 138), (252, 116)]).buffer(11)).union(box(36, 58, 80, 72)).union(box(150, 88, 178, 128)); lbz = LineString(lib).buffer(14); core = []
for q in pv:
    for z, g in ((7, q.intersection(pzz)), (8, q.intersection(qz).difference(pzz)), (3, q.intersection(lbz).difference(qz).difference(pzz)), (9, q.difference(qz).difference(pzz).difference(lbz))): core += [[z, *rings(u)] for u in polys(g) if u.area > .5]
msk = np.packbits(inc.astype(np.uint8))
# ---------- лодки, яхты, мелочь: обычные предметы конструктора ----------
def obj(k, x, z, r, s=1, v=0): a = T(x, z); objs.append([k, round(a[0], 1), round(a[1], 1), round(r % 6.2832, 3), s, v])
wat = land.buffer(2.2); far = []
def boat(k, x, z, r, s, rad, v=0):
    if wat.contains(Point(x, z)) or land.distance(Point(x, z)) < rad * .45 or any(math.hypot(x - q[0], z - q[1]) < (rad + q[2]) * .52 for q in far): return False
    far.append((x, z, rad)); obj(k, x, z, r, s, v); return True
for x, z, r, v in ((86, 116, 2.75, 'b_myacht'), (106, 128, 2.75, 'b_yacht2')): boat(v, x, z, r, 1, 20, 0)
def pick(big=False):   # чаще всего белые катера и гоццо, реже надувные и деревянные
    q = rnd.random(); return ('b_gozzo', rnd.choice([0, 0, 0, 1, 2, 2, 3]), rnd.uniform(.8, 1.02)) if q < (.32 if big else .58) else ('b_row', 0, rnd.uniform(.95, 1.15)) if q < .64 else ('b_open', int(rnd.random() < (.6 if big else .25)), rnd.uniform(.86, 1.05)) if q < .84 else ('b_rib', 0, rnd.uniform(.72, 1)) if q < .94 else ('b_fish', 0, rnd.uniform(.75, .95))
for n, (x, z, r) in enumerate(((60, 28, 1.2), (150, 60, .6), (205, 40, 2.1), (250, -40, .8), (190, 95, 2.4), (120, 20, .9))): boat('b_sloop', x, z, r, (1, 1.1, 1.25, 1, .92, 1.05)[n], 9, 0)
for x, z, r in ((88, 92, 2.7), (52, 60, 2.4)): boat('b_open', x, z, r, 1.08, 7, 1)
for k, x, z, r, v, q in (('b_myacht', 300, -120, .5, 0, 26), ('b_schoon', 215, 0, 2.6, 0, 18), ('b_yacht2', 330, 60, 1.9, 0, 18), ('b_myacht', 420, -30, 1.2, 0, 26), ('b_yacht2', 262, 95, 2.2, 0, 18), ('b_cruise', 720, -190, .12, 0, 90)): print(k, next(((x + i, z + j) for i, j in sorted(((i, j) for i in range(-60, 61, 6) for j in range(-60, 61, 6)), key=lambda t: math.hypot(*t)) if boat(k, x + i, z + j, r, 1, q, v)), None))
qc = LineString(cal)
for i in range(40):   # вдоль Калаты: носом к берегу, вторым рядом — на буях
    u = qc.interpolate(12 + i * 3.7); w = qc.interpolate(13 + i * 3.7); dx, dz = w.x - u.x, w.y - u.y
    for d, j in ((8.6, 0), (19, 1.6), (28, 0)):
        if rnd.random() > (.86 if d < 10 else .5): continue
        k, v, s = pick(d > 10); a = math.atan2(dz, -dx) + (0 if rnd.random() < .7 else math.pi) if d < 10 else -.75; ok = boat(k, u.x - dz * d + dx * j, u.y + dx * d + dz * j, a + rnd.uniform(-.1, .1), s, 5 if d < 10 else 7, v)
        if ok and d > 10: obj('b_mbuoy', u.x - dz * d + dx * j + math.sin(a) * 5.2, u.y + dx * d + dz * j + math.cos(a) * 5.2, 0, 1, int(rnd.random() < .3))
for _ in range(900):
    x, z = rnd.uniform(6, 70), rnd.uniform(-4, 58)
    if len(far) < 92:
        k, v, s = pick(True); r = 2.2 + rnd.uniform(-.25, .25)
        if boat(k, x, z, r, s, 7, v): obj('b_mbuoy', x + math.sin(r) * 5.3, z + math.cos(r) * 5.3, 0, 1, int(rnd.random() < .3))
obj('b_light', 690, 503, 2.4)
for i, (x, z, r) in enumerate(((-150, -94, .8), (-153, -92, .8), (-156, -90, .8), (-159, -88, .8), (-14, 27, 1.1), (-13, 29, 1.1), (70, -3.6, 3.1))): obj('c_vespa', x, z, r, 1, i % 4)
print('лодок', len(far))
line = lambda L: [[round(v, 2) for v in T(*p)] for p in L]
js = dict(v=1, i0=i0, j0=j0, ni=sh[1], nj=sh[0], h=b64(dh), p=b64(P4), m=b64(msk), nodes=nodes, edges=edges, north=north[0], objs=objs, pf=dict(c=[CX, CZ], sg=[SX0 + CX, SZ0 + CZ, SN, SM, b64(dg)], pave=core, b=bl, walls=walls, quay=quays, land=rings(land)[0],  cal=line(cal), rom=line(rom), sal=line(sg), lh=[*T(690, 505)], castle=[[*[round(v, 2) for v in T(*p[:2])], round(p[2], 2)] for p in castle]))
SH = json.load(open('tools/pf/shift.json'))   # дома, что стояли вплотную к дороге, отодвинуты (номер: сдвиг x, z)
for b in js['pf']['b']:
    if b[0] in SH: b[1] = [[round(q[0] + SH[b[0]][0], 2), round(q[1] + SH[b[0]][1], 2)] for q in b[1]]
# дорога шире, чем на карте (8 м): плитка отступает от её края
wide = unary_union([LineString(Tl(ss)), LineString(Tl(fon))]).buffer(4.4); pave = []
for z, *r in js['pf']['pave']:
    r = [list(zip(q[::2], q[1::2])) for q in r]; g = Polygon(r[0], r[1:]).buffer(0)
    if g.intersects(wide): g = g.difference(wide)
    pave += [[z, *[[round(v, 2) for p in list(q.coords)[:-1] for v in p] for q in [u.exterior, *u.interiors]]] for u in polys(g) if u.area > .5]
js['pf']['pave'] = pave
json.dump(js, open('maps/portofino.json', 'w'), separators=(',', ':'), ensure_ascii=False); print('готово', os.path.getsize('maps/portofino.json'), 'узлов', len(nodes))
if len(sys.argv) > 2:
    from PIL import Image, ImageDraw
    def view(x0, z0, x1, z1, k):
        im = Image.new('RGB', (int((x1 - x0) * k), int((z1 - z0) * k)), (90, 140, 170)); d = ImageDraw.Draw(im); q = lambda p: ((p[0] - x0) * k, (p[1] - z0) * k)
        for j in range(sh[0]):
            for i in range(sh[1]):
                v = Hm[j, i] / 10; x, z = X[i], Zz[j]
                if v > -.5 and x0 - 4 < x < x1 + 4 and z0 - 4 < z < z1 + 4: t = min(1, v / 90); s = .75 + .25 * math.cos(v * 6.283 / 5); r = P4[j * sh[1] + i, 0] / 255; d.rectangle([*q((x - 2, z - 2)), *q((x + 2, z + 2))], fill=tuple(int(c * s) for c in ((90 + 120 * t) * (1 - r) + 130 * r, (150 + 40 * t) * (1 - r) + 125 * r, (70 + 60 * t) * (1 - r) + 120 * r)))
        for g in pv:
            d.polygon([q(T(*p)) for p in g.exterior.coords], fill=(200, 195, 185))
            for r in g.interiors: d.polygon([q(T(*p)) for p in r.coords], fill=(60, 90, 50))
        for b in bl:
            d.polygon([q(p) for p in b[1]], fill=(b[5] >> 16, b[5] >> 8 & 255, b[5] & 255), outline=(0, 0, 0))
            for a, c, e in zip(b[1], b[1][1:] + b[1][:1], b[7]): d.line([q(a), q(c)], fill=[(0, 170, 0), (0, 0, 0), (255, 0, 255)][e], width=2)
            if k > 3: d.text(q(Polygon(b[1]).centroid.coords[0]), '%g' % b[2], fill=(0, 0, 0))
        N = {n[0]: n for n in nodes}
        for e in edges: a, b = N[e[0]], N[e[1]]; d.line([q(a[1:]), q(b[1:])], fill=(220, 0, 0) if e[2] == 'pfr' else (200, 0, 200), width=max(2, int(k * (5 if k > 3 else 1)))); d.ellipse([q(a[1:])[0] - 3, q(a[1:])[1] - 3, q(a[1:])[0] + 3, q(a[1:])[1] + 3], fill=(0, 0, 0))
        for w in walls: d.line([q(p) for p in w[1]], fill=(0, 0, 255), width=2)
        for w in quays: d.line([q(p) for p in w], fill=(0, 255, 255), width=3)
        return im
    view(GX, -112, -884, 1010, 1.4).save(sys.argv[2]); view(CX - 230, CZ - 125, CX + 190, CZ + 215, 4.2).save(sys.argv[2].replace('.png', '2.png'))
