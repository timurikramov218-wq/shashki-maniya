# Амирсой → maps/amirsoy.json. План — OpenStreetMap (ODbL), рельеф — Terrain Tiles (SRTM). Запуск: python3 -I tools/am/gen.py ПАПКА [картинка]
# В ПАПКЕ: m.json (Overpass), H.npy (высоты, Web Mercator z14). Место на карте — x 940…2232, z −3168…−690; курорт — в натуральную величину,
# склоны выше него поджаты в 0,62 по длине и 0,8 по высоте (крутизна настоящая).
import sys, json, math, base64, zlib, random
sys.path.append('/usr/lib/python3/dist-packages')
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union
from shapely import contains_xy
D = sys.argv[1]; GX, GZ, RES, NV = -1968, -3168, 4, 1051; EX = GX + (NV - 1) * RES
O = (69.9455, 41.4894); kx = math.cos(math.radians(41.48)) * 111320; kz = 111050
rnd = random.Random(7); rng = np.random.default_rng(5); r1 = lambda v: round(float(v), 1); r2 = lambda v: round(float(v), 2)
FX = ([-4000, -900, -700, 60, 560, 900, 5000], [-2100, 1000, 1070, 1830, 2090, 2200, 6300]); FZ = ([-4000, -280, 900, 2420, 6000], [-6870, -3150, -1970, -1028, 2552])
def curve(F, w):      # сгибы сглажены: иначе на склоне видны рёбра
    a = np.arange(F[0][0], F[0][-1], 5.); b = np.interp(a, *F); k = int(w / 5); c = np.convolve(np.pad(b, k, mode='reflect', reflect_type='odd'), np.hanning(2 * k + 1) / np.hanning(2 * k + 1).sum(), 'valid'); return a, c
QX, QZ = curve(FX, 170), curve(FZ, 200); fx = lambda v: np.interp(v, *QX); fz = lambda v: np.interp(v, *QZ); ix = lambda v: np.interp(v, QX[1], QX[0]); iz = lambda v: np.interp(v, QZ[1], QZ[0])
W = lambda p: (float(fx(p[0])), float(fz(p[1])))
Hd = np.load(D + '/H.npy'); Zm = 14; X0t = int((69.900 + 180) / 360 * 2 ** Zm); Y0t = int((1 - math.asinh(math.tan(math.radians(41.515))) / math.pi) / 2 * 2 ** Zm)
Hd = np.where(Hd < 500, np.nan, Hd); Hd = np.where(np.isnan(Hd), np.nanmedian(Hd), Hd); Hs = gaussian_filter(Hd, 1.6)
def dem(x, z, A=Hs):
    lon = O[0] + x / kx; lat = O[1] - z / kz; px = ((lon + 180) / 360 * 2 ** Zm - X0t) * 256; py = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * 2 ** Zm - Y0t) * 256
    return map_coordinates(A, [np.clip(py, 0, A.shape[0] - 1), np.clip(px, 0, A.shape[1] - 1)], order=1)
T0 = lambda X, Z: (dem(ix(X), iz(Z)) - 1590) * .8 + 8
def noise(X, Z, s, seed):      # гладкий шум: случайная сетка с шагом s
    g = np.random.default_rng(seed).random((400, 400)); return map_coordinates(g, [(Z + 9000) / s % 380, (X + 9000) / s % 380], order=3, mode='wrap')
sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
J = json.load(open(D + '/m.json')); NN = {e['id']: ((e['lon'] - O[0]) * kx, -(e['lat'] - O[1]) * kz) for e in J['elements'] if e['type'] == 'node'}; WAY = {e['id']: e for e in J['elements'] if e['type'] == 'way'}
pts = lambda e: [NN[n] for n in e['nodes'] if n in NN]
# ---------- суша ----------
i0, i1 = int((900 - GX) / RES), NV - 1; j0, j1 = 0, int((-640 - GZ) / RES); ni, nj = i1 - i0 + 1, j1 - j0 + 1; xs = GX + (np.arange(ni) + i0) * RES; zs = GZ + (np.arange(nj) + j0) * RES; X, Z = np.meshgrid(xs, zs)
coast = [(1008, -3400), (985, -3080), (968, -2900), (978, -2700), (962, -2520), (956, -2300), (948, -2100), (944, -1950), (950, -1840), (972, -1700), (965, -1560), (985, -1400), (1010, -1250), (1060, -1090), (1150, -960), (1290, -860), (1450, -800), (1620, -770), (1800, -735), (1980, -745), (2120, -720), (2300, -730), (2300, -3400)]
Lp = Polygon(coast); dd = distance_transform_edt(contains_xy(Lp, X, Z)) * RES - distance_transform_edt(~contains_xy(Lp, X, Z)) * RES
pad = np.zeros_like(X); d = dd + (noise(X, Z, 70, 1) - .5) * 46 + (noise(X, Z, 24, 2) - .5) * 14
T = T0(X, Z); Tq = gaussian_filter(T0(*np.meshgrid(np.arange(900, EX + 400, RES), np.arange(GZ, zs[-1] + 200, RES))), 9)[:nj, :ni]; w = np.maximum(sst(1840, 1980, X), .6 * sst(-2000, -1800, Z)); T = T + (Tq - T) * w; bridgeQ = np.hypot(X - 950, (Z + 1945) * .8); slope = 1.05 + .55 * noise(X, Z, 160, 3) + .5 * sst(-1300, -900, Z)
P = 1.5 + np.maximum(d, 0) * slope + np.minimum(d, 0) * .5; P += sst(14, 60, d) * sst(260, 90, d) * ((np.abs(noise(X, Z, 38, 4) - .5) * 2) * 22 + (np.abs(noise(X, Z, 15, 5) - .5) * 2) * 7 - 8)
k = 16.; H = -k * np.log(np.exp(np.clip(-(T - 400) / k, -500, 500)) + np.exp(np.clip(-(P - 400) / k, -500, 500))) + 400; steep = np.clip((T - P) / 30, 0, 1) * (d > 6)
low = sst(14, 0, T); H = np.where(d < 0, np.minimum(H, P), H); H = np.maximum(H, -10)
# ---------- дороги ----------
SV = [890842752, 1374008826, 1115177806, 1115177807, 1115177809, 873028439, 858040495, 1563870374, 1115177805, 1119854572, 1120023605, 1120023606, 1122856506, 1126634631]
G = {}; pos = {}
def link(a, b):
    if a != b: G.setdefault(a, set()).add(b); G.setdefault(b, set()).add(a)
for w in SV:
    N = [n for n in WAY[w]['nodes'] if n in NN]
    for n in N: pos[n] = W(NN[n])
    for a, b in zip(N, N[1:]): link(a, b)
near = lambda p: min(pos, key=lambda n: math.dist(pos[n], p))
N = [n for n in WAY[724002777]['nodes'] if n in NN]; N = N[:1 + min(range(1, len(N)), key=lambda i: math.dist(NN[N[i]], (-453, 126)))]
for n in N: pos.setdefault(n, W(NN[n]))
for a, b in zip(N, N[1:]): link(a, b)
link(N[-1], near(W((-453, 126))))
hub = near((1262, -2515)); ACC = [(792, -1945), (838, -1945), (884, -1945), (934, -1946), (966, -1956), (989, -1977), (1003, -2005), (1008, -2040), (1010, -2105), (1015, -2200), (1022, -2290), (1036, -2360), (1052, -2420), (1072, -2480), (1106, -2522), (1156, -2533), (1212, -2532)]
prev = None
for i, p in enumerate(ACC): pos[-1 - i] = p; prev is not None and link(prev, -1 - i); prev = -1 - i
link(prev, hub)
def drop(n): L = G.pop(n); [G[m].discard(n) for m in L]; return L
ch = True
while ch:      # узлы без перекрёстка — реже: через 24 м и больше; близкие перекрёстки — в один
    ch = False
    for n in sorted(G):
        if n not in G or n < 0: continue
        L = list(G[n])
        if len(L) == 2:
            a, b = L; A, B, C = pos[a], pos[b], pos[n]; l = math.dist(A, B) or 1; off = abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / l
            if b not in G[a] and (off < 1.6 and l < 90 or min(math.dist(A, C), math.dist(B, C)) < 17): drop(n); link(a, b); ch = True
        elif len(L) > 2:
            for m in L:
                if len(G[m]) > 2 and m > 0 and math.dist(pos[m], pos[n]) < 26:
                    for q in drop(m): q != n and link(n, q)
                    ch = True; break
        elif len(L) == 1 and math.dist(pos[n], pos[L[0]]) < 22: drop(n); ch = True
        elif not L: G.pop(n); ch = True
for p in ((1197, -2270), (1260, -2275)):
    n = min(G, key=lambda n: math.dist(pos[n], p)); L = list(G[n]); print('убран узел', tuple(map(round, pos[n])), len(L)); assert len(L) == 2; drop(n); link(*L)
ID = {n: i + 1 for i, n in enumerate(sorted(G, key=lambda n: (n >= 0, -n if n < 0 else n)))}; EDG = sorted({tuple(sorted((ID[a], ID[b]))) for a in G for b in G[a]}); NP = {ID[n]: pos[n] for n in G}
hs = gaussian_filter(H, 3.5); at = lambda A, x, z: float(map_coordinates(A, [[(z - zs[0]) / RES], [(x - xs[0]) / RES]], order=1, mode='nearest')[0])
yN = {i: at(hs, *p) for i, p in NP.items()}; yN.update({ID[-1 - i]: v for i, v in enumerate([5, 7.2, 8, 7.6, 7.5, 9, 12, 16.5, 22, 27.5, 33, 38.5, 43.5, 48.5, 52.5, 56.5, 60.5])}); fix = {ID[-1 - i] for i in range(17)}
adj = {}; [(adj.setdefault(a, []).append(b), adj.setdefault(b, []).append(a)) for a, b in EDG]
for _ in range(900):      # уклон не больше 11 %
    for a, b in EDG:
        l = math.dist(NP[a], NP[b]); g = yN[b] - yN[a]; ex = abs(g) - l * .135
        if ex > 0:
            s = math.copysign(ex, g); fa, fb = a not in fix, b not in fix; t = (fa + fb) or 1; yN[a] += s * fa / t * .8; yN[b] -= s * fb / t * .8
    if _ % 6 == 0:
        for i in NP:
            if i not in fix and len(adj[i]) == 2: a, b = adj[i]; la, lb = math.dist(NP[i], NP[a]), math.dist(NP[i], NP[b]); yN[i] += (yN[a] + (yN[b] - yN[a]) * la / (la + lb) - yN[i]) * .3
def shape(H, S, w0, w1):      # полосы S = [(ax, az, ay, bx, bz, by)]: внутри w0 — ровно, до w1 — откос
    B = np.full(H.shape, 1e9); Y = np.zeros_like(H)
    for ax, az, ay, bx, bz, by in S:
        a = max(0, int((min(ax, bx) - w1 - xs[0]) / RES)); b = min(ni, int((max(ax, bx) + w1 - xs[0]) / RES) + 2); c = max(0, int((min(az, bz) - w1 - zs[0]) / RES)); e = min(nj, int((max(az, bz) + w1 - zs[0]) / RES) + 2)
        x, z = X[c:e, a:b], Z[c:e, a:b]; dx, dz = bx - ax, bz - az; t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1); q = np.hypot(ax + dx * t - x, az + dz * t - z); m = q < B[c:e, a:b]; B[c:e, a:b][m] = q[m]; Y[c:e, a:b][m] = (ay + (by - ay) * t)[m]
    return np.where(B < w1, Y + (H - Y) * sst(w0, w1, B), H), B
# ---------- трассы ----------
PC = {'novice': 0, 'easy': 1, 'intermediate': 2, 'advanced': 3, 'expert': 3, 'freeride': 4}; PIS = []; seg = []
def smooth(P, step=14, it=6):
    L = LineString(P); n = max(3, int(L.length / step)); Q = np.array([L.interpolate(i / n, normalized=True).coords[0] for i in range(n + 1)])
    for _ in range(it): Q[1:-1] = Q[1:-1] * .5 + (Q[:-2] + Q[2:]) * .25
    return Q
for e in J['elements']:
    t = e.get('tags') or {}
    if e['type'] != 'way' or t.get('piste:type') != 'downhill': continue
    P = pts(e); nm = t.get('name') or t.get('ref') or ''; c = PC.get(t.get('piste:difficulty'), 1)
    if len(P) < 2 or P[0] == P[-1] and len(P) > 3 and t.get('area') == 'yes': continue
    Q = smooth([W(p) for p in P]); l = LineString(Q).length
    if l < 60: continue
    free = 'ree' in nm or c == 4; y = np.array([at(hs, *q) for q in Q]);
    if y[0] < y[-1]: Q, y = Q[::-1], y[::-1]
    for _ in range(12): y[1:-1] = y[1:-1] * .5 + (y[:-2] + y[2:]) * .25
    w = 7 if c == 4 else 9 if 'Lane' in nm else 13
    PIS.append(dict(n=nm, c=c, w=w, f=free, q=Q, y=y)); print('трасса', nm, t.get('piste:difficulty'), round(l), 'перепад', round(y[0] - y[-1]))
sm = [s for s in PIS if not s['f']]; H, dp = shape(H, [(*s['q'][i], s['y'][i], *s['q'][i + 1], s['y'][i + 1]) for s in sm for i in range(len(s['q']) - 1)], 8, 30)
H, dr = shape(H, [(*NP[a], yN[a], *NP[b], yN[b]) for a, b in EDG if (min(a, b) > 4)], 7.5, 34)
roads = unary_union([LineString([NP[a], NP[b]]) for a, b in EDG])
# ---------- здания ----------
KIND = {(-384, 319): 'hub', (-299, 80): 'alli', (-462, 245): 'long', (-66, 285): 'alp', (429, 429): 'besh', (-37, -167): 'mont', (-61, -212): 'mont', (-533, 265): 'hill', (-333, 406): 'stat', (-406, 377): 'cafe', (-319, 398): 'gar', (247, 172): 'gar', (331, 185): 'gar', (-629, 267): 'hill', (-578, 287): 'hill', (-574, 244): 'hill', (-540, 316): 'hill', (-188, 24): 'chal'}
BL = []; used = []
for e in J['elements']:
    t = e.get('tags') or {}
    if 'building' not in t or e['type'] != 'way': continue
    P = Polygon(pts(e)); q = P.centroid
    if not (-900 < q.x < 900 and -270 < q.y < 2450) or P.area < 40: continue
    c = list(P.minimum_rotated_rectangle.exterior.coords); a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2]); ux, uz = (c[1][0] - c[0][0]) / a, (c[1][1] - c[0][1]) / a
    if a < b: a, b, ux, uz = b, a, -uz, ux
    x, z = W((q.x, q.y)); kd = next((v for k, v in KIND.items() if math.dist(k, (q.x, q.y)) < 6), 'chal' if P.area > 180 else 'cab'); F = Polygon([(x + ux * s * a / 2 - uz * v * b / 2, z + uz * s * a / 2 + ux * v * b / 2) for s, v in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
    if kd == 'alli': continue      # пятиэтажный корпус-подкова — ниже, по частям
    if kd in ('chal', 'cab') and (F.distance(roads) < 4.5 or x < 1066 and z > -2420 or any(F.distance(u) < 2.5 for u in used)): continue
    if any(F.intersection(u).area > 8 for u in used) or at(H, x, z) < 6 or F.distance(roads) < 2 and kd != 'long': continue
    used.append(F); BL.append([kd, x, z, math.atan2(uz, ux), a, b, t.get('name', ''), 0, F])
for w in WAY.values():      # Alliance: стороны подковы по контуру
    t = w.get('tags') or {}
    if 'building' in t:
        P = Polygon(pts(w)); q = P.centroid
        if math.dist((q.x, q.y), (-299, 80)) < 12: ALL = [W(p) for p in P.simplify(1.5).exterior.coords[:-1]]; used.append(Polygon(ALL)); print('Alliance', [tuple(map(round, p)) for p in ALL])
print('зданий', len(BL), {k: sum(b[0] == k for b in BL) for k in {b[0] for b in BL}})
Aa = Polygon(ALL)
hs = gaussian_filter(H, 1.5)
def level(H, F, y, w0, w1):
    a, c, b, e = F.buffer(w1).bounds; a = max(0, int((a - xs[0]) / RES)); b = min(ni, int((b - xs[0]) / RES) + 2); c = max(0, int((c - zs[0]) / RES)); e = min(nj, int((e - zs[0]) / RES) + 2)
    import shapely; q = shapely.distance(F, shapely.points(X[c:e, a:b], Z[c:e, a:b])); w = sst(w0, w1, q); r = sst(5, 9, dr[c:e, a:b]); m = (1 - w) * np.maximum(r, q < .1); H[c:e, a:b] += (y - H[c:e, a:b]) * m
PLZ = Polygon([W(p) for p in [(-452, 288), (-425, 372), (-392, 398), (-346, 384), (-300, 372), (-290, 300), (-335, 262), (-420, 272)]]); yP = float(np.mean([at(hs, *p) for p in PLZ.exterior.coords])); level(H, PLZ, yP - .22, 5, 28)
PARK = [Polygon([W(p) for p in pts(w)]) for w in WAY.values() if (w.get('tags') or {}).get('amenity') == 'parking' and -600 < pts(w)[0][0] < 100]; PK = []
for q in PARK: q = q.difference(roads.buffer(5.5)); q = max(q.geoms, key=lambda g: g.area) if isinstance(q, MultiPolygon) else q; y = float(np.mean([at(hs, *p) for p in q.exterior.coords])); level(H, q, y - .22, 4.5, 20); PK.append((q.simplify(.8), y)); print('стоянка', round(q.area), round(y))
yA = float(np.mean([at(hs, *p) for p in ALL])); level(H, Aa, yA, 3, 22)
for b in sorted(BL, key=lambda b: -b[4] * b[5]):
    y = float(np.mean([at(hs, *p) for p in list(b[8].exterior.coords)[:-1]] + [at(hs, b[1], b[2])]));
    if PLZ.buffer(26 if b[0] in ('stat', 'gar', 'cafe') else 6).contains(Point(b[1], b[2])): y = yP
    b[7] = y; level(H, b[8], y, 9 if b[0] == 'stat' else 2.6, 10 if b[0] in ('chal', 'cab') else 18)
# ---------- канатки ----------
LIFT = dict(prima=[*W((-319, 392)), *W((704, 2364))], chalet=[*W((262, 172)), *W((-246, 677))], carpets=[[*W((-364, 407)), *W((-336, 492))], [*W((-451, 427)), *W((-419, 525))]])
for k in ('prima', 'chalet'):
    a = LIFT[k]
    for e, n in ((a[:2], a[2:]), (a[2:], a[:2])): l = math.dist(e, n); ux, uz = (n[0] - e[0]) / l, (n[1] - e[1]) / l; L0 = 26 if k == 'prima' else 15; F = LineString([(e[0] - ux * L0 * .6, e[1] - uz * L0 * .6), (e[0] + ux * L0 * .6, e[1] + uz * L0 * .6)]).buffer(8, cap_style=2); level(H, F, yP - .12 if k == 'prima' and e == a[:2] else at(hs, *e), 3, 20); used.append(F)
for q in LIFT['carpets']: a, b = q[:2], q[2:]; H, _ = shape(H, [(*a, at(hs, *a), *b, at(hs, *b))], 3, 9)
# ---------- снег, скалы ----------
gy, gx = np.gradient(H, RES); sl = np.hypot(gx, gy); S = np.full(H.shape, 120.); S = S * np.clip((H - 2.4 - noise(X, Z, 30, 8) * 2.2) / 2.4, 0, 1)
gm = np.zeros(H.shape)
for s in PIS:
    if s['f']: continue
    L = LineString(s['q']); m = contains_xy(L.buffer(s['w'] + 1), X, Z); gm[m] = 1
tr = Polygon([W(p) for p in [(-462, 420), (-428, 535), (-325, 505), (-352, 398)]]); gm[contains_xy(tr, X, Z)] = 1; S = np.where((gm > 0) & (H > 4), 255, S)
Rk = np.where(steep > .25, np.clip((sl - .75) * 1.6, 0, 1), np.clip((sl - .95) * 2, 0, 1)) * 235
Rk = np.maximum(Rk, np.clip((5.2 - H) / 1.6, 0, 1) * 215)   # у воды — камень, а не трава
for e in J['elements']:
    t = e.get('tags') or {}
    if e['type'] == 'way' and t.get('natural') in ('cliff', 'bare_rock') and len(pts(e)) > 1:
        g = [W(p) for p in pts(e)]; g = Polygon(g).buffer(4) if t['natural'] == 'bare_rock' and len(g) > 3 else LineString(g).buffer(9); m = contains_xy(g, X, Z) & (gm < 1) & (dr > 12); Rk[m] = np.maximum(Rk[m], 210 * np.clip(noise(X, Z, 12, 9)[m], 0, 1) ** .4)
# ---------- деревья ----------
wood = [Polygon([W(p) for p in pts(w)]).buffer(0) for w in WAY.values() if ((w.get('tags') or {}).get('natural') in ('wood', 'scrub') or (w.get('tags') or {}).get('landuse') == 'forest') and len(pts(w)) > 3]; pl = [s for s in PIS if not s['f']]; PU = unary_union([LineString(s['q']).buffer(s['w'] + 3) for s in pl]); BU = unary_union([u.buffer(3.2) for u in used] + [PLZ.buffer(2)] + [q.buffer(1.5) for q, _ in PK])
lb = [LineString([LIFT['prima'][:2], LIFT['prima'][2:]]).buffer(9), LineString([LIFT['chalet'][:2], LIFT['chalet'][2:]]).buffer(9), tr.buffer(4)]; BAD = unary_union([PU, BU, roads.buffer(6.8), *lb]); from shapely import prepare; prepare(BAD); TR = []; cells = set()
def tree(k, x, z, h, gap=3.2):
    if not (948 < x < EX - 6 and -3160 < z < -700) or at(H, x, z) < 5 or at(sl, x, z) > 1.25 or contains_xy(BAD, x, z): return 0
    c = (round(x / gap), round(z / gap))
    if c in cells: return 0
    cells.add(c); TR.append([k, r1(x), r1(z), r2(h * (1.4 if k < 3 else 1)), r2(rnd.random() * 6.28)]); return 1
for q in wood:
    if q.is_empty or q.bounds[2] < 950 or q.bounds[3] > -690: continue
    a, b, c, e = q.bounds; dens = 105 if q.centroid.y < -1900 else 140
    for _ in range(int((c - a) * (e - b) / dens) + 1):
        x, z = a + rnd.random() * (c - a), b + rnd.random() * (e - b)
        if contains_xy(q, x, z): u = rnd.random(); tree(0 if u < .42 else 1 if u < .62 else 2 if u < .8 else 3, x, z, 3.6 + rnd.random() ** 1.6 * 6.5)
n0 = len(TR)
for b in BL:      # молодые ели между шале
    for _ in range(9 if b[0] == 'chal' else 4): a = rnd.random() * 6.28; r = 12 + rnd.random() * 13; tree(0 if rnd.random() < .7 else 1, b[1] + math.cos(a) * r, b[2] + math.sin(a) * r, 1.9 + rnd.random() ** 2 * 5, 3)
for _ in range(1500): x, z = 960 + rnd.random() * 1260, -3150 + rnd.random() * 2300; noise(np.array([x]), np.array([z]), 90, 11)[0] > .52 and tree(rnd.choice([0, 1, 3]), x, z, 2.5 + rnd.random() * 5)
print('деревьев', n0, len(TR))
# ---------- горы за краем карты ----------
st = 60; bx = np.arange(1112, 6000, st) + 0.; bz = np.arange(-6168, 300, st) + 0.; bx = np.concatenate([np.arange(1032, EX, st), np.arange(EX, 5900, st)]); bz = np.concatenate([np.arange(GZ - 3000, GZ, st), np.arange(GZ, 200, st)]); BX, BZ = np.meshgrid(bx, bz); Tb = T0(BX, np.minimum(BZ, 900)); far = np.maximum(np.maximum(BX - EX, 0), np.maximum(GZ - BZ, 0) * .8)
rid = sum((1 - np.abs(noise(BX, BZ, s, 20 + i) * 2 - 1)) ** 2 * a for i, (s, a) in enumerate([(1500, 1), (640, .5), (280, .24), (130, .1)])); pk = np.exp(-(((BX - 4150) / 1100) ** 2 + ((BZ + 2300) / 1500) ** 2)) + .45 * np.exp(-(((BX - 3300) / 700) ** 2 + ((BZ + 4700) / 700) ** 2))
eh = np.where(BX >= EX, np.array([at(H, EX, min(max(z, GZ), -644)) for z in bz])[:, None], 0); base = np.where((BX >= EX) & (BZ >= GZ), eh + (np.maximum(Tb, 0) - eh) * sst(0, 700, far), np.maximum(Tb, 0) * .8 + 10); Hb = base + sst(60, 900, far) * rid * (170 + 900 * pk)
cb = np.minimum(np.minimum((5700 - BX) * .9, (BZ - GZ + 2900) * .7), (-560 - BZ + (noise(BX, BZ, 400, 31) - .5) * 260) * 1.25); cb = np.minimum(cb, np.where(BX < EX, (BX - 1080 + (GZ - BZ) * .25) * 1.1, 1e9)); Hb = np.minimum(Hb, np.maximum(cb + (noise(BX, BZ, 150, 32) - .5) * 70, -30)); Hb = np.maximum(Hb, -30); print('горы за краем: до', round(Hb.max()), Hb.shape)
# ---------- вывод ----------
def enc(A): u = np.round(A).astype('<i2'); q = u.copy(); q[:, 1:] = (u[:, 1:].astype(np.int32) - u[:, :-1]).astype(np.int16); c = zlib.compressobj(9, 8, -15); return base64.b64encode(c.compress(q.tobytes()) + c.flush()).decode()
def rawz(b): c = zlib.compressobj(9, 8, -15); return base64.b64encode(c.compress(b) + c.flush()).decode()
mask = (H > -9.9) & (X > 932); H = np.where(mask, H, -10); PR = np.round(Rk / 32) * 32; PR = np.where(H < 4, 0, PR); sandy = np.where((H < 4.2) & (H > -10), 0, 0)
ring = lambda q: [v for p in list(q.exterior.coords)[:-1] for v in (r1(p[0]), r1(p[1]))]
out = dict(v=1, i0=i0, j0=j0, ni=ni, nj=nj, h=enc(H * 10), r=rawz(np.minimum(PR, 255).astype(np.uint8).tobytes()), s=rawz(np.where(mask, np.maximum(S, 12), S).astype(np.uint8).tobytes()), k=rawz(np.packbits(mask.astype(np.uint8)).tobytes()),
  nodes=[[i, r1(p[0]), r1(p[1])] for i, p in NP.items()], edges=[list(e) for e in EDG], b=[[b[0], r1(b[1]), r1(b[2]), round(b[3], 3), r1(b[4]), r1(b[5]), b[6], r2(b[7])] for b in BL], all=[[r1(p[0]), r1(p[1])] for p in ALL], yA=r2(yA), plz=ring(PLZ), yP=r2(yP), park=[[ring(q), r2(y)] for q, y in PK],
  lifts={k: [r1(v) for v in q] if k != 'carpets' else [[r1(v) for v in c] for c in q] for k, q in LIFT.items()}, pis=[dict(n=s['n'], c=s['c'], w=s['w'], f=int(s['f']), q=[[r1(a), r1(b)] for a, b in s['q']]) for s in PIS], tr=TR, far=dict(x=[r1(v) for v in bx], z=[r1(v) for v in bz], h=enc(Hb)))
s = json.dumps(out, ensure_ascii=False, separators=(',', ':')); open('maps/amirsoy.json', 'w').write(s); print('файл', len(s) // 1024, 'КБ; узлов', len(NP), 'дорог', len(EDG), 'высоты', round(H.min()), round(H.max()), 'макс. уклон', max(round(abs(yN[a] - yN[b]) / math.dist(NP[a], NP[b]), 3) for a, b in EDG))
if len(sys.argv) > 2:
    from PIL import Image, ImageDraw
    lt = np.clip(.62 + (-gx * .6 - gy * .4) * .45, .12, 1); c = np.stack([lt * 245, lt * 248, lt * 255], -1); r = (Rk / 255)[..., None]; c = c * (1 - r) + np.array([110, 95, 82]) * lt[..., None] * r; c[H < 0] = (40, 80, 120); c[(gm > 0) & (H > 4)] *= (.8, .92, 1.)
    im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((ni * 4, nj * 4), 1); d = ImageDraw.Draw(im); q = lambda x, z: (x - xs[0], z - zs[0])
    for k, x, z, h, _ in TR: a, b = q(x, z); d.ellipse((a - 2, b - 2, a + 2, b + 2), fill=['#1c5030', '#2c6a48', '#3a6040', '#6a5a40'][k])
    for a, b in EDG: d.line([q(*NP[a]), q(*NP[b])], fill='#303030', width=7)
    for b in BL: d.polygon([q(*p) for p in b[8].exterior.coords], fill={'chal': '#b06020', 'cab': '#d09040'}.get(b[0], '#a02020'))
    d.polygon([q(*p) for p in ALL], fill='#803010'); d.polygon([q(*p) for p in PLZ.exterior.coords], outline='#ff00ff'); [d.polygon([q(*p) for p in g.exterior.coords], fill='#606070') for g, _ in PK]
    for k in ('prima', 'chalet'): a = LIFT[k]; d.line([q(*a[:2]), q(*a[2:])], fill='#000000', width=3)
    im.save(sys.argv[2])
